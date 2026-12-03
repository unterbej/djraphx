# DJ RaphX Buchhaltung (`/admin/buchhaltung`)

Aufträge, Angebote, Rechnungen, Gutschriften, Belege, Raten, Kassabuch, Privat, Anlagen (GWG/AfA),
Buchungsjournal, E/A-Rechnung und Jahresabschluss – als Teil der Website, nur mit Admin-Login.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/app/admin/buchhaltung/page.tsx` | Seite (Login-Prüfung, Metadaten) |
| `src/app/admin/buchhaltung/buchhaltung.css` | Design der App, nur auf dieser Seite wirksam (`.bh`) |
| `src/components/admin/buchhaltung/Buchhaltung.tsx` | Client-Komponente, startet die App |
| `src/lib/buchhaltung/*.js` | App-Logik und Oberfläche (ES-Module, Einstieg `index.js`) |
| `src/lib/buchhaltung-server.ts` | Tabellen, Login-/Herkunftsprüfung, Pfadprüfung |
| `src/app/api/admin/buchhaltung/daten` | Datenstand (JSON) mit Version – schützt vor Überschreiben zwischen Mac und iPhone |
| `src/app/api/admin/buchhaltung/datei` | PDFs speichern, laden, verschieben (max. 4 MB pro Datei) |
| `src/app/api/admin/buchhaltung/dateien` | Liste aller PDFs (für „Sicherung speichern“) |

Tabellen (werden automatisch angelegt): `buchhaltung_daten`, `buchhaltung_sicherungen`
(Stand vor der ersten Änderung jedes Tages, 120 Tage), `buchhaltung_dateien` (PDFs als BLOB).

## Wichtig

- In Vercel muss `ADMIN_PASSWORD_HASH` gesetzt sein, sonst bleibt die Buchhaltung gesperrt
  (das Standard-Passwort steht im öffentlichen Code).
- Keine Kunden- oder Buchhaltungsdaten ins Repo – die liegen nur in der Datenbank.
- PDF-Bibliotheken (pdf-lib, pdf.js) und Schriften werden vom CDN geladen; keine neuen npm-Pakete.

## Umzug aus der Mac-App

Mac-App → Einstellungen → „Sicherung speichern“ → hier Einstellungen → „Sicherung einspielen“.
