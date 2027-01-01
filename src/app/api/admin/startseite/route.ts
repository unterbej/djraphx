import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { dbGet, dbRun } from '@/lib/db';
import standard from '@/lib/startseite-standard.json';

// Inhalte der Startseite: lesen, speichern, auf Standard zurücksetzen.
// Gespeichert wird alles als ein JSON-Dokument in cms_content (Schlüssel "startseite").
const KEY = 'startseite';
const MAX = 400 * 1024;

const nichtErlaubt = () => NextResponse.json({ error: 'Nicht autorisiert' }, { status: 401 });

export async function GET() {
  if (!(await isAdminAuthenticated())) return nichtErlaubt();
  const row = await dbGet<{ value: string; updated_at: string }>(`SELECT value, updated_at FROM cms_content WHERE key = ?`, [KEY]);
  let gespeichert: unknown = null;
  try {
    gespeichert = row?.value ? JSON.parse(row.value) : null;
  } catch {
    gespeichert = null;
  }
  return NextResponse.json({ standard, gespeichert, geaendert: row?.updated_at ?? null });
}

export async function PUT(req: NextRequest) {
  if (!(await isAdminAuthenticated())) return nichtErlaubt();
  const raw = await req.text();
  if (raw.length > MAX) return NextResponse.json({ error: 'Zu viele Daten' }, { status: 413 });
  let daten: unknown;
  try {
    daten = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Ungültige Daten' }, { status: 400 });
  }
  if (!daten || typeof daten !== 'object' || Array.isArray(daten)) {
    return NextResponse.json({ error: 'Ungültige Daten' }, { status: 400 });
  }
  // Nur bekannte Bereiche übernehmen
  const erlaubt = Object.keys(standard);
  const sauber = Object.fromEntries(Object.entries(daten as Record<string, unknown>).filter(([k]) => erlaubt.includes(k)));
  await dbRun(
    `INSERT INTO cms_content (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [KEY, JSON.stringify(sauber)]
  );
  return NextResponse.json({ success: true });
}

export async function DELETE() {
  if (!(await isAdminAuthenticated())) return nichtErlaubt();
  await dbRun(`DELETE FROM cms_content WHERE key = ?`, [KEY]);
  return NextResponse.json({ success: true });
}
