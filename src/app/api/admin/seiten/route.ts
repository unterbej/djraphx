import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { dbGet, dbRun } from '@/lib/db';
import schema from '@/lib/seiten-schema.json';

// Inhalte der Unterseiten (Anlässe, Über mich, Partner, Impressum, Datenschutz) und die
// Reihenfolge der Abschnitte der Startseite. Je Seite ein JSON-Dokument in cms_content,
// Schlüssel "seite:<name>". Aufbau und Standardwerte: src/lib/seiten-schema.json.
const MAX = 400 * 1024;
const SEITEN = schema as Record<string, unknown>;

const nichtErlaubt = () => NextResponse.json({ error: 'Nicht autorisiert' }, { status: 401 });

function seiteAus(req: NextRequest): string | null {
  const s = req.nextUrl.searchParams.get('seite') || '';
  return Object.prototype.hasOwnProperty.call(SEITEN, s) ? s : null;
}

export async function GET(req: NextRequest) {
  if (!(await isAdminAuthenticated())) return nichtErlaubt();
  const seite = seiteAus(req);
  if (!seite) return NextResponse.json({ error: 'Unbekannte Seite' }, { status: 400 });
  const row = await dbGet<{ value: string; updated_at: string }>(`SELECT value, updated_at FROM cms_content WHERE key = ?`, ['seite:' + seite]);
  let gespeichert: unknown = null;
  try {
    gespeichert = row?.value ? JSON.parse(row.value) : null;
  } catch {
    gespeichert = null;
  }
  return NextResponse.json({ schema: SEITEN[seite], gespeichert, geaendert: row?.updated_at ?? null });
}

export async function PUT(req: NextRequest) {
  if (!(await isAdminAuthenticated())) return nichtErlaubt();
  const seite = seiteAus(req);
  if (!seite) return NextResponse.json({ error: 'Unbekannte Seite' }, { status: 400 });
  const raw = await req.text();
  if (raw.length > MAX) return NextResponse.json({ error: 'Zu viele Daten' }, { status: 413 });
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Ungültige Daten' }, { status: 400 });
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return NextResponse.json({ error: 'Ungültige Daten' }, { status: 400 });
  const sauber = {
    ...(Array.isArray(d.reihe) ? { reihe: d.reihe.filter((x) => typeof x === 'string') } : {}),
    ...(d.felder && typeof d.felder === 'object' && !Array.isArray(d.felder) ? { felder: d.felder } : {}),
    ...(d.listen && typeof d.listen === 'object' && !Array.isArray(d.listen) ? { listen: d.listen } : {}),
  };
  await dbRun(
    `INSERT INTO cms_content (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    ['seite:' + seite, JSON.stringify(sauber)]
  );
  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdminAuthenticated())) return nichtErlaubt();
  const seite = seiteAus(req);
  if (!seite) return NextResponse.json({ error: 'Unbekannte Seite' }, { status: 400 });
  await dbRun(`DELETE FROM cms_content WHERE key = ?`, ['seite:' + seite]);
  return NextResponse.json({ success: true });
}
