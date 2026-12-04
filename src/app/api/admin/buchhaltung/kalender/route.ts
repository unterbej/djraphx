// Buchhaltung: geheimer Abo-Link für den Apple-Kalender (nur mit Admin-Login)
// GET    → { token }        (null, wenn kein Abo eingerichtet ist)
// POST   → { token }        neuer Link; der bisherige wird sofort ungültig
// DELETE → { ok: true }     Abo beenden
import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { getDb } from '@/lib/db';
import { pruefeZugriff } from '@/lib/buchhaltung-server';

const ok = (body: unknown) => NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } });

export async function GET(req: NextRequest) {
  const nein = await pruefeZugriff(req);
  if (nein) return nein;
  const r = await getDb().execute(`SELECT token FROM buchhaltung_kalender WHERE id = 1`);
  return ok({ token: r.rows[0] ? String(r.rows[0].token) : null });
}

export async function POST(req: NextRequest) {
  const nein = await pruefeZugriff(req);
  if (nein) return nein;
  const token = randomBytes(32).toString('base64url'); // 256 Bit – nicht zu erraten
  await getDb().execute({
    sql: `INSERT INTO buchhaltung_kalender (id, token, erstellt) VALUES (1, ?, datetime('now'))
          ON CONFLICT(id) DO UPDATE SET token = excluded.token, erstellt = excluded.erstellt`,
    args: [token],
  });
  return ok({ token });
}

export async function DELETE(req: NextRequest) {
  const nein = await pruefeZugriff(req);
  if (nein) return nein;
  await getDb().execute(`DELETE FROM buchhaltung_kalender WHERE id = 1`);
  return ok({ ok: true });
}
