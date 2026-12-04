// DJ RaphX Buchhaltung – Rechenkern: Preise, Nummernkreise, Zahlungen, Raten, AfA, Monats- und Jahreswerte (ohne Oberfläche)
import { D } from './base.js';

// ===== CORE: Formate, Datenmodell, Berechnungen (ohne DOM) =====
const MONATE = ['Jänner','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
const MON_K = ['Jän','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];
const WTAGE = ['So','Mo','Di','Mi','Do','Fr','Sa'];
const pad = n => String(n).padStart(2, '0');
const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => toISO(new Date());
const parseISO = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return toISO(d); };
const diffDays = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);
const fmtD = s => s ? `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}` : '–';
const fmtDL = s => { if (!s) return '–'; const d = parseISO(s); return `${d.getDate()}. ${MONATE[d.getMonth()]} ${d.getFullYear()}`; };
const fmtWD = s => s ? WTAGE[parseISO(s).getDay()] : '';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const nowTS = () => { const d = new Date(); return `${toISO(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

// Geld in Cent rechnen
const C = v => Math.round((+v || 0) * 100);
function fmtNum(c, dec = 2) {
  const neg = c < 0; c = Math.abs(Math.round(c));
  const e = Math.floor(c / 100), ct = c % 100;
  const g = String(e).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (neg ? '−' : '') + g + (dec ? ',' + pad(ct) : '');
}
const eur = c => fmtNum(c) + ' €';
const eurPlain = c => (c < 0 ? '-' : '') + fmtNum(Math.abs(c)).replace(/\./g, '') ; // für CSV: 1255,00
function parseAmount(s) {
  if (s == null) return NaN;
  if (typeof s === 'number') return s;
  let t = String(s).replace(/[€\s  ]|EUR/gi, '').replace(/−/g, '-');
  if (!t) return NaN;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const v = parseFloat(t);
  return isFinite(v) ? v : NaN;
}

// ----- Stammdaten -----
const ARTEN = [
  { id: 'hochzeit', label: 'Hochzeit', tarif: 'premium' },
  { id: 'firmenfeier', label: 'Firmenfeier', tarif: 'premium' },
  { id: 'geburtstag', label: 'Geburtstag', tarif: 'standard' },
  { id: 'club', label: 'Club', tarif: 'standard' },
  { id: 'maturaball', label: 'Maturaball', tarif: 'standard' },
  { id: 'kirchtag', label: 'Kirchtag', tarif: 'standard' },
  { id: 'oeffentlich', label: 'Öffentlicher Auftrag', tarif: 'standard' },
  { id: 'privat', label: 'Private Feier', tarif: 'standard' }
];
const naechsteKundenNr = D => Math.max(20000, ...D.kunden.map(k => parseInt(k.nr, 10) || 0)) + 1;
const artenListe = () => ARTEN.concat((typeof D !== 'undefined' && D && D.settings && D.settings.arten) || []);
const artLabel = id => (artenListe().find(a => a.id === id) || { label: 'Veranstaltung' }).label;
const KANAELE = ['WhatsApp', 'Instagram', 'Facebook', 'TikTok', 'Webseite', 'Telefon', 'E-Mail', 'Empfehlung', 'Messe', 'Sonstiges'];
const KATEGORIEN = ['Showtechnik / Technikmiete', 'Fahrtkosten / Kfz', 'Musik & Lizenzen', 'Equipment & Zubehör', 'Software & Abos', 'Werbung & Marketing', 'Telefon & Internet', 'Versicherung', 'Gebühren & Beiträge', 'SVS-Beiträge', 'Sonstiges'];
const ANL_KAT = ['DJ-Controller / Mixer', 'Lautsprecher / PA', 'Licht', 'Mikrofon', 'Computer / Laptop', 'Kabel & Zubehör', 'Case / Transport', 'Sonstiges'];
const _eig = k => (typeof D !== 'undefined' && D && D.settings && D.settings[k]) || [];
const katAusgaben = () => [...KATEGORIEN.slice(0, -1), ..._eig('katAusgaben'), KATEGORIEN[KATEGORIEN.length - 1]];
const katAnlagen = () => [...ANL_KAT.slice(0, -1), ..._eig('katAnlagen'), ANL_KAT[ANL_KAT.length - 1]];
const katOpts = (liste, aktuell) => { const l = liste.includes(aktuell) || !aktuell ? liste : [...liste, aktuell]; return [...l.map(k => [k, k]), ['__neu', '+ Eigene Kategorie …']]; };

function defaultData() {
  return {
    version: 1,
    settings: {
      firma: { name: 'DJ RaphX', inhaber: 'Raphael Taxer', strasse: 'Lina-Domenig Straße 118', plz: '9710', ort: 'Feffernitz', land: 'Österreich', email: 'dj.raphx@icloud.com', telefon: '+43 660 5459207', web: 'www.djraphx.at', iban: '', bic: '', bank: '', uid: '', steuernr: '' },
      kuHinweis: 'Umsatzsteuerbefreit – Kleinunternehmer gem. § 6 Abs. 1 Z 27 UStG',
      tarife: {
        premium: { label: 'Hochzeit & Firmenfeier', std: 100, vor: 100, verl: 110 },
        standard: { label: 'Geburtstag & öffentliche Aufträge', std: 50, vor: 50, verl: 60 }
      },
      km: 1, technik: 100, showAufschlag: 10, skonto: 3, fristTage: 7,
      erinnerung: { nach1: 3, nach2: 7 },
      vormerkTage: 7, vormerkErinnerung: 2,
      storno: { aktiv: true, frueh: 25, staffel: [{ tage: 90, prozent: 50 }, { tage: 30, prozent: 75 }, { tage: 14, prozent: 100 }], zusatz: 'Bereits geleistete Zahlungen werden angerechnet.' },
      vorlagen: {}, zubehoer: [],
      bccMich: true, kassaAnfang: 0, kassaAnfangDatum: '', arten: [], katAusgaben: [], katAnlagen: [],
      nummern: { AN: {}, RE: {}, B: {}, GU: {} }
    },
    kunden: [], gigs: [], ausgaben: [], anlagen: [], privat: [], kassa: [], termine: [], locations: [], vermietungen: []
  };
}

function nextNummer(D, typ, datum) {
  const y = String(datum || todayISO()).slice(0, 4);
  const n = (D.settings.nummern[typ][y] || 0) + 1;
  D.settings.nummern[typ][y] = n;
  return `${typ}-${y}-${String(n).padStart(3, '0')}`;
}

// --- Nummern beim Löschen: Zähler sinkt, solange die höchsten Nummern in der App gelöscht wurden und nirgends mehr verwendet werden
const NR_RE = /^([A-Z]+)-(\d{4})-(\d+)$/;
const nrText = (typ, y, n) => `${typ}-${y}-${String(n).padStart(3, '0')}`;
function nummernInGebrauch(D, ohneGig) {
  const s = new Set();
  for (const g of D.gigs) { if (g === ohneGig) continue; if (g.angebot && g.angebot.nummer) s.add(g.angebot.nummer); if (g.rechnung && g.rechnung.nummer) s.add(g.rechnung.nummer); for (const x of g.gutschriften || []) if (x.nummer) s.add(x.nummer); }
  return s;
}
// Würde die Nummer frei werden, wenn zusätzlich „weg“ (Liste von Nummern) gelöscht wird?
function wirdFrei(D, nummer, weg = [], ohneGig) {
  const m = NR_RE.exec(String(nummer || '')); if (!m) return false;
  const [, typ, y, n] = m, k = D.settings.nummern[typ]; if (!k) return false;
  const used = nummernInGebrauch(D, ohneGig), del = new Set([...(D.geloescht || []).map(x => x.nummer), ...weg]);
  for (let i = +k[y] || 0; i >= +n; i--) { const nr = nrText(typ, y, i); if (nr !== nummer && !weg.includes(nr) && (used.has(nr) || !del.has(nr))) return false; }
  return +k[y] >= +n;
}
function nummernAufraeumen(D) {
  const used = nummernInGebrauch(D), del = new Set((D.geloescht || []).map(x => x.nummer)), frei = [];
  for (const typ of ['AN', 'RE', 'GU']) for (const y of Object.keys(D.settings.nummern[typ] || {})) {
    let n = +D.settings.nummern[typ][y] || 0;
    while (n > 0) { const nr = nrText(typ, y, n); if (used.has(nr) || !del.has(nr)) break; frei.push(nr); n--; }
    D.settings.nummern[typ][y] = n;
  }
  for (const x of D.geloescht || []) if (frei.includes(x.nummer)) x.frei = true;
  return frei;
}
// Höchste tatsächlich vorhandene Nummer je Kreis (für „Zähler prüfen“)
function hoechsteNummer(D, typ, y) { let max = 0; for (const nr of nummernInGebrauch(D)) { const m = NR_RE.exec(nr); if (m && m[1] === typ && m[2] === String(y)) max = Math.max(max, +m[3]); } return max; }

function newGig(kundeId) {
  return {
    id: uid(), created: nowTS(), kundeId: kundeId || '', reAbweichend: false,
    re: { name: '', zusatz: '', strasse: '', plz: '', ort: '', uid: '' },
    kanal: 'WhatsApp', art: 'hochzeit', tarifOverride: '', datum: addDays(todayISO(), 60),
    beginn: '18:00', ende: '23:00', stunden: 5, location: { name: '', adresse: '' },
    km: 0, technik: true,
    show: { aktiv: false, status: 'angefragt', lieferant: '', beschreibung: 'Licht, Bühne & Mikrofone', einkauf: 0 },
    extra: [], notizen: '', zahlungsweise: 'regulaer', abgesagt: false,
    angebot: null, zahlungen: [], verl: { minuten: 0, bestaetigt: false, datum: '' },
    rechnung: null, verlauf: [], mahnungen: {},
    foto: { status: 'offen', notiz: '', datum: '', quelle: '' }, storno: null,
    locationId: '', bedarf: null, vorOrt: {}, pack: null, ablauf: null, trinkgeld: []
  };
}

function stundenAusZeit(b, e) {
  if (!b || !e) return 0;
  const [h1, m1] = b.split(':').map(Number), [h2, m2] = e.split(':').map(Number);
  let d = (h2 * 60 + m2) - (h1 * 60 + m1);
  if (d <= 0) d += 1440;
  return Math.round(d / 60 * 100) / 100;
}

const tarifId = g => g.tarifOverride || (artenListe().find(a => a.id === g.art) || { tarif: 'standard' }).tarif;

// Angebotspositionen live aus den Auftragsdaten
const gesetzt = v => v !== '' && v != null && isFinite(v);
function angebotLive(g, S) {
  const t = S.tarife[tarifId(g)], pr = g.preise || {}, ov = (k, d) => gesetzt(pr[k]) ? C(pr[k]) : d;
  const T = { id: tarifId(g), std: ov('std', C(t.std)), vor: ov('vor', C(t.vor)), verl: ov('verl', C(t.verl)) };
  const kmSatz = ov('km', C(S.km)), techSatz = ov('technik', C(S.technik));
  const pos = [];
  const h = +g.stunden || 0;
  if (h > 0) pos.push({ k: 'dj', text: 'DJ-Dienstleistung', detail: `${fmtNum(h * 100, h % 1 ? 2 : 0)} reguläre DJ-Stunden${g.beginn && g.ende ? ` (${g.beginn}–${g.ende} Uhr)` : ''}`, menge: h, einheit: 'Std.', preis: T.std, betrag: Math.round(h * T.std) });
  if (!g.ohneVor) pos.push({ k: 'vor', text: 'Vor- und Nachbereitung', detail: 'Organisation, Veranstaltungsplanung, Set-Liste, Angebots- und Rechnungserstellung', menge: 1, einheit: 'pausch.', preis: T.vor, betrag: T.vor });
  const km = +g.km || 0;
  if (km > 0) pos.push({ k: 'km', text: 'Fahrtkosten', detail: `${fmtNum(km * 100, km % 1 ? 2 : 0)} km à ${eur(kmSatz)}`, menge: km, einheit: 'km', preis: kmSatz, betrag: Math.round(km * kmSatz) });
  if (g.technik) pos.push({ k: 'technik', text: 'Eigene DJ-Technik', detail: 'Pauschale für DJ-Equipment', menge: 1, einheit: 'pausch.', preis: techSatz, betrag: techSatz });
  if (g.show && g.show.aktiv && g.show.status === 'angebot' && +g.show.einkauf > 0) {
    const ek = C(g.show.einkauf); const vk = gesetzt(pr.show) ? C(pr.show) : Math.round(ek * (1 + S.showAufschlag / 100));
    pos.push({ k: 'show', text: 'Showtechnik', detail: g.show.beschreibung || 'Licht, Bühne & Mikrofone', menge: 1, einheit: 'pausch.', preis: vk, betrag: vk, intern: { einkauf: ek, aufschlag: vk - ek, lieferant: g.show.lieferant } });
  }
  for (const x of g.extra || []) {
    const m = +x.menge || 0, p = C(x.preis);
    if (x.text && m) pos.push({ k: 'extra', text: x.text, detail: '', menge: m, einheit: x.einheit || 'Stk.', preis: p, betrag: Math.round(m * p) });
  }
  pos.forEach(p => { if (!p.id) p.id = p.k; }); let xi = 0; for (const p of pos) if (p.k === 'extra') p.id = 'x' + xi++;
  return { pos, summe: pos.reduce((s, p) => s + p.betrag, 0), tarif: T };
}

// Vereinbarte Leistung: Snapshot ab Versand, sonst live
function vereinbart(g, S) {
  if (g.angebot && g.angebot.status !== 'entwurf' && g.angebot.status !== 'direkt' && g.angebot.pos) return { pos: g.angebot.pos, summe: g.angebot.summe, tarif: g.angebot.tarif };
  return angebotLive(g, S);
}
function angebotGeaendert(g, S) {
  if (!g.angebot || g.angebot.status === 'entwurf' || !g.angebot.pos) return false;
  const l = angebotLive(g, S);
  return l.summe !== g.angebot.summe || JSON.stringify(l.pos.map(p => [p.text, p.detail, p.betrag])) !== JSON.stringify(g.angebot.pos.map(p => [p.text, p.detail, p.betrag]));
}
// Umsatzsteuer: ab dem eingestellten Datum regelbesteuert (Preise in der App bleiben Bruttopreise = was der Kunde zahlt)
const ustSatz = (S, datum) => (S.ust && S.ust.ab && (datum || todayISO()) >= S.ust.ab ? (+S.ust.satz || 20) : 0);
const ustTeil = (brutto, satz) => (satz ? brutto - Math.round(brutto * 100 / (100 + satz)) : 0);
const beauftragt = g => !!(g.angebot && (g.angebot.status === 'unterschrieben' || g.angebot.status === 'direkt'));
const direkt = g => !!(g.angebot && g.angebot.status === 'direkt');
const verlStunden = min => (+min > 0 ? Math.ceil(+min / 60) : 0);

// Zentrale Berechnung pro Gig; asOf = Stichtag (Zahlungen bis inkl.)
function gigCalcBasis(g, S, asOf) {
  const heute = asOf || todayISO();
  const v = vereinbart(g, S);
  const sum = v.summe;
  const skontoC = Math.round(sum * S.skonto / 100);
  const voraus = sum - skontoC;
  const anz = Math.round(sum / 2), rest = sum - anz;
  const frist = addDays(g.datum, -S.fristTage);
  const zahl = (g.zahlungen || []).filter(z => z.datum <= heute);
  const paidBy = d => zahl.filter(z => z.datum <= d).reduce((s, z) => s + z.betrag, 0);
  const bezahlt = zahl.reduce((s, z) => s + z.betrag, 0);
  const skontoOK = !direkt(g) && sum > 0 && paidBy(frist) >= voraus;
  const verlH = g.verl && g.verl.bestaetigt ? verlStunden(g.verl.minuten) : 0;
  const verlSatz = v.tarif.verl;
  const verlBetrag = verlH * verlSatz;
  const leistung = skontoOK ? voraus : sum;
  const vorFrist = heute <= frist;
  const vorausErwartet = !direkt(g) && !skontoOK && g.zahlungsweise === 'voraus' && vorFrist;
  const ziel = (vorausErwartet ? voraus : leistung) + verlBetrag;
  const offen = ziel - bezahlt;
  // Fälligkeiten
  const f = [];
  if (direkt(g)) f.push({ label: 'Rechnungsbetrag', betrag: sum, faellig: (g.rechnung && g.rechnung.datum) || g.datum });
  else if (skontoOK || vorausErwartet) f.push({ label: `Vorauszahlung abzgl. ${S.skonto} % Skonto`, betrag: voraus, faellig: frist });
  else { f.push({ label: 'Anzahlung 50 %', betrag: anz, faellig: frist }); f.push({ label: 'Restzahlung 50 %', betrag: rest, faellig: g.datum }); }
  if (verlBetrag) f.push({ label: `Verlängerung ${verlH} Std.`, betrag: verlBetrag, faellig: (g.rechnung && g.rechnung.datum) || g.datum });
  let rp = bezahlt;
  for (const x of f) { x.bezahlt = Math.max(0, Math.min(rp, x.betrag)); rp -= x.bezahlt; x.offen = x.betrag - x.bezahlt; }
  const faelligBis = d => f.filter(x => x.faellig <= d).reduce((s, x) => s + x.betrag, 0);
  const ueberfaellig = Math.max(0, faelligBis(addDays(heute, -1)) - bezahlt);
  const skontoVerpasst = !direkt(g) && g.zahlungsweise === 'voraus' && !skontoOK && !vorFrist;
  return { v, sum, skontoC, voraus, anz, rest, frist, bezahlt, skontoOK, skontoVerpasst, verlH, verlSatz, verlBetrag, leistung, ziel, offen, f, faelligBis, ueberfaellig, vorausErwartet, paidBy, heute };
}
// Rechnungspositionen inkl. eigener Anpassungen (Menge, Preis, Text) und Zusatzpositionen
function rechnungPos(g, S, c) {
  const r = g.rechnung || {}, anp = r.anp || {};
  const mach = (p, a) => { if (!a) return { ...p }; const menge = gesetzt(a.menge) ? +a.menge : p.menge, preis = gesetzt(a.preis) ? C(a.preis) : p.preis, text = (a.text || '').trim() || p.text; const neu = menge !== p.menge || preis !== p.preis || text !== p.text; return { ...p, text, menge, preis, betrag: Math.round(menge * preis), angepasst: neu, orig: neu ? p.betrag : undefined }; };
  const gebucht = c.v.pos.map((p, i) => { const a = anp[p.id || i]; return a && a.weg ? null : mach(p, a); }).filter(Boolean);
  const pos = [...gebucht];
  if (!(anp.verl && anp.verl.weg) && (c.verlH || (anp.verl && gesetzt(anp.verl.menge) && +anp.verl.menge > 0))) pos.push(mach({ k: 'verl', text: 'Verlängerung', detail: `${(g.verl && g.verl.minuten) || 0} Min. zusätzliche Spielzeit = ${c.verlH} angefangene Std. (bestätigt)`, menge: c.verlH, einheit: 'Std.', preis: c.verlSatz, betrag: c.verlBetrag }, anp.verl));
  for (const x of r.extra || []) { const m = gesetzt(x.menge) ? +x.menge : 0, p = C(x.preis); if ((x.text || '').trim() && m) pos.push({ k: 're', text: x.text.trim(), detail: x.detail || '', menge: m, einheit: x.einheit || 'Stk.', preis: p, betrag: Math.round(m * p), zusatz: true }); }
  const brutto = pos.reduce((s, p) => s + p.betrag, 0);
  const skontoBasis = gebucht.reduce((s, p) => s + p.betrag, 0);
  const skonto = c.skontoOK ? Math.round(skontoBasis * S.skonto / 100) : 0;
  return { pos, brutto, skonto, skontoBasis, total: brutto - skonto, angepasst: pos.some(p => p.angepasst || p.zusatz) || Object.values(anp).some(a => a && a.weg) };
}
const gutschriftSumme = (g, asOf) => (g.gutschriften || []).filter(x => !asOf || x.datum <= asOf).reduce((s, x) => s + x.total, 0);
function gigCalc(g, S, asOf) {
  const c = gigCalcBasis(g, S, asOf);
  if (!g.rechnung) return c;
  const rd = g.rechnung.status === 'freigegeben' && g.rechnung.snap ? g.rechnung.snap : rechnungPos(g, S, c);
  c.rd = rd;
  const kuerzen = betrag => { let rest = betrag; for (let i = c.f.length - 1; i >= 0 && rest > 0; i--) { const x = Math.min(rest, c.f[i].betrag); c.f[i].betrag -= x; rest -= x; } };
  if (g.rechnung.storno) c.f = [{ label: 'Stornogebühr', betrag: rd.total, faellig: g.rechnung.datum || c.heute }]; // Stornorechnung: fällig mit dem Rechnungsdatum
  else { const diff = rd.total - (c.leistung + c.verlBetrag); if (diff > 0) c.f.push({ label: 'Zusatzpositionen / Anpassungen', betrag: diff, faellig: g.rechnung.datum || g.datum }); else if (diff < 0) kuerzen(-diff); }
  c.gutschrift = gutschriftSumme(g, asOf); if (c.gutschrift) kuerzen(c.gutschrift);
  let rp = Math.max(0, c.bezahlt); for (const x of c.f) { x.bezahlt = Math.max(0, Math.min(rp, x.betrag)); rp -= x.bezahlt; x.offen = x.betrag - x.bezahlt; }
  c.ziel = rd.total - c.gutschrift; c.offen = c.ziel - c.bezahlt;
  c.faelligBis = d => c.f.filter(x => x.faellig <= d).reduce((s, x) => s + x.betrag, 0);
  c.ueberfaellig = Math.max(0, c.faelligBis(addDays(c.heute, -1)) - c.bezahlt);
  return c;
}

function addMonate(s, n) { const d = parseISO(s), tag = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const ende = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(tag, ende)); return toISO(d); }
const RATEN_TEXT = (a, z) => `Rate ${z.rate}/${Math.max(1, Math.round(+a.raten.anzahl || 1))}`;
const istRaten = a => !!(a && a.raten && a.raten.aktiv && a.typ !== 'gutschrift');
function ausZahlungen(a) {
  if (istRaten(a)) return (a.raten.zahlungen || []).filter(z => z.datum).slice().sort((x, y) => x.datum.localeCompare(y.datum)).map((z, i) => ({ datum: z.datum, betrag: z.betrag || 0, weg: z.weg || 'bank', rate: i + 1, id: z.id, datei: z.datei || '', von: z.von || null }));
  if (a.status === 'bezahlt' && a.zahlDatum) return [{ datum: a.zahlDatum, betrag: a.betrag, weg: a.weg || 'bank' }];
  return [];
}
const ausBezahlt = (a, bis) => ausZahlungen(a).filter(z => !bis || z.datum <= bis).reduce((s, z) => s + z.betrag, 0);
function ratenPlan(a) {
  const r = a.raten || {}, n = Math.max(1, Math.round(+r.anzahl || 1)), total = a.betrag || 0, start = r.start || a.belegDatum || todayISO();
  const rate = Math.round(total / n), plan = [];
  for (let i = 0; i < n; i++) plan.push({ nr: i + 1, faellig: addMonate(start, i), betrag: i < n - 1 ? rate : total - rate * (n - 1) });
  const bezahlt = ausBezahlt(a); let rp = bezahlt;
  for (const p of plan) { p.bezahlt = Math.max(0, Math.min(rp, p.betrag)); rp -= p.bezahlt; p.offen = p.betrag - p.bezahlt; }
  const naechste = plan.find(p => p.offen > 0) || null;
  return { plan, n, bezahlt, rest: total - bezahlt, fertig: total > 0 && bezahlt >= total, naechste, bezahltAnzahl: plan.filter(p => p.offen <= 0).length };
}
function syncRaten(a) { if (!istRaten(a)) return; const z = ausZahlungen(a); if (a.betrag > 0 && ausBezahlt(a) >= a.betrag) { a.status = 'bezahlt'; a.zahlDatum = z[z.length - 1].datum; a.weg = z[z.length - 1].weg; } else { a.status = 'offen'; a.zahlDatum = ''; } }
const faelligeRaten = (D, bis) => D.ausgaben.filter(istRaten).map(a => ({ a, rp: ratenPlan(a) })).filter(x => x.rp.naechste && x.rp.naechste.faellig <= (bis || todayISO()));
const gigKosten = (g, D) => D.ausgaben.filter(a => a.gigId === g.id && !a.anlageId);
function gigWerte(g, D, asOf) {
  const S = D.settings, c = gigCalc(g, S, asOf);
  const k = gigKosten(g, D);
  const kosten = k.reduce((s, a) => s + a.betrag, 0);
  const kostenBez = k.reduce((s, a) => s + ausBezahlt(a, asOf), 0);
  const weg = g.abgesagt && !stornoRe(g); // abgesagt ohne Stornorechnung: nichts verrechnet
  const erloes = weg ? 0 : c.rd ? c.rd.total - (c.gutschrift || 0) : c.leistung + c.verlBetrag;
  return { c, kosten, kostenBez, erloes, ergebnis: erloes - kosten, geldstand: c.bezahlt - kostenBez, verrechnet: weg ? 0 : c.ziel, offen: weg ? 0 : c.offen };
}

function gigPhase(g, D) {
  const S = D.settings, h = todayISO(), c = gigCalc(g, S);
  if (g.abgesagt) {
    if (stornoRe(g)) { const fr = g.rechnung.status === 'freigegeben'; return { id: 'abgesagt', label: !fr ? 'Abgesagt – Stornorechnung in Arbeit' : c.offen > 0 ? 'Storniert – Gebühr offen' : c.offen < 0 ? 'Storniert – Guthaben offen' : 'Storniert – erledigt', ton: !fr || c.offen ? 'amber' : 'mut' }; }
    return { id: 'abgesagt', label: g.absage && g.absage.weiter ? 'Weitervermittelt' : 'Abgesagt', ton: 'mut' };
  }
  if (vormerkungAktiv(g, h)) return { id: g.angebot ? (g.angebot.status === 'gesendet' ? 'gesendet' : 'angebot') : 'anfrage', label: 'Vorgemerkt bis ' + fmtD(g.vormerkung.bis), ton: 'amber' };
  if (!g.angebot) return { id: 'anfrage', label: 'Anfrage', ton: 'blue' };
  if (direkt(g) && (!g.rechnung || g.rechnung.status !== 'freigegeben')) return { id: 'direkt', label: 'Nur Rechnung – in Arbeit', ton: 'blue' };
  if (g.angebot.status === 'entwurf') return { id: 'angebot', label: 'Angebot in Arbeit', ton: 'blue' };
  if (g.angebot.status === 'gesendet') return { id: 'gesendet', label: 'Angebot gesendet', ton: 'violet' };
  if (g.datum > h && !(direkt(g) && g.rechnung && g.rechnung.status === 'freigegeben')) return { id: 'bestaetigt', label: 'Bestätigt', ton: 'green' };
  if (!g.rechnung || g.rechnung.status !== 'freigegeben') return { id: 'durchgefuehrt', label: c.offen <= 0 && g.verl.bestaetigt ? 'Bezahlt – Rechnung fehlt' : 'Durchgeführt', ton: 'amber' };
  if (c.rd && c.gutschrift && c.gutschrift >= c.rd.total && c.offen >= 0) return { id: 'storniert', label: 'Storniert', ton: 'mut' };
  if (c.offen < 0) return { id: 'guthaben', label: 'Guthaben offen', ton: 'amber' };
  if (c.offen > 0) return { id: 'offen', label: 'Abgerechnet – offen', ton: 'amber' };
  return { id: 'bezahlt', label: 'Bezahlt', ton: 'green' };
}

// Mahnwesen: Stufen pro Gig mit Status
function mahnStufen(g, D, heute) {
  heute = heute || todayISO();
  const S = D.settings;
  if (!beauftragt(g)) return [];
  if (g.abgesagt && !(stornoRe(g) && g.rechnung.status === 'freigegeben')) return [];
  if (direkt(g) && !(g.rechnung && g.rechnung.status === 'freigegeben')) return [];
  const c = gigCalc(g, S, heute);
  const nr = g.rechnung && g.rechnung.status === 'freigegeben' ? g.rechnung.nummer : g.angebot.nummer || '';
  const st = [];
  // Anzahlung: nach Ablauf der Frist (spätestens 3 Tage vor dem Termin)
  const anzAb = addDays(c.frist, 1);
  const anzOffen = Math.max(0, c.anz - c.bezahlt);
  if (!direkt(g) && !g.abgesagt) st.push({ key: 'anz', typ: 'Zahlungserinnerung Anzahlung', ab: anzAb, bis: addDays(g.datum, -1), betrag: anzOffen, faellig: c.frist, nr, aktiv: heute >= anzAb && heute < g.datum, offenBetrag: anzOffen });
  const basisDatum = stornoRe(g) ? (g.rechnung.datum || g.datum) : direkt(g) && g.rechnung.datum > g.datum ? g.rechnung.datum : g.datum;
  const e1 = addDays(basisDatum, S.erinnerung.nach1), e2 = addDays(basisDatum, S.erinnerung.nach2);
  const restOffen = Math.max(0, c.offen);
  st.push({ key: 'er', typ: 'Zahlungserinnerung', ab: e1, betrag: restOffen, faellig: basisDatum, nr, aktiv: heute >= e1 && heute < e2, offenBetrag: restOffen });
  st.push({ key: 'm1', typ: '1. Mahnung', ab: e2, betrag: restOffen, faellig: basisDatum, nr, aktiv: heute >= e2, offenBetrag: restOffen });
  for (const s of st) {
    const m = g.mahnungen[s.key];
    if (m) s.status = m.status, s.datum = m.datum, s.gesendetBetrag = m.betrag;
    else if (heute < s.ab) s.status = 'geplant';
    else if (s.offenBetrag <= 0) s.status = 'erledigt';
    else if (s.aktiv) s.status = 'entwurf';
    else s.status = 'abgelaufen';
  }
  return st;
}
const offeneEntwuerfe = D => D.gigs.flatMap(g => mahnStufen(g, D).filter(s => s.status === 'entwurf').map(s => ({ ...s, gig: g })));

function naechsteAktion(g, D) {
  const S = D.settings, h = todayISO(), c = gigCalc(g, S);
  const A = (label, ziel, ton) => ({ label, ziel, ton: ton || 'go' });
  if (g.abgesagt) {
    if (!beauftragt(g) || direkt(g)) return null;
    const r = g.rechnung;
    if (!r) { if (g.absage && g.absage.ohneStorno) return c.bezahlt > 0 ? A(`Erhaltene ${eur(c.bezahlt)} zurückzahlen`, 'zahlungen', 'warn') : null; return A('Stornorechnung vorbereiten', 'rechnung', 'warn'); }
    if (!r.storno) return null;
    if (r.status !== 'freigegeben') return A('Stornorechnung freigeben', 'rechnung');
    if (!(r.gesendet || []).length) return A('Stornorechnung senden', 'rechnung');
    if (c.offen < 0) return A(`Guthaben ${eur(-c.offen)} zurückzahlen`, 'zahlungen', 'warn');
    const e = mahnStufen(g, D).find(s => s.status === 'entwurf'); if (e) return A(e.typ + ' freigeben', 'mahnung', 'warn');
    if (c.offen > 0) return A('Zahlung der Stornogebühr prüfen', 'zahlungen', 'warn');
    return null;
  }
  // Vormerkung: rechtzeitig vor dem Ablauf beim Kunden nachfassen
  if (g.vormerkung && g.vormerkung.bis && !beauftragt(g) && (g.datumOffen || g.datum >= h)) {
    const bis = g.vormerkung.bis, tage = diffDays(h, bis), vor = S.vormerkErinnerung ?? 2;
    if (bis < h) return A(`Vormerkung abgelaufen (${fmtD(bis)}) – nachfassen`, 'termin', 'warn');
    if (tage <= vor) return A(tage === 0 ? 'Vormerkung endet heute – nachfassen' : `Vormerkung endet ${fmtD(bis)} – nachfassen`, 'termin', 'warn');
  }
  if (g.show.aktiv && g.show.status === 'angefragt' && (!g.angebot || g.angebot.status === 'entwurf')) return A('Showtechnik-Preis eintragen', 'eckdaten', 'wait');
  if (!g.angebot) return A('Angebot erstellen', 'angebot');
  if (direkt(g)) {
    const e = mahnStufen(g, D).find(s => s.status === 'entwurf');
    if (!g.rechnung) return A('Rechnung erstellen', 'rechnung');
    if (g.rechnung.status !== 'freigegeben') return A('Rechnung freigeben', 'rechnung');
    if (!(g.rechnung.gesendet || []).length) return A('Rechnung senden', 'rechnung');
    if (c.offen < 0) return A(`Guthaben ${eur(-c.offen)} zurückzahlen`, 'zahlungen', 'warn');
    if (e) return A(e.typ + ' freigeben', 'mahnung', 'warn');
    if (c.offen > 0) return A('Zahlung prüfen', 'zahlungen', 'warn');
    return A('Erledigt', 'uebersicht', 'ok');
  }
  if (g.angebot.status === 'entwurf') return A('Angebot prüfen & senden', 'angebot');
  if (angebotGeaendert(g, S) && g.angebot.status === 'gesendet') return A('Geändertes Angebot neu senden', 'angebot');
  if (g.angebot.status === 'gesendet') return A('Unterschrift einholen', 'angebot');
  const entw = mahnStufen(g, D).find(s => s.status === 'entwurf');
  if (g.datum > h) {
    if (entw) return A('Zahlungserinnerung freigeben', 'mahnung', 'warn');
    if (h >= addDays(c.frist, -3) && c.faelligBis(c.frist) > c.bezahlt) return A('Anzahlung prüfen', 'zahlungen', 'warn');
    return A(`Gig am ${fmtD(g.datum)} – alles bereit`, 'zahlungen', 'ok');
  }
  if (!g.verl.bestaetigt) return A('Spielzeit bestätigen', 'spielzeit');
  if (!g.rechnung) return A('Rechnung erstellen', 'rechnung');
  if (g.rechnung.status !== 'freigegeben') return A('Rechnung freigeben', 'rechnung');
  if (!(g.rechnung.gesendet || []).length) return A('Rechnung senden', 'rechnung');
  if (c.offen < 0) return A(`Guthaben ${eur(-c.offen)} zurückzahlen`, 'zahlungen', 'warn');
  if (entw) return A(entw.typ + ' freigeben', 'mahnung', 'warn');
  if (c.offen > 0) return A('Zahlung prüfen', 'zahlungen', 'warn');
  if (g.show.aktiv && !gigKosten(g, D).some(a => a.kategorie === KATEGORIEN[0])) return A('Lieferantenrechnung Showtechnik erfassen', 'ausgaben', 'wait');
  return A('Erledigt', 'uebersicht', 'ok');
}

// Rechnungspositionen
function rechnungDaten(g, D) {
  const S = D.settings, c = gigCalcBasis(g, S), rd = rechnungPos(g, S, c);
  const zahlungen = [...g.zahlungen].sort((a, b) => a.datum.localeCompare(b.datum));
  const bezahlt = zahlungen.reduce((s, z) => s + z.betrag, 0);
  return { ...rd, zahlungen, bezahlt, offen: rd.total - bezahlt };
}

// Anlagen: GWG-Grenze je Anschaffungsjahr (Österreich, § 13 EStG)
function gwgGrenze(jahr) { jahr = +jahr; return jahr >= 2023 ? 100000 : jahr >= 2020 ? 80000 : 40000; }
function afaPlan(a) {
  const plan = afaPlanVoll(a);
  if (!(a.entnahme && a.entnahme.datum)) return plan;
  const y = +a.entnahme.datum.slice(0, 4); const vor = plan.filter(p => p.jahr < y);
  const rbw = vor.length ? vor[vor.length - 1].rest : (a.kosten || 0);
  return [...vor, { jahr: y, betrag: 0, rest: 0, halb: false, abgang: rbw }];
}
const abgangJahr = (a, j) => (afaPlan(a).find(p => p.jahr === +j) || {}).abgang || 0;
const restbuchwertBei = a => { const y = +String(a.entnahme && a.entnahme.datum || todayISO()).slice(0, 4); const vor = afaPlanVoll(a).filter(p => p.jahr < y); return vor.length ? vor[vor.length - 1].rest : (a.kosten || 0); };
function afaPlanVoll(a) {
  const cost = a.kosten || 0; const start = a.inbetrieb || a.kaufdatum || todayISO();
  if (a.art === 'gwg') { const j = +String(a.zahlDatum || a.kaufdatum || start).slice(0, 4); return [{ jahr: j, betrag: cost, rest: 0, halb: false }]; }
  const nd = Math.max(1, +a.nd || 5); const jahres = Math.round(cost / nd);
  const y0 = +start.slice(0, 4), m = +start.slice(5, 7); const halb = m > 6;
  const plan = []; let rest = cost, y = y0, first = true, guard = 0;
  while (rest > 0 && guard++ < 60) { let b = first && halb ? Math.round(jahres / 2) : jahres; if (b > rest || (rest - b) < 1) b = rest; rest -= b; plan.push({ jahr: y, betrag: b, rest, halb: first && halb }); first = false; y++; }
  return plan;
}
const afaJahr = (a, j) => (afaPlan(a).find(p => p.jahr === +j) || { betrag: 0 }).betrag;
function restwertEnde(a, j) { const p = afaPlan(a); const last = p.filter(x => x.jahr <= +j).pop(); if (!last) return +String(a.kaufdatum || '').slice(0, 4) > +j ? 0 : a.kosten; return last.rest; }

// Prüfung vor dem Abschluss: offene Belege und später eingetragene Zahlungsdaten
function abschlussPruefung(D, y) {
  const Y = String(y), offen = [], spaet = [];
  for (const a of D.ausgaben) {
    if (istRaten(a) || !(a.belegDatum || '').startsWith(Y)) continue;
    if (a.status !== 'bezahlt') { offen.push(a); continue; }
    const z = a.zahlDatum || '';
    if (z && !a.zahlGeprueft && z.slice(0, 7) !== a.belegDatum.slice(0, 7) && z > a.belegDatum) spaet.push({ a, auto: !!a.created && z >= a.created.slice(0, 10) && a.created.slice(0, 7) !== a.belegDatum.slice(0, 7) });
  }
  return { offen, spaet };
}

// Monats- und Jahresauswertung
function monatWerte(D, y, m) {
  const key = `${y}-${pad(m)}`;
  const ende = toISO(new Date(y, m, 0));
  const h = todayISO();
  const stich = ende < h ? ende : h;
  const zukunft = `${key}-01` > h;
  const eing = [];
  for (const g of D.gigs) for (const z of g.zahlungen) if (z.datum.startsWith(key)) eing.push({ ...z, gig: g });
  for (const v of D.vermietungen || []) for (const z of v.zahlungen || []) if (z.datum.startsWith(key)) eing.push({ ...z, verm: v }); // Vermietung: eigene Einnahmeart
  for (const g of D.gigs) for (const t of g.trinkgeld || []) if (t.datum.startsWith(key)) eing.push({ ...t, gig: g, tip: true }); // Trinkgeld: Betriebseinnahme, nicht Teil der Gage
  const aus = D.ausgaben.flatMap(a => ausZahlungen(a).filter(z => z.datum.startsWith(key)).map(z => ({ ...a, betrag: z.betrag, zahlDatum: z.datum, weg: z.weg, rateNr: z.rate })));
  const sE = eing.reduce((s, z) => s + z.betrag, 0), sA = aus.reduce((s, a) => s + a.betrag, 0);
  let ford = 0; const fordGigs = [];
  let liefOffen = 0; const liefList = [];
  if (!zukunft) {
    for (const g of D.gigs) {
      if ((g.abgesagt && !stornoRe(g)) || !beauftragt(g)) continue;
      const c = gigCalc(g, D.settings, stich);
      const o = c.faelligBis(stich) - c.bezahlt;
      if (o > 0) { ford += o; fordGigs.push({ gig: g, betrag: o }); }
    }
    for (const v of D.vermietungen || []) { const o = vermWerte(v, stich).offen; if (o > 0 && v.von <= stich) { ford += o; fordGigs.push({ verm: v, betrag: o }); } }
    for (const a of D.ausgaben) { const rest = a.betrag - ausBezahlt(a, stich); if (a.belegDatum <= stich && rest !== 0) { liefOffen += rest; liefList.push({ ...a, betrag: rest }); } }
  }
  const gigs = D.gigs.filter(g => (!g.abgesagt || stornoRe(g)) && g.datum.startsWith(key) && beauftragt(g));
  const ergeb = gigs.map(g => ({ gig: g, w: gigWerte(g, D) })).sort((a, b) => b.w.ergebnis - a.w.ergebnis);
  const maxZ = eing.slice().sort((a, b) => b.betrag - a.betrag)[0] || null;
  const maxA = aus.slice().sort((a, b) => b.betrag - a.betrag)[0] || null;
  const priv = (D.privat || []).filter(p => (p.datum || '').startsWith(key));
  const pe = priv.filter(p => p.art === 'einlage'), pa = priv.filter(p => p.art === 'entnahme');
  const sumG = l => l.filter(p => p.form === 'geld').reduce((s, p) => s + p.betrag, 0), sumS = l => l.filter(p => p.form === 'sache').reduce((s, p) => s + p.betrag, 0);
  const sVerm = eing.filter(z => z.verm).reduce((s, z) => s + z.betrag, 0), sTip = eing.filter(z => z.tip).reduce((s, z) => s + z.betrag, 0);
  return { key, y, m, eing, aus, sE, sA, sVerm, sTip, diff: sE - sA, pe, pa, sPE: sumG(pe), sPA: sumG(pa), sPEs: sumS(pe), sPAs: sumS(pa), ford, fordGigs, liefOffen, liefList, gigs, ergeb, topGig: ergeb[0] || null, maxZ, maxA, zukunft, umsatzGigs: ergeb.reduce((s, x) => s + x.w.erloes, 0) };
}
function jahrWerte(D, y) {
  const mon = []; for (let m = 1; m <= 12; m++) mon.push(monatWerte(D, y, m));
  const ein = mon.reduce((s, x) => s + x.sE, 0);
  const imJahr = a => ausZahlungen(a).filter(z => z.datum.startsWith(String(y))).reduce((s, z) => s + z.betrag, 0);
  const ausLaufend = D.ausgaben.filter(a => !a.anlageId).reduce((s, a) => s + imJahr(a), 0);
  const ausAnlagenCash = D.ausgaben.filter(a => a.anlageId).reduce((s, a) => s + imJahr(a), 0);
  const gwg = D.anlagen.filter(a => a.art === 'gwg').reduce((s, a) => s + afaJahr(a, y), 0);
  const afa = D.anlagen.filter(a => a.art !== 'gwg').reduce((s, a) => s + afaJahr(a, y), 0);
  const abgang = D.anlagen.reduce((s, a) => s + abgangJahr(a, y), 0);
  const pj = (D.privat || []).filter(p => (p.datum || '').startsWith(String(y)));
  const ps = (art, form) => pj.filter(p => p.art === art && p.form === form).reduce((s, p) => s + p.betrag, 0);
  const einlGeld = ps('einlage', 'geld'), entnGeld = ps('entnahme', 'geld'), einlSache = ps('einlage', 'sache'), entnSache = ps('entnahme', 'sache');
  const einEA = ein + entnSache;
  const nachKat = {}; for (const a of D.ausgaben) { if (a.anlageId) continue; const b = imJahr(a); if (!b && !ausZahlungen(a).some(z => z.datum.startsWith(String(y)))) continue; const k = a.kategorie || 'Sonstiges'; (nachKat[k] = nachKat[k] || { summe: 0, list: [] }); nachKat[k].summe += b; nachKat[k].list.push(istRaten(a) ? { ...a, betrag: b } : a); }
  const kategorien = Object.entries(nachKat).map(([k, v]) => ({ kat: k, ...v })).sort((a, b) => b.summe - a.summe);
  const betriebsausgaben = ausLaufend + gwg + afa + abgang;
  return { y, mon, ein, einEA, ausLaufend, ausAnlagenCash, gwg, afa, abgang, betriebsausgaben, ueberschuss: einEA - betriebsausgaben, cashAus: ausLaufend + ausAnlagenCash, kuGrenze: 5500000, einlGeld, entnGeld, einlSache, entnSache, privatSaldo: einlGeld - entnGeld, privat: pj, kategorien };
}

// Beleg-Text auslesen (lokal, Heuristik)
function belegAuslesen(lines) {
  const L = lines.map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const res = { lieferant: '', datum: '', nummer: '', betrag: '', sicher: {} };
  const dRe = /\b(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})\b/g;
  const mRe = new RegExp(`\\b(\\d{1,2})\\.\\s*(${MONATE.join('|')}|Januar)\\s+(\\d{4})`, 'i');
  const isoRe = /\b(20\d{2})-(\d{2})-(\d{2})\b/;
  const toD = (d, m, y) => { y = +y; if (y < 100) y += 2000; d = +d; m = +m; if (m < 1 || m > 12 || d < 1 || d > 31) return ''; return `${y}-${pad(m)}-${pad(d)}`; };
  let dSure = '', dAny = '';
  for (const l of L) {
    let found = '';
    const mm = l.match(mRe); if (mm) { let mi = MONATE.findIndex(x => x.toLowerCase() === mm[2].toLowerCase()); if (mi < 0) mi = 0; found = toD(mm[1], mi + 1, mm[3]); }
    if (!found) { const iso = l.match(isoRe); if (iso) found = `${iso[1]}-${iso[2]}-${iso[3]}`; }
    if (!found) { dRe.lastIndex = 0; const x = dRe.exec(l); if (x) found = toD(x[1], x[2], x[3]); }
    if (!found) continue;
    if (!dAny) dAny = found;
    if (!dSure && /(rechnungs|beleg|ausstellungs|liefer)?datum|date|vom\b/i.test(l) && !/fällig|zahlbar|bis\b|due/i.test(l)) dSure = found;
  }
  res.datum = dSure || dAny; res.sicher.datum = !!dSure;
  const nrRe = /(gutschrifts?\s*-?\s*(?:nr|nummer|no)\.?|rechnungs?\s*-?\s*(?:nr|nummer|no)\.?|re\.?\s*-?\s*nr\.?|beleg\s*-?\s*(?:nr|nummer)\.?|invoice\s*(?:no\.?|number|#)?|rg\.?\s*-?\s*nr\.?)\s*[:#.]?\s*([A-Z0-9][A-Z0-9\-\/._]{1,30})/i;
  for (const l of L) { const x = l.match(nrRe); if (x && /\d/.test(x[2])) { res.nummer = x[2].replace(/[.:]$/, ''); res.sicher.nummer = true; break; } }
  if (!res.nummer) { for (const l of L) { const x = l.match(/\b(?:nr|no)\.?\s*[:#]?\s*([A-Z0-9][A-Z0-9\-\/]{2,20})/i); if (x && /\d/.test(x[1])) { res.nummer = x[1]; break; } } res.sicher.nummer = false; }
  const aRe = /(-?\d{1,3}(?:[.  ]\d{3})*,\d{2}|-?\d+,\d{2}|-?\d{1,3}(?:,\d{3})*\.\d{2})/g;
  const kw = /(gutschriftsbetrag|gutschriftbetrag|gesamtbetrag|rechnungsbetrag|zu zahlen|zahlbetrag|endbetrag|gesamtsumme|summe brutto|brutto|gesamt|total|summe)/i;
  let best = null, bestAny = null;
  for (const l of L) {
    const nums = (l.replace(/\b\d{1,2}\.\d{1,2}\.\d{2,4}\b/g, ' ').match(aRe) || []).map(parseAmount).filter(v => isFinite(v) && Math.abs(v) < 1e6).map(Math.abs);
    if (!nums.length) continue;
    const mx = Math.max(...nums);
    if (bestAny == null || mx > bestAny) bestAny = mx;
    if (kw.test(l) && !/netto|mwst|ust\b|umsatzsteuer|steuer\s/i.test(l)) { const prio = /gutschrifts?betrag|gesamtbetrag|rechnungsbetrag|zu zahlen|zahlbetrag|endbetrag|brutto/i.test(l) ? 2 : 1; if (!best || prio > best.prio || (prio === best.prio && mx > best.v)) best = { v: mx, prio }; }
  }
  res.betrag = best ? Math.abs(best.v) : (bestAny != null ? Math.abs(bestAny) : ''); res.sicher.betrag = !!best;
  res.gutschrift = L.slice(0, 25).some(l => /\b(gutschrift|rechnungskorrektur|stornorechnung|storno|credit\s*note|rückvergütung|rückerstattung)\b/i.test(l));
  const formRe = /\b(GmbH|KG|OG|e\.\s?U\.|AG|Ltd|Inc|SE|Co\.?|Gesellschaft|Verleih|Event|Technik|Service)\b/i;
  const skip = /^(rechnung|invoice|seite|page|datum|kunden|an\b|herr|frau|lieferschein|angebot|tel|fax|e-?mail|www\.|uid|atu)/i;
  let lf = L.slice(0, 12).find(l => formRe.test(l) && !skip.test(l) && l.length < 70);
  res.sicher.lieferant = !!lf;
  if (!lf) lf = L.slice(0, 6).find(l => /[A-Za-zÄÖÜäöü]{3}/.test(l) && !skip.test(l) && !/\d{4}/.test(l) && l.length < 60) || '';
  res.lieferant = lf.replace(/\s*[·|,–-]\s*$/, '');
  return res;
}

// CSV (Excel AT: Semikolon, Dezimalkomma)
function csv(rows) {
  const q = v => { v = v == null ? '' : String(v); return /[;"\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return '﻿' + rows.map(r => r.map(q).join(';')).join('\r\n') + '\r\n';
}
const dateiName = s => String(s || '').normalize('NFC').replace(/[\/\\:*?"<>|#&'()%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Datei';

// ===== Kassabuch =====
function kassaBuchungen(D) {
  const L = [], kn = g => ((D.kunden || []).find(k => k.id === g.kundeId) || {}).name || 'Kunde';
  for (const g of D.gigs) for (const z of g.zahlungen || []) if (z.art === 'bar') L.push({ datum: z.datum, ts: z.erfasst || '', text: `${z.betrag < 0 ? 'Rückzahlung bar an' : 'Barzahlung'} ${kn(g)} – ${artLabel(g.art)} ${fmtD(g.datum)}`, beleg: (g.rechnung && g.rechnung.nummer) || (g.angebot && g.angebot.nummer) || '', ein: Math.max(0, z.betrag), aus: Math.max(0, -z.betrag), q: { typ: 'gig', id: g.id } });
  for (const g of D.gigs) for (const t of g.trinkgeld || []) if (t.art === 'bar') L.push({ datum: t.datum, ts: t.erfasst || '', text: `Trinkgeld bar ${kn(g)} – ${artLabel(g.art)} ${fmtD(g.datum)}`, beleg: '', ein: t.betrag, aus: 0, q: { typ: 'gig', id: g.id } });
  for (const v of D.vermietungen || []) for (const z of v.zahlungen || []) if (z.art === 'bar') L.push({ datum: z.datum, ts: z.erfasst || '', text: `${z.betrag < 0 ? 'Rückzahlung bar an' : 'Vermietung bar'} ${v.kunde || 'Mieter'}${z.notiz ? ' – ' + z.notiz : ''}`, beleg: v.nummer || '', ein: Math.max(0, z.betrag), aus: Math.max(0, -z.betrag), q: { typ: 'verm', id: v.id } });
  for (const a of D.ausgaben || []) for (const z of ausZahlungen(a)) if (z.weg === 'bar') L.push({ datum: z.datum, ts: a.created || '', text: `${a.typ === 'gutschrift' ? 'Gutschrift bar erhalten' : z.rate ? `Rate ${z.rate}/${a.raten.anzahl} bar` : 'Barausgabe'}: ${a.lieferant || 'Lieferant'}${a.beschreibung ? ' – ' + a.beschreibung : ''}`, beleg: a.belegNr || '', ein: Math.max(0, -z.betrag), aus: Math.max(0, z.betrag), q: { typ: 'beleg', id: a.id } });
  for (const p of D.privat || []) if (p.form === 'geld' && p.weg === 'bar') L.push({ datum: p.datum, ts: p.created || '', text: `${p.art === 'einlage' ? 'Privateinlage bar' : 'Privatentnahme bar'}${p.beschreibung ? ' – ' + p.beschreibung : ''}`, beleg: '', ein: p.art === 'einlage' ? p.betrag : 0, aus: p.art === 'entnahme' ? p.betrag : 0, q: { typ: 'privat', id: p.id } });
  for (const k of D.kassa || []) L.push({ datum: k.datum, ts: k.created || '', text: (k.art === 'einzahlung' ? 'Bareinzahlung auf Bankkonto' : 'Abhebung vom Bankkonto') + (k.text ? ' – ' + k.text : ''), beleg: k.beleg || '', ein: k.art === 'abhebung' ? k.betrag : 0, aus: k.art === 'einzahlung' ? k.betrag : 0, q: { typ: 'kassa', id: k.id } });
  L.sort((a, b) => a.datum.localeCompare(b.datum) || (b.ein - a.ein) || a.ts.localeCompare(b.ts));
  let stand = D.settings.kassaAnfang || 0; const nrJahr = {};
  for (const b of L) { stand += b.ein - b.aus; b.stand = stand; const y = b.datum.slice(0, 4); nrJahr[y] = (nrJahr[y] || 0) + 1; b.nr = `K-${y}-${String(nrJahr[y]).padStart(3, '0')}`; }
  return L;
}
const kassaStand = (D, bis) => { const L = kassaBuchungen(D).filter(b => !bis || b.datum <= bis); return L.length ? L[L.length - 1].stand : (D.settings.kassaAnfang || 0); };
function rkGrenzen(D, y) {
  let umsatz = 0, bar = 0;
  for (const z of [...D.gigs.flatMap(g => [...(g.zahlungen || []), ...(g.trinkgeld || [])]), ...(D.vermietungen || []).flatMap(v => v.zahlungen || [])]) if (z.datum.startsWith(String(y))) { umsatz += z.betrag; if (z.art === 'bar') bar += z.betrag; }
  return { umsatz, bar, gU: 1500000, gB: 750000, pflicht: umsatz > 1500000 && bar > 750000 };
}

// ===== Belege: Nummern nach Datum, Lieferanten =====
function belegeNummerieren(D) {
  const fix = D.settings.belegeFix || {}, byY = {}; const res = { geaendert: [] };
  for (const a of D.ausgaben) { const y = (a.belegDatum || '').slice(0, 4) || String(new Date().getFullYear()); (byY[y] = byY[y] || []).push(a); }
  for (const [y, list] of Object.entries(byY)) {
    if (fix[y]) { let max = D.settings.nummern.B[y] || 0; for (const a of list) { const m = (a.belegNr || '').match(new RegExp(`^B-${y}-(\\d+)$`)); if (m) max = Math.max(max, +m[1]); } for (const a of list) if (!(a.belegNr || '').startsWith(`B-${y}-`)) { const alt = a.belegNr; a.belegNr = `B-${y}-${String(++max).padStart(3, '0')}`; res.geaendert.push({ a, alt }); } D.settings.nummern.B[y] = max; continue; }
    list.sort((p, q) => (p.belegDatum || '').localeCompare(q.belegDatum || '') || (p.created || '').localeCompare(q.created || '') || (p.belegNr || '').localeCompare(q.belegNr || '', 'de', { numeric: true }));
    list.forEach((a, i) => { const nr = `B-${y}-${String(i + 1).padStart(3, '0')}`; if (a.belegNr !== nr) { res.geaendert.push({ a, alt: a.belegNr }); a.belegNr = nr; } });
    D.settings.nummern.B[y] = list.length;
  }
  return res;
}
const lfNorm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\b(gmbh|ges\.?m\.?b\.?h\.?|kg|og|e\.?u\.?|ag|co|&|und|ltd|inc|se)\b/g, ' ').replace(/[^a-z0-9]+/g, '');
function lieferantenListe(D) {
  const m = new Map();
  for (const a of D.ausgaben) { const n = (a.lieferant || '').trim(); if (!n) continue; const k = lfNorm(n) || n.toLowerCase(); const e = m.get(k) || { name: n, n: 0, zuletzt: '', kat: '' }; e.n++; if ((a.belegDatum || '') >= e.zuletzt) { e.zuletzt = a.belegDatum || ''; if (!a.anlageId) e.kat = a.kategorie; e.name = n; } m.set(k, e); }
  return [...m.values()].sort((x, y) => x.name.localeCompare(y.name, 'de'));
}
function lieferantFinden(D, name, ohne) {
  const k = lfNorm(name); if (!k) return null;
  return lieferantenListe({ ausgaben: D.ausgaben.filter(a => a !== ohne) }).find(l => { const lk = lfNorm(l.name); return lk === k || (k.length >= 5 && lk.length >= 5 && (lk.includes(k) || k.includes(lk))); }) || null;
}

// ----- Kalender: Anfragen, Vormerkungen, bestätigte Gigs, Sperrtage und eigene Termine -----
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const KAL_TYPEN = {
  anfrage: { label: 'Anfrage', ton: 'blue' },
  vormerkung: { label: 'Vorgemerkt', ton: 'amber' },
  bestaetigt: { label: 'Bestätigter Gig', ton: 'green' },
  sperre: { label: 'Sperrtag / Urlaub', ton: 'red' },
  termin: { label: 'Eigener Termin', ton: 'violet' }
};
const ABSAGE_GRUENDE = ['Zu teuer', 'Anderer DJ', 'Veranstaltung abgesagt', 'Termin schon vergeben', 'Keine Rückmeldung', 'Sonstiges'];
const vormerkungAktiv = (g, h = todayISO()) => !!(g.vormerkung && g.vormerkung.bis && g.vormerkung.bis >= h && !g.abgesagt && !beauftragt(g));
const gigImKalender = g => !g.abgesagt && !g.datumOffen && ISO_RE.test(g.datum || '');
function kalStatus(g, h = todayISO()) {
  if (g.abgesagt) return 'abgesagt';
  if (beauftragt(g)) return 'bestaetigt';
  if (vormerkungAktiv(g, h)) return 'vormerkung';
  return 'anfrage';
}
const kundenName = (D, g) => ((D.kunden || []).find(k => k.id === g.kundeId) || {}).name || '';
// Alle Tage eines Termins (von … bis, höchstens 400 Tage)
function terminTage(t) {
  if (!ISO_RE.test(t.von || '')) return [];
  const bis = ISO_RE.test(t.bis || '') && t.bis >= t.von ? t.bis : t.von, out = [];
  for (let d = t.von, i = 0; d <= bis && i < 400; d = addDays(d, 1), i++) out.push(d);
  return out;
}
const terminTitel = t => (t.titel || '').trim() || (t.typ === 'sperre' ? (t.grund || 'Gesperrt') : 'Termin');
// Einträge zwischen von und bis (jeweils einschließlich), nach Datum und Uhrzeit sortiert
function kalEintraege(D, von, bis, h = todayISO()) {
  const out = [];
  for (const g of D.gigs) {
    if (!gigImKalender(g) || g.datum < von || g.datum > bis) continue;
    const typ = kalStatus(g, h);
    out.push({ datum: g.datum, typ, gig: g, beginn: g.beginn || '', ende: g.ende || '', titel: kundenName(D, g) || 'Neue Anfrage', sub: [artLabel(g.art), g.location && g.location.name].filter(Boolean).join(' · ') });
  }
  for (const t of D.termine || []) {
    const tage = terminTage(t);
    for (const d of tage) {
      if (d < von || d > bis) continue;
      const mehr = tage.length > 1 ? ` (${tage.indexOf(d) + 1}/${tage.length})` : '';
      out.push({ datum: d, typ: t.typ === 'sperre' ? 'sperre' : 'termin', termin: t, beginn: t.ganztags === false ? t.beginn || '' : '', ende: t.ganztags === false ? t.ende || '' : '', titel: terminTitel(t) + mehr, sub: t.notiz || '' });
    }
  }
  const rang = { sperre: 0, bestaetigt: 1, vormerkung: 2, anfrage: 3, termin: 4 };
  return out.sort((a, b) => a.datum.localeCompare(b.datum) || (a.beginn || '00:00').localeCompare(b.beginn || '00:00') || rang[a.typ] - rang[b.typ]);
}
// Was liegt an diesem Tag schon? (ohne den Gig selbst) – mit verständlichem Hinweistext
function konflikte(D, datum, ohneGig, h = todayISO()) {
  if (!ISO_RE.test(datum || '')) return [];
  return kalEintraege(D, datum, datum, h).filter(e => !(e.gig && e.gig === ohneGig)).map(e => {
    const g = e.gig, t = e.termin;
    let text;
    if (e.typ === 'bestaetigt') text = `Gebucht: ${artLabel(g.art)} für ${e.titel}${g.beginn ? ` (${g.beginn}–${g.ende} Uhr)` : ''}`;
    else if (e.typ === 'vormerkung') text = `Vorgemerkt für ${e.titel} bis ${fmtD(g.vormerkung.bis)}`;
    else if (e.typ === 'anfrage') text = `Weitere Anfrage: ${artLabel(g.art)} von ${e.titel}`;
    else if (e.typ === 'sperre') text = `Gesperrt: ${terminTitel(t)}${t.bis && t.bis !== t.von ? ` (${fmtD(t.von)} – ${fmtD(t.bis)})` : ''}`;
    else text = `Termin: ${terminTitel(t)}${e.beginn ? ` (${e.beginn}–${e.ende} Uhr)` : ''}`;
    return { ...e, text, schwer: e.typ === 'bestaetigt' || e.typ === 'sperre' || e.typ === 'vormerkung' };
  });
}

// Gültigkeit eines Angebots (Standard: 14 Tage ab Angebotsdatum)
// ===== Stornobedingungen & Stornorechnung =====
const stornoRe = g => !!(g && g.abgesagt && g.rechnung && g.rechnung.storno);
const stornoKopie = b => b ? { frueh: +b.frueh || 0, staffel: (b.staffel || []).filter(x => isFinite(+x.tage) && isFinite(+x.prozent)).map(x => ({ tage: Math.max(0, Math.round(+x.tage)), prozent: Math.min(100, Math.max(0, +x.prozent)) })).sort((a, b) => b.tage - a.tage), zusatz: String(b.zusatz || '').trim() } : null;
// Bedingungen, die für ein neues bzw. noch nicht versendetes Angebot gelten (Einstellungen oder eigene je Gig)
function stornoLive(g, S) {
  const x = g.storno;
  if (x && x.keine) return null;
  if (x && x.eigen) return stornoKopie(x);
  return S.storno && S.storno.aktiv ? stornoKopie(S.storno) : null;
}
// Vereinbarte Bedingungen: beim Versenden/Unterschreiben im Angebot festgehalten. Ältere Angebote ohne Eintrag → keine vereinbart.
function stornoBed(g, S) {
  const a = g.angebot;
  if (!a || a.status === 'entwurf') return stornoLive(g, S);
  if (a.status === 'direkt') return null;
  return 'storno' in a ? a.storno : null;
}
const stornoProzent = (b, tage) => { if (!b) return 0; let p = b.frueh; for (const x of b.staffel) if (tage <= x.tage) p = x.prozent; return p; };
function stornoText(b) {
  if (!b) return '';
  const st = b.staffel, teile = [], pr = p => p ? `${String(p).replace('.', ',')} %` : 'kostenfrei';
  if (!st.length) teile.push(`jederzeit ${pr(b.frueh)}`);
  else {
    teile.push(`mehr als ${st[0].tage} Tage vor der Veranstaltung ${pr(b.frueh)}`);
    st.forEach((x, i) => { const n = st[i + 1]; teile.push(n ? `${x.tage} bis ${n.tage + 1} Tage vorher ${pr(x.prozent)}` : `ab ${x.tage} Tagen vorher ${pr(x.prozent)}`); });
  }
  return `Bei einer Absage durch den Auftraggeber wird folgende Stornogebühr vom Angebotsbetrag verrechnet: ${teile.join(', ')}.${b.zusatz ? ' ' + b.zusatz : ''}`;
}
const stornoKurz = b => !b ? 'keine' : [b.frueh ? b.frueh + ' %' : '0 %', ...b.staffel.map(x => `${x.prozent} % ab ${x.tage} T.`)].join(' · ');
function stornoBerechnen(g, D, datum) {
  const S = D.settings, b = stornoBed(g, S), basis = (g.angebot && g.angebot.status !== 'entwurf' && g.angebot.summe != null) ? g.angebot.summe : vereinbart(g, S).summe;
  const tage = Math.max(0, diffDays(datum || todayISO(), g.datum)), prozent = stornoProzent(b, tage);
  return { b, basis, tage, prozent, betrag: Math.round(basis * prozent / 100) };
}

// ===== Foto- und Videofreigabe für Social Media =====
const FOTO = {
  offen: { label: 'Noch nicht geklärt', kurz: 'Fotos: offen', ton: 'mut' },
  ja: { label: 'Fotos & Videos erlaubt', kurz: 'Fotos: erlaubt', ton: 'green' },
  ohne_gaeste: { label: 'Nur ohne erkennbare Gäste', kurz: 'Fotos: ohne Gäste', ton: 'amber' },
  intern: { label: 'Nur intern, nicht veröffentlichen', kurz: 'Fotos: nur intern', ton: 'amber' },
  nein: { label: 'Keine Fotos & Videos', kurz: 'Fotos: nein', ton: 'red' }
};
function fotoText(f) {
  const st = (f && f.status) || 'offen', n = f && String(f.notiz || '').trim();
  const t = {
    offen: 'Gerne zeige ich Eindrücke meiner Veranstaltungen auf Social Media (z. B. Instagram) und auf meiner Website. Bitte teilen Sie mir mit, ob ich Fotos und Videos Ihrer Veranstaltung dafür verwenden darf.',
    ja: 'Der Auftraggeber ist einverstanden, dass Fotos und Videos der Veranstaltung für die Präsentation von DJ RaphX auf Social Media (z. B. Instagram, Facebook, TikTok) und auf der Website verwendet werden.',
    ohne_gaeste: 'Fotos und Videos der Veranstaltung dürfen auf Social Media und auf der Website verwendet werden, sofern Gäste darauf nicht erkennbar sind (z. B. DJ-Pult, Lichtshow, Stimmung von hinten).',
    intern: 'Fotos und Videos der Veranstaltung werden nur intern verwendet und nicht veröffentlicht.',
    nein: 'Fotos und Videos der Veranstaltung werden weder auf Social Media noch auf der Website veröffentlicht.'
  }[st] || '';
  return t + (n ? ' Hinweis: ' + (/[.!?]$/.test(n) ? n : n + '.') : '');
}

// ===== Vermietung von Equipment =====
const vermSumme = v => Math.round(+v.preis || 0);
function vermWerte(v, bis) {
  const z = (v.zahlungen || []).filter(x => !bis || x.datum <= bis), summe = vermSumme(v);
  const bezahlt = z.filter(x => !x.kaution).reduce((s, x) => s + x.betrag, 0), einbehalt = z.filter(x => x.kaution).reduce((s, x) => s + x.betrag, 0);
  return { summe, bezahlt, einbehalt, offen: summe - bezahlt };
}

const angebotGueltig = a => a.gueltigBis || addDays(a.datum || todayISO(), 14);

export {
  ANL_KAT, ARTEN, C, KANAELE, KATEGORIEN, MONATE, MON_K, RATEN_TEXT, abgangJahr, abschlussPruefung, addDays,
  afaJahr, afaPlan, angebotGeaendert, angebotGueltig, angebotLive, artLabel, artenListe, ausBezahlt,
  ausZahlungen, beauftragt, belegAuslesen, belegeNummerieren, csv, dateiName, defaultData, direkt, eur, eurPlain,
  faelligeRaten, fmtD, fmtDL, fmtNum, fmtWD, gesetzt, gigCalc, gigCalcBasis, gigPhase, gigWerte, gutschriftSumme,
  gwgGrenze, hoechsteNummer, istRaten, jahrWerte, kassaBuchungen, kassaStand, katAnlagen, katAusgaben, katOpts,
  lieferantFinden, lieferantenListe, mahnStufen, monatWerte, naechsteAktion, naechsteKundenNr, newGig,
  nextNummer, nowTS, nrText, nummernAufraeumen, pad, parseAmount, parseISO, ratenPlan, rechnungDaten,
  restbuchwertBei, restwertEnde, rkGrenzen, ustSatz, ustTeil, stundenAusZeit, syncRaten, tarifId, toISO, todayISO, uid, vereinbart,
  verlStunden, wirdFrei,
  ABSAGE_GRUENDE, KAL_TYPEN, diffDays, gigImKalender, kalEintraege, kalStatus, konflikte, terminTage, terminTitel,
  vormerkungAktiv,
  FOTO, fotoText, stornoBed, stornoBerechnen, stornoKopie, stornoKurz, stornoLive, stornoProzent, stornoRe, stornoText,
  vermSumme, vermWerte
};
