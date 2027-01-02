# DJ RaphX Buchhaltung (im Admin unter `/admin#start`, `#gigs` …)

Seit Jänner 2027 im Website-Admin eingebettet (Seitenleiste links). `/admin/buchhaltung` leitet dorthin weiter.
Eingebettet: `starteBuchhaltung(root, { fremdeRouten })` – Admin-Seiten (z. B. `#bookings`) rendert die Buchhaltung nicht;
Schnellaktionen per `window.dispatchEvent(new CustomEvent('bh-aktion', { detail: 'kommend' }))` oder `/admin?aktion=…`.

Aufträge, Angebote, Rechnungen, Gutschriften, Belege, Raten, Kassabuch, Privat, Anlagen (GWG/AfA),
Buchungsjournal, E/A-Rechnung und Jahresabschluss – als Teil der Website, nur mit Admin-Login.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/app/admin/buchhaltung/page.tsx` | Weiterleitung auf `/admin` (alte Links) |
| `src/app/admin/buchhaltung/buchhaltung.css` | Design der App (`.bh`), wird von `src/app/admin/page.tsx` geladen |
| `src/components/admin/buchhaltung/Buchhaltung.tsx` | Client-Komponente, startet die App |
| `src/lib/buchhaltung/*.js` | App-Logik und Oberfläche (ES-Module, Einstieg `index.js`) |
| `src/lib/buchhaltung-server.ts` | Tabellen, Login-/Herkunftsprüfung, Pfadprüfung |
| `src/app/api/admin/buchhaltung/daten` | Datenstand (JSON) mit Version – schützt vor Überschreiben zwischen Mac und iPhone |
| `src/app/api/admin/buchhaltung/datei` | PDFs speichern, laden, verschieben (max. 4 MB pro Datei) |
| `src/app/api/admin/buchhaltung/dateien` | Liste aller PDFs (für „Sicherung speichern“) |
| `src/lib/buchhaltung/kalender.js` | Terminkalender (Jahr/Monat/Woche/Tag), Sperrtage & Urlaub, Vormerkungen, Absage & Weitervermittlung, „Anfrage einfügen“ |
| `src/lib/buchhaltung/kommunikation.js` | E-Mail-Vorlagen in der Sie-Form (in den Einstellungen bearbeitbar), Stornobedingungen & Stornorechnung, Foto-/Videofreigabe, Instagram-Post |
| `src/lib/buchhaltung/technik.js` | Location-Datenbank, Technik-Check pro Gig, Packliste mit Rückkontrolle, Equipment-Vermietung mit Kaution, Reservierungen |
| `src/lib/buchhaltung/ablauf.js` | Ablauf & Programmpunkte mit Musik (Version, Startsekunde, Zeichen), Änderungen seit der letzten Absprache, Kunden-Fragebogen, Playlist-Vorlagen & Musikabgleich (nur Dateinamen), Zeitplan rückwärts, Schlechtwetterplan, Ablaufplan- und Gig-Mappe-PDF |
| `src/lib/buchhaltung/heute.js` | „Heute“-Ansicht fürs iPhone: Timer, nächster Programmpunkt, Verlängerung mit Preisvorschau, Barzahlungen & Trinkgeld mit PDF-Beleg, Musikwünsche per QR-Code (WhatsApp) |
| `src/lib/buchhaltung/sparen.js` | Sparziele mit Fortschritt und Monatsrate, Zurücklegen/Entnehmen, Wunschliste für den nächsten Kauf (reine Übersicht, keine Buchung) |
| `src/lib/buchhaltung/nachbereitung.js` | Nachbereitung im Gig: Notizen (Stimmung, Publikum, Location – beim nächsten Gig dort wieder sichtbar), Setlist-Import aus Rekordbox (.txt/.m3u8/.xml/.csv), Dankes-Mail mit Google-Bewertung, Hochzeitstag-Gruß, Instagram-Grafik (Canvas, bleibt lokal), Kundenwert & Stammkunden, Geburtstage, Empfehlungen |
| `src/lib/buchhaltung/buero.js` | Kassabon-Fotos → PDF, Belege-Ordner einlesen (nur neue Dateien, per Knopf), Duplikat-Prüfung, wiederkehrende Ausgaben, Kassasturz, Fahrtenbuch mit Kilometergeld, Monatsordner (File System Access bzw. ZIP) und Monatsabschluss als Apple-Mail-Entwurf (.eml mit X-Unsent) |
| `src/lib/buchhaltung/steuer.js` | Steuer & SVS: E1a-Ausfüllhilfe (Kennzahlen laut BMF-Formular E 1a-K, Kategorie-Zuordnung, Vergleich Kleinunternehmerpauschalierung), Steuer-/SVS-Rücklage mit geprüften Jahreswerten (`WERTE`), Termine, Kleinunternehmergrenze mit Hochrechnung, USt-Umstellung ab Leistungsdatum (`ustSatz` in core.js, Netto/USt/Brutto in brief.js), Liquiditätsvorschau |
| `src/lib/buchhaltung/kennzahlen.js` | Buchungs-/Umsatzstatistik, Arbeitszeit je Gig und echter Stundenlohn, Fixkosten & Break-even, Jahresziele, Werbekanäle, „DJ RaphX Wrapped“ (Canvas) |
| `src/lib/buchhaltung/ablage.js` | Versicherungen mit Dokumenten (`dokumente/versicherungen/`), Notfallplan inkl. Ausfall-Klausel im Angebot, Suche über alles (Strg/⌘ + K) |
| `src/lib/buchhaltung/assistent.js` | Assistent (Strg/⌘ + J): Fragen per Text oder Sprache; Werkzeuge laufen im Browser und schicken nur Summen/kurze Listen ohne Kontaktdaten an Claude. Server: `src/app/api/admin/buchhaltung/assistent/route.ts`, braucht `ANTHROPIC_API_KEY` in Vercel. Nur lesen. |
| `src/lib/buchhaltung/briefing.js` | Morgen-Briefing oben auf der Übersicht: heute, nächste 7 Tage, überfällig, erwartete Eingänge, dringende Schritte, eigene Zahlungen/Fristen, Anfragen; Vorlesen über die Sprachausgabe des Geräts; für heute ausblendbar (je Gerät) |
| `src/lib/buchhaltung/epc.js` | Zahlungs-QR-Code (EPC-QR/GiroCode) zum Herzeigen auf der Gig-Seite; Erzeugung (`epcText`, IBAN-Prüfung) in `qr.js`, auf der Rechnung über `briefZahlQr` in `brief.js`; Name aus `firma.kontoinhaber` (leer = Inhaber) |
| `src/lib/buchhaltung/qr.js` | QR-Code-Erzeugung ohne fremde Bibliothek |
| `src/lib/fragebogen.ts`, `src/app/fragebogen/[token]`, `src/app/api/fragebogen`, `src/app/api/admin/buchhaltung/fragebogen` | Öffentlicher Fragebogen nur mit geheimem Link (in der Datenbank steht nur der SHA-256-Hash), Antworten werden in der Buchhaltung übernommen |
| `src/lib/buchhaltung/erkennen.js` | erkennt Name, Kontakt, Datum, Uhrzeit, Location und Art aus E-Mail-/WhatsApp-Text (nur im Browser) |
| `src/app/api/admin/buchhaltung/kalender` | geheimen Abo-Link für den Apple-Kalender erzeugen/beenden |
| `src/app/api/kalender?t=…` | Kalender-Abo (iCalendar): nur bestätigte Gigs, nur mit gültigem Link |

Tabellen (werden automatisch angelegt): `buchhaltung_daten`, `buchhaltung_kalender` (Abo-Link), `buchhaltung_sicherungen`
(Stand vor der ersten Änderung jedes Tages, 120 Tage), `buchhaltung_dateien` (PDFs als BLOB).

## Wichtig

- In Vercel muss `ADMIN_PASSWORD_HASH` gesetzt sein, sonst bleibt die Buchhaltung gesperrt
  (das Standard-Passwort steht im öffentlichen Code).
- Keine Kunden- oder Buchhaltungsdaten ins Repo – die liegen nur in der Datenbank.
- PDF-Bibliotheken (pdf-lib, pdf.js) und Schriften werden vom CDN geladen; keine neuen npm-Pakete.

## Umzug aus der Mac-App

Mac-App → Einstellungen → „Sicherung speichern“ → hier Einstellungen → „Sicherung einspielen“.
