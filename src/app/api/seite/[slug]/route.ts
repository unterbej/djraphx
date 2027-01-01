import { NextRequest } from 'next/server';
import { readFile } from 'fs/promises';
import path from 'path';
import { getDb } from '@/lib/db';
import { renderStartseite, STARTSEITE_SEITEN } from '@/lib/startseite';
import standard from '@/lib/startseite-standard.json';

// Liefert die Seiten der Website (public/v3neu) aus und setzt dabei die im Admin-Bereich
// gespeicherten Inhalte der Startseite ein (cms_content, Schlüssel "startseite").
// Jede Seite enthält die Startseite als eigene Ansicht, deshalb gilt das für alle Seiten.
// Fehlt ein gespeicherter Stand oder klappt etwas nicht, kommt die Datei unverändert.
export const dynamic = 'force-dynamic';

const SEITEN: string[] = STARTSEITE_SEITEN;

async function datei(req: NextRequest, rel: string): Promise<string | null> {
  try {
    return await readFile(path.join(process.cwd(), 'public', rel), 'utf8');
  } catch {
    // Falls die Datei nicht im Funktionspaket liegt: als statische Datei abrufen
    try {
      const r = await fetch(new URL('/' + rel, req.nextUrl.origin), { cache: 'no-store' });
      return r.ok ? await r.text() : null;
    } catch {
      return null;
    }
  }
}

async function gespeichert(): Promise<unknown | null> {
  try {
    // Direkt lesen (ohne die Tabellen-Einrichtung von ensureInit), damit die Seite schnell bleibt
    const r = await getDb().execute({ sql: `SELECT value FROM cms_content WHERE key = ?`, args: ['startseite'] });
    const v = r.rows[0]?.[0];
    return typeof v === 'string' && v.trim() ? JSON.parse(v) : null;
  } catch (err) {
    console.error('Startseite: gespeicherte Inhalte nicht lesbar', err);
    return null;
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const rel = slug === 'home' ? 'v3neu/index.html' : SEITEN.includes(slug) ? `v3neu/seiten/${slug}.html` : null;
  if (!rel) return new Response('Nicht gefunden', { status: 404 });

  let html = await datei(req, rel);
  if (html === null) return new Response('Seite nicht gefunden', { status: 404 });

  const daten = await gespeichert();
  if (daten) {
    try {
      html = renderStartseite(html, standard, daten);
    } catch (err) {
      console.error('Startseite: Inhalte konnten nicht eingesetzt werden', err);
    }
  }

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // Kurz im CDN zwischenspeichern: Änderungen im Admin sind nach spätestens etwa einer Minute sichtbar
      'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=300',
    },
  });
}
