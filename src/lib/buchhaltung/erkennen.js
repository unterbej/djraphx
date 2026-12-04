// DJ RaphX Buchhaltung – Anfragen aus E-Mail- oder WhatsApp-Text erkennen (ohne Oberfläche)
// erkenneAnfrage(text, { heute, firma }) liefert Name, Kontakt, Datum, Uhrzeit, Location und Veranstaltungsart.
// Alles läuft nur im Browser – der Text wird nirgends hingeschickt.
import { addDays, artenListe, pad, stundenAusZeit, todayISO } from './core.js';

const MONAT_RE = '(jän(?:ner)?|jaen(?:ner)?|jan(?:uar)?|feb(?:ruar|er)?|mär(?:z)?|maerz|mrz|apr(?:il)?|mai|juni?|juli?|aug(?:ust)?|sept?(?:ember)?|okt(?:ober)?|nov(?:ember)?|dez(?:ember)?)(?![a-zäöüß])';
const MONAT_NR = { jan: 1, jän: 1, jae: 1, feb: 2, mär: 3, mae: 3, mrz: 3, apr: 4, mai: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, dez: 12 };
const monatNr = s => MONAT_NR[s.toLowerCase().slice(0, 3)] || 0;

// Veranstaltungsarten: erste passende Regel gewinnt (eigene Arten aus den Einstellungen werden vorher geprüft)
const ART_REGELN = [
  ['hochzeit', /hochzeit|heirat|trauung|vermählung|vermaehlung|wedding|\bbraut/i],
  ['maturaball', /matura|abiball|abschlussball|\bball\b/i],
  ['firmenfeier', /firmenfeier|firmen(?:event|fest|jubil)|weihnachtsfeier|betriebsfeier|mitarbeiter(?:fest|feier)?|jahresabschlussfeier|kick-?off|unsere(?:r)? firma|\bteam-?event/i],
  ['geburtstag', /geburtstag|birthday|\bb-?day\b|\b[1-9]0er\b|\b\d{2}\.\s*(?:geb|feier)/i],
  ['kirchtag', /kirchtag|kirtag/i],
  ['club', /\bclub\b|disco|diskothek|nachtclub/i],
  ['oeffentlich', /zeltfest|feuerwehrfest|dorffest|stadtfest|straßenfest|gemeinde|\bverein|festival|öffentlich|oeffentlich|sommerfest|beachparty|faschingsfest/i],
  ['privat', /party|feier|\bfest\b|polterabend|taufe|jubiläum|jubilaeum/i]
];

const VENUE = 'Center|Centre|Stadthalle|Arena|Gemeindezentrum|Pfarrsaal|Turnsaal|Seebühne|Seebad|Buschenschank|Heuriger|Schlössl|Pavillon|Festzelt|Gasthof|Gasthaus|Hotel|Seehotel|Parkhotel|Schloss|Burg|Stadl|Festsaal|Saal|Halle|Mehrzweckhalle|Kulturhaus|Kultursaal|Volkshaus|Gemeindesaal|Feuerwehrhaus|Restaurant|Seerestaurant|Wirtshaus|Landgut|Gutshof|Gut|Alm|Hütte|Villa|Eventlocation|Location|Weingut|Strandbad|Stift|Kloster|Club|Lounge|Bauernhof';
const VERBINDER = new Set(['am', 'an', 'der', 'die', 'das', 'den', 'dem', 'zum', 'zur', 'im', 'ob', 'st.']);
const KEIN_VORWORT = new Set(['Die', 'Der', 'Das', 'Den', 'Dem', 'Eine', 'Ein', 'Einer', 'Unsere', 'Unser', 'Im', 'In', 'Am', 'Beim', 'Bei', 'Ins', 'Zum', 'Zur', 'Wir', 'Ich', 'Es', 'Party', 'Feier', 'Hochzeit', 'Geburtstag', 'Start', 'Beginn', 'Ende']);
const KEIN_ORT = new Set(['Ordnung', 'Kontakt', 'Zukunft', 'Frage', 'Ruhe', 'Absprache', 'Rücksprache', 'Planung', 'Vorbereitung', 'Eile', 'Bezug', 'Anlehnung', 'Kürze', 'Summe', 'Höhe', 'Form', 'Euro', 'Eurem', 'Ihrem', 'Ihrer', 'Ihren', 'Deinem', 'Deiner', 'Deinen', 'Eurer', 'Euren', 'Bar', 'Rechnung', 'Zusammenarbeit', 'Erinnerung', 'Begleitung', 'Verbindung', 'Betrieb', 'Musik', 'Mai', 'Juni', 'Juli', 'August']);
const GRUSS_RE = /^(?:(?:ganz\s+)?(?:liebe|viele|beste|herzliche|freundliche|schöne|sonnige|musikalische)\s+grüße|(?:mit\s+)?(?:freundlichen|besten|lieben|herzlichen)\s+grüßen|grüße|gruß|lg|glg|vlg|vg|mfg|bg|danke(?:\s+(?:dir|euch|ihnen))?(?:\s+(?:schon\s+)?im\s+voraus)?|cheers|ciao|baba|servus|liebe grüsse|viele grüsse|grüsse)\b[\s,!.:]*/i;

const istName = s => !!s && s.length <= 48 && !/[@\d:/]/.test(s) && /^[A-ZÄÖÜ][\p{L}'.-]*(?:\s+(?:&|und|u\.|von|van|de)?\s*[A-ZÄÖÜ][\p{L}'.-]*){0,3}$/u.test(s.trim());
const nurZiffern = s => String(s || '').replace(/\D/g, '');

function uhr(h, m) {
  h = +h; m = +(m || 0);
  if (!(h >= 0 && h <= 24 && m >= 0 && m <= 59)) return '';
  return `${pad(h === 24 ? 0 : h)}:${pad(m)}`;
}

// --- Text vorbereiten: WhatsApp-Export, E-Mail-Kopf, zitierte ältere Nachrichten ---
function vorbereiten(text, eigeneNamen) {
  const zeilen = String(text || '').replace(/\r/g, '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').split('\n');
  const body = [], absender = [], kopfNamen = [], kopfMails = [];
  let whatsapp = false, email = false;
  const waRe = /^\s*\[?(\d{1,2}[./]\d{1,2}[./]\d{2,4}),?\s+(\d{1,2}:\d{2})(?::\d{2})?\s*(?:[ap]\.?m\.?)?\]?\s*(?:-\s*)?([^:]{1,48}):\s?(.*)$/i;
  for (const roh of zeilen) {
    const z = roh.trimEnd();
    if (/^\s*>/.test(z)) continue; // zitierte Zeilen
    if (/^\s*(?:am|on)\s.{4,120}\s(?:schrieb|wrote)\b/i.test(z) || /^-{2,}\s*(?:ursprüngliche nachricht|original message|weitergeleitete nachricht|forwarded message)/i.test(z)) break; // ältere Nachrichten darunter
    const wa = waRe.exec(z);
    if (wa) {
      whatsapp = true;
      const wer = wa[3].trim();
      if (!eigeneNamen.some(n => n && wer.toLowerCase().includes(n))) { absender.push(wer); body.push(wa[4]); }
      continue;
    }
    const kopf = /^\s*(von|from|an|to|gesendet|sent|betreff|subject|cc|bcc|antwort an|reply-to)\s*:\s*(.*)$/i.exec(z);
    if (kopf) {
      email = true;
      const k = kopf[1].toLowerCase(), v = kopf[2];
      if (k === 'von' || k === 'from') {
        const m = /<([^>]+@[^>]+)>/.exec(v) || /([\w.%+-]+@[\w.-]+\.[a-z]{2,})/i.exec(v);
        if (m) kopfMails.push(m[1]);
        const n = v.replace(/<[^>]*>/g, '').replace(/["']/g, '').replace(/[\w.%+-]+@[\w.-]+\.[a-z]{2,}/gi, '').trim();
        if (n) kopfNamen.push(n);
      }
      if (k === 'betreff' || k === 'subject') body.push(v);
      continue;
    }
    body.push(z);
  }
  return { body: body.join('\n'), whatsapp, email, absender, kopfNamen, kopfMails };
}

// --- Datum ---
function datumKandidaten(text, heute) {
  const out = [], y0 = +heute.slice(0, 4);
  const add = (i, y, m, d, mitJahr) => {
    y = +y; m = +m; d = +d;
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return;
    if (!mitJahr) { y = y0; if (`${y}-${pad(m)}-${pad(d)}` < heute) y++; }
    else if (y < 100) y += 2000;
    if (y < 2000 || y > 2100) return;
    const dt = new Date(y, m - 1, d); if (dt.getMonth() !== m - 1) return;
    out.push({ i, iso: `${y}-${pad(m)}-${pad(d)}`, mitJahr });
  };
  let m;
  const iso = /\b(20\d{2})-(\d{2})-(\d{2})\b/g;
  while ((m = iso.exec(text))) add(m.index, m[1], m[2], m[3], true);
  // 12.6. · 12.06.2027 · 12.6.27 – aber nicht 18.30 Uhr, 3.5 Stunden, 12.50 €
  const num = /(?<![\d.:/,])(\d{1,2})\.\s?(\d{1,2})(?:\.(?:\s?(\d{4}|\d{2})(?![\d:.]))?)?(?![\d:])(?!\s*(?:uhr|h\b|std|stunden|€|eur|euro|km|%|personen|gäste|leute))/gi;
  while ((m = num.exec(text))) add(m.index, m[3] || 0, m[2], m[1], !!m[3]);
  const slash = /(?<![\d/])(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?!\d)/g;
  while ((m = slash.exec(text))) add(m.index, m[3], m[2], m[1], true);
  const txt = new RegExp(`(?<![\\d])(\\d{1,2})\\.?\\s*(?:ten|ter|en)?\\s+${MONAT_RE}\\.?(?:\\s+(\\d{4}))?`, 'gi');
  while ((m = txt.exec(text))) add(m.index, m[3] || 0, monatNr(m[2]), m[1], !!m[3]);
  const txt2 = new RegExp(`\\b${MONAT_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`, 'gi'); // „June 12, 2027“
  while ((m = txt2.exec(text))) add(m.index, m[3], monatNr(m[1]), m[2], true);
  return out.sort((a, b) => a.i - b.i);
}

// --- Uhrzeit ---
function zeiten(text) {
  const t = text.replace(/\s+/g, ' ');
  const H = '(\\d{1,2})(?:[:.](\\d{2}))?';
  let m;
  const regeln = [
    new RegExp(`\\b(?:von|ab)\\s+(?:ca\\.?\\s*)?${H}\\s*(?:uhr\\s*)?(?:bis|-|–)\\s*(?:ca\\.?\\s*|circa\\s*)?${H}(?:\\s*uhr)?`, 'i'),
    /\b(\d{1,2}):(\d{2})\s*(?:uhr\s*)?(?:-|–|bis)\s*(\d{1,2}):(\d{2})/i,
    new RegExp(`\\b${H}\\s*(?:uhr\\s*)?(?:-|–|bis)\\s*(?:ca\\.?\\s*)?${H}\\s*uhr`, 'i')
  ];
  for (const r of regeln) {
    if ((m = r.exec(t))) {
      const b = uhr(m[1], m[2]), e = uhr(m[3], m[4]);
      if (b && e && +m[1] <= 24 && +m[3] <= 24) return { beginn: b, ende: e, sicher: true };
    }
  }
  const start = new RegExp(`\\b(?:ab|um|beginn(?:t|en)?(?:\\s+(?:ist|wäre|waere))?(?:\\s+um)?|start(?:et|en)?(?:\\s+um)?|los(?:\\s+geht'?s)?(?:\\s+um)?)\\s+(?:ca\\.?\\s*|circa\\s*|etwa\\s*)?${H}\\s*(?:uhr|h\\b)`, 'i');
  const ende = new RegExp(`\\bbis\\s+(?:ca\\.?\\s*|circa\\s*|etwa\\s*)?${H}\\s*(?:uhr|h\\b)`, 'i');
  const s = start.exec(t), e = ende.exec(t);
  const beginn = s ? uhr(s[1], s[2]) : '', bis = e ? uhr(e[1], e[2]) : '';
  if (beginn || bis) return { beginn, ende: bis, sicher: false };
  const nur = /\b(\d{1,2})[:.](\d{2})\s*uhr/i.exec(t) || /\b(\d{1,2})\s*uhr\b/i.exec(t);
  if (nur) return { beginn: uhr(nur[1], nur[2]), ende: '', sicher: false };
  return null;
}

// --- Location und Ort ---
function wortFolge(start) {
  const w = start.split(/\s+/), out = [];
  for (let i = 0; i < w.length && out.length < 7; i++) {
    const x = w[i].replace(/[,.!?;:)"“”]+$/, ''), satzEnde = /[,.!?;:]$/.test(w[i]) && !/^[A-ZÄÖÜ]\.$/.test(w[i]);
    if (!x) break;
    if (/^[A-ZÄÖÜ0-9]/.test(x) || (VERBINDER.has(x.toLowerCase()) && w[i + 1] && /^[A-ZÄÖÜ]/.test(w[i + 1]))) out.push(x); else break;
    if (satzEnde) break;
  }
  while (out.length && VERBINDER.has(out[out.length - 1].toLowerCase())) out.pop();
  return out.join(' ');
}
function location(text) {
  let m;
  const label = /^\s*(?:location|lokation|veranstaltungsort|ort der (?:feier|veranstaltung)|feierort|wo|ort|adresse)\s*[:\-–]\s*(.{2,80})$/im.exec(text);
  if (label) {
    const v = label[1].trim().replace(/[.!]+$/, '');
    const teile = v.split(/\s*,\s*/);
    if (teile.length > 1 && !/\d/.test(teile[0]) && !/straße|strasse|gasse|weg\b|platz/i.test(teile[0])) return { name: teile[0], adresse: teile.slice(1).join(', '), sicher: true };
    if (/\d{4}\s+\p{L}/u.test(v) || /straße|strasse|gasse|weg\b|platz/i.test(v)) return { name: '', adresse: v, sicher: true };
    return { name: v, adresse: '', sicher: true };
  }
  const venue = new RegExp(`((?:[A-ZÄÖÜ][\\p{L}-]+\\s){0,2})\\b((?:${VENUE})(?![\\p{L}])(?:[-\\s][A-ZÄÖÜ"„][^\\n]{0,60})?)`, 'gu');
  while ((m = venue.exec(text))) {
    const vor = m[1].trim().split(/\s+/).filter(Boolean);
    while (vor.length && KEIN_VORWORT.has(vor[0])) vor.shift();
    if (vor.some(w => KEIN_VORWORT.has(w))) vor.length = 0;
    const name = wortFolge([...vor, m[2].replace(/[„“"]/g, '')].join(' '));
    if (name && name.split(' ').length >= 2) return { name, adresse: ortIn(text) || '', sicher: false };
    venue.lastIndex = m.index + m[0].length - m[2].length + 1;
  }
  const o = ortIn(text);
  return o ? { name: '', adresse: o, sicher: false } : null;
}
function ortIn(text) {
  const re = /\b(?:in|nach|bei)\s+([A-ZÄÖÜ][a-zäöüß]+(?:-[A-ZÄÖÜ][a-zäöüß]+)?(?:\s+(?:am|an der|im|bei|ob der)\s+[A-ZÄÖÜ][a-zäöüß]+)?)/g;
  let m;
  while ((m = re.exec(text))) { const w = m[1].split(/\s+/)[0]; if (!KEIN_ORT.has(w)) return m[1]; }
  return '';
}

// --- Name ---
function nameAusText(body, eigeneNamen) {
  const eigen = n => eigeneNamen.some(e => e && n.toLowerCase().includes(e));
  let m;
  const label = /^\s*(?:name|kunde|kundin|ansprechpartner(?:in)?|brautpaar|kontaktperson)\s*:\s*(.{2,48})$/im.exec(body);
  if (label && istName(label[1].trim()) && !eigen(label[1])) return { name: label[1].trim(), sicher: true };
  const satz = /(?:\b[Mm]ein [Nn]ame ist|\b[Uu]nser [Nn]ame ist|\b[Ii]ch bin(?: die| der)?|\b[Ww]ir sind|\b[Ii]ch heiße|\b[Ii]ch heisse|\b[Hh]ier ist|\b[Hh]ier schreibt|\b[Hh]ier spricht)\s+([A-ZÄÖÜ][\p{L}-]+(?:\s+(?:&|und)\s+[A-ZÄÖÜ][\p{L}-]+)?(?:\s+[A-ZÄÖÜ][\p{L}-]+)?)/u;
  if ((m = satz.exec(body)) && istName(m[1]) && !eigen(m[1]) && !/^(Mitte|Anfang|Ende|Auf|Gerade|Am|Im|Ein|Eine|Kein|Sehr|So|Mir)$/.test(m[1].split(' ')[0])) return { name: m[1], sicher: false };
  // Gruß mitten in der letzten Zeile: „… ab 20 Uhr. LG Lisa“
  const ende = /(?:^|[\s.!,])(?:lg|glg|vlg|vg|mfg|liebe grüße|liebe grüsse|viele grüße|beste grüße|danke|grüße)[,!.\s]+([A-ZÄÖÜ][\p{L}'-]+(?:\s+(?:&|und)\s+[A-ZÄÖÜ][\p{L}'-]+)?(?:\s+[A-ZÄÖÜ][\p{L}'-]+)?)[\s.!😊🙂]*$/iu.exec(body.trim());
  if (ende && istName(ende[1]) && !eigen(ende[1])) return { name: ende[1], sicher: false };
  // Grußformel am Ende: „LG Anna“ oder „Liebe Grüße\nAnna & Markus Huber“
  const zeilen = body.split('\n').map(z => z.trim());
  for (let i = zeilen.length - 1; i >= 0; i--) {
    const g = GRUSS_RE.exec(zeilen[i]); if (!g) continue;
    const rest = zeilen[i].slice(g[0].length).replace(/^[,\s]+|[,.!\s]+$/g, '');
    if (rest && istName(rest) && !eigen(rest)) return { name: rest, sicher: false };
    for (let j = i + 1; j < Math.min(zeilen.length, i + 4); j++) {
      const z = zeilen[j].replace(/[,.!]+$/, ''); if (!z) continue;
      if (istName(z) && !eigen(z)) return { name: z, sicher: false };
      break;
    }
  }
  return null;
}

function kontakt(body, firma) {
  const eigeneMail = String(firma.email || '').toLowerCase(), eigeneTel = nurZiffern(firma.telefon).slice(-8);
  const mails = (body.match(/[\w.%+-]+@[\w.-]+\.[a-z]{2,}/gi) || []).filter(x => x.toLowerCase() !== eigeneMail);
  const telRe = /(?:\+|00)\s?\d{2,3}[\s/-]?(?:\(0\)\s?)?\d{2,4}(?:[\s/-]?\d{2,}){1,4}|(?<![\d.])0\d{2,4}(?:[\s/-]?\d{2,}){1,4}/g;
  const tels = (body.match(telRe) || []).map(x => x.trim()).filter(x => { const d = nurZiffern(x); return d.length >= 9 && d.length <= 15 && (!eigeneTel || !d.endsWith(eigeneTel)); });
  return { email: mails[0] || '', telefon: tels[0] || '' };
}

function art(body) {
  const eigene = artenListe().filter(a => !['hochzeit', 'firmenfeier', 'geburtstag', 'club', 'maturaball', 'kirchtag', 'oeffentlich', 'privat'].includes(a.id));
  const low = body.toLowerCase();
  for (const a of eigene) if (a.label && a.label.length > 2 && low.includes(a.label.toLowerCase())) return { art: a.id, sicher: true };
  for (const [id, re] of ART_REGELN) if (re.test(body)) return { art: id, sicher: id !== 'privat' };
  return null;
}

/**
 * Erkennt die Eckdaten einer Anfrage.
 * @returns {{ name, email, telefon, datum, beginn, ende, stunden, art, location, adresse, gaeste, kanal, weitereDaten: string[], gefunden: Record<string, boolean>, unsicher: Record<string, boolean> }}
 */
function erkenneAnfrage(text, o = {}) {
  const heute = o.heute || todayISO(), firma = o.firma || {};
  const eigeneNamen = [firma.inhaber, firma.name, 'raphx', 'dj raphx'].filter(Boolean).map(s => String(s).toLowerCase());
  const v = vorbereiten(text, eigeneNamen), body = v.body;
  const r = { name: '', email: '', telefon: '', datum: '', beginn: '', ende: '', stunden: 0, art: '', location: '', adresse: '', gaeste: '', kanal: '', weitereDaten: [], gefunden: {}, unsicher: {} };
  const setze = (k, wert, sicher) => { if (!wert) return; r[k] = wert; r.gefunden[k] = true; if (!sicher) r.unsicher[k] = true; };

  // Kanal
  setze('kanal', v.whatsapp ? 'WhatsApp' : v.email || /[\w.%+-]+@[\w.-]+\.[a-z]{2,}/i.test(body) && /^(?:hallo|hi|liebe|lieber|sehr geehrte|grüß|servus)/im.test(body) && /grüß|grüss|mfg/i.test(body) ? 'E-Mail' : '', true);

  // Name: WhatsApp-Absender oder E-Mail-Kopf sind am verlässlichsten
  const kopf = v.absender.find(n => istName(n.replace(/[~]/g, '').trim()) || /^\+?\d[\d\s]+$/.test(n)) || v.kopfNamen.find(istName);
  const nt = nameAusText(body, eigeneNamen);
  if (kopf && !/^\+?\d[\d\s]+$/.test(kopf)) setze('name', kopf.replace(/[~]/g, '').trim(), true);
  else if (nt) setze('name', nt.name, nt.sicher);

  // Kontakt
  const k = kontakt(body + '\n' + v.kopfMails.join('\n') + '\n' + v.absender.join('\n'), firma);
  setze('email', k.email || v.kopfMails.find(m => m.toLowerCase() !== String(firma.email || '').toLowerCase()) || '', true);
  setze('telefon', k.telefon, true);

  // Datum: erstes Datum in der Zukunft; mehrere verschiedene → bitte prüfen
  const ds = datumKandidaten(body, heute), zukunft = ds.filter(d => d.iso >= heute);
  const versch = [...new Set(zukunft.map(d => d.iso))];
  if (zukunft.length) { setze('datum', zukunft[0].iso, versch.length === 1 && zukunft[0].mitJahr); r.weitereDaten = versch.slice(1); }
  else if (ds.length) setze('datum', ds[0].iso, false);

  // Uhrzeit
  const z = zeiten(body.replace(/(?<![\d.])\d{1,2}\.\d{1,2}\.(?:\d{2,4})?/g, ' '));
  if (z) {
    setze('beginn', z.beginn, z.sicher);
    if (z.ende) setze('ende', z.ende, z.sicher);
    else if (z.beginn) { const [h, mi] = z.beginn.split(':').map(Number); setze('ende', `${pad((h + 5) % 24)}:${pad(mi)}`, false); }
    if (r.beginn && r.ende) r.stunden = stundenAusZeit(r.beginn, r.ende);
  }

  // Location
  const l = location(body);
  if (l) { setze('location', l.name, l.sicher); setze('adresse', l.adresse, l.sicher); }

  // Veranstaltungsart
  const a = art(body);
  if (a) setze('art', a.art, a.sicher);

  // Gäste
  const gm = /(?:ca\.?\s*|circa\s*|etwa\s*|rund\s*|um die\s*)?(\d{2,4})\s*(?:-\s*\d{2,4}\s*)?(?:gäste|gaeste|personen|leute|pax|teilnehmer|erwachsene)/i.exec(body);
  if (gm) setze('gaeste', gm[0].trim(), true);
  return r;
}

export {
  erkenneAnfrage
};
