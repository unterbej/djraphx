// Setzt die im Admin-Bereich geänderten Inhalte der Unterseiten (und die Reihenfolge der
// Abschnitte der Startseite) in die fertige HTML-Seite ein. Die Markierungen setzt
// scripts/seiten-cms.py. Ohne gespeicherte Änderungen bleibt die Seite Zeichen für Zeichen gleich.
//
// Gespeichert wird je Seite (cms_content, Schlüssel "seite:<name>"):
//   { reihe?: [abschnitt-ID, …], felder?: { ID: Wert }, listen?: { Listen-ID: [Eintrag, …] } }
//   Eintrag = { von: Eintrags-ID der Vorlage, felder?: {…}, listen?: {…} }
// Werte: Text = String (**fett**, [Text](Link), Zeilenumbruch), Dokument = Markdown-String,
//        Bild = { bild, alt, breite, hoehe }, Link = Adresse

export const SEITEN_KUERZEL = {
  home: 'st', hochzeiten: 'hz', firmenfeiern: 'ff', geburtstage: 'gb', 'club-bar': 'cb', maturabaelle: 'mb',
  zeltfeste: 'zf', 'ueber-mich': 'um', partner: 'pt', impressum: 'im', datenschutz: 'ds',
};

const esc = (v) =>
  String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Erlaubte Adressen: eigene Pfade, https/http, mailto, tel
const sichereUrl = (u) => {
  const s = String(u == null ? '' : u).trim();
  return /^(\/(?!\/)|https?:\/\/|mailto:|tel:)/i.test(s) ? s : '';
};
const bildUrl = (u) => {
  const s = String(u == null ? '' : u).trim();
  return /^(\/(?!\/)|https:\/\/)/.test(s) ? s : '';
};

// Textzeile mit **fett**, [Text](Link) und Zeilenumbrüchen -> HTML
export function inlineHtml(v) {
  let s = esc(String(v == null ? '' : v).replace(/\r/g, '').trim());
  s = s.replace(/\*\*([^*\n][^*]*?)\*\*/g, '<b>$1</b>');
  s = s.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (m, t, u) => {
    const url = sichereUrl(u.replace(/&amp;/g, '&'));
    if (!url) return t;
    const ext = /^https?:/i.test(url) ? ' target="_blank" rel="noopener"' : '';
    return `<a href="${esc(url)}"${ext}>${t}</a>`;
  });
  return s.replace(/\n/g, '<br>');
}

// Markdown (## Überschrift, Absätze, - Listen) -> HTML
export function dokHtml(v) {
  return String(v == null ? '' : v)
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => {
      if (b.startsWith('### ')) return `<h3>${inlineHtml(b.slice(4))}</h3>`;
      if (b.startsWith('## ')) return `<h2>${inlineHtml(b.slice(3))}</h2>`;
      const z = b.split('\n');
      if (z.every((x) => /^\s*[-•]\s+/.test(x))) return `<ul>${z.map((x) => `<li>${inlineHtml(x.replace(/^\s*[-•]\s+/, ''))}</li>`).join('')}</ul>`;
      return `<p>${inlineHtml(b)}</p>`;
    })
    .join('\n');
}

function setAttr(tag, name, value) {
  const re = new RegExp(`\\s${name}=("[^"]*"|'[^']*'|[^\\s>]+)`);
  const neu = ` ${name}="${esc(value)}"`;
  return re.test(tag) ? tag.replace(re, neu) : tag.replace(/\s*\/?>$/, (e) => neu + e);
}

function bildTag(tag, w) {
  if (!w || typeof w !== 'object') return tag;
  const src = bildUrl(w.bild);
  if (src) tag = setAttr(tag, 'src', src);
  if (typeof w.alt === 'string') tag = setAttr(tag, 'alt', w.alt);
  if (src && Number(w.breite) > 0 && Number(w.hoehe) > 0) {
    tag = setAttr(tag, 'width', String(Math.round(Number(w.breite))));
    tag = setAttr(tag, 'height', String(Math.round(Number(w.hoehe))));
  }
  return tag;
}

const MARKE = /<!--(t|d|l|b|h):([a-z]{2}\d+)-->/g;

function misch(scope, e) {
  return {
    felder: { ...(scope.felder || {}), ...((e && e.felder) || {}) },
    listen: { ...(scope.listen || {}), ...((e && e.listen) || {}) },
  };
}

function apply(src, scope, vorlagen) {
  let out = '';
  let pos = 0;
  MARKE.lastIndex = 0;
  const re = new RegExp(MARKE.source, 'g');
  let m;
  while ((m = re.exec(src))) {
    const [marke, typ, id] = m;
    const nach = m.index + marke.length;
    out += src.slice(pos, nach);
    pos = nach;
    const f = scope.felder || {};
    if (typ === 't' || typ === 'd') {
      const zu = `<!--/${typ}:${id}-->`;
      const j = src.indexOf(zu, nach);
      if (j < 0) continue;
      if (Object.prototype.hasOwnProperty.call(f, id) && typeof f[id] === 'string') {
        out += typ === 't' ? inlineHtml(f[id]) : dokHtml(f[id]);
      } else {
        out += src.slice(nach, j);
      }
      out += zu;
      pos = j + zu.length;
      re.lastIndex = pos;
    } else if (typ === 'b' || typ === 'h') {
      if (!Object.prototype.hasOwnProperty.call(f, id)) continue;
      const tagName = typ === 'b' ? '<img' : '<a';
      const a = src.indexOf(tagName, nach);
      if (a < 0 || a - nach > 40) continue;
      const e = src.indexOf('>', a) + 1;
      let tag = src.slice(a, e);
      if (typ === 'b') tag = bildTag(tag, f[id]);
      else {
        const u = sichereUrl(f[id]);
        if (u) tag = setAttr(tag, 'href', u);
      }
      out += src.slice(nach, a) + tag;
      pos = e;
      re.lastIndex = pos;
    } else if (typ === 'l') {
      const l = scope.listen && scope.listen[id];
      if (!Array.isArray(l)) continue; // unverändert: drinnen normal weiter einsetzen
      const zu = `<!--/l:${id}-->`;
      const j = src.indexOf(zu, nach);
      if (j < 0) continue;
      const innen = src.slice(nach, j);
      const sep = (innen.match(/<!--\/e:[a-z]{2}\d+-->(\s*)<!--e:/) || ['', ''])[1];
      out += l
        .filter((e) => e && typeof e.von === 'string' && vorlagen[e.von] !== undefined)
        .map((e) => `<!--e:${e.von}-->${apply(vorlagen[e.von], misch(scope, e), vorlagen)}<!--/e:${e.von}-->`)
        .join(sep);
      out += zu;
      pos = j + zu.length;
      re.lastIndex = pos;
    }
  }
  return out + src.slice(pos);
}

// Abschnitte eines Bereichs in neue Reihenfolge bringen (Hintergrund-Wechsel bleibt an seinem Platz)
function reihe(src, kz, ids) {
  const a = `<!--ar:${kz}-->`, z = `<!--/ar:${kz}-->`;
  const i = src.indexOf(a), j = src.indexOf(z);
  if (i < 0 || j < i) return src;
  const innen = src.slice(i + a.length, j);
  const re = /<!--a:([a-z]{2}\d+)-->([\s\S]*?)<!--\/a:\1-->/g;
  const bloecke = [];
  let m;
  while ((m = re.exec(innen))) bloecke.push({ id: m[1], html: m[0], start: m.index, end: m.index + m[0].length });
  if (bloecke.length < 2) return src;
  const nachId = Object.fromEntries(bloecke.map((b) => [b.id, b]));
  const gewuenscht = (Array.isArray(ids) ? ids : []).filter((x, k, arr) => nachId[x] && arr.indexOf(x) === k);
  const rest = bloecke.filter((b) => !gewuenscht.includes(b.id)).map((b) => b.id);
  const neu = [...gewuenscht, ...rest].map((x) => nachId[x]);
  const b2 = (h) => /<section\b[^>]*class="[^"]*\bb2\b/.test(h);
  const mitWechsel = bloecke.some((b) => b2(b.html));
  let o = '', p = 0;
  bloecke.forEach((slot, k) => {
    let h = neu[k].html;
    if (mitWechsel && b2(slot.html) !== b2(h)) {
      h = h.replace(/(<section\b[^>]*class=")([^"]*)"/, (mm, v, c) =>
        v + (b2(slot.html) ? (c + ' b2').trim() : c.replace(/\s*\bb2\b/, '').trim()) + '"'
      );
    }
    o += innen.slice(p, slot.start) + h;
    p = slot.end;
  });
  o += innen.slice(p);
  return src.slice(0, i + a.length) + o + src.slice(j);
}

// alle: { seitenname: gespeicherte Daten }
export function renderSeiten(html, alle) {
  let src = String(html);
  if (!alle || typeof alle !== 'object') return src;
  const scope = { felder: {}, listen: {} };
  let etwas = false;
  for (const [name, d] of Object.entries(alle)) {
    const kz = SEITEN_KUERZEL[name];
    if (!kz || !d || typeof d !== 'object') continue;
    if (Array.isArray(d.reihe) && d.reihe.length) src = reihe(src, kz, d.reihe);
    // nur IDs der eigenen Seite übernehmen
    for (const [k, v] of Object.entries(d.felder || {})) if (k.startsWith(kz)) { scope.felder[k] = v; etwas = true; }
    for (const [k, v] of Object.entries(d.listen || {})) if (k.startsWith(kz)) { scope.listen[k] = v; etwas = true; }
  }
  if (!etwas) return src;
  // Vorlagen der Listeneinträge aus der unveränderten Seite
  const vorlagen = {};
  const re = /<!--e:([a-z]{2}\d+)-->([\s\S]*?)<!--\/e:\1-->/g;
  let m;
  while ((m = re.exec(html))) {
    vorlagen[m[1]] = m[2];
    re.lastIndex = m.index + 1; // auch verschachtelte Einträge erfassen
  }
  return apply(src, scope, vorlagen);
}
