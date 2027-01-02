// DJ RAPHX Admin-Dashboard – alle Kennzahlen aus den echten Daten (Webseiten-Anfragen, Buchhaltung, Webseiten-Kalender).
// Ohne Oberfläche und ohne Schreibzugriff: liest nur. Geld in Cent, Datum als ISO „JJJJ-MM-TT“, Zeitzone Europe/Vienna.
// Rechnet mit dem Rechenkern der Buchhaltung (core.js), damit alle Beträge mit der Buchhaltung übereinstimmen.
import { setzeD } from './buchhaltung/base.js';
import {
  addDays, artenListe, ausZahlungen, beauftragt, defaultData, direkt, gigCalc, gigWerte, kalEintraege,
  konflikte, monatWerte, newGig, stornoRe, vormerkungAktiv
} from './buchhaltung/core.js';

// ----- Zeit (Europe/Vienna) -----
const TZ = 'Europe/Vienna';
const teile = (t, o) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', ...o }).formatToParts(t).map(p => [p.type, p.value]));
export function jetztWien(t = new Date()) {
  const p = teile(t, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  return { iso: `${p.year}-${p.month}-${p.day}`, stunde: +p.hour % 24, minute: +p.minute };
}
// Kopfzeile: „Sa. 2. Jän. 04:01“ (Wiener Zeit)
const WT_K = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];
const MON_UHR = ['Jän.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
export function uhrText(t = new Date()) {
  const p = teile(t, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const wt = new Date(Date.UTC(+p.year, +p.month - 1, +p.day)).getUTCDay();
  return `${WT_K[wt]} ${+p.day}. ${MON_UHR[+p.month - 1]} ${String(+p.hour % 24).padStart(2, '0')}:${p.minute}`;
}
// Begrüßung nach Uhrzeit: 0–5 Hallo, 5–11 Guten Morgen, 11–14 Schönen Mittag, 14–18 Guten Tag, 18–24 Guten Abend
export function begruessung(stunde) {
  return stunde < 5 ? 'Hallo' : stunde < 11 ? 'Guten Morgen' : stunde < 14 ? 'Schönen Mittag' : stunde < 18 ? 'Guten Tag' : 'Guten Abend';
}
// Wandzeit in Wien → Zeitpunkt (ms)
export function wienZeit(iso, hhmm = '00:00') {
  const [y, m, d] = iso.split('-').map(Number), [h, mi] = (hhmm || '00:00').split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h || 0, mi || 0);
  const p = teile(new Date(guess), { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const wand = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
  return guess - (wand - guess);
}
// SQLite datetime('now') ist UTC: „JJJJ-MM-TT HH:MM:SS“
export const sqlZeit = s => (s ? Date.parse(String(s).replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? '' : 'Z')) : NaN);
export const sqlTagWien = s => { const t = sqlZeit(s); return isFinite(t) ? jetztWien(new Date(t)).iso : ''; };
const minusJahr = iso => `${+iso.slice(0, 4) - 1}${iso.slice(4)}`.replace(/-02-29$/, '-02-28');
const imBereich = (iso, von, bis) => !!iso && iso >= von && iso <= bis;

// ----- Formate (Österreich) -----
const EUR0 = new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, minimumFractionDigits: 0 });
const EUR2 = new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' });
export const euro = (c, genau) => (genau ? EUR2 : EUR0).format((c || 0) / 100);
export const datum = iso => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '–');
export const datumLang = iso => (iso ? new Intl.DateTimeFormat('de-AT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z')) : '–');
export const MON_K = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
export const MONATE = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

// ----- Zeitraum -----
// art: 'jahr' | 'q1'…'q4' | 'm1'…'m12'
export function zeitraum(jahr, art, heute) {
  const y = +jahr; let von = `${y}-01-01`, bis = `${y}-12-31`, name = `Jahr ${y}`;
  if (/^q[1-4]$/.test(art)) { const q = +art[1]; von = `${y}-${String(q * 3 - 2).padStart(2, '0')}-01`; bis = new Date(Date.UTC(y, q * 3, 0)).toISOString().slice(0, 10); name = `${q}. Quartal ${y}`; }
  if (/^m\d{1,2}$/.test(art)) { const m = +art.slice(1); von = `${y}-${String(m).padStart(2, '0')}-01`; bis = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); name = `${MONATE[m - 1]} ${y}`; }
  // Vorjahresvergleich: gleicher Zeitraum ein Jahr davor; läuft der Zeitraum gerade, beide nur bis heute
  const laeuft = heute >= von && heute <= bis;
  const vglBis = laeuft ? heute : bis;
  return { von, bis, name, laeuft, vgl: { von, bis: vglBis }, vj: { von: minusJahr(von), bis: minusJahr(vglBis) } };
}

// ----- Daten vorbereiten (wie die Buchhaltung beim Laden, aber ohne zu speichern) -----
export function buchhaltungVorbereiten(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.gigs)) return null;
  const def = defaultData();
  const D = Object.assign(def, d);
  D.settings = Object.assign(defaultData().settings, d.settings || {});
  for (const k of ['kunden', 'gigs', 'ausgaben', 'anlagen', 'privat', 'kassa', 'termine', 'vermietungen']) if (!Array.isArray(D[k])) D[k] = [];
  D.gigs = D.gigs.map(g => { const n = newGig(); const x = { ...n, ...g }; x.show = Object.assign(n.show, g.show); x.verl = Object.assign(n.verl, g.verl); x.zahlungen = g.zahlungen || []; x.mahnungen = g.mahnungen || {}; return x; });
  setzeD(D);
  return D;
}

const kundeVon = (D, g) => (D.kunden || []).find(k => k.id === g.kundeId) || {};
const kundeName = (D, g) => { const k = kundeVon(D, g); return k.name || k.firma || ''; };
const artName = id => (artenListe().find(a => a.id === id) || { label: 'Veranstaltung' }).label;
const istBestaetigt = g => beauftragt(g) && !g.abgesagt;
const mitDatum = g => !g.datumOffen && /^\d{4}-\d{2}-\d{2}$/.test(g.datum || '');
const anfrageTag = g => (g.created || g.datum || '').slice(0, 10);
// Webseiten-Anfragen stehen in der Tabelle „bookings“; Gigs mit Kanal „Webseite“ sind meist dieselben Anfragen, darum nicht doppelt zählen
const gigAlsAnfrage = g => (g.kanal || '') !== 'Webseite';

// ----- Herkunft -----
export const QUELLEN = ['Google', 'Instagram', 'Facebook', 'Weiterempfehlung', 'Direkter Webseitenaufruf', 'Sonstige', 'Unbekannt'];
export function quelleKategorie(q) {
  const s = String(q || '').trim().toLowerCase();
  if (!s) return 'Unbekannt';
  if (s.includes('google')) return 'Google';
  if (s.includes('instagram')) return 'Instagram';
  if (s.includes('facebook')) return 'Facebook';
  if (/empfehlung|empfohlen|freund|bekannt/.test(s)) return 'Weiterempfehlung';
  if (s.includes('direkt') || s === 'webseite') return 'Direkter Webseitenaufruf';
  return 'Sonstige';
}

// ----- Kennzahlen für einen Zeitraum -----
function werte(D, B, von, bis, heute) {
  const r = { anfragen: 0, anfragenOffen: 0, bestaetigt: 0, abgeschlossen: 0, umsatz: 0, erhalten: 0, ausgaben: 0, gewinn: 0, gage: 0, gagenAnzahl: 0 };
  for (const b of B) { const t = sqlTagWien(b.created_at); if (imBereich(t, von, bis)) { r.anfragen++; if ((b.status || 'new') === 'new') r.anfragenOffen++; } }
  if (D) {
    for (const g of D.gigs) {
      if (gigAlsAnfrage(g) && imBereich(anfrageTag(g), von, bis)) { r.anfragen++; if (!g.abgesagt && !beauftragt(g) && !(g.angebot && g.angebot.status === 'gesendet')) r.anfragenOffen++; }
      if (!mitDatum(g) || !imBereich(g.datum, von, bis)) continue;
      const zaehlt = beauftragt(g) && (!g.abgesagt || stornoRe(g));
      if (zaehlt) r.umsatz += gigWerte(g, D, heute).erloes;
      if (istBestaetigt(g)) { r.bestaetigt++; r.gage += gigWerte(g, D, heute).erloes; r.gagenAnzahl++; if (g.datum < heute) r.abgeschlossen++; }
    }
    const bisZ = bis < heute ? bis : heute; // Zahlungen nur bis heute
    for (const g of D.gigs) { for (const z of g.zahlungen || []) if (imBereich(z.datum, von, bisZ)) r.erhalten += +z.betrag || 0; for (const t of g.trinkgeld || []) if (imBereich(t.datum, von, bisZ)) r.erhalten += +t.betrag || 0; }
    for (const v of D.vermietungen || []) for (const z of v.zahlungen || []) if (imBereich(z.datum, von, bisZ)) r.erhalten += +z.betrag || 0;
    for (const a of D.ausgaben) for (const z of ausZahlungen(a)) if (imBereich(z.datum, von, bisZ)) r.ausgaben += +z.betrag || 0;
  }
  r.gewinn = r.erhalten - r.ausgaben;
  r.gageSchnitt = r.gagenAnzahl ? Math.round(r.gage / r.gagenAnzahl) : 0;
  return r;
}

const prozent = (a, b) => (b ? Math.round((a - b) / Math.abs(b) * 100) : null);

// Offene und überfällige Beträge (aktueller Stand)
function offenePosten(D, heute) {
  const L = [];
  if (!D) return L;
  for (const g of D.gigs) {
    if (!beauftragt(g) || (g.abgesagt && !stornoRe(g))) continue;
    const c = gigCalc(g, D.settings, heute);
    const re = g.rechnung && g.rechnung.status === 'freigegeben';
    const anzOffen = !direkt(g) && !g.abgesagt && c.f[0] && c.f[0].offen > 0 && g.datum >= heute ? c.f[0] : null;
    L.push({ g, c, re, offen: Math.max(0, c.offen), ueberfaellig: c.ueberfaellig, anz: anzOffen });
  }
  return L;
}

export function kennzahlen(D, B, Z, heute) {
  const akt = werte(D, B, Z.von, Z.bis, heute), vgl = werte(D, B, Z.vgl.von, Z.vgl.bis, heute), vj = werte(D, B, Z.vj.von, Z.vj.bis, heute);
  const op = offenePosten(D, heute).filter(x => x.re && x.offen > 0);
  const ueber = op.filter(x => x.ueberfaellig > 0);
  const dif = k => prozent(vgl[k], vj[k]);
  return {
    akt, vj,
    offeneRechnungen: { anzahl: op.length, summe: op.reduce((s, x) => s + x.offen, 0), ueberfaellig: ueber.length, ueberSumme: ueber.reduce((s, x) => s + x.ueberfaellig, 0) },
    veraenderung: { anfragen: dif('anfragen'), bestaetigt: dif('bestaetigt'), umsatz: dif('umsatz'), abgeschlossen: dif('abgeschlossen'), gageSchnitt: dif('gageSchnitt'), ausgaben: dif('ausgaben'), gewinn: dif('gewinn') },
  };
}

// ----- Bestätigte Veranstaltungen ab heute -----
function zahlungsstatus(c) {
  if (c.offen <= 0) return { text: 'Bezahlt', ton: 'gruen' };
  if (c.ueberfaellig > 0) return { text: `Überfällig ${euro(c.ueberfaellig, true)}`, ton: 'rot' };
  if (c.bezahlt > 0) return { text: `Teilweise bezahlt, offen ${euro(c.offen, true)}`, ton: 'blau' };
  return { text: `Offen ${euro(c.offen, true)}`, ton: 'blau' };
}
function anzahlungsstatus(g, c, heute) {
  if (direkt(g)) return { text: 'Keine Anzahlung (nur Rechnung)', ton: 'grau' };
  const f = c.f[0];
  if (!f) return { text: 'Nicht festgelegt', ton: 'grau' };
  const name = /vorauszahlung/i.test(f.label) ? 'Vorauszahlung' : 'Anzahlung';
  if (f.offen <= 0) return { text: `${name} bezahlt`, ton: 'gruen' };
  if (f.faellig < heute) return { text: `${name} überfällig (${euro(f.offen, true)})`, ton: 'rot' };
  return { text: `${name} ${euro(f.offen, true)} offen bis ${datum(f.faellig)}`, ton: 'blau' };
}
export function kommendeVeranstaltungen(D, heute, jetzt = Date.now()) {
  if (!D) return [];
  return D.gigs.filter(g => istBestaetigt(g) && mitDatum(g) && g.datum >= heute)
    .map(g => {
      const c = gigCalc(g, D.settings, heute), k = kundeVon(D, g);
      const start = wienZeit(g.datum, g.beginn || '00:00');
      let ende = wienZeit(g.datum, g.ende || '23:59'); if (ende <= start) ende += 864e5;
      return {
        id: g.id, datum: g.datum, beginn: g.beginn || '', ende: g.ende || '', start, endeZeit: ende,
        art: artName(g.art), titel: (g.titel || '').trim() || `${artName(g.art)}${kundeName(D, g) ? ' · ' + kundeName(D, g) : ''}`,
        kunde: kundeName(D, g) || 'Kunde ohne Namen', telefon: k.telefon || '', email: k.email || '',
        ort: [g.location && g.location.name, g.location && g.location.adresse].filter(Boolean).join(', '),
        adresse: (g.location && (g.location.adresse || g.location.name)) || '',
        gage: gigWerte(g, D, heute).erloes, zahlung: zahlungsstatus(c), anzahlung: anzahlungsstatus(g, c, heute),
        tage: Math.round((Date.parse(g.datum) - Date.parse(heute)) / 864e5),
      };
    })
    .filter(x => x.endeZeit > jetzt)
    .sort((a, b) => a.start - b.start);
}

// ----- Neue (unbeantwortete) Anfragen -----
export function neueAnfragen(D, B, jetzt = Date.now()) {
  const L = [];
  for (const b of B) {
    if ((b.status || 'new') !== 'new') continue;
    const t = sqlZeit(b.created_at);
    L.push({ schluessel: 'b' + b.id, bookingId: b.id, name: b.name || '–', datum: b.event_date || '', art: b.event_type || '–', ort: '', eingang: t, herkunft: b.quelle || 'Unbekannt', kanal: 'Webseite', stunden: isFinite(t) ? (jetzt - t) / 36e5 : 0 });
  }
  if (D) for (const g of D.gigs) {
    if (!gigAlsAnfrage(g) || g.abgesagt || beauftragt(g) || g.angebot) continue;
    const t = g.created ? wienZeit(g.created.slice(0, 10), g.created.slice(11, 16) || '00:00') : NaN;
    L.push({ schluessel: 'g' + g.id, gigId: g.id, name: kundeName(D, g) || 'Neue Anfrage', datum: g.datumOffen ? '' : g.datum, art: artName(g.art), ort: (g.location && (g.location.name || g.location.adresse)) || '', eingang: t, herkunft: g.kanal || 'Unbekannt', kanal: 'Buchhaltung', stunden: isFinite(t) ? (jetzt - t) / 36e5 : 0 });
  }
  return L.sort((a, b) => (b.eingang || 0) - (a.eingang || 0));
}

// ----- Aufgaben (automatisch) -----
export function autoAufgaben(D, B, heute, jetzt = Date.now()) {
  const A = [], add = (prio, gruppe, titel, text, ziel) => A.push({ prio, gruppe, titel, text, ziel });
  for (const x of neueAnfragen(D, B, jetzt)) add(x.stunden > 24 ? 'hoch' : 'mittel', 'Unbeantwortete Anfrage', x.name, `${x.art}${x.datum ? ' am ' + datum(x.datum) : ''} · seit ${dauer(x.stunden)}`, x.bookingId ? { tab: 'bookings', id: x.bookingId } : { buchhaltung: 'gig-' + x.gigId });
  if (!D) return A;
  for (const g of D.gigs) {
    const name = kundeName(D, g) || artName(g.art);
    if (!g.abgesagt && g.angebot && g.angebot.status === 'gesendet') add('mittel', 'Offenes Angebot', name, `${artName(g.art)}${mitDatum(g) ? ' am ' + datum(g.datum) : ''} · gesendet ${datum(g.angebot.datum)}`, { buchhaltung: 'gig-' + g.id });
  }
  for (const x of offenePosten(D, heute)) {
    const g = x.g, name = kundeName(D, g) || artName(g.art);
    if (x.ueberfaellig > 0) add('hoch', x.re ? 'Überfällige Rechnung' : 'Überfällige Zahlung', name, `${euro(x.ueberfaellig, true)} überfällig · ${artName(g.art)} am ${datum(g.datum)}`, { buchhaltung: 'gig-' + g.id });
    else if (x.re && x.offen > 0) add('mittel', 'Offene Rechnung', name, `${euro(x.offen, true)} offen · Rechnung ${g.rechnung.nummer || ''}`.trim(), { buchhaltung: 'gig-' + g.id });
    else if (x.anz) add(x.anz.faellig <= addDays(heute, 7) ? 'mittel' : 'niedrig', 'Ausstehende Anzahlung', name, `${euro(x.anz.offen, true)} fällig bis ${datum(x.anz.faellig)}`, { buchhaltung: 'gig-' + g.id });
  }
  for (const g of D.gigs) {
    if (!istBestaetigt(g) || !mitDatum(g)) continue;
    const name = kundeName(D, g) || artName(g.art), k = kundeVon(D, g);
    if (g.datum >= heute) {
      const fehlt = [];
      if (!(g.location && (g.location.name || g.location.adresse))) fehlt.push('Ort');
      if (!g.beginn || !g.ende) fehlt.push('Uhrzeit');
      if (!k.telefon && !k.email) fehlt.push('Kontakt');
      if (fehlt.length) add(g.datum <= addDays(heute, 14) ? 'hoch' : 'niedrig', 'Fehlende Veranstaltungsinfos', name, `${datum(g.datum)}: ${fehlt.join(', ')} fehlt`, { buchhaltung: 'gig-' + g.id });
    } else {
      if (!g.rechnung || g.rechnung.status !== 'freigegeben') add('mittel', 'Veranstaltung abschließen', name, `${artName(g.art)} am ${datum(g.datum)} · Rechnung fehlt`, { buchhaltung: 'gig-' + g.id });
      else if (g.datum >= addDays(heute, -30) && !(g.nach && g.nach.danke)) add('niedrig', 'Bewertungsanfrage', name, `Dankes-Mail mit Bitte um Google-Bewertung · ${datum(g.datum)}`, { buchhaltung: 'gig-' + g.id });
    }
  }
  for (const t of D.termine || []) {
    if (t.typ !== 'termin' || !t.von || t.von < heute || t.von > addDays(heute, 14)) continue;
    add(t.von <= addDays(heute, 2) ? 'mittel' : 'niedrig', 'Anstehender Termin', (t.titel || 'Termin').trim(), `${datum(t.von)}${t.ganztags === false && t.beginn ? ' um ' + t.beginn + ' Uhr' : ''}${t.notiz ? ' · ' + t.notiz : ''}`, { buchhaltung: 'kalender' });
  }
  const rang = { hoch: 0, mittel: 1, niedrig: 2 };
  return A.sort((a, b) => rang[a.prio] - rang[b.prio]);
}
export const dauer = h => (h < 1 ? `${Math.max(1, Math.round(h * 60))} Min.` : h < 48 ? `${Math.floor(h)} Std.` : `${Math.floor(h / 24)} Tagen`);

// ----- Umsatzentwicklung -----
export function umsatzVerlauf(D, jahr, heute) {
  const mon = [];
  for (let m = 1; m <= 12; m++) {
    const a = D ? monatWerte(D, jahr, m) : { sE: 0, sA: 0 }, v = D ? monatWerte(D, jahr - 1, m) : { sE: 0, sA: 0 };
    mon.push({ ein: a.sE, aus: a.sA, gewinn: a.sE - a.sA, zukunft: 0, vjEin: v.sE, vjAus: v.sA, vjGewinn: v.sE - v.sA });
  }
  let ueberfaellig = 0;
  if (D) for (const g of D.gigs) {
    if (!beauftragt(g) || (g.abgesagt && !stornoRe(g))) continue;
    const c = gigCalc(g, D.settings, heute);
    for (const f of c.f) {
      if (!(f.offen > 0)) continue;
      if (f.faellig < heute) { ueberfaellig += f.offen; continue; }
      if (+f.faellig.slice(0, 4) === +jahr) mon[+f.faellig.slice(5, 7) - 1].zukunft += f.offen;
    }
  }
  return { mon, ueberfaellig };
}
export function jahresVerlauf(D, bisJahr, n = 5) {
  const L = [];
  for (let y = bisJahr - n + 1; y <= bisJahr; y++) {
    let ein = 0, aus = 0;
    if (D) for (let m = 1; m <= 12; m++) { const w = monatWerte(D, y, m); ein += w.sE; aus += w.sA; }
    L.push({ jahr: y, ein, aus, gewinn: ein - aus });
  }
  return L;
}

// ----- Herkunft, Buchungsquote, Veranstaltungsarten -----
const BOOK_OK = ['confirmed', 'done'];
export function herkunft(D, B, von, bis, heute) {
  const K = Object.fromEntries(QUELLEN.map(q => [q, { quelle: q, anfragen: 0, gebucht: 0, umsatz: 0 }]));
  for (const b of B) { if (!imBereich(sqlTagWien(b.created_at), von, bis)) continue; const x = K[quelleKategorie(b.quelle)]; x.anfragen++; if (BOOK_OK.includes(b.status)) x.gebucht++; }
  if (D) for (const g of D.gigs) {
    const x = K[quelleKategorie(g.kanal)];
    if (gigAlsAnfrage(g) && imBereich(anfrageTag(g), von, bis)) { x.anfragen++; if (beauftragt(g)) x.gebucht++; }
    // Umsatz wie bei den Kennzahlen nach Veranstaltungsdatum
    if (mitDatum(g) && imBereich(g.datum, von, bis) && beauftragt(g) && (!g.abgesagt || stornoRe(g))) x.umsatz += gigWerte(g, D, heute).erloes;
  }
  const L = Object.values(K), sum = L.reduce((s, x) => s + x.anfragen, 0);
  for (const x of L) { x.anteil = sum ? x.anfragen / sum * 100 : 0; x.quote = x.anfragen ? Math.round(x.gebucht / x.anfragen * 100) : null; }
  return { liste: L, summe: sum };
}
export function buchungsquote(D, B, von, bis) {
  const r = { gesamt: 0, bestaetigt: 0, abgesagt: 0, offen: 0, antwortStd: null, antwortAnzahl: 0 };
  let sumH = 0;
  for (const b of B) {
    if (!imBereich(sqlTagWien(b.created_at), von, bis)) continue;
    r.gesamt++;
    if (BOOK_OK.includes(b.status)) r.bestaetigt++; else if (b.status === 'cancelled') r.abgesagt++; else r.offen++;
    const a = sqlZeit(b.beantwortet_at), e = sqlZeit(b.created_at);
    if (isFinite(a) && isFinite(e) && a >= e) { sumH += (a - e) / 36e5; r.antwortAnzahl++; }
  }
  if (D) for (const g of D.gigs) {
    if (!gigAlsAnfrage(g) || !imBereich(anfrageTag(g), von, bis)) continue;
    r.gesamt++;
    if (g.abgesagt) r.abgesagt++; else if (beauftragt(g)) r.bestaetigt++; else r.offen++;
  }
  r.quote = r.gesamt ? Math.round(r.bestaetigt / r.gesamt * 100) : null;
  if (r.antwortAnzahl) r.antwortStd = sumH / r.antwortAnzahl;
  return r;
}
export function veranstaltungsarten(D, von, bis, heute) {
  if (!D) return { liste: [], summe: 0 };
  const K = {};
  for (const a of artenListe()) K[a.id] = { id: a.id, name: a.label, anzahl: 0, umsatz: 0 };
  for (const g of D.gigs) {
    if (!istBestaetigt(g) || !mitDatum(g) || !imBereich(g.datum, von, bis)) continue;
    const x = K[g.art] || (K[g.art] = { id: g.art, name: artName(g.art), anzahl: 0, umsatz: 0 });
    x.anzahl++; x.umsatz += gigWerte(g, D, heute).erloes;
  }
  const L = Object.values(K), sum = L.reduce((s, x) => s + x.anzahl, 0);
  for (const x of L) { x.schnitt = x.anzahl ? Math.round(x.umsatz / x.anzahl) : 0; x.anteil = sum ? x.anzahl / sum * 100 : 0; }
  return { liste: L.sort((a, b) => b.anzahl - a.anzahl || b.umsatz - a.umsatz), summe: sum };
}

// ----- Jahresziele: aktuelle Werte -----
export function zielIstwerte(D, B, jahr, heute) {
  const w = werte(D, B, `${jahr}-01-01`, `${jahr}-12-31`, heute);
  let hochzeiten = 0;
  if (D) for (const g of D.gigs) if (istBestaetigt(g) && mitDatum(g) && g.datum.startsWith(String(jahr)) && g.art === 'hochzeit') hochzeiten++;
  return { umsatz: w.umsatz, gewinn: w.gewinn, auftritte: w.bestaetigt, hochzeiten, anfragen: w.anfragen };
}

// ----- Kalender -----
// typ: anfrage (blau), bestaetigt (grün), gesperrt (rot), erledigt (grau), termin (eigener Termin)
export function kalenderMonat(D, B, E, jahr, monat, heute) {
  const von = `${jahr}-${String(monat).padStart(2, '0')}-01`, bis = new Date(Date.UTC(jahr, monat, 0)).toISOString().slice(0, 10);
  const T = {}, add = (d, e) => (T[d] = T[d] || []).push(e);
  const gebuchteTage = new Set();
  if (D) for (const e of kalEintraege(D, von, bis, heute)) {
    let typ = e.typ === 'sperre' ? 'gesperrt' : e.typ === 'bestaetigt' ? (e.datum < heute ? 'erledigt' : 'bestaetigt') : e.typ === 'termin' ? 'termin' : 'anfrage';
    if (e.typ === 'bestaetigt') gebuchteTage.add(e.datum);
    add(e.datum, { typ, titel: e.titel, sub: e.sub || '', zeit: e.beginn ? `${e.beginn}${e.ende ? '–' + e.ende : ''}` : '', ziel: e.gig ? { buchhaltung: 'gig-' + e.gig.id } : { buchhaltung: 'kalender' } });
  }
  for (const b of B) if ((b.status || 'new') === 'new' && imBereich(b.event_date, von, bis)) add(b.event_date, { typ: 'anfrage', titel: b.name || 'Anfrage', sub: `${b.event_type || ''} · Webseiten-Anfrage`, zeit: '', ziel: { tab: 'bookings', id: b.id } });
  for (const e of E || []) if (imBereich(e.date, von, bis) && !gebuchteTage.has(e.date)) add(e.date, { typ: e.date < heute ? 'erledigt' : 'bestaetigt', titel: e.title, sub: [e.location, e.oeffentlich ? 'öffentlich' : 'privat', 'Webseiten-Kalender'].filter(Boolean).join(' · '), zeit: e.zeit ? `${e.zeit}${e.zeit_bis ? '–' + e.zeit_bis : ''}` : '', ziel: { tab: 'calendar' } });
  return { von, bis, tage: T };
}

// ----- Benachrichtigungen -----
export function benachrichtigungen(D, B, einst, heute, jetzt = Date.now()) {
  const N = [], add = (id, typ, titel, text, ziel, zeit) => N.push({ id, typ, titel, text, ziel, zeit: zeit || 0 });
  for (const b of B) if ((b.status || 'new') === 'new') add('anf-' + b.id, 'anfrage', 'Neue Buchungsanfrage', `${b.name || '–'} · ${b.event_type || ''}${b.event_date ? ' am ' + datum(b.event_date) : ''}`, { tab: 'bookings', id: b.id }, sqlZeit(b.created_at));
  if (D) {
    const ab = addDays(heute, -14);
    for (const g of D.gigs) for (const z of g.zahlungen || []) if (z.datum >= ab && z.datum <= heute) add(`zahl-${g.id}-${z.id || z.datum + '-' + z.betrag}`, 'zahlung', 'Zahlung eingegangen', `${euro(z.betrag, true)} von ${kundeName(D, g) || artName(g.art)} am ${datum(z.datum)}`, { buchhaltung: 'gig-' + g.id }, wienZeit(z.datum, '12:00'));
    for (const x of offenePosten(D, heute)) if (x.re && x.ueberfaellig > 0) add(`ueber-${x.g.id}`, 'ueberfaellig', 'Rechnung überfällig', `${kundeName(D, x.g) || artName(x.g.art)}: ${euro(x.ueberfaellig, true)}`, { buchhaltung: 'gig-' + x.g.id }, wienZeit(heute));
    for (const g of D.gigs) if (istBestaetigt(g) && mitDatum(g) && g.datum >= heute && g.datum <= addDays(heute, 7)) add(`bald-${g.id}-${g.datum}`, 'veranstaltung', g.datum === heute ? 'Heute Auftritt' : 'Bevorstehende Veranstaltung', `${artName(g.art)} · ${kundeName(D, g) || ''} am ${datum(g.datum)}${g.beginn ? ' um ' + g.beginn + ' Uhr' : ''}`, { buchhaltung: 'gig-' + g.id }, wienZeit(g.datum, g.beginn || '00:00'));
    const gesehen = new Set();
    for (const g of D.gigs) {
      if (!istBestaetigt(g) || !mitDatum(g) || g.datum < heute || gesehen.has(g.datum)) continue;
      const k = konflikte(D, g.datum, g, heute).filter(e => e.schwer);
      if (k.length) { gesehen.add(g.datum); add(`konf-${g.datum}-${k.length}`, 'konflikt', 'Terminüberschneidung', `${datum(g.datum)}: ${k.map(e => e.text).join(' · ')}`, { buchhaltung: 'gig-' + g.id }, wienZeit(g.datum)); }
    }
    const gebucht = new Set(D.gigs.filter(g => istBestaetigt(g) && mitDatum(g)).map(g => g.datum));
    for (const b of B) if ((b.status || 'new') === 'new' && b.event_date >= heute && gebucht.has(b.event_date)) add(`konfb-${b.id}`, 'konflikt', 'Terminüberschneidung', `Anfrage von ${b.name || '–'} für ${datum(b.event_date)}: an diesem Tag bist du schon gebucht`, { tab: 'bookings', id: b.id }, sqlZeit(b.created_at));
  }
  for (const a of (einst && einst.aufgaben) || []) if (!a.erledigt && a.faellig && a.faellig <= heute) add(`auf-${a.id}-${a.faellig}`, 'aufgabe', a.faellig < heute ? 'Aufgabe überfällig' : 'Aufgabe heute fällig', a.titel, { aufgabe: a.id }, wienZeit(a.faellig));
  const jahr = +heute.slice(0, 4), Z = ((einst && einst.ziele) || {})[jahr] || {}, ist = zielIstwerte(D, B, jahr, heute);
  const zk = { umsatz: 'Umsatzziel', gewinn: 'Gewinnziel', auftritte: 'Ziel Auftritte', hochzeiten: 'Ziel Hochzeiten', anfragen: 'Ziel Buchungsanfragen' };
  for (const [k, name] of Object.entries(zk)) { const soll = zielWert(k, Z[k]); if (soll > 0 && ist[k] >= soll) add(`ziel-${jahr}-${k}`, 'ziel', 'Jahresziel erreicht', `${name} ${jahr} erreicht`, { bereich: 'ziele' }, wienZeit(heute)); }
  const bSoll = zielWert('bewertungen', Z.bewertungen), bIst = +Z.bewertungenIst || 0;
  if (bSoll > 0 && bIst >= bSoll) add(`ziel-${jahr}-bewertungen`, 'ziel', 'Jahresziel erreicht', `Ziel Google-Bewertungen ${jahr} erreicht`, { bereich: 'ziele' }, wienZeit(heute));
  return N.sort((a, b) => b.zeit - a.zeit);
}
// Zielwert aus der Eingabe: Geldziele in € → Cent
export const zielWert = (k, v) => { const n = parseFloat(String(v ?? '').replace(/\./g, '').replace(',', '.')); if (!isFinite(n) || n <= 0) return 0; return k === 'umsatz' || k === 'gewinn' ? Math.round(n * 100) : n; };

export { vormerkungAktiv };

// ----- Vorbereitung eines Auftritts (nur Punkte, die aus den Daten eindeutig ablesbar sind) -----
// → { punkte: [{ l, ok }], fertig, gesamt, prozent } oder null, wenn der Gig nicht gefunden wird
export function vorbereitung(D, id) {
  const g = D && (D.gigs || []).find(x => x.id === id);
  if (!g) return null;
  const c = gigCalc(g, D.settings), a = g.ablauf || {}, f = c.f && c.f[0];
  const P = [{ l: 'Angebot angenommen', ok: beauftragt(g) }];
  if (g.angebot && !direkt(g)) P.push({ l: 'Angebot unterschrieben', ok: !!g.angebot.signiert });
  if (f) P.push({ l: /vorauszahlung/i.test(f.label || '') ? 'Vorauszahlung erhalten' : 'Anzahlung erhalten', ok: f.offen <= 0 });
  P.push({ l: 'Ablauf abgestimmt', ok: !!a.basis });
  P.push({ l: 'Musikwünsche erhalten', ok: !!(String(a.wuensche || '').trim() || String(a.playlist || '').trim() || String(a.playlistLink || '').trim()) });
  const fertig = P.filter(p => p.ok).length;
  return { punkte: P, fertig, gesamt: P.length, prozent: Math.round(fertig / P.length * 100) };
}
