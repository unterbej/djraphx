// DJ RaphX Buchhaltung – Speicher: Website-API (Datenstand mit Version, PDFs), Download, ZIP
import { toast } from './base.js';

// ===== SPEICHER: Datenbank der Website über /api/admin/buchhaltung =====
// Datenstand (JSON) mit Versionsnummer, PDFs als einzelne Dateien. Nur mit Admin-Login erreichbar.
const P = { mode: 'server', api: '/api/admin/buchhaltung', version: 0, dl: null };
const MAX_DATEI = 4 * 1024 * 1024; // Vercel nimmt pro Anfrage höchstens ~4,5 MB an

const dateiTyp = rel => /\.pdf$/i.test(rel) ? 'application/pdf' : /\.json$/i.test(rel) ? 'application/json' : /\.csv$/i.test(rel) ? 'text/csv' : /\.png$/i.test(rel) ? 'image/png' : 'application/octet-stream';
const dateiUrl = (rel, name) => `${P.api}/datei?pfad=${encodeURIComponent(rel)}${name ? '&name=' + encodeURIComponent(name) : ''}`;

async function api(pfad, o = {}) {
  let r;
  try { r = await fetch(P.api + pfad, { credentials: 'same-origin', cache: 'no-store', ...o }); }
  catch (e) { const err = new Error('Keine Verbindung zum Server – bitte Internet prüfen.'); err.code = 'netz'; throw err; }
  if (r.ok) return r;
  let msg = ''; try { msg = (await r.json()).error || ''; } catch (e) {}
  const err = new Error(msg || `Serverfehler (${r.status})`);
  err.status = r.status; err.code = r.status === 401 ? 'login' : r.status === 409 ? 'konflikt' : r.status === 413 ? 'gross' : 'server';
  throw err;
}

const Store = {
  onKonflikt: null, onLogin: null,
  init(o = {}) { if (o.api) P.api = o.api; P.dl = typeof o.download === 'function' ? o.download : null; P.version = 0; },
  async load() { const j = await (await api('/daten')).json(); P.version = j.version || 0; return j.daten || null; },
  async version() { const j = await (await api('/daten?nurVersion=1')).json(); return j.version || 0; },
  async save(D) {
    const r = await api('/daten', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ basis: P.version, daten: D }) });
    P.version = (await r.json()).version;
  },
  async putFile(rel, bytes) {
    const body = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
    if (body.byteLength > MAX_DATEI) throw new Error(`Die Datei ist zu groß (${(body.byteLength / 1048576).toFixed(1).replace('.', ',')} MB, höchstens 4 MB). Bitte das PDF verkleinern.`);
    const r = await api('/datei?pfad=' + encodeURIComponent(rel), { method: 'PUT', headers: { 'Content-Type': dateiTyp(rel) }, body });
    return (await r.json()).pfad;
  },
  async getFile(rel) {
    if (!rel) return null;
    try { const r = await fetch(dateiUrl(rel), { credentials: 'same-origin', cache: 'no-store' }); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; }
    catch (e) { return null; }
  },
  async moveFile(rel, neu) { // z. B. gelöschte Rechnung ins Archiv verschieben; liefert den neuen Pfad
    if (!rel) return null;
    try { const r = await api('/datei', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'verschieben', von: rel, nach: neu }) }); return (await r.json()).pfad; }
    catch (e) { return null; }
  },
  // Apple-Kalender: geheimer Abo-Link (Token) – lesen, neu erzeugen, beenden
  async kalenderAbo() { return (await (await api('/kalender')).json()).token || null; },
  async kalenderAboNeu() { return (await (await api('/kalender', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json()).token; },
  async kalenderAboAus() { await api('/kalender', { method: 'DELETE' }); },
  async listFiles() { return (await (await api('/dateien')).json()).dateien || []; },
  // PDF in neuem Tab öffnen (ohne vorher zu laden, damit Safari das Fenster nicht blockiert)
  open(rel, name) {
    if (!rel) return false;
    const a = document.createElement('a'); a.href = dateiUrl(rel, name); a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove(); return true;
  },
  reveal() {},
  async download(name, data) {
    const blob = data instanceof Blob ? data : new Blob([typeof data === 'string' ? data : data], { type: dateiTyp(name) });
    if (P.dl) { try { await P.dl({ filename: name, data: blob }); return true; } catch (e) { toast('Speichern nicht möglich: ' + e.message, 'err'); return false; } }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  }
};

// --- SHA-256, ZIP ---
async function sha256(bytes) { try { const h = await crypto.subtle.digest('SHA-256', bytes); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); } catch (e) { return ''; } }
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zip(files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)), dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate());
  for (const f of files) {
    const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dt, true); c.setUint16(14, dd, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  }
  const cs = central.reduce((s, p) => s + p.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
const b64 = { enc(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }, dec(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; } };

export {
  P, Store, b64, sha256, zip
};
