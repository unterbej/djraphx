import { NextRequest, NextResponse } from 'next/server';
import { dbAll } from '@/lib/db';

// Private Buchungen: deren Location wird nie öffentlich gezeigt.
const PRIVAT = /ausgebucht|freigehalten|reserviert|privat/i;

// GET /api/calendar               → { "2026-03-28": "Titel", … }  (alte Form, für ältere Seiten)
// GET /api/calendar?mit=location  → { "2026-03-28": { "t": "Titel", "l": "Location" }, … }
export async function GET(req: NextRequest) {
  try {
    const events = await dbAll<{ date: string; title: string; location: string }>(
      `SELECT date, title, COALESCE(location, '') AS location FROM calendar_events ORDER BY date ASC`
    );
    const mitLocation = req.nextUrl.searchParams.get('mit') === 'location';
    const eventsMap: Record<string, string | { t: string; l: string }> = {};
    for (const e of events) {
      eventsMap[e.date] = mitLocation
        ? { t: e.title, l: PRIVAT.test(e.title) ? '' : e.location || '' }
        : e.title;
    }
    return NextResponse.json(eventsMap);
  } catch (err) {
    console.error('Calendar error:', err);
    return NextResponse.json({}, { status: 500 });
  }
}
