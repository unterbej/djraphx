// DJ RaphX Buchhaltung – Terminkalender, Vormerkungen, Sperrtage, Anfragen aus Nachrichten, Absagen & Weitervermittlung
import { $, D, esc, toast } from './base.js';
import {
  ABSAGE_GRUENDE, KAL_TYPEN, KANAELE, MONATE, MON_K, addDays, artenListe, beauftragt, diffDays, eur,
  fmtD, fmtDL, fmtWD, kalEintraege, konflikte, newGig, nowTS, pad, parseISO, stundenAusZeit,
  terminTage, terminTitel, toISO, todayISO, uid, vormerkungAktiv
} from './core.js';
import { Store } from './store.js';
import { erkenneAnfrage } from './erkennen.js';
import {
  ACT, CX, EXT, HOOKS, UI, VIEWS, chip, closeModal, fld, frage, go, ico, log, modal, neuerKunde, render,
  renderGig, save
} from './ui.js';

// ===== KALENDER =====
const ANSICHTEN = [['jahr', 'Jahr'], ['monat', 'Monat'], ['woche', 'Woche'], ['tag', 'Tag']];
const WT_KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const RANG = { sperre: 0, bestaetigt: 1, vormerkung: 2, anfrage: 3, termin: 4 };
const kal = () => (UI.kal = UI.kal || { ansicht: 'monat', datum: todayISO(), aus: {} });
const montag = s => { const d = parseISO(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return toISO(d); };
const monatsEnde = (y, m) => toISO(new Date(y, m + 1, 0));
const sichtbar = e => !kal().aus[e.typ];
const vormerkTage = () => +(D.settings.vormerkTage || 7) || 7;

function zeitraum(k) {
  const d = parseISO(k.datum), y = d.getFullYear(), m = d.getMonth();
  if (k.ansicht === 'jahr') return { von: `${y}-01-01`, bis: `${y}-12-31`, titel: String(y) };
  if (k.ansicht === 'woche') { const v = montag(k.datum), b = addDays(v, 6); return { von: v, bis: b, titel: `${fmtD(v).slice(0, 6)} – ${fmtD(b)}`, sub: `KW ${kw(v)}` }; }
  if (k.ansicht === 'tag') return { von: k.datum, bis: k.datum, titel: `${fmtWD(k.datum)}, ${fmtDL(k.datum)}` };
  return { von: toISO(new Date(y, m, 1)), bis: monatsEnde(y, m), titel: `${MONATE[m]} ${y}` };
}
function kw(s) { const d = parseISO(s); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7)); const w1 = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - w1) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7); }
function proTag(liste) { const m = {}; for (const e of liste) (m[e.datum] = m[e.datum] || []).push(e); return m; }

const eintragBtn = (e, lang) => {
  const zeit = e.beginn ? `<i>${esc(e.beginn)}</i>` : '';
  const ziel = e.gig ? `data-act="kalGig" data-id="${e.gig.id}"` : `data-act="kalTermin" data-id="${e.termin.id}"`;
  return `<button class="ke ${e.typ}" ${ziel} title="${esc(KAL_TYPEN[e.typ].label + ': ' + e.titel + (e.sub ? ' · ' + e.sub : ''))}">${zeit}<b>${esc(e.titel)}</b>${lang && e.sub ? `<small>${esc(e.sub)}</small>` : ''}</button>`;
};
const legende = () => `<div class="klegende">${Object.entries(KAL_TYPEN).map(([k, t]) => `<button class="kl ${k}${kal().aus[k] ? ' aus' : ''}" data-act="kalFilter" data-t="${k}" aria-pressed="${!kal().aus[k]}"><span></span>${esc(t.label)}</button>`).join('')}</div>`;

VIEWS.kalender = () => {
  const k = kal(), z = zeitraum(k), h = todayISO();
  const liste = kalEintraege(D, z.ansicht === 'woche' ? z.von : z.von, z.bis).filter(sichtbar);
  let inhalt = '';
  if (k.ansicht === 'jahr') inhalt = jahrAnsicht(+k.datum.slice(0, 4), liste, h);
  else if (k.ansicht === 'woche') inhalt = wocheAnsicht(z.von, liste, h);
  else if (k.ansicht === 'tag') inhalt = tagAnsicht(k.datum, liste, h);
  else inhalt = monatAnsicht(k.datum, h);
  const offen = D.gigs.filter(g => !g.abgesagt && g.datumOffen).length;
  return `<section class="hero"><div><p class="eyebrow">Terminkalender</p><h1>Kalender</h1></div>
    <div class="row"><button class="btn ghost" data-act="terminNeu" data-typ="sperre" data-d="${k.ansicht === 'tag' ? k.datum : ''}">${ico('x')} Sperren / Urlaub</button><button class="btn ghost" data-act="terminNeu" data-typ="termin" data-d="${k.ansicht === 'tag' ? k.datum : ''}">${ico('plus')} Termin</button><button class="btn grad" data-act="anfrageEinfuegen">${ico('plus')} Anfrage einfügen</button></div></section>
  <div class="kbar"><div class="seg">${ANSICHTEN.map(([a, l]) => `<button class="${k.ansicht === a ? 'on' : ''}" data-act="kalAnsicht" data-a="${a}">${l}</button>`).join('')}</div>
    <div class="knav"><button class="ib" data-act="kalSchritt" data-d="-1" aria-label="Zurück">${ico('back')}</button><button class="btn ghost sm" data-act="kalHeute">Heute</button><button class="ib fw" data-act="kalSchritt" data-d="1" aria-label="Weiter">${ico('back')}</button><h2>${esc(z.titel)}${z.sub ? ` <small class="mut">${z.sub}</small>` : ''}</h2></div></div>
  ${legende()}
  ${inhalt}
  ${offen ? `<p class="small mut">${offen} ${offen === 1 ? 'Anfrage hat' : 'Anfragen haben'} noch kein festes Datum und ${offen === 1 ? 'steht' : 'stehen'} deshalb nicht im Kalender. <a class="lnk" href="#gigs">Zu den Gigs →</a></p>` : ''}
  <p class="small mut">Bestätigte Gigs kannst du automatisch in deinen Apple-Kalender übernehmen: <a class="lnk" href="#einstellungen" data-act="zuKalAbo">Apple-Kalender einrichten →</a></p>`;
};

function monatAnsicht(datum, h) {
  const d = parseISO(datum), y = d.getFullYear(), m = d.getMonth();
  const start = montag(toISO(new Date(y, m, 1))), ende = addDays(montag(monatsEnde(y, m)), 6);
  const pt = proTag(kalEintraege(D, start, ende).filter(sichtbar));
  let zellen = '';
  for (let t = start; t <= ende; t = addDays(t, 1)) {
    const es = pt[t] || [], anders = +t.slice(5, 7) !== m + 1, gesperrt = es.some(e => e.typ === 'sperre');
    const top = es.reduce((a, e) => (a == null || RANG[e.typ] < RANG[a] ? e.typ : a), null);
    zellen += `<div class="kz${anders ? ' anders' : ''}${t === h ? ' heute' : ''}${gesperrt ? ' gesperrt' : ''}${top ? ' hat-' + top : ''}${t < h ? ' vorbei' : ''}">
      <button class="kd" data-act="kalTag" data-d="${t}" aria-label="${fmtWD(t)}, ${fmtDL(t)}">${+t.slice(8)}</button>
      <div class="kes">${es.slice(0, 3).map(e => eintragBtn(e)).join('')}${es.length > 3 ? `<button class="kmehr" data-act="kalTag" data-d="${t}">+${es.length - 3} weitere</button>` : ''}</div>
      <div class="kdots">${es.slice(0, 5).map(e => `<i class="${e.typ}"></i>`).join('')}</div></div>`;
  }
  return `<div class="kmonat"><div class="kwt">${WT_KURZ.map(w => `<span>${w}</span>`).join('')}</div><div class="kgrid">${zellen}</div></div>`;
}

function jahrAnsicht(y, liste, h) {
  const pt = proTag(liste);
  let out = '';
  for (let m = 0; m < 12; m++) {
    const start = montag(toISO(new Date(y, m, 1))), ende = monatsEnde(y, m);
    const gigs = liste.filter(e => e.gig && e.typ === 'bestaetigt' && +e.datum.slice(5, 7) === m + 1).length;
    let tage = '';
    for (let t = start; t <= ende; t = addDays(t, 1)) {
      if (+t.slice(5, 7) !== m + 1) { tage += '<span></span>'; continue; }
      const es = pt[t] || [], top = es.reduce((a, e) => (a == null || RANG[e.typ] < RANG[a] ? e.typ : a), null);
      tage += `<button class="jt${top ? ' ' + top : ''}${t === h ? ' heute' : ''}" data-act="kalTag" data-d="${t}" title="${esc(fmtD(t) + (es.length ? ' – ' + es.map(e => e.titel).join(', ') : ''))}">${+t.slice(8)}</button>`;
    }
    out += `<div class="jm"><button class="jmk" data-act="kalMonat" data-d="${y}-${pad(m + 1)}-01"><b>${MONATE[m]}</b>${gigs ? `<small>${gigs} ${gigs === 1 ? 'Gig' : 'Gigs'}</small>` : ''}</button><div class="jwt">${WT_KURZ.map(w => `<span>${w[0]}</span>`).join('')}</div><div class="jtage">${tage}</div></div>`;
  }
  return `<div class="kjahr">${out}</div>`;
}

function wocheAnsicht(von, liste, h) {
  const pt = proTag(liste);
  let out = '';
  for (let i = 0; i < 7; i++) {
    const t = addDays(von, i), es = pt[t] || [];
    out += `<div class="kw${t === h ? ' heute' : ''}${es.some(e => e.typ === 'sperre') ? ' gesperrt' : ''}"><button class="kwk" data-act="kalTag" data-d="${t}"><span>${WT_KURZ[i]}</span><b>${+t.slice(8)}. ${MON_K[+t.slice(5, 7) - 1]}</b></button>
      <div class="kes">${es.length ? es.map(e => eintragBtn(e, true)).join('') : '<span class="frei">frei</span>'}</div></div>`;
  }
  return `<div class="kwoche">${out}</div>`;
}

function tagAnsicht(t, liste, h) {
  const es = liste.filter(e => e.datum === t);
  const best = es.filter(e => e.typ === 'bestaetigt'), sperr = es.filter(e => e.typ === 'sperre');
  const status = sperr.length ? `<p class="hintbox bad">Dieser Tag ist gesperrt – neue Anfragen bitte ablehnen oder weitervermitteln.</p>`
    : best.length > 1 ? `<p class="hintbox bad">Doppelbuchung – ${best.length} bestätigte Gigs an diesem Tag!</p>`
      : best.length ? `<p class="hintbox ok">Gebucht.${es.length > 1 ? ' Weitere Anfragen für diesen Tag absagen oder weitervermitteln.' : ''}</p>`
      : es.some(e => e.typ === 'vormerkung') ? '<p class="hintbox warn">Vorgemerkt – bei einer weiteren Anfrage zuerst beim vorgemerkten Kunden nachfragen.</p>'
        : t >= h ? '<p class="hintbox">Noch frei.</p>' : '';
  return `<section class="card ktag">${status}
    <div class="list">${es.length ? es.map(e => tagZeile(e)).join('') : '<div class="empty"><b>Keine Einträge.</b><span>Lege eine Anfrage, einen Termin oder einen Sperrtag für diesen Tag an.</span></div>'}</div>
    <div class="row"><button class="btn ghost sm" data-act="anfrageAmTag" data-d="${t}">${ico('plus')} Anfrage an diesem Tag</button><button class="btn ghost sm" data-act="terminNeu" data-typ="termin" data-d="${t}">${ico('plus')} Termin</button><button class="btn ghost sm" data-act="terminNeu" data-typ="sperre" data-d="${t}">Tag sperren</button></div></section>`;
}
function tagZeile(e) {
  const g = e.gig, t = e.termin;
  const zeit = e.beginn ? `${e.beginn}${e.ende ? '–' + e.ende : ''} Uhr` : 'ganztägig';
  let info = '';
  if (g && e.typ === 'vormerkung') info = `<small class="warn">Vorgemerkt bis ${fmtD(g.vormerkung.bis)} (${restText(g.vormerkung.bis)})</small>`;
  if (g && e.typ === 'anfrage' && g.vormerkung && g.vormerkung.bis < todayISO()) info = `<small class="warn">Vormerkung abgelaufen am ${fmtD(g.vormerkung.bis)}</small>`;
  const ziel = g ? `data-act="kalGig" data-id="${g.id}"` : `data-act="kalTermin" data-id="${t.id}"`;
  return `<button class="lrow kzeile ${e.typ}" ${ziel}><span class="kstrich"></span><div class="tx"><b>${esc(e.titel)}</b><span>${esc([zeit, e.sub].filter(Boolean).join(' · '))}</span>${info}</div><div class="st">${chip(KAL_TYPEN[e.typ].label, KAL_TYPEN[e.typ].ton)}</div><span class="mut">→</span></button>`;
}
const restText = bis => { const n = diffDays(todayISO(), bis); return n === 0 ? 'endet heute' : n === 1 ? 'noch 1 Tag' : n > 0 ? `noch ${n} Tage` : 'abgelaufen'; };

// --- Navigation im Kalender ---
ACT.kalAnsicht = el => { kal().ansicht = el.dataset.a; render(); };
ACT.kalHeute = () => { kal().datum = todayISO(); render(); };
ACT.kalSchritt = el => {
  const k = kal(), n = +el.dataset.d, d = parseISO(k.datum);
  if (k.ansicht === 'jahr') d.setFullYear(d.getFullYear() + n);
  else if (k.ansicht === 'monat') { d.setDate(1); d.setMonth(d.getMonth() + n); }
  else d.setDate(d.getDate() + (k.ansicht === 'woche' ? 7 : 1) * n);
  k.datum = toISO(d); render();
};
ACT.kalTag = el => { const k = kal(); k.datum = el.dataset.d; k.ansicht = 'tag'; if (location.hash !== '#kalender') go('kalender'); else render(); };
ACT.kalMonat = el => { const k = kal(); k.datum = el.dataset.d; k.ansicht = 'monat'; render(); };
ACT.kalFilter = el => { const k = kal(); k.aus[el.dataset.t] = !k.aus[el.dataset.t]; render(); };
ACT.kalGig = el => go('gig-' + el.dataset.id);
ACT.kalTermin = el => { const t = (D.termine || []).find(x => x.id === el.dataset.id); if (t) terminModal(t, false); };
ACT.zuKalAbo = () => { go('einstellungen'); setTimeout(() => { const c = document.getElementById('kalAboCard'); if (c) c.scrollIntoView({ block: 'start' }); }, 80); };
ACT.kalZu = el => { const k = kal(); k.datum = el.dataset.d; k.ansicht = 'tag'; go('kalender'); };

// --- Eigene Termine, Sperrtage, Urlaub ---
const SPERR_GRUENDE = ['Urlaub', 'Privat', 'Krank', 'Anderer Auftritt', 'Sonstiges'];
function terminModal(t, neu) {
  CX.tm = t; CX.tmNeu = neu;
  const w = modal(`<h2>${neu ? (t.typ === 'sperre' ? 'Tage sperren' : 'Neuer Termin') : (t.typ === 'sperre' ? 'Sperrtag / Urlaub' : 'Termin')}</h2><div id="tmForm">${terminForm()}</div>
    <div class="row end">${neu ? '' : '<button class="btn ghost danger" data-act="terminDel">Löschen</button>'}<span style="flex:1"></span>${neu ? '<button class="btn ghost" data-act="mclose">Abbrechen</button>' : ''}<button class="btn grad" data-act="terminSave">${neu ? 'Speichern' : 'Fertig'}</button></div>`, { onclose: () => { CX.tm = null; if (location.hash === '#kalender' || location.hash === '' || location.hash === '#start') render(); } });
  return w;
}
function terminForm() {
  const t = CX.tm, sperre = t.typ === 'sperre';
  return `<div class="seg sm">${[['termin', 'Eigener Termin'], ['sperre', 'Sperrtag / Urlaub']].map(([v, l]) => `<button class="${t.typ === v ? 'on' : ''}" data-act="tmTyp" data-v="${v}">${l}</button>`).join('')}</div>
    ${sperre ? `<div class="chips tmgr">${SPERR_GRUENDE.map(g => `<button class="chip${t.grund === g ? ' blue' : ''}" data-act="tmGrund" data-v="${g}">${g}</button>`).join('')}</div>` : ''}
    ${fld(sperre ? 'Bezeichnung (optional)' : 'Titel', 'tm.titel', { ph: sperre ? 'z. B. Urlaub Kroatien' : 'z. B. Besichtigung Location, Probe, Steuerberater' })}
    <div class="f2">${fld(sperre ? 'Von' : 'Datum', 'tm.von', { type: 'date' })}${fld(sperre ? 'Bis (einschließlich)' : 'Bis (bei mehreren Tagen)', 'tm.bis', { type: 'date' })}</div>
    ${sperre ? '' : fld('Ganztägig', 'tm.ganztags', { type: 'bool' })}
    ${!sperre && t.ganztags === false ? `<div class="f2">${fld('Beginn', 'tm.beginn', { type: 'time' })}${fld('Ende', 'tm.ende', { type: 'time' })}</div>` : ''}
    ${fld('Notiz', 'tm.notiz', { type: 'area', rows: 2 })}
    <div id="tmKonfl">${tmKonflikt()}</div>
    ${sperre ? '<p class="small mut">Gesperrte Tage sind im Kalender rot markiert. Neue Anfragen für diese Tage zeigen sofort eine Warnung.</p>' : ''}`;
}
function tmKonflikt() {
  const t = CX.tm; if (!t || t.typ !== 'sperre') return '';
  const k = terminTage(t).flatMap(d => konflikte(D, d)).filter(e => e.gig && (e.typ === 'bestaetigt' || e.typ === 'vormerkung'));
  return k.length ? `<p class="hintbox warn"><b>Achtung, im Zeitraum liegen:</b><br>${k.map(e => esc(fmtD(e.datum) + ' – ' + e.text)).join('<br>')}</p>` : '';
}
const renderTerminForm = () => { const f = $('#tmForm'); if (f && CX.tm) { f.innerHTML = terminForm(); } };
HOOKS.tm = (p, v, e) => {
  const t = CX.tm; if (!t) return;
  if (p === 'tm.von' && /^\d{4}-\d{2}-\d{2}$/.test(v) && (!t.bis || t.bis < v)) { t.bis = v; const b = $('#f_tm_bis'); if (b) b.value = v; }
  if (p === 'tm.ganztags') return renderTerminForm();
  if (p === 'tm.von' || p === 'tm.bis') { clearTimeout(HOOKS._tmt); HOOKS._tmt = setTimeout(() => { const k = $('#tmKonfl'); if (k) k.innerHTML = tmKonflikt(); }, 400); }
};
function neuerTermin(typ, datum) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(datum || '') ? datum : (kal().ansicht === 'tag' ? kal().datum : todayISO());
  return { id: uid(), typ, grund: typ === 'sperre' ? 'Urlaub' : '', titel: '', von: d, bis: d, ganztags: true, beginn: '10:00', ende: '11:00', notiz: '', created: nowTS() };
}
ACT.terminNeu = el => terminModal(neuerTermin(el.dataset.typ || 'termin', el.dataset.d), true);
ACT.tmTyp = el => { CX.tm.typ = el.dataset.v; if (CX.tm.typ === 'sperre') { CX.tm.ganztags = true; CX.tm.grund = CX.tm.grund || 'Urlaub'; } if (!CX.tmNeu) save(); renderTerminForm(); };
ACT.tmGrund = el => { CX.tm.grund = el.dataset.v; if (!CX.tmNeu) save(); renderTerminForm(); };
ACT.terminSave = () => {
  const t = CX.tm; if (!t) return closeModal();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.von || '')) return toast('Bitte ein Datum eintragen.', 'err');
  if (!t.bis || t.bis < t.von) t.bis = t.von;
  if (terminTage(t).length >= 400) return toast('Zeitraum zu lang (höchstens 400 Tage).', 'err');
  if (CX.tmNeu) { (D.termine = D.termine || []).push(t); toast(t.typ === 'sperre' ? `${terminTage(t).length === 1 ? 'Tag' : terminTage(t).length + ' Tage'} gesperrt.` : 'Termin gespeichert.'); }
  save(); closeModal();
};
ACT.terminDel = async () => {
  const t = CX.tm; if (!t) return;
  if (!(await frage(t.typ === 'sperre' ? 'Sperre aufheben?' : 'Termin löschen?', esc(terminTitel(t)) + ' · ' + fmtD(t.von) + (t.bis && t.bis !== t.von ? ' – ' + fmtD(t.bis) : ''), t.typ === 'sperre' ? 'Aufheben' : 'Löschen', { danger: true }))) return;
  D.termine = (D.termine || []).filter(x => x !== t); save(); closeModal();
};

// ===== TERMIN IM GIG: Datum offen, Konflikte, Vormerkung =====
function terminBlock(g) {
  const h = todayISO(), k = g.datumOffen ? [] : konflikte(D, g.datum, g);
  const schwer = k.filter(e => e.schwer);
  const konfl = k.length ? `<div class="hintbox ${schwer.length ? 'bad' : 'warn'} kkonfl"><b>${schwer.length ? 'Achtung – Terminüberschneidung' : 'Am selben Tag'}:</b>${k.map(e => `<button class="lnk" data-act="kalZu" data-d="${e.datum}">${esc(e.text)}</button>`).join('')}</div>` : '';
  let vm = '';
  if (g.abgesagt) vm = '';
  else if (beauftragt(g)) vm = `<p class="small mut">Bestätigt – der Gig steht ${g.datumOffen ? 'nach Eintragen des Datums ' : ''}im Kalender${D.settings.kalAbo ? ' und in deinem Apple-Kalender' : ''}.</p>`;
  else if (g.vormerkung && g.vormerkung.bis) {
    const aktiv = vormerkungAktiv(g, h);
    vm = `<div class="sub kvorm"><div class="ch"><b>Termin vorgemerkt</b>${aktiv ? chip(restText(g.vormerkung.bis), diffDays(h, g.vormerkung.bis) <= (D.settings.vormerkErinnerung ?? 2) ? 'amber' : 'green') : chip('abgelaufen', 'red')}</div>
      <div class="f2">${fld('Vorgemerkt bis', 'g.vormerkung.bis', { type: 'date', hint: `seit ${fmtD(g.vormerkung.seit)} · Erinnerung ${D.settings.vormerkErinnerung ?? 2} Tage vorher` })}<div class="fld"><span>&nbsp;</span><div class="row" style="margin:0">${[3, 7, 14].map(n => `<button class="btn ghost sm" data-act="vormVerl" data-n="${n}">+${n} Tage</button>`).join('')}</div></div></div>
      <div class="row" style="margin-top:0"><button class="btn ghost sm" data-act="vormEnde">Vormerkung beenden</button></div></div>`;
  } else vm = `<div class="row"><button class="btn ghost sm" data-act="vormNeu">Termin vormerken</button><span class="small mut">hält den Tag ${vormerkTage()} Tage für diesen Kunden frei</span></div>`;
  return `${fld('Datum steht noch nicht fest', 'g.datumOffen', { type: 'bool' })}${konfl}${vm}`;
}
function renderTerminBlock() { const el = $('#sec-termin'); if (el && CX.g) el.innerHTML = terminBlock(CX.g); }
ACT.vormNeu = () => { const g = CX.g, bis = addDays(todayISO(), vormerkTage()); g.vormerkung = { seit: todayISO(), bis: g.datumOffen || g.datum > bis || g.datum < todayISO() ? bis : addDays(g.datum, -1) < todayISO() ? g.datum : bis }; log(g, `Termin vorgemerkt bis ${fmtD(g.vormerkung.bis)}`); save(); renderGig(true); };
ACT.vormVerl = el => { const g = CX.g, basis = g.vormerkung.bis >= todayISO() ? g.vormerkung.bis : todayISO(); g.vormerkung.bis = addDays(basis, +el.dataset.n); log(g, `Vormerkung verlängert bis ${fmtD(g.vormerkung.bis)}`); save(); renderGig(true); };
ACT.vormEnde = () => { const g = CX.g; log(g, 'Vormerkung beendet'); g.vormerkung = null; save(); renderGig(true); };

// ===== ABSAGE & WEITERVERMITTLUNG =====
function absageInfo(g) {
  if (!g.abgesagt) return '';
  const a = g.absage || {}, w = a.weiter;
  return `<div class="hintbox ${w ? '' : 'warn'} kabsage"><div class="ch" style="margin:0"><b>${w ? 'Weitervermittelt' : 'Abgesagt'}${a.datum ? ' am ' + fmtD(a.datum) : ''}</b><button class="btn ghost sm" data-act="absageEdit">${ico('edit')} Ändern</button></div>
    ${a.grund ? `<div>Grund: <b>${esc(a.grund)}</b></div>` : ''}${a.notiz ? `<div class="small">${esc(a.notiz)}</div>` : ''}
    ${w ? `<div>An: <b>${esc(w.dj || '–')}</b>${w.kontakt ? ' · ' + esc(w.kontakt) : ''}</div><div>Provision: <b>${w.provision ? eur(Math.round(w.provision * 100)) : 'keine'}</b>${w.provision ? ' · ' + ({ offen: 'noch offen', erhalten: 'erhalten', keine: 'verzichtet' }[w.provisionStatus] || 'noch offen') : ''}</div>` : ''}</div>`;
}
function absageModal(g) {
  const a = g.absage || {};
  CX.ab = { grund: a.grund || '', notiz: a.notiz || '', weiterAktiv: !!a.weiter, dj: (a.weiter || {}).dj || '', kontakt: (a.weiter || {}).kontakt || '', provision: (a.weiter || {}).provision || '', provisionStatus: (a.weiter || {}).provisionStatus || 'offen' };
  CX.abGig = g;
  modal(`<h2>${g.abgesagt ? 'Absage bearbeiten' : 'Absage erfassen'}</h2>${!g.abgesagt && beauftragt(g) ? '<p class="hintbox warn">Der Gig ist bereits beauftragt. Er bleibt gespeichert und zählt nur noch mit einer Stornorechnung in den Auswertungen.</p>' : ''}${!g.abgesagt && EXT.stornoHinweis ? EXT.stornoHinweis(g) : ''}
    <div id="abForm">${absageForm()}</div>
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn ${CX.ab.weiterAktiv ? 'grad' : 'danger'}" data-act="absageSave" id="abSave">${g.abgesagt ? 'Speichern' : CX.ab.weiterAktiv ? 'Weitervermitteln' : 'Absagen'}</button></div>`, { nofocus: true });
}
function absageForm() {
  const ab = CX.ab;
  return `<h3>Grund</h3><div class="chips">${ABSAGE_GRUENDE.map(x => `<button class="chip${ab.grund === x ? ' blue' : ''}" data-act="abGrund" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    ${fld('Notiz (optional)', 'ab.notiz', { type: 'area', rows: 2, ph: 'z. B. hat sich für DJ aus Villach entschieden, Budget 600 €' })}
    ${fld('An einen befreundeten DJ weitervermittelt', 'ab.weiterAktiv', { type: 'bool' })}
    ${ab.weiterAktiv ? `<div class="sub"><div class="f2">${fld('DJ', 'ab.dj', { ph: 'Name des DJs' })}${fld('Kontakt (optional)', 'ab.kontakt', { ph: 'Telefon oder E-Mail' })}</div>
      <div class="f2">${fld('Provision (optional)', 'ab.provision', { t: 'eurOpt', pre: '€' })}${fld('Provision', 'ab.provisionStatus', { type: 'select', opts: [['offen', 'noch offen'], ['erhalten', 'erhalten'], ['keine', 'keine / verzichtet']] })}</div>
      <p class="small mut">Eine erhaltene Provision ist eine Einnahme – bitte zusätzlich als Zahlung bzw. im Kassabuch erfassen, damit sie in der Einnahmen-Ausgaben-Rechnung steht.</p></div>` : ''}`;
}
HOOKS.ab = (p, v, e) => { if (p === 'ab.weiterAktiv') { const f = $('#abForm'); if (f) f.innerHTML = absageForm(); const b = $('#abSave'); if (b && !CX.abGig.abgesagt) { b.textContent = v ? 'Weitervermitteln' : 'Absagen'; b.className = 'btn ' + (v ? 'grad' : 'danger'); } } };
ACT.abGrund = el => { CX.ab.grund = CX.ab.grund === el.dataset.v ? '' : el.dataset.v; const f = $('#abForm'); const n = $('#f_ab_notiz'); const keep = n && n.value; if (f) f.innerHTML = absageForm(); if (keep != null && $('#f_ab_notiz')) $('#f_ab_notiz').value = keep; };
ACT.absageSave = () => {
  const g = CX.abGig, ab = CX.ab; if (!g) return closeModal();
  if (ab.weiterAktiv && !String(ab.dj || '').trim()) return toast('Bitte den DJ eintragen, an den du weitervermittelt hast.', 'err');
  const neu = !g.abgesagt;
  const prov = ab.weiterAktiv && ab.provision !== '' && isFinite(+ab.provision) ? +ab.provision : 0;
  g.absage = { datum: (g.absage && g.absage.datum) || todayISO(), grund: ab.grund || (ab.weiterAktiv ? 'Weitervermittelt' : ''), notiz: String(ab.notiz || '').trim(), weiter: ab.weiterAktiv ? { dj: String(ab.dj).trim(), kontakt: String(ab.kontakt || '').trim(), provision: prov, provisionStatus: prov ? ab.provisionStatus : 'keine' } : null };
  g.abgesagt = true;
  const w = g.absage.weiter;
  log(g, (neu ? '' : 'Absage geändert: ') + (w ? `Weitervermittelt an ${w.dj}${w.provision ? ` (Provision ${eur(Math.round(w.provision * 100))}, ${w.provisionStatus === 'erhalten' ? 'erhalten' : 'offen'})` : ''}` : 'Abgesagt') + (g.absage.grund && !(w && g.absage.grund === 'Weitervermittelt') ? ` – ${g.absage.grund}` : ''));
  save(); CX.abGig = null; closeModal(); renderGig(true);
  if (neu && !w && beauftragt(g)) setTimeout(() => { const el = document.getElementById('sec-rechnung'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 80);
};
ACT.absageEdit = () => absageModal(CX.g);
ACT.gigAbsagen = async () => {
  const g = CX.g;
  if (!g.abgesagt) return absageModal(g);
  const sr = g.rechnung && g.rechnung.storno;
  if (sr && g.rechnung.status === 'freigegeben') return toast(`Die Stornorechnung ${g.rechnung.nummer} ist schon freigegeben – zuerst per Gutschrift ausgleichen bzw. löschen.`, 'err');
  if (!(await frage('Absage zurücknehmen?', `Der Gig wird wieder aktiv und erscheint wieder im Kalender.${sr ? ' Der Entwurf der Stornorechnung wird verworfen.' : ''}`, 'Zurücknehmen'))) return;
  if (sr) g.rechnung = null;
  g.abgesagt = false; log(g, 'Absage zurückgenommen' + (g.absage && g.absage.grund ? ` (war: ${g.absage.grund})` : '')); g.absage = null; save(); renderGig(true);
};
// Übersicht der Absagegründe (in der Gigs-Liste beim Filter „Abgesagt“)
function absageStatistik() {
  const ab = D.gigs.filter(g => g.abgesagt), n = {};
  for (const g of ab) { const k = g.absage && g.absage.weiter ? 'Weitervermittelt' : (g.absage && g.absage.grund) || 'Ohne Grund'; n[k] = (n[k] || 0) + 1; }
  const prov = ab.reduce((s, g) => { const w = g.absage && g.absage.weiter; return s + (w && w.provisionStatus !== 'keine' ? Math.round((w.provision || 0) * 100) : 0); }, 0);
  const offen = ab.reduce((s, g) => { const w = g.absage && g.absage.weiter; return s + (w && w.provisionStatus === 'offen' ? Math.round((w.provision || 0) * 100) : 0); }, 0);
  if (!ab.length) return '';
  return `<section class="card"><div class="ch"><h2>Absagen & Weitervermittlungen</h2>${prov ? `<span class="small mut">Provisionen ${eur(prov)}${offen ? ` · davon offen ${eur(offen)}` : ''}</span>` : ''}</div><div class="chips">${Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => chip(`${k}: ${v}`, k === 'Weitervermittelt' ? 'green' : '')).join('')}</div></section>`;
}
const absageKurz = g => { const a = g.absage; if (!a) return ''; return a.weiter ? `an ${a.weiter.dj}${a.weiter.provision ? ' · Provision ' + eur(Math.round(a.weiter.provision * 100)) + (a.weiter.provisionStatus === 'offen' ? ' offen' : '') : ''}` : a.grund || ''; };

// ===== ANFRAGE AUS NACHRICHT ÜBERNEHMEN =====
function kundeFinden(r) {
  const ziff = s => String(s || '').replace(/\D/g, '').slice(-9);
  const mail = String(r.email || '').toLowerCase(), tel = ziff(r.telefon), name = String(r.name || '').toLowerCase().trim();
  const k = D.kunden.find(k => mail && String(k.email || '').toLowerCase() === mail) || D.kunden.find(k => tel.length >= 7 && ziff(k.telefon) === tel) || D.kunden.find(k => name && String(k.name || '').toLowerCase().trim() === name);
  return k ? { k, wie: mail && String(k.email || '').toLowerCase() === mail ? 'E-Mail' : tel.length >= 7 && ziff(k.telefon) === tel ? 'Telefonnummer' : 'Name' } : null;
}
function anfrageModal(datum) {
  CX.ia = null; CX.iaDatum = datum || '';
  modal(`<h2>Anfrage einfügen</h2><p class="small mut">Text einer E-Mail oder WhatsApp-Nachricht hier einfügen. Die App erkennt Name, Kontakt, Datum, Uhrzeit, Location und Veranstaltungsart – du prüfst alles, bevor gespeichert wird. Der Text wird nur in deinem Browser ausgewertet.</p>
    <textarea id="iaText" class="iatext" rows="8" placeholder="z. B. „Hallo! Wir heiraten am 12.06.2027 im Schloss Velden und suchen einen DJ von 18 bis 2 Uhr. Liebe Grüße, Anna Huber, 0660 1234567“"></textarea>
    <div class="row"><button class="btn grad" data-act="iaErkennen">Erkennen</button><button class="btn ghost sm" data-act="iaEinfuegen">Aus Zwischenablage einfügen</button></div>
    <div id="iaForm"></div>`, { wide: true });
}
function iaForm() {
  const r = CX.ia, u = r.unsicher || {}, kOpts = [['', '— neuer Kunde —'], ...D.kunden.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(k => [k.id, (k.name || '(ohne Name)') + (k.email ? ' · ' + k.email : '')])];
  const k = r.datum && !r.datumOffen ? konflikte(D, r.datum) : [], schwer = k.filter(e => e.schwer);
  const nichts = !Object.keys(r.gefunden || {}).filter(x => x !== 'kanal').length;
  return `<hr class="sep"><h3>Erkannte Angaben – bitte prüfen</h3>${nichts ? '<p class="hintbox warn">Im Text wurde nichts Eindeutiges gefunden. Bitte die Felder selbst ausfüllen.</p>' : Object.keys(u).length ? '<p class="small mut">Gelb markierte Felder waren nicht eindeutig.</p>' : ''}
    <div class="f2">${fld('Name', 'ia.name', { unsicher: u.name, ph: 'Name des Kunden' })}${fld('Bestehender Kunde', 'ia.kundeId', { type: 'select', opts: kOpts, hint: r.kundeWie ? `gefunden über ${r.kundeWie}` : 'nichts zugeordnet – es wird ein neuer Kunde angelegt' })}</div>
    <div class="f2">${fld('Telefon', 'ia.telefon', { type: 'tel' })}${fld('E-Mail', 'ia.email', { type: 'email' })}</div>
    <div class="f2">${fld('Veranstaltungsart', 'ia.art', { type: 'select', opts: artenListe().map(a => [a.id, a.label]), unsicher: u.art || !r.gefunden.art })}${fld('Anfragekanal', 'ia.kanal', { type: 'select', opts: KANAELE.map(x => [x, x]) })}</div>
    <div class="f3e">${fld('Datum', 'ia.datum', { type: 'date', unsicher: u.datum || (!r.datum && !r.datumOffen) })}${fld('Beginn', 'ia.beginn', { type: 'time', unsicher: u.beginn })}${fld('Ende', 'ia.ende', { type: 'time', unsicher: u.ende })}</div>
    ${r.weitereDaten && r.weitereDaten.length ? `<p class="small mut">Im Text stehen weitere Daten: ${r.weitereDaten.map(d => `<button class="lnk" data-act="iaDatum" data-d="${d}">${fmtWD(d)}, ${fmtD(d)}</button>`).join(' · ')}</p>` : ''}
    ${fld('Datum steht noch nicht fest', 'ia.datumOffen', { type: 'bool' })}
    <div id="iaKonfl">${iaKonflikt(k, schwer)}</div>
    <div class="f2">${fld('Location', 'ia.location', { unsicher: u.location, ph: 'z. B. Schloss Velden' })}${fld('Adresse / Ort', 'ia.adresse', { unsicher: u.adresse })}</div>
    ${fld('Gäste (optional)', 'ia.gaeste', { ph: 'z. B. ca. 120 Gäste' })}
    ${fld('Termin gleich vormerken', 'ia.vormerken', { type: 'bool' })}
    ${r.vormerken ? fld('Vorgemerkt bis', 'ia.vormerkBis', { type: 'date' }) : ''}
    <p class="small mut">Die Originalnachricht wird als Gesprächsnotiz beim Gig gespeichert.</p>
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="iaSpeichern">Anfrage anlegen</button></div>`;
}
function iaKonflikt(k, schwer) {
  if (!k.length) return CX.ia && CX.ia.datum && !CX.ia.datumOffen ? '<p class="hintbox ok">Der Tag ist noch frei.</p>' : '';
  return `<div class="hintbox ${schwer.length ? 'bad' : 'warn'}"><b>${schwer.length ? 'Achtung – an diesem Tag:' : 'Am selben Tag:'}</b>${k.map(e => `<div>${esc(e.text)}</div>`).join('')}</div>`;
}
function renderIaForm() { const f = $('#iaForm'); if (f && CX.ia) f.innerHTML = iaForm(); }
HOOKS.ia = (p, v, e) => {
  const r = CX.ia; if (!r) return;
  if ((p === 'ia.beginn' || p === 'ia.ende') && r.beginn && r.ende) r.stunden = stundenAusZeit(r.beginn, r.ende);
  if (p === 'ia.datum' || p === 'ia.datumOffen') { if (p === 'ia.datum' && v) r.datumOffen = false; const k = r.datum && !r.datumOffen ? konflikte(D, r.datum) : []; const el = $('#iaKonfl'); if (el) el.innerHTML = iaKonflikt(k, k.filter(x => x.schwer)); if (p === 'ia.datum' && $('#f_ia_datumOffen')) $('#f_ia_datumOffen').checked = !!r.datumOffen; }
  if (p === 'ia.kundeId' && v) { const kd = D.kunden.find(x => x.id === v); if (kd) { if (!r.email && kd.email) r.email = kd.email; if (!r.telefon && kd.telefon) r.telefon = kd.telefon; if (!r.name) r.name = kd.name; r.kundeWie = ''; renderIaForm(); } }
  if (p === 'ia.vormerken') renderIaForm();
};
ACT.anfrageEinfuegen = () => anfrageModal();
ACT.anfrageAmTag = el => { const kid = neuerKunde().id, g = newGig(kid); g.datum = el.dataset.d; g.datumOffen = false; g.verlauf = [{ ts: nowTS(), text: 'Anfrage angelegt (aus dem Kalender)' }]; D.gigs.push(g); save(); go('gig-' + g.id); };
ACT.iaEinfuegen = async () => {
  try { const t = await navigator.clipboard.readText(); if (t) { $('#iaText').value = t; ACT.iaErkennen(); } else toast('Die Zwischenablage ist leer.', 'err'); }
  catch (e) { toast('Kein Zugriff auf die Zwischenablage – bitte mit ⌘V bzw. lange tippen einfügen.', 'err'); }
};
ACT.iaErkennen = () => {
  const text = ($('#iaText') || {}).value || '';
  if (!text.trim()) return toast('Bitte zuerst den Text der Nachricht einfügen.', 'err');
  const r = erkenneAnfrage(text, { firma: D.settings.firma });
  const treffer = kundeFinden(r);
  CX.ia = { ...r, text, kundeId: treffer ? treffer.k.id : '', kundeWie: treffer ? treffer.wie : '', art: r.art || 'privat', kanal: r.kanal || 'WhatsApp', datum: r.datum || CX.iaDatum || '', datumOffen: !(r.datum || CX.iaDatum), vormerken: false, vormerkBis: addDays(todayISO(), vormerkTage()) };
  if (!r.datum && CX.iaDatum) { CX.ia.gefunden.datum = true; }
  renderIaForm();
  const f = $('#iaForm'); if (f) setTimeout(() => f.scrollIntoView({ block: 'start', behavior: 'smooth' }), 30);
};
ACT.iaDatum = el => { CX.ia.datum = el.dataset.d; CX.ia.datumOffen = false; CX.ia.unsicher.datum = false; renderIaForm(); };
ACT.iaSpeichern = () => {
  const r = CX.ia; if (!r) return;
  const hatDatum = /^\d{4}-\d{2}-\d{2}$/.test(r.datum || '') && !r.datumOffen;
  if (!String(r.name || '').trim() && !r.kundeId && !r.telefon && !r.email) return toast('Bitte mindestens Name, Telefon oder E-Mail eintragen.', 'err');
  let k = r.kundeId && D.kunden.find(x => x.id === r.kundeId);
  if (!k) k = neuerKunde();
  if (String(r.name || '').trim() && !k.name) k.name = r.name.trim();
  if (r.email && !k.email) k.email = r.email.trim();
  if (r.telefon && !k.telefon) k.telefon = r.telefon.trim();
  const g = newGig(k.id);
  Object.assign(g, { art: r.art || g.art, kanal: r.kanal || g.kanal, datumOffen: !hatDatum, location: { name: (r.location || '').trim(), adresse: (r.adresse || '').trim() } });
  if (hatDatum) g.datum = r.datum;
  if (r.beginn) g.beginn = r.beginn;
  if (r.ende) g.ende = r.ende;
  g.stunden = stundenAusZeit(g.beginn, g.ende) || g.stunden;
  const kopf = [r.gaeste ? 'Gäste: ' + r.gaeste : ''].filter(Boolean).join('\n');
  g.notizen = `${kopf ? kopf + '\n\n' : ''}— Originalnachricht (${r.kanal || 'Nachricht'}, eingefügt am ${fmtD(todayISO())}) —\n${String(r.text || '').trim()}`;
  g.verlauf = [{ ts: nowTS(), text: 'Anfrage aus Nachricht übernommen' }];
  if (r.vormerken && /^\d{4}-\d{2}-\d{2}$/.test(r.vormerkBis || '')) { g.vormerkung = { seit: todayISO(), bis: r.vormerkBis }; g.verlauf.unshift({ ts: nowTS(), text: `Termin vorgemerkt bis ${fmtD(r.vormerkBis)}` }); }
  D.gigs.push(g); save();
  const konfl = hatDatum ? konflikte(D, g.datum, g).filter(e => e.schwer) : [];
  CX.ia = null; while ($('#modalRoot').children.length) closeModal();
  go('gig-' + g.id);
  toast(konfl.length ? 'Anfrage angelegt – Achtung: ' + konfl[0].text : 'Anfrage angelegt.', konfl.length ? 'err' : '');
};

// ===== APPLE-KALENDER (Abo-Link) =====
function kalAboKarte() {
  return `<section class="card" id="kalAboCard"><div class="ch"><h2>Kalender & Apple-Kalender</h2></div>
    <div class="f2">${fld('Vormerkung standardmäßig (Tage)', 's.vormerkTage', { t: 'num', hint: 'so lange wird ein Termin freigehalten' })}${fld('Erinnerung vor Ablauf (Tage)', 's.vormerkErinnerung', { t: 'num', hint: 'dann erscheint „nachfassen“ in der Übersicht' })}</div>
    <h3>Apple-Kalender</h3><p class="small mut">Bestätigte Gigs erscheinen automatisch in deinem Apple-Kalender (Mac, iPhone, iPad). Verschiebst du einen Gig, wird der Eintrag dort aktualisiert; abgesagte Gigs verschwinden wieder. Der Abo-Link ist geheim – wer ihn kennt, sieht deine bestätigten Gigs. Gib ihn nicht weiter.</p>
    <div id="kalAbo"><p class="small mut">Lädt …</p></div></section>`;
}
async function kalAboLaden() {
  const el = $('#kalAbo'); if (!el) return;
  try { const t = await Store.kalenderAbo(); el.innerHTML = kalAboInhalt(t); }
  catch (e) { el.innerHTML = `<p class="hintbox warn">${esc(e.message)}</p>`; }
}
const aboUrl = t => `${location.origin}/api/kalender?t=${encodeURIComponent(t)}`;
function kalAboInhalt(t) {
  if (!t) return `<div class="row"><button class="btn grad" data-act="kalAboNeu">Apple-Kalender verbinden</button></div>`;
  const web = aboUrl(t).replace(/^https?:/, 'webcal:');
  return `<div class="aboLink"><code id="aboUrl">${esc(web)}</code></div>
    <div class="row"><a class="btn grad" href="${esc(web)}">In Apple-Kalender öffnen</a><button class="btn ghost" data-act="kalAboKopieren">Link kopieren</button></div>
    <ul class="small mut"><li><b>iPhone/iPad:</b> „In Apple-Kalender öffnen“ antippen → Abonnieren → bei „Account“ <i>iCloud</i> wählen, dann ist er auf allen Geräten.</li><li><b>Mac:</b> Kalender → Ablage → Neues Kalenderabonnement → Link einfügen → „Automatisch aktualisieren: Alle 5 Minuten“ und Ort <i>iCloud</i> wählen.</li></ul>
    <div class="row"><button class="btn ghost sm" data-act="kalAboNeu" data-neu="1">Neuen Link erzeugen</button><button class="btn ghost sm danger" data-act="kalAboAus">Abo beenden</button><span class="small mut">ein neuer Link macht den alten sofort ungültig</span></div>`;
}
ACT.kalAboNeu = async el => {
  if (el.dataset.neu && !(await frage('Neuen Link erzeugen?', 'Der bisherige Abo-Link funktioniert danach nicht mehr. Du musst den Kalender auf deinen Geräten neu abonnieren.', 'Neuen Link erzeugen', { danger: true }))) return;
  try { const t = await Store.kalenderAboNeu(); D.settings.kalAbo = true; save(); const x = $('#kalAbo'); if (x) x.innerHTML = kalAboInhalt(t); toast('Abo-Link erstellt.'); }
  catch (e) { toast(e.message, 'err'); }
};
ACT.kalAboAus = async () => {
  if (!(await frage('Apple-Kalender-Abo beenden?', 'Der Link wird ungültig. Im Apple-Kalender bleibt das Abo stehen, bekommt aber keine Gigs mehr – du kannst es dort löschen.', 'Beenden', { danger: true }))) return;
  try { await Store.kalenderAboAus(); D.settings.kalAbo = false; save(); const x = $('#kalAbo'); if (x) x.innerHTML = kalAboInhalt(null); }
  catch (e) { toast(e.message, 'err'); }
};
ACT.kalAboKopieren = async () => { const t = ($('#aboUrl') || {}).textContent || ''; try { await navigator.clipboard.writeText(t); toast('Link kopiert.'); } catch (e) { toast('Kopieren nicht möglich – bitte den Link markieren und kopieren.', 'err'); } };
// Verbindung zur Oberfläche (ui.js ruft diese Funktionen über EXT auf, ohne kalender.js selbst zu importieren)
Object.assign(EXT, {
  absageInfo, absageKurz, absageStatistik, kalAboKarte, renderTerminBlock, terminBlock,
  nachRender(base) { if (base === 'einstellungen') kalAboLaden(); }
});

export {
  absageInfo, absageKurz, absageStatistik, kalAboKarte, renderTerminBlock, terminBlock
};
