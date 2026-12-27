// Ist ein Kalender-Termin eine öffentliche Veranstaltung (blau auf der Webseite) oder eine private Buchung?
// Gespeichert in calendar_events.oeffentlich (1/0). Ältere Termine ohne Angabe (NULL) werden wie bisher
// am Titel erkannt: „Privat“, „ausgebucht“, „reserviert“, „freigehalten“ = privat.
export const PRIVAT_TITEL = /ausgebucht|freigehalten|reserviert|privat/i;

export function istOeffentlich(e: { title: string; oeffentlich?: number | null }): boolean {
  if (e.oeffentlich === 1 || e.oeffentlich === 0) return e.oeffentlich === 1;
  return !PRIVAT_TITEL.test(e.title || '');
}

export const alsFlag = (v: unknown): number | null => (v === true || v === 1 ? 1 : v === false || v === 0 ? 0 : null);
