// Buchhaltung: Liste aller gespeicherten Dateien (für „Sicherung speichern“)
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { pruefeZugriff } from '@/lib/buchhaltung-server';

export async function GET(req: NextRequest) {
  const nein = await pruefeZugriff(req);
  if (nein) return nein;
  const r = await getDb().execute(`SELECT pfad, groesse FROM buchhaltung_dateien ORDER BY pfad`);
  const dateien = r.rows.map(row => String(row.pfad));
  const bytes = r.rows.reduce((s, row) => s + Number(row.groesse || 0), 0);
  return NextResponse.json({ dateien, bytes }, { headers: { 'Cache-Control': 'no-store' } });
}
