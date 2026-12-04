// DJ RaphX Buchhaltung – Büro: Kassabons fotografieren (Foto → PDF), Belege-Ordner einlesen, Duplikat-Prüfung,
// wiederkehrende Ausgaben, Kassasturz, Fahrtenbuch mit Kilometergeld, Monatsordner und Monatsabschluss als Apple-Mail-Entwurf
import { $, D, esc, toast } from './base.js';
import { KATEGORIEN, MONATE, beauftragt, dateiName, diffDays, eur, fmtD, fmtNum, istRaten, ausZahlungen, kassaStand, nextNummer, nowTS, pad, todayISO, uid } from './core.js';
import { neuesPDF, pdfLib } from './docs.js';
import { pdfMonat } from './monat.js';
import { Store, sha256 } from './store.js';
import { ACT, CX, EXT, HOOKS, VIEWS, belegModal, belegeVerarbeiten, chip, closeModal, dateTile, fld, frage, gigTitel, ico, modal, neueAusgabe, render, save } from './ui.js';

const S = () => D.settings;
const istBild = f => /^image\//i.test(f.type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name);
const istPdf = f => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name);

// ===== Fotos / Kassabons → PDF (A4, JPEG) =====
async function bildOeffnen(f) {
  try { return await createImageBitmap(f); } catch (e) { /* z. B. HEIC in Chrome */ }
  const url = URL.createObjectURL(f);
  try { return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; }); } catch (e) { return null; } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}
async function bildZuPdf(f) {
  const img = await bildOeffnen(f);
  if (!img) throw new Error(/\.hei[cf]$/i.test(f.name) ? `„${f.name}“ (HEIC) kann dieser Browser nicht öffnen – bitte in Safari hochladen oder am iPhone als JPG exportieren.` : `„${f.name}“ konnte nicht geöffnet werden.`);
  const max = 2000, s = Math.min(1, max / Math.max(img.width, img.height)), w = Math.round(img.width * s), h = Math.round(img.height * s);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
  const jpg = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82))).arrayBuffer());
  const L = await pdfLib(), doc = await L.PDFDocument.create(), bild = await doc.embedJpg(jpg);
  const W = 595.28, H = 841.89, m = 24, f2 = Math.min((W - 2 * m) / w, (H - 2 * m) / h);
  doc.addPage([W, H]).drawImage(bild, { x: (W - w * f2) / 2, y: H - m - h * f2, width: w * f2, height: h * f2 });
  doc.setTitle(f.name.replace(/\.[^.]+$/, '')); doc.setCreator('DJ RaphX Buchhaltung');
  return new File([await doc.save()], f.name.replace(/\.[^.]+$/, '') + '.pdf', { type: 'application/pdf' });
}
async function bilderZuPdf(files) {
  const out = [];
  for (const f of [...files]) {
    if (!istBild(f) || istPdf(f)) { out.push(f); continue; }
    try { out.push(await bildZuPdf(f)); } catch (e) { toast(e.message, 'err'); }
  }
  return out;
}

// ===== Belege-Knöpfe: Kassabon fotografieren, Ordner einlesen =====
const belegeKnoepfe = () => `<button class="btn ghost" data-act="kassabonFoto">${ico('beleg')} Kassabon fotografieren</button><button class="btn ghost" data-act="ordnerEinlesen" title="Liest einen Ordner (z. B. „Belege Lieferanten“) und übernimmt nur Dateien, die noch nicht erfasst sind">${ico('box')} Ordner einlesen</button>`;
ACT.kassabonFoto = () => EXT.pickFile({ accept: 'image/*,.heic,.heif', capture: true, multiple: true, mode: 'beleg', gig: '' });
const dateiSchluessel = f => `${f.name}|${f.size}|${f.lastModified}`;
ACT.ordnerEinlesen = () => {
  const i = document.createElement('input'); i.type = 'file'; i.webkitdirectory = true; i.multiple = true;
  i.onchange = async () => {
    const alle = [...i.files].filter(f => (istPdf(f) || istBild(f)) && !/^\./.test(f.name));
    if (!alle.length) return toast('Im Ordner wurden keine PDFs oder Fotos gefunden.', 'err');
    const bekannt = new Set(S().ordnerBekannt || []), shas = new Set(D.ausgaben.map(a => a.sha).filter(Boolean)), neu = [];
    for (const f of alle) {
      if (bekannt.has(dateiSchluessel(f))) continue;
      if (istPdf(f) && f.size < 30 * 1024 * 1024 && shas.has(await sha256(new Uint8Array(await f.arrayBuffer())))) { bekannt.add(dateiSchluessel(f)); continue; }
      neu.push(f);
    }
    const alt = alle.length - neu.length;
    if (!neu.length) { S().ordnerBekannt = [...bekannt].slice(-5000); save(); return toast(`Keine neuen Belege – alle ${alle.length} Dateien sind schon erfasst.`); }
    if (!(await frage('Neue Belege gefunden', `<b>${neu.length} neue Datei${neu.length === 1 ? '' : 'en'}</b>${alt ? ` (${alt} bereits erfasst, werden übersprungen)` : ''}:<br><small class="mut">${neu.slice(0, 12).map(f => esc(f.name)).join('<br>')}${neu.length > 12 ? '<br>…' : ''}</small>`, 'Einlesen'))) return;
    for (const f of neu) bekannt.add(dateiSchluessel(f));
    S().ordnerBekannt = [...bekannt].slice(-5000);
    await belegeVerarbeiten(neu, '', false);
  };
  i.click();
};

// ===== Duplikat-Prüfung beim neuen Beleg =====
const normL = s => String(s || '').toLowerCase().replace(/\b(gmbh|ag|kg|og|e\.?u\.?|ltd|inc|co)\b/g, '').replace(/[^a-z0-9äöüß]/g, '');
async function belegPruefen(a) {
  if (!a.lieferant || !a.betrag || !a.belegDatum) return;
  const d = D.ausgaben.find(x => x !== a && normL(x.lieferant) === normL(a.lieferant) && x.betrag === a.betrag && x.belegDatum && Math.abs(diffDays(x.belegDatum, a.belegDatum)) <= 10);
  if (!d) return;
  if (await frage('Möglicher doppelter Beleg', `Es gibt schon einen Beleg <b>${esc(d.belegNr)}</b> von ${esc(d.lieferant)} über <b>${eur(d.betrag)}</b> vom ${fmtD(d.belegDatum)}${d.nummer ? ` (Nr. ${esc(d.nummer)})` : ''}.<br>Der neue Beleg ${esc(a.belegNr)} ist vom ${fmtD(a.belegDatum)}. Ist das dieselbe Rechnung?`, 'Neuen Beleg wieder löschen', { danger: true })) {
    D.ausgaben = D.ausgaben.filter(x => x !== a); toast(`${a.belegNr} wurde entfernt.`);
  }
}

// ===== Wiederkehrende Ausgaben (Abos) =====
const abos = () => (S().abos = S().abos || []);
const tagIm = (y, m, t) => `${y}-${pad(m)}-${pad(Math.min(+t || 1, new Date(y, m, 0).getDate()))}`;
function aboTodos() {
  const h = todayISO(), y = +h.slice(0, 4), m = +h.slice(5, 7), out = [];
  for (const b of abos().filter(b => b.aktiv && b.lieferant)) {
    const key = `${b.id}:${y}-${pad(m)}`, tag = tagIm(y, m, b.tag);
    if (tag <= addTage(h, 3) && !D.ausgaben.some(a => a.abo === key)) out.push(`<div class="todoRow">${dateTile(tag)}<div class="tx"><b>${esc(b.lieferant)} ${eur(b.betrag)}</b><span>wiederkehrend · ${MONATE[m - 1]} vorbereiten</span></div><span class="act"><button class="lnk" data-act="aboAnlegen" data-id="${b.id}">Ausgabe anlegen →</button></span></div>`);
  }
  for (const a of D.ausgaben.filter(a => a.abo && !a.datei && a.belegDatum <= h && a.belegDatum >= addTage(h, -60))) out.push(`<button class="todoRow" data-act="belegEdit" data-id="${a.id}">${dateTile(a.belegDatum)}<div class="tx"><b>${esc(a.lieferant)} ${eur(a.betrag)}</b><span>${esc(a.belegNr)} · Rechnung als PDF fehlt noch</span></div><span class="act">PDF anhängen →</span></button>`);
  return out.length ? `<section class="todo">${out.join('')}</section>` : '';
}
const addTage = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
ACT.aboAnlegen = el => {
  const b = abos().find(x => x.id === el.dataset.id); if (!b) return;
  const h = todayISO(), y = +h.slice(0, 4), m = +h.slice(5, 7), dat = tagIm(y, m, b.tag);
  const a = neueAusgabe({ lieferant: b.lieferant, beschreibung: b.beschreibung || `${b.lieferant} ${MONATE[m - 1]} ${y}`, kategorie: b.kategorie || KATEGORIEN[4], betrag: b.betrag, belegDatum: dat, status: 'bezahlt', zahlDatum: dat, weg: b.weg || 'bank', abo: `${b.id}:${y}-${pad(m)}`, erkannt: { lieferant: true, datum: true, betrag: true } });
  a.belegNr = nextNummer(D, 'B', dat); D.ausgaben.push(a); save();
  toast(`${a.belegNr} angelegt – jetzt die Rechnung als PDF anhängen.`); belegModal(a, false);
};
function aboKarte() {
  CX.abo = abos();
  return `<section class="card" id="aboCard"><div class="ch"><h2>Wiederkehrende Ausgaben</h2><button class="btn ghost sm" data-act="aboNeu">${ico('plus')} Abo</button></div>
    <p class="small mut">z. B. Spotify, Drei, Apple. Jeden Monat ab dem Abbuchungstag erscheint auf der Übersicht „Ausgabe anlegen“ – du hängst nur noch das PDF an.</p>
    ${abos().map((b, i) => `<div class="abo"><div class="f4r">${fld('Lieferant', `abo.${i}.lieferant`, { ph: 'Spotify' })}${fld('Betrag', `abo.${i}.betrag`, { t: 'cent', pre: '€' })}${fld('Tag', `abo.${i}.tag`, { t: 'num', ph: '1' })}${fld('Kategorie', `abo.${i}.kategorie`, { type: 'select', opts: KATEGORIEN.map(k => [k, k]) })}</div>
      <div class="row">${fld('aktiv', `abo.${i}.aktiv`, { type: 'bool' })}<button class="lnk small danger" data-act="aboDel" data-i="${i}">entfernen</button></div></div>`).join('') || '<p class="small mut">Noch keine wiederkehrenden Ausgaben.</p>'}</section>`;
}
HOOKS.abo = () => {};
ACT.aboNeu = () => { abos().push({ id: uid(), lieferant: '', beschreibung: '', kategorie: KATEGORIEN[4], betrag: 0, tag: 1, weg: 'bank', aktiv: true }); save(); render(); };
ACT.aboDel = el => { abos().splice(+el.dataset.i, 1); save(); render(); };

// ===== Kassasturz =====
const STUECKE = [50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];
const stLabel = c => c >= 500 ? `${c / 100} €-Schein` : c >= 100 ? `${c / 100} €` : `${c} Cent`;
function kassaKarte() {
  const L = D.kassasturz || [], z = L[L.length - 1];
  return `<section class="card"><div class="ch"><h2>Kassasturz</h2><div class="row"><a class="btn ghost sm" href="#fahrten">Fahrtenbuch</a><button class="btn grad sm" data-act="kassasturz">Kassa zählen</button></div></div>
    ${z ? `<p class="small">Zuletzt gezählt am ${fmtD(z.datum)}: <b>${eur(z.gezaehlt)}</b> · laut Kassabuch ${eur(z.soll)} · ${z.diff ? chip('Differenz ' + (z.diff > 0 ? '+' : '') + eur(z.diff), z.diff ? 'amber' : 'green') : chip('stimmt', 'green')}</p>` : '<p class="small mut">Scheine und Münzen zählen und mit dem Kassabuch vergleichen.</p>'}
    ${L.length > 1 ? `<details class="small"><summary>Frühere Zählungen</summary>${L.slice(0, -1).reverse().slice(0, 12).map(x => `<div>${fmtD(x.datum)} · ${eur(x.gezaehlt)} · Differenz ${eur(x.diff)}${x.notiz ? ' · ' + esc(x.notiz) : ''}</div>`).join('')}</details>` : ''}</section>`;
}
ACT.kassasturz = () => {
  const soll = kassaStand(D, todayISO());
  modal(`<h2>Kassasturz</h2><p class="small mut">Anzahl je Schein und Münze eintragen. Laut Kassabuch heute: <b>${eur(soll)}</b></p>
    <div class="ksgrid">${STUECKE.map(c => `<label class="fld"><span>${stLabel(c)}</span><input type="number" min="0" step="1" inputmode="numeric" data-ks="${c}" placeholder="0"></label>`).join('')}</div>
    <div class="ksumme" id="ksSumme"></div>
    <label class="fld"><span>Notiz (optional)</span><input id="ksNotiz" placeholder="z. B. Wechselgeld für Samstag entnommen"></label>
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="ksSpeichern">Zählung speichern</button></div>`, { nofocus: true });
  const upd = () => { const g = ksSumme(), d = g - soll; $('#ksSumme').innerHTML = `Gezählt <b>${eur(g)}</b> · Kassabuch ${eur(soll)} · ${d ? `<span class="${d < 0 ? 'neg' : 'pos'}">Differenz ${d > 0 ? '+' : ''}${eur(d)}</span>` : '<span class="pos">stimmt genau</span>'}`; };
  document.querySelectorAll('[data-ks]').forEach(i => i.oninput = upd); upd();
};
const ksSumme = () => [...document.querySelectorAll('[data-ks]')].reduce((s, i) => s + Math.max(0, Math.floor(+i.value || 0)) * +i.dataset.ks, 0);
ACT.ksSpeichern = () => {
  const soll = kassaStand(D, todayISO()), g = ksSumme(), stueck = {};
  document.querySelectorAll('[data-ks]').forEach(i => { if (+i.value > 0) stueck[i.dataset.ks] = Math.floor(+i.value); });
  (D.kassasturz = D.kassasturz || []).push({ id: uid(), datum: todayISO(), zeit: nowTS(), gezaehlt: g, soll, diff: g - soll, stueck, notiz: ($('#ksNotiz').value || '').slice(0, 200) });
  save(); closeModal(); render();
  toast(g === soll ? 'Kassa stimmt.' : `Differenz ${eur(g - soll)} – prüfe, ob eine Bar-Einnahme oder -Ausgabe fehlt.`, g === soll ? '' : 'err');
};

// ===== Fahrtenbuch =====
const fahrten = () => (D.fahrten = D.fahrten || []);
const kmSatz = () => (+S().kmGeld > 0 ? +S().kmGeld : 50); // Cent je km (amtliches Kilometergeld)
let fJahr = new Date().getFullYear();
VIEWS.fahrten = () => {
  const h = todayISO(), y = fJahr, F = fahrten().filter(f => f.datum.startsWith(String(y))).sort((a, b) => a.datum.localeCompare(b.datum));
  const offen = D.gigs.filter(g => beauftragt(g) && !g.abgesagt && g.datum <= h && g.datum.startsWith(String(y)) && !g.ohneFahrt && !fahrten().some(f => f.gigId === g.id)).sort((a, b) => b.datum.localeCompare(a.datum));
  const km = F.reduce((s, f) => s + (+f.km || 0), 0);
  return `<section class="hero"><div><p class="eyebrow"><a href="#kassa">Kassa</a></p><h1>Fahrtenbuch</h1></div><div class="row"><select id="fJahr">${[y + 1, y, y - 1, y - 2].map(j => `<option${j === y ? ' selected' : ''}>${j}</option>`).join('')}</select><button class="btn ghost" data-act="fahrtNeu">${ico('plus')} Fahrt</button><button class="btn grad" data-act="fahrtPdf">${ico('down')} PDF</button></div></section>
    <div class="grid kpis"><div class="kpi"><span>Fahrten ${y}</span><b class="num">${F.length}</b></div><div class="kpi"><span>Kilometer</span><b class="num">${fmtNum(km * 100, 0)} km</b></div><div class="kpi"><span>Kilometergeld</span><b class="num">${eur(Math.round(km * kmSatz()))}</b><small>${fmtNum(kmSatz())} € je km</small></div></div>
    ${offen.length ? `<section class="card"><div class="ch"><h2>Gigs ohne Fahrt</h2></div><div class="list">${offen.map(g => `<div class="lrow">${dateTile(g.datum)}<div class="tx"><b>${esc(gigTitel(g))}</b><span>${esc(g.location.name || '')}${g.location.ort ? ', ' + esc(g.location.ort) : ''}</span></div><span class="act"><button class="btn grad sm" data-act="fahrtAusGig" data-id="${g.id}">km eintragen</button> <button class="lnk small" data-act="fahrtKeine" data-id="${g.id}">keine Fahrt</button></span></div>`).join('')}</div></section>` : ''}
    <section class="card scroll"><div class="ch"><h2>Fahrten ${y}</h2></div>${F.length ? `<table class="tbl stack"><thead><tr><th>Datum</th><th>Strecke</th><th>Zweck</th><th class="r">km</th><th class="r">Kilometergeld</th></tr></thead><tbody>${F.map(f => `<tr class="click" data-act="fahrtEdit" data-id="${f.id}"><td class="nw">${fmtD(f.datum)}</td><td>${f.von ? esc(f.von) + ' → ' : ''}${esc(f.ziel || '')}</td><td>${esc(f.zweck || '')}</td><td class="r num">${fmtNum((+f.km || 0) * 100, 0)}</td><td class="r num">${eur(Math.round((+f.km || 0) * kmSatz()))}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">Noch keine Fahrten in diesem Jahr.</p>'}
    <p class="small mut">km = tatsächlich gefahrene Strecke (Hin und Retour). Das Kilometergeld wird hier nur berechnet, nicht automatisch als Ausgabe gebucht.</p></section>`;
};
document.addEventListener('change', e => { if (e.target && e.target.id === 'fJahr') { fJahr = +e.target.value; render(); } });
function fahrtModal(f, neu) {
  CX.fa = f;
  modal(`<h2>${neu ? 'Fahrt eintragen' : 'Fahrt'}</h2>
    <div class="f2">${fld('Datum', 'fa.datum', { type: 'date' })}${fld('Gefahrene km (hin & retour)', 'fa.km', { t: 'numOpt', ph: 'z. B. 84' })}</div>
    <div class="f2">${fld('Von', 'fa.von', { ph: 'Start' })}${fld('Nach', 'fa.ziel')}</div>
    ${fld('Zweck', 'fa.zweck')}
    <div class="row end">${neu ? '' : '<button class="btn ghost danger" data-act="fahrtDel">Löschen</button>'}<button class="btn grad" data-act="fahrtOk">Speichern</button></div>`, { nofocus: true });
}
HOOKS.fa = () => {};
ACT.fahrtNeu = () => fahrtModal({ id: uid(), datum: todayISO(), gigId: '', von: S().fahrtStart || '', ziel: '', zweck: '', km: '' }, true);
ACT.fahrtAusGig = el => { const g = D.gigs.find(x => x.id === el.dataset.id); if (!g) return; fahrtModal({ id: uid(), datum: g.datum, gigId: g.id, von: S().fahrtStart || '', ziel: [g.location.name, g.location.ort].filter(Boolean).join(', '), zweck: gigTitel(g), km: +g.km > 0 ? +g.km : '' }, true); };
ACT.fahrtEdit = el => { const f = fahrten().find(x => x.id === el.dataset.id); if (f) fahrtModal(f, false); };
ACT.fahrtOk = () => {
  const f = CX.fa, km = parseFloat(String(f.km).replace(',', '.'));
  if (!(km > 0)) return toast('Bitte die gefahrenen Kilometer eintragen.', 'err');
  f.km = Math.round(km * 10) / 10; if (!fahrten().includes(f)) fahrten().push(f);
  save(); closeModal(); render();
};
ACT.fahrtDel = () => { D.fahrten = fahrten().filter(x => x !== CX.fa); save(); closeModal(); render(); };
ACT.fahrtKeine = el => { const g = D.gigs.find(x => x.id === el.dataset.id); if (g) { g.ohneFahrt = true; save(); render(); } };
async function fahrtenPdf(von, bis, titel) {
  const F = fahrten().filter(f => f.datum >= von && f.datum <= bis).sort((a, b) => a.datum.localeCompare(b.datum));
  const X = await neuesPDF(D), { K, M, W } = X; X.newPage('Fahrtenbuch', titel);
  X.text(`Fahrten ${titel} · Kilometergeld ${fmtNum(kmSatz())} € je km`, M, X.y, { bold: true, size: 11 }); X.y -= 22;
  const sp = [M, M + 62, M + 230, W - M - 95, W - M];
  const kopf = () => { X.rect(M, X.y - 5, W - 2 * M, 18, K.soft); ['Datum', 'Strecke', 'Zweck'].forEach((t, i) => X.text(t, sp[i] + 4, X.y, { bold: true, size: 8.5 })); X.text('km', sp[3] + 30, X.y, { bold: true, size: 8.5, align: 'right' }); X.text('Betrag', sp[4] - 4, X.y, { bold: true, size: 8.5, align: 'right' }); X.y -= 20; };
  kopf(); let km = 0;
  for (const f of F) {
    if (X.y < 110) { X.newPage('Fahrtenbuch', titel); kopf(); }
    const k = +f.km || 0; km += k;
    X.text(fmtD(f.datum), sp[0] + 4, X.y, { size: 8.5 });
    X.text(X.wrap(`${f.von ? f.von + ' -> ' : ''}${f.ziel || ''}`, X.F, 8.5, sp[2] - sp[1] - 10)[0], sp[1] + 4, X.y, { size: 8.5 });
    X.text(X.wrap(f.zweck || '', X.F, 8.5, sp[3] - sp[2] - 10)[0], sp[2] + 4, X.y, { size: 8.5 });
    X.text(fmtNum(k * 100, k % 1 ? 1 : 0), sp[3] + 30, X.y, { size: 8.5, align: 'right' });
    X.text(eur(Math.round(k * kmSatz())), sp[4] - 4, X.y, { size: 8.5, align: 'right' });
    X.y -= 14; X.hline(X.y + 8);
  }
  X.y -= 6; X.text(`Summe: ${F.length} ${F.length === 1 ? 'Fahrt' : 'Fahrten'} · ${fmtNum(km * 100, 0)} km · ${eur(Math.round(km * kmSatz()))}`, sp[4] - 4, X.y, { bold: true, size: 10, align: 'right' });
  X.footer(); return X.doc.save();
}
ACT.fahrtPdf = el => EXT.mitLaden(el, async () => { const y = fJahr; EXT.vorschau(`Fahrtenbuch ${y}`, await fahrtenPdf(`${y}-01-01`, `${y}-12-31`, String(y)), `Fahrtenbuch ${y}.pdf`); });

// ===== Monatsordner & Monatsabschluss für die Steuerberatung =====
const ordnerName = m => `${pad(m)} ${MONATE[m - 1]}`;
const belegName = a => `${a.belegNr || 'Beleg'} ${dateiName(a.lieferant || 'Beleg')}${a.nummer ? ' ' + dateiName(a.nummer) : ''}.pdf`;
async function monatsDateien(y, m) {
  const pre = `${y}-${pad(m)}`, mm = `${pre} ${MONATE[m - 1]}`, out = [], holen = async (rel, name) => { const b = await Store.getFile(rel); if (b) out.push({ name, data: b }); else fehlt.push(name); }, fehlt = [];
  out.push({ name: `EA-Journal ${mm}.pdf`, data: await pdfMonat(D, y, [m], ['journal']) });
  out.push({ name: `EA-Rechnung ${mm}.pdf`, data: await pdfMonat(D, y, [m], ['ear']) });
  for (const a of D.ausgaben) {
    if ((a.belegDatum || '').startsWith(pre) && a.datei) await holen(a.datei, 'Belege/' + belegName(a));
    if (istRaten(a)) for (const z of ausZahlungen(a)) if (z.datei && (z.datum || '').startsWith(pre)) await holen(z.datei, `Belege/${a.belegNr} Rate ${z.rate} ${dateiName(a.lieferant || '')}.pdf`);
  }
  for (const g of D.gigs) {
    if (g.rechnung && g.rechnung.datei && (g.rechnung.datum || '').startsWith(pre)) await holen(g.rechnung.datei, `Rechnungen/${g.rechnung.nummer}.pdf`);
    for (const x of g.gutschriften || []) if (x.datei && (x.datum || '').startsWith(pre)) await holen(x.datei, `Rechnungen/${x.nummer}.pdf`);
    for (const z of g.zahlungen || []) if (z.beleg && z.beleg.datei && (z.datum || '').startsWith(pre)) await holen(z.beleg.datei, `Quittungen/${z.beleg.nummer}.pdf`);
  }
  if (fahrten().some(f => f.datum.startsWith(pre))) out.push({ name: `Fahrtenbuch ${mm}.pdf`, data: await fahrtenPdf(`${pre}-01`, `${pre}-31`, `${MONATE[m - 1]} ${y}`) });
  return { files: out, fehlt };
}
// Ordner-Zugriff (Chrome/Edge) merken – in IndexedDB, nur auf diesem Gerät
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('djrx-buero', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const idbGet = async k => { const db = await idb(); return new Promise(res => { const q = db.transaction('h').objectStore('h').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); };
const idbSet = async (k, v) => { const db = await idb(); return new Promise(res => { const t = db.transaction('h', 'readwrite'); t.objectStore('h').put(v, k); t.oncomplete = () => res(); t.onerror = () => res(); }); };
async function basisOrdner(neu) {
  let h = neu ? null : await idbGet('monatsordner').catch(() => null);
  if (h && (await h.queryPermission({ mode: 'readwrite' })) !== 'granted' && (await h.requestPermission({ mode: 'readwrite' })) !== 'granted') h = null;
  if (!h) { h = await window.showDirectoryPicker({ id: 'djrx-monate', mode: 'readwrite', startIn: 'documents' }); await idbSet('monatsordner', h).catch(() => {}); }
  return h;
}
async function schreiben(dir, pfad, data) {
  const teile = pfad.split('/'); let d = dir;
  for (const t of teile.slice(0, -1)) d = await d.getDirectoryHandle(t, { create: true });
  const w = await (await d.getFileHandle(teile[teile.length - 1], { create: true })).createWritable(); await w.write(data); await w.close();
}
ACT.monOrdner = el => EXT.mitLaden(el, async () => {
  const y = +el.dataset.y, m = +el.dataset.m, { files, fehlt } = await monatsDateien(y, m), ziel = `${y}/${ordnerName(m)}`;
  if (window.showDirectoryPicker) {
    let basis; try { basis = await basisOrdner(el.dataset.neu === '1'); } catch (e) { if (e.name === 'AbortError') return; throw e; }
    for (const f of files) await schreiben(basis, `${ziel}/${f.name}`, f.data);
    toast(`${files.length} Dateien in „${basis.name}/${ziel}“ gespeichert.${fehlt.length ? ` ${fehlt.length} PDF fehlen.` : ''}`);
  } else if (await EXT.herunterladen(`${ordnerName(m)} ${y}.zip`, EXT.zip(files.map(f => ({ name: `${ordnerName(m)} ${y}/${f.name}`, data: f.data }))))) toast(`ZIP mit ${files.length} Dateien heruntergeladen.${fehlt.length ? ` ${fehlt.length} PDF fehlen.` : ''}`);
});
// Apple-Mail-Entwurf als .eml (X-Unsent: 1 → öffnet sich als neue, noch nicht gesendete Nachricht)
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/.{76}/g, '$&\r\n'); };
const kopfWort = s => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(new TextEncoder().encode(s)).replace(/\r\n/g, '')}?=`;
function eml({ an, betreff, text, files }) {
  const grenze = 'djrx-' + uid() + uid(), L = [];
  if (an) L.push(`To: ${an}`);
  L.push(`Subject: ${kopfWort(betreff)}`, 'X-Unsent: 1', 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${grenze}"`, '', `--${grenze}`, 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(new TextEncoder().encode(text)));
  for (const f of files) {
    const n = f.name.split('/').pop().replace(/["\\\r\n]/g, ''), ascii = /^[\x20-\x7e]*$/.test(n), enc = encodeURIComponent(n).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    L.push(`--${grenze}`, `Content-Type: application/pdf; name="${ascii ? n : kopfWort(n)}"`, `Content-Disposition: attachment; ${ascii ? `filename="${n}"` : `filename*=UTF-8''${enc}`}`, 'Content-Transfer-Encoding: base64', '', b64(f.data));
  }
  L.push(`--${grenze}--`, '');
  return new TextEncoder().encode(L.join('\r\n'));
}
ACT.monMail = el => EXT.mitLaden(el, async () => {
  const y = +el.dataset.y, m = +el.dataset.m, { files, fehlt } = await monatsDateien(y, m), f = S().firma;
  const groesse = files.reduce((s, x) => s + x.data.length, 0);
  const text = `Sehr geehrte Damen und Herren,\n\nanbei die Unterlagen für ${MONATE[m - 1]} ${y}: EA-Journal, Einnahmen-Ausgaben-Rechnung sowie ${files.length - 2} Belege, Rechnungen und Quittungen als PDF.${fehlt.length ? `\n\nHinweis: ${fehlt.length} Beleg-PDF fehlen noch und werden nachgereicht.` : ''}\n\nMit freundlichen Grüßen\n${f.inhaber}\n${f.name}`;
  const bytes = eml({ an: S().stbEmail || '', betreff: `Monatsabschluss ${MONATE[m - 1]} ${y} – ${f.name}`, text, files });
  if (await EXT.herunterladen(`Monatsabschluss ${ordnerName(m)} ${y}.eml`, bytes)) toast(`Mail-Entwurf mit ${files.length} Anhängen (${(groesse / 1048576).toFixed(1).replace('.', ',')} MB) heruntergeladen – Datei öffnen, dann erscheint sie in Apple Mail als neue Nachricht.`);
});
const monatAktionen = (y, m) => `<div class="row mt"><button class="btn ghost sm" data-act="monOrdner" data-y="${y}" data-m="${m}" title="${window.showDirectoryPicker ? 'Speichert Journal, EA-Rechnung und alle PDFs in einen Ordner auf deinem Mac' : 'Lädt Journal, EA-Rechnung und alle PDFs als ZIP herunter'}">${ico('box')} Monatsordner ${MONATE[m - 1]}</button>${window.showDirectoryPicker ? `<button class="lnk small" data-act="monOrdner" data-neu="1" data-y="${y}" data-m="${m}">anderen Ordner wählen</button>` : ''}<button class="btn ghost sm" data-act="monMail" data-y="${y}" data-m="${m}">${ico('mail')} An Steuerberatung (Apple Mail)</button></div>`;

// ===== Einstellungen =====
function einstKarte() {
  return `<section class="card"><div class="ch"><h2>Büro</h2></div>
    <div class="f2">${fld('E-Mail der Steuerberatung', 's.stbEmail', { type: 'email', hint: 'Empfänger für den Monatsabschluss (Apple-Mail-Entwurf)' })}${fld('Startadresse für Fahrten', 's.fahrtStart', { ph: 'z. B. Feffernitz' })}</div>
    ${fld('Kilometergeld je km (Cent)', 's.kmGeld', { t: 'numOpt', ph: '50', hint: 'Amtliches Kilometergeld: 50 Cent je km' })}</section>${aboKarte()}`;
}

Object.assign(EXT, { bilderZuPdf, belegeKnoepfe, belegPruefen, kassaKarte, monatAktionen });
(EXT.startTodos = EXT.startTodos || []).push(aboTodos);
(EXT.einst = EXT.einst || []).push(einstKarte);

export { eml, monatsDateien };
