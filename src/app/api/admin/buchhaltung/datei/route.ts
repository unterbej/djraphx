// Buchhaltung: einzelne Dateien (Beleg-PDFs, Rechnungen, unterschriebene Angebote …)
// GET  ?pfad=belege/x.pdf[&name=Anzeigename.pdf]  → Datei
// PUT  ?pfad=belege/x.pdf  (Body = Dateiinhalt)    → { pfad }
// POST { aktion: 'verschieben', von, nach }         → { pfad }   (z. B. ins Archiv „geloescht“)
import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { getDb } from '@/lib/db';
import { pruefeZugriff, fehler, pruefePfad, dateiTyp, anzeigbar, dateiName, bytesAus, MAX_DATEI } from '@/lib/buchhaltung-server';

export async function GET(req: NextRequest) {
  const nein = await pruefeZugriff(req);
  if (nein) return nein;
  const pfad = pruefePfad(req.nextUrl.searchParams.get('pfad'));
  if (!pfad) return fehler(400, 'Ungültiger Pfad');
  const r = await getDb().execute({ sql: `SELECT typ, data FROM buchhaltung_dateien WHERE pfad = ?`, args: [pfad] });
  const row = r.rows[0];
  if (!row) return fehler(404, 'Datei nicht gefunden');
  const bytes = bytesAus(row.data);
  const typ = String(row.typ);
  const name = req.nextUrl.searchParams.get('name') || pfad.split('/').pop() || 'datei';
  const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new NextResponse(body, {
    headers: {
      'Content-Type': typ,
      'Content-Length': String(bytes.byteLength),
      'Content-Disposition': `${anzeigbar(typ) ? 'inline' : 'attachment'}; ${dateiName(name)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      // Typ kommt immer aus der Dateiendung (nur PDF/Bilder werden angezeigt), nie aus dem Upload
      ...(anzeigbar(typ) ? {} : { 'Content-Security-Policy': 'sandbox' }),
    },
  });
}

export async function PUT(req: NextRequest) {
  const nein = await pruefeZugriff(req);
  if (nein) return nein;
  const pfad = pruefePfad(req.nextUrl.searchParams.get('pfad'));
  if (!pfad) return fehler(400, 'Ungültiger Pfad');
  const laenge = Number(req.headers.get('content-length') || 0);
  if (laenge > MAX_DATEI) return fehler(413, 'Datei zu groß (höchstens 4 MB)');
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (!bytes.byteLength) return fehler(400, 'Leere Datei');
  if (bytes.byteLength > MAX_DATEI) return fehler(413, 'Datei zu groß (höchstens 4 MB)');
  const sha = createHash('sha256').update(bytes).digest('hex');
  await getDb().execute({
    sql: `INSERT INTO buchhaltung_dateien (pfad, typ, groesse, sha256, data) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(pfad) DO UPDATE SET typ = excluded.typ, groesse = excluded.groesse, sha256 = excluded.sha256, data = excluded.data, erstellt = datetime('now')`,
    args: [pfad, dateiTyp(pfad), bytes.byteLength, sha, bytes],
  });
  return NextResponse.json({ pfad }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  const nein = await pruefeZugriff(req);
  if (nein) return nein;
  let j: { aktion?: unknown; von?: unknown; nach?: unknown };
  try { j = await req.json(); } catch { return fehler(400, 'Ungültige Anfrage'); }
  if (j.aktion !== 'verschieben') return fehler(400, 'Unbekannte Aktion');
  const von = pruefePfad(j.von);
  let nach = pruefePfad(j.nach);
  if (!von || !nach) return fehler(400, 'Ungültiger Pfad');
  if (von === nach) return NextResponse.json({ pfad: nach });
  const db = getDb();
  const da = await db.execute({ sql: `SELECT pfad FROM buchhaltung_dateien WHERE pfad = ?`, args: [nach] });
  if (da.rows.length) {
    // Ziel gibt es schon (z. B. am selben Tag zweimal gelöscht) → Zeitstempel anhängen, nichts überschreiben
    nach = pruefePfad(/\.[a-z0-9]+$/i.test(nach) ? nach.replace(/(\.[a-z0-9]+)$/i, ` ${Date.now()}$1`) : `${nach} ${Date.now()}`);
    if (!nach) return fehler(400, 'Ungültiger Pfad');
  }
  const r = await db.execute({ sql: `UPDATE buchhaltung_dateien SET pfad = ? WHERE pfad = ?`, args: [nach, von] });
  if (!r.rowsAffected) return fehler(404, 'Datei nicht gefunden');
  return NextResponse.json({ pfad: nach }, { headers: { 'Cache-Control': 'no-store' } });
}
