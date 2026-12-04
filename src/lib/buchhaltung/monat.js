// DJ RaphX Buchhaltung – Buchungsjournal, Einnahmen-Ausgaben-Rechnung, GWG-/Anlagenverzeichnis (Monat & Jahr)
import { D } from './base.js';
import {
  MONATE, abgangJahr, afaJahr, artLabel, fmtD, fmtNum, gwgGrenze, istRaten, jahrWerte, monatWerte, pad,
  restwertEnde, todayISO
} from './core.js';
import { kundeVon, pdfLib, pt } from './docs.js';
import { brFontCtx, nachname } from './brief.js';

// ===== Monatsabschluss: E/A-Journal, Einnahmen-Ausgaben-Rechnung, GWG-/Anlagenverzeichnis (PDF im Stil der eigenen Excel-Vorlagen) =====
const MF = { navy: '#081f5c', hell: '#dde8f7', rot: '#ea3323', gruen: '#4fad5b', teal: '#387c89', dunkel: '#182438', gitter: '#d4d4d4', mut: '#5f6368', rotHell: '#ff6b5e', gruenHell: '#7bd88a' };
const EAR_NOTIZ_STANDARD = 'Privateinlagen & -entnahmen siehe im Ordner unter Umsätze Mein ELBA {monat} {jahr}\nBelege siehe im Ordner unter Belege {monat} {jahr}';
const datKurz = s => s ? `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(2, 4)}` : '';
const eurPdf = c => fmtNum(c).replace('−', '-') + ' €';
const mName = m => MONATE[m - 1];
const listeText = xs => { const u = [...new Set(xs.map(x => String(x || '').trim()).filter(Boolean))]; return u.length <= 1 ? (u[0] || '') : u.slice(0, -1).join(', ') + ' & ' + u[u.length - 1]; };

// Buchungen eines Monats (Zufluss-/Abflussprinzip), gemeinsam für Journal und E/A-Rechnung
function monatsBuchungen(D, y, m) {
  const M = monatWerte(D, y, m), rows = [], afaAnl = [];
  for (const z of M.eing) {
    if (z.verm) { const v = z.verm; rows.push({ datum: z.datum, nr: v.nummer || '', text: `Vermietung ${v.kunde || ''}`.trim() + (v.geraeteText ? ' – ' + v.geraeteText : '') + (z.notiz ? ' – ' + z.notiz : z.art === 'bar' ? ' – bar' : ''), kat: z.betrag < 0 ? 'Rückzahlung' : 'Vermietung', ein: z.betrag, aus: 0, verm: v }); continue; }
    if (z.tip) { const g = z.gig; rows.push({ datum: z.datum, nr: (g.rechnung && g.rechnung.nummer) || '', text: `Trinkgeld ${artLabel(g.art)} ${kundeVon(D, g).name || ''}`.trim() + (z.art === 'bar' ? ' – bar' : ''), kat: 'Trinkgeld', ein: z.betrag, aus: 0, gig: g, tip: true }); continue; }
    const g = z.gig, r = g.rechnung && g.rechnung.status === 'freigegeben' ? g.rechnung.nummer : '';
    rows.push({ datum: z.datum, nr: r || (g.angebot && g.angebot.nummer) || '', text: `${artLabel(g.art)} ${kundeVon(D, g).name || ''}`.trim() + (z.notiz && !/^Bar erhalten/.test(z.notiz) ? ' – ' + z.notiz : z.art === 'bar' ? ' – bar' : ''), kat: z.betrag < 0 ? 'Rückzahlung' : 'DJ Gage', ein: z.betrag, aus: 0, gig: g });
  }
  for (const a of M.aus) {
    const an = a.anlageId && D.anlagen.find(x => x.id === a.anlageId);
    const text = `${a.lieferant || 'Ausgabe'}${a.beschreibung ? ' - ' + a.beschreibung : ''}${a.rateNr ? ` (Rate ${a.rateNr}/${a.raten.anzahl})` : ''}`;
    if (an && an.art === 'afa') { afaAnl.push({ datum: a.zahlDatum, nr: a.belegNr, text, betrag: a.betrag, an }); continue; }
    rows.push({ datum: a.zahlDatum, nr: a.belegNr || '', text, kat: an ? 'GWG' : (a.typ === 'gutschrift' ? (a.kategorie || 'Sonstiges') : a.kategorie || 'Sonstiges'), ein: 0, aus: a.betrag, a, kurz: a.beschreibung || a.lieferant });
  }
  rows.sort((p, q) => p.datum.localeCompare(q.datum) || String(p.nr).localeCompare(String(q.nr), 'de', { numeric: true }));
  const sE = rows.reduce((s, r) => s + r.ein, 0), sA = rows.reduce((s, r) => s + r.aus, 0);
  return { M, rows, afaAnl, sE, sA, ergebnis: sE - sA };
}

// Kleiner Seiten-Baukasten (Koordinaten von oben)
async function monatDoc(titelDoc) {
  const L = await pdfLib(), doc = await L.PDFDocument.create(); doc.setTitle(titelDoc || 'Monatsabschluss');
  const F = brFontCtx(L, doc), col = h => L.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
  const K = {}; for (const [k, v] of Object.entries(MF)) K[k] = col(v); K.weiss = L.rgb(1, 1, 1); K.ink = L.rgb(0, 0, 0);
  const X = { L, doc, F, K, page: null, y: 0, W: 0, H: 0, X0: 34, X1: 0, seiten: [] };
  X.neueSeite = (quer, kopf) => { const [W, H] = quer ? [841.89, 595.28] : [595.28, 841.89]; X.page = doc.addPage([W, H]); X.W = W; X.H = H; X.X1 = W - 34; X.y = 34; X.seiten.push({ p: X.page, gruppe: X.gruppe }); if (kopf) kopf(); };
  X.t = (s, x, top, o = {}) => F.t(X.page, s, x, top, o);
  X.rect = (x, top, w, h, c) => X.page.drawRectangle({ x, y: X.H - top - h, width: w, height: h, color: c });
  X.hl = (top, x1, x2, c = K.ink, th = 0.8) => X.page.drawLine({ start: { x: x1, y: X.H - top }, end: { x: x2, y: X.H - top }, thickness: th, color: c });
  X.vl = (x, t1, t2, c = K.gitter, th = 0.6) => X.page.drawLine({ start: { x, y: X.H - t1 }, end: { x, y: X.H - t2 }, thickness: th, color: c });
  X.band = (text, o = {}) => { const h = o.h || 22; X.rect(X.X0, X.y, X.X1 - X.X0, h, o.farbe || K.navy); X.t(text, X.X0 + 6, X.y + (h - (o.size || 12) * 0.72) / 2, { size: o.size || 12, bold: true, color: K.weiss }); if (o.rechts) X.t(o.rechts, X.X1 - 6, X.y + (h - (o.size || 12) * 0.72) / 2, { size: o.size || 12, bold: true, color: o.rechtsFarbe || K.weiss, align: 'right' }); X.y += h; };
  X.platz = (h, kopf) => { if (X.y + h > X.H - 44) { X.neueSeite(X.W > X.H, kopf); return true; } return false; };
  X.fertig = () => { // Seitenzahlen je Dokumentgruppe + Fußzeile
    const gruppen = {}; X.seiten.forEach(s => (gruppen[s.gruppe] = gruppen[s.gruppe] || []).push(s.p));
    for (const ps of Object.values(gruppen)) ps.forEach((p, i) => { F.t(p, `${D.settings.firma.name} · erstellt am ${fmtD(todayISO())}`, 34, p.getHeight() - 26, { size: 7, color: K.mut }); F.t(p, `Seite ${i + 1}/${ps.length}`, p.getWidth() - 34, p.getHeight() - 26, { size: 7, color: K.mut, align: 'right' }); });
    return doc.save();
  };
  return X;
}

// --- 1) Einnahmen-Ausgaben-Journal ---
function seiteJournal(X, D, y, m) {
  const B = monatsBuchungen(D, y, m), name = String(D.settings.firma.name || '').toUpperCase(), ende = new Date(y, m, 0).getDate();
  X.gruppe = 'journal-' + m; X.neueSeite(false);
  const c = { dat: X.X0 + 50, nr: X.X0 + 58, txt: X.X0 + 126, kat: X.X0 + 322, ein: X.X0 + 454, aus: X.X1 - 4 };
  X.band(`${name} – EINNAHMEN-AUSGABEN-JOURNAL – ${mName(m).toUpperCase()} ${y}`, { h: 24, size: 12.5 });
  X.t(`${mName(m)} ${y} - Zeitraum 01.${pad(m)}. - ${ende}.${pad(m)}.${y} - Kleinunternehmer - Beträge brutto`, X.X0 + 4, X.y + 6, { size: 9 }); X.hl(X.y + 20, X.X0, X.X1, X.K.gitter, 0.6); X.y += 24;
  const kopf = () => { X.rect(X.X0, X.y, X.X1 - X.X0, 20, X.K.navy); const ty = X.y + 5.5, o = { size: 10, bold: true, color: X.K.weiss }; X.t('Datum', c.dat, ty, { ...o, align: 'right' }); X.t('Beleg Nr.', c.nr, ty, o); X.t('Beschreibung', c.txt, ty, o); X.t('Kategorie', c.kat, ty, o); X.t('Einnahmen', c.ein, ty, { ...o, align: 'right' }); X.t('Ausgaben', c.aus, ty, { ...o, align: 'right' }); X.y += 22; };
  kopf();
  if (!B.rows.length) { X.t('Keine Buchungen in diesem Monat.', c.txt, X.y + 4, { size: 9.5, color: X.K.mut }); X.y += 18; }
  for (const r of B.rows) {
    if (X.platz(17)) kopf();
    const ty = X.y + 3.5;
    X.t(datKurz(r.datum), c.dat, ty, { size: 9.5, align: 'right' }); X.t(X.F.kuerzen(r.nr, 9.5, false, c.txt - c.nr - 6), c.nr, ty, { size: 9.5 });
    X.t(X.F.kuerzen(r.text, 9.5, false, c.kat - c.txt - 8), c.txt, ty, { size: 9.5 }); X.t(X.F.kuerzen(r.kat, 9.5, false, c.ein - c.kat - 62), c.kat, ty, { size: 9.5 });
    X.t(eurPdf(r.ein), c.ein, ty, { size: 9.5, align: 'right' }); X.t(eurPdf(r.aus), c.aus, ty, { size: 9.5, align: 'right' });
    X.y += 16.5;
  }
  X.platz(40); X.y += 2; X.hl(X.y, X.X0, X.X1, X.K.ink, 1); X.rect(X.X0, X.y + 0.5, X.X1 - X.X0, 19, X.K.hell);
  const sy = X.y + 5; X.t('SUMME', c.nr - 14, sy, { size: 10.5, bold: true }); X.t(eurPdf(B.sE), c.ein, sy, { size: 10.5, bold: true, color: X.K.gruen, align: 'right' }); X.t(eurPdf(B.sA), c.aus, sy, { size: 10.5, bold: true, color: X.K.rot, align: 'right' }); X.y += 30;
  const offenM = D.ausgaben.filter(a => !istRaten(a) && a.status !== 'bezahlt' && (a.belegDatum || '').startsWith(`${y}-${pad(m)}`));
  if (offenM.length) { X.platz(14); X.t(`Nicht enthalten – noch offene Belege vom ${mName(m)} (zählen erst im Monat der Zahlung): ${offenM.length} Beleg${offenM.length > 1 ? 'e' : ''}, ${eurPdf(offenM.reduce((s, a) => s + a.betrag, 0))}`, X.X0 + 4, X.y, { size: 8, color: X.K.mut }); X.y += 14; }
  if (B.afaAnl.length) {
    X.platz(30 + B.afaAnl.length * 12);
    X.t('Nicht enthalten – Anlagen mit Abschreibung (keine Betriebsausgabe im Zahlungsmonat, AfA siehe Anlagenverzeichnis):', X.X0 + 4, X.y, { size: 8, color: X.K.mut }); X.y += 12;
    for (const a of B.afaAnl) { X.t(`${datKurz(a.datum)}  ${a.nr}  ${X.F.kuerzen(a.text, 8, false, 330)}`, X.X0 + 10, X.y, { size: 8, color: X.K.mut }); X.t(eurPdf(a.betrag), c.aus, X.y, { size: 8, color: X.K.mut, align: 'right' }); X.y += 11.5; }
  }
  return B;
}

// --- 2) Einnahmen-Ausgaben-Rechnung ---
function seiteEAR(X, D, y, m) {
  const B = monatsBuchungen(D, y, m), name = String(D.settings.firma.name || '').toUpperCase(), K = X.K;
  X.gruppe = 'ear-' + m; X.neueSeite(false);
  const cD = X.X0 + 160, cB = X.X1 - 4, fz = 10;
  X.band(`${name} – EINNAHMEN-AUSGABEN-RECHNUNG – ${mName(m).toUpperCase()} ${y}`, { h: 24, size: 12.5 }); X.y += 18;
  const tabKopf = (a, b) => { X.t(a, X.X0 + 3, X.y + 3, { size: fz, bold: true }); X.t('Details', cD, X.y + 3, { size: fz, bold: true }); X.t('Betrag', cB, X.y + 3, { size: fz, bold: true, align: 'right' }); X.y += 16; X.hl(X.y, X.X0, X.X1, K.ink, 0.9); X.y += 2; };
  const zeile = (a, b, betrag, o = {}) => { const det = X.F.kuerzen(b, fz, false, cB - cD - 80); X.platz(17); X.t(a, X.X0 + 3, X.y + 3.5, { size: fz }); X.t(det, cD, X.y + 3.5, { size: fz }); X.t(eurPdf(betrag), cB, X.y + 3.5, { size: fz, align: 'right', color: o.farbe }); X.y += 17; };
  const summe = (a, betrag) => { X.rect(X.X0, X.y, X.X1 - X.X0, 18, K.hell); X.t(a, X.X0 + 3, X.y + 4.5, { size: fz, bold: true }); X.t(eurPdf(betrag), cB, X.y + 4.5, { size: fz, bold: true, align: 'right' }); X.y += 18; };
  // Einnahmen
  X.band('EINNAHMEN', { h: 20, size: 11.5 }); tabKopf('Position');
  const ein = B.rows.filter(r => r.ein > 0 && r.gig && !r.tip), tein = B.rows.filter(r => r.tip), vein = B.rows.filter(r => r.ein > 0 && r.verm), rueck = B.rows.filter(r => r.ein < 0);
  zeile('Betriebseinnahmen', ein.length ? 'DJ Gagen (' + listeText(ein.map(r => `${artLabel(r.gig.art)} ${nachname(kundeVon(D, r.gig).name)}`.trim())) + ')' : 'DJ Gagen', ein.reduce((s, r) => s + r.ein, 0));
  if (vein.length) zeile('Vermietung', 'Equipment (' + listeText(vein.map(r => nachname(r.verm.kunde))) + ')', vein.reduce((s, r) => s + r.ein, 0));
  if (tein.length) zeile('Trinkgeld', 'bei Gigs (' + listeText(tein.map(r => nachname(kundeVon(D, r.gig).name))) + ')', tein.reduce((s, r) => s + r.ein, 0));
  if (rueck.length) zeile('Rückzahlungen', 'an Kunden (' + listeText(rueck.map(r => nachname(r.gig ? kundeVon(D, r.gig).name : r.verm.kunde))) + ')', rueck.reduce((s, r) => s + r.ein, 0));
  summe('Summe Einnahmen', B.sE); X.y += 18;
  // Ausgaben nach Kategorie
  X.platz(80); X.band('AUSGABEN', { h: 20, size: 11.5 }); tabKopf('Kategorie');
  const kat = {}; for (const r of B.rows.filter(r => r.aus !== 0)) (kat[r.kat] = kat[r.kat] || []).push(r);
  const katL = Object.entries(kat).map(([k, rs]) => ({ k, rs, s: rs.reduce((t, r) => t + r.aus, 0) })).sort((p, q) => q.s - p.s);
  if (!katL.length) zeile('–', 'keine Ausgaben in diesem Monat', 0);
  for (const { k, rs, s } of katL) zeile(k, listeText(rs.map(r => r.kurz)), s);
  summe('Summe Ausgaben', B.sA); X.y += 18;
  // Ergebnis
  X.platz(110); X.band('ERGEBNIS', { h: 20, size: 11.5 }); X.y += 2;
  zeile('Einnahmen', '', B.sE); zeile('Ausgaben', '', -B.sA, { farbe: B.sA > 0 ? K.rot : undefined });
  const erg = B.ergebnis, h = 22; X.rect(X.X0, X.y, X.X1 - X.X0, h, K.navy);
  X.t(`ERGEBNIS ${mName(m).toUpperCase()}`, X.X0 + 6, X.y + 6, { size: 12, bold: true, color: K.weiss }); X.t(erg < 0 ? 'VERLUST' : erg > 0 ? 'GEWINN' : 'AUSGEGLICHEN', cD + 20, X.y + 6, { size: 12, bold: true, color: K.weiss });
  X.t(eurPdf(erg), cB, X.y + 6, { size: 12, bold: true, color: erg < 0 ? K.rotHell : erg > 0 ? K.gruenHell : K.weiss, align: 'right' }); X.y += h + 8;
  // Grundlage & Hinweise
  const nrs = B.rows.filter(r => r.a && r.nr).map(r => r.nr).sort((p, q) => p.localeCompare(q, 'de', { numeric: true }));
  const M = B.M, priv = M.pe.length + M.pa.length;
  const zeilen = [`Grundlage: E/A-Journal ${mName(m)} ${y}${nrs.length ? `, Belege ${nrs[0]}${nrs.length > 1 ? ' bis ' + nrs[nrs.length - 1] : ''}` : ', keine Belege'}, ${priv ? `ohne Privateinlagen (${eurPdf(M.sPE + M.sPEs)}) und -entnahmen (${eurPdf(M.sPA + M.sPAs)})` : 'keine Privateinlagen und -entnahmen'}, da sie das Ergebnis nicht verändern.`];
  if (B.afaAnl.length) zeilen.push(`Nicht enthalten: Anlagen mit Abschreibung (${eurPdf(B.afaAnl.reduce((s, a) => s + a.betrag, 0))} bezahlt) – sie wirken über die AfA, siehe Anlagenverzeichnis.`);
  zeilen.push(`Kleinunternehmer gem. § 6 Abs. 1 Z 27 UStG – alle Beträge brutto, Zufluss-/Abflussprinzip.`);
  const notiz = (D.settings.earNotiz != null ? D.settings.earNotiz : EAR_NOTIZ_STANDARD).replace(/\{monat\}/gi, mName(m)).replace(/\{jahr\}/gi, y);
  if (notiz.trim()) zeilen.push('', ...notiz.split('\n'));
  const fw = (s, maxW) => { const out = []; let l = ''; for (const wd of pt(s).split(' ')) { const t = l ? l + ' ' + wd : wd; if (X.F.w(t, 9.5) > maxW && l) { out.push(l); l = wd; } else l = t; } out.push(l); return out; };
  for (const z of zeilen) for (const l of (z ? fw(z, X.X1 - X.X0 - 6) : [''])) { X.platz(13); X.t(l, X.X0 + 3, X.y, { size: 9.5 }); X.y += 13; }
  return B;
}

// Tabelle im Verzeichnis-Stil: türkiser Kopf, Gitterlinien, dunkle Gesamtzeile
function tabelleZeichnen(X, titel, spalten, rows, summen, o = {}) {
  const K = X.K, fs = o.fs || 9.5, zeilenH = o.zh || 19;
  if (titel) { X.platz(60); X.t(titel, X.X0 + 2, X.y, { size: 10, bold: true }); X.y += 15; }
  const xs = []; let x = X.X0; for (const s of spalten) { xs.push(x); x += s.w; }
  const pos = (s, i) => s.r ? xs[i] + s.w - 5 : s.c ? xs[i] + s.w / 2 : xs[i] + 5, al = s => s.r ? 'right' : s.c ? 'center' : undefined;
  const kopf = () => { X.rect(X.X0, X.y, X.X1 - X.X0, 20, K.teal); spalten.forEach((s, i) => X.t(X.F.kuerzen(s.l, fs, true, s.w - 6), pos(s, i), X.y + 10 - fs * 0.36, { size: fs, bold: true, color: K.weiss, align: al(s) })); X.y += 20; };
  kopf();
  const mind = Math.max(rows.length, o.mindest == null ? 3 : o.mindest);
  for (let i = 0; i < mind; i++) {
    if (X.platz(zeilenH)) kopf();
    const r = rows[i], t0 = X.y;
    if (r) spalten.forEach((s, j) => X.t(X.F.kuerzen(r[j] == null ? '' : String(r[j]), fs, false, s.w - 9), pos(s, j), t0 + zeilenH / 2 - fs * 0.36, { size: fs, align: al(s) }));
    else if (i === 0) X.t(o.leer || 'Keine Zugänge in diesem Monat.', xs[Math.min(2, xs.length - 1)] + 5, t0 + zeilenH / 2 - fs * 0.36, { size: fs, color: K.mut });
    X.y += zeilenH; X.hl(X.y, X.X0, X.X1, K.gitter, 0.6); xs.slice(1).forEach(xx => X.vl(xx, t0, X.y));
  }
  X.platz(30); X.y += 8; X.rect(X.X0, X.y, X.X1 - X.X0, 20, K.dunkel); X.t('GESAMT', X.X0 + 5, X.y + 10 - fs * 0.36, { size: fs + 0.5, bold: true, color: K.weiss });
  spalten.forEach((s, j) => { if (summen[j] != null) X.t(summen[j], xs[j] + s.w - 5, X.y + 10 - fs * 0.36, { size: fs + 0.5, bold: true, color: K.weiss, align: 'right' }); }); X.y += 34;
}

// --- 3) GWG- / Anlagenverzeichnis (Zugänge des Monats) ---
function seiteGWG(X, D, y, m) {
  const key = `${y}-${pad(m)}`, name = String(D.settings.firma.name || '').toUpperCase(), K = X.K;
  const zug = D.anlagen.filter(a => (a.kaufdatum || '').startsWith(key)).sort((p, q) => p.kaufdatum.localeCompare(q.kaufdatum));
  const gwg = zug.filter(a => a.art === 'gwg'), afa = zug.filter(a => a.art !== 'gwg');
  X.gruppe = 'gwg-' + m; X.neueSeite(true);
  X.band(`${name} - ${afa.length ? 'ANLAGEN- UND GWG-VERZEICHNIS' : 'GWG-VERZEICHNIS'} - ${mName(m).toUpperCase()} ${y}`, { h: 22, size: 12.5 }); X.y += 20;
  const beleg = a => { const b = a.belegId && D.ausgaben.find(x => x.id === a.belegId); return b ? b.belegNr : (a.quelle || ''); };
  const sp = [{ l: 'Nr.', w: 36, c: 1 }, { l: 'Datum', w: 58, r: 1 }, { l: 'Lieferant', w: 122 }, { l: 'Gegenstand / Nutzung', w: 180 }, { l: 'Rechnung / Beleg', w: 96 }, { l: 'Brutto €', w: 78, r: 1 }, { l: 'Sofortabschreibung €', w: 112, r: 1 }];
  sp.push({ l: 'Restbuchwert €', w: (X.X1 - X.X0) - sp.reduce((s, x) => s + x.w, 0), r: 1 });
  const sum = l => l.reduce((s, a) => s + (a.kosten || 0), 0);
  tabelleZeichnen(X, afa.length ? 'Geringwertige Wirtschaftsgüter (Sofortabschreibung)' : '', sp, gwg.map((a, i) => [i + 1, datKurz(a.kaufdatum), a.lieferant || '', a.bezeichnung || '', beleg(a), eurPdf(a.kosten), eurPdf(a.kosten), eurPdf(0)]), [null, null, null, null, null, eurPdf(sum(gwg)), eurPdf(sum(gwg)), eurPdf(0)]);
  if (afa.length) {
    X.platz(90);
    const sp2 = [{ l: 'Nr.', w: 36, c: 1 }, { l: 'Datum', w: 58, r: 1 }, { l: 'Lieferant', w: 122 }, { l: 'Gegenstand / Nutzung', w: 180 }, { l: 'Rechnung / Beleg', w: 96 }, { l: 'Brutto €', w: 78, r: 1 }, { l: `AfA ${y} € (ND)`, w: 112, r: 1 }];
    sp2.push({ l: `Restbuchwert 31.12. €`, w: (X.X1 - X.X0) - sp2.reduce((s, x) => s + x.w, 0), r: 1 });
    tabelleZeichnen(X, 'Anlagen mit Abschreibung (Nutzungsdauer)', sp2, afa.map((a, i) => [i + 1, datKurz(a.kaufdatum), a.lieferant || '', a.bezeichnung || '', beleg(a), eurPdf(a.kosten), `${eurPdf(afaJahr(a, y))} (${a.nd} J.)`, eurPdf(restwertEnde(a, y))]), [null, null, null, null, null, eurPdf(sum(afa)), eurPdf(afa.reduce((s, a) => s + afaJahr(a, y), 0)), eurPdf(afa.reduce((s, a) => s + restwertEnde(a, y), 0))]);
  }
  X.t(`GWG-Grenze ${y}: ${eurPdf(gwgGrenze(String(y)))} (Kleinunternehmer: brutto). Sofortabschreibung im Jahr der Anschaffung.`, X.X0 + 2, X.y - 10, { size: 8, color: K.mut });
}

// --- 4) Einnahmen-Ausgaben-Rechnung des ganzen Jahres ---
function seiteEARJahr(X, D, y) {
  const J = jahrWerte(D, y), name = String(D.settings.firma.name || '').toUpperCase(), K = X.K, mon = abschlussMonate(y).map(m => ({ m, B: monatsBuchungen(D, y, m) }));
  X.gruppe = 'ear-jahr'; X.neueSeite(false);
  const cD = X.X0 + 170, cB = X.X1 - 4, fz = 10;
  X.band(`${name} – EINNAHMEN-AUSGABEN-RECHNUNG ${y}`, { h: 24, size: 12.5 });
  X.t(`Zeitraum 01.01. - 31.12.${y} - Kleinunternehmer - Beträge brutto - Zufluss-/Abflussprinzip`, X.X0 + 4, X.y + 6, { size: 9 }); X.y += 28;
  const tabKopf = a => { X.t(a, X.X0 + 3, X.y + 3, { size: fz, bold: true }); X.t('Details', cD, X.y + 3, { size: fz, bold: true }); X.t('Betrag', cB, X.y + 3, { size: fz, bold: true, align: 'right' }); X.y += 16; X.hl(X.y, X.X0, X.X1, K.ink, 0.9); X.y += 2; };
  const zeile = (a, b, betrag, o = {}) => { X.platz(17); X.t(X.F.kuerzen(a, fz, false, cD - X.X0 - 10), X.X0 + 3, X.y + 3.5, { size: fz }); X.t(X.F.kuerzen(b, fz, false, cB - cD - 80), cD, X.y + 3.5, { size: fz }); X.t(eurPdf(betrag), cB, X.y + 3.5, { size: fz, align: 'right', color: o.farbe }); X.y += 17; };
  const summe = (a, betrag) => { X.rect(X.X0, X.y, X.X1 - X.X0, 18, K.hell); X.t(a, X.X0 + 3, X.y + 4.5, { size: fz, bold: true }); X.t(eurPdf(betrag), cB, X.y + 4.5, { size: fz, bold: true, align: 'right' }); X.y += 18; };
  X.band('EINNAHMEN', { h: 20, size: 11.5 }); tabKopf('Position');
  const gigsZ = new Set(), vermZ = new Set(); mon.forEach(x => x.B.rows.filter(r => r.ein).forEach(r => r.gig ? gigsZ.add(r.gig.id) : vermZ.add(r.verm.id)));
  const vSum = mon.reduce((s, x) => s + x.B.rows.filter(r => r.verm).reduce((t, r) => t + r.ein, 0), 0);
  const tSum = mon.reduce((s, x) => s + x.B.rows.filter(r => r.tip).reduce((t, r) => t + r.ein, 0), 0);
  zeile('Betriebseinnahmen', `DJ Gagen (${gigsZ.size} Auftr${gigsZ.size === 1 ? 'ag' : 'äge'})`, J.ein - vSum - tSum);
  if (vermZ.size) zeile('Vermietung', `Equipment (${vermZ.size} Vermietung${vermZ.size === 1 ? '' : 'en'})`, vSum);
  if (tSum) zeile('Trinkgeld', 'bei Gigs erhalten', tSum);
  if (J.entnSache) zeile('Sachentnahmen', 'Entnahme von Anlagen (Teilwert)', J.entnSache);
  summe('Summe Einnahmen', J.einEA); X.y += 18;
  X.platz(90); X.band('AUSGABEN', { h: 20, size: 11.5 }); tabKopf('Kategorie');
  const azl = J.kategorien.map(k => [k.kat, listeText(k.list.map(a => a.beschreibung || a.lieferant)).slice(0, 400), k.summe]);
  if (J.gwg) azl.push(['GWG', listeText(D.anlagen.filter(a => a.art === 'gwg' && afaJahr(a, y)).map(a => a.bezeichnung)) || 'Sofortabschreibung geringwertiger Wirtschaftsgüter', J.gwg]);
  if (J.afa) azl.push(['Abschreibung (AfA)', 'laut Anlagenverzeichnis: ' + listeText(D.anlagen.filter(a => a.art !== 'gwg' && afaJahr(a, y)).map(a => a.bezeichnung)), J.afa]);
  if (J.abgang) azl.push(['Restbuchwert Abgänge', 'ausgeschiedene Anlagen', J.abgang]);
  azl.sort((p, q) => q[2] - p[2]).forEach(z => zeile(...z));
  if (!azl.length) zeile('–', 'keine Ausgaben', 0);
  summe('Summe Ausgaben', J.betriebsausgaben); X.y += 18;
  X.platz(100); X.band('ERGEBNIS', { h: 20, size: 11.5 }); X.y += 2;
  zeile('Einnahmen', '', J.einEA); zeile('Ausgaben', '', -J.betriebsausgaben, { farbe: J.betriebsausgaben > 0 ? K.rot : undefined });
  const erg = J.ueberschuss; X.rect(X.X0, X.y, X.X1 - X.X0, 22, K.navy);
  X.t(`ERGEBNIS ${y}`, X.X0 + 6, X.y + 6, { size: 12, bold: true, color: K.weiss }); X.t(erg < 0 ? 'VERLUST' : erg > 0 ? 'GEWINN' : 'AUSGEGLICHEN', cD + 20, X.y + 6, { size: 12, bold: true, color: K.weiss });
  X.t(eurPdf(erg), cB, X.y + 6, { size: 12, bold: true, color: erg < 0 ? K.rotHell : erg > 0 ? K.gruenHell : K.weiss, align: 'right' }); X.y += 34;
  // Monatsübersicht
  X.platz(80); X.band('MONATSÜBERSICHT', { h: 20, size: 11.5 });
  const c1 = X.X0 + 260, c2 = X.X0 + 380, c3 = X.X1 - 4;
  X.t('Monat', X.X0 + 3, X.y + 3, { size: fz, bold: true }); X.t('Einnahmen', c1, X.y + 3, { size: fz, bold: true, align: 'right' }); X.t('Ausgaben', c2, X.y + 3, { size: fz, bold: true, align: 'right' }); X.t('Ergebnis', c3, X.y + 3, { size: fz, bold: true, align: 'right' }); X.y += 16; X.hl(X.y, X.X0, X.X1, K.ink, 0.9); X.y += 2;
  let sE = 0, sA = 0;
  for (const { m, B } of mon) { X.platz(16); sE += B.sE; sA += B.sA; X.t(mName(m), X.X0 + 3, X.y + 3, { size: fz }); X.t(eurPdf(B.sE), c1, X.y + 3, { size: fz, align: 'right' }); X.t(eurPdf(B.sA), c2, X.y + 3, { size: fz, align: 'right' }); X.t(eurPdf(B.ergebnis), c3, X.y + 3, { size: fz, align: 'right', color: B.ergebnis < 0 ? K.rot : undefined }); X.y += 16; }
  X.rect(X.X0, X.y, X.X1 - X.X0, 18, K.hell); X.t('Summe Monate', X.X0 + 3, X.y + 4.5, { size: fz, bold: true }); X.t(eurPdf(sE), c1, X.y + 4.5, { size: fz, bold: true, align: 'right' }); X.t(eurPdf(sA), c2, X.y + 4.5, { size: fz, bold: true, align: 'right' }); X.t(eurPdf(sE - sA), c3, X.y + 4.5, { size: fz, bold: true, align: 'right' }); X.y += 26;
  const diff = (sE - sA) - erg, hinweise = [];
  if (diff) hinweise.push(`Unterschied zwischen Summe der Monate und Jahresergebnis (${eurPdf(diff)}): Abschreibungen (AfA ${eurPdf(J.afa)}${J.abgang ? ', Abgänge ' + eurPdf(J.abgang) : ''}${J.entnSache ? ', Sachentnahmen ' + eurPdf(J.entnSache) : ''}) wirken nur im Jahr; bezahlte Anlagen mit Abschreibung (${eurPdf(J.ausAnlagenCash - J.gwg > 0 ? J.ausAnlagenCash - J.gwg : 0)}) sind keine Betriebsausgabe im Zahlungsmonat.`);
  hinweise.push(`Privateinlagen (${eurPdf(J.einlGeld + J.einlSache)}) und -entnahmen (${eurPdf(J.entnGeld + J.entnSache)}) verändern das Ergebnis nicht${J.entnSache ? ' – ausgenommen Sachentnahmen von Anlagen, die als Einnahme zählen' : ''}.`);
  hinweise.push(`Umsatz für die Kleinunternehmergrenze: ${eurPdf(J.ein)} von ${eurPdf(J.kuGrenze)}. Grundlage: E/A-Journale Jänner bis ${mName(mon.length ? mon[mon.length - 1].m : 12)} ${y} und Anlagenverzeichnis ${y}.`);
  const fw = (s2, maxW) => { const out = []; let l = ''; for (const wd of pt(s2).split(' ')) { const t = l ? l + ' ' + wd : wd; if (X.F.w(t, 9) > maxW && l) { out.push(l); l = wd; } else l = t; } out.push(l); return out; };
  for (const h of hinweise) { for (const l of fw(h, X.X1 - X.X0 - 6)) { X.platz(12); X.t(l, X.X0 + 3, X.y, { size: 9, color: K.mut }); X.y += 12; } X.y += 4; }
}

// --- 5) Komplettes Anlagenverzeichnis des Jahres ---
function seiteAnlagenJahr(X, D, y) {
  const name = String(D.settings.firma.name || '').toUpperCase(), ende = `${y}-12-31`;
  const beleg = a => { const b = a.belegId && D.ausgaben.find(x => x.id === a.belegId); return b ? b.belegNr : (a.quelle || ''); };
  const rows = D.anlagen.filter(a => (a.kaufdatum || '') <= ende).map(a => {
    const kj = +String(a.kaufdatum).slice(0, 4), bw1 = kj < y ? restwertEnde(a, y - 1) : 0, zug = kj === y ? a.kosten : 0, afaY = afaJahr(a, y), abg = abgangJahr(a, y);
    return { a, bw1, zug, afaY, abg, bw2: Math.max(0, bw1 + zug - afaY - abg) };
  }).filter(r => r.bw1 > 0 || r.zug > 0 || r.afaY > 0 || r.abg > 0).sort((p, q) => p.a.kaufdatum.localeCompare(q.a.kaufdatum));
  X.gruppe = 'anlagen-jahr'; X.neueSeite(true);
  X.band(`${name} - ANLAGENVERZEICHNIS ${y}`, { h: 22, size: 12.5 });
  X.t(`Stand 31.12.${y} - Kleinunternehmer - Anschaffungskosten brutto - GWG-Grenze ${eurPdf(gwgGrenze(String(y)))}`, X.X0 + 4, X.y + 6, { size: 9 }); X.y += 26;
  const sp = [{ l: 'Nr.', w: 24, c: 1 }, { l: 'Anschaffung', w: 62, r: 1 }, { l: 'Lieferant', w: 80 }, { l: 'Gegenstand / Nutzung', w: 112 }, { l: 'Beleg', w: 58 }, { l: 'AK brutto €', w: 62, r: 1 }, { l: 'Art', w: 44, c: 1 }, { l: 'Buchwert 1.1. €', w: 72, r: 1 }, { l: 'Zugang €', w: 58, r: 1 }, { l: `AfA ${y} €`, w: 58, r: 1 }, { l: 'Abgang €', w: 52, r: 1 }];
  sp.push({ l: 'Buchwert 31.12. €', w: (X.X1 - X.X0) - sp.reduce((s, x) => s + x.w, 0), r: 1 });
  const S = k => eurPdf(rows.reduce((s, r) => s + (k === 'ak' ? r.a.kosten : r[k]), 0));
  tabelleZeichnen(X, '', sp, rows.map((r, i) => [i + 1, datKurz(r.a.kaufdatum), r.a.lieferant || '', r.a.bezeichnung || '', beleg(r.a), eurPdf(r.a.kosten), r.a.art === 'gwg' ? 'GWG' : `AfA ${r.a.nd} J.`, eurPdf(r.bw1), eurPdf(r.zug), eurPdf(r.afaY), eurPdf(r.abg), eurPdf(r.bw2)]),
    [null, null, null, null, null, S('ak'), null, S('bw1'), S('zug'), S('afaY'), S('abg'), S('bw2')], { fs: 8.5, zh: 18, leer: `Keine Anlagen im Jahr ${y}.` });
  X.t('GWG: Sofortabschreibung im Anschaffungsjahr. AfA: linear über die Nutzungsdauer, Halbjahres-AfA bei Inbetriebnahme nach dem 30.6. Abgang: Restbuchwert bei Ausscheiden (z. B. Entnahme).', X.X0 + 2, X.y - 10, { size: 8, color: X.K.mut });
}
function abschlussMonate(y) { const h = new Date(), cy = h.getFullYear(); return y < cy ? [1,2,3,4,5,6,7,8,9,10,11,12] : y > cy ? [] : Array.from({ length: h.getMonth() + 1 }, (_, i) => i + 1); }
async function pdfJahr(D, y, was) { const X = await monatDoc(was === 'ear' ? `Einnahmen-Ausgaben-Rechnung ${y}` : `Anlagenverzeichnis ${y}`); if (was === 'ear') seiteEARJahr(X, D, y); else seiteAnlagenJahr(X, D, y); return X.fertig(); }

const MONATSDOKS = { journal: ['E/A-Journal', seiteJournal], ear: ['E/A-Rechnung', seiteEAR], gwg: ['GWG-Verzeichnis', seiteGWG] };
async function pdfMonat(D, y, monate, arten) {
  const X = await monatDoc(`Monatsabschluss ${y}`);
  for (const m of monate) for (const a of arten) MONATSDOKS[a][1](X, D, y, m);
  return X.fertig();
}

export {
  EAR_NOTIZ_STANDARD, abschlussMonate, mName, monatsBuchungen, pdfJahr, pdfMonat
};
