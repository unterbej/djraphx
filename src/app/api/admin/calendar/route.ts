import { NextRequest, NextResponse } from 'next/server';
import { isAdminAuthenticated } from '@/lib/auth';
import { dbAll, dbRun } from '@/lib/db';
import { istOeffentlich, alsFlag } from '@/lib/kalender-oeffentlich';

const clean = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 200) : '');
// Uhrzeit „HH:MM“ oder leer
const uhr = (v: unknown) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.trim()) ? v.trim() : '');

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Nicht autorisiert' }, { status: 401 });
  }
  const events = await dbAll<{ id: number; date: string; title: string; location: string; oeffentlich: number | null; zeit: string; zeit_bis: string }>(
    `SELECT id, date, title, COALESCE(location, '') AS location, oeffentlich, COALESCE(zeit, '') AS zeit, COALESCE(zeit_bis, '') AS zeit_bis
     FROM calendar_events ORDER BY date ASC, COALESCE(zeit, '') ASC, id ASC`
  );
  return NextResponse.json(events.map((e) => ({ ...e, oeffentlich: istOeffentlich(e) })));
}

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Nicht autorisiert' }, { status: 401 });
  }
  const { date, title, location, oeffentlich, zeit, zeitBis } = await req.json();
  if (!date || !title) {
    return NextResponse.json({ error: 'Datum und Titel erforderlich' }, { status: 400 });
  }
  try {
    const result = await dbRun(
      `INSERT INTO calendar_events (date, title, location, oeffentlich, zeit, zeit_bis) VALUES (?, ?, ?, ?, ?, ?)`,
      [date, title, clean(location), alsFlag(oeffentlich), uhr(zeit), uhr(zeitBis)]
    );
    return NextResponse.json({ success: true, id: Number(result.lastInsertRowid) });
  } catch (err) {
    console.error('Kalender speichern:', err);
    return NextResponse.json({ error: 'Termin konnte nicht gespeichert werden' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Nicht autorisiert' }, { status: 401 });
  }
  const { id, date, title, location, oeffentlich, zeit, zeitBis } = await req.json();
  await dbRun(
    `UPDATE calendar_events SET date = ?, title = ?, location = ?, oeffentlich = ?, zeit = ?, zeit_bis = ? WHERE id = ?`,
    [date, title, clean(location), alsFlag(oeffentlich), uhr(zeit), uhr(zeitBis), id]
  );
  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Nicht autorisiert' }, { status: 401 });
  }
  const { id } = await req.json();
  await dbRun(`DELETE FROM calendar_events WHERE id = ?`, [id]);
  return NextResponse.json({ success: true });
}
