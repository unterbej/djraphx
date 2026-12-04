// DJ RaphX Buchhaltung – Ablage: Versicherungsunterlagen, Notfallplan (Ersatz-DJs, Ersatz-Equipment, Kontakte, Ausfall-Klausel)
// und Suche über alles (Kunden, Gigs, Belege, Rechnungs- und Belegnummern)
import { $, D, esc, toast } from './base.js';
import { addDays, eur, fmtD, todayISO, uid } from './core.js';
import { kundeVon } from './docs.js';
import { Store } from './store.js';
import { ACT, CX, EXT, HOOKS, VIEWS, belegModal, chip, closeModal, dateTile, fld, frage, gigTitel, ico, kundeModal, modal, render, save } from './ui.js';

const S = () => D.settings;
const tel = t => String(t || '').replace(/[^\d+]/g, '');

// ===== Versicherungen =====
const VERS = () => (D.versicherungen = D.versicherungen || []);
const ZAHLWEISE = [['jaehrlich', 'jährlich'], ['halbjaehrlich', 'halbjährlich'], ['vierteljaehrlich', 'vierteljährlich'], ['monatlich', 'monatlich']];
VIEWS.versicherungen = () => {
  const L = VERS().slice().sort((a, b) => (a.name || '').localeCompare(b.name || '')), h = todayISO();
  return `<section class="hero"><div><p class="eyebrow"><a href="#einstellungen">Einstellungen</a></p><h1>Versicherungen</h1></div><button class="btn grad" data-act="versNeu">${ico('plus')} Versicherung</button></section>
    ${L.length ? `<div class="list">${L.map(v => { const bald = v.ablauf && v.ablauf <= addDays(h, 60); return `<button class="lrow" data-act="versEdit" data-id="${v.id}"><div class="av">${ico('admin')}</div><div class="tx"><b>${esc(v.name || 'Versicherung')}</b><span>${esc([v.gesellschaft, v.polizze && 'Polizze ' + v.polizze, v.praemie && `${eur(Math.round(+v.praemie * 100))} ${(ZAHLWEISE.find(z => z[0] === v.zahlweise) || ZAHLWEISE[0])[1]}`].filter(Boolean).join(' · '))}</span></div><span>${(v.dateien || []).length ? chip(`${v.dateien.length} Dokument${v.dateien.length === 1 ? '' : 'e'}`, 'mut') : ''}${bald ? ' ' + chip('läuft ab ' + fmtD(v.ablauf), v.ablauf < h ? 'red' : 'amber') : ''}</span><span class="mut">→</span></button>`; }).join('')}</div>`
      : '<section class="card"><p class="mut">Noch keine Versicherungen. Lege z. B. Betriebshaftpflicht, Equipment-/Elektronikversicherung oder Rechtsschutz an und lade die Polizzen als PDF oder Foto hoch.</p></section>'}`;
};
function versModal(v) {
  CX.vs = v;
  modal(`<h2>${esc(v.name || 'Versicherung')}</h2>
    <div class="f2">${fld('Bezeichnung', 'vs.name', { ph: 'z. B. Betriebshaftpflicht' })}${fld('Versicherung', 'vs.gesellschaft', { ph: 'Gesellschaft' })}</div>
    <div class="f2">${fld('Polizzennummer', 'vs.polizze')}${fld('Deckungssumme / Umfang', 'vs.deckung', { ph: 'z. B. 3 Mio. € Personen- und Sachschäden' })}</div>
    <div class="f4r">${fld('Prämie (€)', 'vs.praemie', { t: 'numOpt' })}${fld('Zahlweise', 'vs.zahlweise', { type: 'select', opts: ZAHLWEISE })}${fld('Läuft bis / Verlängerung', 'vs.ablauf', { type: 'date' })}${fld('Kündigungsfrist', 'vs.kuendigung', { ph: 'z. B. 3 Monate' })}</div>
    ${fld('Kontakt (Betreuer:in, Schadenshotline)', 'vs.kontakt', { ph: 'Name, Telefon, E-Mail' })}
    ${fld('Notizen', 'vs.notiz', { type: 'area', rows: 2 })}
    <h3>Dokumente</h3><div id="versDocs">${versDocs(v)}</div>
    <div class="row"><button class="btn ghost sm" data-act="versUpload">${ico('plus')} Polizze / Dokument (PDF oder Foto)</button></div>
    <div class="row end"><button class="btn ghost danger" data-act="versDel">Löschen</button><button class="btn grad" data-act="mclose">Fertig</button></div>`, { wide: true, nofocus: true, onclose: () => { save(); render(); } });
}
const versDocs = v => (v.dateien || []).length ? `<div class="list">${v.dateien.map((d, i) => `<div class="lrow"><div class="tx"><b>${esc(d.name)}</b><span>hochgeladen ${fmtD(d.datum)}</span></div><span class="act"><button class="lnk small" data-act="versOpen" data-i="${i}">öffnen</button> · <button class="lnk small danger" data-act="versDocDel" data-i="${i}">entfernen</button></span></div>`).join('')}</div>` : '<p class="small mut">Noch keine Dokumente.</p>';
HOOKS.vs = () => {};
ACT.versNeu = () => { const v = { id: uid(), name: '', gesellschaft: '', polizze: '', deckung: '', praemie: '', zahlweise: 'jaehrlich', ablauf: '', kuendigung: '', kontakt: '', notiz: '', dateien: [] }; VERS().push(v); save(); versModal(v); };
ACT.versEdit = el => { const v = VERS().find(x => x.id === el.dataset.id); if (v) versModal(v); };
ACT.versDel = async () => { const v = CX.vs; if (!(await frage('Versicherung löschen?', `${esc(v.name || 'Diese Versicherung')} und die Verweise auf ${(v.dateien || []).length} Dokument(e) werden entfernt.`, 'Löschen', { danger: true }))) return; D.versicherungen = VERS().filter(x => x !== v); save(); closeModal(); };
ACT.versOpen = el => { const d = CX.vs.dateien[+el.dataset.i]; if (d) Store.open(d.rel, d.name); };
ACT.versDocDel = el => { CX.vs.dateien.splice(+el.dataset.i, 1); save(); $('#versDocs').innerHTML = versDocs(CX.vs); };
ACT.versUpload = () => {
  const v = CX.vs, i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = 'application/pdf,.pdf,image/*,.heic,.heif';
  i.onchange = async () => {
    let files = [...i.files]; if (!files.length) return;
    if (EXT.bilderZuPdf) files = await EXT.bilderZuPdf(files);
    for (const f of files.filter(f => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name))) {
      try { const rel = await Store.putFile(`dokumente/versicherungen/${v.id}-${uid()}.pdf`, new Uint8Array(await f.arrayBuffer())); (v.dateien = v.dateien || []).push({ rel, name: f.name.slice(0, 120), datum: todayISO() }); }
      catch (e) { toast(e.message, 'err'); }
    }
    save(); const el = $('#versDocs'); if (el) el.innerHTML = versDocs(v);
  };
  i.click();
};

// ===== Notfallplan =====
const KLAUSEL = 'Sollte ich wegen Krankheit, Unfall oder höherer Gewalt kurzfristig ausfallen, bemühe ich mich um einen gleichwertigen Ersatz-DJ und stimme ihn mit Ihnen ab. Ist kein Ersatz möglich, erhalten Sie bereits geleistete Zahlungen vollständig zurück.';
const NF = () => (S().notfall = S().notfall || { ersatz: [], kontakte: [], equipment: '', klausel: KLAUSEL, imAngebot: false });
VIEWS.notfall = () => {
  const N = NF(); CX.nf = N;
  const liste = (key, felder, leer) => `${N[key].map((x, i) => `<div class="nfrow"><div class="f4r">${felder.map(([k, l, ph]) => fld(l, `nf.${key}.${i}.${k}`, { ph })).join('')}</div><div class="row">${x.telefon ? `<a class="btn ghost sm" href="tel:${esc(tel(x.telefon))}">Anrufen</a><a class="btn ghost sm" href="https://wa.me/${esc(tel(x.telefon).replace(/^\+/, '').replace(/^0(?!0)/, '43').replace(/^00/, ''))}" target="_blank" rel="noopener noreferrer">WhatsApp</a>` : ''}<button class="lnk small danger" data-act="nfDel" data-key="${key}" data-i="${i}">entfernen</button></div></div>`).join('') || `<p class="small mut">${leer}</p>`}<button class="btn ghost sm" data-act="nfNeu" data-key="${key}">${ico('plus')} hinzufügen</button>`;
  return `<section class="hero"><div><p class="eyebrow"><a href="#einstellungen">Einstellungen</a></p><h1>Notfallplan</h1></div></section>
    <section class="card"><div class="ch"><h2>Ersatz-DJs</h2></div>${liste('ersatz', [['name', 'Name', ''], ['telefon', 'Telefon', '+43 …'], ['email', 'E-Mail', ''], ['notiz', 'Notiz', 'z. B. Hochzeiten, eigenes Equipment']], 'Noch keine Ersatz-DJs eingetragen.')}</section>
    <section class="card"><div class="ch"><h2>Ersatz-Equipment</h2></div>${fld('Was steht im Notfall zur Verfügung – und wo?', 'nf.equipment', { type: 'area', rows: 4, ph: 'z. B. Zweit-Controller im Lager, Leih-Anlage bei Technikverleih XY (Tel. …), Ersatz-Laptop mit Musik-Backup' })}</section>
    <section class="card"><div class="ch"><h2>Wichtige Kontakte</h2></div>${liste('kontakte', [['name', 'Name', ''], ['rolle', 'Rolle', 'z. B. Technikverleih, Versicherung, Werkstatt'], ['telefon', 'Telefon', '']], 'Noch keine Kontakte eingetragen.')}</section>
    <section class="card"><div class="ch"><h2>Ausfall-Klausel im Angebot</h2></div>
      ${fld('Textbaustein', 'nf.klausel', { type: 'area', rows: 4 })}
      ${fld('In neue Angebote übernehmen (unter „Ausfall“)', 'nf.imAngebot', { type: 'bool' })}
      <p class="small mut">Bereits versendete Angebote bleiben unverändert. Der Text ist ein Vorschlag – bitte bei Bedarf rechtlich prüfen lassen.</p><button class="lnk small" data-act="nfKlauselStandard">Standardtext wiederherstellen</button></section>`;
};
HOOKS.nf = () => {};
document.addEventListener('change', e => { const b = e.target.closest && e.target.closest('[data-b^="nf."]'); if (b && /\.telefon$/.test(b.dataset.b)) setTimeout(() => { const y = window.scrollY; render(); window.scrollTo(0, y); }, 250); });
ACT.nfNeu = el => { const k = el.dataset.key; NF()[k].push(k === 'ersatz' ? { id: uid(), name: '', telefon: '', email: '', notiz: '' } : { id: uid(), name: '', rolle: '', telefon: '' }); save(); render(); };
ACT.nfDel = el => { NF()[el.dataset.key].splice(+el.dataset.i, 1); save(); render(); };
ACT.nfKlauselStandard = () => { NF().klausel = KLAUSEL; save(); render(); };
// Heute-Ansicht: Notfallnummern griffbereit
(EXT.heuteKarten = EXT.heuteKarten || []).push(() => {
  const N = S().notfall; const L = N ? [...N.ersatz.map(x => ({ ...x, rolle: 'Ersatz-DJ' })), ...N.kontakte].filter(x => x.telefon) : [];
  return L.length ? `<section class="card"><div class="ch"><h2>Notfall</h2><a class="lnk small" href="#notfall">Notfallplan</a></div><div class="list">${L.slice(0, 5).map(x => `<div class="hk"><div><b>${esc(x.name || x.telefon)}</b><small class="mut">${esc(x.rolle || '')}</small></div><a class="btn ghost sm" href="tel:${esc(tel(x.telefon))}">Anrufen</a></div>`).join('')}</div></section>` : '';
});

// ===== Einstellungen: Verweise + Erinnerungen =====
(EXT.einst = EXT.einst || []).push(() => `<section class="card"><div class="ch"><h2>Absicherung</h2></div><div class="list"><a class="lrow" href="#versicherungen"><div class="av">${ico('admin')}</div><div class="tx"><b>Versicherungen</b><span>${VERS().length} hinterlegt · Polizzen und Unterlagen</span></div><span></span><span class="mut">→</span></a><a class="lrow" href="#notfall"><div class="av">${ico('user')}</div><div class="tx"><b>Notfallplan</b><span>${(S().notfall && S().notfall.ersatz.length) || 0} Ersatz-DJs · Ersatz-Equipment · Kontakte · Ausfall-Klausel</span></div><span></span><span class="mut">→</span></a></div></section>`);
(EXT.startTodos = EXT.startTodos || []).push(() => {
  const h = todayISO(), L = VERS().filter(v => v.ablauf && v.ablauf <= addDays(h, 45) && v.ablauf >= addDays(h, -30) && v.erinnert !== v.ablauf);
  return L.length ? `<section class="todo">${L.map(v => `<div class="todoRow">${dateTile(v.ablauf)}<div class="tx"><b>${esc(v.name || 'Versicherung')} läuft ab</b><span>${esc(v.gesellschaft || '')}${v.kuendigung ? ' · Kündigungsfrist ' + esc(v.kuendigung) : ''}</span></div><span class="act"><button class="lnk" data-act="versEdit" data-id="${v.id}">Öffnen</button> · <button class="lnk" data-act="versGesehen" data-id="${v.id}">erledigt</button></span></div>`).join('')}</section>` : '';
});
ACT.versGesehen = el => { const v = VERS().find(x => x.id === el.dataset.id); if (v) { v.erinnert = v.ablauf; save(); render(); } };

// ===== Suche über alles =====
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
function suchen(q) {
  const w = norm(q).split(/\s+/).filter(Boolean); if (!w.length) return [];
  const passt = (...f) => { const t = norm(f.filter(Boolean).join(' ')); return w.every(x => t.includes(x)); };
  const betragText = c => c ? [String(c / 100).replace('.', ','), (c / 100).toFixed(2).replace('.', ',')].join(' ') : '';
  const R = [];
  for (const k of D.kunden) if (passt(k.name, k.firma, k.email, k.telefon, k.ort, k.nr)) R.push({ typ: 'Kunde', titel: k.name || k.firma || '(ohne Name)', sub: [k.firma, k.email, k.telefon].filter(Boolean).join(' · '), act: 'kundeEdit', id: k.id });
  for (const g of D.gigs) {
    const k = kundeVon(D, g), nrn = [g.angebot && g.angebot.nummer, g.rechnung && g.rechnung.nummer, ...(g.gutschriften || []).map(x => x.nummer), ...(g.zahlungen || []).map(z => z.beleg && z.beleg.nummer)].filter(Boolean);
    if (passt(gigTitel(g), k.name, k.firma, g.location && g.location.name, g.location && g.location.adresse, g.datum, fmtD(g.datum), g.notizen, ...nrn)) R.push({ typ: 'Gig', titel: gigTitel(g), sub: [fmtD(g.datum), g.location && g.location.name, ...nrn].filter(Boolean).join(' · '), href: `#gig-${g.id}` });
  }
  for (const a of D.ausgaben) if (passt(a.belegNr, a.lieferant, a.nummer, a.beschreibung, a.kategorie, a.belegDatum, fmtD(a.belegDatum), betragText(a.betrag), a.originalName)) R.push({ typ: 'Beleg', titel: `${a.belegNr || 'Beleg'} · ${a.lieferant || ''}`, sub: [fmtD(a.belegDatum), eur(a.betrag), a.nummer && 'Nr. ' + a.nummer, a.beschreibung].filter(Boolean).join(' · '), act: 'belegEdit', id: a.id });
  for (const v of D.versicherungen || []) if (passt(v.name, v.gesellschaft, v.polizze, v.notiz)) R.push({ typ: 'Versicherung', titel: v.name || 'Versicherung', sub: [v.gesellschaft, v.polizze].filter(Boolean).join(' · '), act: 'versEdit', id: v.id });
  for (const l of D.locations || []) if (passt(l.name, l.adresse, l.ort)) R.push({ typ: 'Location', titel: l.name || 'Location', sub: l.adresse || '', href: `#location-${l.id}` });
  return R.slice(0, 60);
}
ACT.suche = () => {
  modal(`<h2>Suche</h2><input id="suchFeld" type="search" placeholder="Kunde, Gig, Location, Beleg, Rechnungsnummer, Betrag …" autocomplete="off" enterkeyhint="search"><div id="suchErg" class="sucherg"><p class="small mut">Tipp: Strg/⌘ + K öffnet die Suche überall.</p></div>`, { nofocus: true });
  const i = $('#suchFeld'); i.focus();
  i.oninput = () => {
    const R = suchen(i.value), el = $('#suchErg');
    el.innerHTML = !i.value.trim() ? '' : R.length ? `<div class="list">${R.map(r => `<button class="lrow" data-act="sucheOeffne" data-zu="${r.act || ''}" data-href="${r.href || ''}" data-id="${r.id || ''}"><div class="tx"><b>${esc(r.titel)}</b><span>${esc(r.sub)}</span></div><span>${chip(r.typ, 'mut')}</span></button>`).join('')}</div>` : '<p class="mut">Nichts gefunden.</p>';
  };
  i.onkeydown = e => { if (e.key === 'Enter') { const f = $('#suchErg .lrow'); if (f) f.click(); } };
};
ACT.sucheOeffne = el => {
  const id = el.dataset.id, zu = el.dataset.zu, href = el.dataset.href; closeModal();
  if (href) { location.hash = href; return; }
  if (zu === 'kundeEdit') { const k = D.kunden.find(x => x.id === id); if (k) kundeModal(k); }
  else if (zu === 'belegEdit') { const a = D.ausgaben.find(x => x.id === id); if (a) belegModal(a); }
  else if (ACT[zu]) ACT[zu](el);
};
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!$('#suchFeld')) ACT.suche(); }
});

export { suchen };
