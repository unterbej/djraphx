import { NextRequest } from 'next/server';
import { readFile } from 'fs/promises';
import path from 'path';
import { getDb } from '@/lib/db';
import { renderStartseite, STARTSEITE_SEITEN } from '@/lib/startseite';
import standard from '@/lib/startseite-standard.json';
import { renderSeiten } from '@/lib/seiten';

// Liefert die Seiten der Website (public/v3neu) aus und setzt dabei die im Admin-Bereich
// gespeicherten Inhalte ein (cms_content: "startseite" und "seite:<name>" für die Unterseiten).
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

async function gespeichert(): Promise<{ startseite: unknown | null; seiten: Record<string, unknown> }> {
  const leer = { startseite: null, seiten: {} };
  try {
    // Direkt lesen (ohne die Tabellen-Einrichtung von ensureInit), damit die Seite schnell bleibt
    const r = await getDb().execute({
      sql: `SELECT key, value FROM cms_content WHERE key = 'startseite' OR key LIKE 'seite:%'`,
      args: [],
    });
    const out: { startseite: unknown | null; seiten: Record<string, unknown> } = { startseite: null, seiten: {} };
    for (const row of r.rows) {
      const k = String(row[0]);
      const v = row[1];
      if (typeof v !== 'string' || !v.trim()) continue;
      try {
        if (k === 'startseite') out.startseite = JSON.parse(v);
        else out.seiten[k.slice(6)] = JSON.parse(v);
      } catch {
        console.error('Seite: gespeicherte Inhalte nicht lesbar', k);
      }
    }
    return out;
  } catch (err) {
    console.error('Seite: gespeicherte Inhalte nicht lesbar', err);
    return leer;
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const rel = slug === 'home' ? 'v3neu/index.html' : SEITEN.includes(slug) ? `v3neu/seiten/${slug}.html` : null;
  if (!rel) return new Response('Nicht gefunden', { status: 404 });

  let html = await datei(req, rel);
  if (html === null) return new Response('Seite nicht gefunden', { status: 404 });

  const daten = await gespeichert();
  // zuerst Unterseiten und Reihenfolge der Abschnitte, dann die Inhalte der Startseite
  if (Object.keys(daten.seiten).length) {
    try {
      html = renderSeiten(html, daten.seiten);
    } catch (err) {
      console.error('Seiten: Inhalte konnten nicht eingesetzt werden', err);
    }
  }
  if (daten.startseite) {
    try {
      html = renderStartseite(html, standard, daten.startseite);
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
