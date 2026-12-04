// Kalender-Abo (iCalendar) für den Apple-Kalender: nur bestätigte Gigs, nur mit geheimem Link.
// GET /api/kalender?t=<token>  → text/calendar
// Der Link wird in der Buchhaltung unter Einstellungen → „Kalender & Apple-Kalender“ erzeugt.
// Jeder Gig hat eine feste UID – verschiebt man ihn, aktualisiert der Apple-Kalender den bestehenden Eintrag.
import { NextRequest, NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'crypto';
import { getDb } from '@/lib/db';
import { ensureBuchhaltungTables } from '@/lib/buchhaltung-server';

export const dynamic = 'force-dynamic';

type Gig = {
  id?: string; datum?: string; beginn?: string; ende?: string; art?: string; titel?: string; kundeId?: string;
  abgesagt?: boolean; datumOffen?: boolean; stunden?: number;
  location?: { name?: string; adresse?: string };
  angebot?: { status?: string; nummer?: string } | null;
};
type Kunde = { id?: string; name?: string; telefon?: string; email?: string };
type Daten = { gigs?: Gig[]; kunden?: Kunde[]; settings?: { arten?: { id?: string; label?: string }[] } };

const ARTEN: Record<string, string> = {
  hochzeit: 'Hochzeit', firmenfeier: 'Firmenfeier', geburtstag: 'Geburtstag', club: 'Club', maturaball: 'Maturaball',
  kirchtag: 'Kirchtag', oeffentlich: 'Öffentlicher Auftrag', privat: 'Private Feier',
};
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const ZEIT = /^\d{2}:\d{2}$/;

const nichtGefunden = () => new NextResponse('Nicht gefunden', { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
const hash = (s: string) => createHash('sha256').update(s).digest();

// Text für iCalendar maskieren und lange Zeilen falten (RFC 5545)
const txt = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function falten(zeile: string): string {
  if (Buffer.byteLength(zeile, 'utf8') <= 75) return zeile;
  const teile: string[] = [];
  let rest = zeile, max = 75;
  while (Buffer.byteLength(rest, 'utf8') > max) {
    let n = Math.min(rest.length, max);
    while (Buffer.byteLength(rest.slice(0, n), 'utf8') > max) n--;
    // keine Surrogatpaare trennen
    const c = rest.charCodeAt(n - 1);
    if (c >= 0xd800 && c <= 0xdbff) n--;
    teile.push(rest.slice(0, n));
    rest = rest.slice(n);
    max = 74; // Folgezeilen beginnen mit einem Leerzeichen
  }
  teile.push(rest);
  return teile.join('\r\n ');
}
const kompakt = (d: string) => d.replace(/-/g, '');
function plusTage(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
function stamp(): string {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

const VTIMEZONE = [
  'BEGIN:VTIMEZONE', 'TZID:Europe/Vienna',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE',
];

function ics(daten: Daten, origin: string): string {
  const kunden = new Map<string | undefined, Kunde>((daten.kunden || []).map(k => [k.id, k] as [string | undefined, Kunde]));
  const eigeneArten = new Map<string | undefined, string | undefined>((daten.settings?.arten || []).map(a => [a.id, a.label] as [string | undefined, string | undefined]));
  const jetzt = stamp();
  const zeilen: string[] = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DJ RaphX//Buchhaltung//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:DJ RaphX Gigs', 'X-WR-TIMEZONE:Europe/Vienna', 'REFRESH-INTERVAL;VALUE=DURATION:PT15M', 'X-PUBLISHED-TTL:PT15M',
    ...VTIMEZONE,
  ];
  for (const g of daten.gigs || []) {
    const status = g.angebot?.status;
    if (!g.id || g.abgesagt || g.datumOffen || !g.datum || !ISO.test(g.datum)) continue;
    if (status !== 'unterschrieben' && status !== 'direkt') continue; // nur bestätigte Gigs
    const k = kunden.get(g.kundeId);
    const art = (g.art && (ARTEN[g.art] || eigeneArten.get(g.art))) || 'Gig';
    const titel = `DJ: ${art}${k?.name ? ' – ' + k.name : ''}`;
    const ort = [g.location?.name, g.location?.adresse].filter(Boolean).join(', ');
    const beschreibung = [
      k?.name ? `Kunde: ${k.name}` : '',
      k?.telefon ? `Telefon: ${k.telefon}` : '',
      g.titel ? `Bezeichnung: ${g.titel}` : '',
      g.angebot?.nummer ? `Angebot: ${g.angebot.nummer}` : '',
      `Buchhaltung: ${origin}/admin/buchhaltung#gig-${g.id}`,
    ].filter(Boolean).join('\n');
    zeilen.push('BEGIN:VEVENT', `UID:${g.id.replace(/[^\w-]/g, '')}@djraphx-buchhaltung`, `DTSTAMP:${jetzt}`);
    if (g.beginn && ZEIT.test(g.beginn)) {
      const ende = g.ende && ZEIT.test(g.ende) ? g.ende : g.beginn;
      const endeTag = ende <= g.beginn ? plusTage(g.datum, 1) : g.datum; // über Mitternacht
      zeilen.push(`DTSTART;TZID=Europe/Vienna:${kompakt(g.datum)}T${g.beginn.replace(':', '')}00`);
      zeilen.push(`DTEND;TZID=Europe/Vienna:${kompakt(endeTag)}T${ende.replace(':', '')}00`);
    } else {
      zeilen.push(`DTSTART;VALUE=DATE:${kompakt(g.datum)}`, `DTEND;VALUE=DATE:${kompakt(plusTage(g.datum, 1))}`);
    }
    zeilen.push(`SUMMARY:${txt(titel)}`);
    if (ort) zeilen.push(`LOCATION:${txt(ort)}`);
    zeilen.push(`DESCRIPTION:${txt(beschreibung)}`, `URL:${origin}/admin/buchhaltung#gig-${g.id}`, 'STATUS:CONFIRMED', 'TRANSP:OPAQUE', 'END:VEVENT');
  }
  zeilen.push('END:VCALENDAR');
  return zeilen.map(falten).join('\r\n') + '\r\n';
}

export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get('t') || '';
  if (t.length < 32 || t.length > 100) return nichtGefunden();
  await ensureBuchhaltungTables();
  const db = getDb();
  const r = await db.execute(`SELECT token FROM buchhaltung_kalender WHERE id = 1`);
  const gespeichert = r.rows[0] ? String(r.rows[0].token) : '';
  if (!gespeichert || !timingSafeEqual(hash(t), hash(gespeichert))) return nichtGefunden();
  const d = await db.execute(`SELECT json FROM buchhaltung_daten WHERE id = 1`);
  const daten: Daten = d.rows[0] ? JSON.parse(String(d.rows[0].json)) : {};
  const origin = req.nextUrl.origin;
  return new NextResponse(ics(daten, origin), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="djraphx-gigs.ics"',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
