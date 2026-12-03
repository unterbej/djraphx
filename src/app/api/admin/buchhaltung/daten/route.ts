// Buchhaltung: kompletter Datenstand (JSON) mit Versionsnummer.
// GET  → { daten, version }        GET ?nurVersion=1 → { version }
// PUT  { basis, daten } → { version }  (409, wenn inzwischen ein anderes Gerät gespeichert hat)
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { pruefeZugriff, fehler, alteSicherungenLoeschen, heuteTag } from '@/lib/buchhaltung-server';

const MAX_JSON = 4 * 1024 * 1024;

export async function GET(req: NextRequest) {
  const nein = await pruefeZugriff(req);
  if (nein) return nein;
  const db = getDb();
  const nurVersion = req.nextUrl.searchParams.get('nurVersion') === '1';
  const r = await db.execute(nurVersion
    ? `SELECT version FROM buchhaltung_daten WHERE id = 1`
    : `SELECT version, json FROM buchhaltung_daten WHERE id = 1`);
  const row = r.rows[0];
  const version = row ? Number(row.version) : 0;
  const body = nurVersion ? { version } : { version, daten: row ? JSON.parse(String(row.json)) : null };
  return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(req: NextRequest) {
  const nein = await pruefeZugriff(req);
  if (nein) return nein;
  const text = await req.text();
  if (text.length > MAX_JSON) return fehler(413, 'Datenstand zu groß');
  let basis: number, daten: unknown;
  try {
    const j = JSON.parse(text) as { basis?: unknown; daten?: unknown };
    basis = Number(j.basis);
    daten = j.daten;
  } catch {
    return fehler(400, 'Ungültige Daten');
  }
  const d = daten as { gigs?: unknown; kunden?: unknown; ausgaben?: unknown; settings?: unknown } | null;
  if (!Number.isInteger(basis) || basis < 0 || !d || typeof d !== 'object' || !Array.isArray(d.gigs) || !Array.isArray(d.kunden) || !Array.isArray(d.ausgaben) || !d.settings) {
    return fehler(400, 'Ungültige Daten');
  }
  const json = JSON.stringify(daten);
  const db = getDb();

  if (basis === 0) {
    // Allererster Speicherstand
    const r = await db.execute({ sql: `INSERT INTO buchhaltung_daten (id, json, version) VALUES (1, ?, 1) ON CONFLICT(id) DO NOTHING`, args: [json] });
    if (r.rowsAffected === 1) return NextResponse.json({ version: 1 }, { headers: { 'Cache-Control': 'no-store' } });
  } else {
    // Vor der ersten Änderung des Tages den bisherigen Stand sichern, dann nur speichern, wenn sich niemand dazwischengedrängt hat
    const [, upd] = await db.batch([
      { sql: `INSERT OR IGNORE INTO buchhaltung_sicherungen (tag, version, json) SELECT ?, version, json FROM buchhaltung_daten WHERE id = 1 AND version = ?`, args: [heuteTag(), basis] },
      { sql: `UPDATE buchhaltung_daten SET json = ?, version = version + 1, geaendert = datetime('now') WHERE id = 1 AND version = ?`, args: [json, basis] },
    ], 'write');
    if (upd.rowsAffected === 1) {
      if (Math.random() < 0.05) await alteSicherungenLoeschen().catch(() => {});
      return NextResponse.json({ version: basis + 1 }, { headers: { 'Cache-Control': 'no-store' } });
    }
  }
  const akt = await db.execute(`SELECT version FROM buchhaltung_daten WHERE id = 1`);
  return fehler(409, 'Inzwischen wurde auf einem anderen Gerät gespeichert.', { version: akt.rows[0] ? Number(akt.rows[0].version) : 0 });
}
