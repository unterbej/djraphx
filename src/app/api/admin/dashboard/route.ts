// Persönliche Dashboard-Einstellungen (Anordnung, eigene Aufgaben, Jahresziele, gelesene Benachrichtigungen).
// Liegt als ein JSON-Dokument in cms_content unter „dashboard:einstellungen“. Nur mit Admin-Login.
// GET → { einstellungen }   PUT { feld: wert, … } → übernimmt nur die genannten Felder (andere bleiben erhalten)
import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { dbAll, dbRun } from '@/lib/db';

const KEY = 'dashboard:einstellungen';
const FELDER = ['reihe', 'aus', 'zu', 'aufgaben', 'ziele', 'gelesen', 'reihe2', 'aus2', 'groesse'] as const;
const MAX = 200_000;
const noStore = { 'Cache-Control': 'no-store' };

async function laden(): Promise<Record<string, unknown>> {
  const r = await dbAll<{ value: string }>(`SELECT value FROM cms_content WHERE key = ?`, [KEY]);
  if (!r[0]) return {};
  try { const j = JSON.parse(r[0].value); return j && typeof j === 'object' ? j : {}; } catch { return {}; }
}

export async function GET() {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ error: 'Nicht autorisiert' }, { status: 401 });
  return NextResponse.json({ einstellungen: await laden() }, { headers: noStore });
}

export async function PUT(req: NextRequest) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ error: 'Nicht autorisiert' }, { status: 401 });
  const origin = req.headers.get('origin'), host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (origin && host) { try { if (new URL(origin).host !== host) throw 0; } catch { return NextResponse.json({ error: 'Anfrage von fremder Seite abgelehnt' }, { status: 403 }); } }
  const text = await req.text();
  if (text.length > MAX) return NextResponse.json({ error: 'Zu groß' }, { status: 413 });
  let neu: Record<string, unknown>;
  try { neu = JSON.parse(text); } catch { return NextResponse.json({ error: 'Ungültige Daten' }, { status: 400 }); }
  if (!neu || typeof neu !== 'object' || Array.isArray(neu)) return NextResponse.json({ error: 'Ungültige Daten' }, { status: 400 });
  const alt = await laden();
  for (const f of FELDER) {
    if (!(f in neu)) continue;
    const v = neu[f];
    const ok = f === 'ziele' || f === 'groesse' ? v && typeof v === 'object' && !Array.isArray(v) : Array.isArray(v);
    if (!ok) return NextResponse.json({ error: `Ungültiges Feld: ${f}` }, { status: 400 });
    alt[f] = f === 'gelesen' ? (v as unknown[]).filter(x => typeof x === 'string').slice(-600) : v;
  }
  const json = JSON.stringify(alt);
  if (json.length > MAX) return NextResponse.json({ error: 'Zu groß' }, { status: 413 });
  await dbRun(`INSERT INTO cms_content (key, value, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`, [KEY, json]);
  return NextResponse.json({ einstellungen: alt }, { headers: noStore });
}
