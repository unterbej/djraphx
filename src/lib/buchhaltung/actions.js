// DJ RaphX Buchhaltung – Aktionen (Knöpfe), Start/Stopp, Sicherung, Export
import { $, $$, D, esc, setzeD, toast } from './base.js';
import {
  C, RATEN_TEXT, abgangJahr, abschlussPruefung, addDays, afaJahr, angebotLive, artLabel, artenListe, ausBezahlt,
  ausZahlungen, belegAuslesen, belegeNummerieren, csv, dateiName, defaultData, direkt, eur, eurPlain, fmtD,
  fmtDL, gigCalc, gigWerte, hoechsteNummer, istRaten, jahrWerte, kassaBuchungen, katAnlagen, katAusgaben,
  lieferantFinden, lieferantenListe, mahnStufen, monatWerte, naechsteKundenNr, newGig, nextNummer, nowTS, nrText,
  nummernAufraeumen, pad, parseISO, ratenPlan, rechnungDaten, restbuchwertBei, restwertEnde, syncRaten, todayISO,
  uid, vereinbart, verlStunden, wirdFrei
} from './core.js';
import { P, Store, b64, sha256, zip } from './store.js';
import { dataUrlBytes, kundeVon, pdfAnzeigen, pdfJahresbericht, pdfLib, pdfTextZeilen, vorname } from './docs.js';
import { briefAngebot, briefGutschrift, briefRechnung } from './brief.js';
import { EAR_NOTIZ_STANDARD, abschlussMonate, mName, pdfJahr, pdfMonat } from './monat.js';
import { SHELL_HTML } from './shell.js';
import { fotoBeimSignieren, gutschriftMail, mahnMail, rechnungMail, stornoLive, vorlage } from './kommunikation.js';
import {
  ACT, AFTER, CX, EXT, INP, UI, VIEWS, anlageAusBeleg, anlageModal, artNeuModal, artenKarte, ausFilterText,
  ausgabenGefiltert, barText, belegModal, belegeVerarbeiten, chip, closeModal, dateTile, drill, fld, frage,
  gigById, gigGesperrt, gigHead, gigTitel, go, guModal, guTotal, ico, katKarte, katNeuModal, kundeModal, log,
  modal, money, neueAusgabe, neuerKunde, onBind, pdfAktLinks, preisModal, reModal, render, renderAnlageLive,
  renderBelegForm, renderGig, renderGigLive, renderGuForm, renderReExtra, renderRePos, renderReSumme,
  rerenderCurrent, save, saveT, scrollSec, sessionStorage_set, setPath, setSave, speichertNoch, syncAnlage, setzeEingebettet
} from './ui.js';
import { privatBelegSpeichern } from './privat.js';
import { kassaCsv, pdfKassabuch } from './kassa.js';
import './kalender.js';
import './technik.js';
import './ablauf.js';
import './heute.js';
import './sparen.js';
import './nachbereitung.js';
import './buero.js';
import './steuer.js';
import './kennzahlen.js';
import './ablage.js';
import './assistent.js';
import './briefing.js';
import './epc.js';

// ===== AKTIONEN =====
ACT.mclose = () => closeModal();
ACT.neueAnfrage = el => {
  const kid = el.dataset.k || neuerKunde().id; const g = newGig(kid); g.datumOffen = true; g.verlauf = [{ ts: nowTS(), text: 'Anfrage angelegt' }];
  D.gigs.push(g); save(); while ($('#modalRoot').children.length) closeModal(); go('gig-' + g.id);
};
ACT.gigFilter = el => { UI.gigFilter = el.dataset.f; render(); };
ACT.ausFilter = el => { UI.ausFilter = el.dataset.f; render(); };
ACT.monat = el => { UI.monat = +el.dataset.m; const y = window.scrollY; render(); window.scrollTo(0, y); };
ACT.drill = el => drill(el.dataset.d, el.dataset.y, el.dataset.m);
ACT.scrollSec = el => scrollSec(el.dataset.sec);
Object.assign(INP, {
  gigSuche: el => { UI.gigSuche = el.value; const l = $('.list'); const tmp = document.createElement('div'); tmp.innerHTML = VIEWS.gigs(); l.replaceWith(tmp.querySelector('.list')); },
  ausJahr: el => { UI.ausJahr = el.value; render(); },
  ausSort: el => { UI.ausSort = el.value; render(); },
  ausMonat: el => { UI.ausMonat = el.value; render(); },
  jahr: el => { UI.jahr = +el.value; render(); },
  vminSet: el => { const g = CX.g; g.verl.minuten = Math.max(0, parseInt(el.value) || 0); g.verl.bestaetigt = false; save(); clearTimeout(INP._t); INP._t = setTimeout(() => { renderGigLive(); const i = $('#vmin'); if (i) { i.focus(); i.setSelectionRange && 0; } }, 700); }
});

// Gig-Formular
ACT.extraAdd = () => { CX.g.extra.push({ text: '', menge: 1, einheit: 'Stk.', preis: 0 }); save(); renderGig(true); };
ACT.extraDel = el => { CX.g.extra.splice(+el.dataset.i, 1); save(); renderGig(true); };
// ACT.gigAbsagen: siehe kalender.js (Absagegrund, Weitervermittlung)
ACT.gigDel = async () => { const g = CX.g; if (!(await frage('Anfrage löschen?', 'Die Anfrage wird endgültig entfernt.', 'Löschen', { danger: true }))) return; D.gigs = D.gigs.filter(x => x !== g); const k = CX.k; if (k && !k.name && !D.gigs.some(x => x.kundeId === k.id)) D.kunden = D.kunden.filter(x => x !== k); save(); go('gigs'); };

// PDF-Vorschau
async function vorschau(titel, bytes, name) {
  const w = modal(`<h2>${esc(titel)}</h2><div class="pv" id="pv"></div><div class="row end"><button class="btn ghost" data-act="pvSave">PDF speichern</button><button class="btn grad" data-act="mclose">Schließen</button></div>`, { wide: true, nofocus: true });
  w._pdf = { bytes, name }; pdfAnzeigen(bytes, $('#pv', w));
}
ACT.pvSave = async el => { const w = el.closest('.mwrap'); const { bytes, name } = w._pdf; Store.download(name, bytes); };
async function mitLaden(btn, fn) { const t = btn && btn.innerHTML; if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span>' + t; } try { return await fn(); } catch (e) { console.error(e); toast(e.message || String(e), 'err'); } finally { if (btn) { btn.disabled = false; btn.innerHTML = t; } } }

// Angebot
ACT.angebotNeu = () => { const g = CX.g; g.angebot = { nummer: nextNummer(D, 'AN'), datum: todayISO(), version: 1, status: 'entwurf', gesendet: [] }; log(g, `Angebot ${g.angebot.nummer} erstellt`); save(); renderGig(true); setTimeout(() => scrollSec('angebot'), 50); };
ACT.angebotPdf = el => mitLaden(el, async () => { const g = CX.g; vorschau('Angebot ' + g.angebot.nummer, await briefAngebot(D, g), `${g.angebot.nummer}.pdf`); });
ACT.angebotVersion = () => { const g = CX.g, a = g.angebot; a.status = 'entwurf'; a.version = (a.version || 1) + 1; a.datum = todayISO(); delete a.pos; log(g, `Neue Angebotsversion ${a.version} begonnen`); save(); renderGig(true); };
function angebotSnap(g) { const l = angebotLive(g, D.settings), nf = D.settings.notfall; return { ausfall: (nf && nf.imAngebot && nf.klausel) || '', pos: l.pos, summe: l.summe, tarif: l.tarif, storno: stornoLive(g, D.settings), foto: { status: (g.foto && g.foto.status) || 'offen', notiz: (g.foto && g.foto.notiz) || '' }, datum: g.angebot.status === 'entwurf' ? (g.angebot.datumManuell && g.angebot.datum ? g.angebot.datum : todayISO()) : g.angebot.datum }; }
ACT.angebotSenden = el => mitLaden(el, async () => {
  const g = CX.g, a = g.angebot, S = D.settings, k = kundeVon(D, g);
  const snap = a.status === 'entwurf' ? angebotSnap(g) : 'storno' in a ? {} : { storno: stornoLive(g, S), foto: { status: (g.foto && g.foto.status) || 'offen', notiz: (g.foto && g.foto.notiz) || '' } };
  const clone = { ...g, angebot: { ...a, ...snap, status: 'gesendet' } };
  const name = `${a.nummer}${a.version > 1 ? ' V' + a.version : ''}.pdf`;
  const rel = await Store.putFile('dokumente/' + name, await briefAngebot(D, clone));
  const c = gigCalc(clone, S);
  mailModal({
    titel: 'Angebot senden', to: k.email, ...vorlage('angebot', clone), 
    files: [{ rel, name }],
    onSent: (kanal, an) => { Object.assign(a, snap); if (g.foto && !g.foto.datum) { g.foto.datum = todayISO(); g.foto.quelle = 'mit dem Angebot versendet'; } if (a.status === 'entwurf') a.status = 'gesendet'; (a.gesendet = a.gesendet || []).push({ datum: todayISO(), an, kanal }); a.datei = rel; log(g, `Angebot ${a.nummer} gesendet an ${an} (${kanal})`); save(); renderGig(true); }
  });
});
// Unterschrift
function setupPad(cv) {
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; cv.width = r.width * dpr; cv.height = r.height * dpr;
  const x = cv.getContext('2d'); x.scale(dpr, dpr); x.lineWidth = 2.4; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#14172a';
  let down = false, last = null; cv._ink = false;
  const pos = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  cv.onpointerdown = e => { down = true; cv.setPointerCapture(e.pointerId); last = pos(e); x.beginPath(); x.arc(last[0], last[1], 1.1, 0, 7); x.fillStyle = '#14172a'; x.fill(); cv._ink = true; cv.parentElement.classList.add('inked'); };
  cv.onpointermove = e => { if (!down) return; const p = pos(e); const w = e.pressure && e.pointerType === 'pen' ? 1.2 + e.pressure * 2.4 : 2.4; x.lineWidth = w; x.beginPath(); x.moveTo(...last); x.lineTo(...p); x.stroke(); last = p; };
  cv.onpointerup = cv.onpointercancel = () => { down = false; };
}
function padPng(cv) {
  const x = cv.getContext('2d'), { width: w, height: h } = cv, d = x.getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) if (d[(y * w + i) * 4 + 3]) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const c = document.createElement('canvas'), p = 8; c.width = Math.max(1, x1 - x0 + 2 * p); c.height = Math.max(1, y1 - y0 + 2 * p); c.getContext('2d').drawImage(cv, x0 - p, y0 - p, c.width, c.height, 0, 0, c.width, c.height);
  return dataUrlBytes(c.toDataURL('image/png'));
}
ACT.signieren = () => {
  const g = CX.g, k = kundeVon(D, g), c = gigCalc(g, D.settings);
  const w = modal(`<h2>Angebot ${esc(g.angebot.nummer)} unterschreiben</h2><p class="mut small">${esc(gigTitel(g))} · ${fmtDL(g.datum)} · Angebotssumme <b>${eur(c.sum)}</b>. Mit Finger, Apple Pencil oder Maus unterschreiben.</p>
    <div class="sigs"><div class="sigbox"><div class="f2"><label class="fld"><span>Auftraggeber:in</span><input id="sigName" value="${esc(k.name)}"></label><label class="fld"><span>Ort</span><input id="sigOrt" value="${esc(k.ort || D.settings.firma.ort)}"></label></div><div class="pad"><canvas id="padK"></canvas><i>Unterschrift / Firmenstempel Kund:in</i></div><button class="lnk" data-act="sigClear" data-c="padK">Neu unterschreiben</button></div>
    <div class="sigbox"><label class="fld"><span>${esc(D.settings.firma.name)}</span><input value="${esc(D.settings.firma.inhaber)}" disabled></label>${D.settings.unterschrift ? `<div class="sigprev big"><img src="${D.settings.unterschrift}" alt="Deine gespeicherte Unterschrift"></div><span class="small mut">Deine gespeicherte Unterschrift aus den Einstellungen</span>` : `<div class="pad"><canvas id="padD"></canvas><i>Unterschrift DJ</i></div><button class="lnk" data-act="sigClear" data-c="padD">Neu unterschreiben</button>`}</div></div>
    ${EXT.fotoWahl ? EXT.fotoWahl(g) : ''}
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="sigSave">Unterschriften übernehmen</button></div>`, { wide: true, nofocus: true });
  requestAnimationFrame(() => { setupPad($('#padK', w)); if ($('#padD', w)) setupPad($('#padD', w)); });
};
ACT.sigClear = el => { const cv = document.getElementById(el.dataset.c); cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); cv._ink = false; cv.parentElement.classList.remove('inked'); };
ACT.sigSave = el => mitLaden(el, async () => {
  const pk = $('#padK'), pd = $('#padD'); if (!pk._ink || (pd && !pd._ink)) return toast(pd ? 'Bitte beide Unterschriften erfassen.' : 'Bitte unterschreiben lassen.', 'err');
  const g = CX.g, a = g.angebot, foto = fotoBeimSignieren(g), snap = { ...(a.status === 'entwurf' ? angebotSnap(g) : 'storno' in a ? {} : { storno: stornoLive(g, D.settings) }), foto };
  const d = new Date(), sig = { kunde: padPng(pk), dj: pd ? padPng(pd) : dataUrlBytes(D.settings.unterschrift), kundeName: $('#sigName').value.trim(), ort: $('#sigOrt').value.trim(), datum: todayISO(), zeit: `${pad(d.getHours())}:${pad(d.getMinutes())}`, art: 'vor Ort auf diesem Gerät unterschrieben' };
  const clone = { ...g, angebot: { ...a, ...snap, status: 'unterschrieben' } };
  const bytes = await briefAngebot(D, clone, sig); const sha = await sha256(bytes);
  const rel = await Store.putFile(`dokumente/${a.nummer} unterschrieben.pdf`, bytes);
  Object.assign(a, snap, { status: 'unterschrieben', signiert: { datum: sig.datum, zeit: sig.zeit, art: sig.art, kundeName: sig.kundeName, ort: sig.ort, datei: rel, sha, versandt: [] } });
  log(g, `Angebot ${a.nummer} von beiden Seiten unterschrieben (vor Ort)`); log(g, `Fotofreigabe bei der Unterschrift: ${foto.status === 'offen' ? 'noch offen' : foto.status}`); save(true); closeModal(); renderGig(true);
  setTimeout(() => ACT.signSenden(), 150);
});
ACT.signUpload = () => pickFile({ accept: 'application/pdf', mode: 'sign' });
async function signHochgeladen(file) {
  const g = CX.g, a = g.angebot; const bytes = new Uint8Array(await file.arrayBuffer()); const sha = await sha256(bytes);
  const snap = a.status === 'entwurf' ? angebotSnap(g) : {};
  const rel = await Store.putFile(`dokumente/${a.nummer} unterschrieben (Kunde).pdf`, bytes);
  Object.assign(a, snap, { status: 'unterschrieben', signiert: { datum: todayISO(), zeit: '', art: 'unterschriebenes PDF hochgeladen', kundeName: kundeVon(D, g).name, datei: rel, sha, versandt: [] } });
  log(g, `Unterschriebenes Angebot ${a.nummer} hochgeladen`); save(true); renderGig(true); toast('Unterschriebene Fassung gespeichert.');
}
ACT.signOpen = () => { const a = CX.g.angebot; Store.open(a.signiert.datei, `${a.nummer} unterschrieben.pdf`); };
ACT.signSenden = () => {
  const g = CX.g, a = g.angebot, k = kundeVon(D, g), S = D.settings;
  mailModal({
    titel: 'Unterschriebene Fassung senden', to: k.email, ...vorlage('auftrag', g), 
    files: [{ rel: a.signiert.datei, name: `${a.nummer} unterschrieben.pdf` }],
    onSent: (kanal, an) => { (a.signiert.versandt = a.signiert.versandt || []).push({ datum: todayISO(), an, kanal }); log(g, `Unterschriebene Fassung gesendet an ${an}${S.bccMich ? ' + Kopie an mich' : ''}`); save(); renderGig(true); }
  });
};

// Zahlungen
ACT.zweise = el => { const g = CX.g; g.zahlungsweise = el.dataset.v; log(g, 'Zahlungsweise: ' + (g.zahlungsweise === 'voraus' ? 'Vorauszahlung mit Skonto' : 'Regulär 50/50')); save(); renderGigLive(); };
ACT.zahlung = () => {
  const g = CX.g, c = gigCalc(g, D.settings); const nx = c.f.find(x => x.offen > 0);
  const live = g.datum === todayISO() || g.datum === addDays(todayISO(), -1);
  CX.z = { datum: todayISO(), betrag: nx ? nx.offen : Math.max(0, c.offen), notiz: '', art: live ? 'bar' : 'bank' };
  modal(`<h2>Zahlung erfassen</h2><p class="mut small">${esc(gigTitel(g))} · offen ${eur(Math.max(0, c.offen))}</p>
    <div class="seg" style="margin-bottom:12px" id="zArt">${zArtBtns()}</div>
    <div class="f2">${fld('Datum des Zahlungseingangs', 'z.datum', { type: 'date' })}${fld('Betrag', 'z.betrag', { t: 'cent', pre: '€' })}</div>
    ${fld('Notiz', 'z.notiz', { ph: 'z. B. Anzahlung, bar beim Gig' })}<div class="chips">${['Anzahlung', 'Restzahlung', 'Vorauszahlung', 'Verlängerung', 'Bar beim Gig'].map(t => `<button class="chip" data-act="zNotiz" data-t="${t}">${t}</button>`).join('')}</div>
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="zahlSave">Zahlung speichern</button></div>`);
};
ACT.zNotiz = el => { CX.z.notiz = el.dataset.t; $('#f_z_notiz').value = el.dataset.t; if (/bar/i.test(el.dataset.t)) { CX.z.art = 'bar'; $('#zArt').innerHTML = zArtBtns(); } };
const zArtBtns = () => [['bank', 'Überweisung'], ['bar', 'Bar (Kassabuch)']].map(([k, l]) => `<button class="${CX.z.art === k ? 'on' : ''}" data-act="zArt" data-v="${k}">${l}</button>`).join('');
ACT.zArt = el => { CX.z.art = el.dataset.v; $('#zArt').innerHTML = zArtBtns(); };
ACT.zahlSave = async () => {
  const g = CX.g, z = CX.z; if (!z.datum || !(z.betrag > 0)) return toast('Datum und Betrag angeben.', 'err');
  if (g.zahlungen.some(x => x.datum === z.datum && x.betrag === z.betrag) && !(await frage('Doppelte Zahlung?', `Am ${fmtD(z.datum)} ist bereits eine Zahlung über ${eur(z.betrag)} erfasst. Wirklich ein zweites Mal erfassen?`, 'Trotzdem erfassen'))) return;
  g.zahlungen.push({ id: uid(), datum: z.datum, betrag: z.betrag, notiz: z.notiz, art: z.art || 'bank', erfasst: nowTS() });
  log(g, `${z.art === 'bar' ? 'Barzahlung' : 'Zahlung'} ${eur(z.betrag)} vom ${fmtD(z.datum)} erfasst${z.notiz ? ' (' + z.notiz + ')' : ''}${z.art === 'bar' ? ' – ins Kassabuch' : ''}`);
  const w = gigWerte(g, D); const vorher = mahnStufen(g, D);
  if (w.offen <= 0 && g.rechnung && g.rechnung.status === 'freigegeben') { log(g, 'Gig vollständig bezahlt'); toast('Gig vollständig bezahlt ✓'); }
  else if (gigCalc(g, D.settings).skontoOK) toast('Zahlung erfasst – Skonto angewendet.'); else toast('Zahlung erfasst.');
  save(); closeModal(); $('#gigHead') && ($('#gigHead').outerHTML = gigHead(g)); renderGigLive();
};
ACT.zahlDel = async el => { const g = CX.g, z = g.zahlungen.find(x => x.id === el.dataset.id); if (!(await frage('Zahlung löschen?', `Zahlung vom ${fmtD(z.datum)} über ${eur(z.betrag)} entfernen?`, 'Löschen', { danger: true }))) return; g.zahlungen = g.zahlungen.filter(x => x !== z); log(g, `Zahlung ${eur(z.betrag)} vom ${fmtD(z.datum)} gelöscht`); save(); renderGigLive(); };

// Spielzeit
ACT.vmin = el => { const g = CX.g; g.verl.minuten = Math.max(0, (+g.verl.minuten || 0) + +el.dataset.d); g.verl.bestaetigt = false; save(); renderGigLive(); };
ACT.vjetzt = () => { const g = CX.g; const [hb] = g.beginn.split(':').map(Number); const [he, me] = g.ende.split(':').map(Number); const e = parseISO(g.datum); e.setHours(he, me, 0, 0); if (he * 60 + me <= hb * 60 + +g.beginn.split(':')[1]) e.setDate(e.getDate() + 1); g.verl.minuten = Math.max(0, Math.round((Date.now() - e) / 60000)); g.verl.bestaetigt = false; save(); renderGigLive(); toast(`${g.verl.minuten} Min. seit geplantem Ende`); };
ACT.vbest = () => { const g = CX.g, c0 = vereinbart(g, D.settings), h = verlStunden(g.verl.minuten); g.verl.bestaetigt = true; g.verl.datum = todayISO(); log(g, `Spielzeit bestätigt: ${g.verl.minuten} Min. Zusatzzeit → ${h} Std. = ${eur(h * c0.tarif.verl)}`); save(); $('#gigHead').outerHTML = gigHead(g); renderGigLive(); };

// Rechnung
ACT.reNeu = () => { const g = CX.g; g.rechnung = { status: 'entwurf', created: nowTS(), gesendet: [] }; log(g, 'Rechnungsentwurf erstellt'); save(); $('#gigHead').outerHTML = gigHead(g); renderGigLive(); setTimeout(() => scrollSec('rechnung'), 50); };
ACT.rePdf = el => mitLaden(el, async () => vorschau('Rechnungsentwurf', await briefRechnung(D, CX.g), 'Rechnung Entwurf.pdf'));
ACT.reVerwerfen = async () => { if (!(await frage('Rechnungsentwurf löschen?', 'Der Entwurf wird verworfen – angepasste Positionen und Preise gehen verloren. Eine Nummer wurde noch nicht vergeben.', 'Entwurf löschen', { danger: true }))) return; log(CX.g, 'Rechnungsentwurf gelöscht'); CX.g.rechnung = null; save(); renderGig(true); toast('Rechnungsentwurf gelöscht.'); };
ACT.reFrei = async el => {
  const g = CX.g, rdat = g.rechnung.datum && /^\d{4}-\d{2}-\d{2}$/.test(g.rechnung.datum) ? g.rechnung.datum : todayISO(), y = rdat.slice(0, 4), korr = !!g.rechnung.nummer, nr = korr ? g.rechnung.nummer : `RE-${y}-${String((D.settings.nummern.RE[y] || 0) + 1).padStart(3, '0')}`;
  const spaeter = korr ? null : D.gigs.map(x => x.rechnung).filter(x => x && x.status === 'freigegeben' && x.nummer && x.nummer.startsWith(`RE-${y}-`) && x.datum > rdat).sort((p, q) => q.datum.localeCompare(p.datum))[0];
  const datHinweis = `${rdat !== todayISO() ? `<br><br>Rechnungsdatum: <b>${fmtD(rdat)}</b>${!korr && y !== String(new Date().getFullYear()) ? ` – Nummer aus dem Nummernkreis ${y}` : ''}.` : ''}${rdat > todayISO() ? '<br><b>Achtung:</b> Das Datum liegt in der Zukunft.' : ''}${spaeter ? `<br><b>Hinweis:</b> ${esc(spaeter.nummer)} hat schon ein späteres Datum (${fmtD(spaeter.datum)}) – Nummern und Daten sind dann nicht in derselben Reihenfolge.` : ''}${D.settings.belegeFix && D.settings.belegeFix[y] ? `<br><b>Hinweis:</b> Das Jahr ${y} wurde schon für die Steuerberatung exportiert.` : ''}`;
  const bar = g.rechnung.bar && g.rechnung.bar.aktiv, barOff = rechnungDaten(g, D).total - gigCalc(g, D.settings).bezahlt, barDat = bar ? (g.rechnung.bar.manuell && g.rechnung.bar.datum ? g.rechnung.bar.datum : g.datum) : '';
  if (!(await frage(korr ? 'Geänderte Rechnung freigeben?' : 'Rechnung freigeben?', `${korr ? `Die geänderte Rechnung behält die Nummer <b>${nr}</b>${g.rechnung.vorher ? ` und ersetzt die bisherige Fassung (${eur(g.rechnung.vorher.snap.total)} → ${eur(rechnungDaten(g, D).total)})` : ''}.` : `Die Rechnung erhält die fortlaufende Nummer <b>${nr}</b>, wird als PDF gespeichert und ist danach unveränderlich.`}${datHinweis}${bar && barOff > 0 ? `<br><br><b>Bar erhalten:</b> ${eur(barOff)} am ${fmtD(barDat)} – wird als Barzahlung ins Kassabuch eingetragen.` : ''}${g.verl.bestaetigt || direkt(g) || g.rechnung.storno ? '' : '<br><br><b>Achtung:</b> Die Spielzeit ist noch nicht bestätigt – es wird keine Verlängerung verrechnet.'}`, 'Freigeben'))) return;
  await mitLaden(el, async () => {
    const r = g.rechnung; if (!korr) r.nummer = nextNummer(D, 'RE', rdat); r.datum = rdat;
    if (bar && barOff > 0) { g.zahlungen.push({ id: uid(), datum: barDat, betrag: barOff, notiz: 'Bar erhalten – ' + r.nummer, art: 'bar', erfasst: nowTS() }); r.barText = barText(g, barOff, barDat); log(g, `Bar erhalten: ${eur(barOff)} am ${fmtD(barDat)} – ins Kassabuch eingetragen`); }
    r.snap = rechnungDaten(g, D); r.status = 'freigegeben';
    r.datei = await Store.putFile(`dokumente/${r.nummer}.pdf`, await briefRechnung(D, g, r.snap));
    if (r.vorher) { (r.fassungen = r.fassungen || []).push({ datum: r.vorher.datum, total: r.vorher.snap.total, archiv: r.vorher.archiv, ersetzt: todayISO() }); log(g, `Rechnung ${r.nummer} nachträglich geändert: ${eur(r.vorher.snap.total)} → ${eur(r.snap.total)}`); delete r.vorher; }
    else log(g, `Rechnung ${r.nummer} freigegeben über ${eur(r.snap.total)}`); save(true); renderGig(true); setTimeout(() => ACT.reSenden(), 150);
  });
};
ACT.reOpen = () => Store.open(CX.g.rechnung.datei, CX.g.rechnung.nummer + '.pdf');
ACT.reSenden = () => {
  const g = CX.g, r = g.rechnung, k = kundeVon(D, g), S = D.settings, off = r.snap.total - gigCalc(g, S).bezahlt;
  mailModal({
    titel: r.storno ? 'Stornorechnung senden' : 'Rechnung senden', to: k.email, ...rechnungMail(g), 
    files: [{ rel: r.datei, name: r.nummer + '.pdf' }],
    onSent: (kanal, an) => { (r.gesendet = r.gesendet || []).push({ datum: todayISO(), an, kanal }); log(g, `Rechnung ${r.nummer} gesendet an ${an}`); save(); renderGig(true); }
  });
};

// Erinnerungen & Mahnungen
function mahnText(g, s) { return mahnMail(g, s); }
ACT.mahnOpen = el => {
  const g = CX.g, key = el.dataset.k, s = mahnStufen(g, D).find(x => x.key === key); if (!s || s.status !== 'entwurf') return renderGigLive();
  const t = mahnText(g, s); const k = kundeVon(D, g);
  mailModal({
    titel: s.typ, to: k.email, subject: t.subject, body: t.body, info: `Saldo wird unmittelbar vor dem Versand erneut geprüft. Aktuell offen: <b>${eur(s.offenBetrag)}</b>`,
    files: g.rechnung && g.rechnung.datei && key !== 'anz' ? [{ rel: g.rechnung.datei, name: g.rechnung.nummer + '.pdf' }] : [],
    pruefen: () => { const s2 = mahnStufen(g, D).find(x => x.key === key); if (!s2 || s2.offenBetrag <= 0) { log(g, `${s.typ} erledigt – inzwischen bezahlt`); save(); renderGigLive(); toast('Inzwischen vollständig bezahlt – Entwurf erledigt.'); return false; } if (s2.offenBetrag !== s.offenBetrag) { toast(`Saldo geändert: jetzt ${eur(s2.offenBetrag)} offen – Text aktualisiert.`); return mahnText(g, s2); } return true; },
    verwerfen: () => { g.mahnungen[key] = { status: 'verworfen', datum: todayISO() }; log(g, `${s.typ} verworfen`); save(); renderGigLive(); },
    onSent: (kanal, an) => { const s2 = mahnStufen(g, D).find(x => x.key === key); g.mahnungen[key] = { status: 'versandt', datum: todayISO(), betrag: s2 ? s2.offenBetrag : s.offenBetrag, an }; log(g, `${s.typ} über ${eur(g.mahnungen[key].betrag)} gesendet an ${an}`); save(); renderGig(true); }
  });
};

// Mail-Dialog (Prüfen & Freigeben)
EXT.mailModal = o => mailModal(o); EXT.vorschau = vorschau; EXT.mitLaden = mitLaden; EXT.pickFile = pickFile; EXT.zip = zip; EXT.herunterladen = (n, d) => herunterladen(n, d);
function mailModal(o) {
  const S = D.settings; const bcc = S.bccMich ? S.firma.email : '';
  const w = modal(`<h2>${esc(o.titel)}</h2>${o.info ? `<p class="hintbox">${o.info}</p>` : ''}
    <label class="fld"><span>An</span><input id="mTo" type="email" value="${esc(o.to || '')}" placeholder="E-Mail des Kunden"></label>
    ${bcc ? `<p class="small mut">Kopie (BCC) an ${esc(bcc)}</p>` : ''}
    <label class="fld"><span>Betreff</span><input id="mSub" value="${esc(o.subject)}"></label>
    <label class="fld"><span>Text</span><textarea id="mBody" rows="12">${esc(o.body)}</textarea></label>
    ${o.files && o.files.length ? `<div class="att">${o.files.map((f, i) => `<button class="chip" data-act="mAtt" data-i="${i}">📎 ${esc(f.name)}</button>`).join('')}</div>` : ''}
    <div class="row end">${o.verwerfen ? '<button class="btn ghost sm" data-act="mVerw">Entwurf verwerfen</button>' : ''}<button class="btn ghost" data-act="mCopy">Text kopieren</button>
    <a class="btn ghost" id="mMailto" href="#" target="_blank" rel="noopener">E-Mail-Programm öffnen</a><button class="btn grad" data-act="mManuell">Freigeben: als gesendet markieren</button></div>
    <p class="small mut">„E-Mail-Programm öffnen“ übernimmt Empfänger, Betreff und Text. Den PDF-Anhang oben antippen, speichern und in der Mail anhängen – danach hier als gesendet markieren.</p>`, { wide: true, nofocus: true });
  w._mail = o;
  const upd = () => { const a = $('#mMailto', w); if (a) a.href = `mailto:${encodeURIComponent($('#mTo', w).value)}?${bcc ? 'bcc=' + encodeURIComponent(bcc) + '&' : ''}subject=${encodeURIComponent($('#mSub', w).value)}&body=${encodeURIComponent($('#mBody', w).value)}`; };
  upd(); w.addEventListener('input', upd);
}
const mw = el => el.closest('.mwrap');
function mailPruefen(w) { const o = w._mail; if (!o.pruefen) return true; const r = o.pruefen(); if (r === false) { closeModal(); return false; } if (typeof r === 'object') { $('#mSub', w).value = r.subject; $('#mBody', w).value = r.body; return 'neu'; } return true; }
ACT.mAtt = el => { const f = mw(el)._mail.files[+el.dataset.i]; Store.open(f.rel, f.name); };
ACT.mCopy = async el => { const w = mw(el); try { await navigator.clipboard.writeText(`${$('#mSub', w).value}\n\n${$('#mBody', w).value}`); toast('Text kopiert.'); } catch (e) { toast('Kopieren nicht möglich.', 'err'); } };
ACT.mVerw = el => { const o = mw(el)._mail; closeModal(); o.verwerfen(); };
ACT.mManuell = el => { const w = mw(el), o = w._mail; const p = mailPruefen(w); if (!p || p === 'neu') return; const an = $('#mTo', w).value.trim() || 'Kunde'; closeModal(); o.onSent('manuell', an); toast('Als gesendet vermerkt.'); };

// Belege & Ausgaben
let pickCtx = {};
function pickFile(o) { pickCtx = o; const i = $('#fileIn'); i.accept = o.accept || 'application/pdf'; i.multiple = !!o.multiple; if (o.capture) i.setAttribute('capture', 'environment'); else i.removeAttribute('capture'); i.value = ''; i.click(); }
ACT.belegUpload = el => pickFile({ accept: 'application/pdf,.pdf,image/*,.heic,.heif', multiple: true, mode: 'beleg', gig: el.dataset.gig || '', anlage: !!el.dataset.anlage });
ACT.belegEdit = el => { const a = D.ausgaben.find(x => x.id === el.dataset.id); if (a) belegModal(a); };
ACT.belegManuell = () => { const a = neueAusgabe({ erkannt: { lieferant: true, datum: true, nummer: true, betrag: true } }); a.belegNr = nextNummer(D, 'B', a.belegDatum); D.ausgaben.push(a); save(); belegModal(a, false); };
ACT.belegOpen = () => { const a = CX.a; Store.open(a.datei, `${a.belegNr} ${dateiName(a.lieferant)}.pdf`); };
ACT.belegDel = async () => { const a = CX.a, nv = istRaten(a) ? a.raten.zahlungen.filter(z => z.von).length : 0; if (!(await frage('Beleg löschen?', `${esc(a.belegNr)} ${esc(a.lieferant)} über ${eur(a.betrag)} wird entfernt${a.anlageId ? ' – inklusive Eintrag im Anlagenverzeichnis' : ''}.${nv ? ` ${nv} verknüpfte Abbuchung${nv > 1 ? 'en werden' : ' wird'} wieder als eigene Ausgabe angelegt.` : ''}`, 'Löschen', { danger: true }))) return; D.ausgaben = D.ausgaben.filter(x => x !== a); if (nv) a.raten.zahlungen.forEach(rateZurueck); if (a.anlageId) D.anlagen = D.anlagen.filter(x => x.id !== a.anlageId); belegeNummerieren(D); save(); closeModal(); };
ACT.anlageToggle = async el => {
  const a = CX.a;
  if (el.checked) { CX.an = anlageAusBeleg(a); toast('Ins Anlagenverzeichnis übernommen – keine zweite Ausgabe.'); }
  else { if (!(await frage('Aus Anlagenverzeichnis entfernen?', 'Der Beleg wird wieder als normale Ausgabe geführt.', 'Entfernen'))) { el.checked = true; return; } D.anlagen = D.anlagen.filter(x => x.id !== a.anlageId); a.anlageId = ''; a.kategorie = 'Equipment & Zubehör'; CX.an = null; }
  save(); renderBelegForm();
};
ACT.anlArt = el => { CX.an.art = el.dataset.v; save(); renderAnlageLive(); };
ACT.anlageManuell = () => { const an = { id: uid(), belegId: '', bezeichnung: '', kategorie: katAnlagen()[0], kaufdatum: todayISO(), inbetrieb: todayISO(), kosten: 0, lieferant: '', seriennr: '', art: 'gwg', nd: 5, zahlDatum: '' }; D.anlagen.push(an); save(); anlageModal(an); };
ACT.anlageEdit = el => { const an = D.anlagen.find(x => x.id === el.dataset.id); if (an) anlageModal(an); };
ACT.anlageDel = async () => { const an = CX.an; if (!(await frage('Anlage entfernen?', 'Der Eintrag wird aus dem Anlagenverzeichnis entfernt. Ein verknüpfter Beleg bleibt als normale Ausgabe erhalten.', 'Entfernen', { danger: true }))) return; D.anlagen = D.anlagen.filter(x => x !== an); const a = D.ausgaben.find(x => x.id === an.belegId); if (a) { a.anlageId = ''; a.kategorie = 'Equipment & Zubehör'; } for (const p of D.privat) if (p.anlageId === an.id) p.anlageId = ''; save(); closeModal(); };
ACT.anlageAusBelegWahl = () => {
  const list = D.ausgaben.filter(a => !a.anlageId).sort((a, b) => (b.belegDatum || '').localeCompare(a.belegDatum || '')).slice(0, 40);
  modal(`<h2>Anlage aus Beleg übernehmen</h2><div class="row"><button class="btn grad" data-act="belegUpload" data-anlage="1">Neuen Beleg hochladen</button></div><h3>Oder vorhandenen Beleg wählen</h3>
  <div class="list">${list.length ? list.map(a => `<button class="lrow" data-act="anlWahl" data-id="${a.id}">${dateTile(a.belegDatum)}<div class="tx"><b>${esc(a.lieferant || 'Beleg')}</b><span>${esc(a.belegNr)} · ${esc(a.beschreibung || a.kategorie)}</span></div><div class="am">${money(a.betrag)}</div></button>`).join('') : '<p class="mut">Keine passenden Belege.</p>'}</div>`);
};
ACT.anlWahl = el => { const a = D.ausgaben.find(x => x.id === el.dataset.id); closeModal(); anlageAusBeleg(a); save(); belegModal(a); };

// Kunden
ACT.kundeNeu = () => { const k = neuerKunde(); save(); kundeModal(k); };
ACT.kundeEdit = el => { const k = D.kunden.find(x => x.id === el.dataset.id); if (k) kundeModal(k); };
ACT.kundeDel = () => { D.kunden = D.kunden.filter(x => x !== CX.kd); save(); closeModal(); };

// Export & Berichte
async function ausgabeDatei(name, data, open) {
  return Store.download(name, data);
}
ACT.jahresPdf = el => mitLaden(el, async () => { const y = UI.jahr; vorschau('Jahresbericht ' + y, await pdfJahresbericht(D, y), `Jahresbericht ${y}.pdf`); });
ACT.exportStb = el => mitLaden(el, async () => {
  const y = String(UI.jahr), files = [], J = jahrWerte(D, +y);
  const aus = D.ausgaben.filter(a => (a.belegDatum || '').startsWith(y) || (a.zahlDatum || '').startsWith(y) || ausZahlungen(a).some(z => z.datum.startsWith(y))).sort((a, b) => (a.belegNr || '').localeCompare(b.belegNr || ''));
  const belegDatei = a => a.datei ? `Belege/${a.belegNr} ${dateiName(a.lieferant)}.pdf` : '';
  const journal = [['Datum', 'Art', 'Beleg-/Rechnungsnr.', 'Partner', 'Beschreibung', 'Kategorie', 'Gig', 'Einnahme', 'Ausgabe', 'PDF-Datei']];
  for (const g of D.gigs) for (const z of g.zahlungen) if (z.datum.startsWith(y)) journal.push([fmtD(z.datum), z.betrag < 0 ? 'Rückzahlung an Kunde' : 'Einnahme', (g.rechnung && g.rechnung.nummer) || (g.angebot && g.angebot.nummer) || '', kundeVon(D, g).name, z.notiz || 'Zahlungseingang', 'Erlös DJ-Dienstleistung', `${artLabel(g.art)} ${fmtD(g.datum)}`, eurPlain(z.betrag), '', g.rechnung && g.rechnung.datei ? `Rechnungen/${g.rechnung.nummer}.pdf` : '']);
  for (const g of D.gigs) for (const t of g.trinkgeld || []) if (t.datum.startsWith(y)) journal.push([fmtD(t.datum), 'Einnahme', (g.rechnung && g.rechnung.nummer) || '', kundeVon(D, g).name, 'Trinkgeld' + (t.art === 'bar' ? ' (bar)' : ''), 'Trinkgeld', `${artLabel(g.art)} ${fmtD(g.datum)}`, eurPlain(t.betrag), '', '']);
  for (const v of D.vermietungen || []) for (const z of v.zahlungen || []) if (z.datum.startsWith(y)) journal.push([fmtD(z.datum), z.betrag < 0 ? 'Rückzahlung an Mieter' : 'Einnahme', v.nummer || '', v.kunde || '', (z.notiz || 'Mietzahlung') + (v.geraeteText ? ' – ' + v.geraeteText : ''), 'Erlös Vermietung', 'Vermietung', eurPlain(z.betrag), '', '']);
  const rateDatei = (a, z) => z.datei ? `Belege/${a.belegNr} Rate ${z.rate} ${dateiName((z.von && z.von.lieferant) || a.lieferant)}.pdf` : '';
  for (const a of aus) for (const z of ausZahlungen(a)) if (z.datum.startsWith(y)) { const g = a.gigId && gigById(a.gigId); journal.push([fmtD(z.datum), (a.typ === 'gutschrift' ? 'Gutschrift Lieferant' : a.anlageId ? 'Ausgabe (Anlage)' : 'Ausgabe') + (z.rate ? ` – ${RATEN_TEXT(a, z)}` : ''), a.belegNr, a.lieferant, a.beschreibung, a.kategorie, g ? `${artLabel(g.art)} ${fmtD(g.datum)}` : 'Allgemein', '', eurPlain(z.betrag), rateDatei(a, z) || belegDatei(a)]); }
  journal.splice(1, journal.length - 1, ...journal.slice(1).sort((p, q) => p[0].split('.').reverse().join('').localeCompare(q[0].split('.').reverse().join(''))));
  files.push({ name: `Journal ${y}.csv`, data: csv(journal) });
  files.push({ name: `Ausgaben ${y}.csv`, data: csv([['Belegnr.', 'Art', 'Belegdatum', 'Lieferant', 'Rechnungs-/Gutschriftnr.', 'Beschreibung', 'Kategorie', 'Zuordnung', 'Betrag brutto', 'Status', 'Zahlungsdatum', 'Zahlungsart', `Bezahlt bis 31.12.${y}`, `Restschuld 31.12.${y}`, 'Anlage', 'PDF-Datei'], ...aus.map(a => { const g = a.gigId && gigById(a.gigId), bz = ausBezahlt(a, `${y}-12-31`); return [a.belegNr, a.typ === 'gutschrift' ? 'Gutschrift' + (a.bezugId ? ' zu ' + ((D.ausgaben.find(x => x.id === a.bezugId) || {}).belegNr || '') : '') : 'Rechnung', fmtD(a.belegDatum), a.lieferant, a.nummer, a.beschreibung, a.kategorie, g ? `Gig ${fmtD(g.datum)} ${gigTitel(g)}` : 'Allgemein', eurPlain(a.betrag), istRaten(a) ? (ratenPlan(a).fertig ? 'abbezahlt' : 'Ratenzahlung läuft') : a.status, a.zahlDatum ? fmtD(a.zahlDatum) : '', istRaten(a) ? `Raten (${ausZahlungen(a).length}/${a.raten.anzahl})` : 'Einmalzahlung', eurPlain(bz), eurPlain(a.betrag - bz), a.anlageId ? 'ja' : '', belegDatei(a)]; })]) });
  files.push({ name: `Rechnungen ${y}.csv`, data: csv([['Rechnungsnr.', 'Rechnungsdatum', 'Leistungsdatum', 'Kunde', 'Veranstaltung', 'Rechnungsbetrag', 'davon Skonto', 'Gutschriften', 'bezahlt (netto)', 'offen', 'PDF-Datei'], ...D.gigs.filter(g => g.rechnung && g.rechnung.status === 'freigegeben' && g.rechnung.datum.startsWith(y)).map(g => { const r = g.rechnung, cc = gigCalc(g, D.settings); return [r.nummer, fmtD(r.datum), fmtD(g.datum), kundeVon(D, g).name, artLabel(g.art), eurPlain(r.snap.total), eurPlain(r.snap.skonto), eurPlain(cc.gutschrift || 0), eurPlain(cc.bezahlt), eurPlain(cc.offen), `Rechnungen/${r.nummer}.pdf`]; })]) });
  const gus = D.gigs.flatMap(g => (g.gutschriften || []).filter(x => x.datum.startsWith(y)).map(x => ({ g, x })));
  if (gus.length) files.push({ name: `Gutschriften ${y}.csv`, data: csv([['Gutschriftnr.', 'Datum', 'Zu Rechnung', 'Kunde', 'Art', 'Grund', 'Betrag', 'PDF-Datei'], ...gus.map(({ g, x }) => [x.nummer, fmtD(x.datum), g.rechnung.nummer, kundeVon(D, g).name, x.art === 'storno' ? 'Storno' : 'Teilgutschrift', x.grund, eurPlain(x.total), `Rechnungen/${x.nummer}.pdf`])]) });
  files.push({ name: `Anlagenverzeichnis ${y}.csv`, data: csv([['Bezeichnung', 'Kategorie', 'Kaufdatum', 'In Betrieb', 'Lieferant', 'Seriennr.', 'Anschaffungskosten', 'Art', 'Nutzungsdauer', `AfA ${y}`, `Restwert 31.12.${y}`, 'Belegnr.'], ...D.anlagen.map(a => [a.bezeichnung, a.kategorie, fmtD(a.kaufdatum), fmtD(a.inbetrieb), a.lieferant, a.seriennr, eurPlain(a.kosten), a.art === 'gwg' ? 'GWG' : 'AfA linear', a.art === 'gwg' ? '' : a.nd, eurPlain(afaJahr(a, y)), eurPlain(restwertEnde(a, y)), (D.ausgaben.find(x => x.id === a.belegId) || {}).belegNr || ''])]) });
  const pDatei = p => p.datei ? `Privat/${p.datum} ${p.art === 'einlage' ? 'Einlage' : 'Entnahme'} ${p.id.slice(-4)}.pdf` : '';
  files.push({ name: `Privateinlagen und -entnahmen ${y}.csv`, data: csv([['Datum', 'Art', 'Form', 'Zahlungsweg', 'Beschreibung', 'Betrag / Teilwert', 'Anlage', 'Restbuchwert', 'Gewinnwirkung', 'PDF-Datei'], ...J.privat.slice().sort((a, b) => a.datum.localeCompare(b.datum)).map(p => { const an = p.anlageId && D.anlagen.find(x => x.id === p.anlageId); const rbw = an && p.art === 'entnahme' ? restbuchwertBei(an) : null; return [fmtD(p.datum), p.art === 'einlage' ? 'Privateinlage' : 'Privatentnahme', p.form === 'sache' ? 'Sachwert (Teilwert)' : 'Geld', p.form === 'geld' ? (p.weg === 'bar' ? 'bar' : 'Bank') : '', p.beschreibung, eurPlain(p.betrag), an ? an.bezeichnung : '', rbw != null ? eurPlain(rbw) : '', p.form === 'geld' ? 'keine' : p.art === 'entnahme' ? eurPlain(p.betrag - (rbw || 0)) : 'Anlage/AfA', pDatei(p)]; })]) });
  const gel = (D.geloescht || []).filter(x => String(x.nummer).includes(`-${y}-`)); if (gel.length) files.push({ name: `Geloeschte Nummern ${y}.csv`, data: csv([['Nummer', 'Art', 'Datum', 'Kunde', 'Betrag', 'Gelöscht am', 'Grund', 'Nummer', 'Archiv-PDF'], ...gel.map(x => [x.nummer, x.typ, fmtD(x.datum), x.kunde, eurPlain(x.betrag), fmtD(x.geloescht), x.grund, x.frei ? 'wieder frei (neu vergeben)' : 'Lücke', x.archiv])]) });
  for (const p of J.privat) if (p.art === 'entnahme' && p.form === 'sache') journal.push([fmtD(p.datum), 'Sachentnahme (Teilwert)', '', 'Privat', p.beschreibung, 'Entnahme', '', eurPlain(p.betrag), '', pDatei(p)]);
  for (const an of D.anlagen) { const ab = abgangJahr(an, y); if (ab) journal.push([fmtD(an.entnahme.datum), 'Restbuchwert Abgang', '', 'Privat', an.bezeichnung, 'Anlagenabgang', '', '', eurPlain(ab), '']); }
  files[0] = { name: `Journal ${y}.csv`, data: csv([journal[0], ...journal.slice(1).sort((p, q) => p[0].split('.').reverse().join('').localeCompare(q[0].split('.').reverse().join('')))]) };
  files.push({ name: `Kassabuch ${y}.csv`, data: kassaCsv(y) });
  try { files.push({ name: `Kassabuch ${y}.pdf`, data: await pdfKassabuch(D, +y) }); } catch (e) { console.warn(e); }
  files.push({ name: `Zusammenfassung ${y}.csv`, data: csv([['Position', 'Betrag'], ['Geldeingänge', eurPlain(J.ein)], ['Sachentnahmen (Teilwert)', eurPlain(J.entnSache)], ['Einnahmen gesamt', eurPlain(J.einEA)], ['Laufende Ausgaben', eurPlain(J.ausLaufend)], ['GWG', eurPlain(J.gwg)], ['AfA', eurPlain(J.afa)], ['Restbuchwert Anlagenabgänge', eurPlain(J.abgang)], ['Überschuss', eurPlain(J.ueberschuss)], ['', ''], ...J.kategorien.map(k => ['Ausgaben: ' + k.kat, eurPlain(k.summe)]), ['', ''], ['Privateinlagen Geld', eurPlain(J.einlGeld)], ['Privatentnahmen Geld', eurPlain(J.entnGeld)], ['Sacheinlagen (Teilwert)', eurPlain(J.einlSache)]]) });
  for (const p of J.privat) if (p.datei) { const b = await Store.getFile(p.datei); if (b) files.push({ name: pDatei(p), data: b }); }
  for (const a of aus) if (a.datei) { const b = await Store.getFile(a.datei); if (b) files.push({ name: belegDatei(a), data: b }); }
  for (const a of aus) for (const z of ausZahlungen(a)) if (z.datei && z.datum.startsWith(y)) { const b = await Store.getFile(z.datei); if (b) files.push({ name: rateDatei(a, z), data: b }); }
  try { for (const f of await jahresabschlussDateien(+y, 'Jahresabschluss/')) files.push(f); } catch (e) { console.warn('Jahresabschluss', e); }
  for (const g of D.gigs) if (g.rechnung && g.rechnung.datei && g.rechnung.datum.startsWith(y)) { const b = await Store.getFile(g.rechnung.datei); if (b) files.push({ name: `Rechnungen/${g.rechnung.nummer}.pdf`, data: b }); }
  for (const { x } of gus) if (x.datei) { const b = await Store.getFile(x.datei); if (b) files.push({ name: `Rechnungen/${x.nummer}.pdf`, data: b }); }
  try { files.push({ name: `Jahresbericht ${y}.pdf`, data: await pdfJahresbericht(D, +y) }); } catch (e) { console.warn(e); }
  D.settings.belegeFix = Object.assign(D.settings.belegeFix || {}, { [y]: true }); save();
  await Store.download(`Steuerberatung ${y}.zip`, zip(files.map(f => ({ name: `Steuerberatung ${y}/${f.name}`, data: f.data }))));
});
ACT.backupExport = el => mitLaden(el, async () => {
  const dateien = {}; for (const rel of await Store.listFiles()) { const b = await Store.getFile(rel); if (b) dateien[rel] = b64.enc(b); }
  await ausgabeDatei(`DJ RaphX Sicherung ${todayISO()}.json`, JSON.stringify({ app: 'djraphx-buchhaltung', erstellt: nowTS(), daten: D, dateien }), false);
});
async function backupEinspielen(file) {
  let j; try { j = JSON.parse(await file.text()); } catch (e) { return toast('Keine gültige Sicherung.', 'err'); }
  if (j.app !== 'djraphx-buchhaltung' || !j.daten) return toast('Keine DJ-RaphX-Sicherung.', 'err');
  if (!(await frage('Sicherung einspielen?', `Sicherung vom ${esc(j.erstellt)} mit ${j.daten.gigs.length} Gigs und ${j.daten.ausgaben.length} Belegen. Die aktuellen Daten werden ersetzt.`, 'Einspielen', { danger: true }))) return;
  const liste = Object.entries(j.dateien || {}); let n = 0, fehler = 0;
  for (const [rel, s] of liste) { setSave('busy', ''); const e = $('#saveState'); if (e) e.textContent = `PDFs ${++n}/${liste.length} …`; try { await Store.putFile(rel, b64.dec(s)); } catch (err) { fehler++; console.warn(rel, err); } }
  if (fehler) toast(`${fehler} PDF-Datei(en) konnten nicht hochgeladen werden (zu groß?).`, 'err');
  setzeD(migrate(j.daten)); await save(true); render(); toast('Sicherung eingespielt.');
}
ACT.pruefbeispiel = () => {
  const k = neuerKunde(); Object.assign(k, { name: 'Anna & Markus Beispiel', email: 'anna.beispiel@example.com', telefon: '+43 660 0000000', strasse: 'Musterweg 5', plz: '9500', ort: 'Villach' });
  const g = newGig(k.id); Object.assign(g, { art: 'hochzeit', kanal: 'Instagram', datum: addDays(todayISO(), 45), beginn: '18:00', ende: '23:00', stunden: 5, km: 60, technik: true, notizen: 'Prüfbeispiel – kann gelöscht werden.', location: { name: 'Seehotel Beispiel', adresse: 'Seestraße 1, 9220 Velden' } });
  g.show = { aktiv: true, status: 'angebot', lieferant: 'Showtechnik Muster GmbH', beschreibung: 'Lichtanlage, Bühne & Funkmikrofone', einkauf: 450 };
  g.verlauf = [{ ts: nowTS(), text: 'Prüfbeispiel angelegt' }]; D.gigs.push(g); save(); go('gig-' + g.id);
};

// --- Start ---
function migrate(d) {
  const def = defaultData(); d = Object.assign(def, d); d.settings = Object.assign(defaultData().settings, d.settings);
  d.settings.firma = Object.assign(defaultData().settings.firma, d.settings.firma); d.settings.nummern = Object.assign({ AN: {}, RE: {}, B: {}, GU: {} }, d.settings.nummern);
  for (const g of d.gigs) for (const z of g.zahlungen || []) if (!z.art) z.art = /\bbar\b/i.test(z.notiz || '') ? 'bar' : 'bank';
  d.kassa = d.kassa || []; d.geloescht = d.geloescht || []; if (d.settings.earNotiz == null) d.settings.earNotiz = EAR_NOTIZ_STANDARD;
  for (const k of d.kunden) if (!k.nr) k.nr = String(naechsteKundenNr(d));
  for (const g of d.gigs) { const n = newGig(); for (const k of Object.keys(n)) if (g[k] === undefined) g[k] = n[k]; g.show = Object.assign(n.show, g.show); g.verl = Object.assign(n.verl, g.verl); }
  return d;
}
async function datenLaden() {
  let d;
  try { d = await Store.load(); }
  catch (e) {
    // Wichtig: bei einem Ladefehler NIE mit leeren Daten weitermachen – das würde den Server-Stand überschreiben.
    setSave('err', e.message);
    return startScreen(e.code === 'login'
      ? `<h1>Abgemeldet</h1><p>Bitte neu anmelden.</p><div class="row"><a class="btn grad" href="/admin/login">Zum Login</a></div>`
      : `<h1>Daten nicht erreichbar</h1><p>${esc(e.message)}</p><div class="row"><button class="btn grad" data-act="neuLaden">Erneut versuchen</button></div>`);
  }
  setzeD(migrate(d || defaultData())); if (!d) await save(true);
  setSave('ok'); document.body.classList.add('ready'); render(); aktionAusLink(); window.dispatchEvent(new Event('bh-geladen'));
}
// Schnellaktionen aus dem Admin: /admin?aktion=… oder Ereignis „bh-aktion“ (nur diese festen Aktionen)
const AKTIONEN = {
  neueAnfrage: () => ACT.neueAnfrage({ dataset: {} }),
  kundeNeu: () => ACT.kundeNeu(),
  nurRechnung: () => ACT.nurRechnungNeu(),
  ausgabe: () => { go('belege'); ACT.belegManuell(); },
  sperre: () => ACT.terminNeu && ACT.terminNeu({ dataset: { typ: 'sperre', d: todayISO() } }),
  offen: () => { UI.gigFilter = 'offen'; go('gigs'); },
  kommend: () => { UI.gigFilter = 'kommend'; go('gigs'); },
  vergangen: () => { UI.gigFilter = 'vergangen'; go('gigs'); },
  alle: () => { UI.gigFilter = 'alle'; go('gigs'); },
  suche: () => { if (!$('#suchFeld')) ACT.suche(); },
  assistent: () => ACT.assistent && ACT.assistent(),
  beleg: () => { go('belege'); ACT.belegUpload({ dataset: {} }); },
  einnahmen: () => { const n = new Date(); go('auswertung'); drill('mon-ein', String(n.getFullYear()), String(n.getMonth() + 1)); },
};
function fuehreAktion(a) { if (AKTIONEN[a]) setTimeout(AKTIONEN[a], 0); }
function aktionAusLink() {
  const a = new URLSearchParams(location.search).get('aktion'); if (!a) return;
  history.replaceState(null, '', location.pathname + location.hash);
  fuehreAktion(a);
}
ACT.neuLaden = () => start();
async function start() {
  $('#main').innerHTML = '<div class="loading"><div class="eq"><i></i><i></i><i></i><i></i><i></i></div><p>DJ RaphX Buchhaltung wird geladen …</p></div>';
  await datenLaden();
}
function startScreen(html) { $('#main').innerHTML = `<section class="startcard card">${html}</section>`; }

ACT.artNeu = () => artNeuModal(null);
ACT.artSave = el => {
  const na = CX.na, label = (na.label || '').trim(); if (!label) return toast('Bitte eine Bezeichnung eingeben.', 'err');
  let art = artenListe().find(x => x.label.toLowerCase() === label.toLowerCase());
  if (!art) { art = { id: 'eigen-' + uid(), label, tarif: na.tarif }; (D.settings.arten = D.settings.arten || []).push(art); toast(`„${label}“ hinzugefügt.`); }
  else toast(`„${art.label}“ gibt es schon – ausgewählt.`);
  const g = el.dataset.gig && gigById(el.dataset.gig);
  if (g) { g.art = art.id; log(g, 'Veranstaltungsart: ' + art.label); }
  save(); closeModal();
  if (g) renderGig(true); else if (location.hash === '#einstellungen') { const k = $('#artenCard'); if (k) k.innerHTML = artenKarte(); }
};
ACT.artDel = el => { D.settings.arten.splice(+el.dataset.i, 1); save(); const k = $('#artenCard'); if (k) k.innerHTML = artenKarte(); };

ACT.katNeu = el => katNeuModal(null, null, el.dataset.typ);
ACT.katUm = el => { const typ = el.dataset.typ; katNeuModal(null, null, typ, D.settings[typ][+el.dataset.i]); };
ACT.katDel = el => { const typ = el.dataset.typ; D.settings[typ].splice(+el.dataset.i, 1); save(); const k = $('#katCard'); if (k) k.innerHTML = katKarte(); };
ACT.katSave = el => {
  const w = el.closest('.mwrap'), { path, sel, typ, alt } = w._kat; const label = (CX.nk.label || '').trim().replace(/\s+/g, ' ');
  if (!label) return toast('Bitte eine Bezeichnung eingeben.', 'err');
  const liste = D.settings[typ] = D.settings[typ] || []; const alle = typ === 'katAnlagen' ? katAnlagen() : katAusgaben();
  const vorhanden = alle.find(k => k.toLowerCase() === label.toLowerCase());
  if (alt) {
    if (vorhanden && vorhanden !== alt) return toast(`„${vorhanden}“ gibt es schon.`, 'err');
    liste[liste.indexOf(alt)] = label; let n = 0;
    for (const x of (typ === 'katAnlagen' ? D.anlagen : D.ausgaben)) if (x.kategorie === alt) { x.kategorie = label; n++; }
    toast(`Umbenannt${n ? ` – ${n} Einträge angepasst` : ''}.`);
  } else if (!vorhanden) { liste.push(label); toast(`Kategorie „${label}“ angelegt.`); }
  const neu = vorhanden && !alt ? vorhanden : label;
  save(); closeModal();
  if (path) { setPath(path, neu); const s = sel && document.body.contains(sel) ? sel : document.getElementById('f_' + path.replace(/\W/g, '_')); if (s) { if (![...s.options].some(o => o.value === neu)) { const o = document.createElement('option'); o.value = o.textContent = neu; s.insertBefore(o, s.querySelector('option[value="__neu"]')); } s.value = neu; } save(); }
  const k = $('#katCard'); if (k) k.innerHTML = katKarte();
};
ACT.katDrill = el => { const y = +el.dataset.y, k = el.dataset.k; const e = jahrWerte(D, y).kategorien.find(x => x.kat === k); modal(`<h2>${esc(k)} ${y}</h2><p class="small mut">${e ? e.list.length : 0} bezahlte Belege · ${eur(e ? e.summe : 0)}</p><div class="list">${(e ? e.list : []).sort((a, b) => (b.zahlDatum || '').localeCompare(a.zahlDatum || '')).map(a => `<button class="lrow" data-act="belegEdit" data-id="${a.id}">${dateTile(a.zahlDatum || a.belegDatum)}<div class="tx"><b>${esc(a.lieferant)}</b><span>${esc(a.belegNr)} · ${esc(a.beschreibung || '')}</span></div><div class="am">${money(a.betrag)}</div></button>`).join('')}</div>`); };

ACT.preise = () => preisModal(CX.g);
ACT.preiseReset = () => { const g = CX.g; g.preise = {}; CX.pr = g.preise; save(); closeModal(); renderGigLive(); preisModal(g); };
ACT.reBearb = () => reModal(CX.g);
ACT.reExtraAdd = () => { CX.re.extra.push({ text: '', menge: 1, einheit: 'Stk.', preis: 0 }); save(); renderReExtra(); renderReSumme(); };
ACT.reExtraDel = el => { CX.re.extra.splice(+el.dataset.i, 1); save(); renderReExtra(); renderReSumme(); };
ACT.reReset = () => { const g = CX.g; g.rechnung.anp = {}; g.rechnung.extra = []; save(); closeModal(); renderGigLive(); reModal(g); };

// Gutschrift
ACT.guNeu = () => guModal(CX.g);
ACT.guArt = el => { CX.gu.art = el.dataset.v; if (el.dataset.v === 'teil') CX.gu.pos = [{ text: '', betrag: 0 }]; renderGuForm(); };
ACT.guGrund = el => { CX.gu.grund = el.dataset.t; $('#f_gu_grund').value = el.dataset.t; };
ACT.guPosAdd = () => { CX.gu.pos.push({ text: '', betrag: 0 }); renderGuForm(); };
ACT.guPosDel = el => { CX.gu.pos.splice(+el.dataset.i, 1); renderGuForm(); };
function guEntwurf() { const gu = CX.gu; return { id: uid(), nummer: '', art: gu.art, datum: /^\d{4}-\d{2}-\d{2}$/.test(gu.datum || '') ? gu.datum : todayISO(), grund: gu.grund.trim(), pos: gu.pos.filter(p => (p.text || '').trim() && p.betrag > 0).map(p => ({ text: p.text.trim(), betrag: p.betrag })), total: guTotal(), gesendet: [] }; }
function guPruefen(e) { if (!e.pos.length || e.total <= 0) { toast('Bitte mindestens eine Position mit Bezeichnung und Betrag eintragen.', 'err'); return false; } if (e.total > CX.gu.rest) { toast(`Höchstens ${eur(CX.gu.rest)} gutschreibbar.`, 'err'); return false; } return true; }
ACT.guPdf = el => mitLaden(el, async () => { const e = guEntwurf(); if (!guPruefen(e)) return; vorschau('Gutschrift (Entwurf)', await briefGutschrift(D, CX.g, e), 'Gutschrift Entwurf.pdf'); });
ACT.guFrei = async el => {
  const g = CX.g, e = guEntwurf(); if (!guPruefen(e)) return;
  const alt = CX.gu.editId ? (g.gutschriften || []).find(x => x.id === CX.gu.editId) : null;
  if (alt) { e.id = alt.id; e.nummer = alt.nummer; e.gesendet = alt.gesendet || []; e.fassungen = alt.fassungen || []; }
  const y = e.datum.slice(0, 4), nr = alt ? alt.nummer : `GU-${y}-${String((D.settings.nummern.GU[y] || 0) + 1).padStart(3, '0')}`;
  const re = g.rechnung, spaeter = alt ? null : D.gigs.flatMap(x => x.gutschriften || []).filter(x => x.nummer && x.nummer.startsWith(`GU-${y}-`) && x.datum > e.datum).sort((p, q) => q.datum.localeCompare(p.datum))[0];
  const hinw = `${e.datum !== todayISO() ? `<br><br>Gutschriftdatum: <b>${fmtD(e.datum)}</b>${!alt && y !== String(new Date().getFullYear()) ? ` – Nummer aus dem Nummernkreis ${y}` : ''}.` : ''}${e.datum < re.datum ? `<br><b>Achtung:</b> Das Datum liegt vor dem Rechnungsdatum (${fmtD(re.datum)}).` : ''}${e.datum > todayISO() ? '<br><b>Achtung:</b> Das Datum liegt in der Zukunft.' : ''}${spaeter ? `<br><b>Hinweis:</b> ${esc(spaeter.nummer)} hat schon ein späteres Datum (${fmtD(spaeter.datum)}) – Nummern und Daten sind dann nicht in derselben Reihenfolge.` : ''}${D.settings.belegeFix && D.settings.belegeFix[y] ? `<br><b>Hinweis:</b> Das Jahr ${y} wurde schon für die Steuerberatung exportiert.` : ''}`;
  const text = alt ? `Die geänderte Gutschrift über <b>${eur(e.total)}</b> behält die Nummer <b>${nr}</b> und ersetzt die bisherige Fassung (${eur(alt.total)}). Das alte PDF wird archiviert.${(alt.gesendet || []).length ? ' Die alte Fassung wurde schon gesendet – schick die neue danach erneut.' : ''}` : `Die Gutschrift über <b>${eur(e.total)}</b> erhält die fortlaufende Nummer <b>${nr}</b>, wird als PDF gespeichert und ist danach unveränderlich.`;
  if (!(await frage(alt ? 'Geänderte Gutschrift freigeben?' : 'Gutschrift freigeben?', text + hinw, 'Freigeben'))) return;
  await mitLaden(el, async () => {
    if (alt) { const ar = await dokArchiv2(alt.datei, `${alt.nummer} (Fassung ${alt.datum})`); e.fassungen = [...e.fassungen, { datum: alt.datum, total: alt.total, archiv: ar || '', ersetzt: todayISO() }]; }
    else e.nummer = nextNummer(D, 'GU', e.datum);
    e.datei = await Store.putFile(`dokumente/${e.nummer}.pdf`, await briefGutschrift(D, g, e));
    g.gutschriften = g.gutschriften || [];
    if (alt) g.gutschriften[g.gutschriften.indexOf(alt)] = e; else g.gutschriften.push(e);
    log(g, alt ? `Gutschrift ${e.nummer} nachträglich geändert: ${eur(alt.total)} → ${eur(e.total)}` : `Gutschrift ${e.nummer} über ${eur(e.total)} freigegeben${e.grund ? ' (' + e.grund + ')' : ''}`);
    save(true); closeModal(); renderGig(true); setTimeout(() => ACT.guSenden({ dataset: { id: e.id } }), 150);
  });
};
ACT.guOpen = el => { const x = CX.g.gutschriften.find(y => y.id === el.dataset.id); Store.open(x.datei, x.nummer + '.pdf'); };
ACT.guSenden = el => {
  const g = CX.g, x = g.gutschriften.find(y => y.id === el.dataset.id), k = kundeVon(D, g), S = D.settings, c = gigCalc(g, S);
  mailModal({
    titel: 'Gutschrift senden', to: k.email, ...gutschriftMail(g, x), 
    files: [{ rel: x.datei, name: x.nummer + '.pdf' }],
    onSent: (kanal, an) => { (x.gesendet = x.gesendet || []).push({ datum: todayISO(), an, kanal }); log(g, `Gutschrift ${x.nummer} gesendet an ${an}`); save(); renderGig(true); }
  });
};
ACT.rueckzahlung = () => {
  const g = CX.g, c = gigCalc(g, D.settings), last = (g.gutschriften || []).slice(-1)[0];
  CX.z = { datum: todayISO(), betrag: Math.max(0, -c.offen), notiz: 'Rückzahlung Guthaben' + (last ? ' ' + last.nummer : ''), rueck: true, art: 'bank' };
  modal(`<h2>Rückzahlung erfassen</h2><p class="mut small">${esc(gigTitel(g))} · Guthaben ${eur(-c.offen)}. Erfasse hier die Überweisung an die Kundin oder den Kunden.</p>
    <div class="seg" style="margin-bottom:12px" id="zArt">${zArtBtns()}</div>
    <div class="f2">${fld('Datum der Rückzahlung', 'z.datum', { type: 'date' })}${fld('Betrag', 'z.betrag', { t: 'cent', pre: '€' })}</div>${fld('Notiz', 'z.notiz')}
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="rueckSave">Rückzahlung speichern</button></div>`);
};
ACT.rueckSave = () => {
  const g = CX.g, z = CX.z, c = gigCalc(g, D.settings); if (!z.datum || !(z.betrag > 0)) return toast('Datum und Betrag angeben.', 'err');
  if (z.betrag > -c.offen) return toast(`Höchstens ${eur(-c.offen)} – so hoch ist das Guthaben.`, 'err');
  g.zahlungen.push({ id: uid(), datum: z.datum, betrag: -z.betrag, notiz: z.notiz, art: z.art || 'bank', erfasst: nowTS() });
  log(g, `Rückzahlung ${eur(z.betrag)} vom ${fmtD(z.datum)} erfasst`); save(); closeModal(); toast('Rückzahlung erfasst.'); renderGig(true);
};

// Nur Rechnung (ohne Angebot)
function nurRechnungAn(g) { g.angebot = { nummer: '', status: 'direkt', datum: todayISO(), gesendet: [] }; if (!g.rechnung) g.rechnung = { status: 'entwurf', created: nowTS(), gesendet: [] }; if (!g.verl.bestaetigt) g.verl = { minuten: +g.verl.minuten || 0, bestaetigt: true, datum: todayISO() }; log(g, 'Nur Rechnung – ohne Angebot'); }
ACT.nurRechnung = () => { const g = CX.g; nurRechnungAn(g); save(); renderGig(true); setTimeout(() => scrollSec('rechnung'), 60); };
ACT.nurRechnungNeu = () => { const k = neuerKunde(); const g = newGig(k.id); Object.assign(g, { art: 'club', datum: todayISO(), stunden: 4, beginn: '22:00', ende: '02:00', technik: false }); g.verlauf = [{ ts: nowTS(), text: 'Angelegt als „Nur Rechnung“' }]; nurRechnungAn(g); D.gigs.push(g); save(); sessionStorage_set('sec', 'eckdaten'); go('gig-' + g.id); toast('Trag Kunde, Datum und Leistungen ein – die Rechnung rechnet live mit.'); };
ACT.angebotStatt = async () => { const g = CX.g; if (!(await frage('Doch mit Angebot arbeiten?', 'Der Rechnungsentwurf wird verworfen; du kannst dann ein Angebot erstellen und unterschreiben lassen.', 'Ja, mit Angebot'))) return; g.angebot = null; g.rechnung = null; log(g, 'Auf Angebot umgestellt'); save(); renderGig(true); };
ACT.rePosWeg = el => { const r = CX.re, k = el.dataset.k; r.anp[k] = Object.assign(r.anp[k] || {}, { weg: true }); save(); renderRePos(); renderReSumme(); };
ACT.rePosZurueck = el => { const r = CX.re, k = el.dataset.k; if (r.anp[k]) delete r.anp[k].weg; save(); renderRePos(); renderReSumme(); };

// Gutschrift vom Lieferanten
ACT.lieferantGutschrift = () => { const a = neueAusgabe({ typ: 'gutschrift', erkannt: { lieferant: true, datum: true, nummer: true, betrag: true } }); a.belegNr = nextNummer(D, 'B', a.belegDatum); D.ausgaben.push(a); save(); belegModal(a, false); };
ACT.aTyp = el => { const a = CX.a, v = el.dataset.v; if ((a.typ || 'rechnung') === v) return; a.typ = v === 'gutschrift' ? 'gutschrift' : ''; a.betrag = v === 'gutschrift' ? -Math.abs(a.betrag) : Math.abs(a.betrag); if (v !== 'gutschrift') a.bezugId = ''; save(); renderBelegForm(); };

ACT.lfListe = () => { CX.lNeu = false; const a = CX.a; if (a.lieferant && !lieferantenListe(D).some(l => l.name === a.lieferant)) { const l = lieferantFinden(D, a.lieferant, a); a.lieferant = l ? l.name : ''; } renderBelegForm(); };
ACT.belegFixLoesen = async el => { const y = el.dataset.y; if (!(await frage(`Belege ${y} neu nummerieren?`, `Die Belegnummern ${y} wurden beim Export für die Steuerberatung fixiert. Wenn du neu nummerierst, passen frühere Exporte nicht mehr zu den Nummern – exportiere danach erneut.`, 'Neu nummerieren'))) return; delete D.settings.belegeFix[y]; const r = belegeNummerieren(D); save(); render(); toast(`${r.geaendert.length} Belegnummern nach Datum geordnet.`); };

// --- Ratenzahlung ---
function rateAusAusgabe(x) { return { id: uid(), datum: x.status === 'bezahlt' && x.zahlDatum ? x.zahlDatum : x.belegDatum, betrag: x.betrag, weg: x.status === 'bezahlt' ? (x.weg || 'bank') : 'bank', datei: x.datei || '', von: JSON.parse(JSON.stringify(x)) }; }
function rateZurueck(z) { if (!z.von) return false; const x = Object.assign({}, z.von); if (!D.ausgaben.some(y => y.id === x.id)) D.ausgaben.push(x); return true; }
function ratenFertig(a) { syncRaten(a); if (a.anlageId) syncAnlage(a); }
ACT.aZahlart = async el => {
  const a = CX.a, v = el.dataset.v; if ((istRaten(a) ? 'raten' : 'einmal') === v) return;
  if (v === 'raten') {
    if (a.status === 'bezahlt' && a.zahlDatum && !(await frage('Auf Ratenzahlung umstellen?', `Der Beleg ist als „bezahlt am ${fmtD(a.zahlDatum)}“ eingetragen. Diese Einmalzahlung wird entfernt – du erfasst stattdessen die einzelnen Raten.`, 'Umstellen'))) return;
    a.raten = Object.assign({ anzahl: 6, start: a.belegDatum || todayISO(), zahlungen: [] }, a.raten || {}, { aktiv: true });
    a.status = 'offen'; a.zahlDatum = '';
  } else {
    const zs = a.raten.zahlungen || [], nv = zs.filter(z => z.von).length;
    if (zs.length && !(await frage('Ratenzahlung beenden?', `${zs.length} erfasste Rate${zs.length > 1 ? 'n' : ''} über ${eur(ausBezahlt(a))} ${zs.length > 1 ? 'werden' : 'wird'} entfernt.${nv ? ` ${nv} verknüpfte Abbuchung${nv > 1 ? 'en werden' : ' wird'} wieder als eigene Ausgabe angelegt.` : ''} Der Beleg steht danach auf „offen“.`, 'Auf Einmalzahlung', { danger: true }))) return;
    zs.forEach(rateZurueck); a.raten = { ...a.raten, aktiv: false, zahlungen: [] }; a.status = 'offen'; a.zahlDatum = ''; belegeNummerieren(D);
  }
  ratenFertig(a); save(); renderBelegForm();
};
ACT.rateNeu = () => {
  const a = CX.a, rp = ratenPlan(a), n = rp.naechste, h = todayISO();
  if (!n && a.betrag > 0) return toast('Der Kaufpreis ist schon vollständig bezahlt.');
  a.raten.zahlungen.push({ id: uid(), datum: n && n.faellig <= h ? n.faellig : h, betrag: n ? n.offen : 0, weg: 'bank' });
  ratenFertig(a); save(); renderBelegForm();
  const r = ratenPlan(a); toast(r.fertig ? 'Letzte Rate erfasst – vollständig abbezahlt.' : `Rate erfasst · Restschuld ${eur(r.rest)}`);
};
ACT.rateDel = el => {
  const a = CX.a, i = +el.dataset.i, z = a.raten.zahlungen[i]; if (!z) return;
  a.raten.zahlungen.splice(i, 1); const zur = rateZurueck(z); if (zur) belegeNummerieren(D);
  ratenFertig(a); save(); renderBelegForm(); toast(zur ? 'Rate entfernt – die Abbuchung ist wieder eine eigene Ausgabe.' : 'Rate entfernt.');
};
ACT.rateDatei = el => { const a = CX.a, z = a.raten.zahlungen[+el.dataset.i]; if (z && z.datei) Store.open(z.datei, `${a.belegNr} Rate ${+el.dataset.i + 1}.pdf`); };
function rateVerknuepfen(a, xs) {
  for (const x of xs) { a.raten.zahlungen.push(rateAusAusgabe(x)); D.ausgaben = D.ausgaben.filter(y => y !== x); }
  ratenFertig(a); belegeNummerieren(D); save();
}
ACT.rateVerkn = () => {
  const a = CX.a, rp = ratenPlan(a), rate = rp.plan[0] ? rp.plan[0].betrag : 0, lf = (a.lieferant || '').toLowerCase();
  const kand = D.ausgaben.filter(x => x !== a && !istRaten(x) && x.typ !== 'gutschrift' && !x.anlageId && x.betrag > 0)
    .map(x => ({ x, score: ((x.lieferant || '').toLowerCase() === lf ? 2 : 0) + (Math.abs(x.betrag - rate) <= 100 ? 2 : 0) + ((x.belegDatum || '') >= (a.belegDatum || '') ? 1 : 0) }))
    .sort((p, q) => q.score - p.score || (q.x.zahlDatum || q.x.belegDatum || '').localeCompare(p.x.zahlDatum || p.x.belegDatum || '')).slice(0, 80);
  const w = modal(`<h2>Abbuchungen verknüpfen</h2><p class="small mut">Wähle die Ausgaben, die du schon einzeln eingetragen hast (z. B. monatliche Abbuchungen vom Bankkonto). Sie werden zu Raten dieses Kaufs und zählen danach nicht mehr doppelt als eigene Ausgabe. Als Zahlungsdatum gilt das eingetragene Zahlungs- bzw. Belegdatum.</p>
    <input class="search" id="vkSuche" placeholder="Suchen: Lieferant, Beschreibung, Betrag …" style="width:100%;margin:6px 0 10px">
    <div class="list vk">${kand.length ? kand.map(({ x, score }) => `<label class="lrow vkrow" data-s="${esc([x.lieferant, x.beschreibung, x.nummer, x.belegNr, eurPlain(x.betrag)].join(' ').toLowerCase())}"><div class="vkc"><input type="checkbox" value="${x.id}">${dateTile(x.zahlDatum || x.belegDatum)}</div><div class="tx"><b>${esc(x.lieferant || 'Ausgabe')}</b>${x.beschreibung ? `<em class="bdesc">${esc(x.beschreibung)}</em>` : ''}<span>${esc([x.belegNr, x.status === 'bezahlt' ? 'bezahlt ' + fmtD(x.zahlDatum) : 'offen'].join(' · '))}</span></div><div class="st">${Math.abs(x.betrag - rate) <= 100 ? chip('passt zur Rate', 'green') : ''}</div><div class="am">${money(x.betrag)}</div></label>`).join('') : '<div class="empty card"><b>Keine passenden Ausgaben.</b><span>Trag die Abbuchungen einfach mit „+ Rate erfassen“ ein.</span></div>'}</div>
    <div class="row end"><span class="mut small" id="vkSum"></span><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" id="vkOk" disabled>Verknüpfen</button></div>`, { wide: true, nofocus: true });
  const upd = () => { const ids = [...w.querySelectorAll('.vk input:checked')].map(i => i.value), s = ids.reduce((t, id) => t + (D.ausgaben.find(x => x.id === id) || {}).betrag, 0); $('#vkSum', w).textContent = ids.length ? `${ids.length} ausgewählt · ${eur(s)} · Restschuld danach ${eur(rp.rest - s)}` : ''; $('#vkOk', w).disabled = !ids.length; $('#vkOk', w).textContent = ids.length > 1 ? `${ids.length} Abbuchungen verknüpfen` : 'Verknüpfen'; };
  w.addEventListener('change', upd);
  $('#vkSuche', w).addEventListener('input', e => { const q = e.target.value.toLowerCase().trim(); w.querySelectorAll('.vkrow').forEach(r => r.style.display = !q || r.dataset.s.includes(q) ? '' : 'none'); });
  $('#vkOk', w).onclick = () => { const xs = [...w.querySelectorAll('.vk input:checked')].map(i => D.ausgaben.find(x => x.id === i.value)).filter(Boolean); rateVerknuepfen(a, xs); closeModal(); renderBelegForm(); const r = ratenPlan(a); toast(`${xs.length} Abbuchung${xs.length > 1 ? 'en' : ''} als Rate verknüpft · ${r.fertig ? 'vollständig abbezahlt' : 'Restschuld ' + eur(r.rest)}`); };
};
INP.alsRate = async el => {
  const x = CX.a, a = D.ausgaben.find(y => y.id === el.value); if (!a) return;
  const rp = ratenPlan(a);
  if (!(await frage('Als Rate verbuchen?', `${esc(x.lieferant || 'Diese Ausgabe')} über ${eur(x.betrag)} wird Rate ${rp.bezahltAnzahl + 1}/${rp.n} zu „${esc([a.lieferant, a.beschreibung].filter(Boolean).join(' – '))}“ und zählt nicht mehr als eigene Ausgabe. Restschuld danach: ${eur(rp.rest - x.betrag)}.`, 'Als Rate verbuchen'))) { el.value = ''; return; }
  rateVerknuepfen(a, [x]); closeModal(); belegModal(a); toast('Als Rate verbucht.');
};

// --- Eigene Unterschrift (für Angebote) ---
AFTER.einstellungen = () => { const c = $('#padMein'); if (c) requestAnimationFrame(() => setupPad(c)); };
ACT.sigMeinSave = () => { const c = $('#padMein'); if (!c || !c._ink) return toast('Bitte zuerst unterschreiben.', 'err'); D.settings.unterschrift = 'data:image/png;base64,' + b64.enc(padPng(c)); save(); rerenderCurrent(); toast('Unterschrift gespeichert – sie steht ab jetzt auf deinen Angeboten.'); };
ACT.sigNeu = () => { const el = $('#meineSig'); el.innerHTML = '<div class="pad"><canvas id="padMein"></canvas><i>Hier unterschreiben</i></div><div class="row"><button class="lnk" data-act="sigClear" data-c="padMein">Löschen</button><button class="btn grad sm" data-act="sigMeinSave">Unterschrift speichern</button></div>'; requestAnimationFrame(() => setupPad($('#padMein'))); };
ACT.sigWeg = async () => { if (!(await frage('Unterschrift entfernen?', 'Angebote werden dann ohne deine Unterschrift erstellt.', 'Entfernen', { danger: true }))) return; delete D.settings.unterschrift; save(); rerenderCurrent(); };

// --- Rechnungen, Gutschriften & Gigs löschen ---
async function dokArchiv(datei, nummer) { return datei ? Store.moveFile(datei, `dokumente/geloescht/${(datei.split('/').pop() || nummer + '.pdf').replace(/\.pdf$/i, '')} (geloescht ${todayISO()}).pdf`) : null; }
function dateienIn(o, out = []) { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'datei' && typeof v === 'string' && v.startsWith('dokumente/')) out.push(v); else if (v && typeof v === 'object') dateienIn(v, out); } return [...new Set(out)]; }
function loeschEintrag(g, typ, nummer, datum, betrag, grund, archiv) { (D.geloescht = D.geloescht || []).push({ typ, nummer, datum: datum || '', betrag: betrag || 0, kunde: kundeVon(D, g).name || '', gigId: g.id, grund: grund || '', geloescht: todayISO(), frei: false, archiv: archiv || '' }); }
function loeschDialog(titel, html, ja) {
  return new Promise(res => {
    const w = modal(`<h2>${esc(titel)}</h2>${html}<label class="fld"><span>Grund (optional)</span><input id="ldGrund" placeholder="z. B. Test-Eintrag, falscher Betrag, Kunde doppelt"></label><div class="row end"><button class="btn ghost" data-r="0">Abbrechen</button><button class="btn danger" data-r="1">${esc(ja)}</button></div>`, { onclose: () => res(null) });
    w.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const out = b.dataset.r === '1' ? { grund: $('#ldGrund', w).value.trim(), bar: !!($('#ldBar', w) || {}).checked } : null; w._onclose = null; closeModal(); res(out); });
    w.querySelectorAll('[data-act=reStornoStatt]').forEach(b => b.onclick = () => { w._onclose = null; closeModal(); res(null); setTimeout(() => ACT.guNeu(), 60); });
  });
}
const nrHinweis = (frei, luecke) => `${frei.length ? `<p class="small">Danach wieder frei: <b>${frei.map(esc).join(', ')}</b> – die nächste Nummer wird wieder vergeben, ohne Lücke.</p>` : ''}${luecke.length ? `<p class="small">Bleibt als Lücke vergeben (es gibt schon spätere Nummern): <b>${luecke.map(esc).join(', ')}</b> – wird mit Grund unter Einstellungen › Nummernkreise festgehalten.</p>` : ''}`;
const exportHinweis = jahre => { const j = [...new Set(jahre)].filter(y => D.settings.belegeFix && D.settings.belegeFix[y]); return j.length ? `<p class="hintbox warn">Das Jahr ${j.join(', ')} wurde schon für die Steuerberatung exportiert – gib ihr Bescheid oder exportiere neu.</p>` : ''; };
ACT.reDel = async () => {
  const g = CX.g, r = g.rechnung, nr = r.nummer, gus = g.gutschriften || [], weg = [nr, ...gus.map(x => x.nummer)];
  const barZ = g.zahlungen.filter(z => z.art === 'bar' && z.notiz === 'Bar erhalten – ' + nr), gesendet = (r.gesendet || []).slice(-1)[0];
  const frei = weg.filter(n => wirdFrei(D, n, weg)), luecke = weg.filter(n => !frei.includes(n));
  const html = `<p>Die Rechnung <b>${esc(nr)}</b> über <b>${eur(r.snap.total)}</b> an ${esc(kundeVon(D, g).name || 'den Kunden')} wird gelöscht. Der Auftrag steht danach wieder auf „Rechnung erstellen“ – du kannst eine neue Rechnung erstellen.</p>
    ${gesendet ? `<p class="hintbox warn">Die Rechnung wurde am ${fmtD(gesendet.datum)} an ${esc(gesendet.an)} gesendet. Sauberer ist dann eine <b>Storno-Gutschrift</b> – die Rechnung bleibt bestehen und die Nummernfolge lückenlos.${r.snap.total - gus.reduce((s, x) => s + x.total, 0) > 0 ? ' <button class="lnk" data-act="reStornoStatt">Stattdessen stornieren</button>' : ''}</p>` : ''}
    ${gus.length ? `<p class="small">Die Gutschrift${gus.length > 1 ? 'en' : ''} ${gus.map(x => esc(x.nummer)).join(', ')} zu dieser Rechnung ${gus.length > 1 ? 'werden' : 'wird'} mitgelöscht.</p>` : ''}
    ${nrHinweis(frei, luecke)}
    ${barZ.length ? `<label class="chk"><input type="checkbox" id="ldBar" checked> <span>Barzahlung ${barZ.map(z => `vom ${fmtD(z.datum)} über ${eur(z.betrag)}`).join(', ')} (aus „Bar erhalten“) ebenfalls entfernen – auch aus dem Kassabuch</span></label>` : ''}
    ${exportHinweis([nr.split('-')[1]])}<p class="small mut">Die PDFs werden nicht vernichtet, sondern in den Ordner „dokumente/geloescht“ verschoben.</p>`;
  const ok = await loeschDialog('Rechnung löschen?', html, 'Rechnung löschen'); if (!ok) return;
  for (const x of gus) loeschEintrag(g, 'Gutschrift', x.nummer, x.datum, x.total, ok.grund || 'mit Rechnung ' + nr + ' gelöscht', await dokArchiv(x.datei, x.nummer));
  g.gutschriften = [];
  if (ok.bar && barZ.length) { g.zahlungen = g.zahlungen.filter(z => !barZ.includes(z)); log(g, `Barzahlung ${eur(barZ.reduce((s, z) => s + z.betrag, 0))} mit der Rechnung entfernt`); }
  loeschEintrag(g, 'Rechnung', nr, r.datum, r.snap.total, ok.grund, await dokArchiv(r.datei, nr));
  g.rechnung = null; const f = nummernAufraeumen(D);
  log(g, `Rechnung ${nr} gelöscht${ok.grund ? ' – ' + ok.grund : ''}${f.includes(nr) ? ' (Nummer wieder frei)' : ''}`);
  save(true); renderGig(true); toast(`Rechnung ${nr} gelöscht${f.includes(nr) ? ' – die Nummer ist wieder frei' : ''}.`);
};
ACT.guDel = async el => {
  const g = CX.g, x = (g.gutschriften || []).find(y => y.id === el.dataset.id); if (!x) return;
  const gesendet = (x.gesendet || []).slice(-1)[0], frei = wirdFrei(D, x.nummer, [x.nummer]);
  const html = `<p>Die Gutschrift <b>${esc(x.nummer)}</b> über <b>${eur(x.total)}</b> zur Rechnung ${esc(g.rechnung.nummer)} wird gelöscht. Der Rechnungsbetrag zählt danach wieder voll.</p>
    ${gesendet ? `<p class="hintbox warn">Sie wurde am ${fmtD(gesendet.datum)} an ${esc(gesendet.an)} gesendet – informiere den Kunden.</p>` : ''}
    ${nrHinweis(frei ? [x.nummer] : [], frei ? [] : [x.nummer])}${exportHinweis([x.nummer.split('-')[1]])}<p class="small mut">Das PDF wird in den Ordner „dokumente/geloescht“ verschoben.</p>`;
  const ok = await loeschDialog('Gutschrift löschen?', html, 'Gutschrift löschen'); if (!ok) return;
  loeschEintrag(g, 'Gutschrift', x.nummer, x.datum, x.total, ok.grund, await dokArchiv(x.datei, x.nummer));
  g.gutschriften = g.gutschriften.filter(y => y !== x); nummernAufraeumen(D); log(g, `Gutschrift ${x.nummer} gelöscht${ok.grund ? ' – ' + ok.grund : ''}`);
  save(true); renderGig(true); toast(`Gutschrift ${x.nummer} gelöscht.`);
};
ACT.gigDel = async () => {
  const g = CX.g, k = CX.k, a = g.angebot, r = g.rechnung, gus = g.gutschriften || [];
  const docs = [...(a && a.nummer ? [{ typ: 'Angebot', nr: a.nummer, datum: a.datum, betrag: (a.summe || (a.status !== 'entwurf' ? gigCalc(g, D.settings).sum : 0)), aus: a.status !== 'entwurf' }] : []), ...(r && r.nummer ? [{ typ: 'Rechnung', nr: r.nummer, datum: r.datum, betrag: (r.snap || (r.vorher && r.vorher.snap) || {}).total || 0, aus: true }] : []), ...gus.map(x => ({ typ: 'Gutschrift', nr: x.nummer, datum: x.datum, betrag: x.total, aus: true }))];
  const aus = D.ausgaben.filter(x => x.gigId === g.id), zahl = g.zahlungen || [], titel = `${gigTitel(g)}${g.datum ? ' am ' + fmtD(g.datum) : ''}`;
  const geschickt = [a && (a.gesendet || []).length && a.nummer, r && (r.gesendet || []).length && r.nummer, ...gus.filter(x => (x.gesendet || []).length).map(x => x.nummer)].filter(Boolean);
  let ok;
  if (!docs.length && !zahl.length && !aus.length && !(r && r.status === 'entwurf')) { if (!(await frage('Gig löschen?', `${esc(titel)} wird endgültig entfernt.`, 'Löschen', { danger: true }))) return; ok = { grund: '' }; }
  else {
    const weg = docs.map(d => d.nr), frei = weg.filter(n => wirdFrei(D, n, weg, g)), luecke = weg.filter(n => !frei.includes(n));
    const liste = [...docs.map(d => `${d.typ} <b>${esc(d.nr)}</b>${d.betrag ? ' über ' + eur(d.betrag) : ''}${d.typ === 'Angebot' && a.status === 'entwurf' ? ' (Entwurf)' : ''}`), ...(r && r.status === 'entwurf' ? ['Rechnungsentwurf'] : []), ...(zahl.length ? [`${zahl.length} Zahlung${zahl.length > 1 ? 'en' : ''} über ${eur(zahl.reduce((s, z) => s + z.betrag, 0))}${zahl.some(z => z.art === 'bar') ? ' – Barzahlungen verschwinden auch aus dem Kassabuch' : ''}`] : [])];
    const html = `<p><b>${esc(titel)}</b> wird mit allem, was dazugehört, endgültig gelöscht:</p>${liste.length ? `<ul class="dl">${liste.map(l => `<li>${l}</li>`).join('')}</ul>` : ''}
      ${aus.length ? `<p class="small">${aus.length} zugeordnete Ausgabe${aus.length > 1 ? 'n bleiben' : ' bleibt'} erhalten und ${aus.length > 1 ? 'werden' : 'wird'} zu „Allgemein“.</p>` : ''}
      ${geschickt.length ? `<p class="hintbox warn">${geschickt.map(esc).join(', ')} ${geschickt.length > 1 ? 'wurden' : 'wurde'} schon an den Kunden gesendet. Lösche nur, wenn es ein Test oder ein Fehler war – sonst lieber absagen bzw. stornieren.</p>` : ''}
      ${nrHinweis(frei, luecke)}${exportHinweis(docs.filter(d => d.aus).map(d => d.nr.split('-')[1]))}${docs.length ? '<p class="small mut">Die PDFs werden nicht vernichtet, sondern in den Ordner „dokumente/geloescht“ verschoben.</p>' : ''}`;
    ok = await loeschDialog('Gig löschen?', html, 'Gig endgültig löschen'); if (!ok) return;
  }
  const dateien = dateienIn(g), archiv = {};
  for (const d of dateien) archiv[d] = await dokArchiv(d, d.split('/').pop());
  for (const d of docs) { const f = d.typ === 'Angebot' ? a.datei : d.typ === 'Rechnung' ? r.datei : (gus.find(x => x.nummer === d.nr) || {}).datei; loeschEintrag(g, d.typ, d.nr, d.datum, d.betrag, ok.grund || 'Gig gelöscht', archiv[f] || ''); }
  for (const x of aus) x.gigId = '';
  D.gigs = D.gigs.filter(x => x !== g);
  if (k && !k.name && !D.gigs.some(x => x.kundeId === k.id)) D.kunden = D.kunden.filter(x => x !== k);
  const f = nummernAufraeumen(D); save(true); go('gigs');
  toast(`Gig gelöscht${f.length ? ' · wieder frei: ' + f.join(', ') : ''}.`);
};
ACT.nummernPruefen = async () => {
  const y = String(new Date().getFullYear()), N = D.settings.nummern, L = { AN: 'Angebote', RE: 'Rechnungen', GU: 'Gutschriften' };
  const aend = ['AN', 'RE', 'GU'].map(t => ({ t, jetzt: +N[t][y] || 0, max: hoechsteNummer(D, t, y) })).filter(x => x.jetzt > x.max);
  if (!aend.length) return toast('Alles passt – die Zähler entsprechen den vorhandenen Dokumenten.');
  if (!(await frage('Nummernzähler zurücksetzen?', `In der App gibt es keine Dokumente mit diesen höheren Nummern mehr:<br><br>${aend.map(x => `<b>${L[x.t]}</b>: zuletzt vergeben ${nrText(x.t, y, x.jetzt)} → nächste wird <b>${nrText(x.t, y, x.max + 1)}</b>`).join('<br>')}<br><br>Nur zurücksetzen, wenn es diese Nummern auch außerhalb der App nicht gibt (z. B. aus einem anderen Programm).`, 'Zurücksetzen'))) return;
  for (const x of aend) N[x.t][y] = x.max;
  save(true); rerenderCurrent(); toast('Nummernzähler zurückgesetzt.');
};

// --- PDF nachträglich zu einer Ausgabe hinzufügen / ersetzen ---
ACT.belegPdfDazu = () => pickFile({ accept: 'application/pdf,.pdf', mode: 'belegPdf' });
async function belegPdfAnhaengen(file) {
  const a = CX.a; if (!a || !file) return;
  if (!(/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name))) return toast('Bitte eine PDF-Datei wählen.', 'err');
  const bytes = new Uint8Array(await file.arrayBuffer()), sha = await sha256(bytes);
  const dup = D.ausgaben.find(x => x !== a && x.sha === sha);
  if (dup && !(await frage('PDF schon vorhanden', `Diese Datei ist bereits beim Beleg ${esc(dup.belegNr)} (${esc(dup.lieferant)}) hinterlegt. Trotzdem hier anhängen?`, 'Trotzdem anhängen'))) return;
  if (a.datei) {
    if (!(await frage('PDF ersetzen?', 'Das bisherige PDF wird ersetzt. Es wird nicht vernichtet, sondern in den Ordner „belege/ersetzt“ verschoben.', 'Ersetzen'))) return;
    await Store.moveFile(a.datei, `belege/ersetzt/${a.belegNr || a.id} (ersetzt ${todayISO()}).pdf`);
  }
  a.datei = await Store.putFile(`belege/${a.id}.pdf`, bytes); a.sha = sha; a.originalName = file.name; a.textGefunden = true;
  let erk = null; try { erk = belegAuslesen(await pdfTextZeilen(bytes)); } catch (e) { console.warn(e); }
  const erg = [], v = {};
  if (erk) {
    const gu = a.typ === 'gutschrift', bet = erk.betrag !== '' ? (gu ? -Math.abs(C(erk.betrag)) : C(erk.betrag)) : null;
    let lf = erk.lieferant || ''; if (lf) { const l = lieferantFinden(D, lf, a); if (l) lf = l.name; }
    a.erkannt = a.erkannt || {};
    const setz = (k, wert, sicher, label, leer) => { if (wert == null || wert === '') return; if (leer) { a[k] = wert; a.erkannt[k === 'belegDatum' ? 'datum' : k] = !!sicher; erg.push(label); } else if (String(wert) !== String(a[k])) v[k] = wert; };
    setz('lieferant', lf, erk.sicher.lieferant, 'Lieferant', !a.lieferant);
    setz('nummer', erk.nummer, erk.sicher.nummer, 'Rechnungsnummer', !a.nummer);
    setz('betrag', bet, erk.sicher.betrag, 'Betrag', !a.betrag);
    setz('belegDatum', erk.datum, erk.sicher.datum, 'Datum', false);
  } else a.textGefunden = false;
  CX.pdfVorschlag = Object.keys(v).length ? v : null;
  if (a.anlageId) syncAnlage(a);
  save();
  const pv = $('#pdfView'); if (pv) { pv.innerHTML = ''; pdfAnzeigen(bytes, pv); }
  const ak = $('#pdfAkt'); if (ak) ak.innerHTML = pdfAktLinks();
  renderBelegForm();
  toast(`PDF hinzugefügt${erg.length ? ' · ergänzt: ' + erg.join(', ') : ''}${CX.pdfVorschlag ? ' · Abweichungen bitte prüfen' : ''}${a.textGefunden === false ? ' · kein Text im PDF gefunden' : ''}.`);
}
ACT.pdfUebernehmen = el => {
  const a = CX.a, v = CX.pdfVorschlag; if (!a || !v) return;
  for (const k of el.dataset.k === 'alle' ? Object.keys(v) : [el.dataset.k]) { a[k] = v[k]; delete v[k]; }
  if (!Object.keys(v).length) CX.pdfVorschlag = null;
  if (a.anlageId) syncAnlage(a); if (istRaten(a)) syncRaten(a);
  save(); renderBelegForm(); toast('Übernommen.');
};
ACT.pdfVorschlagWeg = () => { CX.pdfVorschlag = null; renderBelegForm(); };

// --- Belege als PDF herunterladen ---
async function herunterladen(name, data) { return Store.download(name, data); }
const belegPdfName = a => `${a.belegNr || 'Beleg'} ${dateiName(a.lieferant || 'Beleg')}${a.nummer ? ' ' + dateiName(a.nummer) : ''}.pdf`;
function belegPdfDateien(list) { // Beleg-PDFs inkl. PDFs verknüpfter Raten
  const out = [];
  for (const a of list) { if (a.datei) out.push({ rel: a.datei, name: belegPdfName(a), a }); if (istRaten(a)) ausZahlungen(a).forEach(z => z.datei && out.push({ rel: z.datei, name: `${a.belegNr} Rate ${z.rate} ${dateiName((z.von && z.von.lieferant) || a.lieferant)}.pdf`, a })); }
  const seen = {}; for (const f of out) { const k = f.name.toLowerCase(); if (seen[k]) f.name = f.name.replace(/\.pdf$/, ` (${++seen[k]}).pdf`); else seen[k] = 1; }
  return out;
}
ACT.belegPdfLaden = async () => { const a = CX.a; if (!a || !a.datei) return; const b = await Store.getFile(a.datei); if (!b) return toast('PDF nicht gefunden.', 'err'); if (await herunterladen(belegPdfName(a), b)) toast('PDF heruntergeladen.'); };
ACT.belegeDownload = () => {
  const { list } = ausgabenGefiltert(), mit = list.filter(a => a.datei), ohne = list.length - mit.length, txt = ausFilterText();
  const w = modal(`<h2>Belege herunterladen</h2><p><b>${mit.length} Beleg${mit.length === 1 ? '' : 'e'} mit PDF</b> · ${esc(txt)}${ohne ? ` <span class="mut">(${ohne} ohne PDF werden übersprungen)</span>` : ''}</p>
    <p class="small mut">Es werden die Belege heruntergeladen, die gerade in der Liste angezeigt sind – über Jahr, Monat und Filter kannst du die Auswahl ändern.</p>
    <div class="dlopt"><button class="dlo" data-act="belegeDlArt" data-v="pdf"><b>Ein gemeinsames PDF</b><span>Alle Belege hintereinander in einer Datei, in der Reihenfolge der Liste – ideal zum Ausdrucken oder für die Steuerberatung.</span></button>
    <button class="dlo" data-act="belegeDlArt" data-v="zip"><b>Einzelne PDFs (ZIP)</b><span>Jeder Beleg als eigene Datei, benannt mit Belegnummer und Lieferant.</span></button></div>
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button></div>`, { nofocus: true });
  w._dl = { list: mit, txt };
};
ACT.belegeDlArt = async el => {
  const w = el.closest('.mwrap'), { list, txt } = w._dl, dateien = belegPdfDateien(list), name = `Belege ${txt}`.trim();
  await mitLaden(el, async () => {
    const files = [], fehlt = [];
    for (const f of dateien) { const b = await Store.getFile(f.rel); if (b) files.push({ ...f, data: b }); else fehlt.push(f.name); }
    if (!files.length) return toast('Keine PDF-Dateien gefunden.', 'err');
    let ok, kaputt = [];
    if (el.dataset.v === 'zip') ok = await herunterladen(`${name}.zip`, zip(files.map(f => ({ name: `${name}/${f.name}`, data: f.data }))));
    else {
      const L = await pdfLib(), doc = await L.PDFDocument.create(); doc.setTitle(name);
      for (const f of files) { try { const src = await L.PDFDocument.load(f.data, { ignoreEncryption: true }); (await doc.copyPages(src, src.getPageIndices())).forEach(p => doc.addPage(p)); } catch (e) { kaputt.push(f.name); } }
      if (!doc.getPageCount()) return toast('Die PDFs konnten nicht zusammengefügt werden.', 'err');
      ok = await herunterladen(`${name}.pdf`, await doc.save());
    }
    if (ok) { closeModal(); toast(`${files.length - kaputt.length} Beleg-PDF${files.length - kaputt.length === 1 ? '' : 's'} heruntergeladen${kaputt.length ? ` · nicht einlesbar: ${kaputt.join(', ')}` : ''}${fehlt.length ? ` · Datei fehlt: ${fehlt.join(', ')}` : ''}.`); }
  });
};

// --- Gig nachträglich bearbeiten ---
ACT.gigEntsperren = async () => {
  const g = CX.g, grund = gigGesperrt(g), reFrei = g.rechnung && g.rechnung.status === 'freigegeben';
  const txt = [grund === 'Angebot unterschrieben' ? 'Das unterschriebene Angebot (PDF) bleibt als Original unverändert. Ändern sich Leistungen oder Preise, kannst du danach die Änderung übernehmen oder eine neue Version zum Unterschreiben erstellen.' : '',
    reFrei ? `Die freigegebene Rechnung ${esc(g.rechnung.nummer)} bleibt unverändert. Sollen sich Beträge ändern, Rechnung löschen oder stornieren und neu erstellen.` : '',
    'Die Bearbeitung wird im Verlauf festgehalten.'].filter(Boolean).join('<br><br>');
  if (!(await frage('Gig nachträglich bearbeiten?', txt, 'Bearbeiten'))) return;
  UI.entsperrt = g.id; log(g, 'Zur nachträglichen Bearbeitung entsperrt'); save(); renderGig(true); toast('Gig entsperrt – du kannst jetzt alles bearbeiten.');
};
ACT.gigSperren = () => { const g = CX.g; UI.entsperrt = null; log(g, 'Nachträgliche Bearbeitung abgeschlossen'); save(); renderGig(true); toast('Wieder gesperrt.'); };
ACT.angebotUebernehmen = async () => {
  const g = CX.g, a = g.angebot, l = angebotLive(g, D.settings);
  if (!(await frage('Änderung übernehmen?', `Vereinbart wird ab jetzt <b>${eur(l.summe)}</b> statt ${eur(a.summe)}. Anzahlung, Rest und Rechnung richten sich danach. Das unterschriebene PDF bleibt als Original erhalten.`, 'Übernehmen'))) return;
  const alt = a.summe; Object.assign(a, { pos: l.pos, summe: l.summe, tarif: l.tarif, geaendert: [...(a.geaendert || []), { datum: todayISO(), von: alt, auf: l.summe }] });
  log(g, `Vereinbarte Leistungen nachträglich geändert: ${eur(alt)} → ${eur(l.summe)}`); save(); renderGig(true); toast('Änderung übernommen.');
};
ACT.angebotVersionNeu = async () => { const a = CX.g.angebot; if (!(await frage('Neue Version zum Unterschreiben?', `Das Angebot wird zur Version ${(a.version || 1) + 1} und muss vom Kunden neu unterschrieben werden. Bis dahin gilt der Gig als <b>nicht beauftragt</b>. Das bisher unterschriebene PDF bleibt gespeichert.`, 'Neue Version'))) return; ACT.angebotVersion(); };

// --- Alles nachträglich bearbeiten: Zahlungen, freigegebene Rechnungen & Gutschriften ---
async function dokArchiv2(datei, name) { return datei ? Store.moveFile(datei, `dokumente/alte Fassungen/${dateiName(name)} (ersetzt ${todayISO()}).pdf`) : null; }
ACT.guEdit = el => { const g = CX.g, x = (g.gutschriften || []).find(y => y.id === el.dataset.id); if (x) guModal(g, x); };
ACT.zahlEdit = el => {
  const g = CX.g, z = g.zahlungen.find(x => x.id === el.dataset.id); if (!z) return;
  const neg = z.betrag < 0, auto = /^Bar erhalten – /.test(z.notiz || '');
  CX.z = { datum: z.datum, betrag: Math.abs(z.betrag), notiz: z.notiz || '', art: z.art || 'bank', editId: z.id, neg };
  modal(`<h2>${neg ? 'Rückzahlung' : 'Zahlung'} bearbeiten</h2><p class="mut small">${esc(gigTitel(g))}</p>
    ${auto ? '<p class="hintbox">Diese Barzahlung stammt aus „Bar erhalten“ bei der Rechnung. Der Bar-Text auf der freigegebenen Rechnung ändert sich dadurch nicht.</p>' : ''}
    <div class="seg" style="margin-bottom:12px" id="zArt">${zArtBtns()}</div>
    <div class="f2">${fld(neg ? 'Datum der Rückzahlung' : 'Datum des Zahlungseingangs', 'z.datum', { type: 'date' })}${fld('Betrag', 'z.betrag', { t: 'cent', pre: neg ? '− €' : '€' })}</div>
    ${fld('Notiz', 'z.notiz')}
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" data-act="zahlUpdate">Änderungen speichern</button></div>`);
};
ACT.zahlUpdate = () => {
  const g = CX.g, z = CX.z, x = g.zahlungen.find(y => y.id === z.editId); if (!x) return closeModal();
  if (!z.datum || !(z.betrag > 0)) return toast('Datum und Betrag angeben.', 'err');
  const vorher = `${fmtD(x.datum)} ${eur(x.betrag)}${x.art === 'bar' ? ' bar' : ''}`;
  Object.assign(x, { datum: z.datum, betrag: z.neg ? -z.betrag : z.betrag, notiz: z.notiz, art: z.art || 'bank', geaendert: nowTS() });
  log(g, `${z.neg ? 'Rückzahlung' : 'Zahlung'} geändert: ${vorher} → ${fmtD(x.datum)} ${eur(x.betrag)}${x.art === 'bar' ? ' bar' : ''}`);
  save(); closeModal(); $('#gigHead') && ($('#gigHead').outerHTML = gigHead(g)); renderGigLive(); toast('Zahlung geändert.');
};
ACT.reKorrektur = async () => {
  const g = CX.g, r = g.rechnung, gus = g.gutschriften || [];
  if (gus.length) return frage('Rechnung bearbeiten', `Zu dieser Rechnung gibt es schon ${gus.length > 1 ? 'Gutschriften' : 'eine Gutschrift'} (${gus.map(x => esc(x.nummer)).join(', ')}), die sich auf die jetzige Fassung ${gus.length > 1 ? 'beziehen' : 'bezieht'}. Bearbeite oder lösche zuerst die Gutschrift${gus.length > 1 ? 'en' : ''} – oder korrigiere den Betrag mit einer weiteren Gutschrift.`, 'Verstanden');
  const gesendet = (r.gesendet || []).slice(-1)[0];
  if (!(await frage('Rechnung bearbeiten?', `Die Rechnung <b>${esc(r.nummer)}</b> wird wieder zum Entwurf und <b>behält ihre Nummer</b>. Du kannst Datum, Positionen, Preise und „Bar erhalten“ ändern und sie danach erneut freigeben. Das bisherige PDF wird archiviert.${gesendet ? `<br><br>Die Rechnung wurde am ${fmtD(gesendet.datum)} an ${esc(gesendet.an)} gesendet – schick die korrigierte Fassung danach erneut.` : ''}`, 'Bearbeiten'))) return;
  const barZ = g.zahlungen.filter(z => z.art === 'bar' && z.notiz === 'Bar erhalten – ' + r.nummer);
  const ar = await dokArchiv2(r.datei, `${r.nummer} (Fassung ${r.datum})`);
  r.vorher = { snap: r.snap, datum: r.datum, barText: r.barText || '', archiv: ar || '', datei: r.datei, bar: barZ.map(z => ({ ...z })), barCfg: r.bar ? { ...r.bar } : null };
  if (barZ.length) { g.zahlungen = g.zahlungen.filter(z => !barZ.includes(z)); r.bar = { aktiv: true, datum: barZ[0].datum, manuell: barZ[0].datum !== g.datum }; }
  r.barText = ''; r.status = 'entwurf'; delete r.snap; r.datei = '';
  log(g, `Rechnung ${r.nummer} zur Bearbeitung geöffnet`); save(true); renderGig(true); setTimeout(() => scrollSec('rechnung'), 60);
  toast(`Rechnung ${r.nummer} wird bearbeitet – danach „Prüfen & freigeben“.`);
};
ACT.reKorrekturAbbrechen = async () => {
  const g = CX.g, r = g.rechnung, v = r.vorher; if (!v) return;
  if (!(await frage('Bearbeitung abbrechen?', `Die Rechnung ${esc(r.nummer)} wird wieder so, wie sie vorher freigegeben war.`, 'Abbrechen & zurücksetzen'))) return;
  let datei = v.datei; if (v.archiv) { const zur = await Store.moveFile(v.archiv, v.datei); datei = zur || v.archiv; }
  Object.assign(r, { status: 'freigegeben', snap: v.snap, datum: v.datum, barText: v.barText, datei, bar: v.barCfg || r.bar }); delete r.vorher;
  for (const z of v.bar) if (!g.zahlungen.some(x => x.id === z.id)) g.zahlungen.push(z);
  log(g, `Bearbeitung der Rechnung ${r.nummer} abgebrochen`); save(true); renderGig(true); toast('Zurückgesetzt.');
};

// --- Jahresabschluss & Monatsberichte herunterladen ---
const firmaDatei = () => dateiName(D.settings.firma.name || 'DJ');
async function jaDatei(was, y, m) {
  const mm = m ? `${y}-${pad(m)} ${mName(m)}` : '';
  switch (was) {
    case 'journal': return [`EA-Journal ${mm}.pdf`, await pdfMonat(D, y, [m], ['journal'])];
    case 'ear': return [`EA-Rechnung ${mm}.pdf`, await pdfMonat(D, y, [m], ['ear'])];
    case 'gwg': return [`GWG-Verzeichnis ${mm}.pdf`, await pdfMonat(D, y, [m], ['gwg'])];
    case 'journal-alle': return [`EA-Journale ${y}.pdf`, await pdfMonat(D, y, abschlussMonate(y), ['journal'])];
    case 'ear-alle': return [`EA-Rechnungen monatlich ${y}.pdf`, await pdfMonat(D, y, abschlussMonate(y), ['ear'])];
    case 'ear-jahr': return [`Einnahmen-Ausgaben-Rechnung ${y}.pdf`, await pdfJahr(D, y, 'ear')];
    case 'anlagen-jahr': return [`Anlagenverzeichnis ${y}.pdf`, await pdfJahr(D, y, 'anlagen')];
  }
}
async function jahresabschlussDateien(y, pfad = '') {
  const files = [];
  for (const w of ['ear-jahr', 'anlagen-jahr']) { const [n, d] = await jaDatei(w, y); files.push({ name: pfad + n, data: d }); }
  for (const m of abschlussMonate(y)) {
    const ord = `${pfad}Monate/${pad(m)} ${mName(m)}/`;
    for (const w of ['journal', 'ear']) { const [n, d] = await jaDatei(w, y, m); files.push({ name: ord + n, data: d }); }
    if (D.anlagen.some(a => (a.kaufdatum || '').startsWith(`${y}-${pad(m)}`))) { const [n, d] = await jaDatei('gwg', y, m); files.push({ name: ord + n, data: d }); }
  }
  return files;
}
ACT.jaDl = el => mitLaden(el, async () => {
  const y = UI.jahr, was = el.dataset.was;
  if (was === 'zip') { const files = await jahresabschlussDateien(y); if (await herunterladen(`Jahresabschluss ${y} ${firmaDatei()}.zip`, zip(files.map(f => ({ name: `Jahresabschluss ${y}/${f.name}`, data: f.data }))))) toast(`${files.length} PDFs heruntergeladen.`); return; }
  const [name, bytes] = await jaDatei(was, y, +el.dataset.m || 0);
  if (await herunterladen(name, bytes)) toast(`${name} heruntergeladen.`);
});

// --- Prüfen vor dem Abschluss: offene Belege / Zahlungsdatum = Belegdatum ---
ACT.abschlussPruefen = () => {
  const y = UI.jahr, P = abschlussPruefung(D, y);
  const zeile = (a, name, an, rechts) => `<label class="lrow vkrow"><div class="vkc"><input type="checkbox" name="${name}" value="${a.id}"${an ? ' checked' : ''}>${dateTile(a.belegDatum)}</div><div class="tx"><b>${esc(a.lieferant || 'Beleg')}</b>${a.beschreibung ? `<em class="bdesc">${esc(a.beschreibung)}</em>` : ''}<span>${esc(a.belegNr)} · ${esc(a.kategorie || '')}</span></div><div class="st">${rechts}</div><div class="am">${money(a.betrag)}</div></label>`;
  const w = modal(`<h2>Zahlungsdaten prüfen ${y}</h2><p class="small mut">Die Monatsberichte zählen Ausgaben im Monat der Zahlung. Wenn du mit Karte, PayPal oder bar sofort bezahlt hast, ist das Zahlungsdatum gleich dem Belegdatum.</p>
    ${P.offen.length ? `<h3 class="rh">Noch offen (${P.offen.length})</h3><p class="small">Angehakte Belege werden als <b>bezahlt am Belegdatum</b> eingetragen.</p><div class="list vk">${P.offen.map(a => zeile(a, 'offen', true, chip('offen', 'amber'))).join('')}</div>` : ''}
    ${P.spaet.length ? `<h3 class="rh">Zahlungsdatum später eingetragen (${P.spaet.length})</h3><p class="small">Angehakte Belege bekommen das <b>Belegdatum als Zahlungsdatum</b>. Vorausgewählt sind die, bei denen das Datum vermutlich beim Nachtragen automatisch gesetzt wurde – echte spätere Zahlungen (z. B. Rechnung mit Zahlungsziel) einfach nicht anhaken – sie gelten dann als geprüft.</p><div class="list vk">${P.spaet.map(({ a, auto }) => zeile(a, 'spaet', auto, chip('bezahlt ' + fmtD(a.zahlDatum), 'mut'))).join('')}</div>` : ''}
    <div class="row end"><button class="btn ghost" data-act="mclose">Abbrechen</button><button class="btn grad" id="prOk">Übernehmen</button></div>`, { wide: true, nofocus: true });
  $('#prOk', w).onclick = () => {
    const ids = n => [...w.querySelectorAll(`input[name=${n}]:checked`)].map(i => i.value);
    let n = 0;
    for (const id of ids('offen')) { const a = D.ausgaben.find(x => x.id === id); if (!a) continue; a.status = 'bezahlt'; a.zahlDatum = a.belegDatum; a.weg = a.weg || 'bank'; if (a.anlageId) syncAnlage(a); n++; }
    for (const id of ids('spaet')) { const a = D.ausgaben.find(x => x.id === id); if (!a) continue; a.zahlDatum = a.belegDatum; if (a.anlageId) syncAnlage(a); n++; }
    w.querySelectorAll('input[name=spaet]:not(:checked)').forEach(i => { const a = D.ausgaben.find(x => x.id === i.value); if (a) a.zahlGeprueft = true; }); // bewusst spätere Zahlung – nicht mehr nachfragen
    save(); closeModal(); rerenderCurrent(); toast(n ? `${n} Beleg${n > 1 ? 'e' : ''} angepasst – die Monate stimmen jetzt.` : 'Nichts geändert.');
  };
};

// ===== Start / Stopp (aufgerufen von der Next.js-Komponente) =====
let laufend = null;
// Ein anderes Gerät hat inzwischen gespeichert: dessen Stand laden, damit nichts überschrieben wird.
async function konfliktLaden() {
  try { const d = await Store.load(); if (d) { setzeD(migrate(d)); closeModal(); render(); window.dispatchEvent(new Event('bh-geladen')); } setSave('ok'); }
  catch (e) { setSave('err', e.message); }
  toast('Auf einem anderen Gerät wurde inzwischen gespeichert – der neue Stand ist geladen. Bitte die letzte Eingabe prüfen.', 'err');
}
// Beim Zurückkehren in den Tab: neueren Stand vom Server holen (z. B. nach Eingaben am iPhone).
async function aktualisieren() {
  if (!D || speichertNoch() || $('#modalRoot').children.length) return;
  try { const v = await Store.version(); if (v > P.version && !speichertNoch()) { const d = await Store.load(); if (d) { setzeD(migrate(d)); render(); window.dispatchEvent(new Event('bh-geladen')); toast('Neuer Stand vom anderen Gerät geladen.'); } } } catch (e) {}
}
/**
 * Baut die Buchhaltung in `root` auf und lädt den Datenstand vom Server.
 * @param {HTMLElement} root
 * @param {{ debug?: boolean, api?: string, download?: (f: { filename: string, data: Blob }) => Promise<void>, fremdeRouten?: string[] }} [opts]
 */
function starteBuchhaltung(root, opts = {}) {
  if (laufend) stoppeBuchhaltung();
  const ac = new AbortController();
  // Eingebettet im Admin: Tastenkürzel, Datei-Ablegen und Klicks nur, solange die Buchhaltung sichtbar ist
  // (Teile der Buchhaltung können auch im Dashboard stehen: alles innerhalb eines .bh-Elements zählt)
  const hauptSichtbar = () => { const m = root.querySelector('#main'); return !!m && m.offsetParent !== null; };
  const inBh = e => e.target instanceof Element && !!e.target.closest('.bh');
  const darf = (typ, e) => typ === 'visibilitychange' ? true
    : typ === 'keydown' ? hauptSichtbar() || !!document.querySelector('.bh-dash') || !!root.querySelector('#modalRoot > *')
    : typ.startsWith('drag') || typ === 'drop' ? hauptSichtbar() || inBh(e)
    : inBh(e);
  const on = (t, typ, fn, o) => t.addEventListener(typ, opts.fremdeRouten && t === document ? (e => { if (darf(typ, e)) fn(e); }) : fn, { ...(o || {}), signal: ac.signal });
  setzeEingebettet(opts.fremdeRouten || null);
  root.innerHTML = SHELL_HTML;
  $$('[data-ico]', root).forEach(i => { i.outerHTML = ico(i.dataset.ico); });
  Store.init(opts); Store.onKonflikt = konfliktLaden; Store.onLogin = () => { location.href = '/admin/login'; };
  // Tabellen am Handy: Spaltenname als Beschriftung je Zelle
  const mo = new MutationObserver(() => { for (const c of root.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan; const t = c.closest('table'); const h = t.tHead && t.tHead.rows[0]; c.dataset.l = h && h.cells[i] ? h.cells[i].textContent : ''; } });
  mo.observe(root, { childList: true, subtree: true });
  on(window, 'hashchange', render);
  on(window, 'bh-aktion', e => { const a = e.detail; if (D) fuehreAktion(a); else history.replaceState(null, '', location.pathname + '?aktion=' + encodeURIComponent(a) + location.hash); });
  on(window, 'beforeunload', e => { if (speichertNoch()) { e.preventDefault(); e.returnValue = ''; } });
  on(document, 'visibilitychange', () => { if (document.visibilityState === 'hidden') { if (saveT) save(true); } else aktualisieren(); });
  on(document, 'click', e => {
    const sec = e.target.closest('a[data-sec]'); if (sec) sessionStorage_set('sec', sec.dataset.sec);
    const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
    if (el.type === 'checkbox') return;
    const f = ACT[el.dataset.act]; if (!f) return; e.preventDefault(); f(el, e);
  });
  on(document, 'change', e => { const el = e.target; if (el.matches('input[type=checkbox][data-act]')) return ACT[el.dataset.act] && ACT[el.dataset.act](el, e); if (el.dataset.actFile && el.files[0]) { if (el.dataset.actFile === 'backupImport') backupEinspielen(el.files[0]); el.value = ''; } if (el.dataset.b) onBind(e); if (el.dataset.actInput && el.tagName === 'SELECT') INP[el.dataset.actInput](el); });
  on(document, 'input', e => { const el = e.target; if (el.dataset.b && el.type !== 'checkbox' && el.tagName !== 'SELECT') onBind(e); if (el.dataset.actInput && el.tagName !== 'SELECT') INP[el.dataset.actInput](el); });
  on(document, 'keydown', e => { if (e.key === 'Escape' && $('#modalRoot').children.length) closeModal(); if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n' && D && !$('#modalRoot').children.length) { e.preventDefault(); ACT.neueAnfrage({ dataset: {} }); } });
  on(document, 'dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); $('#dropZone') && $('#dropZone').classList.add('over'); } });
  on(document, 'dragleave', e => { if (!e.relatedTarget) $('#dropZone') && $('#dropZone').classList.remove('over'); });
  on(document, 'drop', e => { if (!e.dataTransfer.files.length) return; e.preventDefault(); $('#dropZone') && $('#dropZone').classList.remove('over'); if (!D) return; if (CX.a && e.target.closest && e.target.closest('#pdfView')) return belegPdfAnhaengen(e.dataTransfer.files[0]); const g = location.hash.startsWith('#gig-') ? CX.g.id : ''; belegeVerarbeiten(e.dataTransfer.files, g); });
  on($('#fileIn'), 'change', async e => {
    const fs = e.target.files; if (!fs.length) return;
    if (pickCtx.mode === 'beleg') { while ($('#modalRoot').children.length && pickCtx.anlage) closeModal(); await belegeVerarbeiten(fs, pickCtx.gig, pickCtx.anlage); }
    if (pickCtx.mode === 'sign') await signHochgeladen(fs[0]);
    if (pickCtx.mode === 'privatBeleg') await privatBelegSpeichern(fs[0]);
    if (pickCtx.mode === 'belegPdf') await belegPdfAnhaengen(fs[0]);
  });
  laufend = { ac, mo };
  if (opts.debug) Object.defineProperty(window, '__dbg', { configurable: true, value: { get D() { return D; }, kassaBuchungen, monatWerte, jahrWerte, briefAngebot, briefRechnung, briefGutschrift, newGig, neuerKunde, angebotSnap, rechnungDaten, pdfMonat, pdfJahr, neueAusgabe, anlageAusBeleg, belegeNummerieren } });
  start();
}
/** Entfernt alle Ereignisse wieder (beim Verlassen der Seite). */
function stoppeBuchhaltung() {
  if (!laufend) return;
  if (saveT) save(true);
  laufend.ac.abort(); laufend.mo.disconnect(); laufend = null;
  document.body.classList.remove('ready', 'noscroll');
  setzeEingebettet(null);
}

export {
  mitLaden, pickFile, starteBuchhaltung, stoppeBuchhaltung, vorschau
};
