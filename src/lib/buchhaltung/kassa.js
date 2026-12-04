// DJ RaphX Buchhaltung – Kassabuch
import { D, esc, toast } from './base.js';
import { csv, eur, eurPlain, fmtD, kassaBuchungen, kassaStand, nowTS, rkGrenzen, todayISO, uid } from './core.js';
import { neuesPDF } from './docs.js';
import {
  ACT, CX, EXT, HOOKS, UI, VIEWS, belegModal, chip, closeModal, fld, frage, go, jahresListe, modal, render,
  rerenderCurrent, save
} from './ui.js';
import { mitLaden, vorschau } from './actions.js';
import { privatModal } from './privat.js';

// ===== KASSABUCH =====
VIEWS.kassa = () => {
  const y = UI.jahr, S = D.settings, alle = kassaBuchungen(D), L = alle.filter(b => b.datum.startsWith(String(y)));
  const vor = alle.filter(b => b.datum < `${y}-01-01`), uebertrag = vor.length ? vor[vor.length - 1].stand : (S.kassaAnfang || 0);
  const ein = L.reduce((s, b) => s + b.ein, 0), aus = L.reduce((s, b) => s + b.aus, 0), stand = kassaStand(D);
  const neg = alle.find(b => b.stand < 0), rk = rkGrenzen(D, y);
  const meter = (l, v, g) => { const p = Math.min(100, Math.round(v / g * 100)); return `<div class="rkm"><div class="ch"><span>${l}</span><b class="num">${eur(v)} <small class="mut">von ${eur(g)}</small></b></div><div class="bar ${v > g ? 'over' : ''}"><i style="width:${p}%"></i></div></div>`; };
  return `<section class="hero"><div><p class="eyebrow">Barbewegungen ${y}</p><h1>Kassabuch</h1></div><div class="row"><select class="search" data-act-input="jahr">${jahresListe().map(j => `<option${j === y ? ' selected' : ''}>${j}</option>`).join('')}</select><button class="btn ghost" data-act="kassaNeu" data-art="einzahlung">Bareinzahlung auf Bank</button><button class="btn ghost" data-act="kassaNeu" data-art="abhebung">Abhebung in die Kasse</button><button class="btn grad" data-act="kassaPdf">Kassabuch PDF</button></div></section>
  <section class="grid kpis">
    <div class="kpi ${stand < 0 ? 'neg' : ''}"><span>Kassastand heute</span><b class="num">${eur(stand)}</b></div>
    <div class="kpi"><span>Bareinnahmen ${y}</span><b class="num">${eur(ein)}</b></div>
    <div class="kpi"><span>Barausgaben ${y}</span><b class="num">${eur(aus)}</b></div>
    <div class="kpi"><span>Übertrag 1.1.${y}</span><b class="num">${eur(uebertrag)}</b></div>
  </section>
  ${EXT.kassaKarte ? EXT.kassaKarte() : ''}
  ${neg ? `<p class="hintbox warn">⚠ Der Kassastand wird am ${fmtD(neg.datum)} negativ (${eur(neg.stand)}). Eine Kasse kann nicht im Minus sein – vermutlich fehlt eine Abhebung, eine Bareinlage oder der Anfangsbestand.</p>` : ''}
  <section class="card"><div class="ch"><h2>Registrierkassen-Grenzen ${y}</h2>${rk.pflicht ? chip('⚠ beide Grenzen überschritten', 'red') : chip('unter den Grenzen', 'green')}</div>
    ${meter('Jahresumsatz', rk.umsatz, rk.gU)}${meter('davon Barumsätze', rk.bar, rk.gB)}
    <p class="small mut">Registrierkassenpflicht besteht erst, wenn <b>beide</b> Grenzen überschritten sind. ${rk.pflicht ? 'Das ist hier der Fall – kläre bitte mit deiner Steuerberatung, ab wann du eine zertifizierte Registrierkasse brauchst. Dieses Kassabuch ersetzt sie nicht.' : 'Unabhängig davon musst du jede Barzahlung einzeln aufzeichnen und einen Beleg geben – die Rechnung mit „Bar erhalten“ dient als Beleg.'}</p></section>
  <section class="card scroll"><div class="ch"><h2>Buchungen ${y}</h2><span class="small mut">${L.length} Barbewegungen</span></div>
    <table class="tbl stack kb"><thead><tr><th>Nr.</th><th>Datum</th><th>Beleg</th><th>Text</th><th class="r">Einnahme</th><th class="r">Ausgabe</th><th class="r">Kassastand</th></tr></thead><tbody>
    <tr class="muted"><td></td><td>01.01.${y}</td><td></td><td>${vor.length ? 'Übertrag aus Vorjahr' : 'Anfangsbestand'}</td><td></td><td></td><td class="r nw"><b>${eur(uebertrag)}</b></td></tr>
    ${L.length ? L.map(b => `<tr class="click${b.stand < 0 ? ' warnc' : ''}" data-act="kassaQuelle" data-typ="${b.q.typ}" data-id="${b.q.id}"><td class="nw">${b.nr}</td><td class="nw">${fmtD(b.datum)}</td><td class="nw">${esc(b.beleg || '–')}</td><td>${esc(b.text)}</td><td class="r nw">${b.ein ? eur(b.ein) : ''}</td><td class="r nw">${b.aus ? eur(b.aus) : ''}</td><td class="r nw"><b>${eur(b.stand)}</b></td></tr>`).join('') : '<tr><td colspan="7" class="mut">Noch keine Barbewegungen. Barzahlungen von Kunden, bar bezahlte Ausgaben und Privatentnahmen in bar landen automatisch hier.</td></tr>'}
    </tbody><tfoot><tr><td colspan="4">Summe ${y}</td><td class="r nw">${eur(ein)}</td><td class="r nw">${eur(aus)}</td><td class="r nw">${eur(L.length ? L[L.length - 1].stand : uebertrag)}</td></tr></tfoot></table></section>
  <section class="card"><div class="ch"><h2>Anfangsbestand</h2></div><p class="small mut">Bargeld, das zu Beginn der Aufzeichnungen schon in der Geschäftskasse war.</p>
    <div class="f2">${fld('Anfangsbestand Kasse', 's.kassaAnfang', { t: 'cent', pre: '€' })}${fld('Stand vom', 's.kassaAnfangDatum', { type: 'date' })}</div></section>`;
};
HOOKS.ks = () => {};
ACT.kassaNeu = el => {
  CX.ks = { id: uid(), art: el.dataset.art, datum: todayISO(), betrag: 0, text: '', beleg: '', created: nowTS() };
  const ein = el.dataset.art === 'einzahlung';
  modal(`<h2>${ein ? 'Bareinzahlung auf das Bankkonto' : 'Abhebung vom Bankkonto in die Kasse'}</h2><p class="small mut">Geldtransit zwischen Kasse und Bank – ändert weder Einnahmen noch Ausgaben, nur den Kassastand (${ein ? 'sinkt' : 'steigt'}).</p>
    <div class="f2">${fld('Datum', 'ks.datum', { type: 'date' })}${fld('Betrag', 'ks.betrag', { t: 'cent', pre: '€' })}</div>
    <div class="f2">${fld('Text', 'ks.text', { ph: ein ? 'z. B. Einzahlung Bankomat Sparkasse' : 'z. B. Wechselgeld' })}${fld('Beleg (optional)', 'ks.beleg', { ph: 'z. B. Einzahlungsbeleg-Nr.' })}</div>
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="kassaSave">Buchen</button></div>`);
};
ACT.kassaSave = () => { const k = CX.ks; if (!k.datum || !(k.betrag > 0)) return toast('Datum und Betrag angeben.', 'err'); if (k.art === 'einzahlung' && kassaStand(D, k.datum) - k.betrag < 0) toast('Achtung: Danach wäre der Kassastand negativ.', 'err'); (D.kassa = D.kassa || []).push(k); save(); closeModal(); render(); toast('Im Kassabuch gebucht.'); };
ACT.kassaQuelle = el => {
  const { typ, id } = el.dataset;
  if (typ === 'gig') return go('gig-' + id);
  if (typ === 'verm') return go('verm-' + id);
  if (typ === 'beleg') { const a = D.ausgaben.find(x => x.id === id); if (a) belegModal(a); return; }
  if (typ === 'privat') { const p = D.privat.find(x => x.id === id); if (p) privatModal(p); return; }
  const k = D.kassa.find(x => x.id === id); if (!k) return; CX.ks = k;
  modal(`<h2>${k.art === 'einzahlung' ? 'Bareinzahlung auf Bank' : 'Abhebung in die Kasse'}</h2><div class="f2">${fld('Datum', 'ks.datum', { type: 'date' })}${fld('Betrag', 'ks.betrag', { t: 'cent', pre: '€' })}</div><div class="f2">${fld('Text', 'ks.text')}${fld('Beleg', 'ks.beleg')}</div>
    <div class="row end"><button class="btn ghost sm danger" data-act="kassaDel">Löschen</button><button class="btn grad" data-act="mclose">Fertig</button></div>`, { onclose: () => { save(); if (location.hash === '#kassa') rerenderCurrent(); } });
};
ACT.kassaDel = async () => { const k = CX.ks; if (!(await frage('Buchung löschen?', `${k.art === 'einzahlung' ? 'Bareinzahlung' : 'Abhebung'} vom ${fmtD(k.datum)} über ${eur(k.betrag)} entfernen?`, 'Löschen', { danger: true }))) return; D.kassa = D.kassa.filter(x => x !== k); save(); closeModal(); };
ACT.kassaPdf = el => mitLaden(el, async () => { const y = UI.jahr; vorschau('Kassabuch ' + y, await pdfKassabuch(D, y), `Kassabuch ${y}.pdf`); });
function kassaCsv(y) {
  const L = kassaBuchungen(D).filter(b => b.datum.startsWith(String(y)));
  return csv([['Nr.', 'Datum', 'Beleg', 'Text', 'Einnahme', 'Ausgabe', 'Kassastand'], ...L.map(b => [b.nr, fmtD(b.datum), b.beleg, b.text, b.ein ? eurPlain(b.ein) : '', b.aus ? eurPlain(b.aus) : '', eurPlain(b.stand)])]);
}
async function pdfKassabuch(D, y) {
  const alle = kassaBuchungen(D), L = alle.filter(b => b.datum.startsWith(String(y))), vor = alle.filter(b => b.datum < `${y}-01-01`);
  const ueb = vor.length ? vor[vor.length - 1].stand : (D.settings.kassaAnfang || 0);
  const ctx = await neuesPDF(D); const { K, M, W } = ctx; ctx.newPage('Kassabuch', String(y));
  ctx.text(`Kassabuch ${y} – ${D.settings.firma.name}, ${D.settings.firma.inhaber}`, M, ctx.y, { size: 14, bold: true }); ctx.y -= 16;
  ctx.text(`Alle Bareingänge und Barausgänge einzeln, chronologisch · erstellt am ${fmtD(todayISO())}`, M, ctx.y, { size: 8.5, color: K.mut }); ctx.y -= 22;
  const cols = [['Nr.', M], ['Datum', M + 62], ['Beleg', M + 116], ['Text', M + 176], ['Einnahme', M + 392, 'right'], ['Ausgabe', M + 452, 'right'], ['Stand', W - M, 'right']];
  const head = () => { ctx.rect(M, ctx.y - 5, W - 2 * M, 17, K.soft); cols.forEach(([t, x, al]) => ctx.text(t, al === 'right' ? x - 3 : x + 3, ctx.y, { size: 7.5, bold: true, color: K.mut, align: al })); ctx.y -= 17; };
  head();
  const row = (r, bold) => { if (ctx.y < 110) { ctx.newPage('Kassabuch', String(y)); head(); } cols.forEach(([t, x, al], i) => ctx.text(String(r[i] ?? ''), al === 'right' ? x - 3 : x + 3, ctx.y, { size: 7.8, align: al, bold })); ctx.y -= 12; };
  row(['', `01.01.${y}`, '', vor.length ? 'Übertrag aus Vorjahr' : 'Anfangsbestand', '', '', eur(ueb)], true);
  for (const b of L) row([b.nr, fmtD(b.datum), (b.beleg || '').slice(0, 12), b.text.slice(0, 44), b.ein ? eur(b.ein) : '', b.aus ? eur(b.aus) : '', eur(b.stand)]);
  ctx.hline(ctx.y + 8); row(['', '', '', `Summe ${y}`, eur(L.reduce((s, b) => s + b.ein, 0)), eur(L.reduce((s, b) => s + b.aus, 0)), eur(L.length ? L[L.length - 1].stand : ueb)], true);
  ctx.footer(); return ctx.doc.save();
}

export {
  kassaCsv, pdfKassabuch
};
