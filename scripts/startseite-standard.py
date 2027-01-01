#!/usr/bin/env python3
"""Standardinhalte der Startseite für den Admin-Bereich erzeugen.

1. Markiert (einmalig) die bearbeitbaren Bereiche in public/v3neu/index.html
   mit <!--cms:name--> … <!--/cms:name--> bzw. /*cms:NAME*/ … /*/cms:NAME*/.
2. Liest die aktuellen Inhalte aus und schreibt sie nach src/lib/startseite-standard.json.

Nach jeder Textänderung direkt in index.html erneut ausführen:
  python3 -I scripts/startseite-standard.py && python3 -I scripts/v3-seiten.py
"""
import html, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'public', 'v3neu', 'index.html')
OUT = os.path.join(ROOT, 'src', 'lib', 'startseite-standard.json')
s = open(P, encoding='utf-8').read()


def mark(s, name, start, end, js=False):
    """Bereich von start (inkl.) bis end (inkl.) einrahmen, falls noch nicht markiert."""
    a, b = ('/*cms:%s*/' % name, '/*/cms:%s*/' % name) if js else ('<!--cms:%s-->' % name, '<!--/cms:%s-->' % name)
    if a in s:
        return s
    i = s.find(start)
    j = s.find(end, i)
    if i < 0 or j < 0:
        sys.exit('Bereich nicht gefunden: ' + name)
    j += len(end)
    return s[:i] + a + s[i:j] + b + s[j:]


home = s.find('id="v-home"')
if home < 0:
    sys.exit('Startseite nicht gefunden')
kopf, rest = s[:home], s[home:]
ende = rest.find('<div class="view', 10)
h, nach = rest[:ende], rest[ende:]
h = mark(h, 'portraet', '<img class="hero-p"', '>')
h = mark(h, 'hero', '<h1>Euer DJ', 'zu jedem Moment.</p>')
h = mark(h, 'kd', '<div class="kd">', '</small></span></div>')
h = mark(h, 'zahlen', '<div class="facts">', '</div>\n </div>')
if '<!--cms:anlaesse-->' not in h:  # bis zum Ende des Abschnitts (beide Gruppen)
    i = h.find('<div class="sg-hd">'); k = h.find('</section>', i)
    h = h[:i] + '<!--cms:anlaesse-->' + h[i:k] + '<!--/cms:anlaesse-->' + h[k:]
h = mark(h, 'gaeste', '<div class="me">', '</div>\n </div>')
h = mark(h, 'live', '<div class="hl-head">', '</figure>\n </div>')
h = mark(h, 'rvg', '<p class="rv-g">', '</p>')
h = mark(h, 'pakete', '<h2>DJ-Pakete', 'nicht im Paketpreis enthalten.</p>')
h = mark(h, 'zuhause', '<h2 id="h-gebiet">', '</p>')
h = mark(h, 'termine', '<h2>Termine &amp; Verfügbarkeit</h2>', '</p>')
h = mark(h, 'fragen', '<h2>Häufige Fragen</h2>', '</details></div>')
s = kopf + h + nach
s = mark(s, 'PK', 'const PK=[', '\n];', js=True)
s = mark(s, 'RV', 'const RV=[', '\n];', js=True)
open(P, 'w', encoding='utf-8').write(s)


def region(name, js=False):
    a, b = ('/*cms:%s*/' % name, '/*/cms:%s*/' % name) if js else ('<!--cms:%s-->' % name, '<!--/cms:%s-->' % name)
    return s[s.index(a) + len(a):s.index(b)]


def txt(x):
    x = re.sub(r'<br\s*/?>', '\n', x)
    return html.unescape(re.sub(r'<[^>]+>', '', x)).replace('\xa0', ' ').strip()


def attr(tag, name):
    m = re.search(r'\b%s="([^"]*)"' % name, tag)
    return html.unescape(m.group(1)) if m else ''


d = {}
r = region('hero')
d['hero'] = {
    'zeile1': txt(re.search(r'<h1>(.*?)<span', r, re.S).group(1)),
    'zeile2': txt(re.search(r'<span class="gr">(.*?)</span>', r, re.S).group(1)),
    'untertitel': txt(re.search(r'<p class="vs">(.*?)</p>', r, re.S).group(1)),
    'text': '\n\n'.join(txt(p) for p in re.findall(r'<p>(.*?)</p>', r, re.S)),
}
r = region('portraet')
d['portraet'] = {'bild': attr(r, 'src'), 'alt': attr(r, 'alt'), 'breite': int(attr(r, 'width')), 'hoehe': int(attr(r, 'height'))}
d['zahlen'] = []
for b, t in re.findall(r'<b class="gt"[^>]*><span class="n">(.*?)</span></b><span>(.*?)</span>', region('zahlen'), re.S):
    b = txt(b)
    d['zahlen'].append({'zahl': b.rstrip('+'), 'plus': b.endswith('+'), 'text': txt(t)})

r = region('anlaesse')
img = re.search(r'<figure class="sg-im"><img([^>]*)>', r).group(1)
d['anlaesse'] = {
    'titel': txt(re.search(r'<h2[^>]*>(.*?)</h2>', r, re.S).group(1)),
    'text': '\n\n'.join(txt(p) for p in re.findall(r'<p class="intro">(.*?)</p>', r, re.S)),
    'bild': attr(img, 'src'), 'alt': attr(img, 'alt'), 'breite': int(attr(img, 'width') or 0), 'hoehe': int(attr(img, 'height') or 0),
}
d['gruppen'] = []
for g in re.split(r'<div class="sg-grp">', r)[1:]:
    karten = []
    for a in re.findall(r'<article class="sg-c">(.*?)</article>', g, re.S):
        im = re.search(r'<img([^>]*)>', a).group(1)
        pos = re.search(r'object-position:([^";]+)', im)
        sym = re.search(r'<span class="sym">(.*?)</span>', a, re.S)
        more = re.search(r'<div class="more"><a href="([^"]*)">(.*?)<svg', a, re.S)
        karten.append({
            'titel': txt(re.search(r'<h4>(.*?)</h4>', a, re.S).group(1)),
            'text': '\n\n'.join(txt(p) for p in re.findall(r'<p>(.*?)</p>', a, re.S)),
            'bild': attr(im, 'src'), 'alt': attr(im, 'alt'),
            'breite': int(attr(im, 'width') or 0), 'hoehe': int(attr(im, 'height') or 0),
            'pos': pos.group(1).strip() if pos else '',
            'hinweis': txt(sym.group(1)) if sym else '',
            'tags': [txt(x) for x in re.findall(r'<li>(.*?)</li>', a, re.S)],
            'link': more.group(1).lstrip('/') if more else '',
            'linktext': txt(more.group(2)) if more else '',
        })
    d['gruppen'].append({'titel': txt(re.search(r'<h3>(.*?)</h3>', g, re.S).group(1)), 'karten': karten})

r = region('gaeste')
im = re.search(r'<img([^>]*)>', r).group(1)
d['gaeste'] = {
    'titel': txt(re.search(r'<h2>(.*?)</h2>', r, re.S).group(1)),
    'text': '\n\n'.join(txt(p) for p in re.findall(r'<p>(.*?)</p>', r, re.S)),
    'bild': attr(im, 'src'), 'alt': attr(im, 'alt'), 'breite': int(attr(im, 'width') or 0), 'hoehe': int(attr(im, 'height') or 0),
}

r = region('live')
kach = []
for cls, f in re.findall(r'<figure class="tile([^"]*)">(.*?)</figure>', r, re.S):
    strong = txt(re.search(r'<strong>(.*?)</strong>', f, re.S).group(1))
    sp = re.search(r'</strong>\s*<span>(.*?)</span>', f, re.S)
    if 'wide' in cls:
        im = re.search(r'<img([^>]*)>', f).group(1)
        kach.append({'typ': 'bild', 'bild': attr(im, 'src'), 'alt': attr(im, 'alt'), 'titel': strong, 'untertitel': txt(sp.group(1)) if sp else ''})
    else:
        v = re.search(r'<video([^>]*)>', f).group(1)
        btn = re.search(r'<button class="tile-btn"([^>]*)>', f).group(1)
        kach.append({
            'typ': 'video', 'id': attr(btn, 'data-film'), 'video': attr(v, 'src'), 'poster': attr(v, 'poster'),
            'alt': attr(v, 'aria-label'), 'titel': strong, 'untertitel': txt(sp.group(1)) if sp else '',
            'knopf': txt(re.search(r'<span class="tb-l">(.*?)</span>', f, re.S).group(1)), 'oben': ' wm' in cls,
        })
d['live'] = {
    'titel': txt(re.search(r'<h2>(.*?)</h2>', r, re.S).group(1)),
    'text': txt(re.search(r'<p class="hl-sub">(.*?)</p>', r, re.S).group(1)),
    'kacheln': kach,
}

r = region('pakete')
pk = json.loads(region('PK', js=True).strip()[len('const PK='):].rstrip(';').replace("'", '"'))
d['pakete'] = {
    'titel': txt(re.search(r'<h2>(.*?)</h2>', r, re.S).group(1)),
    'text': '\n\n'.join(txt(p) for p in re.findall(r'<p class="intro">(.*?)</p>', r, re.S)),
    'hinweis': txt(re.findall(r'<p>(.*?)</p>', r, re.S)[-1]),
    'liste': [{'name': p[0], 'titel': p[1], 'untertitel': p[2], 'umfang': p[3], 'anlass': p[4], 'leistungen': p[5]} for p in pk],
}

# Bewertungen: Vorlagen-Strings mit Backticks in JSON übersetzen
rv = region('RV', js=True).strip()[len('const RV='):].rstrip(';')
bw = []
for m in re.finditer(r"\[\s*'((?:[^'\\]|\\.)*)'\s*,\s*'((?:[^'\\]|\\.)*)'\s*,\s*'((?:[^'\\]|\\.)*)'\s*,\s*'([gr])'\s*,\s*`([^`]*)`\s*(?:,\s*(\d))?\s*\]", rv):
    bw.append({'kurz': m.group(1), 'name': m.group(2), 'anlass': m.group(3), 'quelle': m.group(4), 'text': m.group(5), 'sterne': int(m.group(6) or 5), 'bild': ''})
if not bw:
    bw = [{'kurz': b[0], 'name': b[1], 'anlass': b[2], 'quelle': b[3], 'text': b[4], 'sterne': (b[5] if len(b) > 5 else 5), 'bild': ''} for b in json.loads(rv)]
kd = region('kd')
fotos = re.findall(r'<img src="([^"]+)"', kd)
# Fotos im Bewertungskopf den Personen zuordnen (k-senita, k-andre)
for b in bw:
    for f in fotos:
        key = f.rsplit('/', 1)[-1].replace('k-', '').split('.')[0]
        if key and key.lower() in b['name'].lower():
            b['bild'] = f
d['bewertungen'] = bw

r = region('zuhause')
d['zuhause'] = {
    'titel1': txt(re.search(r'<h2[^>]*>(.*?)<span', r, re.S).group(1)),
    'titel2': txt(re.search(r'<span class="gt">(.*?)</span>', r, re.S).group(1)),
    'text': '\n\n'.join(txt(p) for p in re.findall(r'<p class="intro">(.*?)</p>', r, re.S)),
}
r = region('termine')
d['termine'] = {'titel': txt(re.search(r'<h2>(.*?)</h2>', r, re.S).group(1)),
                'text': '\n\n'.join(txt(p) for p in re.findall(r'<p class="intro">(.*?)</p>', r, re.S))}
r = region('fragen')
d['fragen'] = {'titel': txt(re.search(r'<h2>(.*?)</h2>', r, re.S).group(1)),
               'liste': [{'frage': txt(q), 'antwort': '\n\n'.join(txt(p) for p in re.findall(r'<p>(.*?)</p>', a, re.S))}
                         for q, a in re.findall(r'<summary>(.*?)<i class="pl"></i></summary>(.*?)</details>', r, re.S)]}

open(OUT, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, indent=1) + '\n')
print('ok:', ', '.join('%s=%s' % (k, len(v) if isinstance(v, list) else 'x') for k, v in d.items()))
