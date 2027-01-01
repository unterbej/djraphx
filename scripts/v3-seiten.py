#!/usr/bin/env python3
"""Erzeugt aus public/v3neu/index.html je Unterseite eine eigene HTML-Datei
(public/v3neu/seiten/<pfad>.html) mit eigenem Titel, Beschreibung, Canonical
und Social-Media-Vorschau. So bekommen Google, WhatsApp & Co. für jede Seite
die richtigen Angaben, ohne dass JavaScript laufen muss.

Nach jeder Änderung an public/v3neu/index.html erneut ausführen:
    python3 scripts/v3-seiten.py
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'public', 'v3neu', 'index.html')
OUT = os.path.join(ROOT, 'public', 'v3neu', 'seiten')
DOMAIN = 'https://www.djraphx.at'

s = open(SRC, encoding='utf-8').read()
V2P = json.loads(re.search(r'const V2P=(\{.*?\})', s).group(1))
META = json.loads(re.search(r'const META=(\{.*?\});', s).group(1))


def attr(x):
    return x.replace('&', '&amp;').replace('"', '&quot;')


def setmeta(h, sel, val):
    pat = re.compile(r'(<meta (?:name|property)="' + re.escape(sel) + r'" content=")[^"]*(")')
    assert pat.search(h), sel
    return pat.sub(lambda m: m.group(1) + attr(val) + m.group(2), h, count=1)


os.makedirs(OUT, exist_ok=True)
keep = set()
for key, slug in V2P.items():
    if not slug:
        continue
    title, desc = META[key]
    url = f'{DOMAIN}/{slug}'
    h = s
    h = re.sub(r'<title>[^<]*</title>', '<title>' + title.replace('&', '&amp;') + '</title>', h, count=1)
    h = setmeta(h, 'description', desc)
    h = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{url}">', h, count=1)
    h = setmeta(h, 'og:url', url)
    h = setmeta(h, 'og:title', title)
    h = setmeta(h, 'og:description', desc)
    h = setmeta(h, 'twitter:title', title)
    h = setmeta(h, 'twitter:description', desc)
    # richtige Ansicht schon im HTML sichtbar (kein Aufblitzen der Startseite)
    h = h.replace('<div class="view" id="v-home">', '<div class="view" id="v-home" hidden>', 1)
    h, n = re.subn(r'(<div class="view(?: lg)?" id="v-' + re.escape(key) + r'") hidden>', r'\1>', h, count=1)
    assert n == 1, key
    fn = os.path.join(OUT, slug + '.html')
    open(fn, 'w', encoding='utf-8').write(h)
    keep.add(slug + '.html')
    print('erzeugt', os.path.relpath(fn, ROOT))
for f in os.listdir(OUT):
    if f.endswith('.html') and f not in keep:
        os.remove(os.path.join(OUT, f))
        print('entfernt', f)
