// DJ RaphX Buchhaltung – Sparen: Sparziele, zurückgelegte Beträge, Wunschliste für den nächsten Kauf
// Reine Übersicht über Rücklagen – es wird nichts in Kassabuch, Einnahmen oder Ausgaben gebucht.
import { $, D, esc, toast } from './base.js';
import { eur, fmtD, nowTS, todayISO, uid } from './core.js';
import { ACT, CX, EXT, HOOKS, VIEWS, chip, closeModal, fld, frage, ico, modal, render, save } from './ui.js';

const PRIO = [['hoch', 'Hoch'], ['mittel', 'Mittel'], ['niedrig', 'Niedrig']];
const PRIO_N = { hoch: 0, mittel: 1, niedrig: 2 };
const PRIO_TON = { hoch: 'red', mittel: 'amber', niedrig: 'mut' };
const sp = () => (D.sparen = D.sparen || { ziele: [], wuensche: [] });
const gespart = z => (z.buchungen || []).reduce((s, b) => s + b.betrag, 0);
const monateBis = bis => { const h = new Date(todayISO()), d = new Date(bis); return Math.max(0, (d.getFullYear() - h.getFullYear()) * 12 + d.getMonth() - h.getMonth()); };
const sicherLink = l => /^https?:\/\/[^\s<>"']+$/i.test(l || '') ? l : '';

function zielInfo(z) {
  const g = gespart(z), rest = Math.max(0, (z.ziel || 0) - g), pct = z.ziel > 0 ? Math.min(100, Math.round(g / z.ziel * 100)) : 0;
  let rate = null, hinweis = '';
  if (z.bis && rest > 0) {
    const m = monateBis(z.bis);
    if (z.bis < todayISO()) hinweis = `Zieldatum ${fmtD(z.bis)} überschritten`;
    else rate = Math.ceil(rest / Math.max(1, m)), hinweis = `${eur(rate)} pro Monat bis ${fmtD(z.bis)}`;
  }
  return { g, rest, pct, rate, hinweis, fertig: z.ziel > 0 && g >= z.ziel };
}

VIEWS.sparen = () => {
  const S = sp(), aktiv = S.ziele.filter(z => !z.gekauft), erledigt = S.ziele.filter(z => z.gekauft);
  const summeG = aktiv.reduce((s, z) => s + gespart(z), 0), summeZ = aktiv.reduce((s, z) => s + (z.ziel || 0), 0);
  const rate = aktiv.reduce((s, z) => s + (zielInfo(z).rate || 0), 0);
  const w = S.wuensche.slice().sort((a, b) => PRIO_N[a.prio] - PRIO_N[b.prio] || (a.created || '').localeCompare(b.created || ''));
  return `<section class="hero"><h1>Sparen</h1><div class="row"><button class="btn ghost" data-act="wNeu">+ Wunsch</button><button class="btn grad" data-act="szNeu">${ico('plus')} Sparziel</button></div></section>
    <div class="grid kpis"><div class="kpi"><span>Zurückgelegt</span><b class="num">${eur(summeG)}</b></div><div class="kpi"><span>Summe der Ziele</span><b class="num">${eur(summeZ)}</b></div><div class="kpi ${summeZ - summeG > 0 ? 'warn' : ''}"><span>Fehlt noch</span><b class="num">${eur(Math.max(0, summeZ - summeG))}</b>${rate ? `<small>${eur(rate)} pro Monat nötig</small>` : ''}</div></div>
    <section class="card"><div class="ch"><h2>Sparziele</h2></div>
      ${aktiv.length ? `<div class="szlist">${aktiv.sort((a, b) => PRIO_N[a.prio || 'mittel'] - PRIO_N[b.prio || 'mittel'] || (a.bis || '9').localeCompare(b.bis || '9')).map(zielKarte).join('')}</div>` : '<p class="mut">Noch keine Sparziele. Lege z. B. „Neue Lautsprecher“ mit Zielbetrag an und trage ein, was du schon auf die Seite gelegt hast.</p>'}
    </section>
    <section class="card"><div class="ch"><h2>Wunschliste – nächster Kauf</h2></div>
      ${w.length ? `<div class="list">${w.map(wunschZeile).join('')}</div>` : '<p class="mut">Noch keine Wünsche. Notiere hier, was du als Nächstes kaufen möchtest – mit ungefährem Preis und Link.</p>'}
    </section>
    ${erledigt.length ? `<section class="card"><div class="ch"><h2>Erreicht & gekauft</h2></div><div class="list">${erledigt.sort((a, b) => (b.gekauft.datum || '').localeCompare(a.gekauft.datum || '')).map(z => `<button class="lrow" data-act="szOpen" data-id="${z.id}"><div class="av">${ico('check')}</div><div class="tx"><b>${esc(z.name)}</b><span>gekauft am ${fmtD(z.gekauft.datum)}${z.gekauft.preis ? ' · ' + eur(z.gekauft.preis) : ''}</span></div><div class="am num">${eur(gespart(z))}</div></button>`).join('')}</div></section>` : ''}
    <p class="small mut">Sparen ist eine reine Übersicht über deine Rücklagen – es wird nichts im Kassabuch, bei den Einnahmen oder Ausgaben gebucht. Den Kauf selbst erfasst du wie gewohnt als Beleg bei den Ausgaben.</p>`;
};
function zielKarte(z) {
  const i = zielInfo(z), l = sicherLink(z.link);
  return `<div class="sz${i.fertig ? ' ok' : ''}"><div class="ch"><div><b>${esc(z.name || 'Sparziel')}</b>${z.prio ? ' ' + chip(PRIO.find(p => p[0] === z.prio)[1], PRIO_TON[z.prio]) : ''}${i.fertig ? ' ' + chip('Ziel erreicht', 'green') : ''}</div><button class="ib" data-act="szOpen" data-id="${z.id}" aria-label="Bearbeiten">${ico('edit')}</button></div>
    <div class="szzahl"><b class="num">${eur(i.g)}</b><span class="mut">von ${eur(z.ziel || 0)}</span><span class="num">${i.pct} %</span></div>
    <div class="bar"><i style="width:${i.pct}%"></i></div>
    <p class="small ${/überschritten/.test(i.hinweis) ? 'warnc' : 'mut'}">${i.rest > 0 ? `Fehlt noch ${eur(i.rest)}` : 'Betrag vollständig zurückgelegt'}${i.hinweis ? ' · ' + esc(i.hinweis) : ''}${z.notiz ? ' · ' + esc(z.notiz) : ''}${l ? ` · <a href="${esc(l)}" target="_blank" rel="noopener noreferrer">Link</a>` : ''}</p>
    <div class="row"><button class="btn grad sm" data-act="sbNeu" data-id="${z.id}" data-typ="ein">+ Zurücklegen</button><button class="btn ghost sm" data-act="sbNeu" data-id="${z.id}" data-typ="aus">Entnehmen</button>${i.g > 0 ? `<button class="btn ghost sm" data-act="szGekauft" data-id="${z.id}">${ico('check')} Gekauft</button>` : ''}</div></div>`;
}
function wunschZeile(w) {
  const l = sicherLink(w.link);
  return `<div class="wz"><div class="tx"><b>${esc(w.name || 'Wunsch')}</b> ${chip(PRIO.find(p => p[0] === w.prio)[1], PRIO_TON[w.prio])}<span class="small mut">${[w.preis ? 'ca. ' + eur(w.preis) : '', w.notiz].filter(Boolean).map(esc).join(' · ')}${l ? ` · <a href="${esc(l)}" target="_blank" rel="noopener noreferrer">Link</a>` : ''}</span></div>
    <div class="row"><button class="btn ghost sm" data-act="wZiel" data-id="${w.id}">Sparziel daraus</button><button class="ib" data-act="wOpen" data-id="${w.id}" aria-label="Bearbeiten">${ico('edit')}</button></div></div>`;
}

// --- Sparziel ---
function szModal(z, neu) {
  CX.sz = z;
  const i = zielInfo(z);
  modal(`<h2>${neu ? 'Neues Sparziel' : esc(z.name || 'Sparziel')}</h2>
    ${fld('Wofür?', 'sz.name', { ph: 'z. B. Neue Lautsprecher, Lichtanlage, Notgroschen' })}
    <div class="f3">${fld('Zielbetrag', 'sz.ziel', { t: 'cent', pre: '€' })}${fld('Bis wann (optional)', 'sz.bis', { type: 'date' })}${fld('Priorität', 'sz.prio', { type: 'select', opts: PRIO })}</div>
    <div class="f2">${fld('Link (optional)', 'sz.link', { ph: 'https://…' })}${fld('Notiz', 'sz.notiz')}</div>
    ${!neu ? `<h3>Zurückgelegt: ${eur(i.g)}</h3><div class="list">${(z.buchungen || []).slice().sort((a, b) => b.datum.localeCompare(a.datum)).map(b => `<div class="hk"><div><b class="num">${eur(b.betrag)}</b><small class="mut">${fmtD(b.datum)}${b.notiz ? ' · ' + esc(b.notiz) : ''}</small></div><button class="ib" data-act="sbDel" data-id="${b.id}" aria-label="Löschen">${ico('x')}</button></div>`).join('') || '<p class="small mut">Noch nichts zurückgelegt.</p>'}</div>` : ''}
    ${z.gekauft ? `<p class="hintbox">Gekauft am ${fmtD(z.gekauft.datum)}. <button class="lnk" data-act="szWieder">Wieder als offenes Ziel führen</button></p>` : ''}
    <div class="row end">${neu ? '' : '<button class="btn ghost danger sm" data-act="szDel">Löschen</button>'}<button class="btn grad" data-act="szFertig">${neu ? 'Anlegen' : 'Fertig'}</button></div>`, { onclose: () => szZu(z) });
}
HOOKS.sz = () => {};
function szZu(z) {
  const S = sp();
  if (!S.ziele.includes(z) && (z.name || '').trim()) S.ziele.push(z);
  save(); if (location.hash === '#sparen') render();
}
ACT.szNeu = () => szModal({ id: uid(), name: '', ziel: 0, bis: '', prio: 'mittel', link: '', notiz: '', buchungen: [], gekauft: null, created: nowTS() }, true);
ACT.szOpen = el => { const z = sp().ziele.find(x => x.id === el.dataset.id); if (z) szModal(z); };
ACT.szFertig = () => { if (!(CX.sz.name || '').trim()) return toast('Bitte angeben, wofür du sparst.', 'err'); closeModal(); };
ACT.szDel = async () => {
  const z = CX.sz; if (!(await frage('Sparziel löschen?', `„${esc(z.name)}“ und alle Einträge (${eur(gespart(z))}) werden gelöscht.`, 'Löschen', { danger: true }))) return;
  const S = sp(); S.ziele = S.ziele.filter(x => x !== z); const w = $('#modalRoot').lastElementChild; if (w) w._onclose = null; closeModal(); save(); render();
};
ACT.szWieder = () => { CX.sz.gekauft = null; closeModal(); };
ACT.sbDel = async el => {
  const z = CX.sz, b = z.buchungen.find(x => x.id === el.dataset.id); if (!b || !(await frage('Eintrag löschen?', `${eur(b.betrag)} vom ${fmtD(b.datum)} entfernen?`, 'Löschen', { danger: true }))) return;
  z.buchungen = z.buchungen.filter(x => x !== b); const w = $('#modalRoot').lastElementChild; if (w) w._onclose = null; closeModal(); save(); szModal(z);
};
ACT.szGekauft = async el => {
  const z = sp().ziele.find(x => x.id === el.dataset.id); if (!z) return;
  CX.sk = { datum: todayISO(), preis: zielInfo(z).g };
  modal(`<h2>${esc(z.name)} gekauft</h2><p class="small mut">Das Sparziel wandert zu „Erreicht & gekauft“. Den Kauf erfasst du wie gewohnt als Beleg bei den Ausgaben.</p>
    <div class="f2">${fld('Kaufdatum', 'sk.datum', { type: 'date' })}${fld('Kaufpreis', 'sk.preis', { t: 'cent', pre: '€' })}</div>
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="szKaufOk" data-id="${z.id}">Als gekauft markieren</button></div>`);
};
HOOKS.sk = () => {};
ACT.szKaufOk = el => {
  const z = sp().ziele.find(x => x.id === el.dataset.id); if (!z) return;
  z.gekauft = { datum: CX.sk.datum || todayISO(), preis: CX.sk.preis || 0 }; save(); closeModal(); render();
  toast('Glückwunsch zum Kauf! Beleg nicht vergessen.');
};

// --- Zurücklegen / Entnehmen ---
ACT.sbNeu = el => {
  const z = sp().ziele.find(x => x.id === el.dataset.id); if (!z) return;
  const aus = el.dataset.typ === 'aus', i = zielInfo(z);
  CX.sb = { datum: todayISO(), betrag: aus ? 0 : (i.rate && i.rate <= i.rest ? i.rate : 0), notiz: '' };
  modal(`<h2>${aus ? 'Entnehmen' : 'Zurücklegen'}: ${esc(z.name)}</h2><p class="small mut">Bisher zurückgelegt ${eur(i.g)} von ${eur(z.ziel || 0)}</p>
    <div class="f2">${fld('Betrag', 'sb.betrag', { t: 'cent', pre: '€' })}${fld('Datum', 'sb.datum', { type: 'date' })}</div>
    ${fld('Notiz (optional)', 'sb.notiz', { ph: aus ? 'z. B. für Reparatur verwendet' : 'z. B. vom Gig Hochzeit Huber' })}
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="sbSave" data-id="${z.id}" data-typ="${aus ? 'aus' : 'ein'}">Speichern</button></div>`);
};
HOOKS.sb = () => {};
ACT.sbSave = el => {
  const z = sp().ziele.find(x => x.id === el.dataset.id), b = CX.sb, aus = el.dataset.typ === 'aus';
  if (!z || !(b.betrag > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(b.datum || '')) return toast('Betrag und Datum angeben.', 'err');
  if (aus && b.betrag > gespart(z)) return toast(`Es sind nur ${eur(gespart(z))} zurückgelegt.`, 'err');
  (z.buchungen = z.buchungen || []).push({ id: uid(), datum: b.datum, betrag: aus ? -b.betrag : b.betrag, notiz: b.notiz || '', erfasst: nowTS() });
  const vorher = zielInfo({ ...z, buchungen: z.buchungen.slice(0, -1) }).fertig, jetzt = zielInfo(z).fertig;
  save(); closeModal(); render();
  toast(!vorher && jetzt ? `Ziel „${z.name}“ erreicht! 🎉` : aus ? 'Entnahme gespeichert.' : `${eur(b.betrag)} zurückgelegt.`);
};

// --- Wunschliste ---
function wModal(w, neu) {
  CX.wl = w;
  modal(`<h2>${neu ? 'Neuer Wunsch' : 'Wunsch'}</h2>
    ${fld('Was möchtest du kaufen?', 'wl.name', { ph: 'z. B. Pioneer DJ-Controller, Nebelmaschine' })}
    <div class="f2">${fld('Preis ca.', 'wl.preis', { t: 'cent', pre: '€' })}${fld('Priorität', 'wl.prio', { type: 'select', opts: PRIO })}</div>
    <div class="f2">${fld('Link (optional)', 'wl.link', { ph: 'https://…' })}${fld('Notiz', 'wl.notiz', { ph: 'z. B. erst nach der Hochzeitssaison' })}</div>
    <div class="row end">${neu ? '' : '<button class="btn ghost danger sm" data-act="wDel">Löschen</button>'}<button class="btn grad" data-act="wFertig">${neu ? 'Hinzufügen' : 'Fertig'}</button></div>`, { onclose: () => wZu(w) });
}
HOOKS.wl = () => {};
function wZu(w) { const S = sp(); if (!S.wuensche.includes(w) && (w.name || '').trim()) S.wuensche.push(w); save(); if (location.hash === '#sparen') render(); }
ACT.wNeu = () => wModal({ id: uid(), name: '', preis: 0, prio: 'mittel', link: '', notiz: '', created: nowTS() }, true);
ACT.wOpen = el => { const w = sp().wuensche.find(x => x.id === el.dataset.id); if (w) wModal(w); };
ACT.wFertig = () => { if (!(CX.wl.name || '').trim()) return toast('Bitte angeben, was du kaufen möchtest.', 'err'); closeModal(); };
ACT.wDel = () => { const S = sp(), w = CX.wl; S.wuensche = S.wuensche.filter(x => x !== w); const m = $('#modalRoot').lastElementChild; if (m) m._onclose = null; closeModal(); save(); render(); };
ACT.wZiel = el => {
  const S = sp(), w = S.wuensche.find(x => x.id === el.dataset.id); if (!w) return;
  S.wuensche = S.wuensche.filter(x => x !== w); save();
  szModal({ id: uid(), name: w.name, ziel: w.preis || 0, bis: '', prio: w.prio, link: w.link, notiz: w.notiz, buchungen: [], gekauft: null, created: nowTS(), ausWunsch: true }, true);
};

EXT.sparen = true;
