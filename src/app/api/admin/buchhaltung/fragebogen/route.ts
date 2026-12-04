// Buchhaltung: Veranstaltungsfragebogen für Kund:innen (nur mit Admin-Login)
// GET            → { antworten: [{ gigId, antwort, eingereicht, anzahl }] }  nur Fragebögen mit Antwort
// POST           { gigId, vorlage, neu? } → { token }  token nur, wenn ein neuer Link entsteht (sonst null)
// DELETE ?gig=   → { ok: true }  Link ungültig machen
// In der Tabelle steht nur der SHA-256-Hash des Links; den Link selbst kennt nur die Buchhaltung.
import { NextRequest, NextResponse } from 'next/server';
import { createHash, randomBytes } from 'crypto';
import { getDb } from '@/lib/db';
import { fehler, pruefeZugriff } from '@/lib/buchhaltung-server';
import { bereinigeVorlage, wienZeit } from '@/lib/fragebogen';

const ok = (body: unknown) => NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } });
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const gigOk = (s: unknown) => typeof s === 'string' && /^[\w-]{1,60}$/.test(s);

export async function GET(req: NextRequest) {
  const nein = await pruefeZugriff(req);
  if (nein) return nein;
  const r = await getDb().execute(`SELECT gig_id, antwort, eingereicht, anzahl FROM buchhaltung_fragebogen WHERE antwort IS NOT NULL`);
  return ok({
    antworten: r.rows.map(x => {
      let antwort = null;
      try { antwort = JSON.parse(String(x.antwort)); } catch { /* leer lassen */ }
      return { gigId: String(x.gig_id), antwort, eingereicht: x.eingereicht ? wienZeit(String(x.eingereicht)) : null, anzahl: Number(x.anzahl) };
    }),
  });
}

export async function POST(req: NextRequest) {
  const nein = await pruefeZugriff(req);
  if (nein) return nein;
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return fehler(400, 'Ungültige Anfrage'); }
  if (!gigOk(body.gigId)) return fehler(400, 'Gig fehlt');
  const vorlage = JSON.stringify(bereinigeVorlage(body.vorlage));
  if (vorlage.length > 100_000) return fehler(413, 'Vorlage zu groß');
  const db = getDb();
  const da = await db.execute({ sql: `SELECT 1 FROM buchhaltung_fragebogen WHERE gig_id = ?`, args: [body.gigId as string] });
  if (da.rows.length && body.neu !== true) {
    await db.execute({ sql: `UPDATE buchhaltung_fragebogen SET vorlage = ? WHERE gig_id = ?`, args: [vorlage, body.gigId as string] });
    return ok({ token: null });
  }
  const token = randomBytes(32).toString('base64url'); // 256 Bit – nicht zu erraten
  await db.execute({
    sql: `INSERT INTO buchhaltung_fragebogen (token, gig_id, vorlage) VALUES (?, ?, ?)
          ON CONFLICT(gig_id) DO UPDATE SET token = excluded.token, vorlage = excluded.vorlage`,
    args: [hash(token), body.gigId as string, vorlage],
  });
  return ok({ token });
}

export async function DELETE(req: NextRequest) {
  const nein = await pruefeZugriff(req);
  if (nein) return nein;
  const gig = req.nextUrl.searchParams.get('gig');
  if (!gigOk(gig)) return fehler(400, 'Gig fehlt');
  await getDb().execute({ sql: `DELETE FROM buchhaltung_fragebogen WHERE gig_id = ?`, args: [gig as string] });
  return ok({ ok: true });
}
