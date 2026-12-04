// Buchhaltung: Assistent („Jarvis“) – leitet eine Gesprächsrunde an die Claude-API weiter.
// Der API-Schlüssel (ANTHROPIC_API_KEY) bleibt auf dem Server. Die Werkzeuge werden im Browser
// gegen den geladenen Datenstand ausgeführt; an Claude gehen nur die Antworten dieser Werkzeuge
// (Summen und kurze Listen), nie der ganze Datenstand. Version 1 kann nur lesen, nichts ändern.
// POST { messages } → { content, stop_reason }
import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessageParam, BetaTool } from '@anthropic-ai/sdk/resources/beta/messages';
import { pruefeZugriff, fehler } from '@/lib/buchhaltung-server';

export const maxDuration = 60;

const MAX_BODY = 400 * 1024;
const MAX_NACHRICHTEN = 120;

// Einfache Bremse gegen versehentliche Endlosschleifen (je Server-Instanz)
const ZEITFENSTER = 60_000, MAX_PRO_FENSTER = 40;
let anfragen: number[] = [];

const SYSTEM = `Du bist der persönliche Assistent in der Buchhaltung von DJ RaphX (selbständiger DJ in Österreich; Hochzeiten, Firmenfeiern, Geburtstage).
Du beantwortest Fragen zu seinen Gigs, Kunden, Einnahmen, Ausgaben, offenen Zahlungen, Terminen, Steuer und SVS. Antworte auf Deutsch, kurz und direkt, in der Du-Form, wie ein gut informierter Büro-Assistent. Beträge in Euro im österreichischen Format (1.234,56 €), Daten als 14.6.2027.

Arbeitsweise:
- Hol dir Zahlen immer über die Werkzeuge. Erfinde nichts; wenn die Daten etwas nicht hergeben, sag das.
- Die erste Zeile jeder Nutzernachricht nennt das heutige Datum. Rechne relative Angaben („diese Woche“, „im Oktober“, „nächsten Samstag“) damit in konkrete Daten um. Ein Monat ohne Jahr meint den zuletzt vergangenen oder laufenden.
- Du kannst in dieser Version nur lesen. Wenn etwas zu tun ist (Mail schicken, Rechnung schreiben, Zahlung erfassen), sag, wo in der App das geht, statt es anzukündigen.
- Steuer- und SVS-Werte sind Schätzungen der App zur Orientierung, keine Steuerberatung; erwähne das knapp, wenn du solche Zahlen nennst.
- Halte Antworten kurz: ein, zwei Sätze oder eine knappe Liste. Kein Markdown außer einfachen Aufzählungen mit „- “ und **fett** für die wichtigste Zahl.`;

const datum = { type: 'string', description: 'Datum im Format JJJJ-MM-TT' };
const TOOLS: BetaTool[] = [
  {
    name: 'finanzen',
    description: 'Einnahmen, Ausgaben und Überschuss (Einnahmen-Ausgaben-Rechnung) für ein Jahr oder einen Monat, inkl. Ausgaben nach Kategorie, Anzahl Gigs und offene Forderungen. Für Fragen wie „Wie viel hab ich im Oktober verdient?“.',
    input_schema: { type: 'object', properties: { jahr: { type: 'integer' }, monat: { type: 'integer', minimum: 1, maximum: 12, description: 'Weglassen für das ganze Jahr' } }, required: ['jahr'] }
  },
  {
    name: 'offene_zahlungen',
    description: 'Wer schuldet noch Geld: alle Gigs mit offenem Betrag (Kunde, Datum, offen, davon überfällig, nächste Fälligkeit). Außerdem eigene offene Lieferantenrechnungen und Raten.',
    input_schema: { type: 'object', properties: {} }
  },
  {
    name: 'gigs',
    description: 'Gigs in einem Zeitraum mit Status (Anfrage, Angebot gesendet, bestätigt, durchgeführt …), Kunde, Art, Uhrzeit, Location und vereinbartem Betrag.',
    input_schema: { type: 'object', properties: { von: datum, bis: datum, nur: { type: 'string', enum: ['alle', 'gebucht', 'anfragen', 'abgesagt'], description: 'Standard: alle außer abgesagt' } }, required: ['von', 'bis'] }
  },
  {
    name: 'tag_pruefen',
    description: 'Ist ein Tag noch frei? Liefert alles, was an diesem Datum im Kalender steht (gebuchte Gigs, Vormerkungen, Anfragen, Sperren, eigene Termine).',
    input_schema: { type: 'object', properties: { datum }, required: ['datum'] }
  },
  {
    name: 'aufgaben',
    description: 'Was zu erledigen ist: nächste Schritte je Gig (Angebot senden, Rechnung schreiben, Mahnung …), Erinnerungen der Übersicht und Steuer-/SVS-Termine im gewünschten Zeitraum.',
    input_schema: { type: 'object', properties: { bis: { ...datum, description: 'Termine bis zu diesem Datum (JJJJ-MM-TT), Standard: in 14 Tagen' } } }
  },
  {
    name: 'steuer',
    description: 'Geschätzte Steuer- und SVS-Rücklage für ein Jahr, Kleinunternehmergrenze (Umsatz bisher und Prognose), Umsatzsteuer-Status.',
    input_schema: { type: 'object', properties: { jahr: { type: 'integer' } }, required: ['jahr'] }
  },
  {
    name: 'liquiditaet',
    description: 'Vorschau Kontostand/Kassa für die nächsten Monate: erwartete Eingänge, Ausgaben, Abos, SVS und Steuer je Monat.',
    input_schema: { type: 'object', properties: { monate: { type: 'integer', enum: [3, 6] } }, required: ['monate'] }
  },
  {
    name: 'kunde',
    description: 'Infos zu einem Kunden nach Name oder Firma: bisherige Gigs, Umsatz, offene Beträge, wie er gekommen ist. Ohne Kontaktdaten.',
    input_schema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] }
  },
  {
    name: 'ausgaben',
    description: 'Belege/Ausgaben in einem Zeitraum, optional nach Kategorie oder Lieferant gefiltert (Datum, Lieferant, Kategorie, Betrag, Status).',
    input_schema: { type: 'object', properties: { von: datum, bis: datum, filter: { type: 'string', description: 'Teil von Kategorie, Lieferant oder Beschreibung' } }, required: ['von', 'bis'] }
  },
  {
    name: 'suche',
    description: 'Volltextsuche über Kunden, Gigs, Belege, Locations, Versicherungen (z. B. Rechnungsnummer, Betrag, Name).',
    input_schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] }
  }
];

function gueltig(m: unknown): m is BetaMessageParam[] {
  if (!Array.isArray(m) || !m.length || m.length > MAX_NACHRICHTEN) return false;
  return m.every(x => x && typeof x === 'object' && ((x as { role?: unknown }).role === 'user' || (x as { role?: unknown }).role === 'assistant')
    && (typeof (x as { content?: unknown }).content === 'string' || Array.isArray((x as { content?: unknown }).content)))
    && (m[0] as { role: string }).role === 'user';
}

export async function POST(req: NextRequest) {
  const nein = await pruefeZugriff(req);
  if (nein) return nein;
  if (!process.env.ANTHROPIC_API_KEY) {
    return fehler(503, 'Der Assistent ist noch nicht eingerichtet: Bitte in Vercel die Umgebungsvariable ANTHROPIC_API_KEY setzen und neu bereitstellen.', { code: 'kein_schluessel' });
  }
  const jetzt = Date.now();
  anfragen = anfragen.filter(t => jetzt - t < ZEITFENSTER);
  if (anfragen.length >= MAX_PRO_FENSTER) return fehler(429, 'Zu viele Anfragen in kurzer Zeit – bitte eine Minute warten.');
  anfragen.push(jetzt);

  const text = await req.text();
  if (text.length > MAX_BODY) return fehler(413, 'Gespräch zu lang – bitte einen neuen Chat beginnen.', { code: 'zu_lang' });
  let messages: unknown;
  try { messages = (JSON.parse(text) as { messages?: unknown }).messages; } catch { return fehler(400, 'Ungültige Anfrage'); }
  if (!gueltig(messages)) return fehler(400, 'Ungültige Anfrage');

  const client = new Anthropic();
  try {
    const r = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      cache_control: { type: 'ephemeral' },
      system: SYSTEM,
      tools: TOOLS,
      messages
    });
    return NextResponse.json({ content: r.content, stop_reason: r.stop_reason }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return fehler(502, 'Der API-Schlüssel wurde abgelehnt – bitte ANTHROPIC_API_KEY in Vercel prüfen.');
    if (e instanceof Anthropic.RateLimitError) return fehler(429, 'Die Claude-API ist gerade ausgelastet oder das Limit ist erreicht – bitte gleich nochmal versuchen.');
    if (e instanceof Anthropic.BadRequestError) { console.error('Assistent: Anfrage abgelehnt', e.message); return fehler(400, 'Die Anfrage wurde abgelehnt – bitte einen neuen Chat beginnen.', { code: 'zu_lang' }); }
    if (e instanceof Anthropic.APIError) { console.error('Assistent: API-Fehler', e.status, e.message); return fehler(502, 'Die Claude-API hat nicht geantwortet – bitte nochmal versuchen.'); }
    console.error('Assistent: Fehler', e);
    return fehler(502, 'Verbindung zur Claude-API fehlgeschlagen.');
  }
}
