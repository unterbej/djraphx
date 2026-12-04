// Öffentlich: Antworten zum Veranstaltungsfragebogen speichern (nur mit gültigem geheimem Link)
// POST { t, antwort } → { ok: true }
import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { getDb } from '@/lib/db';
import { ensureBuchhaltungTables } from '@/lib/buchhaltung-server';
import { bereinige } from '@/lib/fragebogen';

export const dynamic = 'force-dynamic';
const MAX = 100_000;
const MAX_ANZAHL = 300; // Schutz vor Dauerfeuer über einen Link
const antwort = (status: number, body: unknown) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (origin && host) {
    let gleich = false;
    try { gleich = new URL(origin).host === host; } catch { gleich = false; }
    if (!gleich) return antwort(403, { error: 'Anfrage abgelehnt' });
  }
  if (Number(req.headers.get('content-length') || 0) > MAX) return antwort(413, { error: 'Zu viel Text' });
  const roh = await req.text();
  if (roh.length > MAX) return antwort(413, { error: 'Zu viel Text' });
  let body: Record<string, unknown>;
  try { body = JSON.parse(roh); } catch { return antwort(400, { error: 'Ungültige Anfrage' }); }
  const t = typeof body.t === 'string' ? body.t : '';
  if (t.length < 32 || t.length > 100) return antwort(404, { error: 'Link ungültig' });
  await ensureBuchhaltungTables();
  const db = getDb();
  const h = createHash('sha256').update(t).digest('hex');
  const r = await db.execute({ sql: `SELECT anzahl FROM buchhaltung_fragebogen WHERE token = ?`, args: [h] });
  if (!r.rows.length) return antwort(404, { error: 'Link ungültig oder abgelaufen' });
  if (Number(r.rows[0].anzahl) >= MAX_ANZAHL) return antwort(429, { error: 'Zu viele Änderungen – bitte direkt melden' });
  const a = JSON.stringify(bereinige(body.antwort));
  await db.execute({
    sql: `UPDATE buchhaltung_fragebogen SET antwort = ?, eingereicht = datetime('now'), anzahl = anzahl + 1 WHERE token = ?`,
    args: [a, h],
  });
  return antwort(200, { ok: true });
}
