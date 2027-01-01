#!/usr/bin/env python3
"""Schnelle Prüfung der neuen Website (ohne Browser):
python3 scripts/v3-test.py  -> Ausgabe „alles ok“ oder eine Liste der Fehler."""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pub = os.path.join(ROOT, 'public', 'v3neu')
s = open(os.path.join(pub, 'index.html'), encoding='utf-8').read()
V2P = json.loads(re.search(r'const V2P=(\{.*?\})', s).group(1))
fehler = []

# 1. Seitendateien aktuell und vollständig
cfg = open(os.path.join(ROOT, 'next.config.ts'), encoding='utf-8').read()
smap = open(os.path.join(ROOT, 'src', 'app', 'sitemap.ts'), encoding='utf-8').read()
titel = set()
for k, slug in V2P.items():
    if not slug:
        continue
    f = os.path.join(pub, 'seiten', slug + '.html')
    if not os.path.exists(f):
        fehler.append(f'Seite fehlt: {slug} (scripts/v3-seiten.py ausführen)'); continue
    h = open(f, encoding='utf-8').read()
    t = re.search(r'<title>([^<]*)</title>', h).group(1)
    if t in titel: fehler.append(f'Doppelter Titel: {t}')
    titel.add(t)
    if f'<link rel="canonical" href="https://www.djraphx.at/{slug}">' not in h: fehler.append(f'Canonical falsch: {slug}')
    if f'content="https://www.djraphx.at/{slug}"' not in h: fehler.append(f'og:url falsch: {slug}')
    if not re.search(r'id="v-' + re.escape(k) + r'">', h): fehler.append(f'Ansicht nicht sichtbar: {slug}')
    if '<div class="view" id="v-home" hidden>' not in h: fehler.append(f'Startseite nicht versteckt: {slug}')
    # Inhalt außer Kopf muss gleich index.html sein (sonst wurde vergessen, neu zu erzeugen)
    strip = lambda x: re.sub(r' hidden>', '>', x[x.find('<body'):])
    if strip(h) != strip(s): fehler.append(f'Seite veraltet: {slug} (scripts/v3-seiten.py ausführen)')
    if f"'{slug}'" not in cfg: fehler.append(f'Fehlt in next.config.ts: {slug}')
    if f'"{slug}"' not in smap: fehler.append(f'Fehlt in sitemap.ts: {slug}')

# 2. Keine alten #-Links auf Ansichten mehr
for m in re.finditer(r'<a\b[^>]*href="#([a-z-]+)"', s):
    if m.group(1) in V2P: fehler.append(f'Alter #-Link: #{m.group(1)}')

# 3. Jede Ansicht hat genau eine H1
views = re.split(r'<div class="view', s)[1:]
for v in views:
    vid = re.match(r'[^>]*id="v-([a-z-]+)"', v).group(1)
    n = len(re.findall(r'<h1[\s>]', v.split('<div class="view')[0]))
    if vid != 'home' and n != 1: fehler.append(f'H1-Anzahl {n} in {vid}')

# 4. Formular: Gäste- und Spielzeit-Auswahl
for o in ['Bis 50 Gäste', '51–100 Gäste', '101–150 Gäste', '151–200 Gäste', 'Über 200 Gäste', 'Noch nicht bekannt', 'Über 4 bis 6 Stunden']:
    if f"'{o}'" not in s: fehler.append(f'Formular-Option fehlt: {o}')
if 'id="sv-hp"' not in s: fehler.append('Spam-Falle im Formular fehlt')

print('alles ok' if not fehler else '\n'.join(fehler))
sys.exit(1 if fehler else 0)
