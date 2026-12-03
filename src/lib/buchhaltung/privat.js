// DJ RaphX Buchhaltung – Privateinlagen und -entnahmen
import { $, $$, D, esc, toast } from './base.js';
import {
  MONATE, MON_K, eur, fmtD, fmtNum, gwgGrenze, jahrWerte, katAnlagen, katOpts, monatWerte, nowTS,
  restbuchwertBei, todayISO, uid
} from './core.js';
import { Store } from './store.js';
import {
  ACT, AFTER, CX, HOOKS, UI, VIEWS, closeModal, fld, frage, jahresListe, modal, pName, privatRow,
  renderAnlageLive, rerenderCurrent, save
} from './ui.js';
import { pickFile } from './actions.js';

// ===== PRIVATEINLAGEN & -ENTNAHMEN =====
VIEWS.privat = () => {
  const y = UI.jahr, J = jahrWerte(D, y);
  const list = J.privat.slice().sort((a, b) => b.datum.localeCompare(a.datum));
  return `<section class="hero"><div><p class="eyebrow">Privatkonto ${y}</p><h1>Einlagen & Entnahmen</h1></div><div class="row"><select class="search" data-act-input="jahr">${jahresListe().map(j => `<option${j === y ? ' selected' : ''}>${j}</option>`).join('')}</select><button class="btn ghost" data-act="privatNeu" data-art="einlage">+ Einlage</button><button class="btn grad" data-act="privatNeu" data-art="entnahme">+ Entnahme</button></div></section>
  <section class="grid kpis">
    <div class="kpi"><span>Einlagen (Geld)</span><b class="num pos">${eur(J.einlGeld)}</b>${J.einlSache ? `<small>+ Sachwerte ${eur(J.einlSache)}</small>` : ''}</div>
    <div class="kpi"><span>Entnahmen (Geld)</span><b class="num">${eur(J.entnGeld)}</b>${J.entnSache ? `<small>+ Sachwerte ${eur(J.entnSache)}</small>` : ''}</div>
    <div class="kpi ${J.privatSaldo < 0 ? 'warn' : ''}"><span>Saldo Einlagen − Entnahmen</span><b class="num">${eur(J.privatSaldo)}</b></div>
  </section>
  ${privatStatistik(y, J)}
  <p class="hintbox">Geld, das du privat ins Geschäft legst oder für dich herausnimmst, ändert den Gewinn nicht – es wird hier nur festgehalten. Gegenstände werden mit dem Teilwert angesetzt: eingelegte Geräte kommen ins Anlagenverzeichnis, bei entnommenen zählt der Teilwert abzüglich Restbuchwert zum Gewinn.</p>
  <div class="list" style="margin-top:14px">${list.length ? list.map(privatRow).join('') : `<div class="empty card"><b>Noch keine Einlagen oder Entnahmen ${y}.</b><span>Zum Beispiel: Geld vom Privatkonto aufs Geschäftskonto, Geld fürs Leben entnehmen, privaten Laptop ins Geschäft einbringen.</span></div>`}</div>`;
};
function privatModal(p, neu) {
  CX.p = p;
  modal(`<h2>${neu ? 'Neue ' : ''}${p.art === 'einlage' ? 'Privateinlage' : 'Privatentnahme'}</h2><div id="privatForm"></div>`, { onclose: () => { save(); if (location.hash === '#privat' || location.hash === '#anlagen' || location.hash === '#auswertung') rerenderCurrent(); } });
  renderPrivatForm();
}
function renderPrivatForm() {
  const p = CX.p, el = $('#privatForm'); if (!el) return;
  if (p.art === 'einlage' && p.anlageId) CX.pan = D.anlagen.find(a => a.id === p.anlageId);
  const h2 = el.closest('.modal').querySelector('h2'); if (h2) h2.textContent = p.art === 'einlage' ? 'Privateinlage' : 'Privatentnahme';
  const lock = !!p.anlageId; const sache = p.form === 'sache';
  const an = p.anlageId && D.anlagen.find(a => a.id === p.anlageId);
  let extra = '';
  if (!sache) extra = `${fld('Zahlungsweg', 'p.weg', { type: 'select', opts: [['bank', 'Bankkonto'], ['bar', 'Bargeld (Kassa)']] })}<p class="hintbox">${p.art === 'einlage' ? 'Geld vom Privatvermögen ins Geschäft – keine Betriebseinnahme, ändert den Gewinn nicht.' : 'Geld fürs Privatleben aus dem Geschäft – keine Betriebsausgabe, ändert den Gewinn nicht.'}</p>`;
  else if (p.art === 'einlage') extra = `<p class="hintbox">Ein privater Gegenstand wird ins Geschäft eingebracht und mit dem Teilwert angesetzt (Wert zum Zeitpunkt der Einlage). Davon wird weiter abgeschrieben.</p>
    <label class="tog"><input type="checkbox" data-act="pAnlage"${an ? ' checked' : ''}><span></span>Ins Anlagenverzeichnis übernehmen</label>
    ${an ? `<div class="sub">${fld('Bezeichnung', 'pan.bezeichnung')}<div class="f2">${fld('Kategorie', 'pan.kategorie', { type: 'select', opts: katOpts(katAnlagen(), an.kategorie) })}${fld('Seriennummer', 'pan.seriennr')}</div><div id="anlLive"></div></div>` : ''}`;
  else {
    const frei = D.anlagen.filter(a => (!a.entnahme || a.entnahme.privatId === p.id) && a.quelle !== 'einlage-offen');
    extra = `${fld('Gegenstand aus dem Anlagenverzeichnis', 'p.anlageId', { type: 'select', opts: [['', '— kein Anlagegut (z. B. Material, Zubehör) —'], ...frei.map(a => [a.id, `${a.bezeichnung} · ${a.quelle === 'einlage' ? 'eingelegt' : 'gekauft'} ${fmtD(a.kaufdatum)}`])] })}
    ${an ? `<p class="hintbox" id="pHint">${pHint(p, an)}</p>` : `<p class="hintbox">Der Teilwert der entnommenen Sache zählt in der Einnahmen-Ausgaben-Rechnung als Einnahme.</p>`}`;
  }
  el.innerHTML = `<div class="seg"${lock ? ' title="Mit Anlage verknüpft"' : ''}>${[['einlage', 'Einlage · privat → Geschäft'], ['entnahme', 'Entnahme · Geschäft → privat']].map(([k, l]) => `<button class="${p.art === k ? 'on' : ''}" data-act="pSet" data-k="art" data-v="${k}"${lock ? ' disabled' : ''}>${l}</button>`).join('')}</div>
    <div class="seg" style="margin:8px 0 14px">${[['geld', 'Geld'], ['sache', 'Gegenstand / Sachwert']].map(([k, l]) => `<button class="${p.form === k ? 'on' : ''}" data-act="pSet" data-k="form" data-v="${k}"${lock ? ' disabled' : ''}>${l}</button>`).join('')}</div>
    <div class="f2">${fld('Datum', 'p.datum', { type: 'date' })}${fld(sache ? 'Wert (Teilwert)' : 'Betrag', 'p.betrag', { t: 'cent', pre: '€', hint: sache ? 'Was der Gegenstand zu diesem Zeitpunkt wert ist' : '' })}</div>
    ${fld('Beschreibung', 'p.beschreibung', { ph: sache ? (p.art === 'einlage' ? 'z. B. privater Laptop für DJ-Software' : 'z. B. alte Box für zuhause') : (p.art === 'einlage' ? 'z. B. Überweisung vom Privatkonto für Lautsprecherkauf' : 'z. B. Privatentnahme Dezember') })}
    ${extra}
    <div class="row">${p.datei ? '<button class="btn ghost sm" data-act="pBelegOpen">Nachweis öffnen</button>' : ''}<button class="btn ghost sm" data-act="pBeleg">${p.datei ? 'Nachweis ersetzen' : 'Nachweis als PDF anhängen'}</button></div>
    <div class="row end"><button class="btn ghost sm danger" data-act="privatDel">Löschen</button><button class="btn grad" data-act="mclose">Fertig</button></div>`;
  if (an && p.art === 'einlage') { CX.an = an; CX.pan = an; renderAnlageLive(); }
}
function syncPrivat(p) {
  for (const a of D.anlagen) if (a.entnahme && a.entnahme.privatId === p.id && !(p.art === 'entnahme' && p.form === 'sache' && p.anlageId === a.id)) delete a.entnahme;
  const an = p.anlageId && D.anlagen.find(a => a.id === p.anlageId); if (!an) return;
  if (p.art === 'entnahme') an.entnahme = { datum: p.datum, teilwert: p.betrag, privatId: p.id };
  else if (an.quelle === 'einlage' && an.privatId === p.id) { an.kosten = p.betrag; an.kaufdatum = p.datum; an.zahlDatum = p.datum; if (!an.inbetrieb || an.inbetrieb < p.datum) an.inbetrieb = p.datum; an.lieferant = 'Privateinlage'; if (an.art === 'gwg' && an.kosten > gwgGrenze(p.datum.slice(0, 4))) an.art = 'afa'; }
}
HOOKS.p = (path, v, e) => { const p = CX.p; syncPrivat(p); if (path === 'p.anlageId') return renderPrivatForm(); if (p.anlageId && (path === 'p.betrag' || path === 'p.datum')) { if (p.art === 'einlage') renderAnlageLive(); else { const h = $('#pHint'); const an = D.anlagen.find(a => a.id === p.anlageId); if (h && an) h.innerHTML = pHint(p, an); } } };
HOOKS.pan = () => { renderAnlageLive(); };
ACT.privatNeu = el => { const p = { id: uid(), art: el.dataset.art || 'entnahme', form: 'geld', weg: 'bank', datum: todayISO(), betrag: 0, beschreibung: '', anlageId: '', datei: '', created: nowTS() }; D.privat.push(p); save(); privatModal(p, true); };
ACT.privatEdit = el => { const p = D.privat.find(x => x.id === el.dataset.id); if (p) privatModal(p); };
ACT.pSet = el => { const p = CX.p; p[el.dataset.k] = el.dataset.v; if (p.form === 'geld') p.anlageId = ''; syncPrivat(p); save(); renderPrivatForm(); };
ACT.pAnlage = async el => {
  const p = CX.p;
  if (el.checked) { const an = { id: uid(), quelle: 'einlage', privatId: p.id, belegId: '', bezeichnung: p.beschreibung || 'Eingelegter Gegenstand', kategorie: katAnlagen()[0], kaufdatum: p.datum, inbetrieb: p.datum, kosten: p.betrag, lieferant: 'Privateinlage', seriennr: '', art: p.betrag <= gwgGrenze(p.datum.slice(0, 4)) ? 'gwg' : 'afa', nd: 5, zahlDatum: p.datum }; D.anlagen.push(an); p.anlageId = an.id; CX.pan = an; toast('Ins Anlagenverzeichnis übernommen.'); }
  else { if (!(await frage('Aus dem Anlagenverzeichnis entfernen?', 'Die Anlage aus dieser Einlage wird entfernt.', 'Entfernen'))) { el.checked = true; return; } D.anlagen = D.anlagen.filter(a => a.id !== p.anlageId); p.anlageId = ''; }
  save(); renderPrivatForm();
};
ACT.privatDel = async () => {
  const p = CX.p; const an = p.anlageId && D.anlagen.find(a => a.id === p.anlageId);
  if (!(await frage('Eintrag löschen?', `${esc(pName(p))} vom ${fmtD(p.datum)} über ${eur(p.betrag)} wird entfernt${an && p.art === 'einlage' ? ' – samt Anlage „' + esc(an.bezeichnung) + '“' : an ? '; die Anlage gilt dann wieder als nicht entnommen' : ''}.`, 'Löschen', { danger: true }))) return;
  if (an && p.art === 'einlage') D.anlagen = D.anlagen.filter(a => a !== an); if (an && p.art === 'entnahme') delete an.entnahme;
  D.privat = D.privat.filter(x => x !== p); save(); closeModal();
};
ACT.pBeleg = () => pickFile({ accept: 'application/pdf,.pdf', mode: 'privatBeleg' });
ACT.pBelegOpen = () => { const p = CX.p; Store.open(p.datei, `${pName(p)} ${fmtD(p.datum)}.pdf`.replace(/·/g, '-')); };
async function privatBelegSpeichern(file) { const p = CX.p; const b = new Uint8Array(await file.arrayBuffer()); p.datei = await Store.putFile(`belege/privat-${p.id}.pdf`, b); save(); renderPrivatForm(); toast('Nachweis gespeichert.'); }

function pHint(p, an) { const rbw = restbuchwertBei(an); return `Restbuchwert zum Entnahmejahr: <b>${eur(rbw)}</b> · Teilwert ${eur(p.betrag)} → Gewinnwirkung <b class="${p.betrag - rbw < 0 ? 'warnc' : ''}">${eur(p.betrag - rbw)}</b>. Die Anlage scheidet aus dem Verzeichnis aus; im Entnahmejahr gibt es keine Abschreibung mehr.`; }

// --- Statistik Einlagen & Entnahmen ---
const PCOL = { ein: '#0ea5ff', ent: '#e8668e' };
function privatMonate(y) {
  let kum = 0; return Array.from({ length: 12 }, (_, i) => { const m = monatWerte(D, y, i + 1); kum += m.sPE - m.sPA; return { m: i + 1, ein: m.sPE, ent: m.sPA, saldo: m.sPE - m.sPA, kum, n: m.pe.length + m.pa.length, sachE: m.sPEs, sachA: m.sPAs }; });
}
function privatStatistik(y, J) {
  const M = privatMonate(y); UI.pM = M; UI.pY = y;
  const maxE = Math.max(0, ...M.map(x => x.ein)), maxA = Math.max(0, ...M.map(x => x.ent));
  const h = todayISO(), laufend = +h.slice(0, 4) === y, monate = laufend ? +h.slice(5, 7) : 12;
  const geld = J.privat.filter(p => p.form === 'geld'), ent = geld.filter(p => p.art === 'entnahme'), ein = geld.filter(p => p.art === 'einlage');
  const groessteA = ent.slice().sort((a, b) => b.betrag - a.betrag)[0], groessteE = ein.slice().sort((a, b) => b.betrag - a.betrag)[0];
  const bar = ent.filter(p => p.weg === 'bar').reduce((s, p) => s + p.betrag, 0);
  const VJ = jahrWerte(D, y - 1), vjDiff = VJ.entnGeld ? Math.round((J.entnGeld - VJ.entnGeld) / VJ.entnGeld * 100) : null;
  const quote = J.ueberschuss > 0 ? Math.round(J.entnGeld / J.ueberschuss * 100) : null;
  if (!maxE && !maxA) return `<section class="card"><div class="ch"><h2>Statistik ${y}</h2></div><p class="mut small">Sobald du Geld einlegst oder entnimmst, siehst du hier den Verlauf pro Monat, den kumulierten Saldo und wie viel deines Überschusses du entnommen hast.${J.einlSache || J.entnSache ? ' (Sachwerte zählen hier nicht – sie sind kein Geldfluss.)' : ''}</p></section>`;
  const zero = maxE / (maxE + maxA) * 100;
  const pct = v => (v / (maxE + maxA) * 100).toFixed(2);
  const topE = M.reduce((a, x) => x.ein > a.ein ? x : a, M[0]), topA = M.reduce((a, x) => x.ent > a.ent ? x : a, M[0]);
  const quoteTxt = quote == null ? (J.entnGeld ? 'Kein Überschuss im Jahr – Entnahmen gehen aufs Ersparte' : '–') : quote > 100 ? `⚠ Mehr entnommen als verdient` : 'deines Überschusses entnommen';
  return `<section class="card pstat" id="pStat">
    <div class="ch"><h2>Statistik ${y}</h2><span class="legend"><i style="background:${PCOL.ein}"></i>Einlagen <i style="background:${PCOL.ent}"></i>Entnahmen</span></div>
    <div class="grid pk">
      <div class="kpi"><span>Ø Entnahme pro Monat</span><b class="num">${eur(Math.round(J.entnGeld / monate))}</b><small>${laufend ? `Jänner bis ${MONATE[monate - 1]}` : 'über 12 Monate'}</small></div>
      <div class="kpi ${quote > 100 ? 'warn' : ''}"><span>Entnahmen ÷ Überschuss</span><b class="num">${quote == null ? '–' : quote + ' %'}</b><small>${quoteTxt}</small>${quote != null ? `<div class="bar"><i style="width:${Math.min(100, quote)}%"></i></div>` : ''}</div>
      <div class="kpi"><span>Größte Entnahme</span><b class="num">${groessteA ? eur(groessteA.betrag) : '–'}</b><small>${groessteA ? fmtD(groessteA.datum) + (groessteA.beschreibung ? ' · ' + esc(groessteA.beschreibung) : '') : ''}</small></div>
      <div class="kpi"><span>Größte Einlage</span><b class="num">${groessteE ? eur(groessteE.betrag) : '–'}</b><small>${groessteE ? fmtD(groessteE.datum) + (groessteE.beschreibung ? ' · ' + esc(groessteE.beschreibung) : '') : ''}</small></div>
      <div class="kpi"><span>Davon bar entnommen</span><b class="num">${eur(bar)}</b><small>Bank ${eur(J.entnGeld - bar)} · ${ent.length} Entnahme${ent.length === 1 ? '' : 'n'}, ${ein.length} Einlage${ein.length === 1 ? '' : 'n'}</small></div>
      <div class="kpi"><span>Entnahmen ggü. ${y - 1}</span><b class="num">${vjDiff == null ? '–' : (vjDiff > 0 ? '+' : '') + vjDiff + ' %'}</b><small>${VJ.entnGeld ? `${y - 1}: ${eur(VJ.entnGeld)}` : `keine Entnahmen ${y - 1}`}</small></div>
    </div>
    <h3>Pro Monat (Geld)</h3>
    <div class="pchart" role="img" aria-label="Einlagen über der Nulllinie, Entnahmen darunter, pro Monat ${y}">
      <div class="pzero" style="top:calc((100% - 48px) * ${(zero / 100).toFixed(4)})"></div>
      ${M.map((x, i) => `<button class="pcol" data-act="pMonat" data-i="${i}" aria-label="${MONATE[i]}: Einlagen ${eur(x.ein)}, Entnahmen ${eur(x.ent)}">
        ${x.ein ? `<i class="pe" style="bottom:${(100 - zero).toFixed(2)}%;height:${pct(x.ein)}%"></i>` : ''}${x.ent ? `<i class="pa" style="top:${zero.toFixed(2)}%;height:${pct(x.ent)}%"></i>` : ''}
        ${x === topE && x.ein ? `<em class="pl up" style="bottom:calc(${(100 - zero + +pct(x.ein)).toFixed(2)}% + 4px)">${fmtNum(x.ein, 0)} €</em>` : ''}${x === topA && x.ent ? `<em class="pl dn" style="top:calc(${(zero + +pct(x.ent)).toFixed(2)}% + 4px)">−${fmtNum(x.ent, 0)} €</em>` : ''}
      </button>`).join('')}
    </div>
    <div class="pmon">${M.map(x => `<span>${MON_K[x.m - 1]}</span>`).join('')}</div>
    <h3>Saldo Einlagen − Entnahmen, kumuliert</h3>
    <div class="fig pkum" id="pKum"><svg aria-label="Kumulierter Saldo ${y}"></svg></div>
    <details class="ptab"><summary>Monatswerte als Tabelle</summary><div class="scroll"><table class="tbl stack"><thead><tr><th>Monat</th><th class="r">Einlagen</th><th class="r">Entnahmen</th><th class="r">Saldo</th><th class="r">kumuliert</th></tr></thead><tbody>${M.map(x => `<tr><td>${MONATE[x.m - 1]}</td><td class="r nw">${eur(x.ein)}</td><td class="r nw">${eur(x.ent)}</td><td class="r nw">${eur(x.saldo)}</td><td class="r nw">${eur(x.kum)}</td></tr>`).join('')}</tbody></table></div></details>
    <div class="ttip" id="pTip" hidden></div>
  </section>`;
}
function pTip(i, anchor) {
  const t = $('#pTip'), x = UI.pM[i]; if (!t || !x) return;
  t.textContent = ''; const add = (txt, cls, col) => { const d = document.createElement('div'); if (cls) d.className = cls; if (col) { const k = document.createElement('i'); k.style.background = col; d.appendChild(k); } d.appendChild(document.createTextNode(txt)); t.appendChild(d); };
  add(`${MONATE[x.m - 1]} ${UI.pY}`, 'th');
  add(`${eur(x.ein)}  Einlagen`, '', PCOL.ein); add(`${eur(x.ent)}  Entnahmen`, '', PCOL.ent);
  add(`Saldo ${eur(x.saldo)} · kumuliert ${eur(x.kum)}`, 'mut');
  if (x.sachE || x.sachA) add(`+ Sachwerte: Einlagen ${eur(x.sachE)}, Entnahmen ${eur(x.sachA)}`, 'mut');
  const card = $('#pStat').getBoundingClientRect(), r = anchor.getBoundingClientRect();
  t.hidden = false; const w = t.offsetWidth; let left = r.left - card.left + r.width / 2 - w / 2; left = Math.max(8, Math.min(card.width - w - 8, left));
  t.style.left = left + 'px'; t.style.top = (r.top - card.top - t.offsetHeight - 8 + (r.height * 0.15)) + 'px';
}
function pKumZeichnen() {
  const box = $('#pKum'); if (!box || !UI.pM) return; const s = box.querySelector('svg'); const W = box.clientWidth, H = box.clientHeight; if (!W) return;
  const M = UI.pM, vals = M.map(x => x.kum), lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), pad = { l: 8, r: 8, t: 22, b: 18 };
  const X = i => pad.l + (W - pad.l - pad.r) * (i + 0.5) / 12, Y = v => pad.t + (H - pad.t - pad.b) * (hi === lo ? 0.5 : (hi - v) / (hi - lo));
  const h = todayISO(), bis = +h.slice(0, 4) === UI.pY ? +h.slice(5, 7) : (+h.slice(0, 4) > UI.pY ? 12 : 0);
  const pts = M.slice(0, bis).map((x, i) => `${X(i).toFixed(1)},${Y(x.kum).toFixed(1)}`).join(' ');
  const last = M[Math.max(0, bis - 1)];
  s.setAttribute('viewBox', `0 0 ${W} ${H}`);
  s.innerHTML = `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(0)}" y2="${Y(0)}" class="zl"/><text x="${pad.l}" y="${Y(0) - 4}" class="tl">0 €</text>
    ${bis ? `<polyline points="${pts}" fill="none" stroke="${PCOL.ein}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${X(bis - 1)}" cy="${Y(last.kum)}" r="4.5" fill="${PCOL.ein}" stroke="#0a0c18" stroke-width="2"/>
    <text x="${Math.min(W - pad.r, X(bis - 1) + 8)}" y="${Y(last.kum) - 8}" class="vl" text-anchor="${X(bis - 1) > W - 90 ? 'end' : 'start'}">${(last.kum < 0 ? '−' : '') + fmtNum(Math.abs(last.kum), 0)} €</text>` : ''}
    <line id="pCross" y1="${pad.t - 6}" y2="${H - pad.b}" class="xh" visibility="hidden"/>
    ${M.map((x, i) => `<rect x="${X(i) - (W - pad.l - pad.r) / 24}" y="0" width="${(W - pad.l - pad.r) / 12}" height="${H}" fill="transparent" data-i="${i}" class="hit"/>`).join('')}`;
  s.querySelectorAll('.hit').forEach(r => { r.onpointerenter = () => { const c = s.querySelector('#pCross'); c.setAttribute('x1', X(+r.dataset.i)); c.setAttribute('x2', X(+r.dataset.i)); c.setAttribute('visibility', 'visible'); pTip(+r.dataset.i, r); }; r.onpointerleave = () => { s.querySelector('#pCross').setAttribute('visibility', 'hidden'); $('#pTip').hidden = true; }; });
}
let pRO = null;
AFTER.privat = () => {
  if (pRO) pRO.disconnect(); const k = $('#pKum'); if (k) { pRO = new ResizeObserver(pKumZeichnen); pRO.observe(k); }
  $$('.pcol').forEach(b => { b.onpointerenter = b.onfocus = () => pTip(+b.dataset.i, b); b.onpointerleave = b.onblur = () => { const t = $('#pTip'); if (t) t.hidden = true; }; });
};
ACT.pMonat = el => { const y = UI.pY, m = +el.dataset.i + 1; const M = monatWerte(D, y, m); const l = [...M.pe, ...M.pa].sort((a, b) => a.datum.localeCompare(b.datum)); modal(`<h2>Privat · ${MONATE[m - 1]} ${y}</h2><div class="list">${l.length ? l.map(privatRow).join('') : '<p class="mut">Keine Einlagen oder Entnahmen.</p>'}</div>`); };

export {
  privatBelegSpeichern, privatModal
};
