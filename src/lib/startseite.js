// Inhalte der Startseite aus dem Admin-Bereich in die fertigen HTML-Dateien (public/v3neu) einsetzen.
//
// In public/v3neu/index.html sind die bearbeitbaren Bereiche markiert:
//   HTML:   <!--cms:name--> … <!--/cms:name-->
//   Script: /*cms:NAME*/ … /*/cms:NAME*/
// renderStartseite() ersetzt nur, was zwischen diesen Markierungen steht. Fehlt ein Wert im
// gespeicherten Stand, gilt der Standard (src/lib/startseite-standard.json = Inhalt der Datei).
// Reines JavaScript ohne Abhängigkeiten, damit es auch außerhalb von Next getestet werden kann.

const esc = (v) =>
  String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Zeilenumbruch im Feld = <br>
const escBr = (v) => esc(v).replace(/\r?\n/g, '<br>');

// Leerzeile im Feld = neuer Absatz
const absaetze = (v) =>
  String(v == null ? '' : v)
    .split(/\r?\n\s*\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);

// Nur eigene Pfade oder https-Adressen als Bild-/Videoquelle zulassen
const url = (v) => {
  const s = String(v == null ? '' : v).trim();
  return /^(\/(?!\/)|https:\/\/)/.test(s) ? esc(s) : '';
};

const liste = (v) => (Array.isArray(v) ? v : []);
const text = (v) => (v == null ? '' : String(v));

const SEITEN = [
  'hochzeits-dj-kaernten', 'geburtstags-dj-kaernten', 'firmenfeier-dj-kaernten', 'club-dj-kaernten',
  'maturaball-dj-kaernten', 'zeltfest-dj-kaernten', 'ueber-mich', 'termine', 'faq', 'partner',
  'bewertungen', 'anfrage', 'impressum', 'datenschutz', 'agb',
];

const PFEIL =
  '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const STERN =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z"/></svg>';
const PAUSE = '<svg class="i-pa" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>';
const PLAY = '<svg class="i-pl" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5.5v13l11-6.5z"/></svg>';
const PLAY_BTN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5.5v13l11-6.5z"/></svg>';

const link = (v) => {
  const s = text(v).trim();
  if (!s) return '';
  if (SEITEN.includes(s.replace(/^\//, ''))) return '/' + s.replace(/^\//, '');
  return /^(\/(?!\/)|https:\/\/)/.test(s) ? s : '';
};

// ---------- einzelne Bereiche ----------

function hero(d) {
  return (
    `<h1>${esc(d.zeile1)} <span class="gr">${esc(d.zeile2).replace(/ (\S+)$/, '&nbsp;$1')}</span></h1>\n` +
    `  <p class="vs">${esc(d.untertitel)}</p>\n` +
    absaetze(d.text).map((p) => `  <p>${esc(p)}</p>`).join('\n')
  );
}

const schnitt = (bw) => {
  const l = liste(bw).filter((b) => b && text(b.name).trim());
  const n = l.length;
  const s = n ? l.reduce((a, b) => a + (Math.min(5, Math.max(1, Number(b.sterne) || 5))), 0) / n : 5;
  return { n, s: s.toFixed(1).replace('.', ',') };
};

const kuerzel = (name) =>
  text(name)
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

function bewertungKopf(bw) {
  const { n, s } = schnitt(bw);
  const l = liste(bw).filter((b) => b && text(b.name).trim());
  const mitBild = l.filter((b) => url(b.bild)), ohne = l.filter((b) => !url(b.bild));
  const av = mitBild.concat(ohne).slice(0, 5)
    .map((b) => (url(b.bild) ? `<li><img src="${url(b.bild)}" alt="" width="160" height="160"></li>` : `<li>${esc(kuerzel(b.name))}</li>`))
    .join('');
  const wort = n === 1 ? 'Bewertung' : 'Bewertungen';
  return (
    `<div class="kd"><a class="kd-u" href="/bewertungen" tabindex="-1" aria-hidden="true"><ul aria-hidden="true">${av}</ul></a>` +
    `<span><a class="kd-a" href="/bewertungen" aria-label="${s} von 5 Sternen aus ${n} ${wort}, zu den Bewertungen"><span class="st">${STERN.repeat(5)}<b>${s} von 5</b></span></a>` +
    `<small><a href="/bewertungen">${n} ${wort}</a> auf <a href="https://www.google.com/maps?cid=6700247089928874327" target="_blank" rel="noopener">Google</a></small></span></div>`
  );
}

function bewertungZeile(bw) {
  const { s } = schnitt(bw);
  return `<p class="rv-g"><a href="https://www.google.com/maps?cid=6700247089928874327" target="_blank" rel="noopener"><span class="rv-st" aria-hidden="true">★★★★★</span> ${s} von 5 auf Google</a></p>`;
}

function zahlen(l) {
  l = liste(l).filter((z) => z && text(z.zahl).trim()).slice(0, 4);
  const k = l.map((z) => {
    const zahl = text(z.zahl).trim();
    const h = /^(\d+)\s*h$/i.exec(zahl);
    const aria = h ? ` aria-label="${h[1]} Stunden"` : '';
    return ` <div class="fact"><b class="gt"${aria}><span class="n">${esc(zahl)}${z.plus ? '+' : ''}</span></b><span>${esc(z.text)}</span></div>`;
  });
  return `<div class="facts${l.length === 3 ? ' f3' : ''}">\n${k.join('\n')}\n </div>`;
}

function karte(k) {
  const pos = text(k.pos).trim();
  const style = /^\d{1,3}% \d{1,3}%$/.test(pos) ? ` style="object-position:${pos}"` : '';
  const hinweis = text(k.hinweis).trim() ? `<span class="sym">${esc(k.hinweis)}</span>` : '';
  const tags = liste(k.tags).map(text).filter((t) => t.trim());
  const ziel = link(k.link);
  return (
    `<article class="sg-c"><figure><img src="${url(k.bild)}" width="${Number(k.breite) || 800}" height="${Number(k.hoehe) || 1000}" loading="lazy" alt="${esc(k.alt)}"${style}>${hinweis}</figure>` +
    `<h4>${esc(k.titel)}</h4>` +
    absaetze(k.text).map((p) => `<p>${esc(p)}</p>`).join('') +
    (tags.length ? `<ul class="tg" aria-label="Zum Beispiel hier">${tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '') +
    (ziel && text(k.linktext).trim() ? `<div class="more"><a href="${esc(ziel)}">${esc(k.linktext)}${PFEIL}</a></div>` : '') +
    `</article>`
  );
}

function anlaesse(a, gruppen) {
  const kopf =
    `<div class="sg-hd"><div><h2 id="h-sg">${esc(a.titel)}</h2>\n` +
    absaetze(a.text).map((p) => ` <p class="intro">${esc(p)}</p>`).join('\n') +
    `</div><figure class="sg-im"><img src="${url(a.bild)}" width="${Number(a.breite) || 900}" height="${Number(a.hoehe) || 1348}" loading="lazy" alt="${esc(a.alt)}"></figure></div>`;
  const g = liste(gruppen)
    .filter((x) => x && liste(x.karten).length)
    .map((x) => `\n  <div class="sg-grp"><h3>${esc(x.titel)}</h3><div class="sg-g">\n${liste(x.karten).map((k) => '   ' + karte(k)).join('\n')}\n </div></div>`)
    .join('');
  return kopf + g + '\n';
}

// Porträt im Startbild (freigestellt, wird groß und zuerst geladen)
function portraet(d) {
  return `<img class="hero-p" src="${url(d.bild) || "/v3neu/img/raphael-hero-3.webp"}" width="${Number(d.breite) || 660}" height="${Number(d.hoehe) || 1258}" alt="${esc(d.alt)}" fetchpriority="high">`;
}

function gaeste(d) {
  return (
    `<div class="me">\n  <img src="${url(d.bild)}" width="${Number(d.breite) || 1084}" height="${Number(d.hoehe) || 1084}" loading="lazy" alt="${esc(d.alt)}">\n` +
    `  <div><h2>${escBr(d.titel)}</h2>\n  ` +
    absaetze(d.text).map((p) => `<p>${esc(p)}</p>`).join(' ') +
    `\n  <p class="me-l"><a href="/ueber-mich">Mehr über mich${PFEIL}</a></p>\n  </div>\n </div>`
  );
}

function kachel(k) {
  const unter = text(k.untertitel).trim() ? ` <span>${esc(k.untertitel)}</span>` : '';
  const txt = `<p><strong>${esc(k.titel)}</strong>${unter}</p>`;
  if (k.typ === 'bild') {
    return `<figure class="tile wide"><img src="${url(k.bild)}" alt="${esc(k.alt)}" width="700" height="1049" loading="lazy">${txt}</figure>`;
  }
  const v = url(k.video), p = url(k.poster);
  const name = esc(text(k.id || 'video').replace(/[^a-z0-9-]/gi, '').toLowerCase() || 'video');
  return (
    `<figure class="tile vt${k.oben ? ' wm' : ''}"><video src="${v}"${p ? ` poster="${p}"` : ''} muted loop playsinline preload="none" aria-label="${esc(k.alt || k.titel)}"></video>${txt}` +
    `<button class="tile-pp" type="button" aria-label="Vorschau pausieren">${PAUSE}${PLAY}</button>` +
    `<button class="tile-btn" type="button" data-film="${name}" data-src="${v}"${p ? ` data-poster="${p}"` : ''}>${PLAY_BTN}<span class="tb-l">${esc(k.knopf || 'Video ansehen')}</span><span class="tb-d" hidden></span></button></figure>`
  );
}

function live(d) {
  const k = liste(d.kacheln).filter((x) => x && (x.typ === 'bild' ? url(x.bild) : url(x.video)));
  return (
    `<div class="hl-head"><div><h2>${esc(d.titel)}</h2><p class="hl-sub">${esc(d.text)}</p></div><a class="hl-more" href="https://www.instagram.com/dj_raphx/" target="_blank" rel="noopener">Mehr auf Instagram ›</a></div>\n` +
    ` <div class="gal" id="gal" tabindex="0" role="region" aria-label="Highlights, waagrecht blättern">\n` +
    k.map((x) => '  ' + kachel(x)).join('\n') +
    `\n </div>`
  );
}

function pakete(d) {
  return (
    `<h2>${esc(d.titel)}</h2>\n` +
    absaetze(d.text).map((p) => ` <p class="intro">${esc(p)}</p>`).join('\n') +
    `\n <div class="pk" id="pk"></div>\n` +
    (text(d.hinweis).trim() ? ` <p>${esc(d.hinweis)}</p>` : '')
  );
}

// Script-Daten der Pakete: [Name, Titel, Untertitel, Umfang, Anlass, [Leistungen]]
function paketDaten(d) {
  const l = liste(d.liste)
    .filter((p) => p && text(p.titel).trim())
    .map((p) => [text(p.name || p.titel), text(p.titel), text(p.untertitel), text(p.umfang) || ' ', text(p.anlass), liste(p.leistungen).map(text).filter((x) => x.trim())]);
  return 'const PK=' + JSON.stringify(l).replace(/</g, '\\u003c') + ';';
}

// Script-Daten der Bewertungen: [Kurztext, Name, Anlass, 'g'|'r', ganzer Text, Sterne]
function bewertungDaten(bw) {
  const l = liste(bw)
    .filter((b) => b && text(b.name).trim())
    .map((b) => [text(b.kurz), text(b.name), text(b.anlass), b.quelle === 'r' ? 'r' : 'g', text(b.text), Math.min(5, Math.max(1, Number(b.sterne) || 5))]);
  return 'const RV=' + JSON.stringify(l).replace(/</g, '\\u003c') + ';';
}

function zuhause(d) {
  return (
    `<h2 id="h-gebiet">${esc(d.titel1)}${text(d.titel2).trim() ? ` <span class="gt">${esc(d.titel2)}</span>` : ''}</h2>\n` +
    absaetze(d.text).map((p) => ` <p class="intro">${esc(p)}</p>`).join('\n')
  );
}

function termine(d) {
  return `<h2>${esc(d.titel)}</h2>\n` + absaetze(d.text).map((p) => ` <p class="intro">${esc(p)}</p>`).join('\n');
}

function fragen(d) {
  const l = liste(d.liste).filter((f) => f && text(f.frage).trim());
  return (
    `<h2>${esc(d.titel)}</h2>\n <div class="fq">` +
    l.map((f) => `<details><summary>${esc(f.frage)}<i class="pl"></i></summary>${absaetze(f.antwort).map((p) => `<p>${esc(p)}</p>`).join('')}</details>`).join('') +
    `</div>`
  );
}

// ---------- Zusammenführen ----------

function mische(standard, daten) {
  const d = daten && typeof daten === 'object' ? daten : {};
  const out = {};
  for (const k of Object.keys(standard)) {
    const s = standard[k], v = d[k];
    if (v === undefined || v === null) out[k] = s;
    else if (Array.isArray(s)) out[k] = Array.isArray(v) ? v : s;
    else if (s && typeof s === 'object') out[k] = typeof v === 'object' && !Array.isArray(v) ? { ...s, ...v } : s;
    else out[k] = v;
  }
  return out;
}

export function bereiche(standard, daten) {
  const d = mische(standard, daten);
  return {
    html: {
      portraet: portraet(d.portraet),
      hero: hero(d.hero),
      kd: bewertungKopf(d.bewertungen),
      zahlen: zahlen(d.zahlen),
      anlaesse: anlaesse(d.anlaesse, d.gruppen),
      gaeste: gaeste(d.gaeste),
      live: live(d.live),
      rvg: bewertungZeile(d.bewertungen),
      pakete: pakete(d.pakete),
      zuhause: zuhause(d.zuhause),
      termine: termine(d.termine),
      fragen: fragen(d.fragen),
    },
    js: { PK: paketDaten(d.pakete), RV: bewertungDaten(d.bewertungen) },
  };
}

export function renderStartseite(html, standard, daten) {
  const b = bereiche(standard, daten);
  let out = String(html).replace(/<!--cms:([a-z]+)-->[\s\S]*?<!--\/cms:\1-->/g, (m, k) =>
    Object.prototype.hasOwnProperty.call(b.html, k) ? `<!--cms:${k}-->${b.html[k]}<!--/cms:${k}-->` : m
  );
  out = out.replace(/\/\*cms:([A-Z]+)\*\/[\s\S]*?\/\*\/cms:\1\*\//g, (m, k) =>
    Object.prototype.hasOwnProperty.call(b.js, k) ? `/*cms:${k}*/${b.js[k]}/*/cms:${k}*/` : m
  );
  return out;
}

export const STARTSEITE_SEITEN = SEITEN;
