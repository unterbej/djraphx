// DJ RaphX Buchhaltung – Server-Teil: Tabellen, Login-Prüfung und Hilfen für /api/admin/buchhaltung/*
// Datenstand (ein JSON-Dokument mit Versionsnummer), Tagessicherungen und PDFs liegen in der Website-Datenbank.
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { isAdminAuthenticated } from '@/lib/auth';

export const MAX_DATEI = 4 * 1024 * 1024; // Vercel nimmt pro Anfrage höchstens ~4,5 MB an
const SICHERUNGEN_TAGE = 120;

let tabellen: Promise<void> | null = null;

export function ensureBuchhaltungTables(): Promise<void> {
  if (!tabellen) {
    tabellen = (async () => {
      const db = getDb();
      // alle Tabellen in einem Aufruf (eine Netzwerk-Runde statt fünf)
      await db.batch([
        `CREATE TABLE IF NOT EXISTS buchhaltung_daten (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        json TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        geaendert TEXT DEFAULT (datetime('now'))
      )`,
        `CREATE TABLE IF NOT EXISTS buchhaltung_sicherungen (
        tag TEXT PRIMARY KEY,
        version INTEGER NOT NULL,
        json TEXT NOT NULL,
        erstellt TEXT DEFAULT (datetime('now'))
      )`,
        `CREATE TABLE IF NOT EXISTS buchhaltung_dateien (
        pfad TEXT PRIMARY KEY,
        typ TEXT NOT NULL,
        groesse INTEGER NOT NULL,
        sha256 TEXT NOT NULL,
        data BLOB NOT NULL,
        erstellt TEXT DEFAULT (datetime('now'))
      )`,
        `CREATE TABLE IF NOT EXISTS buchhaltung_fragebogen (
        token TEXT PRIMARY KEY,
        gig_id TEXT NOT NULL UNIQUE,
        vorlage TEXT NOT NULL,
        antwort TEXT,
        eingereicht TEXT,
        anzahl INTEGER NOT NULL DEFAULT 0,
        erstellt TEXT DEFAULT (datetime('now'))
      )`,
        `CREATE TABLE IF NOT EXISTS buchhaltung_kalender (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        token TEXT NOT NULL,
        erstellt TEXT DEFAULT (datetime('now'))
      )`,
      ], 'write');
    })().catch(e => { tabellen = null; throw e; });
  }
  return tabellen;
}

export const fehler = (status: number, error: string, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ error, ...extra }, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * Prüft Login (bestehende Admin-Session), Schutz vor dem Standard-Passwort im öffentlichen Repo
 * und bei schreibenden Anfragen, dass sie von der eigenen Website kommen.
 * Gibt eine Fehlerantwort zurück oder null, wenn alles passt.
 */
export async function pruefeZugriff(req: NextRequest): Promise<NextResponse | null> {
  if (!(await isAdminAuthenticated())) return fehler(401, 'Nicht angemeldet');
  if (!passwortGesetzt()) {
    return fehler(503, 'Buchhaltung gesperrt: Bitte zuerst ADMIN_PASSWORD_HASH in den Umgebungsvariablen setzen (das Standard-Passwort steht im öffentlichen Code).');
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const origin = req.headers.get('origin');
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
    if (origin && host) {
      let ok = false;
      try { ok = new URL(origin).host === host; } catch { ok = false; }
      if (!ok) return fehler(403, 'Anfrage von fremder Seite abgelehnt');
    }
  }
  await ensureBuchhaltungTables();
  return null;
}

/** In Produktion muss ein eigenes Admin-Passwort gesetzt sein (sonst gilt das Standard-Passwort aus dem Code). */
export function passwortGesetzt(): boolean {
  return process.env.NODE_ENV !== 'production' || !!process.env.ADMIN_PASSWORD_HASH;
}

/** Erlaubte Dateipfade: belege/… und dokumente/… (wie in der Mac-App). */
export function pruefePfad(p: unknown): string | null {
  if (typeof p !== 'string') return null;
  const s = p.normalize('NFC').trim();
  if (s.length < 8 || s.length > 300) return null;
  if (!/^(belege|dokumente)\//.test(s)) return null;
  if (/[\u0000-\u001f\\]/.test(s)) return null;
  if (s.split('/').some(t => t === '' || t === '.' || t === '..')) return null;
  return s;
}

const TYPEN: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', json: 'application/json', csv: 'text/csv; charset=utf-8' };
export const dateiTyp = (pfad: string) => TYPEN[(pfad.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
/** Nur PDFs und Bilder werden im Browser angezeigt, alles andere heruntergeladen. */
export const anzeigbar = (typ: string) => typ === 'application/pdf' || typ.startsWith('image/');

export function dateiName(name: string): string {
  const n = name.replace(/[\u0000-\u001f"\\/]/g, '').trim() || 'datei';
  const ascii = n.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/"/g, '') || 'datei';
  return `filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(n)}`;
}

export function heuteTag(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function alteSicherungenLoeschen(): Promise<void> {
  await getDb().execute({ sql: `DELETE FROM buchhaltung_sicherungen WHERE tag < date('now', ?)`, args: [`-${SICHERUNGEN_TAGE} days`] });
}

export function bytesAus(v: unknown): Uint8Array {
  if (v instanceof Uint8Array) return v;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  return new Uint8Array(0);
}
