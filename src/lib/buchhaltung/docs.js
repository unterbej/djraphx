// DJ RaphX Buchhaltung – PDF-Grundlagen (pdf-lib, pdf.js), Jahresbericht, Kassabuch-PDF, Beleg-Texterkennung
import { esc } from './base.js';
import {
  MONATE, afaJahr, artLabel, ausZahlungen, eur, fmtD, gigWerte, istRaten, jahrWerte, ratenPlan, restwertEnde,
  todayISO
} from './core.js';
import { b64 } from './store.js';

// ===== PDF: erzeugen (pdf-lib), anzeigen & auslesen (pdf.js) =====
const LIB = {
  pdflib: 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js',
  pdfjs: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/build/pdf.min.mjs',
  worker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/build/pdf.worker.min.mjs'
};
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Bibliothek nicht ladbar (Internet?)')); document.head.appendChild(s); }); }
let _pl = null, _pj = null;
async function pdfLib() { if (window.PDFLib) return window.PDFLib; if (!_pl) _pl = loadScript(LIB.pdflib); await _pl; return window.PDFLib; }
async function pdfJs() { if (!_pj) _pj = import(LIB.pdfjs).then(m => { m.GlobalWorkerOptions.workerSrc = LIB.worker; return m; }); return _pj; }

// --- Logo als Bild (für App-Symbol & PDF) ---
function drawLogo(ctx, x, y, h, withText) {
  const hs = [0.42, 0.72, 1, 0.8, 0.64, 0.4], gap = h * 0.16, w = h * 0.075;
  const g = ctx.createLinearGradient(x, 0, x + gap * 6, 0); g.addColorStop(0, '#6ee9f2'); g.addColorStop(1, '#3d6ff2');
  ctx.fillStyle = g; ctx.strokeStyle = g; const cy = y + h / 2;
  hs.forEach((k, i) => { const cx = x + w + i * gap, hh = h * k / 2; ctx.beginPath(); ctx.moveTo(cx, cy - hh); ctx.bezierCurveTo(cx + w, cy - hh * .45, cx + w, cy + hh * .45, cx, cy + hh); ctx.bezierCurveTo(cx - w, cy + hh * .45, cx - w, cy - hh * .45, cx, cy - hh); ctx.fill(); });
  ctx.lineWidth = Math.max(1, h * 0.03); [[1, 2], [3, 4]].forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(x + w + a * gap, cy); ctx.lineTo(x + w + b * gap, cy); ctx.stroke(); });
  if (withText) {
    const tx = x + w + 6 * gap + h * 0.12; ctx.font = `700 ${Math.round(h * 0.42)}px "DM Sans", Helvetica, Arial, sans-serif`; ctx.textBaseline = 'middle';
    const tw = ctx.measureText('DJ RAPHX').width; const tg = ctx.createLinearGradient(tx, 0, tx + tw, 0); tg.addColorStop(0, '#d8f6ff'); tg.addColorStop(1, '#4f7df5');
    ctx.fillStyle = tg; ctx.fillText('DJ RAPHX', tx, cy + h * 0.02); return tx + tw;
  }
  return x + w * 2 + 5 * gap;
}
async function logoPng() {
  try { await document.fonts.load('700 40px "DM Sans"'); } catch (e) {}
  const c = document.createElement('canvas'); c.width = 760; c.height = 160; const x = c.getContext('2d');
  drawLogo(x, 10, 10, 140, true); return dataUrlBytes(c.toDataURL('image/png'));
}
const dataUrlBytes = u => b64.dec(u.split(',')[1]);

// --- Text für Standardschrift (WinAnsi) bereinigen ---
const WIN = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'.split(''));
const pt = s => String(s == null ? '' : s).replace(/[−‒]/g, '-').replace(/→/g, '->').replace(/[   ]/g, ' ').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/✓/g, 'v').split('').filter(ch => ch.charCodeAt(0) < 256 || WIN.has(ch)).join('');

// --- Dokument-Grundgerüst ---
async function neuesPDF(D) {
  const L = await pdfLib();
  const doc = await L.PDFDocument.create();
  const F = await doc.embedFont(L.StandardFonts.Helvetica), B = await doc.embedFont(L.StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(await logoPng());
  const col = h => L.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
  const K = { ink: col('#14172a'), mut: col('#5a6080'), line: col('#d9dcea'), dark: col('#05060d'), blue: col('#0ea5ff'), violet: col('#7c3aff'), white: col('#ffffff'), soft: col('#f1f3fb'), green: col('#16a34a') };
  const W = 595.28, H = 841.89, M = 44;
  const ctx = { L, doc, F, B, K, W, H, M, page: null, y: 0, pages: [], D };
  ctx.wrap = (s, font, size, maxW) => {
    const out = [];
    for (const para of pt(s).split('\n')) {
      let line = '';
      for (const w of para.split(' ')) { const t = line ? line + ' ' + w : w; if (font.widthOfTextAtSize(t, size) > maxW && line) { out.push(line); line = w; } else line = t; }
      out.push(line);
    }
    return out;
  };
  ctx.text = (s, x, y, o = {}) => { const f = o.bold ? B : F, size = o.size || 9.5; s = pt(s); let xx = x; if (o.align === 'right') xx = x - f.widthOfTextAtSize(s, size); if (o.align === 'center') xx = x - f.widthOfTextAtSize(s, size) / 2; ctx.page.drawText(s, { x: xx, y, size, font: f, color: o.color || K.ink }); };
  ctx.para = (s, x, maxW, o = {}) => { const f = o.bold ? B : F, size = o.size || 9.5, lh = o.lh || size * 1.38; for (const l of ctx.wrap(s, f, size, maxW)) { ctx.ensure(lh); ctx.text(l, x, ctx.y, o); ctx.y -= lh; } };
  ctx.rect = (x, y, w, h, color) => ctx.page.drawRectangle({ x, y, width: w, height: h, color });
  ctx.hline = (y, x1 = M, x2 = W - M, c = K.line, t = 0.7) => ctx.page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness: t, color: c });
  ctx.grad = (x, y, w, h) => { const n = 48; for (let i = 0; i < n; i++) { const t = i / (n - 1); ctx.rect(x + w * i / n, y, w / n + 0.5, h, L.rgb((14 + (124 - 14) * t) / 255, (165 + (58 - 165) * t) / 255, 1)); } };
  ctx.newPage = (titel, nr) => {
    const p = doc.addPage([W, H]); ctx.page = p; ctx.pages.push(p);
    const first = ctx.pages.length === 1, bh = first ? 92 : 54;
    ctx.rect(0, H - bh, W, bh, K.dark); ctx.grad(0, H - bh - 3, W, 3);
    const lh = first ? 34 : 24; const lw = logo.width * lh / logo.height;
    p.drawImage(logo, { x: M - 4, y: H - bh / 2 - lh / 2, width: lw, height: lh });
    ctx.text(titel.toUpperCase(), W - M, H - (first ? 44 : 33), { bold: true, size: first ? 22 : 13, color: K.white, align: 'right' });
    if (nr) ctx.text(nr, W - M, H - (first ? 62 : 46), { size: first ? 10 : 8, color: K.blue, align: 'right' });
    ctx.y = H - bh - (first ? 34 : 30); ctx.titel = titel; ctx.nr = nr;
  };
  ctx.ensure = h => { if (ctx.y - h < 92) ctx.newPage(ctx.titel, ctx.nr); };
  ctx.footer = () => {
    const S = D.settings, f = S.firma, n = ctx.pages.length;
    ctx.pages.forEach((p, i) => {
      ctx.page = p; const y = 62; ctx.hline(y + 14);
      const c1 = [`${f.name} · ${f.inhaber}`, `${f.strasse}, ${f.plz} ${f.ort}`, `${f.telefon} · ${f.email} · ${f.web}`];
      const c2 = ['Bankverbindung', f.iban ? `IBAN ${f.iban}` : 'IBAN bitte in Einstellungen ergänzen', [f.bic && `BIC ${f.bic}`, f.bank].filter(Boolean).join(' · ')];
      const c3 = [S.kuHinweis, f.uid ? `UID ${f.uid}` : '', `Seite ${i + 1} von ${n}`];
      [[c1, M], [c2, M + 190], [c3, M + 350]].forEach(([c, x]) => c.forEach((t, j) => t && ctx.text(t, x, y - j * 10, { size: 7, color: j === 0 && x !== M ? K.ink : K.mut, bold: j === 0 && x === M + 190 })));
    });
  };
  return ctx;
}
function empfaenger(D, g) {
  const k = D.kunden.find(x => x.id === g.kundeId) || {};
  if (g.reAbweichend && g.re.name) return [g.re.name, g.re.zusatz, g.re.strasse, `${g.re.plz || ''} ${g.re.ort || ''}`.trim(), g.re.uid ? 'UID ' + g.re.uid : ''];
  return [k.firma, k.name, k.strasse, `${k.plz || ''} ${k.ort || ''}`.trim(), k.uid ? 'UID ' + k.uid : ''];
}
const kundeVon = (D, g) => D.kunden.find(x => x.id === g.kundeId) || { name: 'Unbekannt' };
const vorname = n => String(n || '').split(/[ &,]/)[0] || '';

// --- Jahresbericht ---
async function pdfJahresbericht(D, y) {
  const J = jahrWerte(D, y), S = D.settings;
  const ctx = await neuesPDF(D); const { K, M, W } = ctx;
  ctx.newPage('Jahresbericht', String(y));
  ctx.text(`Jahresbericht ${y} – ${S.firma.name}`, M, ctx.y, { size: 15, bold: true }); ctx.y -= 16;
  ctx.para(`Einnahmen-Ausgaben-Rechnung nach Zahlungsfluss · erstellt am ${fmtD(todayISO())} · ${S.kuHinweis}`, M, W - 2 * M, { size: 8.5, color: K.mut }); ctx.y -= 14;
  const kp = [['Einnahmen (Geldeingänge)', J.ein], ...(J.entnSache ? [['Sachentnahmen (Teilwert)', J.entnSache]] : []), ['Laufende Ausgaben (bezahlt)', J.ausLaufend], ['Geringwertige Wirtschaftsgüter', J.gwg], ['Abschreibung (AfA)', J.afa], ...(J.abgang ? [['Restbuchwert Anlagenabgänge', J.abgang]] : []), ['Betriebsausgaben gesamt', J.betriebsausgaben]];
  for (const [l, v] of kp) { ctx.text(l, M, ctx.y, { size: 10 }); ctx.text(eur(v), M + 300, ctx.y, { size: 10, align: 'right', bold: l.includes('gesamt') }); ctx.y -= 15; }
  ctx.hline(ctx.y + 8, M, M + 300); ctx.text('Überschuss', M, ctx.y - 4, { size: 11, bold: true }); ctx.text(eur(J.ueberschuss), M + 300, ctx.y - 4, { size: 11, bold: true, align: 'right' }); ctx.y -= 24;
  ctx.text(`Kleinunternehmergrenze: ${eur(J.ein)} von ${eur(J.kuGrenze)} vereinnahmt (${Math.round(J.ein / J.kuGrenze * 100)} %)`, M, ctx.y, { size: 9, color: K.mut }); ctx.y -= 16;
  ctx.text(`Privat (gewinnneutral): Einlagen ${eur(J.einlGeld)} · Entnahmen ${eur(J.entnGeld)}${J.einlSache ? ' · Sacheinlagen ' + eur(J.einlSache) : ''}`, M, ctx.y, { size: 9, color: K.mut }); ctx.y -= 26;
  const tab = (titel, cols, rows) => {
    ctx.ensure(40); ctx.text(titel, M, ctx.y, { size: 11.5, bold: true }); ctx.y -= 16;
    ctx.rect(M, ctx.y - 5, W - 2 * M, 17, K.soft);
    cols.forEach(([t, x, al]) => ctx.text(t, al === 'right' ? x : x + 3, ctx.y, { size: 7.5, bold: true, color: K.mut, align: al })); ctx.y -= 17;
    if (!rows.length) { ctx.text('Keine Einträge', M + 3, ctx.y, { size: 8.5, color: K.mut }); ctx.y -= 14; }
    for (const r of rows) { ctx.ensure(13); cols.forEach(([t, x, al], i) => ctx.text(String(r[i] ?? ''), al === 'right' ? x : x + 3, ctx.y, { size: 8, align: al, bold: r.bold })); ctx.y -= 12.5; }
    ctx.y -= 14;
  };
  const R = W - M;
  tab('Monatsübersicht', [['Monat', M], ['Eingänge', M + 150, 'right'], ['Ausgaben', M + 222, 'right'], ['Differenz', M + 294, 'right'], ['offene Ford.', M + 370, 'right'], ['offene Lief.', M + 446, 'right'], ['Gigs', R, 'right']],
    J.mon.map(m => [MONATE[m.m - 1], eur(m.sE), eur(m.sA), eur(m.diff), m.zukunft ? '–' : eur(m.ford), m.zukunft ? '–' : eur(m.liefOffen), m.gigs.length]).concat([Object.assign(['Summe', eur(J.ein), eur(J.mon.reduce((s, m) => s + m.sA, 0)), eur(J.ein - J.mon.reduce((s, m) => s + m.sA, 0)), '', '', J.mon.reduce((s, m) => s + m.gigs.length, 0)], { bold: true })]));
  const gigs = D.gigs.filter(g => g.datum.startsWith(String(y)) && g.angebot && g.angebot.status === 'unterschrieben' && !g.abgesagt).sort((a, b) => a.datum.localeCompare(b.datum));
  tab('Gigs nach Veranstaltungsmonat', [['Datum', M], ['Veranstaltung / Kunde', M + 52], ['Erlös', M + 330, 'right'], ['Kosten', M + 395, 'right'], ['Ergebnis', R, 'right']],
    gigs.map(g => { const w = gigWerte(g, D); return [fmtD(g.datum), `${artLabel(g.art)} – ${kundeVon(D, g).name}`.slice(0, 52), eur(w.erloes), eur(w.kosten), eur(w.ergebnis)]; }));
  const aus = D.ausgaben.filter(a => (a.zahlDatum || a.belegDatum || '').startsWith(String(y)) || ausZahlungen(a).some(z => z.datum.startsWith(String(y)))).sort((a, b) => (a.belegNr || '').localeCompare(b.belegNr || ''));
  tab('Ausgaben & Belege', [['Beleg', M], ['Datum', M + 62], ['Lieferant', M + 116], ['Kategorie / Zuordnung', M + 250], ['Betrag', M + 445, 'right'], ['Status', R, 'right']],
    aus.map(a => [a.belegNr || '–', fmtD(a.belegDatum), (a.lieferant || '').slice(0, 26), (a.anlageId ? 'Anlage' : a.kategorie || '').slice(0, 22) + (a.gigId ? ' · Gig' : ''), eur(a.betrag), istRaten(a) ? (r => r.fertig ? 'Raten abbez.' : `Raten ${r.bezahltAnzahl}/${r.n}`)(ratenPlan(a)) : a.status === 'bezahlt' ? 'bez. ' + fmtD(a.zahlDatum) : 'offen']));
  tab('Ausgaben nach Kategorie (bezahlt)', [['Kategorie', M], ['Belege', M + 330, 'right'], ['Summe', R, 'right']], J.kategorien.map(k => [k.kat.slice(0, 60), k.list.length, eur(k.summe)]));
  tab('Privateinlagen und -entnahmen', [['Datum', M], ['Art', M + 62], ['Beschreibung', M + 190], ['Betrag / Teilwert', R, 'right']],
    J.privat.slice().sort((a, b) => a.datum.localeCompare(b.datum)).map(p => [fmtD(p.datum), (p.art === 'einlage' ? 'Einlage' : 'Entnahme') + (p.form === 'sache' ? ' (Sache)' : p.weg === 'bar' ? ' (bar)' : ' (Bank)'), (p.beschreibung || '').slice(0, 48), (p.art === 'einlage' ? '+ ' : '- ') + eur(p.betrag)]));
  tab(`Anlagenverzeichnis (AfA ${y})`, [['Bezeichnung', M], ['Kaufdatum', M + 170], ['Anschaffung', M + 290, 'right'], ['Art', M + 300], ['AfA ' + y, M + 430, 'right'], ['Restwert 31.12.', R, 'right']],
    D.anlagen.map(a => [(a.bezeichnung || '').slice(0, 34) + (a.entnahme ? ` (entn. ${fmtD(a.entnahme.datum)})` : ''), fmtD(a.kaufdatum), eur(a.kosten), (a.quelle === 'einlage' ? 'Einl./' : '') + (a.art === 'gwg' ? 'GWG' : `AfA ${a.nd} J.`), eur(afaJahr(a, y)), eur(restwertEnde(a, y))]));
  ctx.footer();
  return ctx.doc.save();
}

// --- Anzeigen & Auslesen ---
async function pdfAnzeigen(bytes, el, maxPages = 6) {
  el.innerHTML = '<p class="mut small">PDF wird geladen …</p>';
  try {
    const pj = await pdfJs(); const doc = await pj.getDocument({ data: bytes.slice(0) }).promise;
    el.innerHTML = '';
    const wid = Math.max(280, el.clientWidth || 560);
    for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
      const p = await doc.getPage(i); const vp0 = p.getViewport({ scale: 1 }); const sc = wid / vp0.width; const dpr = Math.min(2, window.devicePixelRatio || 1);
      const vp = p.getViewport({ scale: sc * dpr }); const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; c.style.width = '100%'; c.className = 'pdfpage';
      el.appendChild(c); await p.render({ canvasContext: c.getContext('2d'), viewport: vp, canvas: c }).promise;
    }
    if (doc.numPages > maxPages) el.insertAdjacentHTML('beforeend', `<p class="mut small">… ${doc.numPages - maxPages} weitere Seiten</p>`);
  } catch (e) { el.innerHTML = `<p class="warn">PDF-Vorschau nicht möglich: ${esc(e.message)}</p>`; }
}
async function pdfTextZeilen(bytes) {
  const pj = await pdfJs(); const doc = await pj.getDocument({ data: bytes.slice(0) }).promise; const lines = [];
  for (let i = 1; i <= Math.min(doc.numPages, 2); i++) {
    const tc = await (await doc.getPage(i)).getTextContent(); const rows = [];
    for (const it of tc.items) { if (!it.str || !it.str.trim()) continue; const y = it.transform[5], x = it.transform[4]; let r = rows.find(r => Math.abs(r.y - y) < 3); if (!r) rows.push(r = { y, items: [] }); r.items.push({ x, s: it.str }); }
    rows.sort((a, b) => b.y - a.y).forEach(r => lines.push(r.items.sort((a, b) => a.x - b.x).map(i => i.s).join(' ')));
  }
  return lines;
}

export {
  dataUrlBytes, drawLogo, empfaenger, kundeVon, neuesPDF, pdfAnzeigen, pdfJahresbericht, pdfLib, pdfTextZeilen, pt,
  vorname
};
