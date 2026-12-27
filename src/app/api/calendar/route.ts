import { NextRequest, NextResponse } from 'next/server';
import { dbAll } from '@/lib/db';

import { istOeffentlich } from '@/lib/kalender-oeffentlich';

// GET /api/calendar               → { "2026-03-28": "Titel", … }  (alte Form, für ältere Seiten)
// GET /api/calendar?mit=location  → { "2026-03-28": { "t": "Titel", "l": "Location", "o": true }, … }
//   o = öffentliche Veranstaltung. Bei privaten Buchungen wird die Location nie mitgeschickt.
export async function GET(req: NextRequest) {
  try {
    const events = await dbAll<{ date: string; title: string; location: string; oeffentlich: number | null }>(
      `SELECT date, title, COALESCE(location, '') AS location, oeffentlich FROM calendar_events ORDER BY date ASC`
    );
    const mitLocation = req.nextUrl.searchParams.get('mit') === 'location';
    const eventsMap: Record<string, string | { t: string; l: string; o: boolean }> = {};
    for (const e of events) {
      const o = istOeffentlich(e);
      eventsMap[e.date] = mitLocation ? { t: e.title, l: o ? e.location || '' : '', o } : e.title;
    }
    return NextResponse.json(eventsMap);
  } catch (err) {
    console.error('Calendar error:', err);
    return NextResponse.json({}, { status: 500 });
  }
}
