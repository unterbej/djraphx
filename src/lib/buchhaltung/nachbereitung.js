// DJ RaphX Buchhaltung – Nachbereitung & Kundenpflege: Notizen nach dem Gig (mit Location-Erinnerung), Setlist aus Rekordbox,
// Dankes-Mail mit Google-Bewertung, Hochzeitstag-Erinnerung, Instagram-Grafik, Kundenwert & Stammkunden mit Geburtstagen
import { $, D, esc, toast } from './base.js';
import { FOTO, addDays, artLabel, beauftragt, eur, fmtD, fmtDL, gigWerte, todayISO } from './core.js';
import { drawLogo, kundeVon } from './docs.js';
import { vorlage } from './kommunikation.js';
import { ACT, CX, EXT, HOOKS, VIEWS, chip, dateTile, fld, gigTitel, ico, log, modal, render, renderGigLive, save } from './ui.js';

const S = () => D.settings;
const nachVon = g => (g.nach = g.nach || { stimmung: '', publikum: '', locationNotiz: '', notiz: '', danke: '', jahrestage: {} });
const STIMMUNG = [['', '– noch nicht bewertet –'], ['5', '★★★★★ Grandios'], ['4', '★★★★ Sehr gut'], ['3', '★★★ Gut'], ['2', '★★ Zäh'], ['1', '★ Schwierig']];
const vorbei = g => g.datum <= todayISO();
const normOrt = s => String(s || '').toLowerCase().replace(/[^a-z0-9äöüß]+/g, ' ').trim();
// gleiche Location: verknüpfte Location-ID oder gleicher Name
const gleicherOrt = (a, b) => a !== b && ((a.locationId && a.locationId === b.locationId) || (normOrt(a.location && a.location.name) && normOrt(a.location && a.location.name) === normOrt(b.location && b.location.name)));
function fruehereNotizen(g) {
  return D.gigs.filter(x => gleicherOrt(g, x) && x.nach && (x.nach.locationNotiz || x.nach.notiz || x.nach.publikum) && x.datum < g.datum).sort((a, b) => b.datum.localeCompare(a.datum)).slice(0, 4);
}
const notizHtml = L => L.map(x => `<div class="lnotiz"><b>${fmtD(x.datum)} · ${esc(gigTitel(x))}</b>${x.nach.stimmung ? ` <span class="mut">${'★'.repeat(+x.nach.stimmung)}</span>` : ''}${x.nach.locationNotiz ? `<p>${esc(x.nach.locationNotiz)}</p>` : ''}${x.nach.publikum ? `<p class="small mut">Publikum: ${esc(x.nach.publikum)}</p>` : ''}${x.nach.notiz ? `<p class="small mut">${esc(x.nach.notiz)}</p>` : ''}</div>`).join('');

// ===== Karte „Nachbereitung“ im Gig =====
function nachKarte(g) {
  if (!beauftragt(g) || g.abgesagt) return '';
  const fr = fruehereNotizen(g);
  if (!vorbei(g)) return fr.length ? `<section class="card" id="sec-nach"><div class="ch"><h2>Erfahrungen an dieser Location</h2></div>${notizHtml(fr)}</section>` : '';
  const n = nachVon(g); CX.nb = n;
  const k = kundeVon(D, g), st = (g.foto && g.foto.status) || 'offen', F = FOTO[st];
  const jt = jahrestagFaellig(g);
  return `<section class="card" id="sec-nach"><div class="ch"><h2>Nachbereitung</h2>${n.danke ? chip('Danke gesendet ' + fmtD(n.danke), 'green') : ''}</div>
    <h3>Notizen nach dem Gig</h3>
    <div class="f2">${fld('Stimmung', 'nb.stimmung', { type: 'select', opts: STIMMUNG })}${fld('Publikum', 'nb.publikum', { ph: 'z. B. 120 Gäste, eher 80er/90er, Tanzfläche ab 22 Uhr voll' })}</div>
    ${fld('Erfahrung mit der Location', 'nb.locationNotiz', { type: 'area', rows: 2, ph: 'z. B. Strom nur an der Bühne, Haustechniker Herr Maier sehr hilfsbereit, Ladezone hinten', hint: 'wird beim nächsten Gig an dieser Location wieder angezeigt' })}
    ${fld('Sonstige Notizen', 'nb.notiz', { type: 'area', rows: 2, ph: 'Was lief gut, was mache ich nächstes Mal anders?' })}
    ${fr.length ? `<details class="small"><summary>Frühere Notizen zu dieser Location (${fr.length})</summary>${notizHtml(fr)}</details>` : ''}
    <h3>Setlist aus Rekordbox</h3><div id="nbSet">${setlistHtml(g)}</div>
    <h3>Kundenpflege</h3>
    <div class="row"><button class="btn grad sm" data-act="nbDanke">${ico('mail')} Dankes-Mail${S().googleBewertung ? ' mit Google-Bewertung' : ''}</button><button class="btn ghost sm" data-act="igGrafik">Instagram-Grafik</button>${jt ? `<button class="btn ghost sm" data-act="nbJahrestag" data-n="${jt}">Gruß zum ${jt}. Hochzeitstag</button>` : ''}</div>
    <p class="small mut">Fotofreigabe: ${chip(F.kurz, F.ton)}${!S().googleBewertung ? ' · Tipp: Hinterlege in den Einstellungen deinen Link zur Google-Bewertung.' : ''}${g.art === 'hochzeit' ? ` · Erinnerung an den Hochzeitstag jedes Jahr am ${fmtD(g.datum).slice(0, 6)}` : ''}${k.geburtstag ? ` · Geburtstag ${esc(fmtD(k.geburtstag).slice(0, 6))}` : ''}</p>
  </section>`;
}
HOOKS.nb = () => {};
ACT.nbDanke = () => {
  const g = CX.g, k = kundeVon(D, g), t = vorlage('danke', g);
  EXT.mailModal({ titel: 'Dankes-Mail', to: k.email, subject: t.subject, body: t.body, files: [], onSent: (kanal, an) => { nachVon(g).danke = todayISO(); log(g, `Dankes-Mail gesendet an ${an}`); save(); renderGigLive(); } });
};

// ===== Setlist aus Rekordbox =====
function setlistHtml(g) {
  const s = g.setlist;
  if (!s || !(s.titel || []).length) return `<p class="small mut">Nach dem Gig in Rekordbox unter „Verlauf“ (History) die Playlist des Abends exportieren – als Textdatei (.txt), M3U8 oder XML – und hier hochladen.</p><label class="btn ghost sm">Setlist importieren<input type="file" accept=".txt,.m3u,.m3u8,.xml,.csv,text/plain,text/xml" data-setlist hidden></label>`;
  return `<p class="small">${s.titel.length} gespielte Titel · importiert ${fmtD(s.importiert)}${s.datei ? ' aus „' + esc(s.datei) + '“' : ''}</p>
    <details><summary class="small">Setlist anzeigen</summary><ol class="setlist">${s.titel.map(t => `<li><b>${esc(t.titel || '')}</b>${t.artist ? ' – ' + esc(t.artist) : ''}${t.bpm ? ` <small class="mut">${esc(t.bpm)} BPM</small>` : ''}${t.key ? ` <small class="mut">${esc(t.key)}</small>` : ''}</li>`).join('')}</ol></details>
    <div class="row"><button class="btn ghost sm" data-act="setKopie">Kopieren</button><label class="btn ghost sm">Neu importieren<input type="file" accept=".txt,.m3u,.m3u8,.xml,.csv,text/plain,text/xml" data-setlist hidden></label><button class="btn ghost sm danger" data-act="setDel">Entfernen</button></div>`;
}
function dekodieren(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  // UTF-16 ohne BOM erkennen (viele Nullbytes)
  let nul = 0; for (let i = 1; i < Math.min(400, bytes.length); i += 2) if (bytes[i] === 0) nul++;
  if (nul > 50) return new TextDecoder('utf-16le').decode(bytes);
  return new TextDecoder('utf-8').decode(bytes).replace(/^﻿/, '');
}
function setlistLesen(text, name) {
  const out = [], kurz = s => String(s || '').trim().slice(0, 200);
  if (/^\s*<\?xml|<DJ_PLAYLISTS/i.test(text)) {
    const x = new DOMParser().parseFromString(text, 'text/xml');
    const coll = new Map([...x.querySelectorAll('COLLECTION > TRACK')].map(t => [t.getAttribute('TrackID'), t]));
    const nodes = [...x.querySelectorAll('NODE[Type="1"]')].filter(n => n.querySelector(':scope > TRACK'));
    const tracks = nodes.length ? [...nodes[nodes.length - 1].querySelectorAll(':scope > TRACK')].map(t => coll.get(t.getAttribute('Key')) || t) : [...coll.values()];
    for (const t of tracks) out.push({ titel: kurz(t.getAttribute('Name')), artist: kurz(t.getAttribute('Artist')), bpm: t.getAttribute('AverageBpm') ? String(Math.round(+t.getAttribute('AverageBpm'))) : '', key: kurz(t.getAttribute('Tonality')) });
  } else if (/^\s*#EXTM3U/i.test(text) || /\.m3u8?$/i.test(name)) {
    const L = text.split(/\r?\n/); let inf = null;
    for (const l of L) {
      if (/^#EXTINF:/i.test(l)) { inf = l.replace(/^#EXTINF:[^,]*,/i, '').trim(); continue; }
      if (!l.trim() || l.startsWith('#')) continue;
      const roh = inf || l.split(/[\\/]/).pop().replace(/\.[^.]+$/, ''), m = roh.split(/\s+[-–]\s+/);
      out.push(m.length > 1 ? { artist: kurz(m[0]), titel: kurz(m.slice(1).join(' - ')), bpm: '', key: '' } : { titel: kurz(roh), artist: '', bpm: '', key: '' }); inf = null;
    }
  } else {
    const L = text.split(/\r?\n/).filter(l => l.trim()); if (!L.length) return out;
    const sep = L[0].includes('\t') ? '\t' : L[0].split(';').length > L[0].split(',').length ? ';' : ',';
    const teile = l => l.split(sep).map(x => x.replace(/^"|"$/g, '').trim());
    const kopf = teile(L[0]).map(h => h.toLowerCase());
    const sp = re => kopf.findIndex(h => re.test(h));
    const iT = sp(/track title|titel|^title$|^name$/), iA = sp(/artist|interpret|künstler/), iB = sp(/^bpm/), iK = sp(/^key$|tonart|tonality/);
    if (iT < 0) { for (const l of L) { const m = l.split(/\s+[-–]\s+/); out.push(m.length > 1 ? { artist: kurz(m[0]), titel: kurz(m.slice(1).join(' - ')), bpm: '', key: '' } : { titel: kurz(l), artist: '', bpm: '', key: '' }); } return out; }
    for (const l of L.slice(1)) { const t = teile(l); if (!t[iT]) continue; out.push({ titel: kurz(t[iT]), artist: iA >= 0 ? kurz(t[iA]) : '', bpm: iB >= 0 ? kurz(t[iB]).replace(/[.,]\d+$/, '') : '', key: iK >= 0 ? kurz(t[iK]) : '' }); }
  }
  return out.filter(t => t.titel).slice(0, 1000);
}
document.addEventListener('change', async e => {
  const i = e.target; if (!i || !i.matches || !i.matches('input[data-setlist]') || !i.files.length) return;
  const g = CX.g, f = i.files[0]; if (!g) return;
  if (f.size > 5 * 1024 * 1024) return toast('Die Datei ist zu groß.', 'err');
  const titel = setlistLesen(dekodieren(new Uint8Array(await f.arrayBuffer())), f.name);
  if (!titel.length) return toast('In der Datei wurden keine Titel gefunden. Bitte aus Rekordbox als .txt, .m3u8 oder .xml exportieren.', 'err');
  g.setlist = { titel, datei: f.name.slice(0, 120), importiert: todayISO() }; log(g, `Setlist importiert: ${titel.length} Titel`); save();
  const el = $('#nbSet'); if (el) el.innerHTML = setlistHtml(g); toast(`${titel.length} Titel gespeichert.`);
});
ACT.setKopie = async () => { const s = CX.g.setlist; try { await navigator.clipboard.writeText(s.titel.map((t, i) => `${i + 1}. ${[t.artist, t.titel].filter(Boolean).join(' – ')}`).join('\n')); toast('Setlist kopiert.'); } catch (e) { toast('Kopieren nicht möglich.', 'err'); } };
ACT.setDel = () => { const g = CX.g; g.setlist = null; save(); const el = $('#nbSet'); if (el) el.innerHTML = setlistHtml(g); };

// ===== Hochzeitstag =====
function jahrestagFaellig(g, h = todayISO()) {
  if (g.art !== 'hochzeit' || g.abgesagt || !beauftragt(g) || !g.datum || g.datum >= h) return 0;
  const n = +h.slice(0, 4) - +g.datum.slice(0, 4);
  for (const j of [n, n + 1]) {
    if (j < 1) continue;
    const tag = String(+g.datum.slice(0, 4) + j) + g.datum.slice(4);
    if (tag >= addDays(h, -3) && tag <= addDays(h, 14) && !(g.nach && g.nach.jahrestage && g.nach.jahrestage[j])) return j;
  }
  return 0;
}
ACT.nbJahrestag = el => {
  const g = CX.g || D.gigs.find(x => x.id === el.dataset.id); if (!g) return;
  const n = +el.dataset.n, k = kundeVon(D, g), t = vorlage('hochzeitstag', g, { jahre: n === 1 ? 'einem Jahr' : `${n} Jahren` });
  EXT.mailModal({ titel: `Gruß zum ${n}. Hochzeitstag`, to: k.email, subject: t.subject, body: t.body, files: [], onSent: (kanal, an) => { const N = nachVon(g); N.jahrestage = N.jahrestage || {}; N.jahrestage[n] = todayISO(); log(g, `Gruß zum ${n}. Hochzeitstag gesendet an ${an}`); save(); if (location.hash === '#start' || !location.hash) render(); else renderGigLive(); } });
};
ACT.nbJahrestagOk = el => { const g = D.gigs.find(x => x.id === el.dataset.id); if (!g) return; const N = nachVon(g); N.jahrestage = N.jahrestage || {}; N.jahrestage[+el.dataset.n] = todayISO(); save(); render(); };

// ===== Instagram-Grafik =====
const vornamen = n => { const w = String(n || '').trim().split(/\s+/); return w.length > 1 && /&|und/.test(n) ? w.slice(0, -1).join(' ') : w[0] || ''; };
let igBild = null;
ACT.igGrafik = () => {
  const g = CX.g, k = kundeVon(D, g), st = (g.foto && g.foto.status) || 'offen', F = FOTO[st];
  igBild = null;
  CX.ip = { zeile1: 'Danke', zeile2: k.firma && g.art === 'firmenfeier' ? k.firma : vornamen(k.name), zeile3: g.location && g.location.name ? g.location.name : artLabel(g.art), zeile4: fmtDL(g.datum) };
  modal(`<h2>Instagram-Grafik</h2><p class="small">Fotofreigabe: ${chip(F.kurz, F.ton)}${st === 'nein' ? ' – <b>keine Fotos von der Veranstaltung verwenden</b>' : st === 'ohne_gaeste' ? ' – nur Fotos ohne erkennbare Gäste' : ''}</p>
    <div class="igwrap"><canvas id="igCanvas" width="1080" height="1350"></canvas><div>
    <div class="f2">${fld('Überschrift', 'ip.zeile1')}${fld('Name', 'ip.zeile2')}</div><div class="f2">${fld('Location', 'ip.zeile3')}${fld('Datum', 'ip.zeile4')}</div>
    <label class="btn ghost sm">Hintergrundfoto wählen (optional)<input type="file" accept="image/*" id="igFoto" hidden></label>
    <p class="small mut">Das Foto bleibt auf deinem Gerät – es wird nicht hochgeladen.</p>
    <div class="row"><button class="btn grad" data-act="igLaden">${ico('down')} Bild speichern</button>${navigator.canShare ? '<button class="btn ghost" data-act="igTeilen">Teilen …</button>' : ''}</div></div></div>`, { wide: true, nofocus: true });
  $('#igFoto').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { igBild = await createImageBitmap(f); } catch (x) { igBild = await bildLaden(URL.createObjectURL(f)).catch(() => null); if (!igBild) toast('Das Foto konnte nicht geöffnet werden.', 'err'); } igZeichnen(); };
  igZeichnen();
};
HOOKS.ip = () => igZeichnen();
const bildLaden = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
async function igZeichnen() {
  const c = $('#igCanvas'); if (!c) return; const x = c.getContext('2d'), W = 1080, H = 1350, P = CX.ip;
  try { await document.fonts.load('80px "Bebas Neue"'); await document.fonts.load('600 40px "DM Sans"'); } catch (e) { /* Standardschrift */ }
  x.fillStyle = '#05060d'; x.fillRect(0, 0, W, H);
  if (igBild) {
    const s = Math.max(W / igBild.width, H / igBild.height), w = igBild.width * s, h = igBild.height * s;
    x.drawImage(igBild, (W - w) / 2, (H - h) / 2, w, h);
    const v = x.createLinearGradient(0, 0, 0, H); v.addColorStop(0, '#05060dcc'); v.addColorStop(0.45, '#05060d55'); v.addColorStop(1, '#05060dee'); x.fillStyle = v; x.fillRect(0, 0, W, H);
  } else {
    for (const [cx, cy, r, col] of [[880, 120, 700, '#7c3aff55'], [80, 1200, 650, '#0ea5ff44']]) { const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, col); gr.addColorStop(1, '#05060d00'); x.fillStyle = gr; x.fillRect(0, 0, W, H); }
  }
  { const lc = document.createElement('canvas'); lc.width = 1000; lc.height = 200; const lx = lc.getContext('2d'), ende = drawLogo(lx, 10, 20, 140, true); x.drawImage(lc, 0, 0, ende + 20, 200, (W - (ende + 20) * 0.85) / 2, 80, (ende + 20) * 0.85, 170); }
  const grad = x.createLinearGradient(140, 0, W - 140, 0); grad.addColorStop(0, '#0ea5ff'); grad.addColorStop(1, '#7c3aff');
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  const passend = (t, font, max, size) => { let s = size; do { x.font = font.replace('{s}', s); s -= 4; } while (x.measureText(t).width > max && s > 30); };
  const z1 = String(P.zeile1 || '').toUpperCase(), z2 = String(P.zeile2 || '').toUpperCase();
  passend(z1, '{s}px "Bebas Neue", Impact, sans-serif', W - 160, 210); x.fillStyle = grad; x.fillText(z1, W / 2, 700);
  passend(z2, '{s}px "Bebas Neue", Impact, sans-serif', W - 140, 150); x.fillStyle = '#ffffff'; x.fillText(z2, W / 2, 860);
  x.fillStyle = grad; x.fillRect(W / 2 - 90, 910, 180, 6);
  passend(P.zeile3 || '', '600 {s}px "DM Sans", Helvetica, sans-serif', W - 160, 54); x.fillStyle = '#eceeff'; x.fillText(P.zeile3 || '', W / 2, 1010);
  x.font = '400 42px "DM Sans", Helvetica, sans-serif'; x.fillStyle = '#9aa0c4'; x.fillText(P.zeile4 || '', W / 2, 1075);
  x.font = '600 34px "DM Sans", Helvetica, sans-serif'; x.fillStyle = '#9aa0c4'; x.fillText(String(S().firma.web || 'www.djraphx.at').replace(/^https?:\/\//, ''), W / 2, H - 80);
}
const igBlob = () => new Promise(r => $('#igCanvas').toBlob(r, 'image/png'));
const igName = () => `Instagram ${CX.g.datum} ${String(CX.ip.zeile2 || 'Danke').replace(/[\\/:*?"<>|]/g, '')}.png`;
ACT.igLaden = async () => { const b = await igBlob(); EXT.herunterladen(igName(), new Uint8Array(await b.arrayBuffer())); };
ACT.igTeilen = async () => { const b = await igBlob(), f = new File([b], igName(), { type: 'image/png' }); try { if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); else ACT.igLaden(); } catch (e) { /* abgebrochen */ } };

// ===== Kundenwert & Stammkunden =====
function kundenwerte() {
  const h = todayISO();
  return D.kunden.map(k => {
    const gs = D.gigs.filter(g => g.kundeId === k.id && beauftragt(g) && !g.abgesagt);
    const umsatz = D.gigs.filter(g => g.kundeId === k.id).reduce((s, g) => s + (beauftragt(g) ? gigWerte(g, D).erloes : 0), 0);
    const empf = D.kunden.filter(x => x.empfohlenVon === k.id);
    const letzter = gs.filter(g => g.datum <= h).sort((a, b) => b.datum.localeCompare(a.datum))[0];
    const naechster = gs.filter(g => g.datum > h).sort((a, b) => a.datum.localeCompare(b.datum))[0];
    return { k, gs, umsatz, empf, stamm: gs.length >= 2, letzter, naechster };
  });
}
VIEWS.kundenwert = () => {
  const W = kundenwerte().filter(x => x.gs.length || x.umsatz || x.empf.length), stamm = W.filter(x => x.stamm);
  const gesamt = W.reduce((s, x) => s + x.umsatz, 0), sStamm = stamm.reduce((s, x) => s + x.umsatz, 0), empf = D.kunden.filter(k => k.empfohlenVon).length;
  const geb = D.kunden.filter(k => k.geburtstag).map(k => ({ k, t: naechsterGeburtstag(k.geburtstag) })).sort((a, b) => a.t.localeCompare(b.t)).slice(0, 8);
  W.sort((a, b) => b.umsatz - a.umsatz);
  return `<section class="hero"><div><p class="eyebrow"><a href="#kunden">Kunden</a></p><h1>Kundenwert & Stammkunden</h1></div></section>
    <div class="grid kpis"><div class="kpi"><span>Kunden mit Aufträgen</span><b class="num">${W.filter(x => x.gs.length).length}</b></div><div class="kpi"><span>Stammkunden</span><b class="num">${stamm.length}</b><small>ab 2 Aufträgen</small></div><div class="kpi"><span>Umsatz je Kunde Ø</span><b class="num">${eur(W.length ? Math.round(gesamt / Math.max(1, W.filter(x => x.gs.length).length)) : 0)}</b></div><div class="kpi"><span>Anteil Stammkunden</span><b class="num">${gesamt ? Math.round(sStamm / gesamt * 100) : 0} %</b><small>${eur(sStamm)} Umsatz</small></div><div class="kpi"><span>Empfehlungen</span><b class="num">${empf}</b><small>Neukunden über Empfehlung</small></div></div>
    <section class="card scroll"><div class="ch"><h2>Umsatz je Kunde</h2></div>
      ${W.length ? `<table class="tbl stack"><thead><tr><th>Kunde</th><th class="r">Aufträge</th><th class="r">Umsatz</th><th>Letzter / nächster Gig</th><th class="r">Empfehlungen</th></tr></thead><tbody>${W.map(x => `<tr class="click" data-act="kundeEdit" data-id="${x.k.id}"><td><b>${esc(x.k.name || '(ohne Name)')}</b> ${x.stamm ? chip('Stammkunde', 'violet') : ''}${x.k.empfohlenVon ? `<small class="mut">empfohlen von ${esc((D.kunden.find(y => y.id === x.k.empfohlenVon) || {}).name || '')}</small>` : ''}</td><td class="r">${x.gs.length}</td><td class="r nw num">${eur(x.umsatz)}</td><td class="small">${x.letzter ? fmtD(x.letzter.datum) : '–'}${x.naechster ? ' · nächster ' + fmtD(x.naechster.datum) : ''}</td><td class="r">${x.empf.length ? `${x.empf.length} <small class="mut">(${x.empf.map(e => esc(e.name || '')).join(', ')})</small>` : '–'}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">Noch keine beauftragten Gigs.</p>'}
      <p class="small mut">Umsatz = verrechnete Beträge (Angebot bzw. Rechnung, inkl. Stornorechnungen). Empfehlung und Geburtstag trägst du beim Kunden ein.</p></section>
    <section class="card"><div class="ch"><h2>Geburtstage</h2></div>${geb.length ? `<div class="list">${geb.map(({ k, t }) => `<button class="lrow" data-act="kundeEdit" data-id="${k.id}">${dateTile(t)}<div class="tx"><b>${esc(k.name)}</b><span>${fmtDL(t)}${k.telefon ? ' · ' + esc(k.telefon) : ''}</span></div><span class="mut">→</span></button>`).join('')}</div>` : '<p class="small mut">Noch keine Geburtstage hinterlegt – beim Kunden unter „Geburtstag“ eintragen. Die App erinnert dich eine Woche vorher auf der Übersicht.</p>'}</section>`;
};
function naechsterGeburtstag(iso, h = todayISO()) { const t = h.slice(0, 4) + iso.slice(4); return t >= h ? t : String(+h.slice(0, 4) + 1) + iso.slice(4); }
function kundeFelder(k) {
  const opts = [['', '— keine / unbekannt —'], ...D.kunden.filter(x => x !== k && x.name).sort((a, b) => a.name.localeCompare(b.name)).map(x => [x.id, x.name])];
  return `<div class="f2">${fld('Geburtstag (optional)', 'kd.geburtstag', { type: 'date', hint: 'Erinnerung eine Woche vorher' })}${fld('Empfohlen von', 'kd.empfohlenVon', { type: 'select', opts })}</div>`;
}

// ===== Übersicht =====
function startTodos() {
  const h = todayISO(), out = [];
  for (const g of D.gigs) {
    const j = jahrestagFaellig(g, h);
    if (j) { const tag = String(+g.datum.slice(0, 4) + j) + g.datum.slice(4); out.push(`<div class="todoRow">${dateTile(tag)}<div class="tx"><b>${j}. Hochzeitstag: ${esc(kundeVon(D, g).name)}</b><span>Hochzeit am ${fmtD(g.datum)}${g.location.name ? ' · ' + esc(g.location.name) : ''}</span></div><span class="act"><button class="lnk" data-act="nbJahrestagStart" data-id="${g.id}" data-n="${j}">Gruß senden</button> · <button class="lnk" data-act="nbJahrestagOk" data-id="${g.id}" data-n="${j}">erledigt</button></span></div>`); }
    if (beauftragt(g) && !g.abgesagt && g.datum < h && g.datum >= addDays(h, -10) && !(g.nach && g.nach.danke)) out.push(`<a class="todoRow" href="#gig-${g.id}" data-sec="nach">${dateTile(g.datum)}<div class="tx"><b>${esc(gigTitel(g))}</b><span>Notizen festhalten · Dankes-Mail${S().googleBewertung ? ' mit Google-Bewertung' : ''}</span></div><span class="act">Nachbereiten →</span></a>`);
  }
  for (const k of D.kunden) if (k.geburtstag) { const t = naechsterGeburtstag(k.geburtstag, h); if (t <= addDays(h, 7) && (k.gebGratuliert || '') < t.slice(0, 4)) out.push(`<div class="todoRow">${dateTile(t)}<div class="tx"><b>Geburtstag: ${esc(k.name)}</b><span>${t === h ? 'heute' : fmtDL(t)}${k.telefon ? ' · ' + esc(k.telefon) : ''}</span></div><span class="act">${k.telefon ? `<a class="lnk" href="https://wa.me/${esc(String(k.telefon).replace(/\D/g, '').replace(/^0(?!0)/, '43').replace(/^00/, ''))}" target="_blank" rel="noopener noreferrer">WhatsApp</a> · ` : ''}<button class="lnk" data-act="gebOk" data-id="${k.id}" data-y="${t.slice(0, 4)}">erledigt</button></span></div>`); }
  return out.length ? `<section class="todo">${out.join('')}</section>` : '';
}
ACT.nbJahrestagStart = el => { CX.g = D.gigs.find(x => x.id === el.dataset.id); ACT.nbJahrestag(el); };
ACT.gebOk = el => { const k = D.kunden.find(x => x.id === el.dataset.id); if (!k) return; k.gebGratuliert = el.dataset.y; save(); render(); };

function einstKarte() {
  return `<section class="card"><div class="ch"><h2>Nachbereitung & Kundenpflege</h2></div>
    ${fld('Link zu deiner Google-Bewertung', 's.googleBewertung', { ph: 'https://g.page/r/…/review', hint: 'Google Unternehmensprofil → „Bewertungen erhalten“ → Link kopieren. Wird in der Dankes-Mail eingefügt.' })}</section>`;
}
Object.assign(EXT, { nachKarte, kundeFelder, kundenwert: true });
(EXT.startTodos = EXT.startTodos || []).push(startTodos);
(EXT.einst = EXT.einst || []).push(einstKarte);
(EXT.heuteKarten = EXT.heuteKarten || []).push(g => { const fr = fruehereNotizen(g); return fr.length ? `<section class="card"><div class="ch"><h2>Erfahrungen an dieser Location</h2></div>${notizHtml(fr)}</section>` : ''; });
(EXT.liveInfo = EXT.liveInfo || []).push(g => fruehereNotizen(g).length ? `<span class="small"><button class="lnk" data-act="scrollSec" data-sec="nach">Notizen von früheren Gigs hier</button></span>` : '');

export { setlistLesen };
