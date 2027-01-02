// DJ RaphX Buchhaltung – Briefpapier-PDFs: Angebot, Rechnung, Gutschrift (Design wie die Skill-Vorlagen)
import {
  addDays, angebotGueltig, artenListe, direkt, fmtD, fmtNum, fotoText, gigCalc, rechnungDaten, stornoBed, stornoText, todayISO, ustSatz, ustTeil
} from './core.js';
import { BRIEF_FONTS } from './assets.js';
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

// TrueType-Schriften (WinAnsi) einbetten. brFontCtx: Open Sans für die Monatsberichte; fontCtx: beliebiger Satz (neuer Briefbogen)
function brFontCtx(L, doc) { const F = fontCtx(L, doc, BRIEF_FONTS); return { ...F, w: (s, size = 9, bold) => F.w(s, size, bold ? 'bold' : 'reg'), t: (page, s, x, top, o = {}) => F.t(page, s, x, top + 0.708 * (o.size || 9), { ...o, cut: o.bold ? 'bold' : 'reg' }), kuerzen: (s, size, bold, maxW) => F.kuerzen(s, size, bold ? 'bold' : 'reg', maxW) }; }
function fontCtx(L, doc, SATZ) {
  const fonts = {}, keys = new Map(), m = {};
  for (const k of Object.keys(SATZ)) {
    const ff = SATZ[k], bytes = b64.dec(ff.b64); m[k] = { asc: ff.asc, desc: ff.desc };
    const file = doc.context.register(doc.context.flateStream(bytes, { Length1: bytes.length }));
    const desc = doc.context.register(doc.context.obj({ Type: 'FontDescriptor', FontName: ff.name, Flags: 32, FontBBox: ff.bbox, ItalicAngle: 0, Ascent: ff.asc, Descent: ff.desc, CapHeight: ff.cap, StemV: /bold|head/.test(k) ? 140 : 80, FontFile2: file }));
    fonts[k] = { ref: doc.context.register(doc.context.obj({ Type: 'Font', Subtype: 'TrueType', BaseFont: ff.name, FirstChar: 32, LastChar: 255, Widths: ff.w, Encoding: 'WinAnsiEncoding', FontDescriptor: desc })), w: ff.w, tag: 'F' + k };
  }
  const fontKey = (page, fo) => { const id = page.ref.toString() + fo.tag; if (!keys.has(id)) keys.set(id, page.node.newFontDictionary(fo.tag, fo.ref)); return keys.get(id); };
  const w = (s, size = 9, cut = 'reg') => { const fo = fonts[cut]; return brCodes(s).reduce((t, c) => t + (fo.w[c - 32] || 0), 0) * size / 1000; };
  // top = Abstand der Grundlinie von oben
  const t = (page, s, x, base, o = {}) => {
    const size = o.size || 9, cut = o.cut || 'reg', fo = fonts[cut], codes = brCodes(s); if (!codes.length) return;
    let xx = x; if (o.align === 'right') xx = x - w(s, size, cut); if (o.align === 'center') xx = x - w(s, size, cut) / 2;
    const c = o.color || L.rgb(0, 0, 0), hex = codes.map(n => n.toString(16).padStart(2, '0')).join('');
    page.pushOperators(L.pushGraphicsState(), L.beginText(), L.setFillingRgbColor(c.red, c.green, c.blue), L.setFontAndSize(fontKey(page, fo), size), L.moveText(xx, page.getHeight() - base), L.showText(L.PDFHexString.of(hex)), L.endText(), L.popGraphicsState());
  };
  const kuerzen = (s, size, cut, maxW) => { s = pt(s); if (w(s, size, cut) <= maxW) return s; while (s.length > 1 && w(s + '…', size, cut) > maxW) s = s.slice(0, -1); return s.trimEnd() + '…'; };
  return { fonts, w, t, kuerzen, m };
}
// ===== Briefbogen im neuen DJ-RAPHX-Design (wie die Vorlagen der Skills „Angebot“ und „Rechnung“) =====
// Weißes A4, Logo und Kontakt oben, blaue Linien, Montserrat für Überschriften, Source Sans 3 für Text.
// Koordinaten als „top“ (Abstand von oben) in pt; die Vorlage misst in px (794 px = 595,28 pt, Faktor 0,75).
const BV = { W: 595.28, H: 841.89, XL: 39, XR: 556.28, lh: 14.25, gap: 9.75, size: 11 };
BV.B = BV.XR - BV.XL;
const SP = [0.06, 0.195, 0.39, 0.108, 0.132, 0.115]; // Spaltenbreiten der Positionstabelle wie in der Vorlage
const INSTAGRAM = '@dj_raphx';
const brEUR2 = c => fmtNum(c).replace('−', '-') + ' €';
let _schriften = null;
const briefSchriften = () => (_schriften = _schriften || Promise.all([
  fetch('/brief/schriften.json').then(r => { if (!r.ok) throw new Error('Schriften für den Briefbogen nicht ladbar'); return r.json(); }),
  fetch('/brief/logo.png').then(r => { if (!r.ok) throw new Error('Logo für den Briefbogen nicht ladbar'); return r.arrayBuffer(); })
]).catch(e => { _schriften = null; throw e; }));

async function neuerBrief(D) {
  const L = await pdfLib(); const doc = await L.PDFDocument.create();
  const [FS, logoBytes] = await briefSchriften();
  const { W, H, XL, XR } = BV, S = D.settings, f = S.firma;
  const logo = await doc.embedPng(new Uint8Array(logoBytes));
  const hex = h => L.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
  const K = { ink: hex('#171b2e'), blau: hex('#2841d6'), blau2: hex('#2337b8'), tint: hex('#eaf4fd'), fuss: hex('#3a4160'), weiss: hex('#ffffff'), mut: hex('#5a6080') };
  const ctx = { L, doc, D, K, pages: [], y: 0, page: null };
  const F = fontCtx(L, doc, FS);
  // Schnitt: reg | semi | bold | head (Montserrat Bold). o.lh = Zeilenhöhe, Text sitzt wie im Browser mittig darin.
  ctx.w = (s, size = BV.size, cut = 'reg') => F.w(s, size, cut);
  ctx.t = (s, x, top, o = {}) => { const size = o.size || BV.size, cut = o.cut || 'reg', lh = o.lh || size * 1.3, m = F.m[cut]; F.t(ctx.page, s, x, top + lh / 2 + (m.asc + m.desc) / 2000 * size, { size, cut, align: o.align, color: o.color || K.ink }); };
  ctx.wrap = (s, size, cut, maxW) => {
    const out = [];
    for (const para of pt(s).split('\n')) { let line = ''; for (const wd of para.split(' ')) { const t = line ? line + ' ' + wd : wd; if (ctx.w(t, size, cut) > maxW && line) { out.push(line); line = wd; } else line = t; } out.push(line); }
    return out;
  };
  ctx.rect = (x, top, w, h, color) => ctx.page.drawRectangle({ x, y: H - top - h, width: w, height: h, color });
  ctx.hl = (top, x1, x2, color = K.blau, th = 1.5) => ctx.rect(x1, top, x2 - x1, th, color);
  ctx.img = (im, x, top, w, h) => ctx.page.drawImage(im, { x, y: H - top - h, width: w, height: h });
  // Band mit abgerundeten Ecken unten (letzte Summenzeile)
  ctx.bandUnten = (x, top, w, h, r, color) => ctx.page.drawSvgPath(`M0 0 H${w} V${h - r} Q${w} ${h} ${w - r} ${h} H${r} Q0 ${h} 0 ${h - r} Z`, { x, y: H - top, color, borderWidth: 0 });
  // Kopf und Fuß auf jeder Seite
  const kontakt = [f.inhaber, [f.strasse, `${f.plz || ''} ${f.ort || ''}`.trim()].filter(Boolean).join(', '), f.email, f.telefon, f.web].filter(Boolean);
  const fuss = [
    ['Inhaber', f.inhaber, [f.strasse, `${f.plz || ''} ${f.ort || ''}`.trim()].filter(Boolean).join(', '), f.uid && `UID: ${f.uid}`],
    [f.email && `Mail: ${f.email}`, f.web && `Web: ${f.web}`, `Instagram: ${f.instagram || INSTAGRAM}`, f.steuernr && `Steuer-Nr.: ${f.steuernr}`],
    [f.bank, f.iban && `IBAN: ${f.iban}`, f.bic && `BIC: ${f.bic}`]
  ].map(c => c.filter(Boolean));
  const fz = Math.max(...fuss.map(c => c.length)), fussTop = H - 16.5 - fz * 12, fussLinie = fussTop - 6 - 1.5;
  ctx.unten = fussLinie - 8;
  ctx.newPage = () => {
    const p = doc.addPage([W, H]); ctx.page = p; ctx.pages.push(p);
    const lw = 222, lh = lw * logo.height / logo.width; ctx.img(logo, XL, 21, lw, lh);
    const kt = 21 + (lh - kontakt.length * 13.125) / 2;
    kontakt.forEach((z, i) => ctx.t(z, XR, kt + i * 13.125, { size: 10, lh: 13.125, cut: i ? 'reg' : 'bold', align: 'right' }));
    const linie = 21 + lh + 10.5; ctx.hl(linie, XL, XR);
    ctx.y = linie + 1.5 + 10.5; if (ctx.onPage && ctx.pages.length > 1) ctx.onPage();
  };
  ctx.ensure = h => { if (ctx.y + h > ctx.unten) ctx.newPage(); };
  ctx.para = (s, o = {}) => { const size = o.size || BV.size, lh = o.lh || BV.lh, x = o.x || XL; for (const l of ctx.wrap(s, size, o.cut || 'reg', o.maxW || (XR - x))) { ctx.ensure(lh); ctx.t(l, x, ctx.y, { size, lh, cut: o.cut, color: o.color }); ctx.y += lh; } };
  // Hinweisblock: blaue fette Bezeichnung links, Text rechts daneben (Zahlung, Skonto, Stornierung …)
  ctx.hinweise = rows => {
    rows = rows.filter(r => r && r[1]); if (!rows.length) return;
    const lw = Math.max(66, ...rows.map(r => ctx.w(r[0], BV.size, 'bold'))) + 9, maxW = BV.B - lw;
    rows.forEach(([label, text], i) => {
      const lines = ctx.wrap(text, BV.size, 'reg', maxW); ctx.ensure(lines.length * BV.lh);
      ctx.t(label, XL, ctx.y, { cut: 'bold', color: K.blau2, lh: BV.lh });
      lines.forEach(l => { ctx.t(l, XL + lw, ctx.y, { lh: BV.lh }); ctx.y += BV.lh; });
      if (i < rows.length - 1) ctx.y += 2.25;
    });
    ctx.y += BV.gap;
  };
  ctx.finish = () => {
    const n = ctx.pages.length, xs = [[XL, 'left'], [XL + BV.B * 0.4, 'left'], [XR, 'right']];
    ctx.pages.forEach((p, i) => {
      ctx.page = p; ctx.hl(fussLinie, XL, XR);
      fuss.forEach((c, j) => c.forEach((z, k) => ctx.t(z, xs[j][0], fussTop + k * 12, { size: 9, lh: 12, color: K.fuss, align: xs[j][1] })));
      if (n > 1) ctx.t(`Seite ${i + 1} von ${n}`, XR, fussLinie - 14, { size: 8, lh: 10, color: K.mut, align: 'right' });
    });
  };
  ctx.newPage();
  return ctx;
}

// Kopf: Empfänger links, Dokumentdaten rechts, Überschrift, Anrede + Einleitung
function briefKopf(ctx, D, g, rows, titel, einleitung) {
  const { XL, XR, lh, gap } = BV, k = kundeVon(D, g), abw = g.reAbweichend && g.re && g.re.name, q = abw ? g.re : k;
  const emp = empfaenger(D, g).filter(Boolean); const land = q.land && q.land !== 'Österreich' ? q.land : '';
  if (land) { const i = emp.findIndex(z => /^UID /.test(z)); emp.splice(i >= 0 ? i : emp.length, 0, land); }
  const top = ctx.y; let yl = top;
  emp.slice(0, 7).forEach((z, i) => { const s = i ? BV.size : 12, l = i ? lh : 16.5; ctx.t(z, XL, yl, { size: s, lh: l, cut: i ? 'reg' : 'bold' }); yl += l; });
  const bx = XR - 189; let yr = top;
  for (const [a, b] of rows) { ctx.t(a, bx, yr, { lh }); ctx.t(F2kurz(ctx, b, 189 - ctx.w(a) - 12), XR, yr, { lh, cut: 'semi', align: 'right' }); yr += lh; }
  ctx.y = Math.max(yl, yr) + gap;
  for (const l of ctx.wrap(titel, 15, 'head', BV.B)) { ctx.t(l, XL, ctx.y, { size: 15, lh: 19.5, cut: 'head', color: ctx.K.blau }); ctx.y += 19.5; }
  ctx.y += gap;
  ctx.t(anredeZeile(k), XL, ctx.y, { cut: 'bold', lh }); ctx.y += lh;
  ctx.para(einleitung); ctx.y += gap;
}
const F2kurz = (ctx, s, maxW) => { s = pt(String(s == null ? '' : s)); if (ctx.w(s, BV.size, 'semi') <= maxW) return s; while (s.length > 1 && ctx.w(s + '…', BV.size, 'semi') > maxW) s = s.slice(0, -1); return s.trimEnd() + '…'; };

// Positionstabelle: blaue Kopfzeile mit Linie, Zeilen abwechselnd hellblau
function briefTabelle(ctx, pos) {
  const { XL, lh } = BV, K = ctx.K, xs = []; let x = XL; for (const s of SP) { xs.push(x); x += BV.B * s; } xs.push(BV.XR);
  const cell = (i, pad = 6) => ({ l: xs[i] + pad, r: xs[i + 1] - pad, w: xs[i + 1] - xs[i] - 2 * pad });
  const kopf = () => {
    const y = ctx.y, o = { size: 9.75, lh: 13.5, cut: 'head', color: K.blau2 };
    ['Pos.', 'Leistung', 'Beschreibung'].forEach((t, i) => ctx.t(t, cell(i).l, y + 5.25, o));
    ['Menge', 'Einzelpreis', 'Gesamt'].forEach((t, i) => ctx.t(t, cell(i + 3).r, y + 5.25, { ...o, align: 'right' }));
    ctx.hl(y + 24, XL, BV.XR); ctx.y = y + 25.5;
  };
  ctx.ensure(70); kopf(); ctx.onPage = kopf;
  pos.forEach((p, i) => {
    const le = ctx.wrap(p.text, BV.size, 'semi', cell(1).w), be = p.detail ? ctx.wrap(p.detail, BV.size, 'reg', cell(2).w) : [];
    const h = Math.max(le.length, be.length, 1) * lh + 9; ctx.ensure(h);
    if (i % 2 === 0) ctx.rect(XL, ctx.y, BV.B, h, K.tint);
    const y = ctx.y + 4.5;
    ctx.t(`${i + 1}`, cell(0).l, y, { lh, cut: 'semi', color: K.blau2 });
    le.forEach((l, j) => ctx.t(l, cell(1).l, y + j * lh, { lh, cut: 'semi' }));
    be.forEach((l, j) => ctx.t(l, cell(2).l, y + j * lh, { lh }));
    ctx.t(brMenge(p), cell(3).r, y, { lh, align: 'right' }); ctx.t(brEUR2(p.preis), cell(4).r, y, { lh, align: 'right' }); ctx.t(brEUR2(p.betrag), cell(5).r, y, { lh, cut: 'semi', align: 'right' });
    ctx.y += h;
  });
  ctx.onPage = null;
}
// Summen unter der Tabelle: erste Zeile „Gesamtsumme“ (blau, Linie), dazwischen Abzüge, letzte Zeile als blaues Band.
// Zeilen ohne Betrag (Kleinunternehmer-Hinweis) kommen als Absatz unter die Tabelle.
function briefSummen(ctx, zeilen, o = {}) {
  const { XL, XR } = BV, K = ctx.K, lx = XL + BV.B * SP[0] + 6, rx = XR - 6;
  const mit = zeilen.filter(z => z.wert != null && z.wert !== ''), ohne = zeilen.filter(z => !(z.wert != null && z.wert !== ''));
  mit.forEach((z, i) => {
    const letzte = i === mit.length - 1, erste = i === 0 && o.kopf !== false && !letzte;
    if (letzte) {
      ctx.ensure(28.5); const y = ctx.y; ctx.bandUnten(XL, y, BV.B, 28.5, 4.5, K.blau);
      const s = { size: 12.75, lh: 16.5, cut: 'head', color: K.weiss }; ctx.t(z.label, lx, y + 6, s); ctx.t(z.wert, rx, y + 6, { ...s, align: 'right' }); ctx.y += 28.5;
    } else if (erste) {
      ctx.ensure(28.5 + 28.5); const y = ctx.y; ctx.hl(y, XL, XR);
      const s = { size: 11.25, lh: 15, cut: 'head', color: K.blau2 }; ctx.t(z.label, lx, y + 6.75 + 1.5, s); ctx.t(z.wert, rx, y + 6.75 + 1.5, { ...s, align: 'right' }); ctx.y += 30;
    } else {
      ctx.ensure(21.75 + 28.5); const y = ctx.y + 1.5;
      ctx.t(z.label, lx, y, { lh: BV.lh, cut: z.bold ? 'semi' : 'reg' }); ctx.t(z.wert, rx, y, { lh: BV.lh, cut: 'semi', align: 'right' }); ctx.y += 21.75;
    }
  });
  ctx.y += BV.gap;
  for (const z of ohne) { ctx.para(z.label); ctx.y += BV.gap; }
}
async function briefUnterschrift(ctx, D, x, bild) {
  const f = D.settings.firma, K = ctx.K, T = ctx.y;
  ctx.t('Mit freundlichen Grüßen', x, T, { cut: 'bold', lh: BV.lh });
  const linie = T + BV.lh + 34.5;
  if (bild) { const im = await ctx.doc.embedPng(bild); const h = 28.5, w = Math.min(133.5, im.width * h / im.height); ctx.img(im, x, linie - h - 1.5, w, h); }
  ctx.hl(linie, x, x + 169.5, K.ink, 0.75);
  ctx.t(`${f.inhaber}, ${String(f.name || '').toUpperCase()}`, x, linie + 2.25, { size: 10, lh: 13.125 });
  return linie + 2.25 + 13.125;
}
async function briefGruss(ctx, D) {
  const S = D.settings; ctx.ensure(BV.lh + 34.5 + 16);
  ctx.y = await briefUnterschrift(ctx, D, BV.XL, S.unterschrift ? dataUrlBytes(S.unterschrift) : null);
}

// Zahlungs-QR-Code (EPC/GiroCode) links, Erklärung rechts daneben – nur wenn IBAN und Kontoinhaber gültig sind
function briefZahlQr(ctx, D, betrag, zweck) {
  const text = epcText(D.settings, betrag, zweck); if (!text) return;
  const M = qrMatrix(text), n = M.length, size = 78, m = size / n, x = BV.XL;
  ctx.ensure(size + 12); const top = ctx.y;
  M.forEach((row, yy) => row.forEach((on, xx) => { if (on) ctx.rect(x + xx * m, top + yy * m, m + 0.04, m + 0.04, ctx.K.ink); }));
  const tx = x + size + 16, maxW = BV.XR - tx; let y = top + 6;
  ctx.t('Bequem mit der Banking-App bezahlen', tx, y, { cut: 'bold', color: ctx.K.blau2, lh: BV.lh }); y += BV.lh;
  for (const l of ctx.wrap(`QR-Code scannen (z. B. „Scan & Pay“ oder „QR-Code“ in Ihrer Banking-App) – Empfänger, IBAN, Betrag von ${brEUR2(betrag)} und Verwendungszweck „${zweck}“ sind bereits ausgefüllt.`, BV.size, 'reg', maxW)) { ctx.t(l, tx, y, { lh: BV.lh }); y += BV.lh; }
  ctx.y = Math.max(top + size, y) + BV.gap;
}

// --- Rechnung ---
async function briefRechnung(D, g, snap) {
  const S = D.settings, r = snap || rechnungDaten(g, D), re = g.rechnung || {}, k = kundeVon(D, g), nr = re.nummer || 'Entwurf';
  const ctx = await neuerBrief(D);
  const rows = [['Rechnungsnummer', nr], ['Rechnungsdatum', fmtD(re.datum || todayISO())]];
  const st = re.storno;
  if (st) rows.push(['Veranstaltungsdatum', fmtD(g.datum)], ['Absage am', fmtD(st.datum)]); else rows.push(['Leistungsdatum', fmtD(g.datum)]);
  if (g.angebot && g.angebot.nummer && !direkt(g)) rows.push(['Angebotsnummer', g.angebot.nummer]);
  if (k.nr) rows.push(['Kundennummer', String(k.nr)]);
  if (st) briefKopf(ctx, D, g, rows, `Stornorechnung zur DJ-Dienstleistung bei ${anlassText(g)} am ${fmtD(g.datum)}`, `wie vereinbart stelle ich Ihnen für die Absage vom ${fmtD(st.datum)} – ${st.tage} Tage vor der Veranstaltung – gemäß den Stornobedingungen${g.angebot && g.angebot.nummer ? ' meines Angebots ' + g.angebot.nummer : ''} folgende Stornogebühr in Rechnung:`);
  else briefKopf(ctx, D, g, rows, `Rechnung für die DJ-Dienstleistung bei ${anlassText(g)} am ${fmtD(g.datum)}`, `vielen Dank, dass ich bei ${anlassText(g)} auflegen durfte. Ich verrechne Ihnen hiermit folgende Leistungen:`);
  briefTabelle(ctx, r.pos);
  const Z = [{ label: 'Gesamtsumme', wert: brEUR2(r.brutto) }];
  if (r.skonto) Z.push({ label: `Skonto ${String(S.skonto).replace('.', ',')} % für Vorauszahlung (auf ${brEUR2(r.skontoBasis)})`, wert: brEUR2(-r.skonto) });
  Z.push(...steuerZeilen(S, 'Rechnungsbetrag', g.datum || re.datum || todayISO(), r.total).map(z => ({ ...z, wert: z.wert && z.wert.replace(/ EUR$/, ' €') })));
  const barVoll = re.barText && r.offen <= 0, mitZahlung = r.zahlungen.length && !barVoll && r.offen !== 0;
  Z.push({ label: 'Gesamtbetrag brutto', wert: brEUR2(r.total), bold: true });
  if (mitZahlung) {
    for (const z of r.zahlungen) Z.push({ label: `${z.betrag < 0 ? 'Rückzahlung' : z.art === 'bar' ? 'Erhaltene Barzahlung' : 'Erhaltene Zahlung'} vom ${fmtD(z.datum)}`, wert: brEUR2(-z.betrag) });
    Z.push(r.offen > 0 ? { label: 'Offener Betrag', wert: brEUR2(r.offen) } : { label: 'Guthaben zu Ihren Gunsten', wert: brEUR2(-r.offen) });
  }
  briefSummen(ctx, Z);
  const H = [];
  if (barVoll) H.push(['Zahlung', re.barText]);
  else if (r.offen > 0) H.push(['Zahlung', `Bitte überweisen Sie den ${r.zahlungen.length ? 'offenen ' : ''}Betrag von ${brEUR2(r.offen)} umgehend unter Angabe der Rechnungsnummer ${nr} auf das unten angeführte Konto.`]);
  else if (r.offen === 0) H.push(['Zahlung', r.zahlungen.length ? 'Der Rechnungsbetrag wurde bereits vollständig bezahlt. Vielen Dank!' : 'Vielen Dank!']);
  else H.push(['Guthaben', `Den zu viel bezahlten Betrag von ${brEUR2(-r.offen)} überweise ich Ihnen zurück.`]);
  if (r.skonto) H.push(['Skonto', `Für die vollständige Vorauszahlung bis ${fmtD(addDays(g.datum, -S.fristTage))} wurde Skonto auf die ursprünglich gebuchten Leistungen gewährt. Eine Verlängerung wird zum vollen Tarif verrechnet.`]);
  ctx.hinweise(H);
  if (!barVoll && r.offen > 0) briefZahlQr(ctx, D, r.offen, re.nummer ? `Rechnung ${re.nummer}` : `DJ ${fmtD(g.datum)}`);
  ctx.para('Vielen Dank für Ihr Vertrauen. Bei Fragen zur Rechnung erreichen Sie mich jederzeit.'); ctx.y += BV.gap;
  await briefGruss(ctx, D);
  ctx.finish(); return ctx.doc.save();
}

// --- Angebot (mit Unterschriftsfeldern) ---
async function briefAngebot(D, g, sig) {
  const S = D.settings, c = gigCalc(g, S), v = c.v, a = g.angebot || {}, k = kundeVon(D, g), nr = a.nummer || 'Entwurf';
  const ctx = await neuerBrief(D); const { K } = ctx, { XL, lh } = BV;
  const rows = [['Angebotsnummer', nr], ['Angebotsdatum', fmtD(a.datum || todayISO())]];
  if (a.version > 1) rows.push(['Version', String(a.version)]);
  rows.push(['Gültig bis', fmtD(angebotGueltig(a))], ['Veranstaltungsdatum', fmtD(g.datum)]);
  if (g.beginn && g.ende) rows.push(['Spielzeit', `${g.beginn} – ${g.ende} Uhr`]);
  const loc = g.location.name || g.location.adresse; if (loc) rows.push(['Location', String(loc)]);
  if (k.nr) rows.push(['Kundennummer', String(k.nr)]);
  briefKopf(ctx, D, g, rows, `Angebot für die DJ-Dienstleistung bei ${anlassText(g)} am ${fmtD(g.datum)}`,
    'vielen Dank für Ihre Anfrage. Ich unterbreite Ihnen hiermit folgendes Angebot:');
  briefTabelle(ctx, v.pos);
  const Z = [{ label: 'Gesamtsumme', wert: brEUR2(v.summe) }];
  Z.push(...steuerZeilen(S, 'Angebotsbetrag', g.datum || a.datum || todayISO(), v.summe).map(z => ({ ...z, wert: z.wert && z.wert.replace(/ EUR$/, ' €') })), { label: 'Gesamtbetrag brutto', wert: brEUR2(v.summe) });
  briefSummen(ctx, Z);
  const sb = stornoBed(g, S), ausf = !a.status || a.status === 'entwurf' ? (S.notfall && S.notfall.imAngebot && S.notfall.klausel) || '' : a.ausfall || '';
  ctx.hinweise([
    ['Verlängerung', `je angefangene Stunde ${brEUR2(v.tarif.verl)} (1–60 Minuten = 1 Stunde). Wird nach der Veranstaltung abgerechnet und ist im Angebotsbetrag nicht enthalten.`],
    ['Zahlung', `50 % (${brEUR2(c.anz)}) bis ${fmtD(c.frist)}, die restlichen 50 % (${brEUR2(c.rest)}) am Veranstaltungstag – oder Vorauszahlung des Gesamtbetrags bis ${fmtD(c.frist)} mit ${String(S.skonto).replace('.', ',')} % Skonto: dann nur ${brEUR2(c.voraus)}. Verwendungszweck: ${nr}.`],
    sb && ['Stornierung', stornoText(sb)],
    ausf && ['Ausfall', ausf],
    ['Fotos & Videos', fotoText(a.status && a.status !== 'entwurf' && a.foto ? a.foto : g.foto)]
  ]);
  if (sig) ctx.para(`Elektronisch unterschrieben am ${fmtD(sig.datum)}${sig.zeit ? ' um ' + sig.zeit + ' Uhr' : ''} (${sig.art}) – damit verbindlicher Auftrag. Unveränderliche Fassung, spätere Zusatzleistungen werden gesondert verrechnet.`, { size: 8.5, lh: 11, color: K.mut });
  else ctx.para('Mit Ihrer Unterschrift wird das Angebot zum verbindlichen Auftrag. Ich freue mich auf Ihre Rückmeldung und stehe für Rückfragen jederzeit zur Verfügung.');
  ctx.y += BV.gap;
  // Unterschriften: links Gruß + Unterschrift DJ, rechts „Angebot angenommen“ mit Ort/Datum und Unterschrift Kunde
  ctx.ensure(lh + 34.5 + 16 + 14); const T = ctx.y, LY = T + lh + 34.5;
  const djSig = sig ? sig.dj : (S.unterschrift ? dataUrlBytes(S.unterschrift) : null);
  const ende = await briefUnterschrift(ctx, D, XL, djSig);
  const o1 = [XL + 199.5, XL + 199.5 + 120], o2 = [o1[1] + 18, BV.XR];
  ctx.t('Angebot angenommen:', o1[0], T, { cut: 'bold', lh });
  ctx.hl(LY, o1[0], o1[1], K.ink, 0.75); ctx.hl(LY, o2[0], o2[1], K.ink, 0.75);
  ctx.t('Ort, Datum', o1[0], LY + 2.25, { size: 10, lh: 13.125 }); ctx.t('Unterschrift / Firmenstempel', o2[0], LY + 2.25, { size: 10, lh: 13.125 });
  if (sig) {
    ctx.t(`${sig.ort || k.ort || S.firma.ort}, ${fmtD(sig.datum)}`, o1[0], LY - lh - 2, { lh });
    if (sig.kunde) { const im = await ctx.doc.embedPng(sig.kunde); const h = 34, w = Math.min(o2[1] - o2[0], im.width * h / im.height); ctx.img(im, o2[0], LY - h - 1.5, w, h); }
    if (sig.kundeName) ctx.t(sig.kundeName, o2[0], LY + 15.5, { size: 8.5, lh: 11, color: K.mut });
  }
  ctx.y = ende + 12;
  ctx.finish(); return ctx.doc.save();
}

// --- Gutschrift (Rechnungskorrektur) ---
async function briefGutschrift(D, g, gu) {
  const S = D.settings, re = g.rechnung, k = kundeVon(D, g), rd = re.snap, nr = gu.nummer || 'Entwurf';
  const ctx = await neuerBrief(D);
  const rows = [['Gutschriftnummer', nr], ['Gutschriftdatum', fmtD(gu.datum)], ['Zu Rechnung', re.nummer], ['Rechnungsdatum', fmtD(re.datum)], ['Leistungsdatum', fmtD(g.datum)]];
  if (k.nr) rows.push(['Kundennummer', String(k.nr)]);
  briefKopf(ctx, D, g, rows,
    `${gu.art === 'storno' ? 'Stornogutschrift' : 'Gutschrift'} zu Rechnung ${re.nummer} vom ${fmtD(re.datum)}`,
    `${gu.art === 'storno' ? `hiermit storniere ich die Rechnung ${re.nummer} vom ${fmtD(re.datum)} vollständig.` : `zur Rechnung ${re.nummer} vom ${fmtD(re.datum)} schreibe ich Ihnen folgenden Betrag gut.`}${gu.grund ? ' Grund: ' + gu.grund + '.' : ''}`);
  briefTabelle(ctx, gu.pos.map(p => ({ text: p.text, detail: '', menge: 1, einheit: 'pausch.', preis: p.betrag, betrag: p.betrag })));
  const gst = steuerZeilen(S, 'Gutschriftbetrag', g.datum || re.datum, gu.total).filter(z => !/^Gesamtbetrag netto$/.test(z.label) || ustSatz(S, g.datum || re.datum)).map(z => ({ ...z, wert: z.wert && z.wert.replace(/ EUR$/, ' €') }));
  briefSummen(ctx, [{ label: 'Gesamtsumme', wert: brEUR2(gu.total) }, ...gst, { label: 'Gutschriftbetrag brutto', wert: brEUR2(gu.total) }]);
  const vorher = (g.gutschriften || []).filter(x => x.id !== gu.id && x.datum <= gu.datum).reduce((s, x) => s + x.total, 0);
  const neu = rd.total - vorher - gu.total, bez = g.zahlungen.filter(z => z.datum <= gu.datum).reduce((s, z) => s + z.betrag, 0), saldo = neu - bez;
  ctx.ensure(150); ctx.t(`Abrechnung zur Rechnung ${re.nummer}`, BV.XL, ctx.y, { size: 11.25, lh: 15, cut: 'head', color: ctx.K.blau2 }); ctx.y += 19;
  briefSummen(ctx, [{ label: `Rechnungsbetrag ${re.nummer}`, wert: brEUR2(rd.total) }, ...(vorher ? [{ label: 'Bisherige Gutschriften', wert: brEUR2(-vorher) }] : []), { label: 'Diese Gutschrift', wert: brEUR2(-gu.total) }, { label: 'Neuer Rechnungsbetrag', wert: brEUR2(neu) }, { label: 'Bereits bezahlt', wert: brEUR2(-bez) },
    saldo < 0 ? { label: 'Rückzahlung an Sie', wert: brEUR2(-saldo) } : saldo > 0 ? { label: 'Noch offen', wert: brEUR2(saldo) } : { label: 'Ausgeglichen', wert: brEUR2(0) }], { kopf: false });
  if (saldo < 0) ctx.hinweise([['Rückzahlung', `Den Betrag von ${brEUR2(-saldo)} überweise ich Ihnen zurück. Bitte teilen Sie mir dafür Ihre Bankverbindung (IBAN) mit, falls ich sie noch nicht habe.`]]);
  else if (saldo > 0) ctx.hinweise([['Zahlung', `Bitte überweisen Sie den offenen Betrag von ${brEUR2(saldo)} unter Angabe der Rechnungsnummer ${re.nummer} auf das unten angeführte Konto.`]]);
  else ctx.hinweise([['Zahlung', 'Damit ist die Rechnung vollständig ausgeglichen.']]);
  await briefGruss(ctx, D);
  ctx.finish(); return ctx.doc.save();
}

export {
  anlassText, anredeZeile, brFontCtx, briefAngebot, briefGutschrift, briefRechnung, nachname
};
