// DJ RaphX Buchhaltung – Ablauf & Programmpunkte, Musik für Schlüsselmomente, Kunden-Fragebogen,
// Änderungen seit der letzten Absprache, Playlist-Vorlagen & Musikabgleich, Zeitplan rückwärts, Schlechtwetterplan,
// Ablaufplan- und Gig-Mappe-PDF
import { $, D, esc, toast } from './base.js';
import { addDays, artLabel, beauftragt, fmtD, fmtDL, nowTS, todayISO, uid } from './core.js';
import { kundeVon, neuesPDF, pdfLib } from './docs.js';
import { briefAngebot } from './brief.js';
import { Store } from './store.js';
import { VORLAGEN, vorlage } from './kommunikation.js';
import { locationVon, packItems, techCheck } from './technik.js';
import {
  ACT, AFTER, CX, EXT, HOOKS, UI, VIEWS, chip, closeModal, dateTile, fld, frage, gigHead, gigTitel, ico, log, modal,
  render, renderGigLive, rerenderCurrent, save
} from './ui.js';

const API = '/api/admin/buchhaltung/fragebogen';
const ZEIT = /^\d{1,2}:\d{2}$/;
const FELDER = [['zeit', 'Uhrzeit'], ['titel', 'Programmpunkt'], ['song', 'Lied'], ['version', 'Version'], ['start', 'Start'], ['zeichen', 'Zeichen von'], ['notiz', 'Notiz']];
const KFELDER = [['name', 'Name'], ['rolle', 'Rolle'], ['telefon', 'Telefon']];
const TFELDER = [['wuensche', 'Musikwünsche'], ['nogos', 'No-Gos'], ['playlistLink', 'Playlist-Link']];
const STANDARD = {
  hochzeit: [['Einzug', '', '', 'der Trauzeugin'], ['Sektempfang', '', '', ''], ['Eröffnungstanz', 'Akustikversion', '0:00', 'der Braut'], ['Reden', '', '', ''], ['Tortenanschnitt', '', '', ''], ['Brautstraußwurf', '', '', ''], ['Mitternachtseinlage', '', '', '']],
  geburtstag: [['Ankunft Geburtstagskind', '', '', ''], ['Geburtstagslied & Torte', '', '', ''], ['Reden', '', '', ''], ['Eröffnung Tanzfläche', '', '', '']],
  firmenfeier: [['Begrüßung & Rede', '', '', ''], ['Essen (Hintergrundmusik)', '', '', ''], ['Ehrungen / Programm', '', '', ''], ['Eröffnung Tanzfläche', '', '', '']],
  maturaball: [['Einzug', '', '', ''], ['Polonaise', '', '', ''], ['Mitternachtseinlage', '', '', ''], ['Eröffnung Tanzfläche', '', '', '']]
};
VORLAGEN.fragebogen = {
  titel: 'Fragebogen zum Ablauf', betreff: 'Ihre Veranstaltung am {datum} – Fragebogen zu Ablauf & Musik',
  text: `{anrede}

damit Ihre Veranstaltung am {datum_lang} genau so wird, wie Sie sich das vorstellen, habe ich einen kurzen Fragebogen vorbereitet:
{link}

Dort können Sie Programmpunkte wie Einzug, Eröffnungstanz, Reden oder Tortenanschnitt eintragen – gerne mit der genauen Liedversion und ab welcher Sekunde das Lied starten soll –, außerdem Ihre Musikwünsche, Titel, die nicht gespielt werden sollen, und Ihre Ansprechperson vor Ort.

Sie können den Fragebogen jederzeit erneut öffnen und Ihre Angaben ändern.

{gruss}`
};

// ===== Daten =====
const S = () => D.settings;
function ablaufVon(g) {
  if (!g.ablauf) g.ablauf = { punkte: [], kontakte: [], wuensche: '', nogos: '', playlist: '', playlistLink: '', basis: null, aufbauMin: '', fahrzeitMin: '', puffer: '', gaesteAb: '', outdoor: false, schlechtwetter: '', wetterGeprueft: '', fb: null };
  const a = g.ablauf; a.punkte = a.punkte || []; a.kontakte = a.kontakte || [];
  return a;
}
const plists = () => (S().playlists = S().playlists || [
  { id: 'hochzeit', name: 'Hochzeit', arten: ['hochzeit'], titel: '' },
  { id: '18er', name: '18er', arten: [], titel: '' },
  { id: 'firma', name: 'Firmenfeier', arten: ['firmenfeier'], titel: '' }
]);
const gekauft = () => (S().musikGekauft = S().musikGekauft || {});
const ohneZeichen = s => String(s || '').trim().replace(/^auf\s+zeichen\s+(von\s+)?/i, '');
// „Eröffnungstanz · Akustikversion · ab 0:18 · auf Zeichen der Braut“
const punktZeile = p => [p.titel, p.version, p.start && 'ab ' + p.start, ohneZeichen(p.zeichen) && 'auf Zeichen ' + ohneZeichen(p.zeichen)].filter(x => x && String(x).trim()).join(' · ');
const zMin = t => { if (!ZEIT.test(t || '')) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const mZeit = n => { n = ((Math.round(n) % 1440) + 1440) % 1440; return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'); };
// Programmpunkte zeitlich sortiert – Punkte nach Mitternacht kommen ans Ende
function sortiert(g) {
  const a = ablaufVon(g), b = zMin(g.beginn) ?? 0;
  const k = p => { const m = zMin(p.zeit); return m == null ? 1e6 : m < b - 180 ? m + 1440 : m; };
  return a.punkte.map((p, i) => ({ p, i })).sort((x, y) => k(x.p) - k(y.p) || x.i - y.i).map(x => x.p);
}
function fahrzeitText(s) {
  s = String(s || '').toLowerCase().replace(',', '.'); if (!s.trim()) return null;
  let m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(s); if (m) return +m[1] * 60 + +m[2];
  let min = 0, ok = false;
  m = /(\d+(?:\.\d+)?)\s*(h|std|stunde)/.exec(s); if (m) { min += Math.round(+m[1] * 60); ok = true; }
  m = /(\d+)\s*(min|m\b)/.exec(s); if (m) { min += +m[1]; ok = true; }
  if (!ok && /^\s*\d+\s*$/.test(s)) return +s;
  return ok ? min : null;
}
// Zeitplan rückwärts: Beginn (bzw. „fertig aufgebaut bis“) − Aufbau − Fahrzeit − Puffer
function zeitplan(g) {
  const a = ablaufVon(g), loc = locationVon(g);
  const aufbau = a.aufbauMin !== '' && a.aufbauMin != null ? +a.aufbauMin : (S().aufbauMin ?? 90);
  const fahrtAuto = loc ? fahrzeitText(loc.fahrzeit) : null;
  const fahrt = a.fahrzeitMin !== '' && a.fahrzeitMin != null ? +a.fahrzeitMin : fahrtAuto;
  const puffer = a.puffer !== '' && a.puffer != null ? +a.puffer : (S().pufferMin ?? 15);
  const bereit = zMin(a.gaesteAb) ?? zMin(g.beginn);
  if (bereit == null) return null;
  const aufbauAb = bereit - aufbau, los = fahrt == null ? null : aufbauAb - fahrt - puffer;
  return { aufbau, fahrt, fahrtAuto, puffer, bereit: mZeit(bereit), aufbauAb: mZeit(aufbauAb), los: los == null ? null : mZeit(los), beginn: g.beginn, gaesteAb: a.gaesteAb };
}
const zeitplanText = z => !z ? 'Beginn fehlt – bitte Uhrzeit eintragen.' : `${z.los ? `Losfahren ${z.los} · ` : ''}Aufbau ab ${z.aufbauAb} · fertig bis ${z.bereit}${z.gaesteAb && z.beginn ? ` · Beginn ${z.beginn}` : ''}`;

// ===== Änderungen seit der letzten Absprache =====
const clone = x => JSON.parse(JSON.stringify(x));
const stand = a => ({ punkte: clone(a.punkte), kontakte: clone(a.kontakte), wuensche: a.wuensche || '', nogos: a.nogos || '', playlistLink: a.playlistLink || '', ts: nowTS(), datum: todayISO() });
const hatInhalt = a => a.punkte.length || a.kontakte.length || (a.wuensche || '').trim() || (a.nogos || '').trim();
function aenderungen(g) {
  const a = ablaufVon(g), b = a.basis; if (!b) return [];
  const out = [], v = x => String(x ?? '').trim();
  const liste = (key, felder, name) => {
    const alt = new Map((b[key] || []).map(x => [x.id, x]));
    for (const x of a[key]) {
      const o = alt.get(x.id);
      if (!o) { out.push({ k: `${key}:${x.id}:neu`, typ: 'neu', liste: key, id: x.id, label: name(x), alt: '', neu: zusammen(key, x) }); continue; }
      for (const [f, l] of felder) if (v(o[f]) !== v(x[f])) out.push({ k: `${key}:${x.id}:${f}`, typ: 'feld', liste: key, id: x.id, feld: f, label: `${name(x) || name(o)} – ${l}`, alt: v(o[f]), neu: v(x[f]) });
      alt.delete(x.id);
    }
    for (const o of alt.values()) out.push({ k: `${key}:${o.id}:weg`, typ: 'weg', liste: key, id: o.id, label: name(o), alt: zusammen(key, o), neu: '' });
  };
  liste('punkte', FELDER, p => p.titel || 'Programmpunkt');
  liste('kontakte', KFELDER, k => 'Ansprechperson ' + (k.name || ''));
  for (const [f, l] of TFELDER) if (v(b[f]) !== v(a[f])) out.push({ k: `text::${f}`, typ: 'text', feld: f, label: l, alt: v(b[f]), neu: v(a[f]) });
  return out;
}
const zusammen = (key, x) => key === 'punkte' ? [x.zeit, punktZeile(x), x.song && '♪ ' + x.song].filter(Boolean).join(' · ') : [x.name, x.rolle, x.telefon].filter(Boolean).join(' · ');
function gesehen(g, c) {
  const a = ablaufVon(g), b = a.basis;
  if (c.typ === 'text') { b[c.feld] = a[c.feld]; return; }
  const cur = a[c.liste].find(x => x.id === c.id), L = b[c.liste] = b[c.liste] || [];
  if (c.typ === 'neu' && cur) L.push(clone(cur));
  else if (c.typ === 'weg') b[c.liste] = L.filter(x => x.id !== c.id);
  else if (c.typ === 'feld' && cur) { const o = L.find(x => x.id === c.id); if (o) o[c.feld] = cur[c.feld]; }
}

// ===== Musikbibliothek & Abgleich =====
const BIB = { geladen: false, laedt: null, namen: [], idx: null };
const AUDIO = /\.(mp3|wav|aiff?|flac|m4a|aac|ogg|alac|mp4)$/i;
const STOP = new Set(['feat', 'ft', 'featuring', 'the', 'and', 'und', 'vs', 'x', 'mit', 'with', 'a', 'der', 'die', 'das', 'original', 'mix', 'version', 'edit']);
const VERS = { akustik: 'acoustic', akustikversion: 'acoustic', akustisch: 'acoustic', unplugged: 'acoustic', klavier: 'piano', pianoversion: 'piano', langsam: 'slow', radioversion: 'radio', remixversion: 'remix', liveversion: 'live' };
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
const toks = s => norm(s).split(' ').filter(t => t.length > 1 && !STOP.has(t));
function bibIndex(namen) {
  const idx = new Map(), sets = [];
  namen.forEach((n, i) => { const t = new Set(norm(n).split(' ')); sets.push(t); for (const x of t) { if (!idx.has(x)) idx.set(x, []); idx.get(x).push(i); } });
  BIB.namen = namen; BIB.idx = idx; BIB.sets = sets; BIB.geladen = true;
}
async function bibLaden() {
  if (BIB.geladen || !(S().musik && S().musik.anzahl)) return BIB.geladen;
  if (!BIB.laedt) BIB.laedt = (async () => {
    const b = await Store.getFile('dokumente/musikbibliothek.json');
    if (!b) { BIB.laedt = null; return false; }
    try { bibIndex(JSON.parse(new TextDecoder().decode(b)).dateien || []); } catch (e) { BIB.laedt = null; return false; }
    return true;
  })();
  return BIB.laedt;
}
// Treffer in der Bibliothek: alle Wörter des Wunschs kommen im Dateinamen vor
function finden(text) {
  const t = toks(text); if (!t.length || !BIB.idx) return [];
  const listen = t.map(x => BIB.idx.get(x) || []).sort((p, q) => p.length - q.length);
  if (!listen[0].length) return [];
  return listen[0].filter(i => t.every(x => BIB.sets[i].has(x)));
}
function abgleich(text, version) {
  const treffer = finden(text);
  if (!treffer.length) return { status: 'fehlt' };
  const vt = toks(version).map(x => VERS[x] || x);
  if (vt.length && !treffer.some(i => vt.every(x => BIB.sets[i].has(x)))) return { status: 'version', datei: BIB.namen[treffer[0]] };
  return { status: 'da', datei: BIB.namen[treffer[0]] };
}
const zeilenAus = s => String(s || '').split('\n').map(l => l.replace(/^\s*(?:[-–•*]|\d+[.)])\s*/, '').trim()).filter(l => l && l.length <= 160);
function playlistVon(g) {
  const a = ablaufVon(g); if (a.playlist === 'keine') return null;
  return plists().find(p => p.id === a.playlist) || (!a.playlist ? plists().find(p => (p.arten || []).includes(g.art)) : null) || null;
}
function alleSongs(g) {
  const a = ablaufVon(g), out = [];
  for (const p of sortiert(g)) if ((p.song || '').trim()) out.push({ text: p.song.trim(), version: p.version || '', quelle: p.titel || 'Programmpunkt', wichtig: true });
  for (const l of zeilenAus(a.wuensche)) out.push({ text: l, version: '', quelle: 'Musikwunsch' });
  const pl = playlistVon(g); if (pl) for (const l of zeilenAus(pl.titel)) out.push({ text: l, version: '', quelle: 'Playlist ' + pl.name });
  const seen = new Set(); return out.filter(s => { const k = norm(s.text + ' ' + s.version); if (!k || seen.has(k)) return false; seen.add(k); return true; });
}
const kaufKey = s => norm(s.text + ' ' + s.version);
const beatport = s => 'https://www.beatport.com/search?q=' + encodeURIComponent([s.text, s.version].filter(Boolean).join(' '));
function istNogo(g, s) { const nos = zeilenAus(ablaufVon(g).nogos).map(toks).filter(t => t.length), st = new Set(toks(s.text)); return nos.some(t => t.every(x => st.has(x))); }
const nogoTreffer = g => alleSongs(g).filter(s => istNogo(g, s));
const songsVon = g => alleSongs(g).filter(s => !istNogo(g, s)); // No-Gos nicht abgleichen und nicht kaufen

// ===== Karte im Gig =====
function ablaufKarte(g) {
  CX.ab = ablaufVon(g);
  return `<section class="card" id="sec-ablauf">${ablaufInhalt(g)}</section>`;
}
function ablaufInhalt(g) {
  const a = ablaufVon(g), ae = aenderungen(g), neu = fbNeu(g), z = zeitplan(g);
  CX.ab = a;
  const auto = plists().find(p => (p.arten || []).includes(g.art));
  return `<div class="ch"><h2>Ablauf & Musik</h2>${ae.length ? `<button class="chip amber" data-act="scrollSec" data-sec="aend">${ae.length} Änderung${ae.length === 1 ? '' : 'en'}</button>` : ''}${neu ? '<button class="chip blue" data-act="fbUebernehmen">Fragebogen beantwortet</button>' : ''}</div>
    ${neu ? `<div class="hintbox"><b>Neue Angaben aus dem Fragebogen</b> (${esc(neu.eingereicht)}). <button class="btn grad sm" data-act="fbUebernehmen">Ansehen & übernehmen</button></div>` : ''}
    <h3>Zeitplan</h3>
    <div class="f4">${fld('Fertig aufgebaut bis', 'ab.gaesteAb', { type: 'time', hint: 'leer = Beginn ' + (g.beginn || '–') })}${fld('Aufbauzeit (Min.)', 'ab.aufbauMin', { t: 'numOpt', ph: String(S().aufbauMin ?? 90) })}${fld('Fahrzeit (Min.)', 'ab.fahrzeitMin', { t: 'numOpt', ph: z && z.fahrtAuto != null ? String(z.fahrtAuto) : 'z. B. 45', hint: z && z.fahrtAuto != null ? 'aus der Location' : '' })}${fld('Puffer (Min.)', 'ab.puffer', { t: 'numOpt', ph: String(S().pufferMin ?? 15) })}</div>
    <p class="zplan" id="abZeit">${esc(zeitplanText(z))}</p>
    <h3>Programmpunkte</h3>
    <div class="plpunkte" id="abPunkte">${punkteHtml(g)}</div>
    <div class="row"><button class="btn ghost sm" data-act="apNeu">+ Programmpunkt</button>${!a.punkte.length && STANDARD[g.art] ? `<button class="btn ghost sm" data-act="apStandard">Typische Punkte für ${esc(artLabel(g.art))}</button>` : ''}</div>
    <h3>Ansprechpersonen vor Ort</h3><div id="abKont">${kontHtml(a)}</div>
    <h3>Musik</h3>
    <div class="f2">${fld('Playlist-Vorlage', 'ab.playlist', { type: 'select', opts: [['', 'Automatisch nach Art' + (auto ? ` (${auto.name})` : '')], ...plists().map(p => [p.id, p.name]), ['keine', 'Keine Vorlage']] })}${fld('Playlist-Link des Kunden', 'ab.playlistLink', { ph: 'https://open.spotify.com/…' })}</div>
    <div class="f2">${fld('Musikwünsche', 'ab.wuensche', { type: 'area', rows: 4, ph: 'ein Titel pro Zeile, z. B. Ed Sheeran – Perfect' })}${fld('Musikalische No-Gos', 'ab.nogos', { type: 'area', rows: 4, ph: 'z. B. Schlager, Ententanz' })}</div>
    <div id="abMusik">${musikHtml(g)}</div>
    <h3>Schlechtwetterplan</h3>
    ${fld('Outdoor-Veranstaltung', 'ab.outdoor', { type: 'bool' })}
    <div id="abWetter">${wetterHtml(g)}</div>
    <div id="sec-aend"><h3>Änderungen seit der letzten Absprache</h3><div id="abDiff">${diffHtml(g)}</div></div>
    <h3>Kunden-Fragebogen</h3><div id="abFb">${fbHtml(g)}</div>
    <div class="row" style="margin-top:14px"><button class="btn ghost sm" data-act="ablaufPdf">${ico('down')} Ablaufplan (PDF)</button><button class="btn grad sm" data-act="mappePdf">${ico('down')} Gig-Mappe (PDF)</button></div>`;
}
function punkteHtml(g) {
  const a = ablaufVon(g), L = sortiert(g);
  if (!L.length) return '<p class="small mut">Noch keine Programmpunkte. Der Kunde kann sie auch über den Fragebogen eintragen.</p>';
  return L.map(p => `<button class="pp" data-act="apEdit" data-id="${p.id}"><span class="ppz">${esc(p.zeit || '–')}</span><span class="ppt"><b>${esc(punktZeile(p) || 'Programmpunkt')}</b>${p.song ? `<small>♪ ${esc(p.song)}</small>` : ''}${p.notiz ? `<small class="mut">${esc(p.notiz)}</small>` : ''}</span>${ico('edit')}</button>`).join('');
}
const kontHtml = a => `${a.kontakte.map((k, i) => `<div class="f4">${fld('Name', `ab.kontakte.${i}.name`)}${fld('Rolle', `ab.kontakte.${i}.rolle`, { ph: 'z. B. Trauzeugin' })}${fld('Telefon', `ab.kontakte.${i}.telefon`, { type: 'tel' })}<button class="ib" data-act="abKontDel" data-i="${i}" aria-label="Entfernen">${ico('x')}</button></div>`).join('')}<button class="btn ghost sm" data-act="abKontAdd">+ Ansprechperson</button>`;
function musikHtml(g) {
  const songs = songsVon(g), no = nogoTreffer(g), m = S().musik;
  const warn = no.length ? `<p class="hintbox bad"><b>No-Go in den Titeln:</b> ${no.map(s => esc(s.text)).join(', ')}</p>` : '';
  if (!songs.length) return warn + '<p class="small mut">Keine Lieder hinterlegt – Lieder aus Programmpunkten, Musikwünschen und der Playlist-Vorlage werden mit deiner Musikbibliothek abgeglichen.</p>';
  if (!(m && m.anzahl)) return warn + `<p class="small mut">${songs.length} Lieder. Für den Abgleich lies einmal deinen Ordner „DJ RAPHX I Musikbibliothek“ ein: <a href="#musik">Musik → Bibliothek einlesen</a>.</p>`;
  if (!BIB.geladen) { bibLaden().then(ok => { if (ok && CX.g === g) { const el = $('#abMusik'); if (el) el.innerHTML = musikHtml(g); } }); return warn + '<p class="small mut">Abgleich mit der Musikbibliothek läuft …</p>'; }
  const r = songs.map(s => ({ s, ...abgleich(s.text, s.version) })), fehlt = r.filter(x => x.status !== 'da'), G = gekauft();
  const offen = fehlt.filter(x => !G[kaufKey(x.s)]);
  return warn + `<p class="small ${offen.length ? '' : 'okc'}">${r.length - fehlt.length} von ${r.length} Liedern in der Bibliothek${offen.length ? ` · <b>${offen.length} fehlen</b>` : ' ✓'} <span class="mut">(Stand ${fmtD(m.datum)})</span></p>
    ${fehlt.length ? `<div class="kauf">${fehlt.map(einkaufZeile).join('')}</div>` : ''}`;
}
const einkaufZeile = x => { const k = kaufKey(x.s), G = gekauft(); return `<div class="kz${G[k] ? ' done' : ''}"><div><b>${esc(x.s.text)}</b>${x.s.version ? ` <small>${esc(x.s.version)}</small>` : ''}<small class="mut">${esc(x.s.quelle)}${x.status === 'version' ? ' · Lied da, Version fehlt' : ''}</small></div><a class="btn ghost sm" href="${esc(beatport(x.s))}" target="_blank" rel="noopener noreferrer">Beatport</a><label class="tog sm"><input type="checkbox" data-act="kaufHaken" data-k="${esc(k)}"${G[k] ? ' checked' : ''}><span></span>gekauft</label></div>`; };
function wetterHtml(g) {
  const a = ablaufVon(g); if (!a.outdoor) return '';
  const tage = S().wetterTage ?? 3, ab = addDays(g.datum, -tage);
  return `${fld('Ausweichvariante bei Schlechtwetter', 'ab.schlechtwetter', { type: 'area', rows: 3, ph: 'z. B. Zelt bereitstellen lassen, Aufbau im Wintergarten statt auf der Terrasse, Strom über Kabeltrommel aus dem Saal' })}
    <div class="row"><span class="small ${a.wetterGeprueft && a.wetterGeprueft >= ab ? 'okc' : 'mut'}">${a.wetterGeprueft && a.wetterGeprueft >= ab ? `Wetterbericht geprüft am ${fmtD(a.wetterGeprueft)} ✓` : `Erinnerung ab ${fmtD(ab)} (${tage} Tage vorher)`}</span><button class="btn ghost sm" data-act="wetterOk">Wetterbericht geprüft</button></div>`;
}
function diffHtml(g) {
  const a = ablaufVon(g), ae = aenderungen(g);
  if (!a.basis) return hatInhalt(a) ? `<p class="small mut">Noch kein Stand festgehalten. Halte den besprochenen Stand fest – danach zeigt die App jede Änderung (Uhrzeit, Lied, Version, Ansprechperson) alt und neu nebeneinander.</p><button class="btn ghost sm" data-act="absprache">Stand als Absprache festhalten</button>` : '<p class="small mut">Noch nichts besprochen.</p>';
  if (!ae.length) return `<p class="small okc">Keine Änderungen seit der Absprache vom ${fmtD(a.basis.datum)} ✓</p>`;
  return `<p class="small">Seit der Absprache vom <b>${fmtD(a.basis.datum)}</b> geändert:</p>
    <div class="diff"><div class="dh"><span></span><span>Vorher</span><span>Jetzt</span><span></span></div>${ae.map(c => `<div class="dr"><span class="dl">${esc(c.label)}</span><span class="alt">${c.alt ? esc(c.alt) : '<i>—</i>'}</span><span class="neu">${c.neu ? esc(c.neu) : '<i>entfernt</i>'}</span><button class="btn ghost sm" data-act="aendOk" data-k="${esc(c.k)}">gesehen</button></div>`).join('')}</div>
    <div class="row"><button class="btn ghost sm" data-act="absprache">Alle gesehen – neue Absprache</button></div>`;
}
const neuZeichnen = () => { const g = CX.g, el = $('#sec-ablauf'); if (g && el) { el.innerHTML = ablaufInhalt(g); kopfNeu(g); } };
const teil = (id, html) => { const el = $('#' + id); if (el) el.innerHTML = html; };

HOOKS.ab = (p, v, e) => {
  const g = CX.g; if (!g) return;
  if (p === 'ab.outdoor') return teil('abWetter', wetterHtml(g));
  if (/^ab\.(gaesteAb|aufbauMin|fahrzeitMin|puffer)$/.test(p)) { const el = $('#abZeit'); if (el) el.textContent = zeitplanText(zeitplan(g)); return; }
  clearTimeout(HOOKS._abT);
  HOOKS._abT = setTimeout(() => { if (CX.g !== g) return; teil('abDiff', diffHtml(g)); kopfNeu(g); if (/^ab\.(wuensche|nogos|playlist)/.test(p)) teil('abMusik', musikHtml(g)); }, e && e.type === 'change' ? 0 : 600);
};

// Programmpunkt bearbeiten (Dialog – am Handy gut bedienbar)
function apModal(p, neu) {
  CX.ap = p;
  modal(`<h2>${neu ? 'Neuer Programmpunkt' : 'Programmpunkt'}</h2>
    <div class="f2">${fld('Programmpunkt', 'ap.titel', { ph: 'z. B. Eröffnungstanz' })}${fld('Uhrzeit (ca.)', 'ap.zeit', { type: 'time' })}</div>
    ${fld('Lied (Interpret – Titel)', 'ap.song', { ph: 'z. B. Ed Sheeran – Perfect' })}
    <div class="f3">${fld('Version', 'ap.version', { ph: 'z. B. Akustikversion' })}${fld('Start ab', 'ap.start', { ph: 'z. B. 0:18' })}${fld('Auf Zeichen von', 'ap.zeichen', { ph: 'z. B. der Braut' })}</div>
    ${fld('Notiz', 'ap.notiz', { type: 'area', rows: 2 })}
    <p class="small mut">Am Handy: <b id="apVor">${esc(punktZeile(p) || '…')}</b></p>
    <div class="row end">${neu ? '' : '<button class="btn ghost danger sm" data-act="apDel">Löschen</button>'}<button class="btn grad" data-act="mclose">Fertig</button></div>`, { onclose: () => apZu(p) });
}
HOOKS.ap = () => { const el = $('#apVor'); if (el) el.textContent = punktZeile(CX.ap) || '…'; };
function apZu(p) {
  const g = CX.g, a = ablaufVon(g);
  if (!a.punkte.includes(p) && (p.titel || p.song || p.zeit)) a.punkte.push(p);
  save(); teil('abPunkte', punkteHtml(g)); teil('abDiff', diffHtml(g)); teil('abMusik', musikHtml(g)); kopfNeu(g);
}
ACT.apNeu = () => apModal({ id: uid(), zeit: '', titel: '', song: '', version: '', start: '', zeichen: '', notiz: '' }, true);
ACT.apEdit = el => { const p = ablaufVon(CX.g).punkte.find(x => x.id === el.dataset.id); if (p) apModal(p); };
ACT.apDel = async () => {
  const g = CX.g, a = ablaufVon(g), p = CX.ap;
  const w = $('#modalRoot').lastElementChild; if (w) w._onclose = null; closeModal();
  a.punkte = a.punkte.filter(x => x !== p); save(); neuZeichnen();
};
ACT.apStandard = () => {
  const g = CX.g, a = ablaufVon(g);
  for (const [titel, version, start, zeichen] of STANDARD[g.art] || []) a.punkte.push({ id: uid(), zeit: '', titel, song: '', version, start: start === '0:00' ? '' : start, zeichen, notiz: '' });
  save(); neuZeichnen();
};
ACT.abKontAdd = () => { const a = ablaufVon(CX.g); a.kontakte.push({ id: uid(), name: '', rolle: '', telefon: '' }); teil('abKont', kontHtml(a)); };
ACT.abKontDel = el => { const g = CX.g, a = ablaufVon(g); a.kontakte.splice(+el.dataset.i, 1); save(); teil('abKont', kontHtml(a)); teil('abDiff', diffHtml(g)); };
ACT.absprache = () => { const g = CX.g, a = ablaufVon(g); a.basis = stand(a); log(g, 'Ablauf als Absprache festgehalten'); save(); neuZeichnen(); kopfNeu(g); };
ACT.aendOk = el => { const g = CX.g, c = aenderungen(g).find(x => x.k === el.dataset.k); if (!c) return; gesehen(g, c); save(); teil('abDiff', diffHtml(g)); if (!aenderungen(g).length) neuZeichnen(); kopfNeu(g); };
const kopfNeu = g => { const h = $('#gigHead'); if (h) h.outerHTML = gigHead(g); };
ACT.kaufHaken = el => { const G = gekauft(); if (el.checked) G[el.dataset.k] = todayISO(); else delete G[el.dataset.k]; save(); el.closest('.kz')?.classList.toggle('done', el.checked); };
ACT.wetterOk = () => { const g = CX.g; ablaufVon(g).wetterGeprueft = todayISO(); log(g, 'Wetterbericht geprüft'); save(); teil('abWetter', wetterHtml(g)); };

// ===== Kunden-Fragebogen (geheimer Link) =====
const FB = { antworten: new Map(), zeit: 0, laedt: null };
async function fbAbrufen(force) {
  if (!force && Date.now() - FB.zeit < 60000) return false;
  if (FB.laedt) return FB.laedt;
  FB.laedt = (async () => {
    try {
      const r = await fetch(API, { credentials: 'same-origin', cache: 'no-store' }); if (!r.ok) return false;
      const j = await r.json(); FB.antworten = new Map((j.antworten || []).filter(x => x.antwort && x.eingereicht).map(x => [x.gigId, x])); FB.zeit = Date.now(); return true;
    } catch (e) { return false; } finally { FB.laedt = null; }
  })();
  return FB.laedt;
}
function fbNeu(g) {
  const a = g.ablauf, x = FB.antworten.get(g.id);
  return a && a.fb && x && x.eingereicht !== a.fb.uebernommen ? x : null;
}
const fbLink = a => location.origin + '/fragebogen/' + a.fb.token;
function fbVorlage(g) {
  const a = ablaufVon(g), k = kundeVon(D, g);
  return { titel: `${artLabel(g.art)}${g.location && g.location.name ? ' · ' + g.location.name : ''}`, datum: g.datumOffen ? '' : fmtDL(g.datum), kunde: k.name || '', dj: S().firma.name || 'DJ RaphX', punkte: sortiert(g), kontakte: a.kontakte, wuensche: a.wuensche, nogos: a.nogos, playlistLink: a.playlistLink, nachricht: '' };
}
async function fbPost(g, neu) {
  const r = await fetch(API, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gigId: g.id, vorlage: fbVorlage(g), neu: !!neu }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Fragebogen konnte nicht gespeichert werden');
  return j.token;
}
function fbHtml(g) {
  const a = ablaufVon(g), x = FB.antworten.get(g.id);
  if (!a.fb) return `<p class="small mut">Der Kunde trägt Ablauf, Programmpunkte, Musikwünsche, No-Gos und Ansprechpersonen selbst ein – über einen geheimen Link, ohne Login. Die Antworten landen direkt hier beim Gig.</p><button class="btn ghost sm" data-act="fbErstellen">Fragebogen-Link erstellen</button>`;
  return `<div class="fblink"><input readonly value="${esc(fbLink(a))}" aria-label="Fragebogen-Link"><button class="btn ghost sm" data-act="fbKopieren">Kopieren</button><button class="btn grad sm" data-act="fbSenden">${ico('mail')} Senden</button></div>
    <p class="small mut">Erstellt am ${fmtD(a.fb.erstellt)}${x ? ` · zuletzt beantwortet ${esc(x.eingereicht)}${a.fb.uebernommen === x.eingereicht ? ' – übernommen ✓' : ''}` : ' · noch nicht beantwortet'} · <button class="lnk" data-act="fbAktualisieren">Antworten abrufen</button> · <button class="lnk" data-act="fbErneuern">Neuen Link</button> · <button class="lnk" data-act="fbAus">Link deaktivieren</button></p>`;
}
const fbFehler = e => toast(e.message || 'Fragebogen nicht erreichbar', 'err');
ACT.fbErstellen = async () => { const g = CX.g; try { const t = await fbPost(g, true); ablaufVon(g).fb = { token: t, erstellt: todayISO(), uebernommen: '' }; log(g, 'Fragebogen-Link erstellt'); save(); teil('abFb', fbHtml(g)); } catch (e) { fbFehler(e); } };
ACT.fbErneuern = async () => {
  const g = CX.g; if (!(await frage('Neuen Link erstellen?', 'Der bisherige Link funktioniert danach nicht mehr. Bereits gesendete Antworten bleiben erhalten.', 'Neuen Link erstellen'))) return;
  try { const t = await fbPost(g, true); Object.assign(ablaufVon(g).fb, { token: t, erstellt: todayISO() }); log(g, 'Fragebogen-Link erneuert'); save(); teil('abFb', fbHtml(g)); } catch (e) { fbFehler(e); }
};
ACT.fbAus = async () => {
  const g = CX.g; if (!(await frage('Link deaktivieren?', 'Der Kunde kann den Fragebogen danach nicht mehr öffnen. Noch nicht übernommene Antworten gehen verloren.', 'Deaktivieren', { danger: true }))) return;
  try { const r = await fetch(API + '?gig=' + encodeURIComponent(g.id), { method: 'DELETE', credentials: 'same-origin' }); if (!r.ok) throw new Error('Deaktivieren fehlgeschlagen'); ablaufVon(g).fb = null; FB.antworten.delete(g.id); log(g, 'Fragebogen-Link deaktiviert'); save(); neuZeichnen(); } catch (e) { fbFehler(e); }
};
ACT.fbKopieren = async () => { try { await navigator.clipboard.writeText(fbLink(ablaufVon(CX.g))); toast('Link kopiert.'); } catch (e) { const i = $('#abFb input'); if (i) { i.select(); toast('Link markiert – jetzt kopieren.'); } } };
ACT.fbSenden = async () => {
  const g = CX.g, a = ablaufVon(g), k = kundeVon(D, g);
  try { await fbPost(g, false); } catch (e) { return fbFehler(e); }
  const t = vorlage('fragebogen', g, { link: fbLink(a) });
  EXT.mailModal({ titel: 'Fragebogen senden', to: k.email, subject: t.subject, body: t.body, files: [], onSent: (kanal, an) => { a.fb.gesendet = todayISO(); log(g, `Fragebogen gesendet an ${an}`); save(); } });
};
ACT.fbAktualisieren = async () => { const g = CX.g; await fbAbrufen(true); neuZeichnen(); toast(fbNeu(g) ? 'Neue Antworten vorhanden.' : 'Keine neuen Antworten.'); };
ACT.fbUebernehmen = () => {
  const g = CX.g, x = fbNeu(g); if (!x) return;
  const n = x.antwort;
  modal(`<h2>Angaben aus dem Fragebogen</h2><p class="small mut">Gesendet am ${esc(x.eingereicht)}${x.anzahl > 1 ? ` · ${x.anzahl}× bearbeitet` : ''}</p>
    ${n.nachricht ? `<p class="hintbox"><b>Nachricht:</b> ${esc(n.nachricht)}</p>` : ''}
    <div class="list">${(n.punkte || []).map(p => `<div class="pp static"><span class="ppz">${esc(p.zeit || '–')}</span><span class="ppt"><b>${esc(punktZeile(p))}</b>${p.song ? `<small>♪ ${esc(p.song)}</small>` : ''}</span></div>`).join('') || '<p class="small mut">Keine Programmpunkte.</p>'}</div>
    ${(n.kontakte || []).length ? `<p class="small"><b>Ansprechpersonen:</b> ${n.kontakte.map(k => esc([k.name, k.rolle, k.telefon].filter(Boolean).join(', '))).join(' · ')}</p>` : ''}
    ${n.wuensche ? `<p class="small"><b>Wünsche:</b> ${esc(zeilenAus(n.wuensche).length)} Titel</p>` : ''}${n.nogos ? `<p class="small"><b>No-Gos:</b> ${esc(n.nogos)}</p>` : ''}${n.playlistLink ? `<p class="small"><b>Playlist:</b> ${esc(n.playlistLink)}</p>` : ''}
    <p class="small mut">Beim Übernehmen ersetzen diese Angaben Programmpunkte, Ansprechpersonen und Musikwünsche im Gig. Was sich gegenüber der letzten Absprache ändert, siehst du danach alt und neu nebeneinander.</p>
    <div class="row end"><button class="btn ghost" data-act="mclose">Später</button><button class="btn grad" data-act="fbJa">Übernehmen</button></div>`, { wide: true, nofocus: true });
};
ACT.fbJa = () => {
  const g = CX.g, x = fbNeu(g), a = ablaufVon(g); if (!x) return closeModal();
  const n = x.antwort, vorher = hatInhalt(a) ? stand(a) : null;
  if (!a.basis && vorher) a.basis = vorher;
  a.punkte = (n.punkte || []).map(p => ({ ...p })); a.kontakte = (n.kontakte || []).map(k => ({ ...k }));
  a.wuensche = n.wuensche || ''; a.nogos = n.nogos || ''; a.playlistLink = n.playlistLink || '';
  if (!a.basis) a.basis = stand(a);
  a.fb.uebernommen = x.eingereicht; if (n.nachricht) a.kundenNachricht = n.nachricht;
  log(g, `Fragebogen übernommen (gesendet ${x.eingereicht})${n.nachricht ? ' – Nachricht: ' + n.nachricht.slice(0, 200) : ''}`);
  save(); closeModal(); neuZeichnen(); toast('Fragebogen übernommen.');
};

// ===== PDFs =====
async function ablaufPdfBytes(g, ctx0) {
  const ctx = ctx0 || await neuesPDF(D), { K, M, W } = ctx, a = ablaufVon(g), k = kundeVon(D, g), loc = locationVon(g), z = zeitplan(g);
  ctx.newPage('Ablaufplan', `${artLabel(g.art)} · ${g.datumOffen ? 'Datum offen' : fmtD(g.datum)}`);
  const kv = (l, v) => { if (!v) return; ctx.ensure(14); ctx.text(l, M, ctx.y, { bold: true, size: 9.5 }); ctx.para(v, M + 120, W - 2 * M - 120); };
  const titel = t => { ctx.ensure(40); ctx.y -= 10; ctx.text(t.toUpperCase(), M, ctx.y, { bold: true, size: 10.5, color: K.violet }); ctx.y -= 6; ctx.hline(ctx.y); ctx.y -= 14; };
  kv('Veranstaltung', `${artLabel(g.art)} – ${k.name || ''}`);
  kv('Datum', g.datumOffen ? 'noch offen' : `${fmtDL(g.datum)}, ${g.beginn || '–'}–${g.ende || '–'} Uhr`);
  kv('Location', [g.location && g.location.name, g.location && g.location.adresse].filter(Boolean).join(', '));
  if (z) kv('Zeitplan', zeitplanText(z));
  if (loc) kv('Vor Ort', [loc.ladezone && 'Ladezone: ' + loc.ladezone, loc.strom && 'Strom: ' + loc.strom, loc.sperrstunde && 'Sperrstunde ' + loc.sperrstunde, loc.lautstaerke && 'Lautstärke: ' + loc.lautstaerke].filter(Boolean).join(' · '));
  titel('Programm');
  const L = sortiert(g);
  if (!L.length) ctx.para('Noch keine Programmpunkte.', M, W - 2 * M, { color: K.mut });
  for (const p of L) {
    ctx.ensure(34); const y0 = ctx.y;
    ctx.text(p.zeit || '–', M, y0, { bold: true, size: 11 });
    ctx.para(punktZeile(p) || 'Programmpunkt', M + 52, W - 2 * M - 52, { bold: true, size: 10.5 });
    if (p.song) ctx.para('Lied: ' + p.song, M + 52, W - 2 * M - 52, { size: 9.5 });
    if (p.notiz) ctx.para(p.notiz, M + 52, W - 2 * M - 52, { size: 9, color: K.mut });
    ctx.y -= 4; ctx.hline(ctx.y + 6, M + 52); ctx.y -= 4;
  }
  titel('Kontakte vor Ort');
  for (const r of kontakteVorOrt(g)) { ctx.ensure(14); ctx.text(r.name, M, ctx.y, { bold: true }); ctx.text(r.rolle || '', M + 170, ctx.y, { color: K.mut }); ctx.text(r.telefon || '', W - M, ctx.y, { align: 'right' }); ctx.y -= 15; }
  if (!kontakteVorOrt(g).length) ctx.para('Keine Kontakte hinterlegt.', M, W - 2 * M, { color: K.mut });
  titel('Musik');
  kv('Playlist', a.playlistLink || (playlistVon(g) ? 'Vorlage ' + playlistVon(g).name : ''));
  kv('No-Gos', a.nogos);
  const w = zeilenAus(a.wuensche); if (w.length) kv('Wünsche', w.join(' · '));
  if (a.outdoor) { titel('Schlechtwetterplan'); ctx.para(a.schlechtwetter || 'Noch keine Ausweichvariante hinterlegt.', M, W - 2 * M, { color: a.schlechtwetter ? K.ink : K.mut }); }
  if (!ctx0) { ctx.footer(); return ctx.doc.save(); }
  return ctx;
}
function kontakteVorOrt(g) {
  const a = ablaufVon(g), loc = locationVon(g), k = kundeVon(D, g), out = [];
  for (const x of a.kontakte) if (x.name || x.telefon) out.push({ name: x.name || 'Kontakt', rolle: x.rolle || 'Ansprechperson', telefon: x.telefon });
  if (k.telefon || k.name) out.push({ name: k.name || 'Kunde', rolle: 'Kunde', telefon: k.telefon || '' });
  for (const x of (loc && loc.kontakte) || []) if (x.name || x.telefon) out.push({ name: x.name || loc.name, rolle: [x.rolle, loc.name].filter(Boolean).join(' · '), telefon: x.telefon });
  return out;
}
async function technikPdf(g) {
  const ctx = await neuesPDF(D), { K, M, W } = ctx;
  ctx.newPage('Technical Rider', `${artLabel(g.art)} · ${fmtD(g.datum)}`);
  if ((S().rider || '').trim()) { ctx.para(S().rider, M, W - 2 * M, { size: 9.5 }); ctx.y -= 8; }
  ctx.text('TECHNIK-CHECK', M, ctx.y, { bold: true, size: 10.5, color: K.violet }); ctx.y -= 6; ctx.hline(ctx.y); ctx.y -= 14;
  const Q = { aus: 'nicht gebraucht', location: 'vor Ort vorhanden', show: 'Showtechnik-Firma', eigen: 'bringt der DJ mit' };
  for (const t of techCheck(g)) { ctx.ensure(14); ctx.text(t.label, M, ctx.y); ctx.text(Q[t.quelle] + (t.offen ? ' (vor Ort klären)' : ''), M + 220, ctx.y, { color: t.offen ? K.violet : K.ink }); ctx.y -= 15; }
  ctx.newPage('Packliste', `${artLabel(g.art)} · ${fmtD(g.datum)}`);
  const P = g.pack || { ein: {} }, items = packItems(g);
  let gr = null;
  for (const i of items) {
    if (i.gruppe !== gr) { gr = i.gruppe; ctx.ensure(30); ctx.y -= 6; ctx.text((({ basis: 'Immer dabei', extra: 'Weitere Teile' })[gr] || (techCheck(g).find(t => t.k === gr) || {}).label || gr).toUpperCase(), M, ctx.y, { bold: true, size: 9.5, color: K.violet }); ctx.y -= 14; }
    ctx.ensure(14); const x = M + (i.zub ? 16 : 0);
    ctx.page.drawRectangle({ x, y: ctx.y - 1.5, width: 8, height: 8, borderColor: K.ink, borderWidth: 0.8 });
    if (P.ein && P.ein[i.key]) ctx.text('x', x + 1.6, ctx.y, { size: 8, bold: true });
    ctx.text(i.text + (i.warn ? ' – ' + i.warn : ''), x + 14, ctx.y, { size: 9.5, color: i.zub ? K.mut : K.ink }); ctx.y -= 14;
  }
  if (!items.length) ctx.para('Keine Teile auf der Packliste.', M, W - 2 * M, { color: K.mut });
  ctx.footer(); return ctx.doc.save();
}
async function mappeBytes(g) {
  const L = await pdfLib(), out = await L.PDFDocument.create(), teile = [];
  const an = g.angebot;
  if (an) {
    let b = null;
    if (an.signiert && an.signiert.datei) b = await Store.getFile(an.signiert.datei);
    if (!b && an.datei) b = await Store.getFile(an.datei);
    if (!b) b = await briefAngebot(D, g);
    teile.push(b);
  }
  teile.push(await ablaufPdfBytes(g), await technikPdf(g));
  for (const b of teile) { const src = await L.PDFDocument.load(b, { ignoreEncryption: true }); const ps = await out.copyPages(src, src.getPageIndices()); ps.forEach(p => out.addPage(p)); }
  out.setTitle(`Gig-Mappe ${gigTitel(g)}`);
  return out.save();
}
const dName = g => `${g.datum || 'offen'} ${artLabel(g.art)} ${(kundeVon(D, g).name || '').replace(/[\\/:*?"<>|]/g, '')}`.trim();
ACT.ablaufPdf = el => EXT.mitLaden(el, async () => EXT.vorschau('Ablaufplan', await ablaufPdfBytes(CX.g), `Ablaufplan ${dName(CX.g)}.pdf`));
ACT.mappePdf = el => EXT.mitLaden(el, async () => EXT.vorschau('Gig-Mappe', await mappeBytes(CX.g), `Gig-Mappe ${dName(CX.g)}.pdf`));

// ===== Ansicht „Musik“: Bibliothek, Einkaufsliste, Playlist-Vorlagen =====
VIEWS.musik = () => {
  CX.s = D.settings;
  const m = S().musik;
  plists().forEach(p => { if (p.artText == null) p.artText = (p.arten || []).join(', '); });
  return `<section class="hero"><h1>Musik</h1></section>
    <section class="card"><div class="ch"><h2>Musikbibliothek</h2>${m && m.anzahl ? chip(`${m.anzahl.toLocaleString('de-AT')} Titel`, 'green') : chip('nicht eingelesen', 'amber')}</div>
      <p class="small mut">Wähle deinen Ordner „DJ RAPHX I Musikbibliothek“. Es werden nur die <b>Dateinamen</b> gelesen und gespeichert – keine Musikdateien hochgeladen. Funktioniert am Mac (Chrome, Safari, Edge); nach dem Kauf neuer Titel einfach erneut einlesen.</p>
      ${m && m.anzahl ? `<p class="small">Stand ${fmtD(m.datum)}${m.ordner ? ` · Ordner „${esc(m.ordner)}“` : ''}</p>` : ''}
      <div class="row"><label class="btn grad sm">${ico('down')} Ordner einlesen<input type="file" id="bibIn" webkitdirectory directory multiple hidden></label></div></section>
    <section class="card"><div class="ch"><h2>Einkaufsliste</h2><span class="small mut">kommende Gigs · fehlende Titel</span></div><div id="musEinkauf"><p class="small mut">Wird abgeglichen …</p></div></section>
    <section class="card" id="plCard"><div class="ch"><h2>Playlist-Vorlagen</h2></div><p class="small mut">Eigene Vorlagen, z. B. für Hochzeit, 18er und Firmenfeier – ein Titel pro Zeile („Interpret – Titel“). Die Vorlage wird beim Gig automatisch nach der Veranstaltungsart gewählt und mit der Bibliothek abgeglichen.</p>
      ${plists().map((p, i) => `<div class="plv"><div class="f2">${fld('Name', `s.playlists.${i}.name`)}${fld('Automatisch für', `s.playlists.${i}.artText`, { ph: 'z. B. hochzeit', hint: 'Veranstaltungsart(en), mit Komma' })}</div>${fld('Titel', `s.playlists.${i}.titel`, { type: 'area', rows: 6, ph: 'Interpret – Titel' })}<button class="btn ghost sm danger" data-act="plDel" data-i="${i}">Vorlage löschen</button></div>`).join('')}
      <button class="btn ghost sm" data-act="plNeu">+ Playlist-Vorlage</button></section>`;
};
AFTER.musik = async () => {
  const inp = $('#bibIn'); if (inp) inp.onchange = () => bibEinlesen(inp.files);
  const el = $('#musEinkauf'); if (!el) return;
  if (!(S().musik && S().musik.anzahl)) { el.innerHTML = '<p class="small mut">Bitte zuerst die Musikbibliothek einlesen.</p>'; return; }
  await bibLaden(); if (!$('#musEinkauf')) return;
  const h = todayISO(), gigs = D.gigs.filter(g => !g.abgesagt && !g.datumOffen && g.datum >= h && g.datum <= addDays(h, 120) && beauftragt(g)).sort((a, b) => a.datum.localeCompare(b.datum));
  const bl = gigs.map(g => ({ g, f: songsVon(g).map(s => ({ s, ...abgleich(s.text, s.version) })).filter(x => x.status !== 'da') })).filter(x => x.f.length);
  $('#musEinkauf').innerHTML = bl.length ? bl.map(({ g, f }) => `<div class="kgig"><a class="lrow" href="#gig-${g.id}">${dateTile(g.datum)}<div class="tx"><b>${esc(gigTitel(g))}</b><span>${f.length} fehlende${f.length === 1 ? 'r' : ''} Titel</span></div><span class="mut">→</span></a><div class="kauf">${f.map(einkaufZeile).join('')}</div></div>`).join('') : '<p class="small okc">Alle Titel der kommenden Gigs sind in der Bibliothek ✓</p>';
};
const altS = HOOKS.s;
HOOKS.s = (p, v, e) => {
  const m = /^s\.playlists\.(\d+)\.artText$/.exec(p);
  if (m) { const pl = plists()[+m[1]]; pl.arten = String(v || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean); }
  return altS && altS(p, v, e);
};
ACT.plNeu = () => { plists().push({ id: uid(), name: 'Neue Vorlage', arten: [], artText: '', titel: '' }); save(); render(); };
ACT.plDel = async el => { const p = plists()[+el.dataset.i]; if (!(await frage('Vorlage löschen?', `„${esc(p.name)}“ wird gelöscht.`, 'Löschen', { danger: true }))) return; plists().splice(+el.dataset.i, 1); save(); render(); };
async function bibEinlesen(files) {
  const L = [...(files || [])]; if (!L.length) return;
  const namen = [...new Set(L.filter(f => AUDIO.test(f.name)).map(f => f.name.replace(/\.[^.]+$/, '')))].sort((a, b) => a.localeCompare(b));
  const ordner = ((L[0].webkitRelativePath || '').split('/')[0]) || '';
  if (!namen.length) return toast('Im gewählten Ordner wurden keine Musikdateien gefunden.', 'err');
  if (ordner && !/musikbibliothek/i.test(ordner) && !(await frage('Anderer Ordner?', `Gewählt wurde „${esc(ordner)}“ (${namen.length} Titel) – nicht „DJ RAPHX I Musikbibliothek“. Trotzdem verwenden?`, 'Verwenden'))) return;
  try {
    await Store.putFile('dokumente/musikbibliothek.json', JSON.stringify({ ordner, datum: todayISO(), dateien: namen }));
    bibIndex(namen); S().musik = { anzahl: namen.length, datum: todayISO(), ordner }; save(); toast(`${namen.length} Titel eingelesen.`); rerenderCurrent();
  } catch (e) { toast(e.message || 'Speichern fehlgeschlagen', 'err'); }
}

// ===== Übersicht & Einstellungen =====
function startTodos() {
  const h = todayISO(), out = [], tage = S().wetterTage ?? 3;
  for (const g of D.gigs) {
    if (g.abgesagt || g.datumOffen || !g.ablauf) continue;
    const a = g.ablauf;
    if (fbNeu(g)) out.push(`<a class="todoRow" href="#gig-${g.id}" data-sec="ablauf">${dateTile(g.datum)}<div class="tx"><b>${esc(gigTitel(g))}</b><span>Fragebogen beantwortet</span></div><span class="act">Übernehmen →</span></a>`);
    if (a.outdoor && beauftragt(g) && g.datum >= h && g.datum <= addDays(h, tage) && !(a.wetterGeprueft && a.wetterGeprueft >= addDays(g.datum, -tage)))
      out.push(`<a class="todoRow warn" href="#gig-${g.id}" data-sec="ablauf">${dateTile(g.datum)}<div class="tx"><b>${esc(gigTitel(g))}</b><span>Outdoor${a.schlechtwetter ? ' · Ausweichvariante: ' + esc(a.schlechtwetter.slice(0, 60)) : ' · keine Ausweichvariante hinterlegt'}</span></div><span class="act">Wetterbericht prüfen →</span></a>`);
  }
  if (Date.now() - FB.zeit > 60000 && D.gigs.some(g => g.ablauf && g.ablauf.fb)) fbAbrufen().then(ok => { if (ok && (location.hash === '' || location.hash === '#start') && D.gigs.some(g => fbNeu(g))) render(); });
  return out.length ? `<section class="todo">${out.join('')}</section>` : '';
}
function einstKarte() {
  return `<section class="card"><div class="ch"><h2>Ablauf, Musik & Gig-Mappe</h2></div>
    <div class="f3">${fld('Aufbauzeit Standard (Min.)', 's.aufbauMin', { t: 'numOpt', ph: '90' })}${fld('Puffer vor dem Aufbau (Min.)', 's.pufferMin', { t: 'numOpt', ph: '15' })}${fld('Wetter-Erinnerung (Tage vorher)', 's.wetterTage', { t: 'numOpt', ph: '3' })}</div>
    ${fld('Technical Rider (für die Gig-Mappe)', 's.rider', { type: 'area', rows: 5, ph: 'z. B. Stromanschluss 230 V (2 getrennte Kreise) max. 5 m vom DJ-Platz · DJ-Tisch 2 × 1 m, stabil, auf Hüfthöhe · Aufbauzeit 90 Min. · Zufahrt bis zum Eingang' })}
    <p class="small mut">Playlist-Vorlagen und die Musikbibliothek findest du unter <a href="#musik">Musik</a>.</p></section>`;
}

// Verbindung zur Oberfläche
EXT.ablaufKarte = ablaufKarte;
(EXT.startTodos = EXT.startTodos || []).push(startTodos);
(EXT.einst = EXT.einst || []).push(einstKarte);
(EXT.nachGigLive = EXT.nachGigLive || []).push(g => { if (g.ablauf && g.ablauf.fb && Date.now() - FB.zeit > 60000) fbAbrufen().then(ok => { if (ok && CX.g === g && fbNeu(g)) neuZeichnen(); }); });
(EXT.kopfChips = EXT.kopfChips || []).push(g => { const n = g.ablauf ? aenderungen(g).length : 0; return n ? `<button class="chip amber" data-act="scrollSec" data-sec="ablauf">${n} Ablauf-Änderung${n === 1 ? '' : 'en'}</button>` : ''; });

export { ablaufVon, kontakteVorOrt, punktZeile, sortiert, zMin, zeitplan, zeitplanText };
