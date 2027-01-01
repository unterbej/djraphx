import { NextRequest, NextResponse } from 'next/server';
import { dbRun, dbGet } from '@/lib/db';
import { werteHerkunftAus } from '@/lib/herkunft-server';

// Höchstlängen, damit niemand riesige Texte in die Datenbank schreibt
const MAX = { name: 80, email: 120, phone: 30, eventType: 80, message: 4000 };
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Spam-Falle: ein unsichtbares Feld, das nur Bots ausfüllen. Antwort wie bei Erfolg, gespeichert wird nichts.
    if (typeof body.website === 'string' && body.website.trim() !== '') {
      return NextResponse.json({ success: true });
    }

    const name = text(body.name, MAX.name);
    const email = text(body.email, MAX.email);
    const phone = text(body.phone, MAX.phone);
    const eventType = text(body.eventType, MAX.eventType);
    const message = text(body.message, MAX.message);
    const eventDate = text(body.eventDate, 30);

    // Pflicht: Name, Anlass und mindestens ein Kontaktweg (E-Mail oder Telefon). Das Datum darf offen sein.
    if (!name || !eventType || (!email && !phone)) {
      return NextResponse.json({ error: 'Fehlende Pflichtfelder' }, { status: 400 });
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Ungültige E-Mail' }, { status: 400 });
    }

    // Ohne E-Mail muss die Telefonnummer brauchbar sein (mindestens 6 Ziffern)
    if (!email && phone.replace(/\D/g, '').length < 6) {
      return NextResponse.json({ error: 'Ungültige Telefonnummer' }, { status: 400 });
    }

    if (eventDate) {
      if (Number.isNaN(new Date(eventDate).getTime())) {
        return NextResponse.json({ error: 'Ungültiges Datum' }, { status: 400 });
      }
      const dateObj = new Date(eventDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (dateObj < today) {
        return NextResponse.json({ error: 'Datum muss in der Zukunft liegen' }, { status: 400 });
      }

      // Check if date is already booked
      const existing = await dbGet<{ id: number }>(
        `SELECT id FROM calendar_events WHERE date = ?`,
        [eventDate]
      );
      if (existing) {
        return NextResponse.json({ error: 'Dieser Termin ist bereits ausgebucht' }, { status: 409 });
      }
    }

    const h = werteHerkunftAus(body.herkunft);
    // Offenes Datum wird als leerer Text gespeichert (Spalte ist NOT NULL)
    const result = await dbRun(
      `INSERT INTO bookings (name, email, phone, event_date, event_type, message, quelle, formular, herkunft) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, email, phone, eventDate, eventType, message, h.quelle, h.formular, h.details]
    );

    return NextResponse.json({ success: true, id: Number(result.lastInsertRowid) });
  } catch (err) {
    console.error('Booking error:', err);
    return NextResponse.json({ error: 'Serverfehler' }, { status: 500 });
  }
}
