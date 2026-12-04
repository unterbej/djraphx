// DJ RaphX Buchhaltung – Steuer & SVS: E1a-Ausfüllhilfe, Steuer-/SVS-Rücklage, Termine, Kleinunternehmergrenze & USt-Umstellung,
// Liquiditätsvorschau. Alle Werte sind Schätzungen zur Orientierung – keine Steuerberatung.
import { $, D, esc, toast } from './base.js';
import { MONATE, addDays, ausBezahlt, beauftragt, eur, fmtD, fmtNum, gigCalc, istRaten, jahrWerte, kassaStand, monatWerte, pad, ratenPlan, todayISO, ustSatz, ustTeil } from './core.js';
import { ACT, CX, EXT, HOOKS, VIEWS, chip, dateTile, fld, frage, gigTitel, render, save } from './ui.js';

// ===== Geprüfte Werte je Jahr (Quellen: BMF/USP, WKO, SVS; Stand Dezember 2026) =====
// Beträge in Euro. Fehlt ein Jahr, wird mit dem nächstliegenden geprüften Jahr gerechnet und das deutlich angezeigt.
const WERTE = {
  2025: { tarif: [[13308, 0], [21617, 0.2], [35836, 0.3], [69166, 0.4], [103072, 0.48], [1000000, 0.5], [Infinity, 0.55]] },
  2026: {
    tarif: [[13539, 0], [21992, 0.2], [36458, 0.3], [70365, 0.4], [104859, 0.48], [1000000, 0.5], [Infinity, 0.55]],
    svs: { min: 6613.2, max: 97020, pv: 0.185, kv: 0.068, sv: 0.0153, uvMonat: 12.95 }
  }
};
const GFB = { grenze: 33000, satz: 0.15 }; // Grundfreibetrag: 15 % von höchstens 33.000 € Gewinn (max. 4.950 €)
const KU = { grenze: 5500000, toleranz: 6050000 }; // Kleinunternehmergrenze (brutto) und 10 % Toleranz, in Cent
const KU_PAUSCH = { 45: 2475000, 20: 1100000 }; // Kleinunternehmerpauschalierung: Höchstbetrag der Pauschale in Cent
function werte(y, was) {
  if (WERTE[y] && WERTE[y][was]) return { w: WERTE[y][was], jahr: y, exakt: true };
  const jahre = Object.keys(WERTE).map(Number).filter(j => WERTE[j][was]).sort((a, b) => Math.abs(a - y) - Math.abs(b - y) || b - a);
  return { w: WERTE[jahre[0]][was], jahr: jahre[0], exakt: false };
}
function tarifSteuer(eink, tarif) { // eink in Euro → Steuer in Euro
  let st = 0, unten = 0;
  for (const [bis, satz] of tarif) { if (eink <= unten) break; st += (Math.min(eink, bis) - unten) * satz; unten = bis; }
  return st;
}

const S = () => D.settings;
const ST = () => (S().steuer = S().steuer || { andere: '', vzQuartal: '', svsQuartal: '', konto: '', kontoDatum: '', kmE1a: false, pausch: '45', kz: {}, erledigt: {}, brutto: true });
const UST = () => (S().ust = S().ust || { ab: '', satz: 20 });
let jahrSel = new Date().getFullYear(), monateSel = 3;
const tage = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// ===== E1a-Ausfüllhilfe =====
const KZ = {
  9040: 'Betriebseinnahmen (Waren-/Leistungserlöse)', 9050: 'Betriebseinnahmen laut Mitteilung § 109a', 9060: 'Anlagenerträge / Entnahmewerte von Anlagevermögen', 9090: 'Übrige Betriebseinnahmen',
  9100: 'Waren, Rohstoffe, Hilfsstoffe', 9110: 'Beigestelltes Personal (Fremdpersonal) und Fremdleistungen', 9120: 'Ausgaben für eigenes Personal',
  9130: 'Abschreibungen auf das Anlagevermögen (AfA, GWG)', 9160: 'Reise- und Fahrtspesen inkl. Km-Geld und Diäten', 9180: 'Ausgaben für Miete, Pacht, Leasing',
  9220: 'Zinsen und ähnliche Aufwendungen', 9225: 'Eigene Pflichtversicherungsbeiträge (SVS)', 9230: 'Übrige Betriebsausgaben'
};
const KZ_AUSGABEN = [9100, 9110, 9120, 9160, 9180, 9220, 9225, 9230];
const KZ_STANDARD = { 'Showtechnik / Technikmiete': 9180, 'Fahrtkosten / Kfz': 9160, 'SVS-Beiträge': 9225 };
const kzVon = kat => +(ST().kz[kat] || KZ_STANDARD[kat] || 9230);
const fahrtKm = y => (D.fahrten || []).filter(f => f.datum.startsWith(String(y))).reduce((s, f) => s + (+f.km || 0), 0);
const kmSatz = () => (+S().kmGeld > 0 ? +S().kmGeld : 50);
const svsGezahlt = y => jahrWerte(D, y).kategorien.filter(k => kzVon(k.kat) === 9225).reduce((s, k) => s + k.summe, 0);
function e1a(y) {
  const J = jahrWerte(D, y), z = {}; const add = (k, b) => { if (b) z[k] = (z[k] || 0) + b; };
  add(9040, J.ein); add(9060, J.entnSache);
  for (const k of J.kategorien) add(kzVon(k.kat), k.summe);
  add(9130, J.afa + J.gwg); add(9230, J.abgang);
  const km = ST().kmE1a ? Math.round(fahrtKm(y) * kmSatz()) : 0; add(9160, km);
  const ein = [9040, 9050, 9060, 9090].reduce((s, k) => s + (z[k] || 0), 0), aus = Object.keys(z).filter(k => +k >= 9100).reduce((s, k) => s + z[k], 0);
  return { J, z, ein, aus, gewinn: ein - aus, km };
}
const grundfrei = gewinnC => Math.round(Math.max(0, Math.min(gewinnC, GFB.grenze * 100)) * GFB.satz);
function kuPausch(y) {
  const J = jahrWerte(D, y), satz = +ST().pausch === 20 ? 20 : 45, svs = svsGezahlt(y);
  const pausch = Math.min(Math.round(J.ein * satz / 100), KU_PAUSCH[satz]);
  return { ein: J.ein, satz, pausch, svs, gewinn: J.ein - pausch - svs };
}
function e1aKarte(y) {
  const E = e1a(y), P = kuPausch(y), bessere = P.gewinn < E.gewinn;
  const zeile = k => `<tr><td class="nw"><b>${k}</b></td><td>${KZ[k]}</td><td class="r num">${fmtNum(E.z[k] || 0)}</td><td class="r"><button class="lnk small" data-act="kzKopie" data-v="${fmtNum(E.z[k] || 0)}">kopieren</button></td></tr>`;
  const ein = [9040, 9050, 9060, 9090].filter(k => k === 9040 || E.z[k]), aus = [9100, 9110, 9120, 9130, 9160, 9180, 9220, 9225, 9230].filter(k => E.z[k] || [9130, 9225, 9230].includes(k));
  const kats = [...new Set([...E.J.kategorien.map(k => k.kat), ...Object.keys(KZ_STANDARD)])];
  return `<section class="card scroll" id="st-e1a"><div class="ch"><h2>E1a-Ausfüllhilfe ${y}</h2>${chip('Formular E 1a / E 1a-K, Abschnitt Einnahmen-Ausgaben-Rechnung', 'mut')}</div>
    <p class="small mut">Werte aus deiner E/A-Rechnung ${y} (Zuflussprinzip, Beträge in Euro und Cent wie im Formular). ${ST().brutto ? 'USt-Bruttosystem (KZ 4 ankreuzen).' : ''} Die Kennzahlen stammen aus dem BMF-Formular E 1a-K (Version 2024) – bitte im Formular des jeweiligen Jahres in FinanzOnline gegenprüfen.</p>
    <table class="tbl"><thead><tr><th>KZ</th><th>Bezeichnung</th><th class="r">Betrag</th><th></th></tr></thead><tbody>
      <tr class="sub"><td colspan="4">Betriebseinnahmen</td></tr>${ein.map(zeile).join('')}
      <tr class="sub"><td colspan="4">Betriebsausgaben</td></tr>${aus.map(zeile).join('')}
      <tr class="sum"><td></td><td><b>Gewinn/Verlust</b> (ohne Grundfreibetrag)</td><td class="r num"><b>${fmtNum(E.gewinn)}</b></td><td class="r"><button class="lnk small" data-act="kzKopie" data-v="${fmtNum(E.gewinn)}">kopieren</button></td></tr></tbody></table>
    <p class="small">Grundfreibetrag (wird vom Finanzamt automatisch abgezogen): ca. <b>${eur(grundfrei(E.gewinn))}</b> = 15 % des Gewinns bis 33.000 €.</p>
    <ul class="small mut"><li>Bekommst du von einem Auftraggeber eine Mitteilung nach § 109a, gehört dieser Betrag in KZ 9050 statt 9040.</li>
    <li>Kilometergeld aus dem Fahrtenbuch: ${ST().kmE1a ? `<b>${eur(E.km)}</b> in KZ 9160 enthalten` : 'nicht enthalten'} · ${fld('Kilometergeld (privates Auto) in KZ 9160 übernehmen', 'st.kmE1a', { type: 'bool' })}</li>
    <li>${fld('USt-Bruttosystem', 'st.brutto', { type: 'bool' })}</li></ul>
    <details class="small"><summary>Zuordnung deiner Kategorien zu den Kennzahlen</summary><div class="kzmap">${kats.map(k => `<label class="fld"><span>${esc(k)}</span><select data-kzkat="${esc(k)}">${KZ_AUSGABEN.map(n => `<option value="${n}"${kzVon(k) === n ? ' selected' : ''}>${n} · ${KZ[n]}</option>`).join('')}</select></label>`).join('')}</div></details>
    <h3>Vergleich: Kleinunternehmerpauschalierung</h3>
    <table class="tbl"><tbody><tr><td>KZ 9027 Betriebseinnahmen</td><td class="r num">${fmtNum(P.ein)}</td></tr><tr><td>Pauschale ${P.satz} % (höchstens ${eur(KU_PAUSCH[P.satz])}, wird automatisch abgezogen)</td><td class="r num">−${fmtNum(P.pausch)}</td></tr><tr><td>KZ 9028 Pflichtversicherung (SVS)</td><td class="r num">−${fmtNum(P.svs)}</td></tr><tr class="sum"><td><b>Gewinn bei Pauschalierung</b></td><td class="r num"><b>${fmtNum(P.gewinn)}</b></td></tr></tbody></table>
    <p class="small">${bessere ? `${chip('günstiger', 'green')} Mit der Pauschalierung wäre der Gewinn um <b>${eur(E.gewinn - P.gewinn)}</b> niedriger.` : `${chip('E/A-Rechnung günstiger', 'green')} Deine tatsächlichen Ausgaben sind höher als die Pauschale.`} ${fld('Pauschalsatz', 'st.pausch', { type: 'select', opts: [['45', '45 % (allgemein)'], ['20', '20 % (Dienstleistungsbetrieb laut Verordnung)']] })}</p>
    <p class="small mut">Die Pauschalierung gilt nur, wenn im Jahr die Kleinunternehmerbefreiung anwendbar ist. Ob ein DJ-Betrieb als „Dienstleistungsbetrieb“ (20 %) gilt, bitte mit der Steuerberatung klären.</p></section>`;
}
document.addEventListener('change', e => { const s = e.target; if (s && s.dataset && s.dataset.kzkat) { ST().kz[s.dataset.kzkat] = +s.value; save(); teilNeu(); } });
ACT.kzKopie = async el => { try { await navigator.clipboard.writeText(el.dataset.v); toast(`${el.dataset.v} kopiert.`); } catch (e) { toast('Kopieren nicht möglich.', 'err'); } };

// ===== Erwartete Zahlungen (für Liquidität und Hochrechnung) =====
function erwarteteEingaenge() {
  const out = [];
  for (const g of D.gigs) {
    if (!beauftragt(g) || g.abgesagt) continue;
    const c = gigCalc(g, S()); let rest = c.bezahlt;
    for (const f of [...c.f].sort((a, b) => a.faellig.localeCompare(b.faellig))) { const offen = f.betrag - Math.max(0, Math.min(rest, f.betrag)); rest -= Math.min(rest, f.betrag); if (offen > 0) out.push({ datum: f.faellig, betrag: offen, text: `${f.label} · ${gigTitel(g)}`, gig: g }); }
  }
  return out;
}

// ===== Steuer- und SVS-Rücklage =====
function prognose(y) {
  const h = todayISO(), E = e1a(y), laufend = String(y) === h.slice(0, 4);
  let zusatz = 0;
  if (laufend) zusatz = erwarteteEingaenge().filter(e => e.datum.startsWith(String(y)) && e.datum > h).reduce((s, e) => s + e.betrag, 0);
  return { E, laufend, gewinn: E.gewinn + zusatz, zusatz };
}
function ruecklage(y) {
  const P = prognose(y), sv = werte(y, 'svs'), tf = werte(y, 'tarif'), W = sv.w;
  const gezahltSvs = svsGezahlt(y) / 100, gewinn = P.gewinn / 100;
  const bg = Math.min(W.max, Math.max(W.min, gewinn + gezahltSvs));
  const svs = bg * (W.pv + W.kv + W.sv) + W.uvMonat * 12;
  const gfb = grundfrei(P.gewinn) / 100, andere = Math.max(0, (+ST().andere || 0));
  const einkommen = Math.max(0, gewinn - gfb - Math.max(0, svs - gezahltSvs));
  const est = Math.max(0, tarifSteuer(einkommen + andere, tf.w) - tarifSteuer(andere, tf.w));
  const jetzt = new Date().getFullYear(), nVz = y < jetzt ? 4 : y > jetzt ? 0 : ['02-15', '05-15', '08-15', '11-15'].filter(d => `${y}-${d}` <= todayISO()).length;
  const vz = (+ST().vzQuartal || 0) * nVz;
  const C = x => Math.round(x * 100);
  return { P, bg: C(bg), svs: C(svs), svsGez: C(gezahltSvs), svsRest: C(Math.max(0, svs - gezahltSvs)), est: C(est), vz: C(vz), estRest: C(Math.max(0, est - vz)), gfb: C(gfb), einkommen: C(einkommen), andere: C(andere), svJahr: sv.jahr, svExakt: sv.exakt, tfJahr: tf.jahr, tfExakt: tf.exakt };
}
function ruecklageKarte(y) {
  const R = ruecklage(y), gesamt = R.svsRest + R.estRest, quote = R.P.gewinn > 0 ? Math.round((R.svs + R.est) / R.P.gewinn * 100) : 0;
  const warn = [!R.tfExakt && `Steuertarif ${y} noch nicht hinterlegt – gerechnet mit ${R.tfJahr}.`, !R.svExakt && `SVS-Werte ${y} noch nicht hinterlegt – gerechnet mit ${R.svJahr}.`].filter(Boolean);
  return `<section class="card" id="st-ruecklage"><div class="ch"><h2>Steuer- & SVS-Rücklage ${y}</h2><b class="num">${eur(gesamt)}</b></div>
    ${warn.length ? `<p class="hintbox">${warn.join(' ')}</p>` : ''}
    <div class="grid kpis"><div class="kpi"><span>Gewinn ${R.P.laufend ? 'hochgerechnet' : ''}</span><b class="num">${eur(R.P.gewinn)}</b>${R.P.zusatz ? `<small>inkl. ${eur(R.P.zusatz)} erwarteter Gig-Zahlungen</small>` : ''}</div>
    <div class="kpi"><span>SVS gesamt (geschätzt)</span><b class="num">${eur(R.svs)}</b><small>bezahlt ${eur(R.svsGez)} · noch ${eur(R.svsRest)}</small></div>
    <div class="kpi"><span>Einkommensteuer (geschätzt)</span><b class="num">${eur(R.est)}</b><small>Vorauszahlungen ${eur(R.vz)} · noch ${eur(R.estRest)}</small></div>
    <div class="kpi"><span>Zurücklegen</span><b class="num">${quote} %</b><small>vom Gewinn für SVS + Steuer</small></div></div>
    <details class="small"><summary>So wird gerechnet</summary><ul>
      <li>SVS-Beitragsgrundlage = Gewinn + bereits bezahlte SVS-Beiträge = ${eur(R.bg)} (zwischen Mindest- und Höchstbeitragsgrundlage). Pensionsversicherung 18,5 %, Krankenversicherung 6,8 %, Selbständigenvorsorge 1,53 %, Unfallversicherung 12,95 € im Monat.</li>
      <li>Einkommen = Gewinn − Grundfreibetrag (${eur(R.gfb)}) − noch offene SVS = ${eur(R.einkommen)}. Einkommensteuer nach Tarif ${R.tfJahr}${R.andere ? `, zusätzlich zu deinen anderen Einkünften (${eur(R.andere)})` : ''}. Absetzbeträge und Sonderausgaben sind nicht berücksichtigt.</li>
      <li>SVS-Beiträge werden aus Ausgaben der Kategorie „SVS-Beiträge“ erkannt. ESt-Vorauszahlungen aus den Einstellungen unten.</li></ul></details>
    <div class="f2">${fld('Andere Einkünfte im Jahr (z. B. Gehalt, steuerpflichtig, in €)', 'st.andere', { t: 'numOpt', ph: '0' })}${fld('ESt-Vorauszahlung je Quartal (€)', 'st.vzQuartal', { t: 'numOpt', ph: 'laut Bescheid' })}</div>
    <p class="small mut">Schätzung zur Orientierung – keine Steuerberatung. Die tatsächlichen Beträge stehen im Bescheid bzw. in der SVS-Vorschreibung.</p></section>`;
}

// ===== Termine =====
const letzterTag = (y, m) => `${y}-${pad(m)}-${pad(new Date(y, m, 0).getDate())}`;
function termine(von, bis) {
  const L = [], ust = UST().ab;
  for (let y = +von.slice(0, 4); y <= +bis.slice(0, 4); y++) {
    [2, 5, 8, 11].forEach((m, i) => {
      L.push({ id: `svs-${y}-${i + 1}`, datum: letzterTag(y, m), titel: `SVS-Beiträge ${i + 1}. Quartal ${y}`, text: 'Fälligkeit der Vorschreibung (Ende des 2. Quartalsmonats)', betrag: +ST().svsQuartal ? Math.round(+ST().svsQuartal * 100) : 0 });
      L.push({ id: `vz-${y}-${i + 1}`, datum: `${y}-${pad(m)}-15`, titel: `ESt-Vorauszahlung ${i + 1}. Quartal ${y}`, text: 'laut Vorauszahlungsbescheid', betrag: +ST().vzQuartal ? Math.round(+ST().vzQuartal * 100) : 0, nurMit: 'vz' });
    });
    L.push({ id: `est-${y - 1}`, datum: `${y}-06-30`, titel: `Einkommensteuererklärung ${y - 1}`, text: `Frist bei Einreichung über FinanzOnline (E 1 mit Beilage E 1a)` + (ust && ust <= `${y - 1}-12-31` ? ' · auch USt-Jahreserklärung' : '') });
    if (ust) for (let q = 1; q <= 4; q++) { if (letzterTag(y, q * 3) < ust) continue; const m = q * 3 + 2, yy = m > 12 ? y + 1 : y; L.push({ id: `uva-${y}-${q}`, datum: `${yy}-${pad(((m - 1) % 12) + 1)}-15`, titel: `Umsatzsteuer ${q}. Quartal ${y}`, text: 'Zahllast/UVA (vierteljährlich) – Zeitraum mit der Steuerberatung klären' }); }
  }
  return L.filter(t => t.datum >= von && t.datum <= bis && (t.nurMit !== 'vz' || +ST().vzQuartal > 0)).sort((a, b) => a.datum.localeCompare(b.datum));
}
function termineKarte() {
  const h = todayISO(), L = termine(addDays(h, -45), addDays(h, 365)), E = ST().erledigt;
  return `<section class="card" id="st-termine"><div class="ch"><h2>Steuer- & SVS-Termine</h2></div><div class="list">${L.map(t => `<div class="lrow${E[t.id] ? ' done' : ''}">${dateTile(t.datum)}<div class="tx"><b>${esc(t.titel)}${!E[t.id] && t.datum < h ? ' ' + chip('überfällig?', 'red') : ''}</b><span>${esc(t.text)}${t.betrag ? ' · ' + eur(t.betrag) : ''}</span></div><span class="act">${E[t.id] ? `<button class="lnk small" data-act="terminOk" data-id="${t.id}">erledigt ${fmtD(E[t.id])} ↺</button>` : `<button class="btn ghost sm" data-act="terminOk" data-id="${t.id}">Erledigt</button>`}</span></div>`).join('')}</div>
    <div class="f2">${fld('SVS-Vorschreibung je Quartal (€)', 'st.svsQuartal', { t: 'numOpt', ph: 'laut SVS-Vorschreibung' })}</div>
    <p class="small mut">Erinnerung auf der Übersicht 14 Tage vorher. Termine fallen sie auf ein Wochenende, gilt der nächste Werktag.</p></section>`;
}
ACT.terminOk = el => { const E = ST().erledigt; if (E[el.dataset.id]) delete E[el.dataset.id]; else E[el.dataset.id] = todayISO(); save(); if ($('#stInhalt')) teilNeu(); else render(); };

// ===== Kleinunternehmergrenze & USt-Umstellung =====
function kuKarte() {
  const h = todayISO(), y = +h.slice(0, 4), J = jahrWerte(D, y), V = jahrWerte(D, y - 1);
  const gebucht = erwarteteEingaenge().filter(e => e.datum.startsWith(String(y)) && e.datum > h).reduce((s, e) => s + e.betrag, 0);
  const tag = Math.max(1, tage(`${y}-01-01`, h) + 1), tempo = Math.round(J.ein / tag * (y % 4 ? 365 : 366));
  const prog = Math.max(J.ein + gebucht, tempo), pz = x => Math.min(100, Math.round(x / KU.toleranz * 100));
  const ton = prog > KU.toleranz ? 'red' : prog > KU.grenze || J.ein + gebucht > KU.grenze * 0.85 ? 'amber' : 'green';
  const U = UST(), aktiv = !!U.ab; CX.ust = U;
  return `<section class="card" id="st-ku"><div class="ch"><h2>Kleinunternehmergrenze ${y}</h2>${chip(ton === 'green' ? 'im grünen Bereich' : ton === 'amber' ? 'Grenze im Blick behalten' : 'Grenze wird voraussichtlich überschritten', ton)}</div>
    <div class="kubar"><i class="ist" style="width:${pz(J.ein)}%"></i><i class="geb" style="width:${pz(J.ein + gebucht) - pz(J.ein)}%"></i><b class="m1" style="left:${pz(KU.grenze)}%"></b><b class="m2" style="left:100%"></b></div>
    <div class="kuleg small"><span><i class="ist"></i> eingenommen ${eur(J.ein)}</span><span><i class="geb"></i> gebucht, noch offen ${eur(gebucht)}</span><span>Grenze ${eur(KU.grenze)} · Toleranz bis ${eur(KU.toleranz)}</span></div>
    <p class="small">Hochrechnung bei gleichem Tempo: <b>${eur(tempo)}</b> · Vorjahr ${y - 1}: ${eur(V.ein)}${V.ein > KU.grenze ? ` ${chip('Vorjahr über der Grenze – Befreiung heuer nicht anwendbar', 'red')}` : ''}</p>
    <p class="small mut">Maßgeblich sind die Umsätze (brutto) des Kalenderjahres. Bis 10 % Überschreitung (60.500 €) bleibt das ganze Jahr umsatzsteuerfrei; darüber sind alle Umsätze ab dem Überschreiten steuerpflichtig, und im Folgejahr gilt die Befreiung nicht mehr.</p>
    <h3>Umstellung auf Umsatzsteuer</h3>
    <div class="f2">${fld('Umsatzsteuerpflichtig für Leistungen ab', 'ust.ab', { type: 'date', hint: 'leer = Kleinunternehmer. Maßgeblich ist das Leistungsdatum (Gig-Datum).' })}${fld('Steuersatz', 'ust.satz', { type: 'select', opts: [['20', '20 % (Normalsatz)'], ['13', '13 %'], ['10', '10 %']] })}</div>
    ${aktiv ? `<p class="hintbox">Ab ${fmtD(U.ab)} zeigen Angebote, Rechnungen und Gutschriften Netto, ${U.satz} % USt und Brutto. Deine Preise in der App bleiben Bruttopreise (was der Kunde zahlt) – bestehende Gigs, Zahlungen und Belege bleiben unverändert. ${S().firma.uid ? '' : '<b>Trage in den Einstellungen deine UID-Nummer ein – sie muss auf jeder Rechnung stehen.</b>'}</p>
      <div class="row"><button class="btn ghost sm" data-act="ustTarife">Tarife um ${U.satz} % erhöhen</button><span class="small mut">damit dir netto gleich viel bleibt</span></div>${ustKarte()}` : '<p class="small mut">Solange kein Datum eingetragen ist, enthalten alle Dokumente den Kleinunternehmer-Hinweis.</p>'}</section>`;
}
function ustKarte() {
  const y = +todayISO().slice(0, 4), Q = [];
  for (let q = 1; q <= 4; q++) {
    let ust = 0, vst = 0;
    for (let m = q * 3 - 2; m <= q * 3; m++) { const M = monatWerte(D, y, m); for (const z of M.eing) ust += ustTeil(z.betrag, ustSatz(S(), z.gig ? z.gig.datum : z.datum)); for (const a of M.aus) if (a.vst && !a.rateNr) vst += a.vst; }
    Q.push({ q, ust, vst });
  }
  return `<table class="tbl"><thead><tr><th>Quartal ${y}</th><th class="r">USt aus Einnahmen</th><th class="r">Vorsteuer</th><th class="r">Zahllast</th></tr></thead><tbody>${Q.map(x => `<tr><td>${x.q}. Quartal</td><td class="r num">${eur(x.ust)}</td><td class="r num">${eur(x.vst)}</td><td class="r num"><b>${eur(x.ust - x.vst)}</b></td></tr>`).join('')}</tbody></table>
    <p class="small mut">Nach vereinnahmten Entgelten gerechnet. Vorsteuer trägst du beim Beleg ein (Feld „Vorsteuer“). Ob du die USt nach vereinbarten oder vereinnahmten Entgelten abführst, mit der Steuerberatung klären.</p>`;
}
ACT.ustTarife = async () => {
  const sat = +UST().satz || 20, T = S().tarife;
  if (!(await frage('Tarife erhöhen?', `Alle Stundensätze (${Object.values(T).map(t => esc(t.label)).join(', ')}) werden um ${sat} % erhöht und auf ganze Euro gerundet. Bereits verschickte Angebote bleiben unverändert.`, 'Erhöhen'))) return;
  for (const t of Object.values(T)) for (const k of ['std', 'vor', 'verl']) if (+t[k]) t[k] = Math.round(+t[k] * (100 + sat) / 100);
  save(); toast('Tarife erhöht.'); teilNeu();
};
HOOKS.ust = (p, v) => { if (p === 'ust.satz') UST().satz = +v; };
HOOKS.st = () => {};
// Nach Eingaben neu rechnen (verzögert, damit ein gleichzeitiger Klick auf einen Knopf nicht verloren geht)
let tNeu = 0; document.addEventListener('change', e => { if (e.target.closest && e.target.closest('#stInhalt [data-b]')) { clearTimeout(tNeu); tNeu = setTimeout(teilNeu, 250); } });

// ===== Liquiditätsvorschau =====
function liquiditaet(n) {
  const h = todayISO(), y0 = +h.slice(0, 4), m0 = +h.slice(5, 7), mon = [];
  for (let i = 0; i < n; i++) { const d = new Date(y0, m0 - 1 + i, 1); mon.push({ key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`, y: d.getFullYear(), m: d.getMonth() + 1, ein: [], aus: [] }); }
  const ende = letzterTag(mon[n - 1].y, mon[n - 1].m), slot = d => (d <= h ? mon[0] : mon.find(x => d.startsWith(x.key)));
  for (const e of erwarteteEingaenge()) { const s = e.datum <= ende && slot(e.datum); if (s) s.ein.push({ ...e, ueber: e.datum < h }); }
  for (const a of D.ausgaben) {
    if (istRaten(a)) { for (const p of ratenPlan(a).plan) if (p.offen > 0 && p.faellig <= ende) { const s = slot(p.faellig); if (s) s.aus.push({ datum: p.faellig, betrag: p.offen, text: `${a.lieferant} Rate ${p.nr}` }); } continue; }
    const rest = a.betrag - ausBezahlt(a); if (a.typ === 'gutschrift' || rest <= 0 || a.status === 'bezahlt') continue;
    const d = a.faellig || addDays(a.belegDatum || h, 14); if (d <= ende) { const s = slot(d); if (s) s.aus.push({ datum: d, betrag: rest, text: `${a.lieferant || 'Beleg'} ${a.belegNr}`, ueber: d < h }); }
  }
  for (const b of (S().abos || []).filter(b => b.aktiv && b.betrag)) for (const x of mon) { if (D.ausgaben.some(a => a.abo === `${b.id}:${x.key}`)) continue; const d = `${x.key}-${pad(Math.min(+b.tag || 1, 28))}`; if (d >= h.slice(0, 8) + '01') x.aus.push({ datum: d, betrag: b.betrag, text: `${b.lieferant} (Abo)` }); }
  const R = ruecklage(y0), svsQ = +ST().svsQuartal ? Math.round(+ST().svsQuartal * 100) : Math.round(R.svs / 4);
  for (const t of termine(h, ende)) { if (ST().erledigt[t.id]) continue; const s = slot(t.datum); if (!s) continue; if (t.id.startsWith('svs')) s.aus.push({ datum: t.datum, betrag: svsQ, text: t.titel + (+ST().svsQuartal ? '' : ' (geschätzt)') }); if (t.id.startsWith('vz') && t.betrag) s.aus.push({ datum: t.datum, betrag: t.betrag, text: t.titel }); }
  const konto = +ST().konto ? Math.round(+ST().konto * 100) : 0; let stand = kassaStand(D, h) + konto; const start = stand;
  for (const x of mon) { x.sE = x.ein.reduce((s, e) => s + e.betrag, 0); x.sA = x.aus.reduce((s, e) => s + e.betrag, 0); stand += x.sE - x.sA; x.stand = stand; }
  return { mon, start, konto };
}
function liqKarte() {
  const L = liquiditaet(monateSel), CXst = ST();
  return `<section class="card scroll" id="st-liq"><div class="ch"><h2>Liquiditätsvorschau</h2><div class="seg sm">${[3, 6].map(n => `<button class="${n === monateSel ? 'on' : ''}" data-act="liqMonate" data-n="${n}">${n} Monate</button>`).join('')}</div></div>
    <p class="small">Startwert heute: <b>${eur(L.start)}</b> = Kassa ${eur(L.start - L.konto)}${L.konto ? ` + Konto ${eur(L.konto)}${CXst.kontoDatum ? ` (Stand ${fmtD(CXst.kontoDatum)})` : ''}` : ' (Kontostand unten eintragen)'}</p>
    <table class="tbl"><thead><tr><th>Monat</th><th class="r">erwartete Eingänge</th><th class="r">fällige Ausgaben</th><th class="r">Stand Monatsende</th></tr></thead><tbody>${L.mon.map(x => `<tr><td><details><summary><b>${MONATE[x.m - 1]} ${x.y}</b></summary><ul class="liqd">${[...x.ein.map(e => ({ ...e, plus: true })), ...x.aus].sort((a, b) => a.datum.localeCompare(b.datum)).map(e => `<li><span>${fmtD(e.datum)} · ${esc(e.text)}${e.ueber ? ' ' + chip('überfällig', 'amber') : ''}</span><b class="${e.plus ? 'pos' : 'neg'}">${e.plus ? '+' : '−'}${eur(e.betrag)}</b></li>`).join('') || '<li class="mut">nichts geplant</li>'}</ul></details></td><td class="r num pos">${eur(x.sE)}</td><td class="r num neg">${eur(x.sA)}</td><td class="r num"><b class="${x.stand < 0 ? 'neg' : ''}">${eur(x.stand)}</b></td></tr>`).join('')}</tbody></table>
    <div class="f2">${fld('Kontostand Geschäftskonto (€)', 'st.konto', { t: 'numOpt', ph: 'optional' })}${fld('Stand vom', 'st.kontoDatum', { type: 'date' })}</div>
    <p class="small mut">Eingänge: offene Anzahlungen und Restzahlungen beauftragter Gigs. Ausgaben: offene Lieferantenrechnungen (fällig 14 Tage nach Belegdatum), Raten, Abos, SVS (Vorschreibung bzw. geschätzt) und ESt-Vorauszahlungen. Überfälliges steht im aktuellen Monat.</p></section>`;
}
ACT.liqMonate = el => { monateSel = +el.dataset.n; teilNeu(); };

// ===== Ansicht =====
function inhalt() {
  CX.st = ST(); CX.ust = UST();
  const y = jahrSel;
  return `${ruecklageKarte(y)}${termineKarte()}${kuKarte()}${liqKarte()}${e1aKarte(y)}`;
}
function teilNeu() { const el = $('#stInhalt'); if (el) { const sy = window.scrollY; el.innerHTML = inhalt(); window.scrollTo(0, sy); } }
VIEWS.steuer = () => {
  const y0 = new Date().getFullYear();
  return `<section class="hero"><div><p class="eyebrow"><a href="#auswertung">Auswertung</a></p><h1>Steuer & SVS</h1></div><div class="row"><select id="stJahr">${[y0 + 1, y0, y0 - 1, y0 - 2].map(j => `<option${j === jahrSel ? ' selected' : ''}>${j}</option>`).join('')}</select><a class="btn ghost" href="#kennzahlen">Kennzahlen</a></div></section>
    <nav class="secnav">${[['st-ruecklage', 'Rücklage'], ['st-termine', 'Termine'], ['st-ku', 'Kleinunternehmer & USt'], ['st-liq', 'Liquidität'], ['st-e1a', 'E1a']].map(([id, l]) => `<button data-act="stZu" data-id="${id}">${l}</button>`).join('')}</nav>
    <div id="stInhalt">${inhalt()}</div>`;
};
ACT.stZu = el => { const t = document.getElementById(el.dataset.id); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
document.addEventListener('change', e => { if (e.target && e.target.id === 'stJahr') { jahrSel = +e.target.value; teilNeu(); } });

// ===== Beleg: Vorsteuer (nur wenn USt-pflichtig) =====
EXT.belegFelderL = EXT.belegFelderL || [];
EXT.belegFelder = a => EXT.belegFelderL.map(f => f(a)).join('');
EXT.belegFelderL.push(a => ustSatz(S(), a.belegDatum) && a.typ !== 'gutschrift' ? fld('Vorsteuer (im Beleg ausgewiesene USt)', 'a.vst', { t: 'cent', pre: '€', hint: a.betrag ? `bei 20 %: ${eur(ustTeil(a.betrag, 20))} · bei 10 %: ${eur(ustTeil(a.betrag, 10))}` : '' }) : '');

// ===== Übersicht: Termine & Grenze =====
function startTodos() {
  const h = todayISO(), out = [], E = ST().erledigt;
  for (const t of termine(addDays(h, -30), addDays(h, 14))) if (!E[t.id]) out.push(`<div class="todoRow${t.datum < h ? ' warn' : ''}">${dateTile(t.datum)}<div class="tx"><b>${esc(t.titel)}</b><span>${esc(t.text)}${t.betrag ? ' · ' + eur(t.betrag) : ''}</span></div><span class="act"><a class="lnk" href="#steuer">Details</a> · <button class="lnk" data-act="terminOk" data-id="${t.id}">erledigt</button></span></div>`);
  const y = +h.slice(0, 4), J = jahrWerte(D, y), geb = erwarteteEingaenge().filter(e => e.datum.startsWith(String(y)) && e.datum > h).reduce((s, e) => s + e.betrag, 0);
  if (!UST().ab && J.ein + geb > KU.grenze * 0.85) out.push(`<a class="todoRow warn" href="#steuer">${dateTile(h)}<div class="tx"><b>Kleinunternehmergrenze: ${Math.round((J.ein + geb) / KU.grenze * 100)} %</b><span>eingenommen ${eur(J.ein)} + gebucht ${eur(geb)} von ${eur(KU.grenze)}</span></div><span class="act">Prüfen →</span></a>`);
  return out.length ? `<section class="todo">${out.join('')}</section>` : '';
}
(EXT.startTodos = EXT.startTodos || []).push(startTodos);

export { erwarteteEingaenge, liquiditaet, ruecklage, tarifSteuer, termine, WERTE };
