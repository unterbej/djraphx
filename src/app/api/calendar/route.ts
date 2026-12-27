import { NextRequest, NextResponse } from 'next/server';
import { dbAll } from '@/lib/db';
import { istOeffentlich } from '@/lib/kalender-oeffentlich';

type Row = { date: string; title: string; location: string; oeffentlich: number | null; zeit: string; zeit_bis: string };

// GET /api/calendar               → { "2026-03-28": "Titel", … }  (alte Form; mehrere Termine am Tag mit " / " verbunden)
// GET /api/calendar?mit=location  → { "2026-03-28": { t, l, o }, … }  (erster Termin des Tages, für ältere Seiten)
// GET /api/calendar?format=liste  → [ { d, t, l, o, z, zb }, … ]  (alle Termine, auch mehrere pro Tag, mit Uhrzeit)
//   o = öffentliche Veranstaltung. Bei privaten Terminen werden Titel, Location und Uhrzeit nie mitgeschickt.
export async function GET(req: NextRequest) {
  try {
    const rows = await dbAll<Row>(
      `SELECT date, title, COALESCE(location, '') AS location, oeffentlich, COALESCE(zeit, '') AS zeit, COALESCE(zeit_bis, '') AS zeit_bis
       FROM calendar_events ORDER BY date ASC, COALESCE(zeit, '') ASC, id ASC`
    );
    const sp = req.nextUrl.searchParams;

    if (sp.get('format') === 'liste') {
      return NextResponse.json(rows.map((e) => {
        const o = istOeffentlich(e);
        return o
          ? { d: e.date, t: e.title, l: e.location || '', o, z: e.zeit || '', zb: e.zeit_bis || '' }
          : { d: e.date, t: 'Privat ausgebucht', l: '', o, z: '', zb: '' };
      }));
    }

    if (sp.get('mit') === 'location') {
      const map: Record<string, { t: string; l: string; o: boolean }> = {};
      for (const e of rows) {
        const o = istOeffentlich(e);
        if (!map[e.date] || (o && !map[e.date].o)) map[e.date] = { t: e.title, l: o ? e.location || '' : '', o };
      }
      return NextResponse.json(map);
    }

    const map: Record<string, string> = {};
    for (const e of rows) map[e.date] = map[e.date] ? `${map[e.date]} / ${e.title}` : e.title;
    return NextResponse.json(map);
  } catch (err) {
    console.error('Calendar error:', err);
    return NextResponse.json({}, { status: 500 });
  }
}
