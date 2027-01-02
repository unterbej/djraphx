// DJ RaphX Buchhaltung – Oberfläche: Ansichten, Formulare, Dialoge, Speichern
import { $, $$, D, esc, toast } from './base.js';
import {
  ANL_KAT, ARTEN, C, KANAELE, KATEGORIEN, MONATE, MON_K, abschlussPruefung, addDays, afaJahr, afaPlan,
  angebotGeaendert, angebotGueltig, angebotLive, artLabel, artenListe, ausBezahlt, beauftragt, belegAuslesen,
  belegeNummerieren, direkt, eur, faelligeRaten, fmtD, fmtDL, fmtNum, fmtWD, gesetzt, gigCalc, gigCalcBasis,
  gigPhase, gigWerte, gutschriftSumme, gwgGrenze, istRaten, jahrWerte, kassaStand, katAnlagen, katAusgaben,
  katOpts, lieferantFinden, lieferantenListe, mahnStufen, monatWerte, naechsteAktion, naechsteKundenNr,
  nextNummer, nowTS, pad, parseAmount, parseISO, ratenPlan, rechnungDaten, restbuchwertBei, restwertEnde,
  rkGrenzen, stundenAusZeit, syncRaten, tarifId, toISO, todayISO, uid, vereinbart, verlStunden, konflikte
} from './core.js';
import { Store, sha256 } from './store.js';
import { empfaenger, kundeVon, pdfAnzeigen, pdfTextZeilen } from './docs.js';
import { anlassText } from './brief.js';
import { abschlussMonate, monatsBuchungen } from './monat.js';

// ===== OBERFLÄCHE =====
let CX = {}, saveT = null, belegQueue = [];
// Aktions-Register (Klick → ACT[name], Eingabe → INP[name]); befüllt in actions.js, privat.js, kassa.js
const ACT = {}, INP = {};
// Erweiterungen aus anderen Modulen (z. B. kalender.js), damit ui.js sie nicht selbst importieren muss
const EXT = {};
const UI = { gigFilter: 'kommend', gigSuche: '', jahr: new Date().getFullYear(), monat: new Date().getMonth() + 1, ausFilter: 'alle', ausJahr: String(new Date().getFullYear()), ausMonat: 'alle' };

function setSave(s, m) { const e = $('#saveState'); if (!e) return; e.className = 'save ' + s; e.textContent = s === 'ok' ? 'Gespeichert' : s === 'err' ? 'Nicht gespeichert!' : 'Speichert …'; e.title = m || 'Gespeichert in der Website-Datenbank'; }
// Speichern: gebündelt (300 ms), nacheinander, nie zwei Anfragen gleichzeitig.
// Hat ein anderes Gerät inzwischen gespeichert (409), lädt Store.onKonflikt den neuen Stand.
let saveLauf = null, saveNochmal = false, saveOffen = false;
const speichertNoch = () => saveOffen;
function save(now) {
  clearTimeout(saveT); saveT = null; saveOffen = true; setSave('busy');
  if (EINGEBETTET) setTimeout(() => window.dispatchEvent(new Event('bh-geaendert')), 0);
  if (now) return speichernJetzt();
  saveT = setTimeout(() => { saveT = null; speichernJetzt(); }, 300);
}
function speichernJetzt() {
  if (saveLauf) { saveNochmal = true; return saveLauf; }
  saveLauf = (async () => {
    let ok = true;
    try {
      do {
        saveNochmal = false;
        try { await Store.save(D); }
        catch (e) {
          ok = false; saveNochmal = false;
          if (e.code === 'konflikt' && Store.onKonflikt) { saveOffen = false; await Store.onKonflikt(); return; }
          setSave('err', e.message); toast('Speichern fehlgeschlagen: ' + e.message, 'err');
          if (e.code === 'login' && Store.onLogin) Store.onLogin();
        }
      } while (saveNochmal);
      if (ok && !saveT) { saveOffen = false; setSave('ok'); }
    } finally { saveLauf = null; }
  })();
  return saveLauf;
}
const log = (g, text) => g.verlauf.unshift({ ts: nowTS(), text });
const gigById = id => D.gigs.find(g => g.id === id);
const gigTitel = g => `${artLabel(g.art)} · ${kundeVon(D, g).name || 'Neue Anfrage'}`;
const chip = (t, ton) => `<span class="chip ${ton || ''}">${esc(t)}</span>`;
const dateTile = (s, big) => { if (!s) return ''; const d = parseISO(s); return `<div class="dtile${big ? ' big' : ''}"><b>${d.getDate()}</b><span>${MON_K[d.getMonth()]} ${String(d.getFullYear()).slice(2)}</span></div>`; };
const offenTile = () => '<div class="dtile offen"><b>?</b><span>Datum</span></div>';
const money = c => `<span class="num">${eur(c)}</span>`;
const icon = n => ({
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  gigs: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>',
  beleg: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  admin: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h11"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  box: '<path d="M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  speaker: '<rect x="5" y="2" width="14" height="20" rx="2"/><circle cx="12" cy="14" r="4"/><circle cx="12" cy="6.5" r="1.2"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>', check: '<path d="M5 12l5 5 9-10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', play: '<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>', down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9v.01M18 15v.01"/>', wallet: '<path d="M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 7l12-4v4M16 14h2"/>', back: '<path d="M15 5l-7 7 7 7"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>'
}[n] || '');
const ico = n => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon(n)}</svg>`;

// --- Felder ---
function fld(label, path, o = {}) {
  const v = getPath(path); const id = 'f_' + path.replace(/\W/g, '_');
  const dis = o.dis ? ' disabled' : '';
  const cls = (o.unsicher ? ' unsicher' : '') + (o.cls ? ' ' + o.cls : '');
  let inp;
  if (o.type === 'select') inp = `<select id="${id}" data-b="${path}"${dis}>${o.opts.map(([k, l]) => `<option value="${esc(k)}"${String(v) === String(k) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  else if (o.type === 'area') inp = `<textarea id="${id}" data-b="${path}" rows="${o.rows || 3}"${dis} placeholder="${esc(o.ph || '')}">${esc(v)}</textarea>`;
  else if (o.type === 'bool') return `<label class="tog${cls}"><input type="checkbox" data-b="${path}" data-t="bool"${v ? ' checked' : ''}${dis}><span></span>${esc(label)}</label>`;
  else {
    const t = o.t || ''; let val = v;
    if (t === 'cent') val = v === '' || v == null ? '' : fmtNum(v); if (t === 'centAbs') val = v === '' || v == null ? '' : fmtNum(Math.abs(v)); if (t === 'eur' || t === 'eurOpt') val = v === '' || v == null ? '' : fmtNum(C(v)); if (t === 'numOpt') val = v === '' || v == null ? '' : String(v).replace('.', ',');
    const type = o.type || (t ? 'text' : 'text');
    inp = `<input id="${id}" type="${type}" data-b="${path}"${t ? ` data-t="${t}"` : ''} value="${esc(val)}"${/^(cent|centAbs|eur|num|eurOpt|numOpt)$/.test(t) ? ' inputmode="decimal"' : ''}${dis} placeholder="${esc(o.ph || '')}"${o.list ? ` list="${o.list}"` : ''}>`;
  }
  return `<label class="fld${cls}"><span>${esc(label)}${o.unsicher ? ' <em>bitte prüfen</em>' : ''}</span>${o.pre ? `<div class="pre"><i>${o.pre}</i>${inp}</div>` : inp}${o.hint ? `<small>${o.hint}</small>` : ''}</label>`;
}
function getPath(p) { const [r, ...ks] = p.split('.'); let o = CX[r]; for (const k of ks) { if (o == null) return ''; o = o[k]; } return o ?? ''; }
function setPath(p, v) { const [r, ...ks] = p.split('.'); let o = CX[r]; for (const k of ks.slice(0, -1)) { if (o[k] == null) o[k] = {}; o = o[k]; } o[ks[ks.length - 1]] = v; }
function onBind(e) {
  const el = e.target.closest('[data-b]'); if (!el) return;
  const t = el.dataset.t, p = el.dataset.b; let v = el.type === 'checkbox' ? el.checked : el.value;
  if (v === '__neu' && p.endsWith('.kategorie')) { el.value = getPath(p); return katNeuModal(p, el); }
  if (v === '__neuL' && p === 'a.lieferant') { CX.lNeu = true; CX.a.lieferant = ''; renderBelegForm(); setTimeout(() => { const i = $('#f_a_lieferant'); if (i) i.focus(); }, 30); return; }
  if (t === 'num') v = parseAmount(v), v = isFinite(v) ? v : 0;
  if (t === 'cent') { const x = parseAmount(v); v = isFinite(x) ? C(x) : 0; }
  if (t === 'centAbs') { const x = parseAmount(v); v = isFinite(x) ? -Math.abs(C(x)) : 0; }
  if (t === 'eur') { const x = parseAmount(v); v = isFinite(x) ? x : 0; }
  if (t === 'eurOpt' || t === 'numOpt') { const x = parseAmount(v); v = String(v).trim() === '' || !isFinite(x) ? '' : x; }
  if (e.type === 'change' && el.type !== 'checkbox' && el.tagName !== 'SELECT' && getPath(p) === v) return; // schon per Eingabe übernommen – nicht neu zeichnen (sonst gehen Klicks verloren)
  setPath(p, v); el.closest('.fld')?.classList.remove('unsicher');
  const hook = HOOKS[p.split('.')[0]]; if (hook) hook(p, v, e);
  save();
}
const HOOKS = {
  g(p, v, e) {
    const g = CX.g;
    if (p === 'g.angebot.datum' || p === 'g.angebot.gueltigBis') { if (p === 'g.angebot.datum') g.angebot.datumManuell = !!v; const h = $('#aGueltigHint'); if (h) h.innerHTML = gueltigHint(g.angebot); }
    if (p === 'g.art') { if (v === '__neu') { g.art = CX.artPrev || 'hochzeit'; const s = $('#f_g_art'); if (s) s.value = g.art; return artNeuModal(g); } CX.artPrev = v; }
    if (p === 'g.kundeId') {
      const alt = CX.k; if (alt && alt.id && !alt.name && !D.gigs.some(x => x !== g && x.kundeId === alt.id)) D.kunden = D.kunden.filter(k => k !== alt);
      if (!v) { const k = neuerKunde(); g.kundeId = k.id; }
      return renderGig(true);
    }
    if ((p === 'g.beginn' || p === 'g.ende') && !g.stundenManuell) { g.stunden = stundenAusZeit(g.beginn, g.ende); const s = $('#f_g_stunden'); if (s) s.value = fmtNum(Math.round(g.stunden * 100), g.stunden % 1 ? 2 : 0); }
    if (p === 'g.stunden') g.stundenManuell = true;
    if (e.type === 'change' && ['g.art', 'g.tarifOverride', 'g.show.aktiv', 'g.show.status', 'g.reAbweichend'].includes(p)) return renderGig(true);
    if (p === 'g.titel' || p === 'g.datum' || p === 'g.art') { const tv = $('#titelVorschau'); if (tv) tv.textContent = '„… für das Auflegen bei ' + anlassText(g) + ' am ' + fmtD(g.datum) + '“'; }
    if (p === 'g.datum' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
      if (g.datumOffen) { g.datumOffen = false; const c = $('#f_g_datumOffen'); if (c) c.checked = false; }
      // Überschneidungen prüfen, sobald das Datum fertig eingegeben ist (Block liegt außerhalb des Datumsfelds, Fokus bleibt)
      clearTimeout(HOOKS._dt); HOOKS._dt = setTimeout(() => { if (CX.g !== g) return; if (EXT.renderTerminBlock) EXT.renderTerminBlock(); const k = konflikte(D, g.datum, g).filter(x => x.schwer); if (k.length) toast('Achtung: ' + k[0].text, 'err'); }, 700);
    }
    if (p === 'g.datumOffen' && EXT.renderTerminBlock) EXT.renderTerminBlock();
    if (p.startsWith('g.datum') && (g.datumOffen || /^\d{4}-\d{2}-\d{2}$/.test(g.datum))) $('#gigHead') && ($('#gigHead').outerHTML = gigHead(g));
    renderGigLive();
  },
  k(p) { if (location.hash.startsWith('#gig-')) { renderGigLive(); const h = $('#gigHead'); if (h) h.outerHTML = gigHead(CX.g); } },
  s() { if (location.hash === '#einstellungen') { const x = $('#tarifInfo'); if (x) x.innerHTML = tarifInfo(); } if (location.hash === '#kassa') { clearTimeout(HOOKS._kt); HOOKS._kt = setTimeout(rerenderKeepFocus, 900); } },
  a(p, v, e) { const a = CX.a; if (p === 'a.status' && v === 'bezahlt' && !a.zahlDatum) a.zahlDatum = /^\d{4}-\d{2}-\d{2}$/.test(a.belegDatum || '') && a.belegDatum <= todayISO() ? a.belegDatum : todayISO();
    if (istRaten(a)) { syncRaten(a); if (p.startsWith('a.raten') || p === 'a.betrag' || p === 'a.belegDatum') renderRatenSum(); }
    if (p === 'a.lieferant' && e.target.tagName === 'SELECT' && v) { const l = lieferantenListe({ ausgaben: D.ausgaben.filter(x => x !== a) }).find(x => x.name === v); if (l && l.kat && !a.anlageId && (!a.kategorie || a.kategorie === KATEGORIEN[KATEGORIEN.length - 1])) { a.kategorie = l.kat; renderBelegForm(); toast(`Kategorie „${l.kat}“ vom letzten Beleg übernommen.`); } } if (a.anlageId) syncAnlage(a); if (p === 'a.bezugId' && v) { const o = D.ausgaben.find(x => x.id === v); if (o) { a.gigId = o.gigId || ''; if (!o.anlageId) a.kategorie = o.kategorie; if (!a.lieferant) a.lieferant = o.lieferant; if (o.anlageId) toast('Die Rechnung gehört zu einer Anlage – passe dort ggf. die Anschaffungskosten an.'); } } if (p === 'a.status' || p === 'a.gigId' || p === 'a.bezugId') renderBelegForm(); renderListsSoft(); },
  an() { renderAnlageLive(); renderListsSoft(); },
  z() {}, rb(p, v, e) { if (p === 'rb.aktiv') return renderGigLive(); if (p === 'rb.datum') CX.rb.manuell = !!v && v !== CX.g.datum; const t = $('#barText'); if (t && CX.g) { const off = rechnungDaten(CX.g, D).total - gigCalc(CX.g, D.settings).bezahlt; t.textContent = barText(CX.g, off, CX.rb.datum || CX.g.datum); } }, gu() { renderGuSumme(); }, sig() {}, pr() { renderPreisSumme(); renderGigLive(); }, gv() { renderPreisSumme(); renderGigLive(); }, ra() { renderReSumme(); }, re() { renderReSumme(); }, kd() { renderListsSoft(); }
};
function renderListsSoft() { /* Listen im Hintergrund aktualisieren, wenn kein Modal-Fokus verloren geht */ }

// --- Modal ---
function modal(html, o = {}) {
  const root = $('#modalRoot'); const w = document.createElement('div'); w.className = 'mwrap'; w.innerHTML = `<div class="modal ${o.wide ? 'wide' : ''}" role="dialog" aria-modal="true"><button class="mx" data-act="mclose" aria-label="Schließen">${ico('x')}</button>${html}</div>`;
  root.appendChild(w); w.addEventListener('mousedown', e => { if (e.target === w) closeModal(); });
  w._onclose = o.onclose; document.body.classList.add('noscroll');
  const f = w.querySelector('input:not([type=checkbox]):not([disabled]),textarea'); if (f && !o.nofocus && matchMedia('(pointer:fine)').matches) setTimeout(() => f.focus(), 30);
  return w;
}
function closeModal() { const w = $('#modalRoot').lastElementChild; if (!w) return; w.remove(); if (w._onclose) w._onclose(); if (!$('#modalRoot').children.length) document.body.classList.remove('noscroll'); }
function frage(titel, text, ja, o = {}) {
  return new Promise(res => {
    const w = modal(`<h2>${esc(titel)}</h2><p>${text}</p><div class="row end"><button class="btn ghost" data-r="0">Abbrechen</button><button class="btn ${o.danger ? 'danger' : 'grad'}" data-r="1">${esc(ja)}</button></div>`, { nofocus: true, onclose: () => res(false) });
    w.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { w._onclose = null; closeModal(); res(b.dataset.r === '1'); });
  });
}

// --- Routing ---
const NAV = [['start', 'Übersicht', 'home'], ['gigs', 'Gigs', 'gigs'], ['kunden', 'Kunden', 'user'], ['belege', 'Ausgaben', 'beleg'], ['anlagen', 'Anlagen', 'box'], ['auswertung', 'Auswertung', 'chart'], ['einstellungen', 'Einstellungen', 'gear']];
function go(h) { if (location.hash.slice(1) === h) render(); else location.hash = h; }
// Eingebettet in den Website-Admin: dessen eigene Seiten (z. B. #bookings) und die leere Adresse (Dashboard) nicht anfassen
let EINGEBETTET = null;
function setzeEingebettet(fremd) { EINGEBETTET = fremd ? new Set(fremd) : null; }
function render() {
  if (!D) return;
  if (EINGEBETTET && (!location.hash.slice(1) || EINGEBETTET.has(location.hash.slice(1).split('-')[0]))) { const m0 = $('#main'); if (m0) m0.innerHTML = ''; return; }
  const h = location.hash.slice(1) || 'start'; const base = h.split('-')[0];
  if (UI.entsperrt && h !== 'gig-' + UI.entsperrt) UI.entsperrt = null;
  const act = { gig: 'gigs', kunde: 'kunden', verm: 'technik', location: 'technik', kundenwert: 'kunden', fahrten: 'kassa', steuer: 'auswertung', kennzahlen: 'auswertung', versicherungen: 'einstellungen', notfall: 'einstellungen' }[base] || base;
  if (EXT.vorRender) EXT.vorRender(base);
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === act || (act === 'mehr' && a.dataset.nav === 'mehr')));
  $$('.bnav [data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === act || (['kunden', 'belege', 'anlagen', 'einstellungen', 'privat', 'kassa', 'auswertung', 'technik', 'verm', 'location', 'musik', 'sparen', 'fahrten', 'kundenwert', 'steuer', 'kennzahlen', 'versicherungen', 'notfall'].includes(act) && a.dataset.nav === 'mehr')));
  const m = $('#main'); CX = { s: D.settings, a: CX.a, an: CX.an, z: CX.z, kd: CX.kd };
  if (base === 'gig') { const g = gigById(h.slice(4)); if (!g) return go('gigs'); if (!D.kunden.some(k => k.id === g.kundeId)) { g.kundeId = neuerKunde().id; save(); } CX.g = g; CX.k = kundeVon(D, g); m.innerHTML = viewGig(g); afterGig(g); }
  else { m.innerHTML = (VIEWS[base] || VIEWS.start)(); if (AFTER[base]) AFTER[base](); }
  if (EXT.nachRender) EXT.nachRender(base);
  window.scrollTo(0, 0); renderBanner();
}

// Eine Ansicht (Übersicht, Heute) als HTML für das Admin-Dashboard; null, solange die Daten noch laden
function ansichtHtml(name) {
  if (!D || !VIEWS[name]) return null;
  CX = { s: D.settings, a: CX.a, an: CX.an, z: CX.z, kd: CX.kd };
  return VIEWS[name]();
}
function ansichtNachher(name) { if (D && AFTER[name]) AFTER[name](); }

// --- Übersicht ---
const VIEWS = {}, AFTER = {};
VIEWS.start = () => {
  const h = todayISO(), J = jahrWerte(D, UI.jahr = new Date().getFullYear()), M = monatWerte(D, J.y, new Date().getMonth() + 1);
  const aktionen = D.gigs.map(g => ({ g, a: naechsteAktion(g, D) })).filter(x => x.a && x.a.label !== 'Erledigt' && !x.a.label.includes('alles bereit'))
    .sort((x, y) => (x.a.ton === 'warn' ? 0 : 1) - (y.a.ton === 'warn' ? 0 : 1) || x.g.datum.localeCompare(y.g.datum));
  const kommend = D.gigs.filter(g => !g.abgesagt && g.datum >= h).sort((a, b) => a.datum.localeCompare(b.datum)).slice(0, 8);
  const ku = Math.min(100, Math.round(J.ein / J.kuGrenze * 100));
  return `
  <section class="hero">
    <div><p class="eyebrow">${fmtWD(h)}, ${fmtDL(h)}</p><h1>Als Nächstes</h1></div>
    <div class="row"><button class="btn ghost" data-act="belegUpload">${ico('beleg')} Beleg hochladen</button><button class="btn ghost" data-act="nurRechnungNeu">+ Nur Rechnung</button><button class="btn ghost" data-act="anfrageEinfuegen">Anfrage einfügen</button><button class="btn grad" data-act="neueAnfrage">${ico('plus')} Neue Anfrage</button></div>
  </section>
  ${EXT.briefing ? EXT.briefing() : ''}
  ${(() => { const rk = rkGrenzen(D, J.y); return rk.pflicht ? `<a class="todoRow warn" href="#kassa"><div class="tx"><b>Registrierkassenpflicht prüfen</b><span>${J.y}: Umsatz ${eur(rk.umsatz)} und Barumsätze ${eur(rk.bar)} – beide Grenzen überschritten</span></div><span class="act">Ansehen →</span></a>` : ''; })()}
  ${faelligeRaten(D, toISO(new Date(Date.now() + 3 * 864e5))).map(({ a, rp }) => `<a class="todoRow ${rp.naechste.faellig < h ? 'warn' : ''}" href="#belege" data-act="belegEdit" data-id="${a.id}">${dateTile(rp.naechste.faellig)}<div class="tx"><b>Rate ${rp.naechste.nr}/${rp.n} ${rp.naechste.faellig < h ? 'überfällig' : 'fällig'}: ${esc(a.lieferant || 'Ratenkauf')}</b><span>${esc([a.beschreibung, eur(rp.naechste.offen), 'Rest ' + eur(rp.rest)].filter(Boolean).join(' · '))}</span></div><span class="act">Rate erfassen →</span></a>`).join('')}
  ${(EXT.startTodos || []).map(f => f()).join('')}
  <section class="todo">${aktionen.length ? aktionen.map(({ g, a }) => `
    <a class="todoRow ${a.ton}" href="#gig-${g.id}" data-sec="${a.ziel}">${dateTile(g.datum)}<div class="tx"><b>${esc(gigTitel(g))}</b><span>${esc(g.location.name || g.location.adresse || 'Ort offen')}</span></div><span class="act">${esc(a.label)} →</span></a>`).join('') : `<div class="empty card"><b>Alles erledigt.</b><span>Neue Anfragen aus WhatsApp, Social Media oder der Webseite legst du mit „Anfrage einfügen“ oder „Neue Anfrage“ an.</span></div>`}</section>
  <section class="grid kpis">
    ${kpi('Geldeingänge ' + MONATE[M.m - 1], M.sE, 'mon-ein')}${kpi('Bezahlte Ausgaben', M.sA, 'mon-aus')}${kpi('Differenz', M.diff, 'mon-ein', M.diff < 0 ? 'neg' : 'pos')}
    ${kpi('Offene Kundenforderungen', M.ford, 'mon-ford', M.ford ? 'warn' : '')}${kpi('Offene Lieferantenrechnungen', M.liefOffen, 'mon-lief', M.liefOffen ? 'warn' : '')}
    <a class="kpi ${kassaStand(D) < 0 ? 'neg' : ''}" href="#kassa"><span>Kassastand heute</span><b class="num">${eur(kassaStand(D))}</b></a>
  </section>
  <section class="card">
    <div class="ch"><h2>Kommende Gigs</h2><a class="lnk" href="#gigs">Alle Gigs →</a></div>
    ${kommend.length ? `<div class="strip">${kommend.map(g => { const p = gigPhase(g, D); return `<a class="gcard" href="#gig-${g.id}">${dateTile(g.datum, true)}<b>${esc(artLabel(g.art))}</b><span>${esc(kundeVon(D, g).name || '–')}</span>${chip(p.label, p.ton)}</a>`; }).join('')}</div>` : '<p class="mut">Noch keine kommenden Gigs.</p>'}
  </section>
  <section class="card ku">
    <div class="ch"><h2>Kleinunternehmergrenze ${J.y}</h2><span class="num">${eur(J.ein)} von ${eur(J.kuGrenze)}</span></div>
    <div class="bar"><i style="width:${ku}%"></i></div>
    <p class="mut small">Vereinnahmte Umsätze ${J.y}. Bis 55.000 € brutto bleibst du umsatzsteuerbefreit; bis 10 % darüber gilt die Befreiung noch bis Jahresende.</p>
  </section>`;
};
function kpi(label, c, drill, ton) { return `<button class="kpi ${ton || ''}" data-act="drill" data-d="${drill}" data-y="${new Date().getFullYear()}" data-m="${new Date().getMonth() + 1}"><span>${esc(label)}</span><b class="num">${eur(c)}</b></button>`; }

// --- Gigs-Liste ---
VIEWS.gigs = () => {
  const h = todayISO(), f = UI.gigFilter, q = UI.gigSuche.toLowerCase();
  let list = D.gigs.filter(g => {
    if (f === 'kommend' && (g.datum < h || g.abgesagt)) return false;
    if (f === 'vergangen' && (g.datum >= h || g.abgesagt)) return false;
    if (f === 'offen' && (g.abgesagt || gigWerte(g, D).offen <= 0 || !beauftragt(g))) return false;
    if (f === 'abgesagt' && !g.abgesagt) return false;
    if (q && !(gigTitel(g) + ' ' + g.location.name + ' ' + fmtD(g.datum)).toLowerCase().includes(q)) return false;
    return true;
  });
  list.sort((a, b) => f === 'vergangen' || f === 'alle' ? b.datum.localeCompare(a.datum) : a.datum.localeCompare(b.datum));
  return `<section class="hero"><h1>Veranstaltungen</h1><div class="row"><button class="btn ghost" data-act="nurRechnungNeu">+ Nur Rechnung</button><button class="btn ghost" data-act="anfrageEinfuegen">Anfrage einfügen</button><button class="btn grad" data-act="neueAnfrage">${ico('plus')} Neue Anfrage</button></div></section>
  <div class="filters"><div class="seg">${[['kommend', 'Kommend'], ['offen', 'Offene Beträge'], ['vergangen', 'Vergangen'], ['alle', 'Alle'], ['abgesagt', 'Abgesagt / weitervermittelt']].map(([k, l]) => `<button class="${f === k ? 'on' : ''}" data-act="gigFilter" data-f="${k}">${l}</button>`).join('')}</div>
  <input class="search" type="search" placeholder="Suchen: Kunde, Ort, Datum" value="${esc(UI.gigSuche)}" data-act-input="gigSuche"></div>
  ${f === 'abgesagt' && EXT.absageStatistik ? EXT.absageStatistik() : ''}
  <div class="list">${list.length ? list.map(gigRow).join('') : '<div class="empty card"><b>Keine Gigs in dieser Ansicht.</b></div>'}</div>`;
};
function gigRow(g) {
  const p = gigPhase(g, D), a = naechsteAktion(g, D), w = gigWerte(g, D);
  const ab = g.abgesagt && EXT.absageKurz ? EXT.absageKurz(g) : '';
  return `<a class="lrow" href="#gig-${g.id}">${g.datumOffen ? offenTile() : dateTile(g.datum)}<div class="tx"><b>${esc(gigTitel(g))}</b><span>${esc([g.location.name, g.beginn && g.ende ? g.beginn + '–' + g.ende : ''].filter(Boolean).join(' · ') || '–')}</span></div>
  <div class="st">${chip(p.label, p.ton)}${a && a.label !== 'Erledigt' ? `<small class="${a.ton}">${esc(a.label)}</small>` : ''}${ab ? `<small class="mut">${esc(ab)}</small>` : ''}</div><div class="am">${g.angebot ? money(w.verrechnet) : '<span class="mut">–</span>'}${w.offen > 0 && beauftragt(g) ? `<small class="warn">${eur(w.offen)} offen</small>` : ''}</div></a>`;
}

// --- Auftragsansicht ---
function gigHead(g) {
  const p = gigPhase(g, D), a = naechsteAktion(g, D);
  const ueber = !g.abgesagt && !g.datumOffen ? konflikte(D, g.datum, g).filter(e => e.schwer) : [];
  return `<section class="ghead" id="gigHead"><a class="back" href="#gigs">${ico('back')} Gigs</a>
  <div class="gh">${g.datumOffen ? offenTile() : dateTile(g.datum, true)}<div><p class="eyebrow">${g.datumOffen ? 'Datum noch offen' : `${fmtWD(g.datum)}, ${fmtDL(g.datum)}`}${g.beginn ? ' · ' + g.beginn + '–' + g.ende + ' Uhr' : ''}</p><h1>${esc(gigTitel(g))}</h1><div class="row">${chip(p.label, p.ton)}${ueber.length ? `<button class="chip red" data-act="scrollSec" data-sec="termin" title="${esc(ueber.map(e => e.text).join(' · '))}">Terminüberschneidung</button>` : ''}${g.angebot && g.angebot.nummer ? chip(g.angebot.nummer, '') : ''}${g.rechnung && g.rechnung.nummer ? chip(g.rechnung.nummer, '') : ''}${(EXT.kopfChips || []).map(f => f(g)).join('')}</div></div></div>
  ${a ? `<button class="btn ${a.ton === 'ok' ? 'ghost' : 'grad'} nextbtn" data-act="scrollSec" data-sec="${a.ziel}">${esc(a.label)} →</button>` : ''}</section>`;
}
function viewGig(g) {
  const live = g.datum === todayISO() || g.datum === addDays(todayISO(), -1);
  return `${gigHead(g)}
  <nav class="secnav">${[['eckdaten', 'Eckdaten'], ['angebot', 'Angebot'], ['nachrichten', 'Nachrichten'], ['ablauf', 'Ablauf'], ['nach', 'Nachbereitung'], ['technik', 'Technik'], ['zahlungen', 'Zahlungen'], ['spielzeit', 'Spielzeit'], ['rechnung', 'Rechnung'], ['mahnung', 'Erinnerungen'], ['ausgaben', 'Ausgaben'], ['verlauf', 'Verlauf']].map(([k, l]) => `<button data-act="scrollSec" data-sec="${k}">${l}</button>`).join('')}</nav>
  ${live && beauftragt(g) ? `<section class="card live"><div><b>Gig-Modus</b><span>Schnell erfassen während des Auftritts</span>${(EXT.liveInfo || []).map(f => f(g)).join('')}</div><div class="row"><button class="btn grad big" data-act="zahlung">+ Zahlung</button><button class="btn ghost big" data-act="scrollSec" data-sec="spielzeit">Zusatzzeit</button><button class="btn ghost big" data-act="scrollSec" data-sec="technik">Packliste</button><a class="btn grad big" href="#heute-${g.id}">Heute-Ansicht</a></div></section>` : ''}
  <div id="gigLiveTop"></div>
  <div class="gwrap${g.angebot ? ' livefirst' : ''}"><div class="gleft" id="gigForm">${gigForm(g)}</div><div class="gright" id="gigLive"></div></div>`;
}
function afterGig(g) { renderGigLive(); const s = sessionStorage_get('sec'); if (s) { sessionStorage_set('sec', ''); setTimeout(() => scrollSec(s), 60); } }
const _ss = {}; const sessionStorage_get = k => _ss[k]; const sessionStorage_set = (k, v) => { _ss[k] = v; };
function scrollSec(s) { const el = document.getElementById('sec-' + s); if (el) { el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1200); } }
function renderGig(keepScroll) { const y = window.scrollY; render(); if (keepScroll) window.scrollTo(0, y); }

// Gesperrt, sobald das Angebot unterschrieben bzw. (ohne Angebot) die Rechnung freigegeben ist – lässt sich bewusst entsperren
const gigGesperrt = g => (g.angebot && g.angebot.status === 'unterschrieben') ? 'Angebot unterschrieben' : (direkt(g) && g.rechnung && g.rechnung.status === 'freigegeben') ? 'Rechnung freigegeben' : '';
function gigForm(g) {
  CX.artPrev = g.art;
  const gesperrt = gigGesperrt(g), locked = gesperrt && UI.entsperrt !== g.id;
  const L = locked ? { dis: true } : {};
  const kOpts = [['', '— neuer Kunde —'], ...D.kunden.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(k => [k.id, k.name || '(ohne Name)'])];
  const t = D.settings.tarife[tarifId(g)];
  const sh = g.show;
  return `<section class="card" id="sec-eckdaten">
    <div class="ch"><h2>Eckdaten</h2>${locked ? `<span class="chip green">${gesperrt} – Leistungen gesperrt</span><button class="btn ghost sm" data-act="gigEntsperren">${ico('edit')} Trotzdem bearbeiten</button>` : gesperrt ? `<span class="chip amber">Nachträgliche Bearbeitung</span><button class="btn ghost sm" data-act="gigSperren">Fertig – wieder sperren</button>` : ''}</div>
    ${EXT.absageInfo ? EXT.absageInfo(g) : ''}
    <h3>Kunde</h3>
    <div class="f2">${fld('Kunde auswählen', 'g.kundeId', { type: 'select', opts: kOpts })}${fld('Name', 'k.name', { ph: 'z. B. Anna & Markus Huber' })}</div>
    <div class="f3">${fld('Anrede auf Dokumenten', 'k.anrede', { type: 'select', opts: ANREDEN })}${fld('Kundennummer', 'k.nr', { cls: 'sm' })}${fld('Land', 'k.land', { ph: 'Österreich' })}</div>
    <div class="f2">${fld('Telefon', 'k.telefon', { type: 'tel' })}${fld('E-Mail', 'k.email', { type: 'email' })}</div>
    <div class="f3">${fld('Straße', 'k.strasse')}${fld('PLZ', 'k.plz', { cls: 'sm' })}${fld('Ort', 'k.ort')}</div>
    <div class="f2">${fld('Firma (optional)', 'k.firma')}${fld('UID Kunde (optional)', 'k.uid')}</div>
    ${fld('Abweichender Rechnungsempfänger', 'g.reAbweichend', { type: 'bool' })}
    ${g.reAbweichend ? `<div class="sub"><div class="f2">${fld('Name / Firma', 'g.re.name')}${fld('Zusatz (z. H.)', 'g.re.zusatz')}</div><div class="f3">${fld('Straße', 'g.re.strasse')}${fld('PLZ', 'g.re.plz', { cls: 'sm' })}${fld('Ort', 'g.re.ort')}</div>${fld('UID (bei Firmen über 10.000 €)', 'g.re.uid')}</div>` : ''}
    <h3>Anfrage & Termin</h3>
    <div class="f2">${fld('Anfragekanal', 'g.kanal', { type: 'select', opts: KANAELE.map(k => [k, k]) })}${fld('Veranstaltungsart', 'g.art', { type: 'select', opts: [...artenListe().map(a => [a.id, a.label]), ...(locked ? [] : [['__neu', '+ Eigene Veranstaltungsart …']])], ...L })}</div>
    ${fld('Bezeichnung auf Angebot & Rechnung (optional)', 'g.titel', { ph: 'z. B. Disco-Hits & Schlager Party', hint: `<span id="titelVorschau">${esc('„… für das Auflegen bei ' + anlassText(g) + ' am ' + fmtD(g.datum) + '“')}</span>` })}
    <div class="f3e">${fld('Datum', 'g.datum', { type: 'date', ...L })}${fld('Beginn', 'g.beginn', { type: 'time', ...L })}${fld('Ende', 'g.ende', { type: 'time', ...L })}</div>
    <div id="sec-termin">${EXT.terminBlock ? EXT.terminBlock(g) : ''}</div>
    <div class="f2">${fld('Gebuchte DJ-Stunden', 'g.stunden', { t: 'num', ...L, hint: 'aus der Spielzeit berechnet, änderbar' })}${fld('Tarif', 'g.tarifOverride', { type: 'select', opts: [['', 'Automatisch nach Art'], ['premium', D.settings.tarife.premium.label], ['standard', D.settings.tarife.standard.label]], ...L, hint: `${esc(t.label)}: ${eur(C(t.std))}/Std. · Vorbereitung ${eur(C(t.vor))} · Verlängerung ${eur(C(t.verl))}` })}</div>
    <div id="sec-location">${EXT.locationFeld ? EXT.locationFeld(g) : `<div class="f2">${fld('Location', 'g.location.name', { ph: 'z. B. Schloss Velden' })}${fld('Adresse', 'g.location.adresse')}</div>`}</div>
    <h3>Leistungen</h3>
    <div class="f2">${fld('Verrechenbare Kilometer (gesamt)', 'g.km', { t: 'num', ...L, hint: 'wird 1:1 übernommen, keine Verdoppelung' })}<div class="fld"><span>&nbsp;</span>${fld('Eigene DJ-Technik (' + eur(C(D.settings.technik)) + ')', 'g.technik', { type: 'bool', ...L })}</div></div>
    ${fld('Externe Showtechnik (Licht, Bühne, Mikrofone)', 'g.show.aktiv', { type: 'bool', ...L })}
    ${sh.aktiv ? `<div class="sub">
      <div class="f2">${fld('Status', 'g.show.status', { type: 'select', opts: [['angefragt', 'Angebot der Firma angefragt'], ['angebot', 'Angebot liegt vor']], ...L })}${fld('Showtechnik-Firma', 'g.show.lieferant', L)}</div>
      <div class="f2">${fld('Beschreibung im Kundenangebot', 'g.show.beschreibung', L)}${sh.status === 'angebot' ? fld('Preis laut Angebot der Firma', 'g.show.einkauf', { t: 'eur', pre: '€', ...L }) : '<div class="fld"><span>&nbsp;</span><p class="hintbox">Sobald das Angebot der Showtechnikfirma da ist, Status umstellen und Preis eintragen.</p></div>'}</div>
      <div id="showCalc"></div></div>` : ''}
    <h3>Weitere Positionen <small class="mut">optional</small></h3>
    <div id="extraList">${(g.extra || []).map((x, i) => `<div class="f4">${fld('Bezeichnung', `g.extra.${i}.text`, L)}${fld('Menge', `g.extra.${i}.menge`, { t: 'num', cls: 'sm', ...L })}${fld('Einheit', `g.extra.${i}.einheit`, { cls: 'sm', ...L })}${fld('Preis', `g.extra.${i}.preis`, { t: 'eur', pre: '€', ...L })}${locked ? '' : `<button class="ib" data-act="extraDel" data-i="${i}" aria-label="Entfernen">${ico('x')}</button>`}</div>`).join('')}</div>
    ${locked ? '' : '<button class="btn ghost sm" data-act="extraAdd">+ Position</button>'}
    <h3>Gesprächsnotizen</h3>
    ${fld('', 'g.notizen', { type: 'area', rows: 5, ph: 'Wünsche, Ablauf, Musikstil, Ansprechpartner vor Ort …' })}
    <div class="row end dangerzone"><button class="btn ghost sm" data-act="gigAbsagen">${g.abgesagt ? 'Absage zurücknehmen' : 'Absagen / weitervermitteln'}</button><button class="btn ghost sm danger" data-act="gigDel">Gig löschen</button></div>
  </section>`;
}

function renderGigLive() {
  const g = CX.g; if (!g || !$('#gigLive')) return;
  const S = D.settings, c = gigCalc(g, S), w = gigWerte(g, D), h = todayISO();
  const sc = $('#showCalc'); if (sc && g.show.aktiv && g.show.status === 'angebot') { const ek = C(g.show.einkauf), vk = Math.round(ek * (1 + S.showAufschlag / 100)); sc.innerHTML = `<p class="intern">Kundenpreis <b class="num">${eur(vk)}</b> = ${eur(ek)} × ${(1 + S.showAufschlag / 100).toFixed(2).replace('.', ',')} <span>· Aufschlag ${eur(vk - ek)} · nur intern sichtbar</span></p>`; }
  const a = g.angebot; const ver = vereinbart(g, S); const sign = beauftragt(g), signiert = a && a.status === 'unterschrieben';
  const geaendert = angebotGeaendert(g, S);
  const eigenePreise = Object.values(g.preise || {}).some(gesetzt);
  const showWait = g.show.aktiv && g.show.status === 'angefragt';
  // Auf einen Blick
  const blick = `<section class="card blick" id="sec-uebersicht"><div class="b3">
    ${sign || g.zahlungen.length ? `<div><span>Kunden-Zahlungsstatus</span><b class="num">${eur(w.offen > 0 ? w.offen : 0)}</b><small>offen · verrechnet ${eur(w.verrechnet)} · bezahlt ${eur(c.bezahlt)}${w.offen < 0 ? ` · Guthaben ${eur(-w.offen)}` : ''}</small></div>` : `<div><span>Angebotssumme</span><b class="num">${eur(ver.summe)}</b><small>noch nicht beauftragt – nichts verrechnet</small></div>`}
    <div><span>${sign ? 'Ergebnis des Gigs' : 'Kalkuliertes Ergebnis'}</span><b class="num ${w.ergebnis < 0 ? 'neg' : ''}">${eur(w.ergebnis)}</b><small>Erlös ${eur(w.erloes)} − Kosten ${eur(w.kosten)}</small></div>
    <div><span>Geldstand des Gigs</span><b class="num ${w.geldstand < 0 ? 'neg' : ''}">${eur(w.geldstand)}</b><small>erhalten ${eur(c.bezahlt)} − bezahlte Ausgaben ${eur(w.kostenBez)}</small></div>
  </div></section>`;
  // Angebot
  const posT = pos => `<table class="tbl pos"><tbody>${pos.map(p => `<tr><td><b>${esc(p.text)}</b><small>${esc(p.detail)}</small>${p.intern ? `<small class="intern">intern: Einkauf ${eur(p.intern.einkauf)} + ${S.showAufschlag} % = ${eur(p.betrag)} (Aufschlag ${eur(p.intern.aufschlag)})</small>` : ''}</td><td class="r nw">${fmtNum(Math.round(p.menge * 100), p.menge % 1 ? 2 : 0)} ${esc(p.einheit)} × ${eur(p.preis)}</td><td class="r nw"><b>${eur(p.betrag)}</b></td></tr>`).join('')}</tbody><tfoot><tr><td colspan="2">Angebotssumme</td><td class="r nw">${eur(ver.summe)}</td></tr></tfoot></table>`;
  let aBtns = '';
  const reFrei = g.rechnung && g.rechnung.status === 'freigegeben';
  const preisBtn = (!signiert && !reFrei) || UI.entsperrt === g.id ? `<button class="btn ghost" data-act="preise">Preise & Positionen</button>` : '';
  if (!a) aBtns = `${preisBtn}<button class="btn ghost" data-act="nurRechnung">Nur Rechnung (ohne Angebot)</button><button class="btn grad" data-act="angebotNeu"${showWait ? ' disabled' : ''}>Angebot erstellen</button>${showWait ? '<p class="hintbox">Wartet auf das Angebot der Showtechnikfirma.</p>' : ''}`;
  else if (a.status === 'direkt') aBtns = `${preisBtn}${reFrei ? '' : '<button class="btn ghost" data-act="angebotStatt">Doch mit Angebot arbeiten</button>'}`;
  else if (a.status === 'entwurf') aBtns = `${preisBtn}<button class="btn ghost" data-act="angebotPdf">PDF-Vorschau</button><button class="btn grad" data-act="angebotSenden"${showWait ? ' disabled' : ''}>Freigeben & per E-Mail senden</button><button class="btn ghost" data-act="signieren"${showWait ? ' disabled' : ''}>Vor Ort unterschreiben</button>`;
  else if (a.status === 'gesendet') aBtns = `${geaendert ? '<p class="hintbox warn">Die Eckdaten wurden nach dem Versand geändert. Erstelle eine neue Version, damit Angebot und Auftrag übereinstimmen.</p><button class="btn grad" data-act="angebotVersion">Neue Version erstellen</button>' : ''}${preisBtn}<button class="btn ghost" data-act="angebotPdf">PDF ansehen</button><button class="btn ${geaendert ? 'ghost' : 'grad'}" data-act="signieren">Vor Ort unterschreiben</button><button class="btn ghost" data-act="signUpload">Unterschriebenes PDF hochladen</button><button class="btn ghost" data-act="angebotSenden">Erneut senden</button>`;
  else aBtns = `${geaendert ? `<div class="hintbox warn">Die Leistungen weichen jetzt vom unterschriebenen Angebot ab: vereinbart ${eur(a.summe)}, neu ${eur(angebotLive(g, S).summe)}.${reFrei ? ' Die freigegebene Rechnung bleibt unverändert.' : ''}<div class="row"><button class="btn grad sm" data-act="angebotUebernehmen">Änderung übernehmen</button><button class="btn ghost sm" data-act="angebotVersionNeu">Neue Version zum Unterschreiben</button></div><small class="mut">„Übernehmen“: abgerechnet wird ab jetzt der neue Stand – das unterschriebene PDF bleibt als Original erhalten.</small></div>` : ''}${preisBtn}<button class="btn ghost" data-act="signOpen">Unterschriebene Fassung öffnen</button><button class="btn ${(a.signiert.versandt || []).length ? 'ghost' : 'grad'}" data-act="signSenden">An Kunde & mich senden</button>`;
  const angebot = `<section class="card" id="sec-angebot"><div class="ch"><h2>${direkt(g) ? 'Leistungen' : 'Angebot'}</h2>${a && a.status === 'direkt' ? chip('Ohne Angebot – direkt verrechnet', 'violet') : a ? chip(a.nummer + (a.version > 1 ? ' · V' + a.version : ''), '') + chip({ entwurf: 'Entwurf', gesendet: 'Gesendet ' + fmtD((a.gesendet || []).slice(-1)[0]?.datum || a.datum), unterschrieben: 'Unterschrieben' }[a.status], { entwurf: 'blue', gesendet: 'violet', unterschrieben: 'green' }[a.status]) : chip('noch nicht erstellt', 'mut')}</div>
    ${a && a.status !== 'direkt' ? (signiert && UI.entsperrt !== g.id ? `<p class="small mut">Angebotsdatum ${fmtD(a.datum)} · gültig bis ${fmtD(angebotGueltig(a))}</p>` : `<div class="f2 adat">${fld('Angebotsdatum', 'g.angebot.datum', { type: 'date', hint: a.status === 'gesendet' ? 'Gilt ab dem nächsten Versenden – das schon gesendete PDF bleibt unverändert.' : a.datumManuell ? '' : 'Wird beim Versenden auf den Versandtag gesetzt – außer du trägst hier selbst ein Datum ein.' })}${fld('Gültig bis', 'g.angebot.gueltigBis', { type: 'date', hint: `<span id="aGueltigHint">${gueltigHint(a)}</span>` })}</div>`) : ''}
    ${posT(ver.pos)}
    <p class="small mut">Verlängerung: ${eur(ver.tarif.verl)} je angefangener Stunde – nicht in der Summe enthalten.${eigenePreise ? ' <span class="chip violet">eigene Preise</span>' : ''}</p>
    ${direkt(g) ? '<p class="small mut">Leistungen für die Rechnung – ohne Angebot, Unterschrift und Skonto.</p>' : ''}<div class="vari"${direkt(g) ? ' hidden' : ''}><div class="${g.zahlungsweise === 'regulaer' ? 'on' : ''}"><b>Regulär</b><span>${eur(c.anz)} bis ${fmtD(c.frist)}<br>${eur(c.rest)} am ${fmtD(g.datum)}</span></div><div class="${g.zahlungsweise === 'voraus' ? 'on' : ''}"><b>Vorauszahlung −${S.skonto} %</b><span>${eur(c.voraus)} bis ${fmtD(c.frist)}<br>Skonto ${eur(c.skontoC)}</span></div></div>
    ${EXT.angebotFelder ? EXT.angebotFelder(g) : ''}
    ${signiert ? `<div class="signed"><b>Unterschrieben am ${fmtD(a.signiert.datum)}${a.signiert.zeit ? ', ' + a.signiert.zeit + ' Uhr' : ''}</b><span>${esc(a.signiert.art)}${a.signiert.kundeName ? ' · ' + esc(a.signiert.kundeName) : ''}</span>${a.signiert.sha ? `<small>Prüfsumme SHA-256: ${a.signiert.sha.slice(0, 16)}…</small>` : ''}${(a.signiert.versandt || []).map(v => `<small>Versendet ${fmtD(v.datum)} an ${esc(v.an)}</small>`).join('')}</div>` : ''}
    <div class="row">${aBtns}</div></section>`;
  // Zahlungen
  const fl = c.f.map(x => { const ue = x.offen > 0 && x.faellig < h; return `<tr><td><b>${esc(x.label)}</b><small>fällig ${fmtD(x.faellig)}</small></td><td class="r nw">${eur(x.betrag)}</td><td class="r">${x.offen <= 0 ? chip('bezahlt', 'green') : ue ? chip('überfällig', 'red') : x.bezahlt ? chip(eur(x.offen) + ' offen', 'amber') : chip('offen', '')}</td></tr>`; }).join('');
  const zahlungen = `<section class="card" id="sec-zahlungen"><div class="ch"><h2>Zahlungen</h2><div class="seg sm"${direkt(g) ? ' hidden' : ''}>${[['regulaer', 'Regulär'], ['voraus', 'Vorauszahlung']].map(([k, l]) => `<button class="${g.zahlungsweise === k ? 'on' : ''}" data-act="zweise" data-v="${k}">${l}</button>`).join('')}</div></div>
    <table class="tbl"><tbody>${fl}</tbody></table>
    <p class="small ${c.skontoOK ? 'okc' : c.skontoVerpasst ? 'warnc' : 'mut'}"${direkt(g) ? ' hidden' : ''}>${c.skontoOK ? `✓ ${S.skonto} % Skonto angewendet (${eur(c.skontoC)}) – Vorauszahlung rechtzeitig eingegangen.` : c.skontoVerpasst ? `Skontofrist (${fmtD(c.frist)}) ohne vollständige Zahlung abgelaufen – es gilt die reguläre Zahlung.` : `Skonto möglich bei vollständiger Zahlung von ${eur(c.voraus)} bis ${fmtD(c.frist)}.`}</p>
    <h3>Erhaltene Zahlungen</h3>
    ${g.zahlungen.length ? `<table class="tbl"><tbody>${g.zahlungen.slice().sort((x, y) => x.datum.localeCompare(y.datum)).map(z => `<tr${z.betrag < 0 ? ' class="warnc"' : ''}><td>${fmtD(z.datum)}${z.art === 'bar' ? ' <span class="chip">bar</span>' : ''}<small>${esc(z.notiz || (z.betrag < 0 ? 'Rückzahlung' : ''))}</small></td><td class="r nw"><b>${eur(z.betrag)}</b></td><td class="r nw"><button class="ib" data-act="zahlEdit" data-id="${z.id}" aria-label="Zahlung bearbeiten">${ico('edit')}</button><button class="ib" data-act="zahlDel" data-id="${z.id}" aria-label="Zahlung löschen">${ico('x')}</button></td></tr>`).join('')}</tbody></table>` : '<p class="mut small">Noch keine Zahlung erfasst.</p>'}
    <div class="totals"><div><span>Verrechnet</span><b class="num">${eur(w.verrechnet)}</b></div><div><span>Bezahlt</span><b class="num">${eur(c.bezahlt)}</b></div><div class="${w.offen > 0 ? 'warn' : 'ok'}"><span>${w.offen < 0 ? 'Guthaben' : 'Offen'}</span><b class="num">${eur(Math.abs(w.offen))}</b></div></div>
    <div class="row"><button class="btn grad" data-act="zahlung"${!a ? ' disabled' : ''}>+ Zahlung erfassen</button>${w.offen > 0 && a && EXT.zahlQr ? EXT.zahlQr(g, w.offen) : ''}${w.offen < 0 ? `<button class="btn ghost" data-act="rueckzahlung">Rückzahlung ${eur(-w.offen)} erfassen</button>` : ''}</div></section>`;
  // Spielzeit
  const vl = g.verl, vh = verlStunden(vl.minuten), rLock = g.rechnung && g.rechnung.status === 'freigegeben' && UI.entsperrt !== g.id;
  const spiel = `<section class="card" id="sec-spielzeit"><div class="ch"><h2>Spielzeit & Verlängerung</h2>${vl.bestaetigt ? chip('bestätigt ' + fmtD(vl.datum), 'green') : g.datum <= h ? chip('zu bestätigen', 'amber') : ''}</div>
    <p class="mut small">Gebucht: ${fmtNum(Math.round(g.stunden * 100), g.stunden % 1 ? 2 : 0)} Std.${g.beginn ? ` (${g.beginn}–${g.ende} Uhr)` : ''}. Die erste zusätzliche Minute löst eine volle Verlängerungsstunde aus.</p>
    <div class="verl"><div class="stepper">${rLock ? '' : '<button data-act="vmin" data-d="-15">−15</button><button data-act="vmin" data-d="-5">−5</button>'}<label><input id="vmin" type="number" min="0" step="1" inputmode="numeric" value="${vl.minuten}"${rLock ? ' disabled' : ''} data-act-input="vminSet"><span>Min.</span></label>${rLock ? '' : '<button data-act="vmin" data-d="5">+5</button><button data-act="vmin" data-d="15">+15</button>'}</div>
    <div class="vres"><b class="num">${vh} Std. = ${eur(vh * ver.tarif.verl)}</b><span>${vl.minuten > 0 ? `${vl.minuten} Min. → ${vh} angefangene Std. à ${eur(ver.tarif.verl)}` : 'keine Zusatzzeit, keine Gebühr'}</span></div></div>
    ${rLock ? '<p class="small mut">Rechnung freigegeben – Spielzeit gesperrt. <button class="lnk" data-act="gigEntsperren">Trotzdem bearbeiten</button></p>' : `<div class="row">${g.datum === h && g.ende ? '<button class="btn ghost" data-act="vjetzt">Bis jetzt gespielt</button>' : ''}<button class="btn ${vl.bestaetigt ? 'ghost' : 'grad'}" data-act="vbest"${!sign ? ' disabled' : ''}>${vl.bestaetigt ? 'Erneut bestätigen' : 'Spielzeit bestätigen'}</button></div>`}</section>`;
  // Rechnung
  const r = g.rechnung; let rBody = '';
  if (g.abgesagt && !r) rBody = EXT.stornoBlock ? EXT.stornoBlock(g) : '<p class="mut">Abgesagt.</p>';
  else if (!sign) rBody = `<p class="mut">Die Rechnung entsteht nach dem Auftritt aus dem unterschriebenen Angebot.</p>${!a ? '<div class="row"><button class="btn ghost" data-act="nurRechnung">Nur Rechnung erstellen (ohne Angebot)</button></div>' : ''}`;
  else if (!r) rBody = `<p class="mut small">${direkt(g) ? 'Bereit zur Erstellung.' : g.datum > h ? 'Nach dem Auftritt erstellen.' : vl.bestaetigt ? 'Bereit zur Erstellung.' : 'Tipp: zuerst die Spielzeit bestätigen.'}</p><div class="row"><button class="btn ${g.datum <= h ? 'grad' : 'ghost'}" data-act="reNeu">Rechnung erstellen</button></div>`;
  else {
    const rd = r.status === 'freigegeben' ? r.snap : rechnungDaten(g, D); const bezLive = c.bezahlt; const gsum = c.gutschrift || 0; const offLive = rd.total - gsum - bezLive;
    rBody = `<table class="tbl pos"><tbody>${rd.pos.map(p => `<tr><td><b>${esc(p.text)}</b><small>${esc(p.detail || '')}${p.zusatz && !r.storno ? ' Zusatzposition' : ''}${p.angepasst ? ` · angepasst (Angebot ${eur(p.orig)})` : ''}</small></td><td class="r nw">${fmtNum(Math.round(p.menge * 100), p.menge % 1 ? 2 : 0)} × ${eur(p.preis)}</td><td class="r nw">${eur(p.betrag)}</td></tr>`).join('')}</tbody><tfoot>
      ${rd.skonto ? `<tr><td colspan="2">Zwischensumme</td><td class="r nw">${eur(rd.brutto)}</td></tr><tr class="okc"><td colspan="2">abzgl. ${S.skonto} % Skonto auf ${eur(rd.skontoBasis)}</td><td class="r nw">−${eur(rd.skonto)}</td></tr>` : ''}
      <tr><td colspan="2">Rechnungsbetrag</td><td class="r nw">${eur(rd.total)}</td></tr>${(g.gutschriften || []).map(x => `<tr class="okc"><td colspan="2">abzgl. Gutschrift ${esc(x.nummer)} vom ${fmtD(x.datum)}</td><td class="r nw">−${eur(x.total)}</td></tr>`).join('')}<tr class="muted"><td colspan="2">Bereits erhalten${g.zahlungen.some(z => z.betrag < 0) ? ' (abzgl. Rückzahlungen)' : ''}</td><td class="r nw">−${eur(bezLive)}</td></tr><tr class="${offLive > 0 ? 'warnc' : 'okc'}"><td colspan="2">${offLive > 0 ? 'Noch zu zahlen' : offLive < 0 ? 'Guthaben' : 'Vollständig bezahlt'}</td><td class="r nw">${eur(Math.abs(offLive))}</td></tr></tfoot></table>
      ${rd.total > 1000000 && !(empfaenger(D, g)[4]) ? '<p class="hintbox warn">Über 10.000 €: bei Firmenkunden die UID des Empfängers ergänzen.</p>' : ''}
      ${!S.firma.iban ? '<p class="hintbox warn">Bankverbindung fehlt – bitte unter Einstellungen ergänzen.</p>' : ''}
      ${r.status !== 'freigegeben' && r.nummer ? `<p class="hintbox">Du bearbeitest die Rechnung <b>${esc(r.nummer)}</b>. Die Nummer bleibt gleich – nach „Prüfen & freigeben“ ersetzt die neue Fassung die alte${(r.gesendet || []).length ? '; schick sie dem Kunden danach erneut' : ''}.</p>` : ''}
      ${r.status !== 'freigegeben' ? `<div class="f2 adat">${fld('Rechnungsdatum', 'g.rechnung.datum', { type: 'date', hint: 'Leer lassen = Tag der Freigabe' })}<div></div></div>` : ''}
      ${r.status !== 'freigegeben' ? barBlock(g, rd, offLive) : r.barText ? `<p class="hintbox ok">${esc(r.barText)}</p>` : ''}
      <div class="row">${r.status !== 'freigegeben' ? '<button class="btn ghost" data-act="reBearb">Positionen & Preise bearbeiten</button><button class="btn ghost" data-act="rePdf">PDF-Vorschau</button><button class="btn grad" data-act="reFrei">Prüfen & freigeben</button>' + (r.nummer ? '<button class="btn ghost sm danger" data-act="reKorrekturAbbrechen">Bearbeitung abbrechen</button>' : '<button class="btn ghost sm danger" data-act="reVerwerfen">Entwurf löschen</button>') : `<button class="btn ghost" data-act="reOpen">PDF öffnen</button><button class="btn ${(r.gesendet || []).length ? 'ghost' : 'grad'}" data-act="reSenden">Per E-Mail senden</button>${rd.total - gsum > 0 ? '<button class="btn ghost" data-act="guNeu">Gutschrift erstellen</button>' : ''}<button class="btn ghost sm" data-act="reKorrektur">${ico('edit')} Rechnung bearbeiten</button><button class="btn ghost sm danger" data-act="reDel">Rechnung löschen</button>`}</div>
      ${(g.gutschriften || []).length ? `<h3>Gutschriften</h3><table class="tbl"><tbody>${g.gutschriften.map(x => `<tr><td><b>${esc(x.nummer)}</b><small>${fmtD(x.datum)} · ${x.art === 'storno' ? 'Storno' : 'Teilgutschrift'}${x.grund ? ' · ' + esc(x.grund) : ''}${(x.gesendet || []).length ? ' · gesendet ' + fmtD(x.gesendet.slice(-1)[0].datum) : ''}</small></td><td class="r nw">−${eur(x.total)}</td><td class="r nw"><button class="btn ghost sm" data-act="guOpen" data-id="${x.id}">PDF</button> <button class="btn ${(x.gesendet || []).length ? 'ghost' : 'grad'} sm" data-act="guSenden" data-id="${x.id}">Senden</button> <button class="btn ghost sm" data-act="guEdit" data-id="${x.id}" aria-label="Gutschrift bearbeiten">${ico('edit')}</button> <button class="btn ghost sm danger" data-act="guDel" data-id="${x.id}" aria-label="Gutschrift löschen">${ico('x')}</button></td></tr>`).join('')}</tbody></table>` : ''}
      ${(r.gesendet || []).map(v => `<small class="mut">Versendet ${fmtD(v.datum)} an ${esc(v.an)}</small>`).join('<br>')}`;
  }
  const rechnung = `<section class="card" id="sec-rechnung"><div class="ch"><h2>${r && r.storno ? 'Stornorechnung' : 'Rechnung'}</h2>${r ? chip(r.status === 'freigegeben' ? r.nummer : r.nummer ? r.nummer + ' · wird bearbeitet' : 'Entwurf', r.status === 'freigegeben' ? 'violet' : r.nummer ? 'amber' : 'blue') : ''}</div>${rBody}</section>`;
  // Mahnwesen
  const st = mahnStufen(g, D);
  const stLbl = { geplant: ['geplant', ''], entwurf: ['zur Freigabe', 'amber'], versandt: ['versendet', 'violet'], verworfen: ['verworfen', 'mut'], erledigt: ['erledigt – bezahlt', 'green'], abgelaufen: ['übersprungen', 'mut'] };
  const mahn = `<section class="card" id="sec-mahnung"><div class="ch"><h2>Erinnerungen & Mahnungen</h2></div>
    ${st.length ? `<table class="tbl"><tbody>${st.map(s => `<tr><td><b>${esc(s.typ)}</b><small>${s.status === 'versandt' ? `am ${fmtD(s.datum)} über ${eur(s.gesendetBetrag)}` : `ab ${fmtD(s.ab)}`}</small></td><td class="r">${chip(...stLbl[s.status])}</td><td class="r">${s.status === 'entwurf' ? `<button class="btn grad sm" data-act="mahnOpen" data-k="${s.key}">Ansehen & freigeben</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="mut small">Erinnerungen werden nach der Unterschrift automatisch geplant: Anzahlung (spätestens 3 Tage vor dem Gig), Erinnerung 3 Tage und 1. Mahnung 7 Tage nach dem Gig – nur wenn noch etwas offen ist.</p>'}</section>`;
  // Ausgaben
  const k = D.ausgaben.filter(x => x.gigId === g.id);
  const ausg = `<section class="card" id="sec-ausgaben"><div class="ch"><h2>Ausgaben zum Gig</h2><span class="num">${eur(w.kosten)}</span></div>
    ${g.show.aktiv && g.show.status === 'angebot' ? `<p class="small mut">Showtechnik-Angebot (${eur(C(g.show.einkauf))}) dient nur zur Kalkulation. Als Aufwand zählt die Lieferantenrechnung.</p>` : ''}
    ${k.length ? `<table class="tbl"><tbody>${k.map(x => `<tr data-act="belegEdit" data-id="${x.id}" class="click"><td><b>${esc(x.lieferant || 'Beleg')}</b>${x.beschreibung ? `<small class="bdesc">${esc(x.beschreibung)}</small>` : ''}<small>${esc(x.belegNr || '')} · ${fmtD(x.belegDatum)} · ${esc(x.kategorie)}</small></td><td class="r nw">${eur(x.betrag)}</td><td class="r">${istRaten(x) ? ratenChip(x) : chip(x.typ === 'gutschrift' ? (x.status === 'bezahlt' ? 'Gutschrift erhalten' : 'Gutschrift offen') : x.status === 'bezahlt' ? 'bezahlt' : 'offen', x.status === 'bezahlt' ? 'green' : 'amber')}</td></tr>`).join('')}</tbody></table>` : '<p class="mut small">Noch keine Ausgaben zugeordnet.</p>'}
    <div class="row"><button class="btn ghost" data-act="belegUpload" data-gig="${g.id}">Beleg hochladen</button></div></section>`;
  const verlauf = `<section class="card" id="sec-verlauf"><div class="ch"><h2>Verlauf</h2></div>${g.verlauf.length ? `<ul class="vl">${g.verlauf.map(v => `<li><time>${esc(fmtD(v.ts.slice(0, 10)) + ' ' + v.ts.slice(11))}</time>${esc(v.text)}</li>`).join('')}</ul>` : '<p class="mut small">Noch keine Einträge.</p>'}<p class="small mut">Angelegt ${esc(g.created)} · Kanal ${esc(g.kanal)}</p></section>`;
  $('#gigLiveTop').innerHTML = blick;
  $('#gigLive').innerHTML = angebot + (EXT.nachrichtenKarte ? EXT.nachrichtenKarte(g) : '') + (EXT.ablaufKarte ? EXT.ablaufKarte(g) : '') + (EXT.nachKarte ? EXT.nachKarte(g) : '') + (EXT.technikKarte ? EXT.technikKarte(g) : '') + zahlungen + spiel + rechnung + mahn + ausg + verlauf;
  (EXT.nachGigLive || []).forEach(f => f(g));
}

// --- Kunden ---
VIEWS.kunden = () => {
  const list = D.kunden.slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  return `<section class="hero"><h1>Kunden</h1><div class="row">${EXT.kundenwert ? '<a class="btn ghost" href="#kundenwert">Kundenwert & Stammkunden</a>' : ''}<button class="btn grad" data-act="kundeNeu">${ico('plus')} Kunde</button></div></section>
  <div class="list">${list.length ? list.map(k => { const gs = D.gigs.filter(g => g.kundeId === k.id); const off = gs.reduce((s, g) => s + Math.max(0, beauftragt(g) ? gigWerte(g, D).offen : 0), 0); return `<button class="lrow" data-act="kundeEdit" data-id="${k.id}"><div class="av">${esc((k.name || '?').slice(0, 1).toUpperCase())}</div><div class="tx"><b>${esc(k.name || '(ohne Name)')}</b><span>${esc([k.telefon, k.email, k.ort].filter(Boolean).join(' · ') || '–')}</span></div><div class="st"><small>${gs.length} Gig${gs.length === 1 ? '' : 's'}</small></div><div class="am">${off ? `<small class="warn">${eur(off)} offen</small>` : ''}</div></button>`; }).join('') : '<div class="empty card"><b>Noch keine Kunden.</b><span>Kunden entstehen automatisch mit jeder neuen Anfrage.</span></div>'}</div>`;
};
const ANREDEN = [['', 'Sehr geehrte Damen und Herren'], ['frau', 'Frau'], ['herr', 'Herr'], ['familie', 'Familie'], ['paar', 'Brautpaar']];
function kundeModal(k) {
  CX.kd = k; const gs = D.gigs.filter(g => g.kundeId === k.id).sort((a, b) => b.datum.localeCompare(a.datum));
  modal(`<h2>${esc(k.name || 'Kunde')}</h2>
    <div class="f2">${fld('Name', 'kd.name')}${fld('Firma', 'kd.firma')}</div><div class="f3">${fld('Anrede auf Dokumenten', 'kd.anrede', { type: 'select', opts: ANREDEN })}${fld('Kundennummer', 'kd.nr', { cls: 'sm' })}${fld('Land', 'kd.land', { ph: 'Österreich' })}</div><div class="f2">${fld('Telefon', 'kd.telefon', { type: 'tel' })}${fld('E-Mail', 'kd.email', { type: 'email' })}</div>
    <div class="f3">${fld('Straße', 'kd.strasse')}${fld('PLZ', 'kd.plz', { cls: 'sm' })}${fld('Ort', 'kd.ort')}</div>${fld('UID', 'kd.uid')}${EXT.kundeFelder ? EXT.kundeFelder(k) : ''}${fld('Notizen', 'kd.notizen', { type: 'area' })}
    <h3>Gigs</h3>${gs.length ? `<div class="list">${gs.map(gigRow).join('')}</div>` : '<p class="mut small">Keine Gigs.</p>'}
    <div class="row end">${gs.length ? '' : '<button class="btn ghost danger sm" data-act="kundeDel">Löschen</button>'}<button class="btn grad" data-act="neueAnfrage" data-k="${k.id}">Neuer Gig für diesen Kunden</button></div>`, { onclose: () => { if (location.hash === '#kunden') render(); } });
}

// --- Ausgaben / Belege ---
// Aktuell angezeigte Belege (Jahr, Monat, Filter, Sortierung) – auch für den Download
function ausgabenGefiltert() {
  const imJahr = D.ausgaben.filter(a => UI.ausJahr === 'alle' || (a.belegDatum || '').startsWith(UI.ausJahr));
  const proMonat = m => imJahr.filter(a => (a.belegDatum || '').slice(5, 7) === m).length;
  const list = imJahr.filter(a => (UI.ausMonat === 'alle' || (a.belegDatum || '').slice(5, 7) === UI.ausMonat) && (UI.ausFilter === 'alle' || (UI.ausFilter === 'offen' ? a.status !== 'bezahlt' : UI.ausFilter === 'gig' ? a.gigId : UI.ausFilter === 'anlage' ? a.anlageId : UI.ausFilter === 'gu' ? a.typ === 'gutschrift' : UI.ausFilter === 'raten' ? istRaten(a) : UI.ausFilter === 'ohnepdf' ? !a.datei : !a.gigId && !a.anlageId)));
  const nrCmp = (x, y) => (x.belegNr || '').localeCompare(y.belegNr || '', 'de', { numeric: true });
  const datCmp = (x, y) => (x.belegDatum || '').localeCompare(y.belegDatum || '') || nrCmp(x, y);
  const SORT = { 'nr-asc': datCmp, 'nr-desc': (x, y) => datCmp(y, x), lf: (x, y) => (x.lieferant || '').localeCompare(y.lieferant || '', 'de') || nrCmp(x, y), betrag: (x, y) => y.betrag - x.betrag };
  list.sort(SORT[UI.ausSort] || SORT['nr-asc']);
  return { list, proMonat };
}
const ausFilterText = () => [UI.ausMonat !== 'alle' ? MONATE[+UI.ausMonat - 1] : '', UI.ausJahr === 'alle' ? 'alle Jahre' : UI.ausJahr, UI.ausFilter !== 'alle' ? ({ offen: 'offen', gig: 'Gigs', allg: 'Allgemein', anlage: 'Anlagen', gu: 'Gutschriften', raten: 'Ratenkäufe', ohnepdf: 'ohne PDF' })[UI.ausFilter] : ''].filter(Boolean).join(' ');
VIEWS.belege = () => {
  const jahre = [...new Set(D.ausgaben.map(a => (a.belegDatum || '').slice(0, 4)).filter(Boolean).concat([String(new Date().getFullYear())]))].sort().reverse();
  const { list, proMonat } = ausgabenGefiltert();
  const fixJ = Object.keys(D.settings.belegeFix || {}).filter(y => D.settings.belegeFix[y]).sort();
  const sum = list.reduce((s, a) => s + a.betrag, 0), offen = list.reduce((s, a) => s + a.betrag - ausBezahlt(a), 0);
  return `<section class="hero"><h1>Ausgaben & Belege</h1><div class="row">${EXT.belegeKnoepfe ? EXT.belegeKnoepfe() : ''}<button class="btn ghost" data-act="belegManuell">Ohne PDF erfassen</button><button class="btn ghost" data-act="lieferantGutschrift">+ Gutschrift vom Lieferanten</button><button class="btn grad" data-act="belegUpload">${ico('beleg')} PDF-Belege hochladen</button></div></section>
  <div class="drop" data-act="belegUpload" id="dropZone"><b>PDF hier ablegen</b><span>Lieferant, Datum, Rechnungsnummer und Betrag werden lokal ausgelesen – du prüfst und korrigierst.</span></div>
  <div class="filters"><div class="seg">${[['alle', 'Alle'], ['offen', 'Offen'], ['gig', 'Gigs'], ['allg', 'Allgemein'], ['anlage', 'Anlagen'], ['gu', 'Gutschriften'], ...(D.ausgaben.some(istRaten) ? [['raten', 'Ratenkäufe']] : []), ...(D.ausgaben.some(a => !a.datei) ? [['ohnepdf', 'Ohne PDF']] : [])].map(([k, l]) => `<button class="${UI.ausFilter === k ? 'on' : ''}" data-act="ausFilter" data-f="${k}">${l}</button>`).join('')}</div>
  <select data-act-input="ausSort" class="search" aria-label="Sortierung">${[['nr-asc', 'Nach Monaten – älteste zuerst'], ['nr-desc', 'Nach Monaten – neueste zuerst'], ['lf', 'Lieferant A–Z'], ['betrag', 'Betrag (größte zuerst)']].map(([k, l]) => `<option value="${k}"${(UI.ausSort || 'nr-asc') === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
  <select data-act-input="ausJahr" class="search" aria-label="Jahr">${['alle', ...jahre].map(j => `<option value="${j}"${UI.ausJahr === j ? ' selected' : ''}>${j === 'alle' ? 'Alle Jahre' : j}</option>`).join('')}</select>
  <select data-act-input="ausMonat" class="search" aria-label="Monat"><option value="alle">Alle Monate</option>${MONATE.map((n, i) => { const m = String(i + 1).padStart(2, '0'), c = proMonat(m); return `<option value="${m}"${UI.ausMonat === m ? ' selected' : ''}${c ? '' : ' class="leer"'}>${n}${c ? ` (${c})` : ''}</option>`; }).join('')}</select></div>
  <p class="small mut">Belegnummern werden automatisch nach Belegdatum vergeben – auch wenn du Belege später nachträgst.${fixJ.length ? ` Fixiert nach Export: ${fixJ.map(y => `${y} <button class="lnk" data-act="belegFixLoesen" data-y="${y}">neu nummerieren</button>`).join(', ')}.` : ''}</p>
  <div class="row between dlrow"><p class="mut small">${list.length} Belege · Summe ${eur(sum)} · davon offen ${eur(offen)}${list.some(a => a.typ === 'gutschrift') ? ` · inkl. Gutschriften ${eur(list.filter(a => a.typ === 'gutschrift').reduce((s, a) => s + a.betrag, 0))}` : ''}</p>${list.some(a => a.datei) ? `<button class="btn ghost sm" data-act="belegeDownload">${ico('down')} Belege herunterladen</button>` : ''}</div>
  <div class="list">${list.length ? list.map((a, i) => { const g = a.gigId && gigById(a.gigId), mk = (a.belegDatum || '').slice(0, 7), grp = ['nr-asc', 'nr-desc'].includes(UI.ausSort || 'nr-asc') && (i === 0 || (list[i - 1].belegDatum || '').slice(0, 7) !== mk); return `${grp ? monatKopf(mk, list.filter(x => (x.belegDatum || '').slice(0, 7) === mk)) : ''}<button class="lrow" data-act="belegEdit" data-id="${a.id}">${dateTile(a.belegDatum)}<div class="tx"><b>${esc(a.lieferant || 'Unbenannter Beleg')}</b>${a.beschreibung ? `<em class="bdesc">${esc(a.beschreibung)}</em>` : ''}<span>${esc([a.belegNr, a.nummer && 'Re ' + a.nummer, a.anlageId ? 'Anlagenverzeichnis' : g ? gigTitel(g) + ' ' + fmtD(g.datum) : a.kategorie].filter(Boolean).join(' · '))}</span></div><div class="st">${a.datei ? '' : chip('ohne PDF', 'mut')}${a.typ === 'gutschrift' ? chip('Gutschrift', 'violet') : ''}${istRaten(a) ? chip('Raten', 'blue') + ratenChip(a) : chip(a.status === 'bezahlt' ? (a.typ === 'gutschrift' ? 'erhalten ' : 'bezahlt ') + fmtD(a.zahlDatum) : 'offen', a.status === 'bezahlt' ? 'green' : 'amber')}</div><div class="am">${money(a.betrag)}</div></button>`; }).join('') : '<div class="empty card"><b>Keine Belege.</b><span>Lade Eingangsrechnungen als PDF hoch.</span></div>'}</div>`;
};
function monatKopf(mk, xs) { const [y, m] = mk.split('-'); const s = xs.reduce((t, a) => t + a.betrag, 0), off = xs.reduce((t, a) => t + a.betrag - ausBezahlt(a), 0); return `<div class="mkopf"><b>${m ? MONATE[+m - 1] + ' ' + y : 'Ohne Datum'}</b><span>${xs.length} Beleg${xs.length === 1 ? '' : 'e'} · ${eur(s)}${off ? ` · offen ${eur(off)}` : ''}</span></div>`; }
function neueAusgabe(o = {}) { return { id: uid(), belegNr: '', lieferant: '', nummer: '', belegDatum: todayISO(), betrag: 0, beschreibung: '', kategorie: KATEGORIEN[KATEGORIEN.length - 1], gigId: '', status: 'offen', zahlDatum: '', datei: '', sha: '', erkannt: {}, anlageId: '', created: nowTS(), ...o }; }
async function belegeVerarbeiten(files, gigId, alsAnlage) {
  if (EXT.bilderZuPdf) files = await EXT.bilderZuPdf(files);
  const pdfs = [...files].filter(f => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name));
  if (!pdfs.length) return toast('Bitte PDF-Dateien oder Fotos wählen.', 'err');
  for (const f of pdfs) {
    const bytes = new Uint8Array(await f.arrayBuffer()); const sha = await sha256(bytes);
    const dup = D.ausgaben.find(a => a.sha && a.sha === sha);
    if (dup && !(await frage('Beleg schon vorhanden', `Diese Datei ist bereits als ${esc(dup.belegNr)} (${esc(dup.lieferant)}) erfasst. Trotzdem nochmal anlegen?`, 'Trotzdem anlegen'))) continue;
    const a = neueAusgabe({ sha, originalName: f.name, gigId: gigId || '' });
    if (gigId) a.kategorie = KATEGORIEN[0];
    a.datei = await Store.putFile(`belege/${a.id}.pdf`, bytes);
    let erk = null; try { erk = belegAuslesen(await pdfTextZeilen(bytes)); } catch (e) { console.warn(e); }
    if (erk) { a.lieferant = erk.lieferant; a.belegDatum = erk.datum || todayISO(); a.nummer = erk.nummer; a.betrag = erk.betrag !== '' ? C(erk.betrag) : 0; if (erk.gutschrift && !alsAnlage) { a.typ = 'gutschrift'; a.betrag = -Math.abs(a.betrag); } a.erkannt = { lieferant: erk.sicher.lieferant && !!erk.lieferant, datum: erk.sicher.datum, nummer: erk.sicher.nummer && !!erk.nummer, betrag: erk.sicher.betrag }; a.textGefunden = true; }
    else a.erkannt = {}, a.textGefunden = false;
    if (a.lieferant) { const l = lieferantFinden(D, a.lieferant, a); if (l) { a.lieferant = l.name; a.erkannt.lieferant = true; if (l.kat && !gigId && a.typ !== 'gutschrift') a.kategorie = l.kat; } }
    a.belegNr = nextNummer(D, 'B', a.belegDatum);
    if (gigId) a.beschreibung = (a.typ === 'gutschrift' ? 'Gutschrift zu ' : 'Lieferantenrechnung zu ') + gigTitel(gigById(gigId));
    if (a.typ === 'gutschrift' && a.lieferant) { const kand = D.ausgaben.filter(x => x.typ !== 'gutschrift' && (x.lieferant || '').toLowerCase() === a.lieferant.toLowerCase()).sort((x, y) => (gigId && y.gigId === gigId) - (gigId && x.gigId === gigId) || (y.belegDatum || '').localeCompare(x.belegDatum || '')); if (kand[0]) { a.bezugId = kand[0].id; a.kategorie = kand[0].anlageId ? a.kategorie : kand[0].kategorie; if (!gigId && kand[0].gigId) a.gigId = kand[0].gigId; } }
    D.ausgaben.push(a); belegQueue.push({ id: a.id, alsAnlage });
  }
  save(); nextBeleg();
}
function nextBeleg() { const n = belegQueue.shift(); if (!n) { render(); return; } const a = D.ausgaben.find(x => x.id === n.id); if (a) { if (n.alsAnlage && !a.anlageId) anlageAusBeleg(a); belegModal(a, true); } }
function belegModal(a, neu) {
  CX.a = a; CX.lNeu = false; CX.an = a.anlageId ? D.anlagen.find(x => x.id === a.anlageId) : null;
  CX.pdfVorschlag = null;
  const w = modal(`<div class="bm"><div class="bpdf" id="pdfView">${a.datei ? '' : pdfLeer()}</div><div class="bform"><h2>${neu ? 'Beleg prüfen' : 'Beleg'} <small class="mut">${esc(a.belegNr)}</small></h2><div id="pdfAkt">${a.datei ? pdfAktLinks() : ''}</div>${neu && a.textGefunden === false ? '<p class="hintbox warn">Kein Text im PDF gefunden (gescannt?). Bitte Werte eintragen.</p>' : neu ? '<p class="hintbox">Erkannte Werte bitte kurz prüfen. Gelb markierte Felder sind unsicher.</p>' : ''}<div id="belegForm"></div></div></div>`, { wide: true, onclose: async () => { if (neu && EXT.belegPruefen && D.ausgaben.includes(a)) await EXT.belegPruefen(a); nummernOrdnen(a); save(); if (belegQueue.length) nextBeleg(); else rerenderCurrent(); } });
  renderBelegForm();
  if (a.datei) Store.getFile(a.datei).then(b => b && pdfAnzeigen(b, $('#pdfView', w)));
}
const gueltigHint = a => a.gueltigBis ? 'eigenes Datum' : `leer = 14 Tage nach dem Angebotsdatum (${fmtD(addDays(a.datum || todayISO(), 14))})`;
function pdfAktLinks() { return '<button class="lnk small" data-act="belegPdfLaden">PDF herunterladen</button> · <button class="lnk small" data-act="belegPdfDazu">PDF ersetzen</button>'; }
function pdfLeer() { return `<div class="empty attach"><b>Kein PDF</b><span>Rechnung nachträglich als PDF hinzufügen – deine Eingaben bleiben, leere Felder werden aus dem PDF ergänzt.</span><button class="btn grad sm" data-act="belegPdfDazu">${ico('plus')} PDF hinzufügen</button><small class="mut">oder PDF hierher ziehen</small></div>`; }
// Vorschläge aus nachträglich hinzugefügtem PDF, die von den Eingaben abweichen
function pdfVorschlagBox() {
  const v = CX.pdfVorschlag, a = CX.a; if (!v || !a) return '';
  const L = { lieferant: ['Lieferant', x => x], belegDatum: ['Datum', fmtD], nummer: ['Rechnungsnummer', x => x], betrag: ['Betrag', eur] };
  const diffs = Object.keys(L).filter(k => v[k] != null && v[k] !== '' && String(v[k]) !== String(a[k]));
  if (!diffs.length) return '';
  return `<div class="hintbox vorschlag"><b>Im PDF gefunden – weicht von deinen Eingaben ab:</b>${diffs.map(k => `<div class="vz"><span>${L[k][0]}: <b>${esc(L[k][1](v[k]))}</b> <small class="mut">(eingetragen: ${esc(a[k] !== '' && a[k] != null ? L[k][1](a[k]) : '–')})</small></span><button class="lnk" data-act="pdfUebernehmen" data-k="${k}">übernehmen</button></div>`).join('')}<div class="row"><button class="btn ghost sm" data-act="pdfUebernehmen" data-k="alle">Alle übernehmen</button><button class="lnk" data-act="pdfVorschlagWeg">Meine Werte behalten</button></div></div>`;
}
function rerenderCurrent() { const y = window.scrollY; render(); window.scrollTo(0, y); }
function renderBelegForm() {
  const a = CX.a, e = a.erkannt || {}; const el = $('#belegForm'); if (!el) return;
  const gigs = D.gigs.slice().sort((x, y) => y.datum.localeCompare(x.datum));
  const an = CX.an;
  const gu = a.typ === 'gutschrift';
  const bezugOpts = [['', '— ohne Bezug —'], ...D.ausgaben.filter(x => x !== a && x.typ !== 'gutschrift' && (!a.lieferant || (x.lieferant || '').toLowerCase() === a.lieferant.toLowerCase())).sort((x, y) => (y.belegDatum || '').localeCompare(x.belegDatum || '')).slice(0, 40).map(x => [x.id, `${x.belegNr} · ${fmtD(x.belegDatum)} · ${x.lieferant} · ${eur(x.betrag)}`])];
  el.innerHTML = `${pdfVorschlagBox()}<div class="seg" style="margin-bottom:12px">${[['rechnung', 'Rechnung / Ausgabe'], ['gutschrift', 'Gutschrift vom Lieferanten']].map(([k, l]) => `<button class="${(a.typ || 'rechnung') === k ? 'on' : ''}" data-act="aTyp" data-v="${k}"${a.anlageId ? ' disabled' : ''}>${l}</button>`).join('')}</div>
    ${gu ? '<p class="hintbox">Eine Gutschrift mindert deine Ausgaben. Sobald der Lieferant das Geld überwiesen hat, auf „erhalten“ stellen – dann zählt sie im Monat des Eingangs.</p>' : ''}
    ${lieferantFeld(a, e)}
    <div class="f2">${fld(gu ? 'Gutschriftdatum' : 'Belegdatum', 'a.belegDatum', { type: 'date', unsicher: !e.datum && !!a.datei })}${fld(gu ? 'Gutschriftnummer' : 'Rechnungsnummer', 'a.nummer', { unsicher: !e.nummer && !!a.datei })}</div>
    <div class="f2">${fld(gu ? 'Gutschriftbetrag (brutto)' : 'Betrag (brutto)', 'a.betrag', { t: gu ? 'centAbs' : 'cent', pre: gu ? '− €' : '€', unsicher: !e.betrag && !!a.datei, hint: gu ? 'mindert die Ausgaben' : 'Kleinunternehmer: Bruttobetrag inkl. USt' })}${fld('Kategorie', 'a.kategorie', { type: 'select', opts: a.anlageId ? [['Anlagevermögen', 'Anlagevermögen']] : katOpts(katAusgaben(), a.kategorie), dis: !!a.anlageId })}</div>
    ${gu ? fld('Bezieht sich auf Rechnung', 'a.bezugId', { type: 'select', opts: bezugOpts, hint: 'Übernimmt Zuordnung und Kategorie der ursprünglichen Rechnung' }) : ''}
    ${fld('Beschreibung', 'a.beschreibung', { ph: gu ? 'z. B. Rückvergütung für ausgefallenes Mikrofon' : '' })}${EXT.belegFelder ? EXT.belegFelder(a) : ''}
    ${a.anlageId ? '<p class="hintbox">Dieser Beleg ist im Anlagenverzeichnis – Aufwand über GWG bzw. Abschreibung, keine zweite Ausgabe.</p>' : fld('Zuordnung', 'a.gigId', { type: 'select', opts: [['', 'Allgemeine Betriebsausgabe'], ...gigs.map(g => [g.id, `Gig ${fmtD(g.datum)} · ${gigTitel(g)}`])] })}
    ${gu ? '' : `<div class="fld"><span>Bezahlung</span><div class="seg sm" id="zahlart">${[['einmal', 'Einmalzahlung'], ['raten', 'Ratenzahlung']].map(([k, l]) => `<button class="${(istRaten(a) ? 'raten' : 'einmal') === k ? 'on' : ''}" data-act="aZahlart" data-v="${k}">${l}</button>`).join('')}</div></div>`}
    ${istRaten(a) ? ratenBlock(a) : `<div class="f2">${fld('Status', 'a.status', { type: 'select', opts: gu ? [['offen', 'Offen – noch nicht erhalten'], ['bezahlt', 'Erhalten']] : [['offen', 'Offen'], ['bezahlt', 'Bezahlt']] })}${a.status === 'bezahlt' ? fld(gu ? 'Geld erhalten am' : 'Zahlungsdatum', 'a.zahlDatum', { type: 'date' }) : '<div></div>'}</div>
    ${a.status === 'bezahlt' ? fld(gu ? 'Erhalten per' : 'Bezahlt mit', 'a.weg', { type: 'select', opts: [['bank', 'Bank / Karte'], ['bar', 'Bar aus der Kasse (Kassabuch)']] }) : ''}${alsRateFeld(a)}`}
    ${gu ? '' : `<label class="tog"><input type="checkbox" data-act="anlageToggle"${a.anlageId ? ' checked' : ''}><span></span>Als Anlage ins Anlagenverzeichnis übernehmen</label>`}
    ${an ? `<div class="sub"><div class="f2">${fld('Bezeichnung', 'an.bezeichnung')}${fld('Kategorie', 'an.kategorie', { type: 'select', opts: katOpts(katAnlagen(), an.kategorie) })}</div><div class="f2">${fld('Seriennummer (optional)', 'an.seriennr')}${fld('In Betrieb genommen', 'an.inbetrieb', { type: 'date' })}</div><div id="anlLive"></div></div>` : ''}
    <datalist id="lieferanten">${[...new Set(D.ausgaben.map(x => x.lieferant).filter(Boolean))].map(l => `<option value="${esc(l)}">`).join('')}</datalist>
    <div class="row end">${a.datei ? '<button class="btn ghost sm" data-act="belegOpen">PDF öffnen</button>' : ''}<button class="btn ghost sm danger" data-act="belegDel">Löschen</button><button class="btn grad" data-act="mclose">Fertig</button></div>`;
  if (an) renderAnlageLive();
  if (istRaten(a)) renderRatenSum();
}
// --- Ratenzahlung ---
function ratenBlock(a) {
  const zs = (a.raten.zahlungen || []).sort((x, y) => (x.datum || '9').localeCompare(y.datum || '9'));
  return `<div class="sub raten" id="ratenBox">
    <div class="f2">${fld('Anzahl Monatsraten', 'a.raten.anzahl', { t: 'num' })}${fld('Erste Rate fällig am', 'a.raten.start', { type: 'date' })}</div>
    <div id="ratenSum"></div>
    <h4 class="rh">Bezahlte Raten</h4>
    ${zs.length ? '<div class="rz rhd"><span></span><span>Abgebucht am</span><span>Betrag</span><span>Bezahlt mit</span><span></span></div>' : ''}
    <div class="rzs">${zs.length ? zs.map((z, i) => `<div class="rz"><b class="rn">${i + 1}.</b>${fld('Abgebucht am', `a.raten.zahlungen.${i}.datum`, { type: 'date' })}${fld('Betrag', `a.raten.zahlungen.${i}.betrag`, { t: 'cent', pre: '€' })}${fld('Bezahlt mit', `a.raten.zahlungen.${i}.weg`, { type: 'select', opts: [['bank', 'Bank'], ['bar', 'Bar (Kassa)']] })}<button class="btn ghost sm danger rx" data-act="rateDel" data-i="${i}" aria-label="Rate entfernen">${ico('x')}</button>${z.von ? `<small class="rv">verknüpft: ${esc([z.von.lieferant, z.von.nummer && 'Nr. ' + z.von.nummer, z.von.beschreibung].filter(Boolean).join(' · '))}${z.datei ? ` · <button class="lnk" data-act="rateDatei" data-i="${i}">PDF</button>` : ''}</small>` : ''}</div>`).join('') : '<p class="mut small">Noch keine Rate bezahlt. Erfasse jede Abbuchung vom Bankkonto – oder verknüpfe Abbuchungen, die du schon als eigene Ausgabe eingetragen hast.</p>'}</div>
    <div class="row"><button class="btn ghost sm" data-act="rateNeu">+ Rate erfassen</button><button class="btn ghost sm" data-act="rateVerkn">Vorhandene Abbuchung verknüpfen</button></div>
  </div>`;
}
function renderRatenSum() {
  const a = CX.a, el = $('#ratenSum'); if (!a || !el || !istRaten(a)) return;
  const rp = ratenPlan(a), h = todayISO(), pct = a.betrag > 0 ? Math.max(0, Math.min(100, Math.round(rp.bezahlt / a.betrag * 100))) : 0;
  let kum = 0;
  const rows = rp.plan.map(p => { kum += p.betrag; const st = p.offen <= 0 ? chip('bezahlt', 'green') : p.bezahlt > 0 ? chip('teilweise', 'amber') : p.faellig < h ? chip('überfällig', 'red') : p.faellig === h ? chip('heute fällig', 'amber') : chip('offen', 'mut'); return `<tr${p.offen <= 0 ? ' class="done"' : ''}><td>${p.nr}</td><td class="nw">${fmtD(p.faellig)}</td><td class="r nw">${eur(p.betrag)}</td><td class="r nw">${eur(a.betrag - kum)}</td><td class="r">${st}</td></tr>`; }).join('');
  el.innerHTML = `<div class="rsum"><div><span>Kaufpreis</span><b class="num">${eur(a.betrag)}</b></div><div><span>Bezahlt</span><b class="num">${eur(rp.bezahlt)}</b></div><div><span>Restschuld</span><b class="num${rp.rest > 0 ? ' warnc' : ''}">${eur(Math.max(0, rp.rest))}</b></div></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <p class="small">${rp.fertig ? `${chip('Vollständig abbezahlt', 'green')} letzte Rate am ${fmtD(a.zahlDatum)}` : rp.naechste ? `${rp.bezahltAnzahl} von ${rp.n} Raten bezahlt · nächste Rate ${eur(rp.naechste.offen)} ${rp.naechste.faellig < h ? `<b class="warnc">überfällig seit ${fmtD(rp.naechste.faellig)}</b>` : 'am ' + fmtD(rp.naechste.faellig)}` : 'Bitte Kaufpreis eintragen.'}${rp.rest < 0 ? ` <b class="warnc">Achtung: ${eur(-rp.rest)} mehr bezahlt als der Kaufpreis – bitte prüfen.</b>` : ''}</p>
    <div class="rpw"><table class="tbl small rplan"><thead><tr><th>Rate</th><th>Fällig</th><th class="r">Betrag</th><th class="r">Restschuld danach</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    ${a.anlageId ? '<p class="small mut">Im Anlagenverzeichnis mit dem vollen Kaufpreis – die Abschreibung läuft unabhängig von den Raten. Die Raten zählen jeweils im Monat der Abbuchung als Geldabfluss.</p>' : '<p class="small mut">Jede Rate zählt als Ausgabe im Monat der Abbuchung.</p>'}`;
}
function alsRateFeld(a) {
  if (a.typ === 'gutschrift' || a.anlageId || !(a.betrag > 0)) return '';
  const offen = D.ausgaben.filter(x => x !== a && istRaten(x) && !ratenPlan(x).fertig);
  if (!offen.length) return '';
  return `<label class="fld"><span>Gehört diese Abbuchung zu einem Ratenkauf?</span><select data-act-input="alsRate"><option value="">— nein, eigene Ausgabe —</option>${offen.map(x => { const rp = ratenPlan(x); return `<option value="${x.id}">Als Rate ${rp.bezahltAnzahl + 1}/${rp.n} zu: ${esc([x.lieferant, x.beschreibung].filter(Boolean).join(' – '))} (Rest ${eur(rp.rest)})</option>`; }).join('')}</select></label>`;
}
function ratenChip(a) { const rp = ratenPlan(a); return rp.fertig ? chip('abbezahlt ' + fmtD(a.zahlDatum), 'green') : chip(`Rate ${rp.bezahltAnzahl}/${rp.n} · Rest ${eur(rp.rest)}`, (rp.naechste && rp.naechste.faellig < todayISO()) ? 'red' : 'amber'); }
function anlageAusBeleg(a) {
  const an = { id: uid(), belegId: a.id, bezeichnung: a.beschreibung || a.lieferant || 'Anlage', kategorie: ANL_KAT[0], kaufdatum: a.belegDatum, inbetrieb: a.belegDatum, kosten: a.betrag, lieferant: a.lieferant, seriennr: '', art: a.betrag <= gwgGrenze(a.belegDatum.slice(0, 4)) ? 'gwg' : 'afa', nd: 5, zahlDatum: a.zahlDatum };
  D.anlagen.push(an); a.anlageId = an.id; a.gigId = ''; a.kategorie = 'Anlagevermögen'; return an;
}
function syncAnlage(a) { const an = D.anlagen.find(x => x.id === a.anlageId); if (!an) return; an.kosten = a.betrag; an.kaufdatum = a.belegDatum; an.lieferant = a.lieferant; an.zahlDatum = a.status === 'bezahlt' ? a.zahlDatum : ''; if (!an.inbetrieb) an.inbetrieb = a.belegDatum; }
function renderAnlageLive() {
  const an = CX.an, el = $('#anlLive'); if (!an || !el) return;
  const y = (an.kaufdatum || todayISO()).slice(0, 4), gr = gwgGrenze(y), gwgOk = an.kosten <= gr;
  if (!gwgOk && an.art === 'gwg') an.art = 'afa';
  const plan = afaPlan(an);
  el.innerHTML = `<div class="seg sm">${[['gwg', 'GWG – sofort absetzen'], ['afa', 'Abschreibung über Nutzungsdauer']].map(([k, l]) => `<button class="${an.art === k ? 'on' : ''}" data-act="anlArt" data-v="${k}"${k === 'gwg' && !gwgOk ? ' disabled' : ''}>${l}</button>`).join('')}</div>
   <p class="small mut">GWG-Grenze ${y}: ${eur(gr)} (für Kleinunternehmer brutto). ${gwgOk ? 'Wahlweise sofort oder verteilt absetzbar.' : 'Darüber: Abschreibung über die Nutzungsdauer.'}</p>
   ${an.art === 'afa' ? `<div class="f2">${fld('Nutzungsdauer (Jahre)', 'an.nd', { t: 'num' })}<div class="fld"><span>Methode</span><p class="small">linear, Halbjahres-AfA bei Inbetriebnahme nach dem 30. Juni</p></div></div>` : ''}
   <table class="tbl small"><thead><tr><th>Jahr</th><th class="r">${an.art === 'gwg' ? 'Sofortabschreibung' : 'AfA'}</th><th class="r">Restwert</th></tr></thead><tbody>${plan.map(p => `<tr><td>${p.jahr}${p.halb ? ' <small>(Halbjahr)</small>' : ''}</td><td class="r nw">${eur(p.betrag)}</td><td class="r nw">${eur(p.rest)}</td></tr>`).join('')}</tbody></table>`;
}

// --- Anlagen ---
VIEWS.anlagen = () => {
  const y = UI.jahr; const list = D.anlagen.slice().sort((a, b) => (b.kaufdatum || '').localeCompare(a.kaufdatum || ''));
  const sumAfa = list.reduce((s, a) => s + afaJahr(a, y), 0);
  return `<section class="hero"><h1>Anlagenverzeichnis</h1><div class="row"><button class="btn ghost" data-act="anlageManuell">Ohne Beleg anlegen</button><button class="btn grad" data-act="anlageAusBelegWahl">${ico('beleg')} Aus Beleg übernehmen</button></div></section>
  <div class="filters"><select class="search" data-act-input="jahr">${jahresListe().map(j => `<option${j === y ? ' selected' : ''}>${j}</option>`).join('')}</select><p class="mut small">Abschreibung + GWG ${y}: <b class="num">${eur(sumAfa)}</b></p></div>
  <div class="card scroll"><table class="tbl stack"><thead><tr><th>Bezeichnung</th><th>Kaufdatum</th><th class="r">Anschaffung</th><th>Art</th><th class="r">AfA ${y}</th><th class="r">Restwert 31.12.</th><th>Beleg</th></tr></thead><tbody>
  ${list.length ? list.map(a => `<tr class="click" data-act="anlageEdit" data-id="${a.id}"><td><b>${esc(a.bezeichnung)}</b><small>${esc([a.kategorie, a.seriennr && 'SN ' + a.seriennr].filter(Boolean).join(' · '))}</small></td><td>${fmtD(a.kaufdatum)}</td><td class="r nw">${eur(a.kosten)}</td><td>${a.art === 'gwg' ? 'GWG' : `AfA ${a.nd} J.`}</td><td class="r nw">${eur(afaJahr(a, y))}</td><td class="r nw">${eur(restwertEnde(a, y))}</td><td>${a.belegId ? (b => esc(b.belegNr || '–') + (istRaten(b) ? `<small>${(r => r.fertig ? 'Raten abbezahlt' : `Raten ${r.bezahltAnzahl}/${r.n} · Rest ${eur(r.rest)}`)(ratenPlan(b))}</small>` : ''))(D.ausgaben.find(x => x.id === a.belegId) || {}) : a.quelle === 'einlage' ? 'Privateinlage' : '–'}${a.entnahme ? `<small class="warnc">entnommen ${fmtD(a.entnahme.datum)}</small>` : ''}</td></tr>`).join('') : '<tr><td colspan="7" class="mut">Noch keine Anlagen. Übernimm DJ-Controller, Lautsprecher oder Licht direkt aus einem Beleg.</td></tr>'}
  </tbody></table></div>`;
};
function jahresListe() { const s = new Set([new Date().getFullYear()]); D.gigs.forEach(g => s.add(+g.datum.slice(0, 4))); D.ausgaben.forEach(a => a.belegDatum && s.add(+a.belegDatum.slice(0, 4))); D.anlagen.forEach(a => a.kaufdatum && s.add(+a.kaufdatum.slice(0, 4))); return [...s].filter(Boolean).sort((a, b) => b - a); }
function anlageModal(an) {
  CX.an = an; const a = an.belegId && D.ausgaben.find(x => x.id === an.belegId); CX.a = a || null;
  modal(`<h2>${esc(an.bezeichnung || 'Anlage')}</h2>
    <div class="f2">${fld('Bezeichnung', 'an.bezeichnung')}${fld('Kategorie', 'an.kategorie', { type: 'select', opts: katOpts(katAnlagen(), an.kategorie) })}</div>
    <div class="f3">${fld(an.quelle === 'einlage' ? 'Einlagedatum' : 'Kaufdatum', 'an.kaufdatum', { type: 'date', dis: !!a || an.quelle === 'einlage' })}${fld('In Betrieb genommen', 'an.inbetrieb', { type: 'date' })}${fld('Seriennummer', 'an.seriennr')}</div>
    <div class="f2">${fld(an.quelle === 'einlage' ? 'Einlagewert (Teilwert)' : 'Anschaffungskosten (brutto)', 'an.kosten', { t: 'cent', pre: '€', dis: !!a || an.quelle === 'einlage' })}${fld('Lieferant', 'an.lieferant', { dis: !!a || an.quelle === 'einlage' })}</div>
    ${an.entnahme ? `<p class="hintbox warn">Privat entnommen am ${fmtD(an.entnahme.datum)} zum Teilwert ${eur(an.entnahme.teilwert)} · Restbuchwert ${eur(restbuchwertBei(an))}. <button class="lnk" data-act="privatEdit" data-id="${an.entnahme.privatId}">Entnahme öffnen</button></p>` : ''}
    ${an.quelle === 'einlage' ? `<p class="hintbox">Aus einer Privateinlage – Wert und Datum kommen aus der Einlage. <button class="lnk" data-act="privatEdit" data-id="${an.privatId}">Einlage öffnen</button></p>` : a ? `<p class="hintbox">Verknüpft mit Beleg ${esc(a.belegNr)} · ${istRaten(a) ? (r => r.fertig ? `in ${r.n} Raten vollständig abbezahlt (${fmtD(a.zahlDatum)})` : `Ratenzahlung: ${r.bezahltAnzahl} von ${r.n} Raten bezahlt, Restschuld ${eur(r.rest)}`)(ratenPlan(a)) : a.status === 'bezahlt' ? 'bezahlt am ' + fmtD(a.zahlDatum) : 'noch offen'} – Betrag & Datum kommen aus dem Beleg. <button class="lnk" data-act="belegEdit" data-id="${a.id}">Beleg öffnen</button></p>` : fld('Bezahlt am', 'an.zahlDatum', { type: 'date' })}
    ${EXT.anlageFelder ? `<div id="anlPack">${EXT.anlageFelder(an)}</div>` : ''}
    <div id="anlLive"></div>
    <div class="row end"><button class="btn ghost danger sm" data-act="anlageDel">Aus Verzeichnis entfernen</button><button class="btn grad" data-act="mclose">Fertig</button></div>`, { onclose: () => { save(); if (location.hash === '#anlagen') rerenderCurrent(); } });
  renderAnlageLive();
}

// --- Auswertung ---
VIEWS.auswertung = () => {
  const y = UI.jahr, J = jahrWerte(D, y), M = J.mon[UI.monat - 1];
  const mx = Math.max(1, ...J.mon.map(m => Math.max(m.sE, m.sA)));
  const ku = Math.min(100, Math.round(J.ein / J.kuGrenze * 100));
  return `<section class="hero"><h1>Auswertung ${y}</h1><div class="row"><select class="search" data-act-input="jahr">${jahresListe().map(j => `<option${j === y ? ' selected' : ''}>${j}</option>`).join('')}</select><a class="btn ghost" href="#steuer">Steuer & SVS</a><a class="btn ghost" href="#kennzahlen">Kennzahlen</a><button class="btn ghost" data-act="jahresPdf">Jahresbericht PDF</button><button class="btn grad" data-act="exportStb">Export Steuerberatung</button></div></section>
  <section class="grid kpis">
    <div class="kpi big"><span>Einnahmen</span><b class="num">${eur(J.ein)}</b></div>
    <div class="kpi big"><span>Betriebsausgaben</span><b class="num">${eur(J.betriebsausgaben)}</b><small>laufend ${eur(J.ausLaufend)} · GWG ${eur(J.gwg)} · AfA ${eur(J.afa)}${J.abgang ? ' · Abgänge ' + eur(J.abgang) : ''}</small></div>
    <div class="kpi big ${J.ueberschuss < 0 ? 'neg' : 'pos'}"><span>Überschuss</span><b class="num">${eur(J.ueberschuss)}</b>${J.entnSache || J.abgang ? `<small>inkl. Sachentnahmen ${eur(J.entnSache)} · Restbuchwert Abgänge ${eur(J.abgang)}</small>` : ''}</div>
    <a class="kpi big" href="#privat"><span>Privat: Einlagen − Entnahmen</span><b class="num">${eur(J.privatSaldo)}</b><small>Einlagen ${eur(J.einlGeld)} · Entnahmen ${eur(J.entnGeld)} · gewinnneutral</small></a>
    <div class="kpi big"><span>Kleinunternehmergrenze</span><b class="num">${ku} %</b><div class="bar"><i style="width:${ku}%"></i></div></div>
  </section>
  <section class="card"><div class="ch"><h2>Geldfluss pro Monat</h2><span class="legend"><i class="lin"></i>Eingänge <i class="laus"></i>bezahlte Ausgaben</span></div>
    <div class="bars">${J.mon.map(m => `<button class="bcol ${m.m === UI.monat ? 'on' : ''}" data-act="monat" data-m="${m.m}" aria-label="${MONATE[m.m - 1]}"><div class="bb"><i class="in" style="height:${m.sE / mx * 100}%"></i><i class="aus" style="height:${m.sA / mx * 100}%"></i></div><span>${MON_K[m.m - 1]}</span></button>`).join('')}</div></section>
  <section class="card" id="monat"><div class="ch"><h2>${MONATE[M.m - 1]} ${y}</h2><div class="row"><button class="ib" data-act="monat" data-m="${Math.max(1, M.m - 1)}" aria-label="Vormonat">‹</button><button class="ib" data-act="monat" data-m="${Math.min(12, M.m + 1)}" aria-label="Folgemonat">›</button></div></div>
    <div class="grid mk">
      ${mk('Geldeingänge', eur(M.sE), 'mon-ein')}${mk('Bezahlte Ausgaben', eur(M.sA), 'mon-aus')}${mk('Differenz', eur(M.diff), 'mon-ein', M.diff < 0 ? 'neg' : '')}
      ${mk('Offene Kundenforderungen', M.zukunft ? '–' : eur(M.ford), 'mon-ford', M.ford ? 'warn' : '')}${mk('Offene Lieferantenrechnungen', M.zukunft ? '–' : eur(M.liefOffen), 'mon-lief', M.liefOffen ? 'warn' : '')}
      ${mk('Höchste Einzelzahlung', M.maxZ ? eur(M.maxZ.betrag) : '–', 'mon-maxz', '', M.maxZ ? esc(M.maxZ.gig ? kundeVon(D, M.maxZ.gig).name : 'Vermietung ' + (M.maxZ.verm.kunde || '')) + ' · ' + fmtD(M.maxZ.datum) : '')}
      ${mk('Größte Einzelausgabe', M.maxA ? eur(M.maxA.betrag) : '–', 'mon-maxa', '', M.maxA ? esc(M.maxA.lieferant) : '')}
      ${mk('Gig mit höchstem Ergebnis', M.topGig ? eur(M.topGig.w.ergebnis) : '–', 'mon-top', '', M.topGig ? esc(gigTitel(M.topGig.gig)) : '')}
      ${mk('Gigs im Veranstaltungsmonat', String(M.gigs.length), 'mon-gigs', '', M.gigs.length ? 'Erlös ' + eur(M.umsatzGigs) : '')}
      ${mk('Privateinlagen', eur(M.sPE), 'mon-pe', '', M.sPEs ? '+ Sachwerte ' + eur(M.sPEs) : 'gewinnneutral')}${mk('Privatentnahmen', eur(M.sPA), 'mon-pa', '', M.sPAs ? '+ Sachwerte ' + eur(M.sPAs) : 'gewinnneutral')}
    </div>${EXT.monatAktionen ? EXT.monatAktionen(y, M.m) : ''}</section>
  <section class="card"><div class="ch"><h2>Ausgaben nach Kategorie</h2><span class="num mut">${eur(J.ausLaufend)} bezahlt</span></div>
    ${J.kategorien.length ? `<div class="katbars">${J.kategorien.map(k => `<button class="katrow" data-act="katDrill" data-k="${esc(k.kat)}" data-y="${y}"><span>${esc(k.kat)}<small>${k.list.length} Beleg${k.list.length === 1 ? '' : 'e'}</small></span><i style="--w:${Math.max(2, Math.round(k.summe / J.kategorien[0].summe * 100))}%"></i><b class="num">${eur(k.summe)}</b></button>`).join('')}</div>` : '<p class="mut small">Noch keine bezahlten Ausgaben in diesem Jahr.</p>'}
    <p class="small mut">Laufende, bezahlte Ausgaben nach Zahlungsjahr. Anlagen laufen über GWG bzw. Abschreibung.</p></section>
  <section class="card scroll"><div class="ch"><h2>Jahresübersicht</h2></div><table class="tbl stack"><thead><tr><th>Monat</th><th class="r">Eingänge</th><th class="r">Ausgaben</th><th class="r">Differenz</th><th class="r">Offene Ford.</th><th class="r">Offene Lief.</th><th class="r">Einlagen</th><th class="r">Entnahmen</th><th class="r">Gigs</th></tr></thead><tbody>
    ${J.mon.map(m => `<tr class="click ${m.m === UI.monat ? 'sel' : ''}" data-act="monat" data-m="${m.m}"><td>${MONATE[m.m - 1]}</td><td class="r nw">${eur(m.sE)}</td><td class="r nw">${eur(m.sA)}</td><td class="r nw">${eur(m.diff)}</td><td class="r nw">${m.zukunft ? '–' : eur(m.ford)}</td><td class="r nw">${m.zukunft ? '–' : eur(m.liefOffen)}</td><td class="r nw">${eur(m.sPE)}</td><td class="r nw">${eur(m.sPA)}</td><td class="r">${m.gigs.length}</td></tr>`).join('')}
    </tbody><tfoot><tr><td>Summe</td><td class="r nw">${eur(J.ein)}</td><td class="r nw">${eur(J.cashAus)}</td><td class="r nw">${eur(J.ein - J.cashAus)}</td><td></td><td></td><td class="r nw">${eur(J.einlGeld)}</td><td class="r nw">${eur(J.entnGeld)}</td><td class="r">${J.mon.reduce((s, m) => s + m.gigs.length, 0)}</td></tr></tfoot></table>
    <p class="small mut">Gigs zählen im Veranstaltungsmonat, Geldbewegungen im tatsächlichen Zahlungsmonat. Offene Beträge zum Monatsende (laufender Monat: heute). Privateinlagen und -entnahmen (Geld) sind getrennt ausgewiesen und ändern den Gewinn nicht.</p></section>
  ${jahresabschlussKarte(y)}`;
};
function jahresabschlussKarte(y) {
  const mon = abschlussMonate(y); if (!mon.length) return '';
  const zeilen = mon.map(m => { const B = monatsBuchungen(D, y, m), leer = !B.rows.length && !B.afaAnl.length, gwgN = D.anlagen.filter(a => (a.kaufdatum || '').startsWith(`${y}-${pad(m)}`)).length;
    return `<tr${leer ? ' class="mut"' : ''}><td>${MONATE[m - 1]}</td><td class="r nw">${eur(B.sE)}</td><td class="r nw">${eur(B.sA)}</td><td class="r nw ${B.ergebnis < 0 ? 'warnc' : ''}">${eur(B.ergebnis)}</td><td class="r nw dlk"><button class="lnk" data-act="jaDl" data-was="journal" data-m="${m}">Journal</button><button class="lnk" data-act="jaDl" data-was="ear" data-m="${m}">E/A-Rechnung</button><button class="lnk${gwgN ? '' : ' leise'}" data-act="jaDl" data-was="gwg" data-m="${m}">GWG${gwgN ? ` (${gwgN})` : ''}</button></td></tr>`; }).join('');
  return `<section class="card" id="jahresabschluss"><div class="ch"><h2>Jahresabschluss ${y}</h2>${y === new Date().getFullYear() ? chip('bis ' + MONATE[mon.length - 1], 'mut') : ''}</div>
    <p class="small mut">PDFs im Stil deiner Vorlagen – Einnahmen und Ausgaben nach Zahlungsdatum (Zufluss-/Abflussprinzip), Beträge brutto.</p>
    ${(P => P.offen.length || P.spaet.length ? `<div class="hintbox warn pruef"><b>Bitte vor dem Abschluss prüfen:</b>${P.offen.length ? `<span>${P.offen.length} Beleg${P.offen.length > 1 ? 'e' : ''} aus ${y} ${P.offen.length > 1 ? 'stehen' : 'steht'} noch auf „offen“ (${eur(P.offen.reduce((s, a) => s + a.betrag, 0))}) – ${P.offen.length > 1 ? 'sie zählen' : 'er zählt'} erst, wenn ${P.offen.length > 1 ? 'sie' : 'er'} bezahlt ${P.offen.length > 1 ? 'sind' : 'ist'}.</span>` : ''}${P.spaet.length ? `<span>${P.spaet.length} Beleg${P.spaet.length > 1 ? 'e haben' : ' hat'} ein Zahlungsdatum in einem späteren Monat als das Belegdatum – ${P.spaet.length > 1 ? 'sie zählen' : 'er zählt'} deshalb im späteren Monat.</span>` : ''}<button class="btn grad sm" data-act="abschlussPruefen">Jetzt prüfen</button></div>` : '')(abschlussPruefung(D, y))}
    <div class="row jabtns"><button class="btn grad" data-act="jaDl" data-was="ear-jahr">${ico('down')} E/A-Rechnung ${y}</button><button class="btn ghost" data-act="jaDl" data-was="anlagen-jahr">${ico('down')} Anlagenverzeichnis ${y}</button><button class="btn ghost" data-act="jaDl" data-was="journal-alle">Alle Monatsjournale</button><button class="btn ghost" data-act="jaDl" data-was="ear-alle">Alle monatlichen E/A-Rechnungen</button><button class="btn ghost" data-act="jaDl" data-was="zip">Alles als ZIP</button></div>
    <div class="scroll"><table class="tbl small jatab"><thead><tr><th>Monat</th><th class="r">Einnahmen</th><th class="r">Ausgaben</th><th class="r">Ergebnis</th><th class="r">Monats-PDFs</th></tr></thead><tbody>${zeilen}</tbody></table></div></section>`;
}
function mk(label, val, d, ton, sub) { return `<button class="kpi ${ton || ''}" data-act="drill" data-d="${d}" data-y="${UI.jahr}" data-m="${UI.monat}"><span>${esc(label)}</span><b class="num">${val}</b>${sub ? `<small>${sub}</small>` : ''}</button>`; }
function drill(d, y, m) {
  const M = monatWerte(D, +y, +m); const t = `${MONATE[m - 1]} ${y}`;
  const vRow = (v, betrag, datum, notiz) => `<a class="lrow" href="#verm-${v.id}">${dateTile(datum)}<div class="tx"><b>Vermietung ${esc(v.kunde || '')}</b><span>${esc(v.geraeteText || 'Equipment')} · ${fmtD(v.von)}${notiz ? ' · ' + esc(notiz) : ''}</span></div><div class="am">${money(betrag)}</div></a>`;
  const zRow = z => z.verm ? vRow(z.verm, z.betrag, z.datum, z.notiz) : `<a class="lrow" href="#gig-${z.gig.id}">${dateTile(z.datum)}<div class="tx"><b>${z.tip ? 'Trinkgeld · ' : ''}${esc(kundeVon(D, z.gig).name)}</b><span>${esc(gigTitel(z.gig))} · ${fmtD(z.gig.datum)}${z.notiz ? ' · ' + esc(z.notiz) : ''}</span></div><div class="am">${money(z.betrag)}</div></a>`;
  const aRow = a => `<button class="lrow" data-act="belegEdit" data-id="${a.id}">${dateTile(a.zahlDatum || a.belegDatum)}<div class="tx"><b>${esc(a.lieferant)}</b>${a.beschreibung ? `<em class="bdesc">${esc(a.beschreibung)}</em>` : ''}<span>${esc([a.belegNr, a.kategorie, a.rateNr ? `Rate ${a.rateNr}/${a.raten.anzahl}` : istRaten(a) && a.status !== 'bezahlt' ? 'Restschuld Ratenkauf' : ''].filter(Boolean).join(' · '))}</span></div><div class="am">${money(a.betrag)}</div></button>`;
  const gRow = x => `<a class="lrow" href="#gig-${x.gig.id}">${dateTile(x.gig.datum)}<div class="tx"><b>${esc(gigTitel(x.gig))}</b><span>Erlös ${eur(x.w.erloes)} − Kosten ${eur(x.w.kosten)}</span></div><div class="am">${money(x.w.ergebnis)}</div></a>`;
  const C_ = { 'mon-ein': ['Geldeingänge ' + t, M.eing.map(zRow)], 'mon-aus': ['Bezahlte Ausgaben ' + t, M.aus.map(aRow)], 'mon-ford': ['Offene Kundenforderungen ' + t, M.fordGigs.map(x => x.verm ? vRow(x.verm, x.betrag, x.verm.von, 'offen') : `<a class="lrow" href="#gig-${x.gig.id}">${dateTile(x.gig.datum)}<div class="tx"><b>${esc(gigTitel(x.gig))}</b></div><div class="am">${money(x.betrag)}</div></a>`)], 'mon-lief': ['Offene Lieferantenrechnungen ' + t, M.liefList.map(aRow)], 'mon-maxz': ['Höchste Einzelzahlung ' + t, M.maxZ ? [zRow(M.maxZ)] : []], 'mon-maxa': ['Größte Einzelausgabe ' + t, M.maxA ? [aRow(M.maxA)] : []], 'mon-top': ['Gigs nach Ergebnis ' + t, M.ergeb.map(gRow)], 'mon-gigs': ['Gigs im ' + t, M.ergeb.map(gRow)], 'mon-pe': ['Privateinlagen ' + t, M.pe.map(privatRow)], 'mon-pa': ['Privatentnahmen ' + t, M.pa.map(privatRow)] }[d];
  modal(`<h2>${esc(C_[0])}</h2><div class="list">${C_[1].length ? C_[1].join('') : '<p class="mut">Keine Einträge.</p>'}</div>`);
}

// --- Einstellungen ---
function tarifInfo() { const S = D.settings; return `Prüfbeispiel Hochzeit (5 Std., 60 km, Technik, Showtechnik 450 €): ${eur(5 * C(S.tarife.premium.std) + C(S.tarife.premium.vor) + 60 * C(S.km) + C(S.technik) + Math.round(45000 * (1 + S.showAufschlag / 100)))}`; }
VIEWS.einstellungen = () => {
  const S = D.settings, y = String(new Date().getFullYear());
  return `<section class="hero"><h1>Einstellungen</h1></section>
  <div class="cols">
  <section class="card"><div class="ch"><h2>Firmendaten</h2></div><p class="small mut">Erscheinen auf Angebot, Rechnung und in Erinnerungen.</p>
    <div class="f2">${fld('Name / Marke', 's.firma.name')}${fld('Inhaber', 's.firma.inhaber')}</div><div class="f3">${fld('Straße', 's.firma.strasse')}${fld('PLZ', 's.firma.plz', { cls: 'sm' })}${fld('Ort', 's.firma.ort')}</div>
    <div class="f2">${fld('Telefon', 's.firma.telefon')}${fld('E-Mail', 's.firma.email')}</div><div class="f2">${fld('Webseite', 's.firma.web')}${fld('UID (falls vorhanden)', 's.firma.uid', { hint: 'Für Kleinunternehmer nicht erforderlich' })}</div><div class="f2">${fld('Steuernummer', 's.firma.steuernr', { ph: 'z. B. 12 345/6789' })}${fld('Land', 's.firma.land')}</div>
    <h3>Bankverbindung</h3><div class="f2">${fld('IBAN', 's.firma.iban', { ph: 'AT…' })}${fld('BIC', 's.firma.bic')}</div><div class="f2">${fld('Bank', 's.firma.bank')}${fld('Kontoinhaber (Name wie bei der Bank)', 's.firma.kontoinhaber', { ph: S.firma.inhaber || S.firma.name || '', hint: 'Für den Zahlungs-QR-Code auf Rechnungen. Leer = Inhaber.' })}</div>
    <h3>Steuerhinweis auf Rechnungen</h3>${fld('Kleinunternehmer-Hinweis', 's.kuHinweis', { hint: 'Kleinunternehmer dürfen keine USt ausweisen und müssen auf die Befreiung hinweisen (§ 6 Abs. 1 Z 27 UStG, Umsatzgrenze 55.000 € brutto).' })}
    ${fld('Kopie (BCC) aller Mails an mich', 's.bccMich', { type: 'bool' })}</section>
  <section class="card"><div class="ch"><h2>Monatsabschluss</h2></div>${fld('Zusatztext unter der Einnahmen-Ausgaben-Rechnung', 's.earNotiz', { type: 'area', rows: 3, hint: 'Platzhalter: {monat} und {jahr} – z. B. wo deine Kontoauszüge und Belege abgelegt sind' })}</section>
  <section class="card"><div class="ch"><h2>Meine Unterschrift</h2></div><p class="small mut">Steht auf jedem Angebot unter „Mit freundlichen Grüßen“. Einmal hier unterschreiben – beim Unterschreiben vor Ort unterschreibt dann nur noch der Kunde.</p>
    <div id="meineSig">${S.unterschrift ? `<div class="sigprev"><img src="${S.unterschrift}" alt="Gespeicherte Unterschrift"></div><div class="row"><button class="btn ghost sm" data-act="sigNeu">Neu unterschreiben</button><button class="btn ghost sm danger" data-act="sigWeg">Entfernen</button></div>` : `<div class="pad"><canvas id="padMein"></canvas><i>Hier unterschreiben</i></div><div class="row"><button class="lnk" data-act="sigClear" data-c="padMein">Löschen</button><button class="btn grad sm" data-act="sigMeinSave">Unterschrift speichern</button></div>`}</div></section>
  <section class="card"><div class="ch"><h2>Preise</h2></div>
    ${['premium', 'standard'].map(t => `<h3>${esc(S.tarife[t].label)}</h3><div class="f3">${fld('pro DJ-Stunde', `s.tarife.${t}.std`, { t: 'eur', pre: '€' })}${fld('Vor-/Nachbereitung', `s.tarife.${t}.vor`, { t: 'eur', pre: '€' })}${fld('Verlängerung je angef. Std.', `s.tarife.${t}.verl`, { t: 'eur', pre: '€' })}</div>`).join('')}
    <h3>Pauschalen & Zahlung</h3><div class="f3">${fld('Fahrtkosten je km', 's.km', { t: 'eur', pre: '€' })}${fld('Eigene DJ-Technik', 's.technik', { t: 'eur', pre: '€' })}${fld('Aufschlag Showtechnik %', 's.showAufschlag', { t: 'num' })}</div>
    <div class="f3">${fld('Skonto %', 's.skonto', { t: 'num' })}${fld('Frist vor dem Gig (Tage)', 's.fristTage', { t: 'num' })}<div></div></div>
    <div class="f3">${fld('Erinnerung nach Gig (Tage)', 's.erinnerung.nach1', { t: 'num' })}${fld('1. Mahnung nach Gig (Tage)', 's.erinnerung.nach2', { t: 'num' })}<div></div></div>
    <p class="hintbox" id="tarifInfo">${tarifInfo()}</p>
    <p class="small mut">Neue Preise gelten für neue und noch nicht versendete Angebote. Versendete Angebote behalten ihre Preise.</p></section>
  ${EXT.kalAboKarte ? EXT.kalAboKarte() : ''}
  ${(EXT.einst || []).map(f => f()).join('')}
  <section class="card" id="artenCard">${artenKarte()}</section>
  <section class="card" id="katCard">${katKarte()}</section>
  <section class="card"><div class="ch"><h2>Nummernkreise ${y}</h2></div>
    <div class="f2">${['AN', 'RE', 'GU', 'B'].map(t => fld({ AN: 'Letzte Angebotsnr.', RE: 'Letzte Rechnungsnr.', GU: 'Letzte Gutschriftnr.', B: 'Letzte Belegnr.' }[t], `s.nummern.${t}.${y}`, { t: 'num', hint: `nächste: ${t}-${y}-${String((S.nummern[t][y] || 0) + 1).padStart(3, '0')}` })).join('')}</div><div class="row"><button class="btn ghost sm" data-act="nummernPruefen">Zähler prüfen</button><span class="small mut">setzt die Zähler auf die höchste Nummer, die es in der App noch gibt</span></div>${(D.geloescht || []).filter(x => String(x.nummer).includes('-' + y + '-')).length ? `<h3 class="rh">Gelöschte Nummern ${y}</h3><table class="tbl small"><tbody>${D.geloescht.filter(x => String(x.nummer).includes('-' + y + '-')).map(x => `<tr><td><b>${esc(x.nummer)}</b><small>${esc(x.typ)} · ${esc(x.kunde)} · ${eur(x.betrag)}${x.grund ? ' · ' + esc(x.grund) : ''}</small></td><td class="nw">gelöscht ${fmtD(x.geloescht)}</td><td class="r">${x.frei ? chip('Nummer wieder frei', 'green') : chip('Lücke', 'amber')}</td></tr>`).join('')}</tbody></table>` : ''}</section>
  <section class="card" id="sec-daten"><div class="ch"><h2>Daten & Speicher</h2></div>
    <p>Alle Daten und PDFs liegen in der Datenbank deiner Website und sind nur nach dem Admin-Login erreichbar – am Mac und am iPhone.</p><p class="small mut">Der Server legt bei der ersten Änderung jedes Tages eine Sicherung des bisherigen Stands an. Speichere trotzdem ab und zu eine eigene Sicherung (enthält alle PDFs). Umzug aus der Mac-App: dort „Sicherung speichern“, hier „Sicherung einspielen“.</p>
    <div class="row"><button class="btn ghost" data-act="backupExport">Sicherung speichern</button><label class="btn ghost">Sicherung einspielen<input type="file" accept=".json,application/json" hidden data-act-file="backupImport"></label></div>
    <h3>Prüfbeispiel</h3><p class="small mut">Legt eine Beispiel-Hochzeit an (5 Std., 60 km, eigene Technik, Showtechnik 450 €) – zum Ausprobieren, danach löschbar.</p><button class="btn ghost" data-act="pruefbeispiel">Prüfbeispiel anlegen</button></section>
  </div>`;
};

// --- Banner (z. B. Hinweis bei Verbindungsproblemen) ---
function renderBanner() { const b = $('#banner'); if (b && !b.dataset.fest) b.innerHTML = ''; }

// --- Eigene Veranstaltungsarten ---
const tarifOpts = () => [['premium', `${D.settings.tarife.premium.label} (${eur(C(D.settings.tarife.premium.std))}/Std.)`], ['standard', `${D.settings.tarife.standard.label} (${eur(C(D.settings.tarife.standard.std))}/Std.)`]];
function artenKarte() {
  const eig = D.settings.arten || [];
  return `<div class="ch"><h2>Veranstaltungsarten</h2><button class="btn ghost sm" data-act="artNeu">+ Veranstaltungsart</button></div>
  <p class="small mut">Jede Art gehört zu einer Preisstufe. Eigene Arten erscheinen bei jedem Gig in der Auswahl.</p>
  <table class="tbl arten"><tbody>${ARTEN.map(a => `<tr><td>${esc(a.label)}<small>vorgegeben</small></td><td>${esc(D.settings.tarife[a.tarif].label)}</td><td></td></tr>`).join('')}
  ${eig.map((a, i) => { const n = D.gigs.filter(g => g.art === a.id).length; return `<tr><td>${fld('', `s.arten.${i}.label`, { cls: 'nolabel' })}</td><td>${fld('', `s.arten.${i}.tarif`, { type: 'select', opts: tarifOpts(), cls: 'nolabel' })}</td><td class="r">${n ? `<small class="mut nw">${n} Gig${n === 1 ? '' : 's'}</small>` : `<button class="ib" data-act="artDel" data-i="${i}" aria-label="Veranstaltungsart löschen">${ico('x')}</button>`}</td></tr>`; }).join('')}</tbody></table>`;
}
function artNeuModal(g) {
  CX.na = { label: '', tarif: 'standard' };
  modal(`<h2>Eigene Veranstaltungsart</h2><p class="small mut">Zum Beispiel Polterabend, Abschlussfeier, Vereinsfest oder Silvesterparty.</p>
    ${fld('Bezeichnung', 'na.label', { ph: 'z. B. Polterabend' })}${fld('Preisstufe', 'na.tarif', { type: 'select', opts: tarifOpts() })}
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="artSave"${g ? ` data-gig="${g.id}"` : ''}>Speichern</button></div>`);
}

// --- Eigene Kategorien ---
function katKarte() {
  const S = D.settings;
  const block = (titel, typ, vorg, eig, zaehl) => `<h3>${titel}</h3><div class="chips" style="margin:0 0 8px">${vorg.map(k => `<span class="chip">${esc(k)}</span>`).join('')}</div>
    ${eig.length ? `<table class="tbl arten"><tbody>${eig.map((k, i) => { const n = zaehl(k); return `<tr><td><b>${esc(k)}</b><small>${n ? `${n}× verwendet` : 'noch nicht verwendet'}</small></td><td class="r nw"><button class="btn ghost sm" data-act="katUm" data-typ="${typ}" data-i="${i}">Umbenennen</button>${n ? '' : ` <button class="ib" data-act="katDel" data-typ="${typ}" data-i="${i}" aria-label="Kategorie löschen">${ico('x')}</button>`}</td></tr>`; }).join('')}</tbody></table>` : '<p class="small mut">Noch keine eigenen.</p>'}
    <button class="btn ghost sm" data-act="katNeu" data-typ="${typ}">+ Kategorie</button>`;
  return `<div class="ch"><h2>Kategorien</h2></div><p class="small mut">Eigene Kategorien erscheinen in der Auswahl beim Beleg bzw. bei der Anlage, in der Auswertung und im Export für die Steuerberatung.</p>
    ${block('Ausgaben', 'katAusgaben', KATEGORIEN, S.katAusgaben || [], k => D.ausgaben.filter(a => a.kategorie === k).length)}
    ${block('Anlagenverzeichnis', 'katAnlagen', ANL_KAT, S.katAnlagen || [], k => D.anlagen.filter(a => a.kategorie === k).length)}`;
}
function katNeuModal(path, sel, typ, alt) {
  typ = typ || (path && /^(an|pan)\./.test(path) ? 'katAnlagen' : 'katAusgaben');
  CX.nk = { label: alt || '' };
  const w = modal(`<h2>${alt ? 'Kategorie umbenennen' : 'Eigene Kategorie'}</h2><p class="small mut">${typ === 'katAnlagen' ? 'Für das Anlagenverzeichnis, z. B. Nebelmaschine oder Funkstrecke.' : 'Für Ausgaben, z. B. Dekoration, Kleidung & Bühnenoutfit, Weiterbildung oder Bewirtung.'}${alt ? ' Alle Einträge mit dieser Kategorie werden mit umbenannt.' : ''}</p>
    ${fld('Bezeichnung', 'nk.label')}<div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="katSave">Speichern</button></div>`);
  w._kat = { path, sel, typ, alt };
}

// --- Eigene Preise im Angebot ---
function preisModal(g) {
  g.preise = g.preise || {}; CX.pr = g.preise; CX.gv = g; const S = D.settings, t = S.tarife[tarifId(g)];
  const ek = C(g.show.einkauf), showStd = Math.round(ek * (1 + S.showAufschlag / 100));
  const f = (l, k, std, extra) => fld(l, 'pr.' + k, { t: 'eurOpt', pre: '€', ph: fmtNum(std), hint: `Standard ${eur(std)}${extra || ''}` });
  modal(`<h2>Preise für diesen Gig</h2><p class="small mut">Leer lassen = Standardpreis aus den Einstellungen (${esc(t.label)}). Für einen Rabatt kannst du auch eine weitere Position mit Minusbetrag anlegen.</p>
    <div class="f2">${f('DJ-Stunde', 'std', C(t.std))}${f('Vor- und Nachbereitung', 'vor', C(t.vor))}</div>
    <div class="f2">${f('Verlängerung je angefangener Stunde', 'verl', C(t.verl))}${f('Fahrtkosten je km', 'km', C(S.km))}</div>
    <div class="f2">${g.technik ? f('Eigene DJ-Technik (pauschal)', 'technik', C(S.technik)) : '<div></div>'}${g.show.aktiv && g.show.status === 'angebot' ? f('Showtechnik – Kundenpreis', 'show', showStd, ` (Einkauf ${eur(ek)} + ${S.showAufschlag} %)`) : '<div></div>'}</div>
    <h3>Positionen</h3>${fld('Vor- und Nachbereitung weglassen', 'gv.ohneVor', { type: 'bool' })}<p class="small mut">Fahrtkosten, eigene Technik und Showtechnik schaltest du unter Eckdaten → Leistungen ein oder aus; eigene Positionen kannst du dort hinzufügen und löschen.</p>
    <div class="totals" id="preisSumme"></div>
    <div class="row end"><button class="btn ghost" data-act="preiseReset">Alle auf Standard</button><button class="btn grad" data-act="mclose">Fertig</button></div>`, { onclose: () => { save(); renderGigLive(); } });
  renderPreisSumme();
}
function renderPreisSumme() { const el = $('#preisSumme'); if (!el || !CX.g) return; const g = CX.g, S = D.settings; const neu = angebotLive(g, S).summe, std = angebotLive({ ...g, preise: {}, ohneVor: false }, S).summe; el.innerHTML = `<div><span>Standard</span><b class="num">${eur(std)}</b></div><div><span>Mit deinen Preisen</span><b class="num">${eur(neu)}</b></div><div class="${neu < std ? 'warn' : 'ok'}"><span>Differenz</span><b class="num">${eur(neu - std)}</b></div>`; }

// --- Rechnung bearbeiten ---
function reModal(g) {
  const r = g.rechnung; r.anp = r.anp || {}; r.extra = r.extra || []; CX.ra = r.anp; CX.re = r;
  const c = gigCalcBasis(g, D.settings);
  const basis = c.v.pos.map((p, i) => [String(p.id || i), p]); if (c.verlH) basis.push(['verl', { text: 'Verlängerung', menge: c.verlH, einheit: 'Std.', preis: c.verlSatz }]);
  modal(`<h2>Rechnung bearbeiten</h2><p class="small mut">${direkt(g) ? 'Leere Felder = Wert aus den Eckdaten des Gigs. Mit × entfernst du eine Position von der Rechnung.' : 'Leere Felder = Wert aus dem unterschriebenen Angebot bzw. der bestätigten Spielzeit. Mit × entfernst du eine Position. Das unterschriebene Angebot selbst bleibt unverändert.'}</p>
    <div class="repos" id="rePos"></div>
    <h3>Zusatzpositionen</h3><div id="reExtra"></div><button class="btn ghost sm" data-act="reExtraAdd">+ Position</button>
    <p class="small mut">Für einen Nachlass einfach einen Minusbetrag eintragen, z. B. −50,00.</p>
    <div class="totals" id="reSumme"></div>
    <div class="row end"><button class="btn ghost" data-act="reReset">Anpassungen zurücksetzen</button><button class="btn grad" data-act="mclose">Fertig</button></div>`, { wide: true, onclose: () => { save(); renderGigLive(); } });
  CX.reBasis = basis; renderRePos(); renderReExtra(); renderReSumme();
}
function renderRePos() { const el = $('#rePos'); if (!el) return; const r = CX.re; el.innerHTML = CX.reBasis.map(([k, p]) => { const a = r.anp[k] || {}; if (a.weg) return `<div class="f4r weg"><div class="fld"><span>Entfernt</span><s>${esc(a.text || p.text)} · ${eur(Math.round((gesetzt(a.menge) ? a.menge : p.menge) * (gesetzt(a.preis) ? C(a.preis) : p.preis)))}</s></div><div></div><div class="fld"><span>&nbsp;</span><button class="btn ghost sm" data-act="rePosZurueck" data-k="${k}">Wiederherstellen</button></div></div>`; return `<div class="f4r"><div class="fld"><span>Position</span><input data-b="ra.${k}.text" value="${esc(a.text || '')}" placeholder="${esc(p.text)}"></div>${fld('Menge', `ra.${k}.menge`, { t: 'numOpt', ph: String(p.menge).replace('.', ','), cls: 'sm' })}<div class="fld"><span>Einzelpreis</span><div class="pre2">${fld('', `ra.${k}.preis`, { t: 'eurOpt', pre: '€', ph: fmtNum(p.preis), cls: 'nolabel' })}<button class="ib" data-act="rePosWeg" data-k="${k}" aria-label="Position entfernen" title="Position entfernen">${ico('x')}</button></div></div></div>`; }).join(''); }
function renderReExtra() { const el = $('#reExtra'); if (!el) return; const r = CX.re; el.innerHTML = r.extra.length ? r.extra.map((x, i) => `<div class="f4">${fld('Bezeichnung', `re.extra.${i}.text`, { ph: 'z. B. Zusätzliches Funkmikrofon' })}${fld('Menge', `re.extra.${i}.menge`, { t: 'num', cls: 'sm' })}${fld('Einheit', `re.extra.${i}.einheit`, { cls: 'sm' })}${fld('Preis', `re.extra.${i}.preis`, { t: 'eur', pre: '€' })}<button class="ib" data-act="reExtraDel" data-i="${i}" aria-label="Position entfernen">${ico('x')}</button></div>`).join('') : '<p class="small mut">Keine.</p>'; }
function renderReSumme() { const el = $('#reSumme'); if (!el || !CX.g) return; const rd = rechnungDaten(CX.g, D); el.innerHTML = `<div><span>Rechnungsbetrag${rd.skonto ? ' (nach Skonto)' : ''}</span><b class="num">${eur(rd.total)}</b></div><div><span>Bereits bezahlt</span><b class="num">${eur(rd.bezahlt)}</b></div><div class="${rd.offen > 0 ? 'warn' : 'ok'}"><span>${rd.offen < 0 ? 'Guthaben' : 'Offen'}</span><b class="num">${eur(Math.abs(rd.offen))}</b></div>`; }

// --- Gutschrift-Dialog ---
function guModal(g, x) {
  const rd = g.rechnung.snap, rest = rd.total - gutschriftSumme(g) + (x ? x.total : 0);
  CX.gu = x ? { art: x.art, datum: x.datum, grund: x.grund || '', pos: x.pos.map(p => ({ ...p })), rest, editId: x.id } : { art: 'teil', datum: todayISO(), grund: '', pos: [{ text: '', betrag: 0 }], rest };
  modal(`<h2>${x ? 'Gutschrift ' + esc(x.nummer) + ' bearbeiten' : 'Gutschrift zu ' + esc(g.rechnung.nummer)}</h2>${x ? `<p class="hintbox">Die Nummer ${esc(x.nummer)} bleibt gleich – beim Freigeben ersetzt die neue Fassung die alte${(x.gesendet || []).length ? '; schick sie dem Kunden danach erneut' : ''}.</p>` : ''}<p class="small mut">Rechnungskorrektur: mindert den Rechnungsbetrag. Bekommt die Kundin oder der Kunde dadurch Geld zurück, erfasst du die Überweisung danach als Rückzahlung.</p><div id="guForm"></div>`, { wide: true });
  renderGuForm();
}
function renderGuForm() {
  const gu = CX.gu, g = CX.g, el = $('#guForm'); if (!el) return; const rd = g.rechnung.snap;
  if (gu.art === 'storno') gu.pos = [{ text: `Storno Rechnung ${g.rechnung.nummer}: ${artLabel(g.art)} am ${fmtD(g.datum)}`, betrag: gu.rest }];
  el.innerHTML = `<div class="seg" style="margin-bottom:14px">${[['teil', 'Teilbetrag gutschreiben'], ['storno', 'Ganze Rechnung stornieren']].map(([k, l]) => `<button class="${gu.art === k ? 'on' : ''}" data-act="guArt" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="f2">${fld('Gutschriftdatum', 'gu.datum', { type: 'date', hint: 'Frei wählbar – vorbelegt mit heute' })}${fld('Grund', 'gu.grund', { ph: 'z. B. Kulanz wegen Technikausfall' })}</div>
    <div class="chips">${['Kulanz', 'Veranstaltung abgesagt', 'Spielzeit kürzer als vereinbart', 'Doppelt verrechnet', 'Preisnachlass'].map(t => `<button class="chip" data-act="guGrund" data-t="${t}">${t}</button>`).join('')}</div>
    <h3>Positionen</h3>
    ${gu.art === 'storno' ? `<table class="tbl"><tbody>${rd.pos.map(p => `<tr><td>${esc(p.text)}</td><td class="r nw">${eur(p.betrag)}</td></tr>`).join('')}${rd.skonto ? `<tr class="okc"><td>Skonto</td><td class="r nw">−${eur(rd.skonto)}</td></tr>` : ''}${gu.rest !== rd.total ? `<tr class="muted"><td>bereits gutgeschrieben</td><td class="r nw">−${eur(rd.total - gu.rest)}</td></tr>` : ''}</tbody></table>`
      : `${gu.pos.map((p, i) => `<div class="f4r g2">${fld('Bezeichnung', `gu.pos.${i}.text`, { ph: 'z. B. Nachlass wegen Technikausfall' })}${fld('Betrag', `gu.pos.${i}.betrag`, { t: 'cent', pre: '€' })}${gu.pos.length > 1 ? `<button class="ib" data-act="guPosDel" data-i="${i}" aria-label="Position entfernen">${ico('x')}</button>` : '<span></span>'}</div>`).join('')}<button class="btn ghost sm" data-act="guPosAdd">+ Position</button>`}
    <div class="totals" id="guSumme"></div>
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn ghost" data-act="guPdf">PDF-Vorschau</button><button class="btn grad" data-act="guFrei">Freigeben & senden</button></div>`;
  renderGuSumme();
}
function guTotal() { return CX.gu.pos.reduce((s, p) => s + (p.text || CX.gu.art === 'storno' ? Math.max(0, p.betrag || 0) : 0), 0); }
function renderGuSumme() { const el = $('#guSumme'); if (!el) return; const g = CX.g, gu = CX.gu, t = guTotal(), neu = g.rechnung.snap.total - gutschriftSumme(g) - t, saldo = neu - gigCalc(g, D.settings).bezahlt; el.innerHTML = `<div><span>Gutschrift</span><b class="num">${eur(t)}</b></div><div><span>Neuer Rechnungsbetrag</span><b class="num">${eur(neu)}</b></div><div class="${saldo < 0 ? 'warn' : 'ok'}"><span>${saldo < 0 ? 'Rückzahlung an Kunde' : saldo > 0 ? 'Noch offen' : 'Ausgeglichen'}</span><b class="num">${eur(Math.abs(saldo))}</b></div>${t > gu.rest ? `<p class="hintbox warn" style="grid-column:1/-1">Höchstens ${eur(gu.rest)} möglich – mehr wurde nicht verrechnet.</p>` : ''}`; }

// --- Bar erhalten (Rechnung) ---
const barText = (g, betrag, datum) => `Der Betrag von ${eur(betrag)} wurde ${datum === g.datum ? 'am Veranstaltungstag (' + fmtD(datum) + ')' : 'am ' + fmtD(datum)} in bar dankend erhalten.`;
function barBlock(g, rd, off) {
  const b = g.rechnung.bar = g.rechnung.bar || { aktiv: false, datum: g.datum }; if (!b.manuell) b.datum = g.datum; CX.rb = b;
  return `<div class="barbox">${fld('Bar erhalten', 'rb.aktiv', { type: 'bool' })}
    ${b.aktiv ? `<div class="f2">${fld('Bar übergeben am', 'rb.datum', { type: 'date' })}<div class="fld"><span>Betrag</span><p class="num" style="margin:10px 0 0"><b>${eur(Math.max(0, off))}</b></p></div></div>
    <p class="hintbox ok" id="barText">${off > 0 ? esc(barText(g, off, b.datum || g.datum)) : 'Es ist nichts mehr offen.'}</p><p class="small mut">Bei der Freigabe wird der Betrag als Barzahlung erfasst, steht auf der Rechnung und geht automatisch ins Kassabuch.</p>` : ''}</div>`;
}

function rerenderKeepFocus() { const ae = document.activeElement, id = ae && ae.id, pos = ae && ae.selectionStart; rerenderCurrent(); if (id) { const e = document.getElementById(id); if (e) { e.focus(); try { e.setSelectionRange(pos, pos); } catch (x) {} } } }

// --- Lieferant auswählen oder neu ---
function lieferantFeld(a, e) {
  const lfl = lieferantenListe(D), unsicher = !e.lieferant && !!a.datei;
  const bekannt = a.lieferant && lfl.some(l => l.name === a.lieferant);
  if (lfl.length && !CX.lNeu && (!a.lieferant || bekannt)) return fld('Lieferant', 'a.lieferant', { type: 'select', unsicher, opts: [['', '— Lieferant auswählen —'], ...lfl.map(l => [l.name, `${l.name} · ${l.n} Beleg${l.n === 1 ? '' : 'e'}`]), ['__neuL', '+ Neuer Lieferant …']] });
  return `<label class="fld${unsicher ? ' unsicher' : ''}"><span>Lieferant${unsicher ? ' <em>bitte prüfen</em>' : ''}${CX.lNeu ? ' <em style="color:var(--blue)">neu</em>' : ''}</span><div class="pre2"><input id="f_a_lieferant" data-b="a.lieferant" value="${esc(a.lieferant)}" placeholder="Name des Lieferanten" style="flex:1">${lfl.length ? '<button class="btn ghost sm" data-act="lfListe">Aus Liste wählen</button>' : ''}</div></label>`;
}

function nummernOrdnen(a) {
  if (!D.ausgaben.includes(a)) { belegeNummerieren(D); return; }
  const vorher = a.belegNr; const r = belegeNummerieren(D);
  if (r.geaendert.length && vorher && a.belegNr !== vorher && !belegQueue.length) toast(`Nach Datum einsortiert: ${vorher} → ${a.belegNr}${r.geaendert.length > 1 ? ` (${r.geaendert.length - 1} weitere Nummer${r.geaendert.length > 2 ? 'n' : ''} angepasst)` : ''}`);
}

// --- Kunden & Privat-Zeilen (von mehreren Ansichten genutzt) ---
function neuerKunde() { const k = { id: uid(), nr: String(naechsteKundenNr(D)), anrede: '', land: '', name: '', firma: '', email: '', telefon: '', strasse: '', plz: '', ort: '', uid: '', notizen: '' }; D.kunden.push(k); return k; }
const pName = p => (p.art === 'einlage' ? 'Privateinlage' : 'Privatentnahme') + (p.form === 'sache' ? ' · Sachwert' : p.weg === 'bar' ? ' · bar' : ' · Bank');
function privatRow(p) {
  const an = p.anlageId && D.anlagen.find(a => a.id === p.anlageId);
  return `<button class="lrow" data-act="privatEdit" data-id="${p.id}">${dateTile(p.datum)}<div class="tx"><b>${esc(pName(p))}</b><span>${esc([p.beschreibung, an && an.bezeichnung && 'Anlage: ' + an.bezeichnung].filter(Boolean).join(' · ') || '–')}</span></div><div class="st">${chip(p.form === 'sache' ? 'Sachwert' : 'Geld', p.form === 'sache' ? 'violet' : '')}${p.datei ? '<small class="mut">mit Beleg</small>' : ''}</div><div class="am"><span class="num ${p.art === 'einlage' ? 'okc' : 'warnc'}">${p.art === 'einlage' ? '+' : '−'} ${eur(p.betrag)}</span></div></button>`;
}

// --- „Mehr“ (Handy-Navigation) ---
VIEWS.mehr = () => `<section class="hero"><h1>Mehr</h1></section><div class="list">${[['#belege', 'Ausgaben', 'beleg', 'Belege hochladen, Rechnungen von Lieferanten'], ['#auswertung', 'Auswertung', 'chart', 'Einnahmen, Ausgaben, Monats- und Jahresabschluss'], ['#kassa', 'Kassabuch', 'cash', 'Barzahlungen, Kassastand, Registrierkassen-Grenzen'], ['#kunden', 'Kunden', 'user', 'Alle Kunden & Kontaktdaten'], ['#privat', 'Privat', 'wallet', 'Privateinlagen & -entnahmen'], ['#anlagen', 'Anlagenverzeichnis', 'box', 'DJ-Controller, Lautsprecher, Licht – GWG & AfA'], ['#technik', 'Technik & Locations', 'speaker', 'Locations, Zubehör, Vermietungen, Reservierungen'], ['#musik', 'Musik', 'gigs', 'Musikbibliothek, Einkaufsliste, Playlist-Vorlagen'], ['#sparen', 'Sparen', 'wallet', 'Sparziele, Rücklagen, Wunschliste für den nächsten Kauf'], ['#kundenwert', 'Kundenwert & Stammkunden', 'user', 'Umsatz je Kunde, Stammkunden, Empfehlungen, Geburtstage'], ['#fahrten', 'Fahrtenbuch', 'cal', 'Fahrten zu Gigs, Kilometergeld'], ['#steuer', 'Steuer & SVS', 'chart', 'E1a-Ausfüllhilfe, Rücklage, Termine, Kleinunternehmergrenze, Liquidität'], ['#kennzahlen', 'Kennzahlen & Ziele', 'chart', 'Statistik, Stundenlohn, Break-even, Jahresziele, Werbekanäle, Wrapped'], ['#versicherungen', 'Versicherungen', 'admin', 'Polizzen und Unterlagen'], ['#notfall', 'Notfallplan', 'user', 'Ersatz-DJs, Ersatz-Equipment, wichtige Kontakte'], ['#einstellungen', 'Einstellungen', 'gear', 'Firmendaten, Bank, Preise, Sicherung'], ['/admin', 'Website-Admin', 'home', 'Buchungsanfragen, Kalender, Galerie, Inhalte']].map(([h, l, i, s]) => `<a class="lrow" href="${h}"><div class="av">${ico(i)}</div><div class="tx"><b>${l}</b><span>${s}</span></div><span></span><span class="mut">→</span></a>`).join('')}</div>`;

export {
  ACT, AFTER, CX, EXT, HOOKS, INP, UI, VIEWS, anlageAusBeleg, anlageModal, artNeuModal, artenKarte, ausFilterText,
  ausgabenGefiltert, barText, belegModal, belegeVerarbeiten, chip, closeModal, dateTile, drill, fld, frage,
  gigById, gigGesperrt, gigHead, gigTitel, go, guModal, guTotal, ico, jahresListe, katKarte, katNeuModal,
  kundeModal, log, modal, money, neueAusgabe, neuerKunde, onBind, pName, pdfAktLinks, preisModal, privatRow,
  reModal, render, renderAnlageLive, renderBelegForm, renderGig, renderGigLive, renderGuForm, renderReExtra,
  renderRePos, renderReSumme, rerenderCurrent, save, saveT, scrollSec, sessionStorage_set, setPath, setSave,
  speichertNoch, syncAnlage, setzeEingebettet, ansichtHtml, ansichtNachher
};
