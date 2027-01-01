#!/usr/bin/env python3
"""Bearbeitbare Bereiche der Unterseiten (Anlässe, Über mich, Partner, Impressum, Datenschutz)
und die Reihenfolge der Abschnitte der Startseite.

1. Setzt einmalig Markierungen (HTML-Kommentare) in public/v3neu/index.html:
   <!--ar:P--> … <!--/ar:P-->  Bereich, dessen Abschnitte umsortiert werden können
   <!--a:ID--> … <!--/a:ID-->   ein Abschnitt
   <!--t:ID--> … <!--/t:ID-->   ein Text (Fett, Links und Zeilenumbrüche werden mitgenommen)
   <!--d:ID--> … <!--/d:ID-->   ein ganzes Textdokument (Überschriften, Absätze, Listen)
   <!--l:ID--> … <!--/l:ID-->   eine Liste gleichartiger Einträge, je Eintrag <!--e:ID-->…<!--/e:ID-->
   <!--b:ID-->                   vor einem <img>: Bild austauschbar
   <!--h:ID-->                   vor einem <a>: Linkadresse änderbar
2. Liest die markierte Seite und schreibt den Aufbau samt Standardwerten nach
   src/lib/seiten-schema.json (für den Admin-Bereich).

Aufruf: python3 scripts/seiten-cms.py   (danach python3 scripts/v3-seiten.py)
Die Markierungen bleiben beim nächsten Aufruf erhalten, IDs ändern sich nicht.
"""
import html
import json
import os
import re
import sys
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'public', 'v3neu', 'index.html')
OUT = os.path.join(ROOT, 'src', 'lib', 'seiten-schema.json')

# Seite (Schlüssel im Admin) -> (View-ID, Kürzel für IDs, Name, Adresse)
SEITEN = [
    ('home', 'v-home', 'st', 'Startseite', '/'),
    ('hochzeiten', 'v-hochzeiten', 'hz', 'Hochzeiten', '/hochzeits-dj-kaernten'),
    ('firmenfeiern', 'v-firmenfeiern', 'ff', 'Firmenfeiern', '/firmenfeier-dj-kaernten'),
    ('geburtstage', 'v-geburtstage', 'gb', 'Geburtstage', '/geburtstags-dj-kaernten'),
    ('club-bar', 'v-club-bar', 'cb', 'Club & Bar', '/club-dj-kaernten'),
    ('maturabaelle', 'v-maturabaelle', 'mb', 'Maturabälle', '/maturaball-dj-kaernten'),
    ('zeltfeste', 'v-zeltfeste', 'zf', 'Zelt- & Vereinsfeste', '/zeltfest-dj-kaernten'),
    ('ueber-mich', 'v-ueber-mich', 'um', 'Über mich', '/ueber-mich'),
    ('partner', 'v-partner', 'pt', 'Partner', '/partner'),
    ('impressum', 'v-impressum', 'im', 'Impressum', '/impressum'),
    ('datenschutz', 'v-datenschutz', 'ds', 'Datenschutz', '/datenschutz'),
]
# Startseite: nur die Reihenfolge; Startbild bleibt oben, ausgeblendete Abschnitte bleiben, wo sie sind
HOME_FIX = {'start', 'film', 'abend', 'h-anlaesse'}

VOID = {'img', 'br', 'input', 'source', 'meta', 'link', 'hr', 'wbr', 'area', 'col', 'embed', 'track', 'use', 'path'}
INLINE_OK = {'b', 'strong', 'a', 'br'}
SKIP = {'style', 'script', 'svg', 'template', 'noscript', 'canvas', 'video', 'iframe', 'select', 'textarea', 'dialog'}


class Node:
    def __init__(self, tag, attrs, start, parent):
        self.tag, self.attrs, self.start, self.parent = tag, dict(attrs), start, parent
        self.attr_list = attrs
        self.tag_end = None  # Ende des Start-Tags
        self.close_start = None  # Beginn des End-Tags
        self.end = None  # Ende des End-Tags
        self.kids = []  # Nodes und Texte: ('text', start, end)


class Dom(HTMLParser):
    def __init__(self, src):
        super().__init__(convert_charrefs=False)
        self.src = src
        self.lines = [0]
        for m in re.finditer('\n', src):
            self.lines.append(m.end())
        self.root = Node('#root', [], 0, None)
        self.cur = self.root
        self.feed(src)
        self.close()

    def off(self):
        l, c = self.getpos()
        return self.lines[l - 1] + c

    def handle_starttag(self, tag, attrs):
        o = self.off()
        n = Node(tag, attrs, o, self.cur)
        n.tag_end = o + len(self.get_starttag_text())
        self.cur.kids.append(n)
        if tag in VOID:
            n.close_start = n.end = n.tag_end
        else:
            self.cur = n

    def handle_startendtag(self, tag, attrs):
        o = self.off()
        n = Node(tag, attrs, o, self.cur)
        n.tag_end = n.close_start = n.end = o + len(self.get_starttag_text())
        self.cur.kids.append(n)

    def handle_endtag(self, tag):
        o = self.off()
        k = self.cur
        while k is not self.root and k.tag != tag:
            k = k.parent
        if k is self.root:
            return
        # nicht geschlossene Elemente dazwischen enden hier
        x = self.cur
        while x is not k:
            x.close_start = x.end = o
            x = x.parent
        k.close_start = o
        k.end = self.src.index('>', o) + 1
        self.cur = k.parent

    def _text(self, start, end):
        if end > start:
            self.cur.kids.append(('text', start, end))

    def handle_data(self, d):
        o = self.off()
        self._text(o, o + len(d))

    def handle_entityref(self, name):
        o = self.off()
        self._text(o, self.src.index(';', o) + 1)

    def handle_charref(self, name):
        o = self.off()
        self._text(o, self.src.index(';', o) + 1)

    def handle_comment(self, d):
        o = self.off()
        self.cur.kids.append(('comment', o, o + len(d) + 7))


def find_id(n, vid):
    if isinstance(n, tuple):
        return None
    if n.attrs.get('id') == vid:
        return n
    for k in n.kids:
        r = find_id(k, vid)
        if r:
            return r
    return None


def elems(n):
    return [k for k in n.kids if not isinstance(k, tuple)]


def raw(src, a, b):
    return src[a:b]


def text_of(src, n):
    """Sichtbarer Text eines Knotens (ohne svg/style)."""
    if isinstance(n, tuple):
        return html.unescape(src[n[1]:n[2]]) if n[0] == 'text' else ''
    if n.tag in SKIP:
        return ''
    if n.tag == 'br':
        return ' '
    return ''.join(text_of(src, k) for k in n.kids)


def simple_inline(src, k):
    """Gehört der Knoten zu einem einfachen Textlauf (Text, br, b/strong, a mit href)?"""
    if isinstance(k, tuple):
        return k[0] == 'text'
    if k.tag not in INLINE_OK:
        return False
    if k.tag == 'br':
        return True
    if any(isinstance(x, Node) for x in k.kids):
        return False
    if k.tag in ('b', 'strong'):
        return not k.attrs
    return set(k.attrs) <= {'href', 'target', 'rel'} and 'href' in k.attrs


def has_word(s):
    return re.search(r'[0-9A-Za-zÄÖÜäöüß]', s) is not None


def list_label(p, first):
    c = (p.attrs.get('class') or '') + ' ' + (first.attrs.get('class') or '')
    t = first.tag
    for key, lab in [('tags', 'Schlagwörter'), ('fq', 'Fragen'), ('fl-l', 'Ablauf'), (' ck', 'Leistungen'),
                     ('wy-g', 'Vorteile'), ('hp-g', 'Fotos'), ('so', 'Kanäle'), ('lg-g', 'Karten'),
                     ('pt-c', 'Partner')]:
        if key in ' ' + c:
            return lab
    if t == 'details':
        return 'Fragen'
    if 'card' in c or t == 'article':
        return 'Karten'
    if t == 'figure':
        return 'Bilder'
    if p.tag == 'ul' and p.parent is not None and p.parent.attrs.get('id') == 'partner':
        return 'Partner'
    return 'Einträge'


def is_list(p):
    ks = [k for k in elems(p) if k.tag not in ('br', 'style', 'script', 'svg', 'i')]
    if len(ks) < 2 or len(ks) != len(elems(p)):
        return False
    t, c = ks[0].tag, ks[0].attrs.get('class')
    if t == 'div' and not c:  # Spalten eines Abschnitts
        return False
    if t in INLINE_OK or t in ('span', 'em', 'i', 'small'):
        return False
    return all(k.tag == t and k.attrs.get('class') == c for k in ks)


def plan(src, dom):
    """Liefert die Einfügungen [(pos, text)] für alle Seiten, die noch nicht markiert sind."""
    ins = []
    for key, vid, kz, name, _ in SEITEN:
        if '<!--ar:%s-->' % kz in src or '<!--t:%s' % kz in src:
            continue
        v = find_id(dom.root, vid)
        if v is None:
            sys.exit('View nicht gefunden: ' + vid)
        z = {'n': 0}

        def nid():
            z['n'] += 1
            return '%s%d' % (kz, z['n'])

        # Abschnitte
        secs = [k for k in elems(v) if k.tag == 'section']
        if key == 'home':
            secs = [s for s in secs if s.attrs.get('id') not in HOME_FIX]
        if len(secs) >= 2:
            ins.append((secs[0].start, '<!--ar:%s-->' % kz))
            ins.append((secs[-1].end, '<!--/ar:%s-->' % kz))
            for s in secs:
                i = nid()
                ins.append((s.start, '<!--a:%s-->' % i))
                ins.append((s.end, '<!--/a:%s-->' % i))
        if key == 'home':
            continue

        def walk(n):
            if isinstance(n, tuple) or n.tag in SKIP:
                return
            cls = n.attrs.get('class') or ''
            if 'sr' in cls.split():
                return
            if 'lg-t' in cls.split():  # ganzes Textdokument (Datenschutz)
                i = nid()
                ins.append((n.tag_end, '<!--d:%s-->' % i))
                ins.append((n.close_start, '<!--/d:%s-->' % i))
                return
            if n.tag == 'img':
                ins.append((n.start, '<!--b:%s-->' % nid()))
                return
            if n.tag == 'a' and re.match(r'https?://', n.attrs.get('href', '')) and n.attrs.get('class'):
                ins.append((n.start, '<!--h:%s-->' % nid()))
            if is_list(n):
                i = nid()
                ks = elems(n)
                ins.append((ks[0].start, '<!--l:%s-->' % i))
                ins.append((ks[-1].end, '<!--/l:%s-->' % i))
                for k in ks:
                    j = nid()
                    ins.append((k.start, '<!--e:%s-->' % j))
                    walk_kids(k)
                    ins.append((k.end, '<!--/e:%s-->' % j))
                return
            walk_kids(n)

        def walk_kids(n):
            run = []

            def flush():
                if not run:
                    return
                a = run[0][1] if isinstance(run[0], tuple) else run[0].start
                b = run[-1][2] if isinstance(run[-1], tuple) else run[-1].end
                seg = src[a:b]
                # Leerraum außen vor lassen
                a2 = a + (len(seg) - len(seg.lstrip()))
                b2 = b - (len(seg) - len(seg.rstrip()))
                if len(run) == 1 and isinstance(run[0], Node) and run[0].tag in ('b', 'strong'):
                    a2, b2 = run[0].tag_end, run[0].close_start
                if b2 > a2 and has_word(html.unescape(re.sub(r'<[^>]+>', '', src[a2:b2]))):
                    i = nid()
                    ins.append((a2, '<!--t:%s-->' % i))
                    ins.append((b2, '<!--/t:%s-->' % i))
                run.clear()

            for k in n.kids:
                if isinstance(k, tuple) and k[0] == 'comment':
                    flush()
                elif simple_inline(src, k):
                    run.append(k)
                else:
                    flush()
                    walk(k)
            flush()

        # Inhalt der View: alles außer den Abschnitts-Tags selbst
        for k in v.kids:
            walk(k)
    return ins


# ---------------- Aufbau aus der markierten Seite lesen ----------------

def inline_md(s):
    """HTML eines Textlaufs -> einfache Schreibweise: **fett**, [Text](Link), Zeilenumbruch."""
    s = re.sub(r'\s+', ' ', s)
    s = re.sub(r'<br\s*/?>\s*', '\n', s)
    s = re.sub(r'<(b|strong)>(.*?)</\1>', lambda m: '**' + m.group(2) + '**', s, flags=re.S)
    s = re.sub(r'<a\b[^>]*\bhref="([^"]*)"[^>]*>(.*?)</a>', lambda m: '[' + m.group(2) + '](' + html.unescape(m.group(1)) + ')', s, flags=re.S)
    if '<' in s:
        raise ValueError('Unerwartetes HTML im Text: ' + s[:80])
    return html.unescape(s).strip()


def dok_md(s):
    """Textdokument (h2, p, ul) -> Markdown."""
    out = []
    for m in re.finditer(r'<(h2|h3|p|ul)[^>]*>([\s\S]*?)</\1>', s):
        t, inner = m.group(1), m.group(2)
        if t == 'h2':
            out.append('## ' + inline_md(inner))
        elif t == 'h3':
            out.append('### ' + inline_md(inner))
        elif t == 'p':
            out.append(inline_md(inner))
        else:
            out.append('\n'.join('- ' + inline_md(li) for li in re.findall(r'<li[^>]*>([\s\S]*?)</li>', inner)))
    return '\n\n'.join(out)


TAG_LABEL = {'h1': 'Große Überschrift', 'h2': 'Überschrift', 'h3': 'Titel', 'h4': 'Titel', 'p': 'Text',
             'li': 'Punkt', 'summary': 'Frage', 'b': 'Fett', 'small': 'Zusatz', 'a': 'Link-Text',
             'button': 'Knopf-Text', 'figcaption': 'Bildunterschrift', 'span': 'Text', 'i': 'Text', 'em': 'Text',
             'blockquote': 'Zitat'}


def feld_label(stack):
    if not stack:
        return 'Text'
    tag, cls = stack[-1]
    cl = cls.split()
    alle = ' '.join(c for _, c in stack)
    if tag == 'span' and set(cl) & {'gr', 'g', 'um-gr'}:
        return 'Farbig hervorgehoben'
    if 'sym' in cl:
        return 'Bildhinweis'
    if set(cl) & {'k', 'um-k', 'kc-k'}:
        return 'Kleine Überschrift'
    if 'pb' in cl:
        return 'Knopf-Text'
    if 'pt-c' in alle:
        return {'b': 'Name', 'small': 'Beschreibung'}.get(tag, TAG_LABEL.get(tag, 'Text'))
    if tag == 'b' and 'fl-l' in alle:
        return 'Uhrzeit'
    if tag in ('b', 'strong'):
        return 'Hervorgehoben'
    # Teil einer Überschrift (z. B. neben farbigem Teil)
    for t, _ in reversed(stack):
        if t in ('h1', 'h2'):
            return TAG_LABEL[t]
    return TAG_LABEL.get(tag, 'Text')


def schema(src):
    """Baut den Aufbau je Seite aus den Markierungen."""
    dom = Dom(src)
    res = {}
    for key, vid, kz, name, pfad in SEITEN:
        v = find_id(dom.root, vid)
        seite = {'name': name, 'pfad': pfad, 'bloecke': []}
        kopf = {'typ': 'kopf', 'label': 'Kopfbereich', 'kinder': []}

        def parse(nodes, ziel, tagstack):
            i = 0
            while i < len(nodes):
                k = nodes[i]
                if isinstance(k, tuple):
                    if k[0] == 'comment':
                        c = src[k[1] + 4:k[2] - 3]
                        m = re.match(r'([a-z]{1,2}):([a-z]{2}\d+)$', c)
                        if m and m.group(2).startswith(kz):
                            typ, fid = m.groups()
                            if typ == 't':
                                j = src.index('<!--/t:%s-->' % fid, k[2])
                                innen = src[k[2]:j]
                                parent = tagstack[-1][0] if tagstack else 'p'
                                wert = inline_md(innen)
                                ziel.append({'typ': 'text', 'id': fid, 'label': feld_label(tagstack),
                                             'wert': wert, 'lang': parent in ('p', 'summary', 'li', 'figcaption', 'blockquote') and len(wert) > 60})
                                # bis hinter das Ende springen
                                while i < len(nodes) and not (isinstance(nodes[i], tuple) and nodes[i][1] >= j):
                                    i += 1
                                continue
                            if typ == 'd':
                                j = src.index('<!--/d:%s-->' % fid, k[2])
                                ziel.append({'typ': 'dok', 'id': fid, 'label': 'Text', 'wert': dok_md(src[k[2]:j])})
                                while i < len(nodes) and not (isinstance(nodes[i], tuple) and nodes[i][1] >= j):
                                    i += 1
                                continue
                            if typ == 'b':
                                img = next(x for x in nodes[i + 1:] if not isinstance(x, tuple))
                                a = img.attrs
                                ziel.append({'typ': 'bild', 'id': fid, 'label': 'Bild', 'wert': {
                                    'bild': a.get('src', ''), 'alt': a.get('alt', ''),
                                    'breite': int(a.get('width') or 0), 'hoehe': int(a.get('height') or 0)}})
                            elif typ == 'h':
                                an = next(x for x in nodes[i + 1:] if not isinstance(x, tuple))
                                ziel.append({'typ': 'link', 'id': fid, 'label': 'Linkadresse', 'wert': html.unescape(an.attrs.get('href', ''))})
                            elif typ == 'l':
                                j = src.index('<!--/l:%s-->' % fid, k[2])
                                liste = {'typ': 'liste', 'id': fid, 'label': 'Einträge', 'eintraege': []}
                                ziel.append(liste)
                                first = None
                                i += 1
                                while i < len(nodes) and not (isinstance(nodes[i], tuple) and nodes[i][1] >= j):
                                    x = nodes[i]
                                    if isinstance(x, tuple) and x[0] == 'comment':
                                        me = re.match(r'e:([a-z]{2}\d+)$', src[x[1] + 4:x[2] - 3])
                                        if me:
                                            el = next(y for y in nodes[i + 1:] if not isinstance(y, tuple))
                                            first = first or el
                                            kinder = []
                                            parse(el.kids, kinder, tagstack + [(el.tag, el.attrs.get('class') or '')])
                                            liste['eintraege'].append({'id': me.group(1), 'kinder': kinder})
                                    i += 1
                                if first is not None:
                                    liste['label'] = list_label(first.parent, first)
                                continue
                            elif typ == 'a':
                                sec = next(x for x in nodes[i + 1:] if not isinstance(x, tuple))
                                kinder = []
                                parse(sec.kids, kinder, tagstack + [(sec.tag, sec.attrs.get('class') or '')])
                                seite['bloecke'].append({'typ': 'abschnitt', 'id': fid, 'label': abschnitt_label(src, sec), 'kinder': kinder})
                                # Abschnitt selbst nicht noch einmal durchlaufen
                                while nodes[i] is not sec:
                                    i += 1
                                i += 1
                                continue
                    i += 1
                    continue
                if k.tag in SKIP:
                    i += 1
                    continue
                if k.tag == 'section' and ziel is kopf['kinder'] and (key != 'home'):
                    # Abschnitt ohne Markierung (z. B. einziger Abschnitt)
                    kinder = []
                    parse(k.kids, kinder, tagstack + [(k.tag, k.attrs.get('class') or '')])
                    if kinder:
                        seite['bloecke'].append({'typ': 'kopf', 'label': 'Inhalt', 'kinder': kinder})
                    i += 1
                    continue
                parse(k.kids, ziel, tagstack + [(k.tag, k.attrs.get('class') or '')])
                i += 1

        parse(v.kids, kopf['kinder'], [])
        if kopf['kinder']:
            seite['bloecke'].insert(0, kopf)
        res[key] = seite
    return res


def abschnitt_label(src, sec):
    def first_h(n):
        for k in elems(n):
            if k.tag in ('h1', 'h2'):
                return k
            r = first_h(k)
            if r is not None:
                return r
        return None
    h = first_h(sec)
    t = re.sub(r'\s+', ' ', text_of(src, h)).strip() if h is not None else ''
    return t or sec.attrs.get('id') or 'Abschnitt'


def main():
    src = open(P, encoding='utf-8').read()
    ins = plan(src, Dom(src))
    if ins:
        # von hinten nach vorne einfügen; bei gleicher Stelle: schließende vor öffnenden Markierungen
        ins.sort(key=lambda x: (x[0], 0 if x[1].startswith('<!--/') else 1))
        out, last = [], len(src)
        for pos, t in reversed(ins):
            out.append(src[pos:last])
            out.append(t)
            last = pos
        out.append(src[:last])
        src = ''.join(reversed(out))
        open(P, 'w', encoding='utf-8').write(src)
    sch = schema(src)
    open(OUT, 'w', encoding='utf-8').write(json.dumps(sch, ensure_ascii=False, indent=1) + '\n')
    def zaehle(ks):
        n = 0
        for k in ks:
            n += 1
            if k['typ'] == 'liste':
                n += sum(zaehle(e['kinder']) for e in k['eintraege'])
            elif 'kinder' in k:
                n += zaehle(k['kinder'])
        return n
    print('Markierungen neu:', len(ins))
    for k, s in sch.items():
        print(' %-13s Blöcke %2d  Elemente %3d' % (k, len(s['bloecke']), zaehle(s['bloecke'])))


if __name__ == '__main__':
    main()
