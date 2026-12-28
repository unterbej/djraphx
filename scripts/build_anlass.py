# Erzeugt die Anlass-Unterseiten (public/v3/anlass/*.html) aus einer Vorlage.
import json, html, os, sys
from urllib.parse import quote_plus
ROOT = sys.argv[1]
OUT = os.path.join(ROOT, 'public/v3/anlass')
os.makedirs(OUT, exist_ok=True)
REV = {r['name'].split()[-1].lower(): r for r in json.load(open(os.path.join(os.path.dirname(__file__), 'anlass-reviews.json')))}
E = html.escape

PK = {
 'Hochzeitspaket': ('Hochzeit', 'Von der Trauung bis zur Partynacht', [('Spielzeit', 'bis zu 8 Stunden'), ('Technik', 'Sound und Licht')], ['Professionelle Soundanlage', 'Stimmungsvolle Lichttechnik', 'Persönliches Vorgespräch und Musikwunschliste', 'Musik vom Empfang bis zum Hochzeitstanz', 'Mikrofon für Reden und Ansagen', 'Aufbau und Abbau inklusive']),
 'Geburtstagspaket': ('Geburtstag', 'Für Geburtstage und private Feiern', [('Spielzeit', '4 bis 6 Stunden'), ('Gäste', 'bis 100')], ['Professionelle Soundanlage', 'Lichttechnik für die Tanzfläche', 'Vorgespräch und Musikwünsche', 'Persönliche Musikplanung', 'Aufbau und Abbau inklusive']),
 'Firmenfeierpaket': ('Firmenfeier', 'Für Firmen- und Weihnachtsfeiern', [('Spielzeit', '6 bis 8 Stunden'), ('Gäste', 'bis 200')], ['Professionelle Soundanlage', 'Moderne Lichttechnik', 'Mikrofon für Reden und Ansagen', 'Persönliche Musikplanung', 'Vorgespräch und Musikwünsche', 'Aufbau und Abbau inklusive']),
 'Club & Bar Paket': ('Club & Bar', 'Für Clubs, Bars und Nacht-Events', [('Spielzeit', 'nach Anfrage'), ('Technik', 'Anlage vor Ort')], ['Open Format', 'Eigene Set-Vorbereitung', 'Exklusive Übergänge und Mashups', 'Energieaufbau über den Abend', 'Event-Promotion']),
 'Paket Öffentliche Veranstaltung': ('Öffentliche Veranstaltung', 'Für Bälle, Zeltfeste und Stadtfeste', [('Gäste', 'ab 200'), ('Technik', 'Showtechnik')], ['Große professionelle Soundanlage', 'Professionelle Lichttechnik', 'Funkmikrofone', 'Nebelmaschine und Showeffekte', 'Persönliche Musikplanung', 'Aufbau und Abbau inklusive']),
}

NAV = [('hochzeit', '💍', 'Hochzeit', 'Elegant und emotional'), ('firmenfeier', '🏢', 'Firmenfeier', 'Hochwertig und professionell'),
       ('weihnachtsfeier', '🎄', 'Weihnachtsfeier', 'Festlich und gemütlich'), ('geburtstag', '🎂', 'Geburtstag', 'Persönlich und ausgelassen'),
       ('maturaball', '🎓', 'Maturaball', 'Modern und energiegeladen'), ('zeltfest', '🎪', 'Zeltfest', 'Große Bühne, volle Stimmung'),
       ('club', '🎧', 'Club & Bar', 'Open Format bis zum letzten Track')]

P = {}
P['hochzeit'] = dict(
 emoji='💍', name='Hochzeit', anlass='Hochzeit', paket='Hochzeitspaket', a1='#F5D6A8', a2='#E8AAA5', serif=True, no_emoji=True,
 title='Hochzeits-DJ in Kärnten | DJ RAPHX', desc='Hochzeits-DJ in Kärnten: Musik vom Empfang über den Hochzeitstanz bis zur Partynacht, mit Mikrofon für Reden und eurer Musikwunschliste. Jetzt Verfügbarkeit prüfen.',
 eyebrow='Hochzeits-DJ in Kärnten', h1='Euer Moment. Eure&nbsp;Geschichte. <em>Eure Musik.</em>',
 lead='Vom ersten gemeinsamen Tanz bis zur ausgelassenen Party mit euren Lieblingsmenschen. Ich begleite eure Hochzeit mit der Musik, die zu euch passt und Erinnerungen schafft, die bleiben.',
 media=('img', '/v3/img/hochzeit-paar.jpg', 760, 950, 'Brautpaar tanzt im Garten unter Lichterketten', '50% 60%', True),
 cards=[('Persönliche Planung', 'In einem gemeinsamen Vorgespräch besprechen wir eure Wünsche, den Ablauf und die musikalischen Highlights eurer Hochzeit.'),
        ('Eure Lieblingsmusik', 'Von euren persönlichen Lieblingssongs bis zu musikalischen No-Gos. Ihr bestimmt, was an eurem großen Tag gespielt wird.'),
        ('Emotionale Momente', 'Ob Trauung, Tortenanschnitt oder Hochzeitstanz. Ich begleite eure besonderen Momente mit der passenden Musik.'),
        ('Musik für alle Generationen', 'Von zeitlosen Klassikern bis zu aktuellen Hits. Ich bringe Jung und Alt gemeinsam auf die Tanzfläche.'),
        ('Professionelle Technik', 'Hochwertiger Sound, stimmungsvolle Beleuchtung und ein Mikrofon für Reden. Auf- und Abbau sind inklusive.'),
        ('Reibungsloser Ablauf', 'Ich stimme mich mit euren Trauzeugen, der Location und weiteren Dienstleistern ab, damit ihr euren Tag entspannt genießen könnt.')],
 music=[('Empfang', 'Leichte, warme Stimmung zum Ankommen und Anstoßen.', ['Lounge', 'Akustik-Pop', 'Sanfte Klassiker']),
        ('Abendessen', 'Dezent im Hintergrund, damit ihr euch gut unterhalten könnt.', ['Evergreens', 'Soul', 'Jazz-Pop']),
        ('Hochzeitstanz', 'Euer Lied, genau im richtigen Moment und mit passendem Licht.', ['Euer Song', 'Auf Wunsch als Mix']),
        ('Party', 'Danach wird gefeiert, für jede Generation etwas dabei.', ['Charts', 'Disco-Hits', 'Schlager', '90er und 2000er'])],
 mixes_soon=['Background Musik', 'Party Mix', 'Classic Mix'],
 flow=[('12:00 – 13:00', 'Empfang der Gäste', 'Sanfte Akustikmusik und romantische Songs zum Ankommen.'),
        ('13:00 – 14:00', 'Trauung', 'Eure persönlichen Lieblingslieder für Einzug, Ringtausch und Auszug.'),
        ('14:00 – 16:00', 'Agape & Gratulationen', 'Entspannte Lounge-Musik, Akustik-Cover und sommerliche Sounds.'),
        ('16:00 – 18:00', 'Kaffee & Hochzeitstorte', 'Dezente Hintergrundmusik und euer Wunschsong zum Tortenanschnitt.'),
        ('18:00 – 20:00', 'Hochzeitsessen', 'Stilvolle Dinner-Musik und musikalische Begleitung von Reden und Einlagen.'),
        ('20:00 – 20:30', 'Eröffnungstanz', 'Euer gemeinsamer Moment mit einem Lied, das euch verbindet.'),
        ('20:30 – 22:00', 'Party Warmup', 'Tanzbare Klassiker und bekannte Hits für alle Generationen.'),
        ('22:00 – 00:00', 'Hochzeitsparty', 'Partyklassiker, Charts und eure persönlichen Lieblingssongs.'),
        ('00:00 – 00:30', 'Mitternachtseinlage', 'Musikalische Begleitung von Überraschungen, Spielen und Hochzeitstraditionen.'),
        ('00:30 – 02:30', 'Peak Time', 'Die größten Partyhits, bekannte Mitsingklassiker und eigene Mashups.'),
        ('02:30 – 03:00', 'Closing', 'Noch einmal gemeinsam feiern und mit eurem persönlichen Abschlusssong die Nacht ausklingen lassen.')],
 flow_box=('Eure Hochzeit. Euer Zeitplan.', 'Jede Hochzeit ist einzigartig. Ihr könnt mich für den gesamten Tag oder für einzelne Abschnitte buchen. Gemeinsam gestalten wir den musikalischen Ablauf ganz nach euren Vorstellungen.'),
 tech=['Professionelle Soundanlage, abgestimmt auf eure Location', 'Stimmungsvolle Lichttechnik für Dinner und Tanzfläche', 'Mikrofon für Reden, Spiele und persönliche Worte', 'Auf Wunsch musikalische Begleitung der Trauung', 'Persönliches Kennenlerngespräch', 'Individuelle Planung des musikalischen Ablaufs', 'Persönliche Musikwunschliste und No-Go-Liste', 'Musikalische Begleitung besonderer Programmpunkte', 'Spontane Musikwünsche eurer Gäste', 'Live-Mixing und eigene Mashups', 'Musik für alle Generationen', 'Abstimmung mit Trauzeugen und Dienstleistern', 'Vorabbesichtigung der Location nach Absprache', 'Flexible Verlängerung der Spielzeit nach Vereinbarung', 'Dezenter und eleganter DJ-Aufbau', 'Aufbau, Soundcheck und Abbau inklusive'],
 reviews=[],
 faq_title='Häufige Fragen rund um eure Hochzeit.',
 faq=[('Wie früh sollten wir dich buchen?', 'Am besten, sobald euer Hochzeitsdatum feststeht. Besonders Samstage in den Sommermonaten sind sehr gefragt. Auch kurzfristige Anfragen sind jederzeit willkommen.'),
        ('Können wir dich auch nur für die Abendparty buchen?', 'Natürlich. Ihr entscheidet, ob ich euch bereits bei der Trauung, beim Empfang, beim Abendessen oder erst ab dem Eröffnungstanz begleite.'),
        ('Gibt es ein persönliches Kennenlerngespräch?', 'Ja, wir besprechen gemeinsam eure Vorstellungen, den Tagesablauf, eure Musikwünsche und alle besonderen Programmpunkte.'),
        ('Können wir unsere Musikwünsche vorab bekannt geben?', 'Selbstverständlich. Ihr könnt mir eure Lieblingssongs, Spotify-Playlists und auch Lieder schicken, die ihr auf keinen Fall hören möchtet.'),
        ('Nimmst du Musikwünsche unserer Gäste entgegen?', 'Sehr gerne. Ich integriere die Wünsche eurer Gäste passend zur Stimmung und berücksichtige dabei eure musikalischen Vorgaben.'),
        ('Spielst du Musik für alle Generationen?', 'Ja, von zeitlosen Klassikern über Austropop und Schlager bis hin zu aktuellen Charts und Partyhits. Die Musikauswahl stimme ich individuell auf eure Hochzeitsgesellschaft ab.'),
        ('Begleitest du auch unsere Trauung musikalisch?', 'Ja, auf Wunsch übernehme ich die musikalische Begleitung eurer Trauung vom Einzug über den Ringtausch bis zum gemeinsamen Auszug.'),
        ('Können wir unseren Hochzeitstanz individuell gestalten?', 'Natürlich. Ob romantischer Walzer, euer gemeinsames Lieblingslied oder ein individueller Hochzeitsmix, wir besprechen eure Wünsche im Vorfeld.'),
        ('Unterstützt du unsere Trauzeugen bei Überraschungen?', 'Ja, eure Trauzeugen können sich vorab direkt bei mir melden. So können wir Spiele, Überraschungen und musikalische Einlagen gemeinsam vorbereiten, ohne euch etwas zu verraten.'),
        ('Bringst du deine eigene Technik mit?', 'Ja, ich bringe eine auf eure Location abgestimmte Soundanlage, Lichttechnik und ein Mikrofon für Reden und Ansagen mit.'),
        ('Wann erfolgt der Aufbau?', 'Den Aufbau und Soundcheck plane ich so, dass alles vor Beginn meiner musikalischen Begleitung bereitsteht und eure Feier möglichst ungestört bleibt.'),
        ('Was passiert, wenn sich unser Zeitplan verschiebt?', 'Kleine Verzögerungen gehören zu vielen Hochzeiten dazu. Ich passe die musikalische Begleitung flexibel an den tatsächlichen Ablauf an.'),
        ('Können wir spontan verlängern?', 'Ja, sofern es die Vereinbarungen mit der Location und meine Verfügbarkeit zulassen. Die Kosten für zusätzliche Stunden besprechen wir bereits im Vorfeld.'),
        ('Was kostet ein Hochzeits-DJ?', 'Der Preis richtet sich nach der Spielzeit, dem Veranstaltungsort, der benötigten Technik und euren individuellen Wünschen. Ihr erhaltet ein transparentes, persönliches Angebot.'),
        ('Spielst du auch außerhalb von Kärnten?', 'Ja, ich begleite Hochzeiten in ganz Österreich und komme gerne zu eurer Wunschlocation.'),
        ('Wie läuft die Buchung ab?', 'Ihr schickt mir eine unverbindliche Anfrage mit eurem Hochzeitsdatum und der Location. Anschließend prüfen wir die Verfügbarkeit, lernen uns kennen und besprechen alle weiteren Details.')])

P['firmenfeier'] = dict(
 emoji='🏢', name='Firmenfeier', anlass='Firmenfeier', paket='Firmenfeierpaket', a1='#a9c7ff', a2='#3d6fff', serif=False,
 title='DJ für Firmenfeiern in Kärnten | DJ RAPHX', desc='DJ für Firmenfeiern in Kärnten: dezente Musik zum Empfang und Essen, Mikrofon für Reden und danach eine volle Tanzfläche. Professionell geplant, zuverlässig umgesetzt.',
 eyebrow='DJ für Firmenfeiern in Kärnten', h1='Professionell geplant. <em>Ausgelassen gefeiert.</em>',
 lead='Eure Firmenfeier soll zum Unternehmen passen: seriös beim Empfang und bei den Reden, ausgelassen auf der Tanzfläche. Ich sorge für beides und halte mich an euren Ablauf.',
 media=('img', '/v3/img/g-tracht-pult.webp', 700, 1050, 'DJ RAPHX in Hemd und Weste am DJ-Pult', '50% 30%', False),
 cards=[('Zuverlässig', 'Pünktlicher Aufbau, klarer Ablauf und ein fixer Ansprechpartner. Ihr könnt euch um eure Gäste kümmern.'),
        ('Passend zu euch', 'Ich stimme Musik und Lautstärke auf euer Publikum ab, vom Lehrling bis zur Geschäftsführung.'),
        ('Reden und Ehrungen', 'Mikrofon für Begrüßung, Ehrungen und Ansagen. Ich spiele passende Musik zu euren Programmpunkten.')],
 music=[('Empfang', 'Ein hochwertiger Rahmen zum Ankommen und Netzwerken.', ['Lounge', 'Deep House', 'Akustik']),
        ('Abendessen', 'Leise genug für Gespräche, mit Stil.', ['Evergreens', 'Soul', 'Jazz-Pop']),
        ('Party', 'Später wird gefeiert, alle Abteilungen auf einer Tanzfläche.', ['Charts', 'Disco-Hits', 'Party-Klassiker', 'Schlager'])],
 flow=[('18:00', 'Ankommen', 'Lounge-Musik zum Empfang und für die ersten Gespräche.'), ('19:00', 'Begrüßung und Reden', 'Mikrofon für Geschäftsführung, Ehrungen und Ansagen.'),
       ('19:30', 'Essen', 'Dezente Musik, damit sich alle gut unterhalten können.'), ('21:00', 'Tanzfläche', 'Ich eröffne die Tanzfläche und baue Schritt für Schritt Stimmung auf.'),
       ('23:30', 'Höhepunkt', 'Die größten Party-Hits, wenn die Stimmung am besten ist.'), ('00:30', 'Ausklang', 'Ein ruhiger Abschluss, ganz nach eurem Zeitplan.')],
 tech=['Professionelle Soundanlage für Reden und Musik', 'Moderne Lichttechnik', 'Mikrofon für Begrüßung und Ehrungen', 'Bei mehr als 150 Gästen mit Dobesch Showtechnik', 'Aufbau und Abbau inklusive'],
 reviews=['lagger', 'kapeller'],
 faq=[('Kannst du dezent anfangen und später Party machen?', 'Genau so plane ich Firmenfeiern: ruhig zum Empfang und Essen, danach steigere ich die Stimmung.'),
      ('Gibt es ein Mikrofon für Reden und Ehrungen?', 'Ja, ein Mikrofon für Reden und Ansagen ist im Firmenfeierpaket dabei.'),
      ('Was ist bei großen Feiern?', 'Bei mehr als 150 Gästen plane ich die Technik gemeinsam mit Dobesch Showtechnik. Für Veranstaltungen ab 200 Gästen gibt es das Paket Öffentliche Veranstaltung.'),
      ('Bekommen wir ein schriftliches Angebot?', 'Ja. Nach dem Kennenlerngespräch bekommt ihr ein klares Angebot mit allen Posten.')])

P['weihnachtsfeier'] = dict(
 emoji='🎄', name='Weihnachtsfeier', anlass='Weihnachtsfeier', paket='Firmenfeierpaket', a1='#ffd27a', a2='#e5484d', serif=True,
 title='DJ für Weihnachtsfeiern in Kärnten | DJ RAPHX', desc='DJ für Weihnachtsfeiern in Kärnten: festliche Stimmung beim Ankommen, Mikrofon für Reden und danach Party bis zum Schluss. Jetzt freien Termin im Dezember prüfen.',
 eyebrow='DJ für Weihnachtsfeiern in Kärnten', h1='Festlich ankommen. <em>Ausgelassen feiern.</em>',
 lead='Die Weihnachtsfeier ist der Abend, an dem sich das Team einmal anders erlebt. Ich sorge für eine festliche Stimmung zum Ankommen und für eine volle Tanzfläche danach.',
 media=('img', '/v3/img/firmenfeier.webp', 1000, 1250, 'Gäste stoßen an einer festlichen Tafel mit Lichterketten an', '50% 72%', True),
 cards=[('Festliche Stimmung', 'Zum Ankommen gemütlich und weihnachtlich, ohne aufdringlich zu sein.'),
        ('Für das ganze Team', 'Musik, die alle Generationen abholt, vom Weihnachtsklassiker bis zum aktuellen Hit.'),
        ('Rechtzeitig planen', 'Freitage und Samstage im Dezember sind begehrt. Prüft euren Wunschtermin am besten früh.')],
 music=[('Ankommen', 'Weihnachtliche Atmosphäre zum Glühwein oder Aperitif.', ['Weihnachtsklassiker', 'Swing', 'Lounge']),
        ('Festessen', 'Dezent und warm, damit Gespräche Platz haben.', ['Evergreens', 'Soul', 'Akustik']),
        ('Party', 'Danach wird getanzt.', ['Charts', 'Disco-Hits', 'Schlager', 'Après-Ski-Hits'])],
 flow=[('18:00', 'Ankommen', 'Weihnachtliche Musik zum Glühwein und Anstoßen.'), ('19:00', 'Rede und Ehrungen', 'Mikrofon für Begrüßung, Jahresrückblick und Ehrungen.'),
       ('19:30', 'Festessen', 'Dezente Musik im Hintergrund.'), ('21:00', 'Party', 'Ich eröffne die Tanzfläche, von Klassikern bis zu aktuellen Hits.'),
       ('23:30', 'Höhepunkt', 'Die besten Mitsing-Hits des Abends.'), ('00:30', 'Ausklang', 'Ein schöner Abschluss nach eurem Zeitplan.')],
 tech=['Professionelle Soundanlage', 'Moderne Lichttechnik für eine festliche Stimmung', 'Mikrofon für Reden und Ehrungen', 'Bei mehr als 150 Gästen mit Dobesch Showtechnik', 'Aufbau und Abbau inklusive'],
 reviews=['vejzovic', 'pesentheiner'],
 faq=[('Spielst du auch Weihnachtslieder?', 'Ja, zum Ankommen und auf Wunsch auch später am Abend. Wie viel Weihnachten es sein darf, besprechen wir vorab.'),
      ('Gibt es ein Mikrofon für Reden?', 'Ja, ein Mikrofon für Reden und Ansagen ist im Firmenfeierpaket dabei.'),
      ('Wie früh sollten wir anfragen?', 'So früh wie möglich, vor allem für Freitage und Samstage im Dezember. Hier unten seht ihr sofort, ob euer Tag noch frei ist.'),
      ('Wie lange spielst du?', 'Im Firmenfeierpaket 6 bis 8 Stunden. Verlängerungsstunden sind möglich.')])

P['geburtstag'] = dict(
 emoji='🎂', name='Geburtstag', anlass='Geburtstag', paket='Geburtstagspaket', a1='#ffb547', a2='#ff4fa0', serif=False,
 title='DJ für Geburtstage in Kärnten | DJ RAPHX', desc='DJ für Geburtstage in Kärnten: vom 18er bis zum 60er, mit euren Lieblingssongs und Wunschliedern der Gäste. Persönlich geplant, Aufbau und Abbau inklusive.',
 eyebrow='DJ für Geburtstage in Kärnten', h1='Dein Fest. <em>Deine Lieblingssongs.</em>',
 lead='Ob 18er, 30er oder 50er: Ich spiele die Musik, die zu dir und deinen Gästen passt. Mit deinen Lieblingssongs und offen für spontane Wünsche am Abend.',
 media=('img', '/v3/img/geburtstag.webp', 800, 1422, 'Gäste tanzen mit erhobenen Armen unter bunten Partylichtern', '50% 40%', False),
 cards=[('Ganz persönlich', 'Wir sprechen vorab über dich, deine Gäste und deine Lieblingsmusik. So wird es dein Abend.'),
        ('Wunschlieder', 'Spontane Musikwünsche der Gäste nehme ich gerne an, solange sie zur Stimmung passen.'),
        ('Unkompliziert', 'Ich baue auf, lege auf und baue wieder ab. Du kümmerst dich nur ums Feiern.')],
 music=[('Ankommen', 'Gute Laune zum Anstoßen.', ['Feel-Good-Pop', 'Lounge']),
        ('Essen', 'Im Hintergrund, damit ihr euch unterhalten könnt.', ['Evergreens', 'Disco-Klassiker']),
        ('Party', 'Dann wird getanzt, quer durch die Jahrzehnte.', ['Charts', '80er bis 2000er', 'Disco-Hits', 'Schlager', 'House'])],
 flow=[('19:00', 'Gäste kommen', 'Gute-Laune-Musik zum Ankommen und Gratulieren.'), ('20:00', 'Essen', 'Dezente Musik, Mikrofon für eine Rede oder ein Ständchen.'),
       ('21:00', 'Torte', 'Das Geburtstagslied und dein Moment im Mittelpunkt.'), ('21:30', 'Tanzfläche', 'Deine Lieblingssongs und die Wünsche deiner Gäste.'),
       ('00:00', 'Mitternachts-Hit', 'Der Song, bei dem alle mitsingen.'), ('01:00', 'Ausklang', 'Die letzten Hits des Abends.')],
 tech=['Professionelle Soundanlage', 'Lichttechnik für die Tanzfläche', 'Persönliche Musikplanung', '4 bis 6 Stunden Spielzeit, Verlängerung möglich', 'Aufbau und Abbau inklusive'],
 reviews=['kapeller', 'reiter', 'pesentheiner'], video=('/v3/media/highlights.mp4', '/v3/media/highlights-poster.jpg', 'Eindrücke von meinen Auftritten 2026'),
 faq=[('Nimmst du Musikwünsche der Gäste an?', 'Ja, spontane Musikwünsche nehme ich am Abend gerne an. Deine eigenen Wünsche plane ich vorab ein.'),
      ('Welches Paket passt für meinen Geburtstag?', 'Das Geburtstagspaket mit 4 bis 6 Stunden Spielzeit für bis zu 100 Gäste. Im Vorgespräch stimme ich es auf eure Feier und die Gästezahl ab.'),
      ('Spielst du auch in kleinen Locations?', 'Ja, ich stimme Anlage und Lautstärke auf den Raum ab, ob Gasthaus, Keller oder Garten.'),
      ('Wie schnell bekomme ich eine Antwort?', 'Innerhalb von 24 Stunden. Am schnellsten per WhatsApp unter +43 660 5459207.')])

P['maturaball'] = dict(
 emoji='🎓', name='Maturaball', anlass='Ball oder Zeltfest', paket='Paket Öffentliche Veranstaltung', a1='#00d4ff', a2='#7857ff', serif=False,
 title='DJ für Maturabälle in Kärnten | DJ RAPHX', desc='DJ für Maturabälle in Kärnten: moderne Party-Musik, Showtechnik und abgestimmte Mitternachtseinlage. Von der Eröffnung bis zur Aftershow.',
 eyebrow='DJ für Maturabälle in Kärnten', h1='Euer Jahrgang. <em>Eure Nacht.</em>',
 lead='Ein Maturaball ist einmalig. Ich bringe die Energie auf die Tanzfläche, stimme mich mit eurem Ballkomitee ab und mache eure Mitternachtseinlage zum Höhepunkt.',
 media=('video', '/v3/media/highlights.mp4', 540, 960, 'Zusammenschnitt: volle Tanzflächen und Lichter bei Auftritten von DJ RAPHX', '/v3/media/highlights-poster.jpg', False),
 cards=[('Energie pur', 'Aktuelle Hits, Mashups und Übergänge, die den Saal die ganze Nacht in Bewegung halten.'),
        ('Mit euch geplant', 'Ich stimme Ablauf, Einlagen und Musik mit eurem Ballkomitee ab.'),
        ('Große Technik', 'Für große Säle plane ich Sound, Licht und Showeffekte mit Dobesch Showtechnik.')],
 music=[('Eröffnung', 'Musik nach eurem Ablauf, für Einzug und Eröffnung.', ['Nach Absprache']),
        ('Tanzfläche', 'Von Anfang an Stimmung im Saal.', ['Charts', 'Party-Hits', 'Deutschrap', 'Throwbacks']),
        ('Aftershow', 'Später wird es elektronischer.', ['EDM', 'House', 'Mashups'])],
 flow=[('20:00', 'Einzug und Eröffnung', 'Musik genau nach eurem Ablauf.'), ('21:00', 'Tanzfläche', 'Aktuelle Hits, damit sich der Saal schnell füllt.'),
       ('23:00', 'Steigerung', 'Mehr Tempo, mehr Licht, mehr Energie.'), ('00:00', 'Mitternachtseinlage', 'Eure Musik zum richtigen Zeitpunkt, mit passendem Licht.'),
       ('00:30', 'Partyblock', 'Die größten Hits der Nacht.'), ('02:00', 'Aftershow', 'Elektronischer, bis zum letzten Song.')],
 tech=['Große professionelle Soundanlage', 'Professionelle Lichttechnik', 'Funkmikrofone für Moderation und Einlagen', 'Nebelmaschine und Showeffekte', 'Bei großen Bällen gemeinsam mit Dobesch Showtechnik'],
 reviews=['lagger', 'vejzovic'],
 faq=[('Stimmst du dich mit unserem Ballkomitee ab?', 'Ja. Wir gehen gemeinsam Ablauf, Einlagen und Musikwünsche durch, damit am Abend alles passt.'),
      ('Spielst du die Musik für unsere Mitternachtseinlage?', 'Ja. Schickt mir eure Musik vorab, ich spiele sie zum richtigen Zeitpunkt ab.'),
      ('Reicht deine Technik für einen großen Saal?', 'Für große Veranstaltungen gibt es das Paket Öffentliche Veranstaltung. Bei mehr als 150 Gästen plane ich die Technik gemeinsam mit Dobesch Showtechnik.'),
      ('Wie läuft eine Buchung ab?', 'Anfrage, persönliches Kennenlerngespräch, Besichtigung der Location, Angebot, Setlist vorab und dann euer Ball.')])

P['zeltfest'] = dict(
 emoji='🎪', name='Zeltfest', anlass='Ball oder Zeltfest', paket='Paket Öffentliche Veranstaltung', a1='#ffb000', a2='#ff5a36', serif=False,
 title='DJ für Zeltfeste und Stadtfeste in Kärnten | DJ RAPHX', desc='DJ für Zeltfeste, Stadtfeste und Feuerwehrfeste in Kärnten: große Bühne, volles Zelt, Showtechnik mit Dobesch. Live erlebt beim St. Veiter Wiesenmarkt 2026.',
 eyebrow='DJ für Zeltfeste in Kärnten', h1='Großes Zelt. <em>Große Stimmung.</em>',
 lead='Wenn das Zelt voll ist und alle mitsingen, bin ich in meinem Element. Ich bringe die Hits, die Kärnten feiert, und plane mit euch die Technik für die große Bühne.',
 media=('img', '/v3/img/zeltfest.webp', 800, 1278, 'DJ RAPHX auf der LED-Wand im vollen Festzelt beim St. Veiter Wiesenmarkt', '50% 30%', False),
 cards=[('Volle Tanzfläche', 'Schlager, Charts und Mitsing-Hits, die ein ganzes Zelt zum Feiern bringen.'),
        ('Bühnenerfahrung', 'Ich habe beim St. Veiter Wiesenmarkt 2026 im vollen Festzelt aufgelegt.'),
        ('Showtechnik', 'Sound, Licht und Effekte plane ich mit Dobesch Showtechnik passend zu eurem Zelt.')],
 music=[('Warm-up', 'Das Zelt füllt sich, die Stimmung steigt.', ['Party-Klassiker', 'Charts']),
        ('Höhepunkt', 'Alle Hände oben.', ['Schlager', 'Après-Ski-Hits', 'Mitsing-Hits', 'Partyschlager']),
        ('Später', 'Für die, die noch nicht nach Hause wollen.', ['EDM', 'House', 'Mashups'])],
 flow=[('20:00', 'Einlass', 'Warm-up mit Party-Klassikern, während sich das Zelt füllt.'), ('21:30', 'Stimmung', 'Charts und Schlager, die ersten Mitsing-Momente.'),
       ('23:00', 'Höhepunkt', 'Die größten Hits mit Licht und Showeffekten.'), ('00:30', 'Mitsing-Block', 'Die Lieder, die jeder im Zelt kennt.'),
       ('02:00', 'Ausklang', 'Elektronischer bis zum Schluss, ganz nach eurer Sperrstunde.')],
 tech=['Große professionelle Soundanlage', 'Professionelle Lichttechnik', 'Funkmikrofone für Ansagen', 'Nebelmaschine und Showeffekte', 'Planung gemeinsam mit Dobesch Showtechnik'],
 reviews=['lagger', 'vejzovic'], video=('/v3/media/wiesenmarkt-2026.mp4', '/v3/media/wiesenmarkt-poster.jpg', 'Live beim St. Veiter Wiesenmarkt 2026'),
 faq=[('Hast du Erfahrung mit großen Zelten?', 'Ja, zum Beispiel beim St. Veiter Wiesenmarkt 2026 im vollen Festzelt. Ausschnitte davon seht ihr auf dieser Seite.'),
      ('Bringst du die Technik mit?', 'Für große Veranstaltungen plane ich Sound, Licht und Effekte gemeinsam mit Dobesch Showtechnik, passend zu Zeltgröße und Besucherzahl.'),
      ('Spielst du auch Schlager?', 'Ja. Schlager, Partyschlager und Mitsing-Hits gehören auf jedes Zeltfest, dazu Charts und Party-Klassiker.'),
      ('Kannst du auch Ansagen machen?', 'Ja, mit Funkmikrofon für Ansagen, Verlosungen oder Programmpunkte.')])

P['club'] = dict(
 emoji='🎧', name='Club', anlass='Club', paket='Club & Bar Paket', a1='#3d8bff', a2='#b14dff', serif=False, neon=True,
 title='Club- und Bar-DJ in Kärnten | DJ RAPHX', desc='Club- und Bar-DJ in Kärnten: Open Format mit eigenen Übergängen und Mashups, Energieaufbau über die ganze Nacht. Regelmäßig im Senita\'s Treff, in der Golden Goose Bar und im Schankbaron.',
 eyebrow='Club-DJ in Kärnten', eyebrow2='Bar-DJ in Kärnten', h1='Im Club oder in&nbsp;der&nbsp;Bar <em>zählt jede Minute.</em>',
 lead='Ich spiele Open Format mit eigenen Übergängen und Mashups und baue die Energie über die Nacht bis zum letzten Track auf.',
 media=('img', '/v3/img/club-bar.jpg', 1000, 1250, 'Tanzende Menge mit erhobenen Händen unter blauen und violetten Lasern', '50% 60%', False),
 cards=[('Open Format', 'Von House und EDM über aktuelle Charts bis zu legendären Throwbacks. Abgestimmt auf eure Crowd.'),
        ('Eigene Mashups', 'Selbst produzierte Mashups und kreative Übergänge, die meinem Sound eine eigene Handschrift geben.'),
        ('Live-Mixing', 'Jeder Übergang wird live gemixt. So kann ich jederzeit spontan auf die Stimmung im Club reagieren.'),
        ('Crowd Reading', 'Ich beobachte die Tanzfläche und weiß, wann es Zeit für den nächsten Drop oder einen bekannten Klassiker ist.'),
        ('Social Media Promotion', 'Ich bewerbe euren Clubabend auf meinen Social-Media-Kanälen und unterstütze euch bei der Ankündigung.'),
        ('Professionelle Zusammenarbeit', 'Klare Absprachen, pünktliche Anreise und eine unkomplizierte Abstimmung mit eurem Team.')],
 music=[('Warm-up', 'Der Raum füllt sich, der Groove kommt.', ['Deep House', 'Nu Disco']),
        ('Peak Time', 'Volle Energie.', ['House', 'EDM', 'Charts-Remixes']),
        ('Late Night', 'Für die, die bis zum Schluss bleiben.', ['Mashups', 'Throwbacks', 'Hands-up'])],
 flow=[('20:00 – 21:30', 'Warm-up', 'House und bekannte Klassiker, um die Crowd aufzuwärmen und die ersten Gäste auf die Tanzfläche zu holen.'),
       ('21:30 – 22:30', 'Mid-Time', 'All-Time-Partyhits, die jeder kennt und bei denen die ersten Gäste lautstark mitsingen.'),
       ('22:30 – 23:30', 'Peak-Time', 'Die größten Partykracher der 2000er bis 2020er, kombiniert mit zeitlosen Partyklassikern.'),
       ('23:30 – 00:30', 'Mid-Time', 'Beliebte All-Time-Partyhits zum Mitsingen und Mittanzen, bevor die nächste Runde startet.'),
       ('00:30 – 02:30', 'Peak-Time', 'Partyklassiker der letzten drei Jahrzehnte, eigene Mashups und energiegeladene Drops.'),
       ('02:30 – 03:00', 'Closing', 'Die krassesten Partyhits der Nacht. Noch einmal alles geben, bevor der letzte Track läuft.')],
 flow_box=('Auch für einzelne Phasen buchbar.', 'Ob Warm-up, Peak-Time, Closing oder die ganze Nacht, ihr entscheidet, wann ich übernehme. Ich passe mein Set individuell an eure Veranstaltung, eure Crowd und das bestehende Line-up an.'),
 flow_note='Jede Nacht ist anders. Ich passe den musikalischen Ablauf flexibel an eure Crowd und die Stimmung auf der Tanzfläche an.',
 tech=['Gespielt wird auf der Anlage im Club', 'Eigene Set-Vorbereitung', 'Exklusive Übergänge und Mashups', 'Event-Promotion auf meinen Kanälen'],
 tech_groups=[('Club', ['Gespielt wird auf der Anlage im Club', 'Live Übergänge und Mixing', 'Exklusive Übergänge und Mashups', 'Event-Promotion auf meinen Kanälen']),
              ('Bar', ['Gespielt wird auf der Anlage in der Bar', 'Auf Anfrage auch auf meiner eigenen Anlage', 'Set-Vorbereitung', 'Live Übergänge und Mixing', 'Exklusive Übergänge und Mashups', 'Event-Promotion auf meinen Kanälen', 'Plakaterstellung']),
              ('Tanzlokale', ['Gespielt wird auf der Anlage in der Bar', 'Auf Anfrage auch auf meiner eigenen Anlage', 'Set-Vorbereitung', 'Live Übergänge und Mixing', 'Exklusive Übergänge und Mashups', 'Event-Promotion auf meinen Kanälen'])],
 reviews=['vejzovic'], video=('/v3/media/highlights.mp4', '/v3/media/highlights-poster.jpg', 'Eindrücke aus Clubs, Bars und Festzelten'),
 mixes=[('Party Mix 3', 'https://soundcloud.com/raphael-taxer/party-mix'),
        ('Party Mix 2', 'https://soundcloud.com/raphael-taxer/01-rec-2026-11-03'),
        ('Party Mix 1', 'https://soundcloud.com/raphael-taxer/raphx-hit-mix-vol-1-club')],
 rev_title='Das sagen glückliche <em>Kunden &amp; Gäste.</em>',
 guests=['Es war echt eine super Stimmung, vor allem bei Macarena, Cotton eye Joe und den weiteren Songs die in dieser Zeit gespielt wurden.',
         'Mir hat es sehr gut gefallen, es war sehr abwechslungsreiche Musik. Stimmungsmacher, bekannte Lieder zum Mitsingen und etwas ruhigere zwischendurch. Es war auf jedenfall nie langweilig und für jeden was dabei.',
         'Sehr gute Lieder, auch zum Tanzen, bekannte Lieder zum Mitsingen, es war von allem was dabei, von älteren zu den neueren. Lautstärke hat gepasst, coole Party & super Musik.',
         'Es war eine tolle Stimmung und gute Musik die für Jung und alt gepasst hat.',
         'Die Songs haben immer perfekt zur Stimmung gepasst.'],
 clips=[('club-zelt', 960, 540, 'Volles Festzelt mit Nebelfontänen vor der Bühne von DJ RAPHX'),
        ('club-bar-1', 540, 960, 'Volle Bar mit feiernden Gästen'),
        ('club-buehne', 540, 960, 'Blick vom DJ-Pult auf die tanzende Menge'),
        ('club-bar-2', 540, 960, 'Feiernde Gäste unter bunten Discolichtern in einer Bar')],
 faq=[('Welche Musik spielst du?', 'Ich spiele Open Format mit einem Mix aus House, EDM, Charts, Throwbacks und Partyklassikern der 2000er bis heute. Die Musikauswahl passe ich an euer Publikum und euer Clubkonzept an.'),
       ('Kann man dich auch für einzelne Phasen buchen?', 'Ja, ihr könnt mich für das Warmup, die Mid Time, die Peak Time, das Closing oder die gesamte Nacht buchen.'),
       ('Spielst du auch auf Mottoveranstaltungen?', 'Ja, ob 2000er Party, Ladies Night, Après Ski oder Halloween. Ich stimme mein Set individuell auf euer Motto ab.'),
       ('Welche Technik benötigst du vor Ort?', 'Ich spiele auf der vorhandenen Soundanlage eures Clubs. Die technischen Voraussetzungen und das benötigte DJ Equipment klären wir vorab gemeinsam.'),
       ('Spielst du auch gemeinsam mit anderen DJs?', 'Ja, ich füge mich flexibel in euer bestehendes Lineup ein und stimme mich mit den anderen DJs ab.'),
       ('Gehst du auf Musikwünsche der Gäste ein?', 'Ja, sofern die Wünsche zum musikalischen Konzept und zur aktuellen Stimmung auf der Tanzfläche passen.'),
       ('Unterstützt du uns bei der Bewerbung des Events?', 'Ja, ich bewerbe euren Clubabend auf meinen Social Media Kanälen und unterstütze euch dabei, mehr Aufmerksamkeit für eure Veranstaltung zu gewinnen.'),
       ('Kann man dich regelmäßig als Resident DJ buchen?', 'Grundsätzlich ja. Gerne besprechen wir die Möglichkeiten einer regelmäßigen Zusammenarbeit und vereinbaren passende Termine.'),
       ('Wie lange kannst du spielen?', 'Von einzelnen Sets bis zur gesamten Clubnacht ist alles möglich. Die Spielzeit vereinbaren wir individuell.'),
       ('Was kostet eine Clubbuchung?', 'Die Gage richtet sich nach Spielzeit, Veranstaltungsort, Termin und Aufwand. Nach eurer Anfrage erhaltet ihr ein individuelles Angebot.'),
       ('Spielst du auch außerhalb von Kärnten?', 'Ja, ich bin österreichweit buchbar und komme gerne auch für einzelne Clubnächte oder regelmäßige Veranstaltungen zu euch.'),
       ('Wie kurzfristig können wir dich buchen?', 'Auch kurzfristige Buchungen sind möglich, sofern der gewünschte Termin noch frei ist. Bei spontanen Anfragen erreicht ihr mich am schnellsten über WhatsApp.')])

STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/></svg>'
CHK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
WA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.04 21.5h-.01a9.45 9.45 0 01-4.82-1.32l-.35-.2-3.58.94.96-3.49-.23-.36a9.43 9.43 0 01-1.45-5.04c0-5.22 4.25-9.47 9.48-9.47 2.53 0 4.91.99 6.7 2.78a9.42 9.42 0 012.77 6.7c0 5.22-4.25 9.46-9.47 9.46zm8.06-17.53A11.33 11.33 0 0012.04.62C5.76.62.65 5.73.65 12.01c0 2.01.52 3.97 1.52 5.7L.55 23.62l6.05-1.59a11.36 11.36 0 005.44 1.39h.01c6.28 0 11.39-5.11 11.39-11.39 0-3.04-1.18-5.9-3.34-8.06z"/></svg>'

def header(cur, q):
    items = ''.join(f'<a href="/{k}"{" aria-current=\"page\" class=\"on\"" if k == cur else ""}><i>{e}</i><span>{n}<small>{d}</small></span></a>' for k, e, n, d in NAV)
    return f'''<header class="gn" id="gn"><div class="gn-in">
 <a class="gn-logo" href="/" aria-label="DJ RAPHX, zur Startseite"><img src="/v3/img/logo.png" alt="DJ RAPHX" width="410" height="131"></a>
 <nav id="gnav" aria-label="Hauptmenü">
  <div class="dd"><a class="dd-t on" href="/#spezialgebiete">Erlebnisse</a><div class="dd-m">{items}</div></div>
  <a href="/#ablauf">Leistungen</a><a href="/#pakete">Pakete</a><a href="/#ueber-mich">Über mich</a><a href="/#termine">Termine</a>
 </nav>
 <a class="pill gn-cta" href="/?{q}#anfrage">Jetzt anfragen</a>
 <a class="gn-wa" href="https://wa.me/436605459207" target="_blank" rel="noopener" aria-label="WhatsApp an DJ RAPHX schreiben">{WA}</a>
 <button id="mb" type="button" aria-expanded="false" aria-controls="gnav" aria-label="Menü öffnen"><i></i><i></i></button>
</div></header>'''

def page(slug, d):
    url = f'https://www.djraphx.at/{slug}'
    pk = PK[d['paket']]
    q = f"anlass={quote_plus(d['anlass'])}&amp;paket={quote_plus(d['paket'])}"
    m = d['media']
    if m[0] == 'img':
        media = f'<img src="{m[1]}" alt="{E(m[4])}" width="{m[2]}" height="{m[3]}" fetchpriority="high" style="object-position:{m[5]}">' + ('<span class="badge">Symbolfoto</span>' if m[6] else '')
    else:
        media = f'<video src="{m[1]}" poster="{m[5]}" muted loop playsinline preload="metadata" aria-label="{E(m[4])}" data-auto></video>'
    revs = [REV[k] for k in d['reviews']]
    kw = {'hochzeit': 'Hochzeit', 'firmenfeier': 'Firm', 'weihnachtsfeier': 'Weihnacht', 'geburtstag': 'Geburtstag', 'maturaball': 'Ball', 'zeltfest': 'Zelt', 'club': 'Lokal'}[slug]
    passend = all(kw.lower() in (r['ctx'] + r['text']).lower() for r in revs)
    rev_note = '' if passend else '<p class="sub2 rv">Stimmen von Kunden aus anderen Feiern. Alle Bewertungen sind echt und unverändert.</p>'
    rev_html = ''.join(f'<figure class="q rv"><div class="stars" aria-label="5 von 5 Sternen">{STAR*5}</div><blockquote>{r["text"]}</blockquote><figcaption><b>{r["name"]}</b><span>{r["ctx"]}</span></figcaption></figure>' for r in revs) + ''.join(f'<figure class="q rv"><div class="stars" aria-label="5 von 5 Sternen">{STAR*5}</div><blockquote>{E(g)}</blockquote><figcaption><b>Anonym</b></figcaption></figure>' for g in d.get('guests', []))
    if d.get('guests'):
        rev_note = ''
    if d.get('tech_groups'):
        tg = d['tech_groups']
        tabs = ''.join(f'<button type="button" role="tab" id="tt-{i}" aria-controls="tl-{i}" aria-selected="{"true" if i == 0 else "false"}"{"" if i == 0 else " tabindex=\"-1\""}>{E(n)}</button>' for i, (n, _) in enumerate(tg))
        lists = ''.join(f'<ul role="tabpanel" id="tl-{i}" aria-labelledby="tt-{i}"{"" if i == 0 else " hidden"}>{"".join(f"<li>{CHK}<span>{E(t)}</span></li>" for t in items)}</ul>' for i, (_, items) in enumerate(tg))
        tech_html = f'<div class="tech rv"><h3>Das bringe ich mit</h3><div class="tt" role="tablist" aria-label="Art der Location">{tabs}</div>{lists}</div>'
    else:
        tech_html = f'<div class="tech rv"><h3>Das bringe ich mit</h3><ul>{"".join(f"<li>{CHK}<span>{E(t)}</span></li>" for t in d["tech"])}</ul></div>'
    mixes_soon = ''
    if d.get('mixes_soon'):
        mixes_soon = '<div class="mixes rv"><p>Höre dir dazu meine Mixes auf SoundCloud an.</p><div class="mix-l">' + ''.join(f'<span class="mix soon"><span><b>{E(n)}</b><small>folgt noch</small></span></span>' for n in d['mixes_soon']) + '</div></div>'
    music = '' if d.get('clips') else f'''
<section class="sec band">
 <h2 class="rv">So klingt euer Abend.</h2>
 <p class="sub2 rv">Jede Phase bekommt ihre eigene Musik. Eure Wünsche plane ich vorab ein.</p>
 {mixes_soon if d.get('mixes_soon') else f'''<div class="music">{''.join(f'<article class="ph rv"><span class="ph-n">{i+1:02d}</span><h3>{E(a)}</h3><p>{E(b)}</p><ul>{"".join(f"<li>{E(c)}</li>" for c in cs)}</ul></article>' for i, (a, b, cs) in enumerate(d['music']))}</div>'''}
</section>
'''
    video = ''
    if d.get('clips'):
        v = d['video']
        cl = ''.join(f'<button type="button" class="clip{" wide" if w > h else ""} rv" data-src="/v3/media/{n}.mp4" data-poster="/v3/media/{n}-poster.jpg" aria-label="Video mit Ton abspielen: {E(a)}"><video src="/v3/media/{n}.mp4" poster="/v3/media/{n}-poster.jpg" width="{w}" height="{h}" muted loop playsinline preload="none" aria-hidden="true" data-auto></video><span class="clip-p" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span></button>' for n, w, h, a in d['clips'])
        SC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M1 14.6c0-.2.1-.3.2-.3s.2.1.2.3l.3 2.1-.3 2c0 .2-.1.3-.2.3s-.2-.1-.2-.3L.8 16.7zm1.6-1.2c0-.2.1-.3.3-.3.1 0 .2.1.2.3l.4 3.3-.4 3.2c0 .2-.1.3-.2.3-.2 0-.3-.1-.3-.3l-.3-3.2zm1.7-.6c0-.2.1-.4.3-.4s.3.2.3.4l.3 3.9-.3 3.7c0 .2-.1.4-.3.4s-.3-.2-.3-.4l-.3-3.7zm1.7-.3c0-.3.2-.4.4-.4s.4.2.4.4l.3 4.2-.3 3.9c0 .2-.2.4-.4.4s-.4-.2-.4-.4l-.3-3.9zm1.8-.6c0-.3.2-.5.5-.5.2 0 .4.2.4.5l.3 4.8-.3 4c0 .3-.2.5-.4.5-.3 0-.5-.2-.5-.5l-.2-4zm1.8-1.6c0-.3.2-.5.5-.5s.5.2.5.5l.3 6.4-.3 4c0 .3-.2.5-.5.5s-.5-.2-.5-.5l-.2-4zm1.9-.8c.3 0 .6.3.6.6l.2 7.2-.2 3.9c0 .3-.3.6-.6.6s-.5-.3-.6-.6l-.2-3.9.2-7.2c0-.3.3-.6.6-.6zm2-.6c.3 0 .6.3.7.7l.2 7.8-.2 3.8c0 .4-.3.7-.7.7s-.6-.3-.7-.7l-.2-3.8.2-7.8c0-.4.3-.7.7-.7zm1.4 12.2V8.6c0-.3.2-.5.5-.6.6-.2 1.3-.4 2-.4 3 0 5.4 2.3 5.7 5.2.4-.2.8-.3 1.3-.3 1.8 0 3.3 1.5 3.3 3.4s-1.5 3.3-3.3 3.3h-8.9c-.3 0-.6-.3-.6-.6z"/></svg>'
        mx = ''
        if d.get('mixes'):
            mx = '<div class="mixes rv"><p>Höre dir gerne auch die passenden Mixes dazu auf SoundCloud an.</p><div class="mix-l">' + ''.join(f'<a class="mix" href="{u}" target="_blank" rel="noopener">{SC}<span><b>{E(n)}</b><small>Auf SoundCloud anhören</small></span></a>' for n, u in d['mixes']) + '</div></div>'
        video_dlg = '<div class="vp" id="vp" role="dialog" aria-modal="true" aria-label="Video" hidden><button type="button" class="vp-x" aria-label="Video schließen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button><video controls playsinline></video></div>'
        video = f'''<section class="sec vid"><h2 class="rv">So klingt es live.</h2><p class="sub2 rv">{E(v[2])}.</p>
 <div class="clips">{cl}</div>{mx}</section>{video_dlg}'''
    elif d.get('video'):
        v = d['video']
        video = f'''<section class="sec vid"><h2 class="rv">So klingt es live.</h2><p class="sub2 rv">{E(v[2])}.</p>
 <div class="vid-f rv"><video src="{v[0]}" poster="{v[1]}" muted loop playsinline preload="none" controls aria-label="{E(v[2])}" data-auto></video></div></section>'''
    faq_ld = {'@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': a, 'acceptedAnswer': {'@type': 'Answer', 'text': b}} for a, b in d['faq']]}
    ld = {'@context': 'https://schema.org', '@graph': [
        {'@type': 'Service', 'name': d['eyebrow'], 'serviceType': f"DJ für {d['name']}", 'url': url, 'areaServed': {'@type': 'State', 'name': 'Kärnten'},
         'provider': {'@id': 'https://www.djraphx.at/#business'}, 'description': d['desc']},
        {'@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': 1, 'name': 'DJ RAPHX', 'item': 'https://www.djraphx.at/'}, {'@type': 'ListItem', 'position': 2, 'name': d['name'], 'item': url}]},
        faq_ld]}
    others = ''.join(f'<a href="/{k}"><i>{e}</i>{n}</a>' for k, e, n, _ in NAV if k != slug)
    serif = ' serif' if d.get('serif') else ''
    neon = ' neon' if d.get('neon') else ''
    return f'''<!DOCTYPE html>
<html lang="de-AT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{E(d['title'])}</title>
<meta name="description" content="{E(d['desc'])}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website"><meta property="og:locale" content="de_AT"><meta property="og:site_name" content="DJ RAPHX">
<meta property="og:title" content="{E(d['title'])}"><meta property="og:description" content="{E(d['desc'])}"><meta property="og:url" content="{url}">
<meta property="og:image" content="https://www.djraphx.at/v3/img/og-image.jpg">
<meta name="theme-color" content="#000000">
<link rel="icon" href="/v3/img/icon.png"><link rel="apple-touch-icon" href="/v3/img/icon.png">
<link rel="stylesheet" href="/v3/anlass.css?v=1">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body class="an p-{slug}{serif}{neon}" style="--a1:{d['a1']};--a2:{d['a2']}" data-anlass="{E(d['anlass'])}" data-paket="{E(d['paket'])}" data-name="{E(d['name'])}">
{header(slug, q)}
<main>
<section class="hero">
 <div class="hero-t">
  <p class="eyebrows ld"><span class="eyebrow{' no-ic' if d.get('eyebrow2') or d.get('no_emoji') else ''}">{'' if d.get('eyebrow2') or d.get('no_emoji') else f"<span>{d['emoji']}</span>"}{E(d['eyebrow'])}</span>{f'<span class="eyebrow no-ic">{E(d["eyebrow2"])}</span>' if d.get('eyebrow2') else ''}</p>
  <h1 class="ld ld2">{d['h1']}</h1>
  <p class="lead ld ld3">{E(d['lead'])}</p>
  <div class="cta ld ld4"><a class="pill glow" href="#check">Verfügbarkeit prüfen</a><a class="pill ol" href="/?{q}#anfrage">Jetzt anfragen</a></div>
  <p class="proof ld ld4"><span class="stars" aria-label="5 von 5 Sternen">{STAR*5}</span>5,0 aus 5 Bewertungen</p>
 </div>
 <div class="hero-m ld ld3"><div class="frame">{media}</div></div>
</section>

<section class="sec">
 <h2 class="rv">Darauf könnt ihr euch verlassen.</h2>
 <div class="cards">{''.join(f'<article class="card rv"><h3>{E(a)}</h3><p>{E(b)}</p></article>' for a, b in d['cards'])}</div>
</section>

{music}{video}
<section class="sec">
 <h2 class="rv">Ein möglicher Ablauf.</h2>
 <p class="sub2 rv">{E(d.get('flow_note', 'Ein Beispiel. Euren genauen Zeitplan legen wir im Kennenlerngespräch gemeinsam fest.'))}</p>
 <ol class="flow{' rng' if any(' – ' in x[0] for x in d['flow']) else ''}">{''.join(f'<li class="rv"><time>{"".join(f"<span>{t}</span>" if i == 0 else f"<i> – </i><span>{t}</span>" for i, t in enumerate(E(a).split(" – ")))}</time><div><h3>{E(b)}</h3><p>{E(c)}</p></div></li>' for a, b, c in d['flow'])}</ol>{f'<div class="flow-box rv"><b>{E(d["flow_box"][0])}</b><p>{E(d["flow_box"][1])}</p></div>' if d.get('flow_box') else ''}
</section>

<section class="sec band">
 <h2 class="rv">Technik und Paket.</h2>
 <div class="tp">
  {tech_html}
  <article class="pk rv"><p class="pk-tag">Passendes Paket</p><h3>{E(pk[0])}</h3><p class="pk-sub">{E(pk[1])}</p>
   <dl>{''.join(f'<div><dt>{a}</dt><dd>{b}</dd></div>' for a, b in pk[2])}</dl>
   <ul>{''.join(f'<li>{CHK}<span>{E(x)}</span></li>' for x in pk[3])}</ul>
   <a class="pill glow" href="/?{q}#anfrage">{E(pk[0])} anfragen</a>
   <a class="more" href="/#pakete">Alle Pakete vergleichen</a></article>
 </div>
</section>

<section class="sec">
 <h2 class="rv">{d.get('rev_title', 'Was meine Kunden sagen.')}</h2>
 {rev_note}
 {f'<div class="quotes">{rev_html}</div>' if rev_html else '<p class="sub2 rv">Bewertungen folgen.</p>'}
</section>

<section class="sec band" id="check">
 <div class="chk rv">
  <h2>Ist euer Termin noch frei?</h2>
  <p class="sub2">Wählt euer Datum, ich zeige euch sofort, ob bei mir schon etwas eingetragen ist.</p>
  <form class="chk-f" id="chk-f"><label for="chk-d">Datum der Feier</label><div class="chk-row"><input type="date" id="chk-d" required><button class="pill glow" type="submit">Prüfen</button></div></form>
  <div class="chk-r" id="chk-r" aria-live="polite"></div>
  <p class="chk-alt">Oder direkt: <a class="wa-l" href="https://wa.me/436605459207" target="_blank" rel="noopener">WhatsApp +43 660 5459207</a></p>
 </div>
</section>

<section class="sec">
 <h2 class="rv">{E(d.get('faq_title', 'Häufige Fragen.'))}</h2>
 <div class="faq rv">{''.join(f'<details><summary>{E(a)}</summary><p>{E(b)}</p></details>' for a, b in d['faq'])}</div>
</section>

<section class="sec end">
 <h2 class="rv">Lasst uns euren Abend planen.</h2>
 <div class="cta rv"><a class="pill glow" href="/?{q}#anfrage">Jetzt anfragen</a><a class="pill wa" href="https://wa.me/436605459207" target="_blank" rel="noopener">{WA}WhatsApp</a></div>
 <nav class="others rv" aria-label="Weitere Erlebnisse">{others}</nav>
</section>
</main>
<footer class="ft">
 <p>Mit „Symbolfoto“ gekennzeichnete Bilder stammen von Unsplash. Preise erhaltet ihr im persönlichen Angebot nach dem Kennenlerngespräch.</p>
 <div class="ft-bot"><span>© 2026 DJ RAPHX, Raphael Taxer, Lina-Domenig Straße 118, 9710 Feffernitz</span>
 <nav aria-label="Rechtliches"><a href="/">Startseite</a><a href="/v3/rechtliches#impressum">Impressum</a><a href="/v3/rechtliches#agb">AGB</a><a href="/v3/rechtliches#datenschutz">Datenschutz</a></nav></div>
</footer>
<script src="/v3/anlass.js?v=1" defer></script>
</body>
</html>
'''

for slug, d in P.items():
    open(os.path.join(OUT, slug + '.html'), 'w').write(page(slug, d))
print('ok', list(P))
