// DJ RaphX Buchhaltung – Briefpapier-PDFs: Angebot, Rechnung, Gutschrift
import {
  addDays, angebotGueltig, artenListe, direkt, fmtD, fmtNum, fotoText, gigCalc, rechnungDaten, stornoBed, stornoText, todayISO, ustSatz, ustTeil
} from './core.js';
import { BRIEF_FONTS, BRIEF_LOGO, BRIEF_LOGO_SIZE } from './assets.js';
import { b64 } from './store.js';
import { dataUrlBytes, empfaenger, kundeVon, pdfLib, pt } from './docs.js';
import { epcText, qrMatrix } from './qr.js';

// ===== Briefpapier (Angebot, Rechnung, Gutschrift) im Stil der DJ-RAPHX-Vorlage =====
// Koordinaten in „top“ (Abstand von oben, wie in der Vorlage gemessen), A4 595,28 × 841,89 pt.
const BR = {
  W: 595.28, H: 841.89, XL: 62.4, XR: 542.6, TX: 62.7,
  col: { pos: 65.5, desc: 93.9, menge: 382.8, einzel: 459.3, gesamt: 538.7 }, descW: 245,
  info: { l: 362.8, r: 545.7 }, adr: 59.5, unten: 732, folgeStart: 128
};
const CP1252 = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8A, '‹': 0x8B, 'Œ': 0x8C, 'Ž': 0x8E, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9A, '›': 0x9B, 'œ': 0x9C, 'ž': 0x9E, 'Ÿ': 0x9F };
const brCodes = s => { const out = []; for (const ch of pt(s)) { const c = ch.charCodeAt(0); const k = CP1252[ch] || (c >= 32 && c < 127) || (c >= 160 && c < 256) ? (CP1252[ch] || c) : 0; if (k) out.push(k); } return out; };
const brEUR = c => fmtNum(c).replace('−', '-') + ' EUR';
const brMenge = p => { const e = String(p.einheit || '').replace(/\.$/, ''); if (/^pausch/i.test(e) && +p.menge === 1) return 'pauschal'; return `${fmtNum(Math.round(p.menge * 100))} ${e === 'pausch' ? 'pauschal' : e}`.trim(); };
const ANLASS = { hochzeit: 'Ihrer Hochzeit', firmenfeier: 'Ihrer Firmenfeier', geburtstag: 'Ihrer Geburtstagsfeier', club: 'Ihrer Clubveranstaltung', maturaball: 'Ihrem Maturaball', kirchtag: 'Ihrem Kirchtag', oeffentlich: 'Ihrer Veranstaltung', privat: 'Ihrer Feier' };
function anlassText(g) {
  const t = String(g.titel || '').trim(), art = (artenListe().find(a => a.id === g.art) || {}).label || 'Veranstaltung';
  const artikel = w => /(fest|event|konzert|jubiläum|turnier|festival|treffen|ball|abend|geburtstag|kirchtag|markt|umzug|empfang|clubbing)$/i.test(w) ? 'Ihrem' : 'Ihrer';
  if (t) return /^(ihre[mnrs]?|eure[mnrs]?|der|dem|des|die|das)\s/i.test(t) ? t : `${artikel(t)} ${t}`;
  return ANLASS[g.art] || `${artikel(art)} ${art}`;
}
const nachname = n => { const w = String(n || '').replace(/[&,+]/g, ' ').trim().split(/\s+/); return w[w.length - 1] || ''; };
function anredeZeile(k) {
  const nn = nachname(k.name);
  if (k.anrede === 'frau' && nn) return `Sehr geehrte Frau ${nn},`;
  if (k.anrede === 'herr' && nn) return `Sehr geehrter Herr ${nn},`;
  if (k.anrede === 'familie' && nn) return `Sehr geehrte Familie ${nn},`;
  if (k.anrede === 'paar' && k.name) return `Liebes Brautpaar ${nn},`;
  return 'Sehr geehrte Damen und Herren,';
}
const KU_STANDARD = 'Umsatzsteuerbefreit – Kleinunternehmer gem. § 6 Abs. 1 Z 27 UStG';
// Netto/USt/Brutto bzw. Kleinunternehmer-Hinweis, je nach Datum des Dokuments
function steuerZeilen(S, was, datum, total) {
  const sat = ustSatz(S, datum), Z = [];
  if (sat) { const u = ustTeil(total, sat); Z.push({ label: 'Gesamtbetrag netto', wert: brEUR(total - u) }, { label: `zzgl. ${sat} % Umsatzsteuer`, wert: brEUR(u) }); }
  else { const ku = kuZeile(S, was); if (ku) Z.push({ label: ku }); Z.push({ label: 'Gesamtbetrag netto', wert: brEUR(total) }); }
  return Z;
}
const kuZeile = (S, was) => !S.kuHinweis ? '' : S.kuHinweis.trim() === KU_STANDARD ? `Der ${was} enthält gem. § 6 Abs. 1 Z 27 UStG 1994 keine Umsatzsteuer` : S.kuHinweis;

// Open Sans als TrueType (WinAnsi) einbetten – gemeinsam für Briefpapier und Monatsberichte
function brFontCtx(L, doc) {
  const fonts = {}, keys = new Map();
  for (const k of ['reg', 'bold']) {
    const ff = BRIEF_FONTS[k], bytes = b64.dec(ff.b64);
    const file = doc.context.register(doc.context.flateStream(bytes, { Length1: bytes.length }));
    const desc = doc.context.register(doc.context.obj({ Type: 'FontDescriptor', FontName: ff.name, Flags: 32, FontBBox: ff.bbox, ItalicAngle: 0, Ascent: ff.asc, Descent: ff.desc, CapHeight: ff.cap, StemV: k === 'bold' ? 140 : 80, FontFile2: file }));
    fonts[k] = { ref: doc.context.register(doc.context.obj({ Type: 'Font', Subtype: 'TrueType', BaseFont: ff.name, FirstChar: 32, LastChar: 255, Widths: ff.w, Encoding: 'WinAnsiEncoding', FontDescriptor: desc })), w: ff.w, tag: k === 'bold' ? 'OSB' : 'OSR' };
  }
  const fontKey = (page, fo) => { const id = page.ref.toString() + fo.tag; if (!keys.has(id)) keys.set(id, page.node.newFontDictionary(fo.tag, fo.ref)); return keys.get(id); };
  const w = (s, size = 9, bold) => { const fo = fonts[bold ? 'bold' : 'reg']; return brCodes(s).reduce((t, c) => t + (fo.w[c - 32] || 0), 0) * size / 1000; };
  const t = (page, s, x, top, o = {}) => {
    const size = o.size || 9, fo = fonts[o.bold ? 'bold' : 'reg'], codes = brCodes(s); if (!codes.length) return;
    let xx = x; if (o.align === 'right') xx = x - w(s, size, o.bold); if (o.align === 'center') xx = x - w(s, size, o.bold) / 2;
    const c = o.color || L.rgb(0, 0, 0), hex = codes.map(n => n.toString(16).padStart(2, '0')).join('');
    page.pushOperators(L.pushGraphicsState(), L.beginText(), L.setFillingRgbColor(c.red, c.green, c.blue), L.setFontAndSize(fontKey(page, fo), size), L.moveText(xx, page.getHeight() - top - 0.708 * size), L.showText(L.PDFHexString.of(hex)), L.endText(), L.popGraphicsState());
  };
  const kuerzen = (s, size, bold, maxW) => { s = pt(s); if (w(s, size, bold) <= maxW) return s; while (s.length > 1 && w(s + '…', size, bold) > maxW) s = s.slice(0, -1); return s.trimEnd() + '…'; };
  return { fonts, w, t, kuerzen };
}
async function neuerBrief(D) {
  const L = await pdfLib(); const doc = await L.PDFDocument.create();
  const { W, H } = BR, S = D.settings, f = S.firma;
  const logo = await doc.embedPng(b64.dec(BRIEF_LOGO));
  const rgbHex = h => L.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
  const K = { ink: rgbHex('#000000'), band: rgbHex('#ebebeb'), blau: rgbHex('#1d65b3'), mut: rgbHex('#5f6368'), hair: rgbHex('#e6e6e6'), marke: rgbHex('#333333') };
  const ctx = { L, doc, D, K, pages: [], y: 0, page: null, keys: new Map() };
  const F = brFontCtx(L, doc);
  ctx.w = F.w; ctx.t = (s, x, top, o = {}) => F.t(ctx.page, s, x, top, o);
  ctx.wrap = (s, size, bold, maxW) => {
    const out = [];
    for (const para of pt(s).split('\n')) { let line = ''; for (const wd of para.split(' ')) { const t = line ? line + ' ' + wd : wd; if (ctx.w(t, size, bold) > maxW && line) { out.push(line); line = wd; } else line = t; } out.push(line); }
    return out;
  };
  ctx.rect = (x, top, w, h, color) => ctx.page.drawRectangle({ x, y: H - top - h, width: w, height: h, color });
  ctx.hl = (top, x1, x2, color = K.ink, th = 0.75) => ctx.page.drawLine({ start: { x: x1, y: H - top }, end: { x: x2, y: H - top }, thickness: th, color });
  ctx.img = (im, x, top, w, h) => ctx.page.drawImage(im, { x, y: H - top - h, width: w, height: h });
  ctx.newPage = () => {
    const p = doc.addPage([W, H]); ctx.page = p; ctx.pages.push(p);
    const lw = 201.9, lh = lw * BRIEF_LOGO_SIZE[1] / BRIEF_LOGO_SIZE[0]; ctx.img(logo, 341.8, 37.7, lw, lh);
    for (const [t, l] of [[302.9, 11.3], [425.9, 19.8], [600.4, 11.3]]) ctx.hl(t, 0, l, K.marke, 0.5); // Falz- und Lochmarken
    ctx.y = BR.folgeStart; if (ctx.onPage && ctx.pages.length > 1) ctx.onPage();
  };
  ctx.ensure = h => { if (ctx.y + h > BR.unten) ctx.newPage(); };
  ctx.labelPara = (label, text) => { // fetter Vorspann, Text läuft in derselben Zeile weiter
    const lw = ctx.w(label + ' ', 9, true), maxW = BR.XR - BR.TX, lines = []; let line = '', first = true;
    for (const wd of pt(text).split(' ')) { const t = line ? line + ' ' + wd : wd; if (ctx.w(t, 9) > maxW - (first ? lw : 0) && line) { lines.push(line); line = wd; first = false; } else line = t; } lines.push(line);
    ctx.ensure(lines.length * 10.8); ctx.t(label, BR.TX, ctx.y, { bold: true });
    lines.forEach((l, i) => { ctx.t(l, BR.TX + (i ? 0 : lw), ctx.y); ctx.y += 10.8; });
  };
  ctx.para = (s, o = {}) => { const size = o.size || 9, lh = o.lh || 10.8, x = o.x || BR.TX; for (const l of ctx.wrap(s, size, o.bold, o.maxW || (BR.XR - x))) { ctx.ensure(lh); ctx.t(l, x, ctx.y, { size, bold: o.bold, color: o.color }); ctx.y += lh; } };
  ctx.finish = () => {
    const n = ctx.pages.length, name = String(f.name || '').toUpperCase();
    const cols = [
      [[name, f.strasse, `${f.plz || ''} ${f.ort || ''}`.trim(), f.land], 56.7, 777.4, 10],
      [[f.telefon && `Tel. ${f.telefon}`, f.email && `E-Mail ${f.email}`, f.web && `Web ${f.web}`], 178.6, 778.1, 11.5],
      [[f.steuernr && `Steuer-Nr. ${f.steuernr}`, f.inhaber && `Inhaber/-in ${f.inhaber}`, f.uid && `UID ${f.uid}`], 300.5, 778.1, 11.5],
      [[f.bank && `Bank ${f.bank}`, f.iban && `IBAN ${f.iban}`, f.bic && `BIC ${f.bic}`], 422.4, 778.1, 11.5]
    ];
    ctx.pages.forEach((p, i) => {
      ctx.page = p; ctx.t(`${i + 1}/${n}`, 552.8, 752.4, { size: 7, align: 'right' });
      for (const [zeilen, x, top, lh] of cols) zeilen.filter(Boolean).forEach((z, j) => ctx.t(z, x, top + j * lh, { size: 7, color: K.blau }));
    });
  };
  ctx.newPage();
  return ctx;
}

// Kopf: Absenderzeile, Empfänger, Infoblock, Titel, Anrede + Einleitung
function briefKopf(ctx, D, g, info, titel, einleitung) {
  const f = D.settings.firma, k = kundeVon(D, g);
  ctx.t(`${String(f.name || '').toUpperCase()}  -  ${f.strasse}  -  ${f.plz} ${f.ort}`, BR.adr, 138, { size: 6 });
  const emp = empfaenger(D, g).filter(Boolean), abw = g.reAbweichend && g.re && g.re.name, q = abw ? g.re : k;
  const land = q.land || (q.strasse || q.plz ? 'Österreich' : ''); if (land) { const i = emp.findIndex(z => /^UID /.test(z)); emp.splice(i >= 0 ? i : emp.length, 0, land); }
  emp.slice(0, 7).forEach((z, i) => ctx.t(z, BR.adr, 172.6 + i * 10.8, { size: 9 }));
  const [h, ...rest] = info.rows;
  ctx.t(h[0], BR.info.l, 154.5, { size: 11 }); ctx.t(h[1], BR.info.r, 154.5, { size: 11, align: 'right' });
  let y = 168.8; for (const [a, b] of rest) { ctx.t(a, BR.info.l, y, { size: 7 }); ctx.t(b, BR.info.r, y, { size: 7, align: 'right' }); y += 10.7; }
  if (info.kunde) { y += 8.5; ctx.t('Ihre Kundennummer', BR.info.l, y, { size: 7 }); ctx.t(String(info.kunde), BR.info.r, y, { size: 7, align: 'right' }); }
  ctx.y = Math.max(267.3, 172.6 + emp.length * 10.8 + 30, y + 40);
  for (const l of ctx.wrap(titel, 12, true, BR.XR - BR.TX)) { ctx.t(l, BR.TX, ctx.y, { size: 12, bold: true }); ctx.y += 16; }
  ctx.y += 18.9; ctx.t(anredeZeile(k), BR.TX, ctx.y); ctx.y += 19.8;
  ctx.para(einleitung); ctx.y += 9.4;
}
// Positionstabelle im Vorlagen-Stil
function briefTabelle(ctx, pos) {
  const c = BR.col;
  const kopf = () => { ctx.rect(BR.XL, ctx.y, BR.XR - BR.XL, 16, ctx.K.band); const y = ctx.y + 5; ctx.t('Pos.', c.pos, y, { bold: true }); ctx.t('Beschreibung', c.desc, y, { bold: true }); ctx.t('Menge', c.menge, y, { bold: true, align: 'right' }); ctx.t('Einzelpreis', c.einzel, y, { bold: true, align: 'right' }); ctx.t('Gesamtpreis', c.gesamt, y, { bold: true, align: 'right' }); ctx.y += 22; };
  ctx.ensure(60); kopf(); ctx.onPage = kopf;
  pos.forEach((p, i) => {
    const tit = ctx.wrap(p.text, 9, true, BR.descW), det = p.detail ? ctx.wrap(p.detail, 9, false, BR.descW) : [];
    ctx.ensure(tit.length * 11 + det.length * 14.4 + 8);
    ctx.t(`${i + 1}.`, c.pos, ctx.y); ctx.t(brMenge(p), c.menge, ctx.y, { align: 'right' }); ctx.t(brEUR(p.preis), c.einzel, ctx.y, { align: 'right' }); ctx.t(brEUR(p.betrag), c.gesamt, ctx.y, { align: 'right' });
    tit.forEach((l, j) => ctx.t(l, c.desc, ctx.y + j * 11, { bold: true }));
    let y = ctx.y + (tit.length - 1) * 11; if (det.length) { y += 15.7; det.forEach((l, j) => ctx.t(l, c.desc, y + j * 14.4)); y += (det.length - 1) * 14.4; }
    ctx.y = y + 21.4;
  });
  ctx.onPage = null; ctx.y -= 5.7; ctx.hl(ctx.y, BR.XL, BR.XR, ctx.K.hair, 0.6); ctx.y += 3;
}
// Summenblock: Zeilen mit abwechselnd grauem Band, letzte Zeile fett mit Linie
function briefSummen(ctx, zeilen) {
  zeilen.forEach((z, i) => {
    ctx.ensure(17);
    const grau = z.grau != null ? z.grau : i % 2 === 0;
    if (grau) ctx.rect(BR.XL, ctx.y, BR.XR - BR.XL, 17, ctx.K.band);
    if (z.linie) ctx.hl(ctx.y, BR.XL, BR.XR, ctx.K.ink, 0.9);
    const ty = ctx.y + (z.bold ? 5.8 : 5);
    ctx.t(z.label, BR.col.desc, ty, { bold: z.bold }); if (z.wert != null && z.wert !== '') ctx.t(z.wert, BR.col.gesamt, ty, { bold: z.bold, align: 'right' });
    ctx.y += 17;
  });
}
function briefGruss(ctx, D) {
  const f = D.settings.firma; ctx.ensure(30);
  ctx.t('Mit freundlichen Grüßen', BR.TX, ctx.y); ctx.t(`${f.inhaber} - ${String(f.name || '').toUpperCase()}`, BR.TX, ctx.y + 10.8); ctx.y += 22;
}

// Zahlungs-QR-Code (EPC/GiroCode) links, Erklärung rechts daneben – nur wenn IBAN und Kontoinhaber gültig sind
function briefZahlQr(ctx, D, betrag, zweck) {
  const text = epcText(D.settings, betrag, zweck); if (!text) return;
  const M = qrMatrix(text), n = M.length, size = 78, m = size / n, x = BR.TX;
  ctx.ensure(size + 24); ctx.y += 12; const top = ctx.y;
  M.forEach((row, yy) => row.forEach((on, xx) => { if (on) ctx.rect(x + xx * m, top + yy * m, m + 0.04, m + 0.04, ctx.K.ink); }));
  const tx = x + size + 16, maxW = BR.XR - tx; let y = top + 8;
  ctx.t('Bequem mit der Banking-App bezahlen', tx, y, { bold: true }); y += 13;
  for (const l of ctx.wrap(`QR-Code scannen (z. B. „Scan & Pay“ oder „QR-Code“ in Ihrer Banking-App) – Empfänger, IBAN, Betrag von ${brEUR(betrag)} und Verwendungszweck „${zweck}“ sind bereits ausgefüllt.`, 9, false, maxW)) { ctx.t(l, tx, y); y += 10.8; }
  ctx.y = top + size + 12;
}

// --- Rechnung ---
async function briefRechnung(D, g, snap) {
  const S = D.settings, r = snap || rechnungDaten(g, D), re = g.rechnung || {}, k = kundeVon(D, g), nr = re.nummer || 'Entwurf';
  const ctx = await neuerBrief(D);
  const rows = [['Rechnungs-Nr.', nr], ['Rechnungsdatum', fmtD(re.datum || todayISO())]];
  if (g.angebot && g.angebot.nummer && !direkt(g)) rows.push(['Referenz', 'Angebot ' + g.angebot.nummer]);
  const st = re.storno;
  if (st) rows.push(['Veranstaltungsdatum', fmtD(g.datum)], ['Absage am', fmtD(st.datum)]); else rows.push(['Leistungsdatum', fmtD(g.datum)]);
  if (st) briefKopf(ctx, D, g, { rows, kunde: k.nr }, `Stornorechnung zum Auflegen bei ${anlassText(g)} am ${fmtD(g.datum)}`, `wie vereinbart stelle ich Ihnen für die Absage vom ${fmtD(st.datum)} – ${st.tage} Tage vor der Veranstaltung – gemäß den Stornobedingungen${g.angebot && g.angebot.nummer ? ' meines Angebots ' + g.angebot.nummer : ''} folgende Stornogebühr in Rechnung:`);
  else briefKopf(ctx, D, g, { rows, kunde: k.nr }, `Rechnung für das Auflegen bei ${anlassText(g)} am ${fmtD(g.datum)}`, 'vielen Dank für Ihren Auftrag und das damit verbundene Vertrauen!\nHiermit stelle ich Ihnen die folgenden Leistungen in Rechnung:');
  briefTabelle(ctx, r.pos);
  const Z = [{ label: 'Summe Positionen', wert: brEUR(r.brutto) }];
  if (r.skonto) Z.push({ label: `Skonto ${String(S.skonto).replace('.', ',')} % für Vorauszahlung (auf ${brEUR(r.skontoBasis)})`, wert: brEUR(-r.skonto) });
  Z.push(...steuerZeilen(S, 'Rechnungsbetrag', g.datum || re.datum || todayISO(), r.total), { label: 'Gesamtbetrag brutto', wert: brEUR(r.total), bold: true, linie: true, grau: true });
  const barVoll = re.barText && r.offen <= 0;
  if (r.zahlungen.length && !barVoll && r.offen !== 0) {
    for (const z of r.zahlungen) Z.push({ label: `${z.betrag < 0 ? 'Rückzahlung' : z.art === 'bar' ? 'Erhaltene Barzahlung' : 'Erhaltene Zahlung'} vom ${fmtD(z.datum)}`, wert: brEUR(-z.betrag), grau: false });
    Z.push(r.offen > 0 ? { label: 'Offener Betrag', wert: brEUR(r.offen), bold: true, linie: true, grau: true } : { label: 'Guthaben zu Ihren Gunsten', wert: brEUR(-r.offen), bold: true, linie: true, grau: true });
  }
  briefSummen(ctx, Z);
  ctx.y += 25.4;
  if (barVoll) ctx.para(re.barText);
  else if (r.offen > 0) { ctx.para(`Bitte überweisen Sie den ${r.zahlungen.length ? 'offenen ' : ''}Betrag von ${brEUR(r.offen)} umgehend unter Angabe der Rechnungsnummer ${nr} auf das unten angeführte Konto.`); briefZahlQr(ctx, D, r.offen, re.nummer ? `Rechnung ${re.nummer}` : `DJ ${fmtD(g.datum)}`); }
  else if (r.offen === 0) ctx.para(r.zahlungen.length ? 'Der Rechnungsbetrag wurde bereits vollständig bezahlt. Vielen Dank!' : 'Vielen Dank!');
  else ctx.para(`Den zu viel bezahlten Betrag von ${brEUR(-r.offen)} überweise ich Ihnen zurück.`);
  if (r.skonto) { ctx.y += 4; ctx.para(`Für die vollständige Vorauszahlung bis ${fmtD(addDays(g.datum, -S.fristTage))} wurde Skonto auf die ursprünglich gebuchten Leistungen gewährt. Eine Verlängerung wird zum vollen Tarif verrechnet.`); }
  ctx.y += 9; briefGruss(ctx, D);
  ctx.finish(); return ctx.doc.save();
}

// --- Angebot (mit Unterschriftsfeldern) ---
async function briefAngebot(D, g, sig) {
  const S = D.settings, c = gigCalc(g, S), v = c.v, a = g.angebot || {}, k = kundeVon(D, g), nr = a.nummer || 'Entwurf';
  const ctx = await neuerBrief(D); const { K } = ctx;
  const gueltig = fmtD(angebotGueltig(a));
  const rows = [['Angebots-Nr.', nr], ['Angebotsdatum', fmtD(a.datum || todayISO())]];
  if (a.version > 1) rows.push(['Version', String(a.version)]);
  rows.push(['Gültig bis', gueltig], ['Veranstaltungsdatum', fmtD(g.datum)]);
  if (g.beginn && g.ende) rows.push(['Spielzeit', `${g.beginn} – ${g.ende} Uhr`]);
  const loc = g.location.name || g.location.adresse; if (loc) { let v = String(loc); while (v.length > 4 && ctx.w(v, 7) > 135) v = v.slice(0, -2).trim() + '…'; rows.push(['Location', v.replace(/…+$/, '…')]); }
  briefKopf(ctx, D, g, { rows, kunde: k.nr }, `Angebot für das Auflegen bei ${anlassText(g)} am ${fmtD(g.datum)}`,
    'vielen Dank für Ihre Anfrage und das damit verbundene Vertrauen!\nGerne biete ich Ihnen die folgenden Leistungen an:');
  briefTabelle(ctx, v.pos);
  const Z = [{ label: 'Summe Positionen', wert: brEUR(v.summe) }]; Z.push(...steuerZeilen(S, 'Angebotsbetrag', g.datum || a.datum || todayISO(), v.summe), { label: 'Gesamtbetrag brutto', wert: brEUR(v.summe), bold: true, linie: true, grau: true });
  briefSummen(ctx, Z);
  ctx.y += 25.4;
  ctx.labelPara('Verlängerung:', `je angefangene Stunde ${brEUR(v.tarif.verl)} (1–60 Minuten = 1 Stunde). Wird nach der Veranstaltung abgerechnet und ist im Angebotsbetrag nicht enthalten.`); ctx.y += 5;
  ctx.labelPara('Zahlung:', `50 % (${brEUR(c.anz)}) bis ${fmtD(c.frist)}, die restlichen 50 % (${brEUR(c.rest)}) am Veranstaltungstag – oder Vorauszahlung des Gesamtbetrags bis ${fmtD(c.frist)} mit ${String(S.skonto).replace('.', ',')} % Skonto: dann nur ${brEUR(c.voraus)}. Verwendungszweck: ${nr}.`); ctx.y += 5;
  const sb = stornoBed(g, S); if (sb) { ctx.labelPara('Stornierung:', stornoText(sb)); ctx.y += 5; }
  const ausf = !a.status || a.status === 'entwurf' ? (S.notfall && S.notfall.imAngebot && S.notfall.klausel) || '' : a.ausfall || ''; if (ausf) { ctx.labelPara('Ausfall:', ausf); ctx.y += 5; }
  ctx.labelPara('Fotos & Videos:', fotoText(a.status && a.status !== 'entwurf' && a.foto ? a.foto : g.foto)); ctx.y += 5;
  if (sig) ctx.para(`Elektronisch unterschrieben am ${fmtD(sig.datum)}${sig.zeit ? ' um ' + sig.zeit + ' Uhr' : ''} (${sig.art}) – damit verbindlicher Auftrag. Unveränderliche Fassung, spätere Zusatzleistungen werden gesondert verrechnet.`, { size: 7, lh: 9, color: K.mut });
  else ctx.para('Mit Ihrer Unterschrift wird das Angebot zum verbindlichen Auftrag.');
  // Unterschriften: links „Angebot angenommen“ (Kunde), rechts Gruß + Unterschrift DJ
  if (ctx.y + 16 + 68 > 764) ctx.newPage(); ctx.y += 16; const T = ctx.y, LY = T + 54;
  const djSig = sig ? sig.dj : (S.unterschrift ? dataUrlBytes(S.unterschrift) : null);
  ctx.t('Angebot angenommen:', BR.TX, T, { bold: true });
  const o1 = [BR.TX, BR.TX + 104], o2 = [BR.TX + 118, 312];
  ctx.hl(LY, o1[0], o1[1], K.ink, 0.6); ctx.hl(LY, o2[0], o2[1], K.ink, 0.6);
  ctx.t('Ort, Datum', o1[0], LY + 4, { size: 7 }); ctx.t('Unterschrift / Firmenstempel', o2[0], LY + 4, { size: 7 });
  if (sig) {
    ctx.t(`${sig.ort || k.ort || S.firma.ort}, ${fmtD(sig.datum)}`, o1[0], LY - 13);
    if (sig.kunde) { const im = await ctx.doc.embedPng(sig.kunde); const h = 40, w = Math.min(o2[1] - o2[0], im.width * h / im.height); ctx.img(im, o2[0], LY - h - 2, w, h); }
    if (sig.kundeName) ctx.t(sig.kundeName, o2[0], LY + 13, { size: 7, color: K.mut });
  }
  const RX = 352;
  ctx.t('Mit freundlichen Grüßen', RX, T);
  if (djSig) { const im = await ctx.doc.embedPng(djSig); const h = 38, w = Math.min(170, im.width * h / im.height); ctx.img(im, RX, LY - h - 1, w, h); }
  ctx.t(`${S.firma.inhaber} - ${String(S.firma.name || '').toUpperCase()}`, RX, LY + 2.5);
  ctx.y = LY + 26;
  ctx.finish(); return ctx.doc.save();
}

// --- Gutschrift (Rechnungskorrektur) ---
async function briefGutschrift(D, g, gu) {
  const S = D.settings, re = g.rechnung, k = kundeVon(D, g), rd = re.snap, nr = gu.nummer || 'Entwurf';
  const ctx = await neuerBrief(D);
  briefKopf(ctx, D, g, { rows: [['Gutschrift-Nr.', nr], ['Gutschriftdatum', fmtD(gu.datum)], ['Zu Rechnung', re.nummer], ['Rechnungsdatum', fmtD(re.datum)], ['Leistungsdatum', fmtD(g.datum)]], kunde: k.nr },
    `${gu.art === 'storno' ? 'Stornogutschrift' : 'Gutschrift'} zu Rechnung ${re.nummer} vom ${fmtD(re.datum)}`,
    `${gu.art === 'storno' ? `hiermit storniere ich die Rechnung ${re.nummer} vom ${fmtD(re.datum)} vollständig.` : `zur Rechnung ${re.nummer} vom ${fmtD(re.datum)} schreibe ich Ihnen folgenden Betrag gut.`}${gu.grund ? ' Grund: ' + gu.grund + '.' : ''}`);
  briefTabelle(ctx, gu.pos.map(p => ({ text: p.text, detail: '', menge: 1, einheit: 'pausch.', preis: p.betrag, betrag: p.betrag })));
  const gst = steuerZeilen(S, 'Gutschriftbetrag', g.datum || re.datum, gu.total).filter(z => !/^Gesamtbetrag netto$/.test(z.label) || ustSatz(S, g.datum || re.datum));
  briefSummen(ctx, [{ label: 'Summe Positionen', wert: brEUR(gu.total) }, ...gst, { label: 'Gutschriftbetrag brutto', wert: brEUR(gu.total), bold: true, linie: true, grau: true }]);
  const vorher = (g.gutschriften || []).filter(x => x.id !== gu.id && x.datum <= gu.datum).reduce((s, x) => s + x.total, 0);
  const neu = rd.total - vorher - gu.total, bez = g.zahlungen.filter(z => z.datum <= gu.datum).reduce((s, z) => s + z.betrag, 0), saldo = neu - bez;
  ctx.y += 20; ctx.ensure(110); ctx.t(`Abrechnung zur Rechnung ${re.nummer}`, BR.TX, ctx.y, { bold: true }); ctx.y += 16;
  briefSummen(ctx, [{ label: `Rechnungsbetrag ${re.nummer}`, wert: brEUR(rd.total) }, ...(vorher ? [{ label: 'Bisherige Gutschriften', wert: brEUR(-vorher) }] : []), { label: 'Diese Gutschrift', wert: brEUR(-gu.total) }, { label: 'Neuer Rechnungsbetrag', wert: brEUR(neu) }, { label: 'Bereits bezahlt', wert: brEUR(-bez) },
    saldo < 0 ? { label: 'Rückzahlung an Sie', wert: brEUR(-saldo), bold: true, linie: true, grau: true } : saldo > 0 ? { label: 'Noch offen', wert: brEUR(saldo), bold: true, linie: true, grau: true } : { label: 'Ausgeglichen', wert: brEUR(0), bold: true, linie: true, grau: true }]);
  ctx.y += 25.4;
  if (saldo < 0) ctx.para(`Den Betrag von ${brEUR(-saldo)} überweise ich Ihnen zurück. Bitte teilen Sie mir dafür Ihre Bankverbindung (IBAN) mit, falls ich sie noch nicht habe.`);
  else if (saldo > 0) ctx.para(`Bitte überweisen Sie den offenen Betrag von ${brEUR(saldo)} unter Angabe der Rechnungsnummer ${re.nummer} auf das unten angeführte Konto.`);
  else ctx.para('Damit ist die Rechnung vollständig ausgeglichen.');
  ctx.y += 9; briefGruss(ctx, D);
  ctx.finish(); return ctx.doc.save();
}

export {
  anlassText, anredeZeile, brFontCtx, briefAngebot, briefGutschrift, briefRechnung, nachname
};
