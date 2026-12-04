// DJ RaphX Buchhaltung – „Heute“-Ansicht fürs iPhone: Ablauf, nächster Programmpunkt mit Musik, Kontakte vor Ort,
// Packliste, Spielzeit-Timer, Verlängerung mit Preisvorschau, Barzahlungen & Trinkgeld mit PDF-Beleg, Musikwünsche per QR-Code
import { $, D, esc, toast } from './base.js';
import { addDays, beauftragt, eur, fmtD, fmtDL, fmtWD, gigCalc, nowTS, todayISO, uid, vereinbart, verlStunden, nextNummer } from './core.js';
import { empfaenger, kundeVon, neuesPDF, pdfLib, pt } from './docs.js';
import { anlassText } from './brief.js';
import { Store } from './store.js';
import { qrMatrix, qrSvg } from './qr.js';
import { packItems } from './technik.js';
import { ablaufVon, kontakteVorOrt, punktZeile, sortiert, zMin, zeitplan, zeitplanText } from './ablauf.js';
import {
  ACT, AFTER, CX, EXT, UI, VIEWS, chip, closeModal, dateTile, fld, frage, gigTitel, go, ico, log, modal, save,
  sessionStorage_set
} from './ui.js';

const S = () => D.settings;
const VERL = [30, 60, 90, 120];
const live = g => (g.live = g.live || { start: '', ende: '', erledigt: {} });
const ms = (iso, hhmm) => { const [y, m, d] = iso.split('-').map(Number), [h, mi] = (hhmm || '00:00').split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime(); };
// geplantes Ende inkl. bestätigter Verlängerung (über Mitternacht berücksichtigt)
function planEnde(g) {
  if (!g.beginn || !g.ende) return null;
  let e = ms(g.datum, g.ende); if (zMin(g.ende) <= zMin(g.beginn)) e += 864e5;
  return e + (g.verl && g.verl.bestaetigt ? (+g.verl.minuten || 0) : 0) * 6e4;
}
const dauer = n => { n = Math.max(0, Math.round(n / 1000)); const h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60, s = n % 60; return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; };
const hm = t => new Date(t).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' });
const tel = t => String(t || '').replace(/[^\d+]/g, '');

function heuteGigs() {
  const h = todayISO(), gestern = addDays(h, -1), frueh = new Date().getHours() < 8;
  return D.gigs.filter(g => !g.abgesagt && !g.datumOffen && beauftragt(g) && (g.datum === h || (frueh && g.datum === gestern))).sort((a, b) => (a.beginn || '').localeCompare(b.beginn || ''));
}
function naechsterGig() {
  const h = todayISO();
  return D.gigs.filter(g => !g.abgesagt && !g.datumOffen && beauftragt(g) && g.datum > h).sort((a, b) => a.datum.localeCompare(b.datum))[0] || null;
}

// ===== Ansicht =====
VIEWS.heute = () => {
  const id = location.hash.slice(7), L = heuteGigs();
  const g = id ? D.gigs.find(x => x.id === id) : L.length === 1 ? L[0] : null;
  if (!g) {
    const n = naechsterGig();
    return `<section class="hero"><div><p class="eyebrow">${fmtWD(todayISO())}, ${fmtDL(todayISO())}</p><h1>Heute</h1></div></section>
      ${L.length > 1 ? `<div class="card"><p class="small mut">Heute sind mehrere Gigs geplant:</p><div class="list">${L.map(x => `<a class="lrow" href="#heute-${x.id}">${dateTile(x.datum)}<div class="tx"><b>${esc(gigTitel(x))}</b><span>${esc([x.beginn && x.beginn + '–' + x.ende, x.location.name].filter(Boolean).join(' · '))}</span></div><span class="mut">→</span></a>`).join('')}</div></div>`
        : `<div class="empty card"><b>Heute kein Gig.</b>${n ? `<span>Nächster Gig: ${esc(gigTitel(n))} am ${fmtD(n.datum)}.</span><a class="btn ghost sm" href="#heute-${n.id}">Heute-Ansicht vorab ansehen</a>` : '<span>Keine bestätigten Gigs geplant.</span>'}</div>`}`;
  }
  CX.g = g; CX.hg = g;
  const a = ablaufVon(g), z = zeitplan(g);
  return `<section class="heute" id="heute" data-id="${g.id}">
    <div class="hkopf"><p class="eyebrow">${g.datum === todayISO() ? 'Heute' : fmtWD(g.datum) + ', ' + fmtD(g.datum)} · ${esc(g.beginn || '–')}–${esc(g.ende || '–')} Uhr</p><h1>${esc(gigTitel(g))}</h1>
      <p class="small">${esc([g.location.name, g.location.adresse].filter(Boolean).join(', ') || 'Ort offen')}${g.location.adresse ? ` · <a href="https://maps.apple.com/?daddr=${encodeURIComponent(g.location.adresse)}" target="_blank" rel="noopener noreferrer">Route</a>` : ''} · <a href="#gig-${g.id}">Gig öffnen</a></p></div>
    <div class="hgrid">
      <section class="card htimer" id="hTimer">${timerHtml(g)}</section>
      <section class="card hnext" id="hNext">${nextHtml(g)}</section>
      <section class="card" id="hBar">${barHtml(g)}</section>
      <section class="card" id="hVerl">${verlHtml(g)}</section>
      <section class="card"><div class="ch"><h2>Ablauf</h2><a class="lnk" href="#gig-${g.id}" data-sec="ablauf">bearbeiten</a></div><div id="hAblauf">${ablaufHtml(g)}</div></section>
      <section class="card"><div class="ch"><h2>Kontakte vor Ort</h2></div>${kontakteHtml(g)}</section>
      <section class="card"><div class="ch"><h2>Zeitplan & Packliste</h2></div><p class="zplan">${esc(zeitplanText(z))}</p>${packHtml(g)}${a.outdoor ? `<p class="small">${a.schlechtwetter ? '<b>Schlechtwetter:</b> ' + esc(a.schlechtwetter) : '<span class="warnc">Outdoor – keine Ausweichvariante hinterlegt</span>'}</p>` : ''}${a.nogos ? `<p class="small"><b>No-Gos:</b> ${esc(a.nogos)}</p>` : ''}${a.playlistLink ? `<p class="small"><a href="${esc(a.playlistLink)}" target="_blank" rel="noopener noreferrer">Playlist des Kunden öffnen</a></p>` : ''}</section>
      ${(EXT.heuteKarten || []).map(f => f(g)).join('')}
      <section class="card hqr">${qrHtml()}</section>
    </div></section>`;
};
let tick = null, lock = null;
AFTER.heute = () => {
  clearInterval(tick);
  if (!$('#heute')) return;
  tick = setInterval(() => {
    const el = $('#heute'); if (!el) { clearInterval(tick); tick = null; if (lock) { lock.release().catch(() => {}); lock = null; } return; }
    const g = D.gigs.find(x => x.id === el.dataset.id); if (!g) return;
    const t = $('#hTimer'); if (t && !t.contains(document.activeElement)) t.innerHTML = timerHtml(g);
    if (Date.now() % 30000 < 1000) { const n = $('#hNext'); if (n) n.innerHTML = nextHtml(g); }
  }, 1000);
  const g = CX.hg;
  if (g && live(g).start && !live(g).ende && navigator.wakeLock && !lock) navigator.wakeLock.request('screen').then(l => { lock = l; }).catch(() => {});
};
const hg = () => { const el = $('#heute'); return el ? D.gigs.find(x => x.id === el.dataset.id) : null; };
const teil = (id, html) => { const el = $('#' + id); if (el) el.innerHTML = html; };

// --- Spielzeit-Timer ---
function timerHtml(g) {
  const L = live(g), pe = planEnde(g), now = Date.now();
  if (!L.start) return `<div class="ch"><h2>Spielzeit</h2>${pe ? chip('bis ' + hm(pe), '') : ''}</div><p class="big mut">${esc(g.beginn || '–')}–${esc(hm(pe || 0))}</p><button class="btn grad big" data-act="hStart">Spielzeit starten</button>`;
  const st = new Date(L.start).getTime(), en = L.ende ? new Date(L.ende).getTime() : now, rest = pe ? pe - now : null;
  return `<div class="ch"><h2>Spielzeit</h2>${pe ? chip('Ende ' + hm(pe) + (g.verl && g.verl.bestaetigt && g.verl.minuten ? ` (+${g.verl.minuten} Min.)` : ''), g.verl && g.verl.bestaetigt && g.verl.minuten ? 'violet' : '') : ''}</div>
    <p class="tbig num">${dauer(en - st)}</p>
    <p class="small">${L.ende ? `Beendet um ${hm(en)} · gestartet ${hm(st)}` : rest == null ? `seit ${hm(st)}` : rest >= 0 ? `noch <b>${dauer(rest)}</b> bis ${hm(pe)}` : `<b class="warnc">${dauer(-rest)} über dem Ende</b> – Verlängerung erfassen?`}</p>
    <div class="row">${L.ende ? '<button class="btn ghost sm" data-act="hWeiter">Weiterlaufen lassen</button>' : '<button class="btn ghost sm" data-act="hStop">Spielzeit beenden</button>'}<button class="btn ghost sm" data-act="hReset">Zurücksetzen</button></div>`;
}
ACT.hStart = () => { const g = hg(); if (!g) return; const L = live(g); L.start = new Date().toISOString(); L.ende = ''; log(g, 'Spielzeit gestartet ' + hm(Date.now())); save(); teil('hTimer', timerHtml(g)); if (navigator.wakeLock && !lock) navigator.wakeLock.request('screen').then(l => { lock = l; }).catch(() => {}); };
ACT.hStop = () => { const g = hg(); if (!g) return; live(g).ende = new Date().toISOString(); log(g, 'Spielzeit beendet ' + hm(Date.now())); save(); teil('hTimer', timerHtml(g)); if (lock) { lock.release().catch(() => {}); lock = null; } };
ACT.hWeiter = () => { const g = hg(); if (!g) return; live(g).ende = ''; save(); teil('hTimer', timerHtml(g)); };
ACT.hReset = async () => { const g = hg(); if (!g || !(await frage('Timer zurücksetzen?', 'Start- und Endzeit der Spielzeit werden gelöscht.', 'Zurücksetzen'))) return; const L = live(g); L.start = ''; L.ende = ''; save(); teil('hTimer', timerHtml(g)); };

// --- Nächster Programmpunkt mit Musik ---
function punktZeit(g, p) { const m = zMin(p.zeit); if (m == null) return null; let t = ms(g.datum, p.zeit); if (m < (zMin(g.beginn) ?? 0) - 180) t += 864e5; return t; }
function naechster(g) {
  const E = live(g).erledigt || {}, now = Date.now();
  return sortiert(g).find(p => !E[p.id] && (punktZeit(g, p) == null || punktZeit(g, p) >= now - 30 * 6e4)) || sortiert(g).find(p => !E[p.id]) || null;
}
function nextHtml(g) {
  const p = naechster(g);
  if (!p) return `<div class="ch"><h2>Als Nächstes</h2></div><p class="small mut">${sortiert(g).length ? 'Alle Programmpunkte erledigt ✓' : 'Keine Programmpunkte hinterlegt.'}</p>`;
  const t = punktZeit(g, p), d = t == null ? null : Math.round((t - Date.now()) / 6e4);
  const wann = d == null ? '' : d > 1 ? `in ${d >= 60 ? Math.floor(d / 60) + ' Std. ' + (d % 60) + ' Min.' : d + ' Min.'}` : d >= -1 ? 'jetzt' : `seit ${-d} Min.`;
  return `<div class="ch"><h2>Als Nächstes</h2>${p.zeit ? chip(p.zeit + (wann ? ' · ' + wann : ''), d != null && d <= 10 ? 'amber' : 'blue') : ''}</div>
    <p class="hpunkt">${esc(punktZeile(p) || 'Programmpunkt')}</p>
    ${p.song ? `<p class="hsong">♪ ${esc(p.song)}</p>` : '<p class="small mut">Kein Lied hinterlegt.</p>'}
    ${p.notiz ? `<p class="small mut">${esc(p.notiz)}</p>` : ''}
    <div class="row"><button class="btn grad sm" data-act="hErledigt" data-id="${p.id}">${ico('check')} Erledigt</button></div>`;
}
function ablaufHtml(g) {
  const L = sortiert(g), E = live(g).erledigt || {}, n = naechster(g);
  if (!L.length) return '<p class="small mut">Keine Programmpunkte.</p>';
  return L.map(p => `<div class="hp${E[p.id] ? ' done' : ''}${n === p ? ' now' : ''}"><span class="ppz">${esc(p.zeit || '–')}</span><span class="ppt"><b>${esc(punktZeile(p) || 'Programmpunkt')}</b>${p.song ? `<small>♪ ${esc(p.song)}</small>` : ''}</span><button class="ib" data-act="hErledigt" data-id="${p.id}" aria-label="${E[p.id] ? 'Wieder offen' : 'Erledigt'}">${ico(E[p.id] ? 'back' : 'check')}</button></div>`).join('');
}
ACT.hErledigt = el => { const g = hg(); if (!g) return; const E = live(g).erledigt = live(g).erledigt || {}; if (E[el.dataset.id]) delete E[el.dataset.id]; else E[el.dataset.id] = nowTS(); save(); teil('hNext', nextHtml(g)); teil('hAblauf', ablaufHtml(g)); };

// --- Kontakte, Packliste ---
function kontakteHtml(g) {
  const L = kontakteVorOrt(g);
  return L.length ? `<div class="list">${L.map(k => `<div class="hk"><div><b>${esc(k.name)}</b><small class="mut">${esc(k.rolle || '')}</small></div>${k.telefon ? `<a class="btn ghost sm" href="tel:${esc(tel(k.telefon))}">Anrufen</a><a class="btn ghost sm" href="https://wa.me/${esc(waNr(k.telefon))}" target="_blank" rel="noopener noreferrer">WhatsApp</a>` : ''}</div>`).join('')}</div>` : '<p class="small mut">Keine Kontakte hinterlegt.</p>';
}
function packHtml(g) {
  const it = packItems(g), P = g.pack || { ein: {}, zurueck: {} }, ein = it.filter(i => P.ein && P.ein[i.key]), zur = ein.filter(i => P.zurueck && P.zurueck[i.key]);
  return `<p class="small">Packliste: <b>${ein.length} von ${it.length}</b> eingepackt${ein.length ? ` · ${zur.length} von ${ein.length} wieder eingeladen` : ''} <button class="lnk" data-act="hPack">öffnen</button></p>`;
}
ACT.hPack = () => { const g = hg(); if (!g) return; sessionStorage_set('sec', 'technik'); go('gig-' + g.id); };

// --- Verlängerung mit Preisvorschau ---
function verlBasis(g) { return g.verl && g.verl.bestaetigt ? (+g.verl.minuten || 0) : 0; }
function verlPreis(g, x) {
  const satz = vereinbart(g, S()).tarif.verl, b = verlBasis(g), alt = verlStunden(b), neu = verlStunden(b + x);
  return { satz, b, alt, neu, mehr: (neu - alt) * satz, gesamt: neu * satz };
}
function verlHtml(g) {
  const x = UI.hVerl || 0, b = verlBasis(g), pe = planEnde(g), frei = g.rechnung && g.rechnung.status === 'freigegeben';
  const p = x ? verlPreis(g, x) : null;
  return `<div class="ch"><h2>Verlängerung</h2>${b ? chip(`bestätigt: ${b} Min. = ${eur(verlPreis(g, 0).gesamt)}`, 'violet') : ''}</div>
    <p class="small mut">Zusätzliche Spielzeit wählen – Aufpreis laut Angebot (${eur(verlPreis(g, 0).satz)} je angefangene Stunde).</p>
    <div class="seg hverl">${VERL.map(m => `<button class="${x === m ? 'on' : ''}" data-act="hVerlX" data-m="${m}">+${m} Min.</button>`).join('')}</div>
    ${p ? `<div class="vprev"><div><span>Aufpreis</span><b class="num">${eur(p.mehr)}</b><small>${p.neu - p.alt} angefangene Std. × ${eur(p.satz)}${p.b ? ` · Verlängerung gesamt ${p.b + x} Min. = ${eur(p.gesamt)}` : ''}</small></div><div><span>Neues Ende</span><b class="num">${pe ? hm(pe + x * 6e4) : '–'}</b></div></div>
      ${frei ? '<p class="hintbox bad">Die Rechnung ist schon freigegeben – die Verlängerung muss dort nachträglich ergänzt werden.</p>' : ''}
      <div class="row"><button class="btn ghost sm" data-act="hVerlX" data-m="0">Abbrechen</button><button class="btn grad" data-act="hVerlOk">Verlängerung bestätigt</button></div>` : ''}`;
}
ACT.hVerlX = el => { UI.hVerl = +el.dataset.m || 0; const g = hg(); if (g) teil('hVerl', verlHtml(g)); };
ACT.hVerlOk = () => {
  const g = hg(), x = UI.hVerl; if (!g || !x) return;
  const p = verlPreis(g, x);
  g.verl.minuten = p.b + x; g.verl.bestaetigt = true; g.verl.datum = todayISO();
  log(g, `Verlängerung bestätigt: +${x} Min. (gesamt ${g.verl.minuten} Min. = ${p.neu} Std. × ${eur(p.satz)} = ${eur(p.gesamt)}) – für die Schlussrechnung übernommen`);
  UI.hVerl = 0; save(); teil('hVerl', verlHtml(g)); teil('hTimer', timerHtml(g)); teil('hBar', barHtml(g)); toast(`Verlängerung +${x} Min. erfasst – Aufpreis ${eur(p.mehr)}.`);
};

// --- Barzahlungen & Trinkgeld ---
function barHtml(g) {
  const c = gigCalc(g, S()), h = todayISO();
  const anzOffen = c.f.length > 1 && c.f[0].offen > 0 ? c.f[0].offen : 0;
  const heuteZ = (g.zahlungen || []).filter(z => (z.datum >= g.datum && z.datum <= addDays(g.datum, 1)) || z.datum === h);
  const tips = g.trinkgeld || [];
  return `<div class="ch"><h2>Kassiert</h2></div>
    <div class="vprev"><div><span>Gesamt laut Angebot</span><b class="num">${eur(c.ziel)}</b>${c.verlBetrag ? `<small>inkl. Verlängerung ${eur(c.verlBetrag)}</small>` : ''}</div><div><span>Bereits bezahlt</span><b class="num">${eur(c.bezahlt)}</b></div><div class="${c.offen > 0 ? 'warn' : 'ok'}"><span>Offen</span><b class="num">${eur(Math.max(0, c.offen))}</b>${c.offen < 0 ? `<small>${eur(-c.offen)} zu viel</small>` : ''}</div></div>
    <div class="row">${anzOffen ? `<button class="btn ghost" data-act="hBarNeu" data-t="anz">Anzahlung bar</button>` : ''}<button class="btn grad" data-act="hBarNeu" data-t="rest"${c.offen > 0 ? '' : ' disabled'}>Restzahlung bar</button><button class="btn ghost" data-act="hBarNeu" data-t="tip">+ Trinkgeld</button></div>
    ${heuteZ.length || tips.length ? `<div class="list hz">${heuteZ.map(z => `<div class="hk"><div><b class="num">${eur(z.betrag)}</b><small class="mut">${esc(z.notiz || 'Zahlung')} · ${z.art === 'bar' ? 'bar' : 'Überweisung'} · ${fmtD(z.datum)}</small></div>${z.art === 'bar' ? `<button class="btn ghost sm" data-act="hBeleg" data-id="${z.id}">${z.beleg ? 'Beleg ' + esc(z.beleg.nummer) : 'PDF-Beleg'}</button>` : ''}</div>`).join('')}${tips.map(t => `<div class="hk"><div><b class="num">${eur(t.betrag)}</b><small class="mut">Trinkgeld · ${t.art === 'bar' ? 'bar' : 'Überweisung'} · ${fmtD(t.datum)}</small></div><button class="ib" data-act="hTipDel" data-id="${t.id}" aria-label="Trinkgeld löschen">${ico('x')}</button></div>`).join('')}</div>` : ''}
    <p class="small mut">Trinkgeld wird getrennt von der Gage erfasst (eigene Zeile in Kassabuch und Einnahmen-Ausgaben-Rechnung).</p>`;
}
ACT.hBarNeu = el => {
  const g = hg(); if (!g) return;
  const t = el.dataset.t, c = gigCalc(g, S());
  const anzOffen = c.f.length > 1 && c.f[0].offen > 0 ? c.f[0].offen : 0;
  CX.hz = { typ: t, betrag: t === 'anz' ? anzOffen : t === 'rest' ? Math.max(0, c.offen) : 0, art: 'bar', beleg: t !== 'tip', datum: todayISO() };
  const titel = { anz: 'Anzahlung bar kassiert', rest: 'Restzahlung bar kassiert', tip: 'Trinkgeld' }[t];
  modal(`<h2>${titel}</h2><p class="small mut">${esc(gigTitel(g))}${t === 'rest' && c.bezahlt > 0 ? ` · bereits bezahlt ${eur(c.bezahlt)} – offen ${eur(Math.max(0, c.offen))}` : ''}</p>
    <div class="f2">${fld('Betrag', 'hz.betrag', { t: 'cent', pre: '€' })}${fld('Datum', 'hz.datum', { type: 'date' })}</div>
    <div class="seg" id="hzArt" style="margin:8px 0">${hzArt()}</div>
    ${t !== 'tip' ? fld('PDF-Beleg (Quittung) erstellen', 'hz.beleg', { type: 'bool' }) : ''}
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="hBarSave">Speichern</button></div>`);
};
const hzArt = () => [['bar', 'Bar'], ['bank', 'Überweisung / Karte']].map(([k, l]) => `<button class="${CX.hz.art === k ? 'on' : ''}" data-act="hzArt" data-v="${k}">${l}</button>`).join('');
ACT.hzArt = el => { CX.hz.art = el.dataset.v; $('#hzArt').innerHTML = hzArt(); };
ACT.hBarSave = async el => {
  const g = hg(), z = CX.hz; if (!g) return;
  if (!(z.betrag > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(z.datum || '')) return toast('Betrag und Datum angeben.', 'err');
  if (z.typ === 'tip') {
    (g.trinkgeld = g.trinkgeld || []).push({ id: uid(), datum: z.datum, betrag: z.betrag, art: z.art, erfasst: nowTS() });
    log(g, `Trinkgeld ${eur(z.betrag)} (${z.art === 'bar' ? 'bar – ins Kassabuch' : 'unbar'}) erfasst`);
    save(); closeModal(); teil('hBar', barHtml(g)); return toast('Trinkgeld erfasst.');
  }
  const notiz = (z.typ === 'anz' ? 'Anzahlung' : 'Restzahlung') + (z.art === 'bar' ? ' bar beim Gig' : ' beim Gig');
  if (g.zahlungen.some(x => x.datum === z.datum && x.betrag === z.betrag) && !(await frage('Doppelte Zahlung?', `Am ${fmtD(z.datum)} ist bereits eine Zahlung über ${eur(z.betrag)} erfasst. Trotzdem erfassen?`, 'Trotzdem erfassen'))) return;
  const zz = { id: uid(), datum: z.datum, betrag: z.betrag, notiz, art: z.art, erfasst: nowTS() };
  g.zahlungen.push(zz);
  log(g, `${notiz}: ${eur(z.betrag)} erfasst${z.art === 'bar' ? ' – ins Kassabuch' : ''}`);
  save(); closeModal(); teil('hBar', barHtml(g));
  toast('Zahlung erfasst.');
  if (z.beleg && z.art === 'bar') await EXT.mitLaden(null, () => belegZeigen(g, zz));
};
ACT.hTipDel = async el => {
  const g = hg(), t = (g.trinkgeld || []).find(x => x.id === el.dataset.id); if (!t) return;
  if (!(await frage('Trinkgeld löschen?', `Trinkgeld über ${eur(t.betrag)} vom ${fmtD(t.datum)} entfernen?`, 'Löschen', { danger: true }))) return;
  g.trinkgeld = g.trinkgeld.filter(x => x !== t); log(g, `Trinkgeld ${eur(t.betrag)} gelöscht`); save(); teil('hBar', barHtml(g));
};
ACT.hBeleg = el => { const g = hg(), z = g && g.zahlungen.find(x => x.id === el.dataset.id); if (z) EXT.mitLaden(el, () => belegZeigen(g, z)); };

// Quittung (PDF-Beleg) für eine Barzahlung
async function belegZeigen(g, z) {
  if (z.beleg && z.beleg.datei) { const b = await Store.getFile(z.beleg.datei); if (b) return EXT.vorschau('Beleg ' + z.beleg.nummer, b, z.beleg.nummer + '.pdf'); }
  const N = S().nummern; N.QU = N.QU || {};
  const nr = (z.beleg && z.beleg.nummer) || nextNummer(D, 'QU', z.datum);
  const bytes = await quittungPdf(g, z, nr);
  const datei = await Store.putFile(`dokumente/${nr}.pdf`, bytes);
  z.beleg = { nummer: nr, datei, erstellt: nowTS() }; log(g, `Beleg ${nr} über ${eur(z.betrag)} erstellt`); save();
  teil('hBar', barHtml(g));
  EXT.vorschau('Beleg ' + nr, bytes, nr + '.pdf');
}
async function quittungPdf(g, z, nr) {
  const ctx = await neuesPDF(D), { K, M, W } = ctx, f = S().firma, c = gigCalc(g, S());
  ctx.newPage('Quittung', nr);
  const kv = (l, v, o = {}) => { ctx.ensure(16); ctx.text(l, M, ctx.y, { color: K.mut }); ctx.para(v, M + 130, W - 2 * M - 130, o); ctx.y -= 4; };
  kv('Datum', fmtD(z.datum));
  kv('Erhalten von', empfaenger(D, g).filter(Boolean).join(', '));
  kv('Verwendungszweck', `${z.notiz || 'Zahlung'} – DJ-Leistung bei ${anlassText(g)} am ${fmtD(g.datum)}${g.angebot && g.angebot.nummer ? ` (${g.angebot.nummer})` : ''}`);
  kv('Zahlungsart', 'Barzahlung');
  ctx.y -= 10; ctx.rect(M, ctx.y - 14, W - 2 * M, 40, K.soft);
  ctx.text('Betrag erhalten', M + 14, ctx.y + 2, { bold: true, size: 12 });
  ctx.text(eur(z.betrag), W - M - 14, ctx.y, { bold: true, size: 18, align: 'right' }); ctx.y -= 46;
  const vor = c.bezahlt - z.betrag;
  kv('Stand nach Zahlung', `Gesamtbetrag ${eur(c.ziel)} · vorher bezahlt ${eur(Math.max(0, vor))} · diese Zahlung ${eur(z.betrag)} · noch offen ${eur(Math.max(0, c.offen))}`);
  ctx.y -= 40; ctx.hline(ctx.y, M, M + 220, K.ink, 0.8); ctx.y -= 12;
  ctx.text(`${f.ort ? f.ort + ', ' : ''}${fmtD(z.datum)} · ${f.inhaber || f.name}`, M, ctx.y, { size: 8.5, color: K.mut });
  ctx.y -= 26; ctx.para('Betrag dankend erhalten. Dieser Beleg bestätigt den Empfang der Barzahlung; die Abrechnung erfolgt mit der Rechnung.', M, W - 2 * M, { size: 8.5, color: K.mut });
  ctx.footer(); return ctx.doc.save();
}

// --- Musikwünsche per QR-Code ---
function waNr(t) {
  let d = String(t || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1); else if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '43' + d.slice(1);
  return d.replace(/\D/g, '');
}
function waLink() {
  const nr = waNr(S().whatsapp || S().firma.telefon); if (!nr) return '';
  const text = S().musikwunschText || `Hallo ${S().firma.name || 'DJ'}! Mein Musikwunsch: `;
  return `https://wa.me/${nr}?text=${encodeURIComponent(text)}`;
}
function qrHtml() {
  const l = waLink();
  if (!l) return '<div class="ch"><h2>Musikwünsche per QR-Code</h2></div><p class="small mut">Bitte in den <a href="#einstellungen">Einstellungen</a> deine WhatsApp-Nummer eintragen.</p>';
  return `<div class="ch"><h2>Musikwünsche per QR-Code</h2></div>
    <div class="qrwrap">${qrSvg(l, { size: 180 })}<div><p class="small">Gäste scannen den Code mit der Handykamera – WhatsApp öffnet sich mit einer vorbereiteten Nachricht an dich, sie tragen nur noch ihren Wunsch ein.</p>
    <div class="row"><button class="btn grad sm" data-act="tischkarte">${ico('down')} Tischkarten (PDF)</button><a class="btn ghost sm" href="${esc(l)}" target="_blank" rel="noopener noreferrer">Testen</a></div></div></div>`;
}
async function tischkartePdf() {
  const L = await pdfLib(), doc = await L.PDFDocument.create(), F = await doc.embedFont(L.StandardFonts.Helvetica), B = await doc.embedFont(L.StandardFonts.HelveticaBold);
  const W = 595.28, H = 841.89, p = doc.addPage([W, H]), M = qrMatrix(waLink()), n = M.length;
  const ink = L.rgb(0.08, 0.09, 0.16), mut = L.rgb(0.35, 0.38, 0.5), viol = L.rgb(0.486, 0.227, 1);
  const mitte = (s, y, f, size, color) => { s = pt(s); p.drawText(s, { x: (W - f.widthOfTextAtSize(s, size)) / 2, y, size, font: f, color }); };
  for (const y0 of [H / 2, 0]) {
    const h = H / 2;
    for (let i = 0; i < 40; i++) { const t = i / 39; p.drawRectangle({ x: 40 + (W - 80) * i / 40, y: y0 + h - 46, width: (W - 80) / 40 + 0.5, height: 4, color: L.rgb((14 + 110 * t) / 255, (165 - 107 * t) / 255, 1) }); }
    mitte('MUSIKWUNSCH?', y0 + h - 90, B, 30, ink);
    mitte('Code mit der Handykamera scannen -', y0 + h - 116, F, 12, mut);
    mitte('WhatsApp öffnet sich mit einer Nachricht an den DJ.', y0 + h - 132, F, 12, mut);
    const q = 190, m = q / (n + 8), qx = (W - q) / 2, qy = y0 + 60;
    p.drawRectangle({ x: qx, y: qy, width: q, height: q, color: L.rgb(1, 1, 1) });
    M.forEach((row, yy) => row.forEach((on, xx) => { if (on) p.drawRectangle({ x: qx + (xx + 4) * m, y: qy + q - (yy + 5) * m, width: m + 0.05, height: m + 0.05, color: ink }); }));
    mitte(String(S().firma.name || 'DJ RAPHX').toUpperCase(), y0 + 34, B, 13, viol);
    if (y0 > 0) for (let x = 20; x < W - 20; x += 12) p.drawLine({ start: { x, y: y0 }, end: { x: x + 6, y: y0 }, thickness: 0.6, color: mut });
  }
  doc.setTitle('Musikwunsch Tischkarte'); return doc.save();
}
ACT.tischkarte = el => EXT.mitLaden(el, async () => EXT.vorschau('Tischkarten – Musikwunsch', await tischkartePdf(), 'Musikwunsch Tischkarte.pdf'));

// ===== Übersicht & Einstellungen =====
function startTodo() {
  const L = heuteGigs();
  return L.length ? `<section class="todo">${L.map(g => `<a class="todoRow" href="#heute-${g.id}">${dateTile(g.datum)}<div class="tx"><b>Heute: ${esc(gigTitel(g))}</b><span>${esc([g.beginn && g.beginn + '–' + g.ende + ' Uhr', g.location.name].filter(Boolean).join(' · '))}</span></div><span class="act">Heute-Ansicht →</span></a>`).join('')}</section>` : '';
}
function einstKarte() {
  CX.s = D.settings;
  return `<section class="card"><div class="ch"><h2>Heute-Ansicht & Musikwünsche</h2></div>
    <div class="f2">${fld('WhatsApp-Nummer für Musikwünsche', 's.whatsapp', { type: 'tel', ph: S().firma.telefon || '+43 …', hint: 'leer = Telefonnummer aus den Firmendaten' })}${fld('Vorbereitete Nachricht', 's.musikwunschText', { ph: `Hallo ${S().firma.name || 'DJ'}! Mein Musikwunsch: ` })}</div></section>`;
}
(EXT.startTodos = EXT.startTodos || []).unshift(startTodo);
(EXT.einst = EXT.einst || []).push(einstKarte);
EXT.vorRender = base => { if (base !== 'heute') { clearInterval(tick); tick = null; if (lock) { lock.release().catch(() => {}); lock = null; } } };

export { heuteGigs, planEnde, waLink };
