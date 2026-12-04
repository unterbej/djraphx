// DJ RaphX Buchhaltung – Locations, Technik-Check, Packliste mit Rückkontrolle, Equipment-Vermietung & Reservierungen
import { $, D, esc, toast } from './base.js';
import {
  addDays, beauftragt, eur, fmtD, fmtNum, nowTS, pad, todayISO, uid, vermWerte, vormerkungAktiv
} from './core.js';
import {
  ACT, AFTER, CX, EXT, HOOKS, UI, VIEWS, chip, closeModal, dateTile, fld, frage, gigTitel, go, ico, log, modal, money,
  render, renderGig, renderGigLive, rerenderCurrent, save
} from './ui.js';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
// Technik, die vor Ort vorhanden sein kann bzw. pro Gig gebraucht wird
const TECH = [['pa', 'Tonanlage / PA'], ['funkmikro', 'Funkmikrofon (Reden)'], ['licht', 'Lichtanlage'], ['monitor', 'DJ-Monitor'], ['djpult', 'DJ-Tisch / Podest']];
const TECH_L = Object.fromEntries(TECH);
const SHOW_RE = { pa: /(ton|\bpa\b|beschallung|lautsprecher|boxen)/i, funkmikro: /mikro/i, licht: /licht/i, monitor: /monitor/i, djpult: /(bühne|podest|dj-?tisch)/i };
const GRUPPEN = [['basis', 'Immer dabei'], ...TECH];
const GRUPPE_L = Object.fromEntries(GRUPPEN);
const KAT_GRUPPE = { 'DJ-Controller / Mixer': 'basis', 'Computer / Laptop': 'basis', 'Kabel & Zubehör': 'basis', 'Case / Transport': 'basis', 'Lautsprecher / PA': 'pa', 'Licht': 'licht', 'Mikrofon': 'funkmikro' };
const MIT_REDEN = ['hochzeit', 'firmenfeier', 'geburtstag', 'maturaball'];

const locs = () => (D.locations = D.locations || []);
const verms = () => (D.vermietungen = D.vermietungen || []);
const zubehoer = () => (D.settings.zubehoer = D.settings.zubehoer || []);
const locationVon = g => g && g.locationId ? locs().find(l => l.id === g.locationId) : null;
const aktiveAnlagen = () => D.anlagen.filter(a => !(a.entnahme && a.entnahme.datum));
const anlageGruppe = an => an.packGruppe && an.packGruppe !== 'auto' ? an.packGruppe : KAT_GRUPPE[an.kategorie] || 'nie';
function bedarfVon(g) {
  if (!g.bedarf) return { pa: true, funkmikro: MIT_REDEN.includes(g.art), licht: true, monitor: false, djpult: true };
  return g.bedarf;
}

// ===== Technik-Check: was ist vor Ort, was bringt die Showtechnik-Firma, was kommt auf die Packliste =====
function techCheck(g) {
  const loc = locationVon(g), b = bedarfVon(g), vo = g.vorOrt || {};
  return TECH.map(([k, label]) => {
    const vorhanden = !!(loc && loc.technik && loc.technik[k]), conf = vorhanden ? vo[k] || '' : '';
    const show = !!(g.show && g.show.aktiv && SHOW_RE[k].test(g.show.beschreibung || ''));
    const quelle = !b[k] ? 'aus' : vorhanden && conf === 'ja' ? 'location' : show ? 'show' : 'eigen';
    return { k, label, bedarf: !!b[k], vorhanden, conf, show, quelle, offen: b[k] && vorhanden && !conf && !show };
  });
}
function packItems(g) {
  const tc = techCheck(g), gruppen = ['basis', ...tc.filter(t => t.quelle === 'eigen').map(t => t.k)], items = [];
  const vermietet = vermietetAm(g.datum);
  for (const gr of gruppen) {
    const an = aktiveAnlagen().filter(a => anlageGruppe(a) === gr).sort((a, b) => (a.bezeichnung || '').localeCompare(b.bezeichnung || ''));
    const gz = zubehoer().filter(z => (z.gruppe || 'basis') === gr && (z.text || '').trim());
    for (const a of an) {
      const v = vermietet.get(a.id);
      items.push({ key: 'an:' + a.id, gruppe: gr, text: a.bezeichnung || 'Gerät', sub: a.kategorie, anlage: a.id, warn: v ? `am ${fmtD(g.datum)} vermietet an ${v.kunde || 'Mieter'}` : '' });
      for (const z of a.zubehoer || []) if ((z.text || '').trim()) items.push({ key: `zu:${a.id}:${z.id}`, gruppe: gr, text: z.text, zub: true });
    }
    for (const z of gz) items.push({ key: 'gz:' + z.id, gruppe: gr, text: z.text, zub: true });
    if (gr !== 'basis' && !an.length && !gz.length) items.push({ key: 'need:' + gr, gruppe: gr, text: `${GRUPPE_L[gr]} – nicht im Anlagenverzeichnis`, warn: 'ausleihen oder mieten' });
  }
  for (const x of (g.pack && g.pack.extra) || []) items.push({ key: 'x:' + x.id, gruppe: 'extra', text: x.text, extra: x.id });
  return items;
}
const packState = g => (g.pack = g.pack || { ein: {}, zurueck: {}, extra: [], modus: 'packen' });

function technikKarte(g) { return `<section class="card" id="sec-technik">${technikInhalt(g)}</section>`; }
function technikInhalt(g) {
  const loc = locationVon(g), tc = techCheck(g), P = packState(g), items = packItems(g);
  const ein = items.filter(i => P.ein[i.key]), zur = ein.filter(i => P.zurueck[i.key]), fehlt = ein.filter(i => !P.zurueck[i.key]);
  const qChip = t => ({ aus: chip('nicht gebraucht', 'mut'), location: chip('vor Ort', 'green'), show: chip('Showtechnik-Firma', 'violet'), eigen: chip(t.offen ? 'mitbringen – vor Ort bestätigen?' : 'mitbringen', t.offen ? 'amber' : 'blue') }[t.quelle]);
  const pa = tc.find(t => t.k === 'pa');
  const hinweise = [];
  if (g.technik && pa.quelle === 'location') hinweise.push('Eigene DJ-Technik ist im Angebot gebucht, die Tonanlage vor Ort wird aber genutzt – Preis prüfen.');
  if (!g.technik && pa.quelle === 'eigen' && pa.bedarf) hinweise.push('Die Tonanlage kommt von dir, eigene DJ-Technik ist im Angebot aber nicht gebucht.');
  const modus = P.modus === 'abbau' ? 'abbau' : 'packen';
  const liste = modus === 'packen' ? items : ein;
  const gruppiert = [...GRUPPEN, ['extra', 'Weitere Teile']].map(([k, l]) => [l, liste.filter(i => i.gruppe === k)]).filter(([, xs]) => xs.length);
  const row = i => {
    const on = modus === 'packen' ? !!P.ein[i.key] : !!P.zurueck[i.key];
    const miss = modus === 'abbau' && !on;
    return `<label class="pk${i.zub ? ' sub' : ''}${miss ? ' miss' : ''}"><input type="checkbox" data-act="packHaken" data-k="${esc(i.key)}"${on ? ' checked' : ''}><span>${esc(i.text)}${i.sub ? ` <small class="mut">${esc(i.sub)}</small>` : ''}${i.warn ? ` <small class="warnc">${esc(i.warn)}</small>` : ''}</span>${i.extra && modus === 'packen' ? `<button class="ib" data-act="packExtraDel" data-id="${i.extra}" aria-label="Entfernen">${ico('x')}</button>` : ''}</label>`;
  };
  return `<div class="ch"><h2>Technik & Packliste</h2>${loc ? chip(loc.name, '') : ''}</div>
    ${loc ? `<p class="small">${[loc.sperrstunde && 'Sperrstunde ' + loc.sperrstunde, loc.lautstaerke && 'Lautstärke: ' + loc.lautstaerke, loc.ladezone && 'Ladezone: ' + loc.ladezone, loc.strom && 'Strom: ' + loc.strom].filter(Boolean).map(esc).join(' · ') || '<span class="mut">Keine Angaben zur Location.</span>'} <button class="lnk" data-act="locOpen" data-id="${loc.id}">Location öffnen</button></p>${loc.technikNotiz ? `<p class="small mut">Vor Ort: ${esc(loc.technikNotiz)}</p>` : ''}` : '<p class="small mut">Keine Location aus der Datenbank verknüpft – welche Technik vor Ort ist, ist unbekannt. Location oben unter „Eckdaten“ auswählen.</p>'}
    <h3>Technik-Check</h3>
    <table class="tbl tcheck"><tbody>${tc.map(t => `<tr><td><label class="tog"><input type="checkbox" data-act="bedarfTog" data-k="${t.k}"${t.bedarf ? ' checked' : ''}><span></span>${esc(t.label)}</label></td>
      <td>${t.vorhanden ? `<div class="seg sm"><button class="${t.conf === 'ja' ? 'on' : ''}" data-act="vorOrt" data-k="${t.k}" data-v="ja">vor Ort nutzen</button><button class="${t.conf === 'nein' ? 'on' : ''}" data-act="vorOrt" data-k="${t.k}" data-v="nein">nicht nutzbar</button></div>` : `<span class="small mut">${loc ? 'nicht vor Ort' : '–'}</span>`}</td>
      <td class="r">${qChip(t)}</td></tr>`).join('')}</tbody></table>
    ${hinweise.map(h => `<p class="hintbox warn">${esc(h)}</p>`).join('')}
    <div class="ch" style="margin-top:14px"><h3 style="margin:0">Packliste</h3><div class="seg sm"><button class="${modus === 'packen' ? 'on' : ''}" data-act="packModus" data-v="packen">Einpacken</button><button class="${modus === 'abbau' ? 'on' : ''}" data-act="packModus" data-v="abbau">Rückkontrolle beim Abbau</button></div></div>
    <p class="small ${modus === 'abbau' && ein.length && !fehlt.length ? 'okc' : 'mut'}">${modus === 'packen' ? `${ein.length} von ${items.length} Teilen eingepackt` : !ein.length ? 'Noch nichts als eingepackt abgehakt – die Rückkontrolle zeigt nur Teile, die beim Einpacken abgehakt wurden.' : fehlt.length ? `${zur.length} von ${ein.length} mitgebrachten Teilen wieder eingeladen` : `Alle ${ein.length} mitgebrachten Teile sind wieder eingeladen ✓`}</p>
    ${modus === 'abbau' && fehlt.length ? `<p class="hintbox bad"><b>Fehlt noch:</b> ${fehlt.map(i => esc(i.text)).join(', ')}</p>` : ''}
    <div class="plist">${gruppiert.map(([l, xs]) => `<div class="pgroup"><h4>${esc(l)}</h4>${xs.map(row).join('')}</div>`).join('') || '<p class="small mut">Keine Teile. Lege Geräte im Anlagenverzeichnis an oder ergänze Zubehör unter Technik → Zubehör.</p>'}</div>
    ${modus === 'packen' ? `<div class="row packneu"><input id="packNeu" placeholder="Weiteres Teil, z. B. Verlängerungskabel 25 m" aria-label="Weiteres Teil"><button class="btn ghost sm" data-act="packExtra">+ Hinzufügen</button></div>` : ''}
    <div class="row">${modus === 'packen' ? '<button class="btn ghost sm" data-act="packAlle">Alle abhaken</button>' : '<button class="btn ghost sm" data-act="packAlleZurueck">Alle wieder eingeladen</button>'}<button class="btn ghost sm" data-act="packReset">Zurücksetzen</button></div>`;
}
const neuZeichnen = () => { const g = CX.g, el = $('#sec-technik'); if (g && el) el.innerHTML = technikInhalt(g); };
ACT.packHaken = el => { const g = CX.g, P = packState(g), k = el.dataset.k; const m = P.modus === 'abbau' ? P.zurueck : P.ein; if (el.checked) m[k] = true; else delete m[k]; if (P.modus !== 'abbau' && !el.checked) delete P.zurueck[k]; save(); neuZeichnen(); };
ACT.packModus = el => { const g = CX.g; packState(g).modus = el.dataset.v; save(); neuZeichnen(); };
ACT.packAlle = () => { const g = CX.g, P = packState(g); for (const i of packItems(g)) P.ein[i.key] = true; log(g, 'Packliste: alles eingepackt'); save(); neuZeichnen(); };
ACT.packAlleZurueck = () => { const g = CX.g, P = packState(g); for (const k of Object.keys(P.ein)) P.zurueck[k] = true; log(g, 'Rückkontrolle: alles wieder eingeladen'); save(); neuZeichnen(); };
ACT.packReset = async () => { if (!(await frage('Packliste zurücksetzen?', 'Alle Haken beim Einpacken und bei der Rückkontrolle werden entfernt. Eigene Zusatzteile bleiben.', 'Zurücksetzen'))) return; const P = packState(CX.g); P.ein = {}; P.zurueck = {}; P.modus = 'packen'; save(); neuZeichnen(); };
ACT.packExtra = () => { const i = $('#packNeu'), t = i && i.value.trim(); if (!t) return; packState(CX.g).extra.push({ id: uid(), text: t }); save(); neuZeichnen(); const n = $('#packNeu'); if (n) n.focus(); };
ACT.packExtraDel = el => { const P = packState(CX.g); P.extra = P.extra.filter(x => x.id !== el.dataset.id); delete P.ein['x:' + el.dataset.id]; delete P.zurueck['x:' + el.dataset.id]; save(); neuZeichnen(); };
ACT.bedarfTog = el => { const g = CX.g; g.bedarf = { ...bedarfVon(g), [el.dataset.k]: el.checked }; save(); neuZeichnen(); };
ACT.vorOrt = el => { const g = CX.g, k = el.dataset.k; g.vorOrt = g.vorOrt || {}; g.vorOrt[k] = g.vorOrt[k] === el.dataset.v ? '' : el.dataset.v; log(g, `Technik vor Ort – ${TECH_L[k]}: ${g.vorOrt[k] === 'ja' ? 'wird genutzt' : g.vorOrt[k] === 'nein' ? 'nicht nutzbar' : 'offen'}`); save(); neuZeichnen(); };
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'packNeu') { e.preventDefault(); ACT.packExtra(); } });

// ===== Location im Gig =====
function locationFeld(g) {
  const loc = locationVon(g);
  const opts = [['', '— freie Eingabe —'], ...locs().slice().sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(l => [l.id, l.name || '(ohne Name)'])];
  return `<div class="f2">${fld('Location aus der Datenbank', 'g.locationId', { type: 'select', opts })}<div class="fld"><span>&nbsp;</span>${loc ? `<button class="btn ghost sm" data-act="locOpen" data-id="${loc.id}">${ico('edit')} Location-Daten</button>` : `<button class="btn ghost sm" data-act="locAusGig">+ Als Location speichern</button>`}</div></div>
    <div class="f2">${fld('Location', 'g.location.name', { ph: 'z. B. Schloss Velden' })}${fld('Adresse', 'g.location.adresse')}</div>
    ${loc ? `<p class="small mut locinfo">${[loc.entfernung ? `${fmtNum(Math.round(loc.entfernung * 100), 0)} km einfach` : '', loc.fahrzeit, loc.sperrstunde && 'Sperrstunde ' + loc.sperrstunde, loc.lautstaerke && 'Lautstärke ' + loc.lautstaerke, (loc.kontakte || []).filter(k => k.name).map(k => k.name + (k.telefon ? ' ' + k.telefon : '')).join(', ')].filter(Boolean).map(esc).join(' · ')}</p>` : ''}`;
}
const altG = HOOKS.g;
HOOKS.g = (p, v, e) => {
  if (p === 'g.locationId') {
    const g = CX.g, loc = locationVon(g);
    if (loc) {
      g.location = { name: loc.name || '', adresse: loc.adresse || '' }; g.vorOrt = {};
      if (!g.km && loc.entfernung) { g.km = Math.round(loc.entfernung * 2); toast(`Fahrtkosten: ${g.km} km (Hin- und Rückfahrt) übernommen.`); }
      log(g, `Location verknüpft: ${loc.name}`);
    }
    return renderGig(true);
  }
  return altG(p, v, e);
};
ACT.locAusGig = () => {
  const g = CX.g; if (!(g.location.name || '').trim()) return toast('Bitte zuerst den Namen der Location eintragen.', 'err');
  const l = neueLocation({ name: g.location.name.trim(), adresse: g.location.adresse || '', entfernung: g.km ? Math.round(g.km / 2) : '' });
  g.locationId = l.id; save(); renderGig(true); locModal(l);
};

// ===== Location-Datenbank =====
function neueLocation(o = {}) {
  const l = { id: uid(), name: '', adresse: '', entfernung: '', fahrzeit: '', anfahrt: '', strom: '', ladezone: '', lautstaerke: '', sperrstunde: '', kontakte: [], technik: {}, technikNotiz: '', notizen: '', created: nowTS(), ...o };
  locs().push(l); return l;
}
function locModal(l) {
  CX.lo = l;
  const gigs = D.gigs.filter(g => g.locationId === l.id).sort((a, b) => (b.datum || '').localeCompare(a.datum || ''));
  modal(`<h2>${esc(l.name || 'Neue Location')}</h2>
    <div class="f2">${fld('Name', 'lo.name', { ph: 'z. B. Schloss Velden' })}${fld('Adresse', 'lo.adresse')}</div>
    <div class="f3">${fld('Entfernung (km, einfach)', 'lo.entfernung', { t: 'numOpt' })}${fld('Fahrzeit', 'lo.fahrzeit', { ph: 'z. B. 45 Min.' })}${fld('Sperrstunde', 'lo.sperrstunde', { type: 'time' })}</div>
    ${fld('Anfahrt', 'lo.anfahrt', { type: 'area', rows: 2, ph: 'z. B. Zufahrt über Hintereingang, Schranken-Code bei Rezeption' })}
    <div class="f2">${fld('Ladezone', 'lo.ladezone', { ph: 'z. B. direkt vor dem Saal, 10 m' })}${fld('Lautstärkelimit', 'lo.lautstaerke', { ph: 'z. B. 95 dB(A), ab 22 Uhr leiser' })}</div>
    ${fld('Stromanschlüsse', 'lo.strom', { type: 'area', rows: 2, ph: 'z. B. 2× Schuko hinter der Bühne, eigener Stromkreis, Starkstrom 16 A' })}
    <h3>Technik vor Ort</h3><div class="techgrid">${TECH.map(([k, lbl]) => fld(lbl, 'lo.technik.' + k, { type: 'bool' })).join('')}</div>
    ${fld('Details zur Technik', 'lo.technikNotiz', { ph: 'z. B. Mischpult Yamaha MG10, 2 freie XLR-Eingänge' })}
    <h3>Ansprechpersonen</h3><div id="loKont">${kontakteHtml(l)}</div>
    ${fld('Notizen', 'lo.notizen', { type: 'area', rows: 3 })}
    ${gigs.length ? `<h3>Gigs an dieser Location</h3><div class="list">${gigs.map(g => `<a class="lrow" href="#gig-${g.id}">${dateTile(g.datum)}<div class="tx"><b>${esc(gigTitel(g))}</b></div><span></span></a>`).join('')}</div>` : ''}
    <div class="row end"><button class="btn ghost danger sm" data-act="locDel">Location löschen</button><button class="btn grad" data-act="mclose">Fertig</button></div>`, { wide: true, onclose: () => locZu(l) });
}
const kontakteHtml = l => `${(l.kontakte || []).map((k, i) => `<div class="f4">${fld('Name', `lo.kontakte.${i}.name`)}${fld('Rolle', `lo.kontakte.${i}.rolle`, { ph: 'z. B. Haustechnik' })}${fld('Telefon', `lo.kontakte.${i}.telefon`, { type: 'tel' })}<button class="ib" data-act="locKontDel" data-i="${i}" aria-label="Entfernen">${ico('x')}</button></div>`).join('')}<button class="btn ghost sm" data-act="locKontAdd">+ Ansprechperson</button>`;
HOOKS.lo = () => {};
ACT.locKontAdd = () => { const l = CX.lo; (l.kontakte = l.kontakte || []).push({ name: '', rolle: '', telefon: '', email: '' }); $('#loKont').innerHTML = kontakteHtml(l); };
ACT.locKontDel = el => { const l = CX.lo; l.kontakte.splice(+el.dataset.i, 1); $('#loKont').innerHTML = kontakteHtml(l); };
function locZu(l) {
  if (!l.name && !l.adresse && !D.gigs.some(g => g.locationId === l.id)) D.locations = locs().filter(x => x !== l);
  // Name/Adresse in verknüpfte, noch nicht abgerechnete Gigs übernehmen
  for (const g of D.gigs) if (g.locationId === l.id && !(g.rechnung && g.rechnung.status === 'freigegeben')) g.location = { name: l.name || '', adresse: l.adresse || '' };
  save();
  if (location.hash.startsWith('#gig-') || location.hash === '#technik') rerenderCurrent();
}
ACT.locOpen = el => { const l = locs().find(x => x.id === el.dataset.id); if (l) locModal(l); };
ACT.locNeu = () => locModal(neueLocation());
ACT.locDel = async () => {
  const l = CX.lo, n = D.gigs.filter(g => g.locationId === l.id).length;
  if (!(await frage('Location löschen?', `${esc(l.name || 'Die Location')} wird aus der Datenbank entfernt.${n ? ` ${n} Gig${n > 1 ? 's behalten' : ' behält'} Name und Adresse.` : ''}`, 'Löschen', { danger: true }))) return;
  for (const g of D.gigs) if (g.locationId === l.id) g.locationId = '';
  D.locations = locs().filter(x => x !== l); const w = $('#modalRoot').lastElementChild; if (w) w._onclose = null; closeModal(); save(); rerenderCurrent();
};

// ===== Anlagen: Packliste & Zubehör =====
function anlageFelder(an) {
  const auto = GRUPPE_L[KAT_GRUPPE[an.kategorie]] || 'nicht auf der Packliste';
  return `<h3>Packliste</h3>${fld('Kommt auf die Packliste', 'an.packGruppe', { type: 'select', opts: [['auto', `Automatisch nach Kategorie (${auto})`], ['basis', 'Immer mitnehmen'], ...TECH.map(([k, l]) => [k, 'Wenn eigene ' + l.replace(/ \(.*\)/, '') + ' gebraucht wird']), ['nie', 'Nicht auf der Packliste']] })}
    <p class="small mut">Zubehör wird auf der Packliste einzeln abgehakt – z. B. Empfänger, Netzteil, Adapter, Kabel.</p>
    <div id="anlZub">${zubHtml(an)}</div>`;
}
const zubHtml = an => `${(an.zubehoer || []).map((z, i) => `<div class="f2 zub">${fld('Zubehör', `an.zubehoer.${i}.text`, { ph: 'z. B. Empfänger, Netzteil, XLR-Kabel 5 m' })}<button class="ib" data-act="anZubDel" data-i="${i}" aria-label="Entfernen">${ico('x')}</button></div>`).join('')}<button class="btn ghost sm" data-act="anZubAdd">+ Zubehör</button>`;
ACT.anZubAdd = () => { const an = CX.an; (an.zubehoer = an.zubehoer || []).push({ id: uid(), text: '' }); $('#anlZub').innerHTML = zubHtml(an); const f = $(`#f_an_zubehoer_${an.zubehoer.length - 1}_text`); if (f) f.focus(); };
ACT.anZubDel = el => { const an = CX.an; an.zubehoer.splice(+el.dataset.i, 1); $('#anlZub').innerHTML = zubHtml(an); save(); };

// ===== Vermietung =====
function vermStatus(v, h = todayISO()) {
  if (v.rueckgabe) return { label: 'zurück', ton: 'green' };
  if (v.ausgabe) return v.bis < h ? { label: 'Rückgabe überfällig', ton: 'red' } : { label: 'ausgegeben', ton: 'violet' };
  return v.von < h ? { label: 'nicht abgeholt', ton: 'amber' } : { label: 'reserviert', ton: 'blue' };
}
// Geräte, die an einem Tag vermietet sind: Map anlageId → Vermietung
function vermietetAm(datum) {
  const m = new Map(); if (!ISO.test(datum || '')) return m;
  for (const v of verms()) if (!v.rueckgabe && v.von <= datum && datum <= (v.bis || v.von)) for (const id of v.geraete || []) m.set(id, v);
  return m;
}
// Reservierungen eines Geräts: Gigs (Packliste mit eigenem Equipment) und Vermietungen
function gigReserviert(g) { return !g.abgesagt && !g.datumOffen && ISO.test(g.datum || '') && (beauftragt(g) || vormerkungAktiv(g)); }
function reservierungen(von, bis) {
  const r = new Map(), add = (id, x) => { if (!r.has(id)) r.set(id, []); r.get(id).push(x); };
  for (const g of D.gigs) if (gigReserviert(g) && g.datum >= von && g.datum <= bis) for (const i of packItems(g)) if (i.anlage) add(i.anlage, { typ: 'gig', von: g.datum, bis: g.datum, text: gigTitel(g), href: '#gig-' + g.id });
  for (const v of verms()) if (!v.rueckgabe && (v.bis || v.von) >= von && v.von <= bis) for (const id of v.geraete || []) add(id, { typ: 'verm', von: v.von, bis: v.bis || v.von, text: 'Vermietung ' + (v.kunde || ''), href: '#verm-' + v.id, id: v.id });
  for (const xs of r.values()) { xs.sort((a, b) => a.von.localeCompare(b.von)); xs.forEach((x, i) => { x.konflikt = xs.some((y, j) => j !== i && y.von <= x.bis && x.von <= y.bis); }); }
  return r;
}
function neueVermietung() {
  const y = todayISO().slice(0, 4), n = Math.max(0, ...verms().map(v => { const m = /^VM-(\d{4})-(\d+)$/.exec(v.nummer || ''); return m && m[1] === y ? +m[2] : 0; })) + 1;
  const v = { id: uid(), nummer: `VM-${y}-${String(n).padStart(3, '0')}`, kunde: '', kontakt: '', von: todayISO(), bis: addDays(todayISO(), 1), geraete: [], geraeteText: '', preis: 0, kaution: { betrag: 0, erhalten: '', art: 'bar', zurueck: '', einbehalten: 0, gebucht: false }, zahlungen: [], ausgabe: '', rueckgabe: '', rueckNotiz: '', notiz: '', created: nowTS() };
  verms().push(v); return v;
}
function vermModal(v) {
  CX.vm = v; CX.vz = { datum: todayISO(), betrag: Math.max(0, vermWerte(v).offen), art: 'bar', notiz: '' };
  modal(`<h2>Vermietung ${esc(v.nummer || '')}</h2>
    <div class="f2">${fld('Mieter:in', 'vm.kunde', { ph: 'Name oder Firma' })}${fld('Kontakt', 'vm.kontakt', { ph: 'Telefon oder E-Mail' })}</div>
    <div class="f3">${fld('Abholung / von', 'vm.von', { type: 'date' })}${fld('Rückgabe / bis', 'vm.bis', { type: 'date' })}${fld('Mietpreis gesamt', 'vm.preis', { t: 'cent', pre: '€' })}</div>
    <h3>Geräte</h3><div id="vmGeraete">${geraeteHtml(v)}</div>
    <h3>Zahlungen <small class="mut">Einnahmeart „Vermietung“</small></h3><div id="vmZahl">${zahlHtml(v)}</div>
    <h3>Kaution</h3><div id="vmKaution">${kautionHtml(v)}</div>
    <h3>Ausgabe & Rückgabe</h3>
    <div class="f2">${fld('Ausgegeben am', 'vm.ausgabe', { type: 'date' })}${fld('Zurück & geprüft am', 'vm.rueckgabe', { type: 'date' })}</div>
    ${fld('Zustand bei Rückgabe / Notiz', 'vm.rueckNotiz', { ph: 'z. B. alles vollständig, Kabel fehlt' })}
    <div class="row end"><button class="btn ghost danger sm" data-act="vermDel">Vermietung löschen</button><button class="btn grad" data-act="mclose">Fertig</button></div>`, { wide: true, onclose: () => vermZu(v) });
}
function geraeteHtml(v) {
  const res = reservierungen(v.von || todayISO(), v.bis || v.von || todayISO()), list = aktiveAnlagen().slice().sort((a, b) => (a.kategorie || '').localeCompare(b.kategorie || '') || (a.bezeichnung || '').localeCompare(b.bezeichnung || ''));
  if (!list.length) return '<p class="small mut">Noch keine Geräte im Anlagenverzeichnis.</p>';
  return `<div class="plist">${list.map(a => { const on = (v.geraete || []).includes(a.id), andere = (res.get(a.id) || []).filter(x => x.id !== v.id); return `<label class="pk"><input type="checkbox" data-act="vmGeraet" data-id="${a.id}"${on ? ' checked' : ''}><span>${esc(a.bezeichnung || 'Gerät')} <small class="mut">${esc(a.kategorie || '')}</small>${andere.length ? ` <small class="${on ? 'warnc' : 'mut'}">${on ? 'Überschneidung: ' : 'belegt: '}${andere.map(x => `${esc(x.text)} ${fmtD(x.von)}`).join(', ')}</small>` : ''}</span></label>`; }).join('')}</div>`;
}
function zahlHtml(v) {
  const w = vermWerte(v);
  return `${(v.zahlungen || []).length ? `<table class="tbl small"><tbody>${v.zahlungen.map(z => `<tr><td>${fmtD(z.datum)}${z.art === 'bar' ? ' <span class="chip">bar</span>' : ''}<small>${esc(z.notiz || '')}</small></td><td class="r nw">${eur(z.betrag)}</td><td class="r"><button class="ib" data-act="vmZahlDel" data-id="${z.id}" aria-label="Zahlung löschen">${ico('x')}</button></td></tr>`).join('')}</tbody></table>` : ''}
    <p class="small ${w.offen > 0 ? 'warnc' : 'mut'}">Mietpreis ${eur(w.summe)} · bezahlt ${eur(w.bezahlt)}${w.einbehalt ? ` · einbehaltene Kaution ${eur(w.einbehalt)}` : ''}${w.offen ? ` · ${w.offen > 0 ? 'offen' : 'zu viel'} ${eur(Math.abs(w.offen))}` : ''}</p>
    <div class="f4">${fld('Datum', 'vz.datum', { type: 'date' })}${fld('Betrag', 'vz.betrag', { t: 'cent', pre: '€' })}${fld('Weg', 'vz.art', { type: 'select', opts: [['bar', 'Bar (Kassabuch)'], ['bank', 'Überweisung']] })}<div class="fld"><span>&nbsp;</span><button class="btn ghost sm" data-act="vmZahlAdd">+ Zahlung</button></div></div>`;
}
function kautionHtml(v) {
  const k = v.kaution = v.kaution || { betrag: 0, erhalten: '', art: 'bar', zurueck: '', einbehalten: 0, gebucht: false };
  const rest = (k.betrag || 0) - (k.einbehalten || 0);
  return `<div class="f3">${fld('Kaution', 'vm.kaution.betrag', { t: 'cent', pre: '€' })}${fld('Erhalten am', 'vm.kaution.erhalten', { type: 'date' })}${fld('Wie', 'vm.kaution.art', { type: 'select', opts: [['bar', 'bar'], ['bank', 'Überweisung']] })}</div>
    <div class="f3">${fld('Einbehalten (Schaden)', 'vm.kaution.einbehalten', { t: 'cent', pre: '€' })}${fld(`Zurückgegeben am${rest > 0 ? ' (' + eur(rest) + ')' : ''}`, 'vm.kaution.zurueck', { type: 'date' })}<div class="fld"><span>&nbsp;</span>${k.einbehalten > 0 && !k.gebucht ? '<button class="btn ghost sm" data-act="vmEinbehalt">Einbehalt als Einnahme buchen</button>' : k.gebucht ? chip('Einbehalt gebucht', 'green') : ''}</div></div>
    <p class="small mut" id="vmKautionInfo">${kautionInfo(v)}</p>`;
}
function kautionInfo(v) {
  const k = v.kaution || {};
  if (!k.betrag) return 'Keine Kaution vereinbart.';
  if (!k.erhalten) return `Kaution ${eur(k.betrag)} vereinbart – noch nicht erhalten.`;
  if (!k.zurueck) return `Kaution ${eur(k.betrag)} am ${fmtD(k.erhalten)} erhalten (${k.art === 'bar' ? 'bar' : 'Überweisung'}). Sie ist keine Einnahme und erscheint nicht in der Einnahmen-Ausgaben-Rechnung.`;
  return `Kaution erhalten ${fmtD(k.erhalten)} · ${eur(k.betrag - (k.einbehalten || 0))} zurückgegeben am ${fmtD(k.zurueck)}${k.einbehalten ? ` · ${eur(k.einbehalten)} einbehalten` : ''}.`;
}
HOOKS.vm = (p, v) => {
  const vm = CX.vm; if (!vm) return;
  if ((p === 'vm.von' || p === 'vm.bis') && ISO.test(v)) { if (p === 'vm.von' && vm.bis < v) vm.bis = v; clearTimeout(HOOKS._vmT); HOOKS._vmT = setTimeout(() => { const el = $('#vmGeraete'); if (el) el.innerHTML = geraeteHtml(vm); }, 500); }
  if (p === 'vm.preis') { clearTimeout(HOOKS._vmP); HOOKS._vmP = setTimeout(() => { const w = vermWerte(vm); CX.vz.betrag = Math.max(0, w.offen); }, 300); }
  if (p.startsWith('vm.kaution')) { const i = $('#vmKautionInfo'); if (i) i.textContent = kautionInfo(vm); if (p === 'vm.kaution.einbehalten') { clearTimeout(HOOKS._vmK); HOOKS._vmK = setTimeout(() => { const el = $('#vmKaution'); if (el && !el.contains(document.activeElement)) el.innerHTML = kautionHtml(vm); }, 900); } }
};
HOOKS.vz = () => {};
ACT.vmGeraet = el => { const v = CX.vm, id = el.dataset.id; v.geraete = (v.geraete || []).filter(x => x !== id); if (el.checked) v.geraete.push(id); geraeteTextSetzen(v); save(); $('#vmGeraete').innerHTML = geraeteHtml(v); };
function geraeteTextSetzen(v) { v.geraeteText = (v.geraete || []).map(id => (D.anlagen.find(a => a.id === id) || {}).bezeichnung).filter(Boolean).join(', '); }
ACT.vmZahlAdd = () => {
  const v = CX.vm, z = CX.vz; if (!ISO.test(z.datum || '') || !(z.betrag > 0)) return toast('Datum und Betrag angeben.', 'err');
  (v.zahlungen = v.zahlungen || []).push({ id: uid(), datum: z.datum, betrag: z.betrag, art: z.art || 'bar', notiz: z.notiz || 'Mietzahlung', erfasst: nowTS() });
  save(); CX.vz = { datum: todayISO(), betrag: Math.max(0, vermWerte(v).offen), art: z.art, notiz: '' }; $('#vmZahl').innerHTML = zahlHtml(v); toast(z.art === 'bar' ? 'Zahlung erfasst – im Kassabuch.' : 'Zahlung erfasst.');
};
ACT.vmZahlDel = async el => { const v = CX.vm, z = v.zahlungen.find(x => x.id === el.dataset.id); if (!z || !(await frage('Zahlung löschen?', `Zahlung vom ${fmtD(z.datum)} über ${eur(z.betrag)} entfernen?`, 'Löschen', { danger: true }))) return; v.zahlungen = v.zahlungen.filter(x => x !== z); save(); $('#vmZahl').innerHTML = zahlHtml(v); };
ACT.vmEinbehalt = () => {
  const v = CX.vm, k = v.kaution; if (!(k.einbehalten > 0) || k.gebucht) return;
  (v.zahlungen = v.zahlungen || []).push({ id: uid(), datum: k.zurueck || todayISO(), betrag: k.einbehalten, art: k.art === 'bar' ? 'bar' : 'bank', notiz: 'Einbehaltene Kaution', kaution: true, erfasst: nowTS() });
  k.gebucht = true; save(); $('#vmZahl').innerHTML = zahlHtml(v); $('#vmKaution').innerHTML = kautionHtml(v); toast('Einbehaltene Kaution als Einnahme gebucht.');
};
function vermZu(v) {
  geraeteTextSetzen(v);
  if (!v.kunde && !(v.geraete || []).length && !(v.zahlungen || []).length && !(v.preis > 0)) D.vermietungen = verms().filter(x => x !== v);
  save(); if (location.hash.startsWith('#verm-')) history.replaceState(null, '', '#technik'); if (location.hash === '#technik' || location.hash === '#start') rerenderCurrent();
}
ACT.vermNeu = () => { UI.techTab = 'verm'; vermModal(neueVermietung()); };
ACT.vermOpen = el => { const v = verms().find(x => x.id === el.dataset.id); if (v) vermModal(v); };
ACT.vermDel = async () => {
  const v = CX.vm; if (!(await frage('Vermietung löschen?', `${esc(v.nummer)} ${esc(v.kunde || '')} wird gelöscht${(v.zahlungen || []).length ? ' – inklusive der erfassten Zahlungen (auch im Kassabuch)' : ''}.`, 'Löschen', { danger: true }))) return;
  D.vermietungen = verms().filter(x => x !== v); const w = $('#modalRoot').lastElementChild; if (w) w._onclose = null; closeModal(); save(); go('technik');
};

// ===== Ansicht „Technik“ =====
const TABS = [['locations', 'Locations'], ['verm', 'Vermietungen'], ['belegung', 'Reservierungen'], ['zubehoer', 'Zubehör']];
VIEWS.technik = () => {
  const tab = UI.techTab || 'locations';
  return `<section class="hero"><h1>Technik & Locations</h1><div class="row"><button class="btn ghost" data-act="locNeu">+ Location</button><button class="btn grad" data-act="vermNeu">+ Vermietung</button></div></section>
    <div class="seg techtabs">${TABS.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="techTab" data-v="${k}">${l}</button>`).join('')}</div>
    ${{ locations: tabLocations, verm: tabVerm, belegung: tabBelegung, zubehoer: tabZubehoer }[tab]()}`;
};
VIEWS.verm = () => { UI.techTab = 'verm'; return VIEWS.technik(); };
AFTER.verm = () => { const v = verms().find(x => x.id === location.hash.slice(6)); if (v) vermModal(v); };
ACT.techTab = el => { UI.techTab = el.dataset.v; if (location.hash !== '#technik') go('technik'); else render(); };
function tabLocations() {
  const l = locs().slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  return `<div class="card"><div class="list">${l.length ? l.map(x => { const n = D.gigs.filter(g => g.locationId === x.id).length; return `<button class="lrow" data-act="locOpen" data-id="${x.id}"><div class="av">${ico('home')}</div><div class="tx"><b>${esc(x.name || '(ohne Name)')}</b><span>${esc([x.adresse, x.entfernung ? x.entfernung + ' km' : '', x.sperrstunde && 'Sperrstunde ' + x.sperrstunde, TECH.filter(([k]) => x.technik && x.technik[k]).map(([, t]) => t.replace(/ \(.*\)/, '')).join(', ')].filter(Boolean).join(' · '))}</span></div><span class="small mut">${n} Gig${n === 1 ? '' : 's'}</span><span class="mut">→</span></button>`; }).join('') : '<p class="mut">Noch keine Locations. Lege eine an oder speichere sie direkt aus einem Gig („Als Location speichern“).</p>'}</div></div>`;
}
function tabVerm() {
  const h = todayISO(), list = verms().slice().sort((a, b) => (b.von || '').localeCompare(a.von || ''));
  const y = h.slice(0, 4), ein = list.flatMap(v => v.zahlungen || []).filter(z => z.datum.startsWith(y)).reduce((s, z) => s + z.betrag, 0);
  const kOffen = list.filter(v => v.kaution && v.kaution.betrag && v.kaution.erhalten && !v.kaution.zurueck).reduce((s, v) => s + v.kaution.betrag - (v.kaution.einbehalten || 0), 0);
  return `<div class="grid kpis"><div class="kpi"><span>Mieteinnahmen ${y}</span><b class="num">${eur(ein)}</b></div><div class="kpi ${kOffen ? 'warn' : ''}"><span>Kautionen in Verwahrung</span><b class="num">${eur(kOffen)}</b><small>keine Einnahme</small></div></div>
    <div class="card"><div class="list">${list.length ? list.map(v => { const st = vermStatus(v, h), w = vermWerte(v); return `<button class="lrow" data-act="vermOpen" data-id="${v.id}">${dateTile(v.von)}<div class="tx"><b>${esc(v.kunde || 'Vermietung')}</b><span>${esc([v.nummer, `${fmtD(v.von)}–${fmtD(v.bis)}`, v.geraeteText].filter(Boolean).join(' · '))}</span></div><div class="st">${chip(st.label, st.ton)}${w.offen > 0 ? `<small class="warn">${eur(w.offen)} offen</small>` : ''}</div><div class="am">${money(w.summe)}</div></button>`; }).join('') : '<p class="mut">Noch keine Vermietungen.</p>'}</div></div>`;
}
function tabBelegung() {
  const h = todayISO(), bis = addDays(h, 120), res = reservierungen(h, bis);
  const zeilen = aktiveAnlagen().filter(a => res.has(a.id)).sort((a, b) => (a.bezeichnung || '').localeCompare(b.bezeichnung || ''));
  return `<div class="card"><p class="small mut">Reserviert für bestätigte bzw. vorgemerkte Gigs (laut Packliste) und Vermietungen – die nächsten 120 Tage.</p>
    ${zeilen.length ? `<table class="tbl"><tbody>${zeilen.map(a => `<tr><td><b>${esc(a.bezeichnung)}</b><small>${esc(a.kategorie || '')}</small></td><td>${res.get(a.id).map(x => `<a class="${x.konflikt ? 'chip red' : x.typ === 'verm' ? 'chip violet' : 'chip blue'}" href="${x.href}">${x.von === x.bis ? fmtD(x.von) : fmtD(x.von) + '–' + fmtD(x.bis)} · ${esc(x.text)}</a>`).join(' ')}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">Keine Reservierungen.</p>'}</div>`;
}
function tabZubehoer() {
  CX.s = D.settings;
  return `<div class="card" id="zubCard"><p class="small mut">Zubehör, das nicht im Anlagenverzeichnis steht (Kabel, Adapter, Verlängerungen, Gaffa …). Es erscheint auf jeder Packliste in der gewählten Gruppe und wird einzeln abgehakt. Zubehör zu einem bestimmten Gerät trägst du direkt beim Gerät im Anlagenverzeichnis ein.</p>
    ${zubehoer().map((z, i) => `<div class="f3 zub">${fld('Teil', `s.zubehoer.${i}.text`, { ph: 'z. B. Kabeltrommel 25 m' })}${fld('Gruppe', `s.zubehoer.${i}.gruppe`, { type: 'select', opts: GRUPPEN })}<button class="ib" data-act="zubDel" data-i="${i}" aria-label="Entfernen">${ico('x')}</button></div>`).join('')}
    <button class="btn ghost sm" data-act="zubAdd">+ Zubehör</button></div>`;
}
ACT.zubAdd = () => { zubehoer().push({ id: uid(), text: '', gruppe: 'basis' }); save(); rerenderCurrent(); const i = zubehoer().length - 1, f = $(`#f_s_zubehoer_${i}_text`); if (f) f.focus(); };
ACT.zubDel = el => { zubehoer().splice(+el.dataset.i, 1); save(); rerenderCurrent(); };

// ===== Übersicht: Vermietungen, die Aufmerksamkeit brauchen =====
function startTodos() {
  const h = todayISO(), out = [];
  for (const v of verms()) {
    const k = v.kaution || {}, w = vermWerte(v);
    let t = '';
    if (!v.rueckgabe && v.ausgabe && v.bis < h) t = 'Rückgabe überfällig';
    else if (!v.ausgabe && v.von <= addDays(h, 1) && v.von >= addDays(h, -2)) t = v.von < h ? 'Abholung offen' : v.von === h ? 'Abholung heute' : 'Abholung morgen';
    else if (v.rueckgabe && k.betrag && k.erhalten && !k.zurueck && k.betrag > (k.einbehalten || 0)) t = `Kaution ${eur(k.betrag - (k.einbehalten || 0))} zurückgeben`;
    else if (v.rueckgabe && w.offen > 0) t = `Miete ${eur(w.offen)} offen`;
    if (t) out.push(`<a class="todoRow ${/überfällig|offen|zurück/.test(t) ? 'warn' : ''}" href="#verm-${v.id}">${dateTile(v.rueckgabe || v.bis || v.von)}<div class="tx"><b>Vermietung ${esc(v.kunde || '')}</b><span>${esc(v.geraeteText || v.nummer || '')}</span></div><span class="act">${esc(t)} →</span></a>`);
  }
  return out.length ? `<section class="todo">${out.join('')}</section>` : '';
}

// Verbindung zur Oberfläche
Object.assign(EXT, { locationFeld, technikKarte, anlageFelder });
(EXT.startTodos = EXT.startTodos || []).push(startTodos);
(EXT.liveInfo = EXT.liveInfo || []).push(g => { const l = locationVon(g); return l && (l.sperrstunde || l.lautstaerke) ? `<span class="small">${esc([l.sperrstunde && 'Sperrstunde ' + l.sperrstunde, l.lautstaerke].filter(Boolean).join(' · '))}</span>` : ''; });
(EXT.kopfChips = EXT.kopfChips || []).push(g => { const v = vermietetAm(g.datum); if (!v.size || !gigReserviert(g)) return ''; const k = packItems(g).filter(i => i.anlage && v.has(i.anlage)); return k.length ? `<button class="chip red" data-act="scrollSec" data-sec="technik">Gerät vermietet</button>` : ''; });

export { locationVon, packItems, techCheck };
