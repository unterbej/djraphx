// DJ RaphX Buchhaltung – Kennzahlen & Ziele: Buchungs- und Umsatzstatistik, echter Stundenlohn, Fixkosten & Break-even,
// Jahresziele mit Vorjahresvergleich, Werbekanäle, „DJ RaphX Wrapped“ als teilbare Jahresgrafik
import { $, D, esc } from './base.js';
import { KANAELE, MONATE, artLabel, ausZahlungen, beauftragt, eur, fmtD, fmtNum, gigWerte, todayISO, uid } from './core.js';
import { drawLogo } from './docs.js';
import { ACT, CX, EXT, HOOKS, VIEWS, chip, fld, gigTitel, modal, render, save } from './ui.js';

const S = () => D.settings;
const KZS = () => (S().kennzahlen = S().kennzahlen || { fix: [], ziele: {} });
let jahr = new Date().getFullYear();
const imJahr = (iso, y) => String(iso || '').startsWith(String(y));
const anfrageDatum = g => (g.created || g.datum || '').slice(0, 10);
const erledigt = g => beauftragt(g) && !g.abgesagt && g.datum && g.datum <= todayISO();
const spielH = g => (+g.stunden || 0) + (g.verl && g.verl.bestaetigt ? (+g.verl.minuten || 0) / 60 : 0);
const zeitVon = g => (g.zeit = g.zeit || { vorb: '', fahrt: '', aufbau: '', abbau: '' });
const nebenH = g => { const z = g.zeit || {}; return ['vorb', 'fahrt', 'aufbau', 'abbau'].reduce((s, k) => s + (+z[k] || 0), 0); };
const zeitenDa = g => nebenH(g) > 0;
const h1 = x => String(Math.round(x * 10) / 10).replace('.', ',');
function gigZahlen(g) { const W = gigWerte(g, D), std = spielH(g) + nebenH(g); return { g, erloes: W.erloes, ergebnis: W.ergebnis, std, lohn: std > 0 ? Math.round(W.ergebnis / std) : 0, voll: zeitenDa(g) }; }

// ===== Arbeitszeit im Gig =====
function zeitKarte(g) {
  if (!beauftragt(g) || g.abgesagt) return '';
  CX.gz = zeitVon(g);
  return `<section class="card" id="sec-zeit"><div class="ch"><h2>Arbeitszeit</h2><span id="gzSum">${zeitSumme(g)}</span></div>
    <div class="f4r">${fld('Vorbereitung (Std.)', 'gz.vorb', { t: 'numOpt', ph: 'z. B. 3' })}${fld('Fahrt hin & retour (Std.)', 'gz.fahrt', { t: 'numOpt', ph: 'z. B. 2' })}${fld('Aufbau (Std.)', 'gz.aufbau', { t: 'numOpt', ph: 'z. B. 1,5' })}${fld('Abbau (Std.)', 'gz.abbau', { t: 'numOpt', ph: 'z. B. 1' })}</div>
    <p class="small mut">Spielzeit ${h1(spielH(g))} Std. kommt aus dem Gig (inkl. bestätigter Verlängerung). Daraus ergibt sich dein echter Stundenlohn.</p></section>`;
}
function zeitSumme(g) { const z = gigZahlen(g); return `<span class="small">${h1(z.std)} Std. · ${z.std ? `<b>${eur(z.lohn)} / Std.</b>` : '–'}${z.voll ? '' : ' ' + chip('nur Spielzeit', 'mut')}</span>`; }
HOOKS.gz = () => { const el = $('#gzSum'); if (el && CX.g) el.innerHTML = zeitSumme(CX.g); };
{ const alt = EXT.nachKarte; EXT.nachKarte = g => (alt ? alt(g) : '') + zeitKarte(g); }

// ===== Werte für ein Jahr =====
function jahresDaten(y, bis) {
  const alle = D.gigs.filter(g => imJahr(anfrageDatum(g), y) && (!bis || anfrageDatum(g) <= bis));
  const auftr = D.gigs.filter(g => beauftragt(g) && !g.abgesagt && imJahr(g.datum, y) && (!bis || g.datum <= bis));
  const umsatz = auftr.reduce((s, g) => s + gigWerte(g, D).erloes, 0);
  return { alle, auftr, umsatz, abgesagt: D.gigs.filter(g => g.abgesagt && imJahr(g.datum, y)).length };
}
function statKarte(y) {
  const J = jahresDaten(y), quote = J.alle.length ? Math.round(J.alle.filter(beauftragt).length / J.alle.length * 100) : 0;
  const arten = {}; for (const g of J.alle) { const a = arten[g.art] = arten[g.art] || { anfr: 0, geb: 0, auftr: 0, umsatz: 0, std: 0, erg: 0 }; a.anfr++; if (beauftragt(g)) a.geb++; }
  for (const g of J.auftr) { const a = arten[g.art] = arten[g.art] || { anfr: 0, geb: 0, auftr: 0, umsatz: 0, std: 0, erg: 0 }; const z = gigZahlen(g); a.auftr++; a.umsatz += z.erloes; if (erledigt(g)) { a.std += z.std; a.erg += z.ergebnis; } }
  const mon = MONATE.map((n, i) => { const L = J.auftr.filter(g => +g.datum.slice(5, 7) === i + 1); return { n, gigs: L.length, umsatz: L.reduce((s, g) => s + gigWerte(g, D).erloes, 0) }; });
  const mx = Math.max(1, ...mon.map(m => m.umsatz)), top = mon.reduce((a, b) => (b.umsatz > a.umsatz ? b : a), mon[0]);
  return `<section class="card" id="kz-stat"><div class="ch"><h2>Buchungen & Umsatz ${y}</h2></div>
    <div class="grid kpis"><div class="kpi"><span>Anfragen</span><b class="num">${J.alle.length}</b></div><div class="kpi"><span>Aufträge</span><b class="num">${J.auftr.length}</b><small>${quote} % der Anfragen ${J.alle.length ? 'wurden gebucht' : ''}</small></div><div class="kpi"><span>Umsatz</span><b class="num">${eur(J.umsatz)}</b><small>Ø ${eur(J.auftr.length ? Math.round(J.umsatz / J.auftr.length) : 0)} je Auftrag</small></div><div class="kpi"><span>Stärkster Monat</span><b class="num">${top.umsatz ? top.n : '–'}</b><small>${top.umsatz ? eur(top.umsatz) : ''}</small></div></div>
    <div class="mbars">${mon.map(m => `<div class="mb${m === top && m.umsatz ? ' top' : ''}" title="${m.n}: ${eur(m.umsatz)} · ${m.gigs} Gigs"><i style="height:${Math.round(m.umsatz / mx * 100)}%"></i><span>${m.n.slice(0, 3)}</span></div>`).join('')}</div>
    <div class="scroll"><table class="tbl"><thead><tr><th>Veranstaltungsart</th><th class="r">Anfragen</th><th class="r">davon gebucht</th><th class="r">Gigs im Jahr</th><th class="r">Umsatz</th><th class="r">Ø Stundenlohn</th></tr></thead><tbody>${Object.entries(arten).sort((a, b) => b[1].umsatz - a[1].umsatz).map(([k, a]) => `<tr><td>${esc(artLabel(k))}</td><td class="r">${a.anfr}</td><td class="r">${a.anfr ? `${a.geb} (${Math.round(a.geb / a.anfr * 100)} %)` : '–'}</td><td class="r">${a.auftr}</td><td class="r num">${eur(a.umsatz)}</td><td class="r num">${a.std ? eur(Math.round(a.erg / a.std)) : '–'}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">Noch keine Anfragen in diesem Jahr.</td></tr>'}</tbody></table></div>
    <p class="small mut">Anfragen nach Eingangsdatum, Aufträge und Umsatz nach Veranstaltungsdatum (ohne abgesagte${J.abgesagt ? `; ${J.abgesagt} abgesagt` : ''}).</p></section>`;
}
function lohnKarte(y) {
  const L = D.gigs.filter(g => erledigt(g) && imJahr(g.datum, y)).map(gigZahlen).sort((a, b) => b.g.datum.localeCompare(a.g.datum));
  const voll = L.filter(z => z.voll), std = voll.reduce((s, z) => s + z.std, 0), erg = voll.reduce((s, z) => s + z.ergebnis, 0);
  return `<section class="card" id="kz-lohn"><div class="ch"><h2>Echter Stundenlohn ${y}</h2><b class="num">${std ? eur(Math.round(erg / std)) + ' / Std.' : '–'}</b></div>
    <p class="small mut">Betrag nach Gig-Kosten ÷ gesamte Arbeitszeit (Vorbereitung, Fahrt, Auf-/Abbau, Spielzeit). Vor Steuer und SVS. Zeiten trägst du im Gig unter „Arbeitszeit“ ein.</p>
    ${L.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Gig</th><th class="r">nach Kosten</th><th class="r">Stunden</th><th class="r">€ / Std.</th></tr></thead><tbody>${L.map(z => `<tr><td><a href="#gig-${z.g.id}" data-sec="zeit">${fmtD(z.g.datum)} · ${esc(gigTitel(z.g))}</a></td><td class="r num">${eur(z.ergebnis)}</td><td class="r">${h1(z.std)}${z.voll ? '' : ' ' + chip('Zeiten fehlen', 'amber')}</td><td class="r num"><b>${eur(z.lohn)}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="mut">Noch keine durchgeführten Gigs in diesem Jahr.</p>'}</section>`;
}
function fixKarte() {
  const K = KZS(); CX.kf = K.fix;
  const abos = (S().abos || []).filter(b => b.aktiv && b.betrag), sAbo = abos.reduce((s, b) => s + b.betrag, 0), sFix = K.fix.reduce((s, f) => s + Math.round((+f.betrag || 0) * 100), 0), fix = sAbo + sFix;
  const h = todayISO(), vor = new Date(); vor.setFullYear(vor.getFullYear() - 1); const ab = vor.toISOString().slice(0, 10);
  const L = D.gigs.filter(g => erledigt(g) && g.datum >= ab).map(gigZahlen), db = L.length ? Math.round(L.reduce((s, z) => s + z.ergebnis, 0) / L.length) : 0;
  const proMonat = db > 0 ? fix / db : 0, y = +h.slice(0, 4), heuer = D.gigs.filter(g => beauftragt(g) && !g.abgesagt && imJahr(g.datum, y)).length;
  return `<section class="card" id="kz-fix"><div class="ch"><h2>Fixkosten & Break-even</h2></div>
    <div class="grid kpis"><div class="kpi"><span>Fixkosten im Monat</span><b class="num">${eur(fix)}</b><small>Abos ${eur(sAbo)} + weitere ${eur(sFix)}</small></div><div class="kpi"><span>Ø je Gig nach Kosten</span><b class="num">${eur(db)}</b><small>letzte 12 Monate, ${L.length} Gigs</small></div><div class="kpi"><span>Gigs zur Kostendeckung</span><b class="num">${proMonat ? h1(Math.ceil(proMonat * 10) / 10) : '–'} / Monat</b><small>${proMonat ? Math.ceil(proMonat * 12) + ' im Jahr' : ''}</small></div><div class="kpi"><span>Gigs ${y} gebucht</span><b class="num">${heuer}</b><small>${proMonat ? (heuer >= Math.ceil(proMonat * 12) ? 'Fixkosten gedeckt' : `noch ${Math.ceil(proMonat * 12) - heuer} bis Break-even`) : ''}</small></div></div>
    <details class="small"${K.fix.length ? '' : ' open'}><summary>Weitere monatliche Fixkosten (zusätzlich zu den Abos)</summary>${K.fix.map((f, i) => `<div class="f2 fixrow">${fld('Bezeichnung', `kf.${i}.name`, { ph: 'z. B. Versicherung, Lagerraum' })}${fld('€ im Monat', `kf.${i}.betrag`, { t: 'numOpt' })}<button class="lnk small danger" data-act="fixDel" data-i="${i}">entfernen</button></div>`).join('')}<button class="btn ghost sm" data-act="fixNeu">+ Fixkosten</button>
    <p class="mut">Jährliche Kosten (z. B. Versicherung 600 € im Jahr) bitte durch 12 teilen.</p></details></section>`;
}
HOOKS.kf = () => {};
ACT.fixNeu = () => { KZS().fix.push({ id: uid(), name: '', betrag: '' }); save(); teilNeu(); };
ACT.fixDel = el => { KZS().fix.splice(+el.dataset.i, 1); save(); teilNeu(); };
function zielKarte(y) {
  const K = KZS(), Z = (K.ziele[y] = K.ziele[y] || { umsatz: '', gigs: '' }); CX.kzz = Z;
  const h = todayISO(), J = jahresDaten(y), vjBis = String(y - 1) + h.slice(4), V = jahresDaten(y - 1, String(y) === h.slice(0, 4) ? vjBis : null), VG = jahresDaten(y - 1);
  const zu = Math.round((+Z.umsatz || 0) * 100), zg = +Z.gigs || 0, pz = (a, b) => (b ? Math.min(100, Math.round(a / b * 100)) : 0);
  const diff = (a, b, f) => b ? `${a >= b ? '+' : '−'}${f(Math.abs(a - b))} zum Vorjahr` : '';
  return `<section class="card" id="kz-ziele"><div class="ch"><h2>Jahresziele ${y}</h2></div>
    <div class="f2">${fld('Umsatzziel (€)', 'kzz.umsatz', { t: 'numOpt', ph: 'z. B. 40000' })}${fld('Ziel Anzahl Gigs', 'kzz.gigs', { t: 'numOpt', ph: 'z. B. 35' })}</div>
    <div class="ziel"><div class="zk"><b>Umsatz</b><span>${eur(J.umsatz)}${zu ? ` von ${eur(zu)}` : ''}</span></div><div class="bar"><i style="width:${pz(J.umsatz, zu)}%"></i></div><small class="mut">${zu ? pz(J.umsatz, zu) + ' % · ' : ''}${diff(J.umsatz, V.umsatz, eur)} (gleicher Zeitraum ${y - 1}: ${eur(V.umsatz)}, ganzes Jahr ${eur(VG.umsatz)})</small></div>
    <div class="ziel"><div class="zk"><b>Gigs</b><span>${J.auftr.length}${zg ? ` von ${zg}` : ''}</span></div><div class="bar"><i style="width:${pz(J.auftr.length, zg)}%"></i></div><small class="mut">${zg ? pz(J.auftr.length, zg) + ' % · ' : ''}${diff(J.auftr.length, V.auftr.length, String)} (gleicher Zeitraum ${y - 1}: ${V.auftr.length}, ganzes Jahr ${VG.auftr.length})</small></div>
    <p class="small mut">Gezählt werden beauftragte Gigs mit Datum im Jahr (auch bereits gebuchte zukünftige).</p></section>`;
}
HOOKS.kzz = () => {};
function kanalKarte(y) {
  const K = {}; const k = n => (K[n] = K[n] || { anfr: 0, auftr: 0, umsatz: 0, kosten: 0 });
  for (const g of D.gigs.filter(g => imJahr(anfrageDatum(g), y))) k(g.kanal || 'Sonstiges').anfr++;
  for (const g of D.gigs.filter(g => beauftragt(g) && !g.abgesagt && imJahr(g.datum, y))) { const x = k(g.kanal || 'Sonstiges'); x.auftr++; x.umsatz += gigWerte(g, D).erloes; }
  for (const a of D.ausgaben.filter(a => a.kanal)) { const b = ausZahlungen(a).filter(z => imJahr(z.datum, y)).reduce((s, z) => s + z.betrag, 0); if (b) k(a.kanal).kosten += b; }
  const L = Object.entries(K).sort((a, b) => b[1].umsatz - a[1].umsatz);
  return `<section class="card scroll" id="kz-kanal"><div class="ch"><h2>Werbekanäle ${y}</h2></div>
    ${L.length ? `<table class="tbl"><thead><tr><th>Kanal</th><th class="r">Anfragen</th><th class="r">Aufträge</th><th class="r">Umsatz</th><th class="r">Werbekosten</th><th class="r">Kosten je Auftrag</th><th class="r">Umsatz je 1 € Werbung</th></tr></thead><tbody>${L.map(([n, x]) => `<tr><td>${esc(n)}</td><td class="r">${x.anfr}</td><td class="r">${x.auftr}</td><td class="r num">${eur(x.umsatz)}</td><td class="r num">${x.kosten ? eur(x.kosten) : '–'}</td><td class="r num">${x.kosten && x.auftr ? eur(Math.round(x.kosten / x.auftr)) : '–'}</td><td class="r num">${x.kosten ? fmtNum(Math.round(x.umsatz / x.kosten * 100)) + ' €' : '–'}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">Noch keine Daten.</p>'}
    <p class="small mut">Kanal der Anfrage stellst du im Gig unter „Anfragekanal“ ein. Werbeausgaben ordnest du beim Beleg (Kategorie „Werbung & Marketing“) einem Kanal zu.</p></section>`;
}
EXT.belegFelderL = EXT.belegFelderL || [];
EXT.belegFelderL.push(a => /werbung/i.test(a.kategorie || '') || a.kanal ? fld('Werbekanal', 'a.kanal', { type: 'select', opts: [['', '— keinem Kanal zuordnen —'], ...KANAELE.map(k => [k, k])], hint: 'für die Auswertung der Werbekanäle' }) : '');
if (!EXT.belegFelder) EXT.belegFelder = a => EXT.belegFelderL.map(f => f(a)).join('');

// ===== Wrapped =====
function wrappedDaten(y) {
  const L = D.gigs.filter(g => erledigt(g) && imJahr(g.datum, y));
  const std = L.reduce((s, g) => s + spielH(g), 0), km = (D.fahrten || []).filter(f => imJahr(f.datum, y)).reduce((s, f) => s + (+f.km || 0), 0);
  const loc = {}; for (const g of L) { const n = (g.location && g.location.name || '').trim(); if (n) loc[n] = (loc[n] || 0) + 1; }
  const topLoc = Object.entries(loc).sort((a, b) => b[1] - a[1])[0];
  const mon = MONATE.map((n, i) => ({ n, c: L.filter(g => +g.datum.slice(5, 7) === i + 1).length })), topM = mon.reduce((a, b) => (b.c > a.c ? b : a), mon[0]);
  return { y, gigs: L.length, std, km, topLoc: topLoc ? topLoc[0] : '–', topLocN: topLoc ? topLoc[1] : 0, topM: topM.c ? topM.n : '–', topMN: topM.c };
}
ACT.wrapped = () => {
  modal(`<h2>DJ RaphX Wrapped ${jahr}</h2><div class="igwrap"><canvas id="wrCanvas" width="1080" height="1350"></canvas><div>
    <p class="small">Deine Jahresgrafik zum Teilen – ohne Kundennamen. Gezählt werden durchgeführte Gigs ${jahr}.</p>
    <div class="row"><button class="btn grad" data-act="wrLaden">Bild speichern</button>${navigator.canShare ? '<button class="btn ghost" data-act="wrTeilen">Teilen …</button>' : ''}</div></div></div>`, { wide: true, nofocus: true });
  wrZeichnen(wrappedDaten(jahr));
};
async function wrZeichnen(W) {
  const c = $('#wrCanvas'); if (!c) return; const x = c.getContext('2d'), B = 1080, H = 1350;
  try { await document.fonts.load('80px "Bebas Neue"'); await document.fonts.load('600 40px "DM Sans"'); } catch (e) { /* Standardschrift */ }
  x.fillStyle = '#05060d'; x.fillRect(0, 0, B, H);
  for (const [cx, cy, r, col] of [[900, 150, 760, '#7c3aff66'], [120, 1220, 700, '#0ea5ff55']]) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, col); g.addColorStop(1, '#05060d00'); x.fillStyle = g; x.fillRect(0, 0, B, H); }
  { const lc = document.createElement('canvas'); lc.width = 1000; lc.height = 200; const ende = drawLogo(lc.getContext('2d'), 10, 20, 140, true); x.drawImage(lc, 0, 0, ende + 20, 200, 80, 70, (ende + 20) * 0.6, 120); }
  const grad = x.createLinearGradient(80, 0, B - 80, 0); grad.addColorStop(0, '#0ea5ff'); grad.addColorStop(1, '#7c3aff');
  x.textAlign = 'left'; x.fillStyle = grad; { let s = 170; do { x.font = `${s}px "Bebas Neue", Impact, sans-serif`; s -= 6; } while (x.measureText(`WRAPPED ${W.y}`).width > B - 160 && s > 60); } x.fillText(`WRAPPED ${W.y}`, 80, 360);
  const kachel = (bx, by, w, h, zahl, label, sub) => {
    x.fillStyle = '#ffffff0d'; x.beginPath(); x.roundRect(bx, by, w, h, 28); x.fill(); x.strokeStyle = '#ffffff1f'; x.lineWidth = 2; x.stroke();
    let s = 100; x.font = `${s}px "Bebas Neue", Impact, sans-serif`; while (x.measureText(zahl).width > w - 60 && s > 50) { s -= 6; x.font = `${s}px "Bebas Neue", Impact, sans-serif`; }
    x.fillStyle = '#ffffff'; x.fillText(zahl, bx + 30, by + 30 + s * 0.8);
    x.font = '600 30px "DM Sans", Helvetica, sans-serif'; x.fillStyle = '#9aa0c4'; x.fillText(label, bx + 30, by + h - (sub ? 62 : 34));
    if (sub) { x.font = '400 28px "DM Sans", Helvetica, sans-serif'; x.fillText(sub, bx + 30, by + h - 26); }
  };
  const gw = (B - 160 - 30) / 2;
  kachel(80, 420, gw, 250, String(W.gigs), 'Gigs');
  kachel(80 + gw + 30, 420, gw, 250, h1(Math.round(W.std)), 'Stunden hinter dem Pult');
  kachel(80, 700, gw, 250, fmtNum(Math.round(W.km) * 100, 0), 'Kilometer gefahren');
  kachel(80 + gw + 30, 700, gw, 250, W.topM.toUpperCase(), 'Stärkster Monat', W.topMN ? `${W.topMN} Gig${W.topMN === 1 ? '' : 's'}` : '');
  kachel(80, 980, B - 160, 230, W.topLoc.toUpperCase(), 'Top-Location', W.topLocN ? `${W.topLocN}× aufgelegt` : '');
  x.font = '600 32px "DM Sans", Helvetica, sans-serif'; x.fillStyle = '#9aa0c4'; x.textAlign = 'center'; x.fillText(`Danke für ${W.y}! · ${String(S().firma.web || 'www.djraphx.at').replace(/^https?:\/\//, '')}`, B / 2, H - 70);
}
const wrBlob = () => new Promise(r => $('#wrCanvas').toBlob(r, 'image/png'));
ACT.wrLaden = async () => EXT.herunterladen(`DJ RaphX Wrapped ${jahr}.png`, new Uint8Array(await (await wrBlob()).arrayBuffer()));
ACT.wrTeilen = async () => { const f = new File([await wrBlob()], `DJ RaphX Wrapped ${jahr}.png`, { type: 'image/png' }); try { if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); else ACT.wrLaden(); } catch (e) { /* abgebrochen */ } };

// ===== Ansicht =====
function inhalt() { return `${statKarte(jahr)}${zielKarte(jahr)}${lohnKarte(jahr)}${fixKarte()}${kanalKarte(jahr)}`; }
function teilNeu() { const el = $('#kzInhalt'); if (el) { const sy = window.scrollY; el.innerHTML = inhalt(); window.scrollTo(0, sy); } }
VIEWS.kennzahlen = () => {
  const y0 = new Date().getFullYear();
  return `<section class="hero"><div><p class="eyebrow"><a href="#auswertung">Auswertung</a></p><h1>Kennzahlen & Ziele</h1></div><div class="row"><select id="kzJahr">${[y0 + 1, y0, y0 - 1, y0 - 2].map(j => `<option${j === jahr ? ' selected' : ''}>${j}</option>`).join('')}</select><button class="btn grad" data-act="wrapped">Wrapped ${jahr}</button></div></section>
    <nav class="secnav">${[['kz-stat', 'Statistik'], ['kz-ziele', 'Ziele'], ['kz-lohn', 'Stundenlohn'], ['kz-fix', 'Break-even'], ['kz-kanal', 'Werbekanäle']].map(([id, l]) => `<button data-act="stZu" data-id="${id}">${l}</button>`).join('')}</nav>
    <div id="kzInhalt">${inhalt()}</div>`;
};
let tNeu = 0; document.addEventListener('change', e => { if (e.target.closest && e.target.closest('#kzInhalt [data-b]')) { clearTimeout(tNeu); tNeu = setTimeout(teilNeu, 250); } });
document.addEventListener('change', e => { if (e.target && e.target.id === 'kzJahr') { jahr = +e.target.value; render(); } });
