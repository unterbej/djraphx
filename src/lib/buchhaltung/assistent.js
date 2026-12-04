// DJ RaphX Buchhaltung – Assistent („Jarvis“): Fragen in normaler Sprache (getippt oder gesprochen) zu Gigs, Geld, Terminen.
// Ablauf: Die Frage geht über /api/admin/buchhaltung/assistent an Claude. Will Claude Daten sehen, ruft es eines der
// Werkzeuge unten auf; das läuft hier im Browser gegen den geladenen Datenstand, und nur dessen kurze Antwort
// (Summen, kurze Listen, keine Kontaktdaten) geht zurück. Version 1 liest nur – es wird nichts geändert oder versendet.
import { $, D, esc } from './base.js';
import { addDays, artLabel, ausBezahlt, beauftragt, eur, faelligeRaten, fmtD, fmtWD, gigCalc, gigPhase, gigWerte, istRaten, jahrWerte, konflikte, monatWerte, naechsteAktion, todayISO } from './core.js';
import { kundeVon } from './docs.js';
import { erwarteteEingaenge, liquiditaet, ruecklage, termine } from './steuer.js';
import { suchen } from './ablage.js';
import { ACT, EXT, closeModal, gigTitel, modal } from './ui.js';

const API = '/api/admin/buchhaltung/assistent';
const S = () => D.settings;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
// Kontaktdaten (E-Mail, Telefonnummern) gehen nicht an Claude
const ohneKontakt = t => t.replace(/[^\s@·]+@[^\s@·]+\.[a-z]{2,}/gi, '[E-Mail]').replace(/\+?\d[\d /-]{6,}\d/g, '[Telefon]').replace(/ · \[(E-Mail|Telefon)\]/g, '');
const nurText = html => {
  const d = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  return [...d.querySelectorAll('.todoRow')].map(r => {
    r.querySelectorAll('.act').forEach(x => x.remove()); // Knopf-Beschriftungen („Öffnen →“) weglassen
    const w = d.createTreeWalker(r, NodeFilter.SHOW_TEXT), t = [];
    while (w.nextNode()) { const x = w.currentNode.textContent.trim(); if (x) t.push(x); }
    return ohneKontakt(t.join(' ').replace(/\s+/g, ' ').trim());
  }).filter(Boolean);
};
const gigKurz = g => ({ datum: g.datum, kunde: kundeVon(D, g).name || '(ohne Name)', art: artLabel(g.art), location: (g.location && g.location.name) || '' });

// ===== Werkzeuge (nur lesen) =====
const WERKZEUGE = {
  finanzen({ jahr, monat }) {
    const y = +jahr; if (!(y > 2000 && y < 2100)) throw new Error('jahr fehlt');
    if (monat) {
      const M = monatWerte(D, y, +monat);
      return {
        zeitraum: `${monat}/${y}`, geldeingaenge: eur(M.sE), bezahlte_ausgaben: eur(M.sA), differenz: eur(M.diff),
        trinkgeld: eur(M.sTip || 0), gigs_in_diesem_monat: M.gigs.length, erloes_dieser_gigs: eur(M.umsatzGigs),
        gigs: M.ergeb.slice(0, 15).map(x => ({ ...gigKurz(x.gig), erloes: eur(x.w.erloes), ergebnis: eur(x.w.ergebnis) })),
        offene_kundenforderungen_stichtag: eur(M.ford), offene_lieferantenrechnungen: eur(M.liefOffen),
        hinweis: 'Geldeingänge = tatsächlich eingegangene Zahlungen in diesem Monat (Zuflussprinzip). Erlös der Gigs = Wert der in diesem Monat gespielten Gigs.'
      };
    }
    const J = jahrWerte(D, y), gigs = D.gigs.filter(g => beauftragt(g) && !g.abgesagt && (g.datum || '').startsWith(String(y)));
    return {
      jahr: y, einnahmen: eur(J.einEA), betriebsausgaben: eur(J.betriebsausgaben), ueberschuss: eur(J.ueberschuss),
      davon_afa: eur(J.afa), davon_gwg: eur(J.gwg), gigs_gebucht: gigs.length, gigs_gespielt: gigs.filter(g => g.datum <= todayISO()).length,
      ausgaben_nach_kategorie: J.kategorien.filter(k => k.summe).sort((a, b) => b.summe - a.summe).map(k => `${k.kat}: ${eur(k.summe)}`)
    };
  },
  offene_zahlungen() {
    const h = todayISO(), kunden = []; let summe = 0;
    for (const g of D.gigs) {
      if (!(beauftragt(g) || g.rechnung)) continue;
      const c = gigCalc(g, S()); if (!c.offen) continue; if (c.offen > 0) summe += c.offen;
      const n = (c.f || []).filter(f => f.offen > 0).sort((a, b) => a.faellig.localeCompare(b.faellig))[0];
      kunden.push({ ...gigKurz(g), offen: eur(c.offen), ueberfaellig: eur(c.ueberfaellig || 0), naechste_faelligkeit: n ? `${n.label} ${eur(n.offen)} am ${n.faellig}` : '', status: gigPhase(g, D).label, ...(c.offen < 0 ? { hinweis: 'Guthaben des Kunden (du schuldest)' } : {}) });
    }
    kunden.sort((a, b) => a.datum.localeCompare(b.datum));
    const lief = [];
    for (const a of D.ausgaben) { if (a.typ === 'gutschrift' || istRaten(a)) continue; const rest = a.betrag - ausBezahlt(a); if (rest > 0 && a.status !== 'bezahlt') lief.push({ lieferant: a.lieferant || '', beleg: a.belegNr || '', datum: a.belegDatum, offen: eur(rest), faellig: a.faellig || '' }); }
    return {
      heute: h, kunden_schulden_dir: kunden, summe_offen: eur(summe),
      du_schuldest_lieferanten: lief.slice(0, 20), raten_naechste_30_tage: faelligeRaten(D, addDays(h, 30)).map(({ a, rp }) => ({ lieferant: a.lieferant, rate: `${rp.naechste.nr}/${rp.n}`, betrag: eur(rp.naechste.offen), faellig: rp.naechste.faellig }))
    };
  },
  gigs({ von, bis, nur }) {
    if (!ISO.test(von || '') || !ISO.test(bis || '')) throw new Error('von/bis im Format JJJJ-MM-TT angeben');
    let L = D.gigs.filter(g => g.datum >= von && g.datum <= bis);
    if (nur === 'gebucht') L = L.filter(g => beauftragt(g) && !g.abgesagt);
    else if (nur === 'anfragen') L = L.filter(g => !beauftragt(g) && !g.abgesagt);
    else if (nur === 'abgesagt') L = L.filter(g => g.abgesagt);
    else L = L.filter(g => !g.abgesagt);
    L.sort((a, b) => a.datum.localeCompare(b.datum) || (a.beginn || '').localeCompare(b.beginn || ''));
    return { anzahl: L.length, gigs: L.slice(0, 40).map(g => { const c = gigCalc(g, S()); return { ...gigKurz(g), wochentag: fmtWD(g.datum), zeit: g.beginn && g.ende ? `${g.beginn}–${g.ende}` : '', status: gigPhase(g, D).label, betrag: c.sum ? eur(c.sum) : '', offen: c.offen > 0 && beauftragt(g) ? eur(c.offen) : '' }; }), ...(L.length > 40 ? { hinweis: 'nur die ersten 40' } : {}) };
  },
  tag_pruefen({ datum }) {
    if (!ISO.test(datum || '')) throw new Error('datum im Format JJJJ-MM-TT angeben');
    const K = konflikte(D, datum, null);
    return { datum, wochentag: fmtWD(datum), frei: !K.some(k => k.schwer), eintraege: K.map(k => k.text) };
  },
  aufgaben({ bis } = {}) {
    const h = todayISO(), ende = ISO.test(bis || '') ? bis : addDays(h, 14), erl = (S().steuer && S().steuer.erledigt) || {};
    const schritte = D.gigs.map(g => ({ g, a: naechsteAktion(g, D) })).filter(x => x.a && x.a.label !== 'Erledigt' && !x.a.label.includes('alles bereit'))
      .sort((x, y) => (x.a.ton === 'warn' ? 0 : 1) - (y.a.ton === 'warn' ? 0 : 1) || x.g.datum.localeCompare(y.g.datum))
      .slice(0, 30).map(({ g, a }) => ({ gig: gigTitel(g), datum: g.datum, naechster_schritt: a.label, dringend: a.ton === 'warn' }));
    let erinnerungen = [];
    for (const f of EXT.startTodos || []) { try { erinnerungen = erinnerungen.concat(nurText(f())); } catch (e) { /* einzelne Karte überspringen */ } }
    const steuertermine = termine(h, ende).filter(t => !erl[t.id]).map(t => ({ datum: t.datum, was: t.titel, ...(t.betrag ? { betrag: eur(t.betrag) } : {}) }));
    const kommend = D.gigs.filter(g => !g.abgesagt && beauftragt(g) && g.datum >= h && g.datum <= ende).sort((a, b) => a.datum.localeCompare(b.datum)).map(g => ({ ...gigKurz(g), zeit: g.beginn || '' }));
    return { heute: h, bis: ende, naechste_schritte_je_gig: schritte, erinnerungen: erinnerungen.slice(0, 30), steuer_svs_termine: steuertermine, gebuchte_gigs_im_zeitraum: kommend };
  },
  steuer({ jahr }) {
    const y = +jahr; if (!(y > 2000 && y < 2100)) throw new Error('jahr fehlt');
    const R = ruecklage(y), h = todayISO(), J = jahrWerte(D, y);
    const gebucht = y === +h.slice(0, 4) ? erwarteteEingaenge().filter(e => e.datum.startsWith(String(y)) && e.datum > h).reduce((s, e) => s + e.betrag, 0) : 0;
    const U = S().ust || {};
    return {
      jahr: y, gewinn: eur(R.P.gewinn), gewinn_ist_hochgerechnet: R.P.laufend, svs_geschaetzt: eur(R.svs), svs_bezahlt: eur(R.svsGez), svs_noch_offen: eur(R.svsRest),
      einkommensteuer_geschaetzt: eur(R.est), est_vorauszahlungen: eur(R.vz), est_noch_offen: eur(R.estRest), zuruecklegen_gesamt: eur(R.svsRest + R.estRest),
      werte_basis: `Tarif ${R.tfJahr}${R.tfExakt ? '' : ' (Jahr noch nicht hinterlegt)'}, SVS ${R.svJahr}${R.svExakt ? '' : ' (Jahr noch nicht hinterlegt)'}`,
      kleinunternehmer: { umsatz_bisher: eur(J.ein), gebucht_noch_offen: eur(gebucht), grenze: eur(5500000), toleranz_bis: eur(6050000) },
      umsatzsteuer: U.ab ? `umsatzsteuerpflichtig ab ${U.ab} mit ${U.satz} %` : 'Kleinunternehmer (keine USt)'
    };
  },
  liquiditaet({ monate }) {
    const L = liquiditaet(+monate === 6 ? 6 : 3);
    return { startstand_kassa_plus_konto: eur(L.start), kontostand_hinterlegt: L.konto ? eur(L.konto) : 'kein Kontostand hinterlegt (Einstellungen → Steuer)', monate: L.mon.map(x => ({ monat: x.key, eingaenge: eur(x.sE), ausgaben: eur(x.sA), stand_ende: eur(x.stand), groesste_posten: [...x.ein.map(e => `+ ${eur(e.betrag)} ${e.text}`), ...x.aus.map(a => `− ${eur(a.betrag)} ${a.text}`)].slice(0, 8) })) };
  },
  kunde({ name }) {
    const w = norm(name).split(/\s+/).filter(Boolean); if (!w.length) throw new Error('name fehlt');
    const K = D.kunden.filter(k => { const t = norm([k.name, k.firma].join(' ')); return w.every(x => t.includes(x)); }).slice(0, 3);
    if (!K.length) return { gefunden: 0, hinweis: 'Kein Kunde mit diesem Namen.' };
    return {
      gefunden: K.length, kunden: K.map(k => {
        const G = D.gigs.filter(g => g.kundeId === k.id).sort((a, b) => a.datum.localeCompare(b.datum));
        const umsatz = G.filter(g => beauftragt(g) && !g.abgesagt).reduce((s, g) => s + gigWerte(g, D).erloes, 0);
        return { name: k.name, firma: k.firma || '', ort: k.ort || '', empfohlen_von: k.empfohlenVon || '', gekommen_ueber: [...new Set(G.map(g => g.kanal).filter(Boolean))].join(', '), umsatz_gesamt: eur(umsatz), gigs: G.slice(-10).map(g => { const c = gigCalc(g, S()); return { datum: g.datum, art: artLabel(g.art), location: (g.location && g.location.name) || '', status: gigPhase(g, D).label, betrag: c.sum ? eur(c.sum) : '', offen: c.offen > 0 && beauftragt(g) ? eur(c.offen) : '' }; }) };
      })
    };
  },
  ausgaben({ von, bis, filter }) {
    if (!ISO.test(von || '') || !ISO.test(bis || '')) throw new Error('von/bis im Format JJJJ-MM-TT angeben');
    const f = norm(filter || '');
    const L = D.ausgaben.filter(a => a.belegDatum >= von && a.belegDatum <= bis && (!f || norm([a.kategorie, a.lieferant, a.beschreibung].join(' ')).includes(f))).sort((a, b) => a.belegDatum.localeCompare(b.belegDatum));
    const summe = L.reduce((s, a) => s + (a.typ === 'gutschrift' ? -a.betrag : a.betrag), 0);
    return { anzahl: L.length, summe: eur(summe), belege: L.slice(0, 40).map(a => ({ datum: a.belegDatum, nr: a.belegNr || '', lieferant: a.lieferant || '', kategorie: a.kategorie || '', beschreibung: (a.beschreibung || '').slice(0, 80), betrag: eur(a.typ === 'gutschrift' ? -a.betrag : a.betrag), status: a.status || '' })), ...(L.length > 40 ? { hinweis: 'nur die ersten 40' } : {}) };
  },
  suche({ text }) {
    return { treffer: suchen(String(text || '')).slice(0, 20).map(r => ({ typ: r.typ, titel: r.titel, info: r.typ === 'Kunde' ? '' : ohneKontakt(r.sub || '') })) };
  }
};
const WAS = { finanzen: 'Finanzen', offene_zahlungen: 'offene Zahlungen', gigs: 'Gigs', tag_pruefen: 'Kalender', aufgaben: 'Aufgaben', steuer: 'Steuer & SVS', liquiditaet: 'Liquidität', kunde: 'Kunden', ausgaben: 'Belege', suche: 'Suche' };

// ===== Gespräch =====
const H = []; // Verlauf im Format der Claude-API (bleibt, solange die Seite offen ist)
let laeuft = false;
const heuteZeile = () => { const h = todayISO(); return `[Heute ist ${fmtWD(h)}, ${fmtD(h)} (${h})]`; };

async function schicke() {
  let r, j;
  try { r = await fetch(API, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: apiVerlauf() }) }); }
  catch (e) { throw new Error('Keine Verbindung – bist du online?'); }
  try { j = await r.json(); } catch (e) { j = {}; }
  if (!r.ok) { const e = new Error(j.error || `Fehler ${r.status}`); e.code = j.code; throw e; }
  return j;
}

async function frage(text) {
  const start = H.length;
  H.push({ role: 'user', content: `${heuteZeile()}\n${text}` });
  zeige();
  try {
    for (let runde = 0; runde < 10; runde++) {
      const j = await schicke();
      H.push({ role: 'assistant', content: j.content });
      if (j.stop_reason === 'pause_turn') continue;
      if (j.stop_reason !== 'tool_use') { if (j.stop_reason === 'refusal') H.push({ fehler: 'Diese Frage kann der Assistent nicht beantworten.' }); break; }
      const ergebnisse = [];
      for (const b of j.content.filter(b => b.type === 'tool_use')) {
        status(`schaut in ${WAS[b.name] || b.name} …`);
        let inhalt, fehler = false;
        try { if (!WERKZEUGE[b.name]) throw new Error('unbekanntes Werkzeug'); inhalt = JSON.stringify(WERKZEUGE[b.name](b.input || {})); }
        catch (e) { inhalt = `Fehler: ${e.message}`; fehler = true; }
        ergebnisse.push({ type: 'tool_result', tool_use_id: b.id, content: inhalt, ...(fehler ? { is_error: true } : {}) });
      }
      H.push({ role: 'user', content: ergebnisse });
      status('denkt nach …');
    }
  } catch (e) {
    H.length = start; // Gespräch gültig halten: die fehlgeschlagene Runde verwerfen
    H.push({ role: 'user', content: `${heuteZeile()}\n${text}`, nurAnzeige: true }, { fehler: e.message, code: e.code });
  }
}

// Für die API: Anzeige-Einträge (Fehler, fehlgeschlagene Fragen) herausfiltern
const apiVerlauf = () => H.filter(m => !m.fehler && !m.nurAnzeige);

// ===== Anzeige =====
const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').split(/\n/).reduce((o, z) => {
  const li = /^\s*[-•]\s+(.*)/.exec(z);
  if (li) { if (!o.inList) { o.h.push('<ul>'); o.inList = true; } o.h.push(`<li>${li[1]}</li>`); }
  else { if (o.inList) { o.h.push('</ul>'); o.inList = false; } if (z.trim()) o.h.push(`<p>${z}</p>`); }
  return o;
}, { h: [], inList: false });
const mdHtml = t => { const o = md(t); if (o.inList) o.h.push('</ul>'); return o.h.join(''); };
const userText = m => typeof m.content === 'string' ? m.content.replace(/^\[Heute ist [^\]]*\]\n/, '') : null;

const BEISPIELE = ['Wie viel hab ich im Oktober verdient?', 'Wer schuldet mir noch Geld?', 'Was muss ich diese Woche erledigen?', 'Hab ich am 14. Juni schon was?', 'Wie viel sollte ich für Steuer und SVS zurücklegen?'];

function zeige() {
  const log = $('#asLog'); if (!log) return;
  const teile = [];
  for (const m of H) {
    if (m.fehler) { teile.push(`<div class="asMsg err"><p>${esc(m.fehler)}</p>${m.code === 'zu_lang' ? '<button class="lnk" data-act="asNeu">Neuen Chat beginnen</button>' : ''}</div>`); continue; }
    if (m.role === 'user') { const t = userText(m); if (t != null) teile.push(`<div class="asMsg ich">${esc(t).replace(/\n/g, '<br>')}</div>`); continue; }
    if (m.role === 'assistant' && Array.isArray(m.content)) { const t = m.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim(); if (t) teile.push(`<div class="asMsg du">${mdHtml(t)}</div>`); }
  }
  log.innerHTML = teile.length ? teile.join('') : `<div class="asLeer"><p class="mut">Frag mich etwas zu deinen Gigs, Einnahmen, offenen Zahlungen oder Terminen.</p><div class="asBsp">${BEISPIELE.map(b => `<button class="chipbtn" data-act="asBeispiel" data-t="${esc(b)}">${esc(b)}</button>`).join('')}</div></div>`;
  if (laeuft) log.insertAdjacentHTML('beforeend', `<div class="asMsg du lade"><span class="asPunkte"><i></i><i></i><i></i></span> <span id="asStatus">denkt nach …</span></div>`);
  log.scrollTop = log.scrollHeight;
}
function status(t) { const s = $('#asStatus'); if (s) s.textContent = t; }

async function senden(text) {
  text = String(text || '').trim(); if (!text || laeuft) return;
  if (apiVerlauf().length > 80) H.length = 0; // sehr lange Gespräche: frisch beginnen (spart Kosten)
  laeuft = true; knoepfe();
  const i = $('#asIn'); if (i) { i.value = ''; i.style.height = ''; }
  zeige();
  await frage(text);
  laeuft = false; knoepfe(); zeige();
  const f = $('#asIn'); if (f && matchMedia('(pointer:fine)').matches) f.focus();
}
function knoepfe() { const b = $('#asSend'); if (b) b.disabled = laeuft; }

// ===== Spracheingabe (Web Speech API; auf dem iPhone geht alternativ die Diktier-Taste der Tastatur) =====
const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
let rec = null;
ACT.asMikro = el => {
  if (rec) { rec.stop(); return; }
  if (!SR) return;
  rec = new SR(); rec.lang = 'de-AT'; rec.interimResults = true; rec.continuous = false;
  const i = $('#asIn'); let final = '';
  el.classList.add('on'); el.setAttribute('aria-pressed', 'true');
  rec.onresult = e => { let zw = ''; final = ''; for (const r of e.results) { if (r.isFinal) final += r[0].transcript; else zw += r[0].transcript; } if (i) i.value = (final + zw).trim(); };
  rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { H.push({ fehler: 'Mikrofon nicht erlaubt – bitte in den Browser-Einstellungen freigeben oder die Diktier-Taste der Tastatur nutzen.' }); zeige(); } };
  rec.onend = () => { rec = null; el.classList.remove('on'); el.setAttribute('aria-pressed', 'false'); if (final.trim()) senden(final); };
  try { rec.start(); } catch (e) { rec = null; el.classList.remove('on'); }
};

// ===== Fenster =====
const SPARK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 4.9L19 9.7l-5.2 1.8L12 16.4l-1.8-4.9L5 9.7l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>';
const MIC = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
ACT.assistent = () => {
  if ($('#asLog')) return;
  const w = modal(`<div class="assist"><div class="asKopf"><h2>${SPARK} Assistent</h2><button class="lnk small" data-act="asNeu">Neuer Chat</button></div>
    <div id="asLog" class="asLog" aria-live="polite"></div>
    <div class="asEin"><textarea id="asIn" rows="1" placeholder="Frag etwas …" enterkeyhint="send"></textarea>
      ${SR ? `<button class="btn ghost asMic" data-act="asMikro" aria-label="Sprechen" aria-pressed="false" title="Sprechen">${MIC}</button>` : ''}
      <button id="asSend" class="btn grad" data-act="asSenden" aria-label="Senden">Fragen</button></div>
    <p class="small mut asFuss">Liest nur deine Daten, ändert nichts. Die Frage und die nötigen Zahlen gehen an Claude (Anthropic), ohne Kontaktdaten deiner Kunden.</p></div>`, { wide: true, onclose: () => { if (rec) rec.stop(); } });
  w.querySelector('.modal').classList.add('asModal');
  const i = $('#asIn');
  i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); senden(i.value); } });
  i.addEventListener('input', () => { i.style.height = ''; i.style.height = Math.min(i.scrollHeight, 140) + 'px'; });
  zeige(); knoepfe();
  if (matchMedia('(pointer:fine)').matches) setTimeout(() => i.focus(), 30);
};
ACT.asSenden = () => senden($('#asIn') && $('#asIn').value);
ACT.asBeispiel = el => senden(el.dataset.t);
ACT.asFrage = el => { ACT.assistent(); senden(el.dataset.t); };
ACT.asNeu = () => { if (laeuft) return; H.length = 0; zeige(); };
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); if ($('#asLog')) closeModal(); else ACT.assistent(); }
});

export { WERKZEUGE };
