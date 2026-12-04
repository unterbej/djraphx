// Öffentlich: Veranstaltungsfragebogen (eigenständige Seite, nur mit geheimem Link)
import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { getDb } from '@/lib/db';
import { ensureBuchhaltungTables } from '@/lib/buchhaltung-server';
import { bereinige, bereinigeVorlage, seite, wienZeit } from '@/lib/fragebogen';

export const dynamic = 'force-dynamic';
const KOPF = {
  'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff',
};
const weg = () => new NextResponse(
  '<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Link ungültig</title><body style="font-family:system-ui;background:#05060d;color:#eceeff;padding:40px 20px;text-align:center"><h1>Dieser Link ist nicht (mehr) gültig.</h1><p>Bitte melden Sie sich direkt bei DJ RaphX.</p></body>',
  { status: 404, headers: { ...KOPF, 'Content-Type': 'text/html; charset=utf-8' } },
);

export async function GET(_req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!token || token.length < 32 || token.length > 100 || !/^[\w-]+$/.test(token)) return weg();
  await ensureBuchhaltungTables();
  const h = createHash('sha256').update(token).digest('hex');
  const r = await getDb().execute({ sql: `SELECT vorlage, antwort, eingereicht FROM buchhaltung_fragebogen WHERE token = ?`, args: [h] });
  if (!r.rows.length) return weg();
  const x = r.rows[0];
  let v = bereinigeVorlage({}), a = null;
  try { v = bereinigeVorlage(JSON.parse(String(x.vorlage))); } catch { /* Standard */ }
  try { if (x.antwort) a = bereinige(JSON.parse(String(x.antwort))); } catch { /* leer */ }
  const html = seite(token, v, a, x.eingereicht ? wienZeit(String(x.eingereicht)) : null);
  return new NextResponse(html, { headers: { ...KOPF, 'Content-Type': 'text/html; charset=utf-8' } });
}
