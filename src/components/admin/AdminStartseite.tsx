'use client';

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { upload } from '@vercel/blob/client';
import { STARTSEITE_SEITEN } from '@/lib/startseite';

// Inhalte der Startseite bearbeiten. Gespeichert wird ein JSON-Dokument (/api/admin/startseite),
// das /api/seite/[slug] beim Ausliefern der Seite einsetzt. Bilder und Videos gehen direkt
// vom Browser in Vercel Blob (/api/admin/blob).

export interface Bild { bild: string; alt: string; breite?: number; hoehe?: number }
interface Karte extends Bild { titel: string; text: string; pos: string; hinweis: string; tags: string[]; link: string; linktext: string }
interface Gruppe { titel: string; karten: Karte[] }
interface Kachel { typ: 'video' | 'bild'; id?: string; video?: string; poster?: string; bild?: string; alt: string; titel: string; untertitel: string; knopf?: string; oben?: boolean }
interface Paket { name: string; titel: string; untertitel: string; umfang: string; anlass: string; leistungen: string[] }
interface Bewertung { kurz: string; name: string; anlass: string; quelle: 'g' | 'r'; text: string; sterne: number; bild: string }
interface Frage { frage: string; antwort: string }
interface Zahl { zahl: string; plus: boolean; text: string }
interface Daten {
  hero: { zeile1: string; zeile2: string; untertitel: string; text: string };
  portraet: Bild;
  zahlen: Zahl[];
  anlaesse: Bild & { titel: string; text: string };
  gruppen: Gruppe[];
  gaeste: Bild & { titel: string; text: string };
  live: { titel: string; text: string; kacheln: Kachel[] };
  pakete: { titel: string; text: string; hinweis: string; liste: Paket[] };
  bewertungen: Bewertung[];
  zuhause: { titel1: string; titel2: string; text: string };
  termine: { titel: string; text: string };
  fragen: { titel: string; liste: Frage[] };
}

const ANLAESSE = ['Hochzeit', 'Firmenfeier', 'Weihnachtsfeier', 'Geburtstag', 'Privatparty', 'Club oder Bar', 'Maturaball', 'Zeltfest oder öffentliches Event', 'Etwas anderes'];
const SEITEN_NAMEN: Record<string, string> = {
  'hochzeits-dj-kaernten': 'Hochzeiten', 'geburtstags-dj-kaernten': 'Geburtstage', 'firmenfeier-dj-kaernten': 'Firmenfeiern',
  'club-dj-kaernten': 'Club & Bar', 'maturaball-dj-kaernten': 'Maturabälle', 'zeltfest-dj-kaernten': 'Zelt- & Vereinsfeste',
  'ueber-mich': 'Über mich', termine: 'Termine', faq: 'Häufige Fragen', partner: 'Partner', bewertungen: 'Bewertungen',
  anfrage: 'Anfrage', impressum: 'Impressum', datenschutz: 'Datenschutz', agb: 'AGB',
};

// Gespeicherten Stand mit dem Standard zusammenführen (fehlende Bereiche = Standard)
function mische(std: Daten, g: unknown): Daten {
  const d = (g && typeof g === 'object' ? g : {}) as Record<string, unknown>;
  const out = { ...std } as Record<string, unknown>;
  for (const k of Object.keys(std)) {
    const s = (std as unknown as Record<string, unknown>)[k];
    const v = d[k];
    if (v === undefined || v === null) continue;
    if (Array.isArray(s)) out[k] = Array.isArray(v) ? v : s;
    else if (s && typeof s === 'object') out[k] = typeof v === 'object' && !Array.isArray(v) ? { ...(s as object), ...(v as object) } : s;
  }
  return out as unknown as Daten;
}

const dateiname = (n: string) =>
  (n.replace(/\.[^.]+$/, '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'datei').slice(0, 40);

async function alsBild(c: HTMLCanvasElement, transparent = false): Promise<Blob> {
  const mach = (typ: string, q: number) => new Promise<Blob | null>((res) => c.toBlob(res, typ, q));
  const webp = await mach('image/webp', 0.82);
  if (webp && webp.type === 'image/webp') return webp;
  if (transparent) { // Safari kann kein WebP erzeugen: PNG behält den durchsichtigen Hintergrund
    const png = await mach('image/png', 1);
    if (png) return png;
  }
  const jpg = await mach('image/jpeg', 0.85); // Safari kann kein WebP erzeugen
  if (!jpg) throw new Error('Bild konnte nicht umgewandelt werden.');
  return jpg;
}

async function hochladen(pfad: string, daten: Blob, typ: string, fortschritt?: (p: number) => void): Promise<string> {
  const r = await upload(pfad, daten, {
    access: 'public',
    handleUploadUrl: '/api/admin/blob',
    contentType: typ,
    multipart: daten.size > 20 * 1024 * 1024,
    onUploadProgress: fortschritt ? (p) => fortschritt(Math.round(p.percentage)) : undefined,
  });
  return r.url;
}

// Foto verkleinern (max. 1800 px) und hochladen
async function bildHochladen(file: File, transparent = false): Promise<{ url: string; breite: number; hoehe: number }> {
  if (!file.type.startsWith('image/')) throw new Error('Bitte ein Foto auswählen (JPG, PNG oder WebP).');
  const bmp = await createImageBitmap(file);
  const f = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * f), h = Math.round(bmp.height * f);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Bild konnte nicht verarbeitet werden.');
  ctx.drawImage(bmp, 0, 0, w, h);
  const blob = await alsBild(c, transparent);
  const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
  const url = await hochladen(`startseite/${dateiname(file.name)}.${ext}`, blob, blob.type);
  return { url, breite: w, hoehe: h };
}

// Vorschaubild aus dem Video (Bild nach etwa einer Sekunde)
async function posterAus(file: File): Promise<Blob | null> {
  const v = document.createElement('video');
  const src = URL.createObjectURL(file);
  try {
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = src;
    await new Promise<void>((res, rej) => { v.onloadeddata = () => res(); v.onerror = () => rej(new Error('Video nicht lesbar')); setTimeout(() => rej(new Error('Zeitüberschreitung')), 15000); });
    await new Promise<void>((res) => { v.onseeked = () => res(); v.currentTime = Math.min(1, (v.duration || 2) / 2); setTimeout(res, 5000); });
    const f = Math.min(1, 1080 / Math.max(v.videoWidth || 1, v.videoHeight || 1));
    const c = document.createElement('canvas');
    c.width = Math.round((v.videoWidth || 540) * f); c.height = Math.round((v.videoHeight || 960) * f);
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(v, 0, 0, c.width, c.height);
    return await alsBild(c);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(src);
  }
}

// ---------- kleine Bausteine ----------

export const inputStil: CSSProperties = {
  width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border)', background: 'rgba(255,255,255,.03)',
  color: 'var(--text)', fontFamily: 'inherit', fontSize: '14px', lineHeight: 1.5,
};
export const knopfStil: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border)',
  color: 'var(--dim)', fontSize: '12px', cursor: 'pointer', background: 'transparent', fontFamily: 'inherit',
};

export function Feld({ label, hilfe, children }: { label: string; hilfe?: string; children: ReactNode }) {
  return (
    <label style={{ display: 'block', marginTop: '14px' }}>
      <span style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--dim)', marginBottom: '6px', letterSpacing: '.02em' }}>{label}</span>
      {children}
      {hilfe && <span style={{ display: 'block', fontSize: '12px', color: 'var(--muted)', marginTop: '5px' }}>{hilfe}</span>}
    </label>
  );
}

function Text({ label, wert, aendern, hilfe, zeilen }: { label: string; wert: string; aendern: (v: string) => void; hilfe?: string; zeilen?: number }) {
  return (
    <Feld label={label} hilfe={hilfe}>
      {zeilen && zeilen > 1
        ? <textarea value={wert} rows={zeilen} onChange={(e) => aendern(e.target.value)} style={{ ...inputStil, resize: 'vertical' }} />
        : <input value={wert} onChange={(e) => aendern(e.target.value)} style={inputStil} />}
    </Feld>
  );
}

export function Bereich({ titel, beschreibung, children }: { titel: string; beschreibung?: string; children: ReactNode }) {
  return (
    <details style={{ border: '1px solid var(--border)', borderRadius: '14px', background: 'linear-gradient(180deg,rgba(255,255,255,.025),rgba(255,255,255,.005))', marginBottom: '12px' }}>
      <summary style={{ cursor: 'pointer', padding: '16px 20px', fontWeight: 600, fontSize: '15px', listStyle: 'revert' }}>
        {titel}
        {beschreibung && <span style={{ display: 'block', fontWeight: 400, fontSize: '12px', color: 'var(--muted)', marginTop: '3px' }}>{beschreibung}</span>}
      </summary>
      <div style={{ padding: '0 20px 20px' }}>{children}</div>
    </details>
  );
}

function Liste<T>({ eintraege, aendern, neu, titel, render, neuText }: {
  eintraege: T[]; aendern: (l: T[]) => void; neu: () => T; titel: (e: T, i: number) => string; render: (e: T, set: (e: T) => void) => ReactNode; neuText: string;
}) {
  const setze = (i: number, e: T) => aendern(eintraege.map((x, j) => (j === i ? e : x)));
  const schiebe = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= eintraege.length) return;
    const l = eintraege.slice();
    [l[i], l[j]] = [l[j], l[i]];
    aendern(l);
  };
  return (
    <div style={{ marginTop: '14px', display: 'grid', gap: '10px' }}>
      {eintraege.map((e, i) => (
        <details key={i} style={{ border: '1px solid var(--border)', borderRadius: '12px', background: 'rgba(255,255,255,.015)' }}>
          <summary style={{ cursor: 'pointer', padding: '12px 14px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={{ flex: 1, minWidth: '160px', fontSize: '14px' }}>{titel(e, i) || `Eintrag ${i + 1}`}</span>
            <span style={{ display: 'flex', gap: '6px' }} onClick={(ev) => ev.preventDefault()}>
              <button type="button" style={knopfStil} onClick={() => schiebe(i, -1)} disabled={i === 0} aria-label="Nach oben">↑</button>
              <button type="button" style={knopfStil} onClick={() => schiebe(i, 1)} disabled={i === eintraege.length - 1} aria-label="Nach unten">↓</button>
              <button type="button" style={{ ...knopfStil, color: '#ff7a93', borderColor: 'rgba(255,85,119,.25)' }}
                onClick={() => { if (confirm('Diesen Eintrag löschen?')) aendern(eintraege.filter((_, j) => j !== i)); }}>Löschen</button>
            </span>
          </summary>
          <div style={{ padding: '0 14px 14px' }}>{render(e, (x) => setze(i, x))}</div>
        </details>
      ))}
      <div><button type="button" style={knopfStil} onClick={() => aendern([...eintraege, neu()])}>+ {neuText}</button></div>
    </div>
  );
}

export function BildWahl({ label, wert, aendern, hilfe, transparent, hoch }: { label: string; wert: Bild; aendern: (b: Bild) => void; hilfe?: string; transparent?: boolean; hoch?: boolean }) {
  const [status, setStatus] = useState('');
  const waehlen = async (file?: File) => {
    if (!file) return;
    setStatus('Wird hochgeladen …');
    try {
      const r = await bildHochladen(file, transparent);
      aendern({ ...wert, bild: r.url, breite: r.breite, hoehe: r.hoehe });
      setStatus('Hochgeladen. Zum Übernehmen unten auf „Speichern“ klicken.');
    } catch (e) {
      setStatus('Fehler: ' + ((e as Error).message || 'Hochladen fehlgeschlagen'));
    }
  };
  return (
    <Feld label={label} hilfe={hilfe}>
      <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        {wert.bild
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={wert.bild} alt="" style={{ width: hoch ? '100px' : '140px', height: hoch ? '190px' : '100px', objectFit: hoch ? 'contain' : 'cover', background: hoch ? 'rgba(255,255,255,.04)' : undefined, borderRadius: '10px', border: '1px solid var(--border)' }} />
          : <div style={{ width: '140px', height: '100px', borderRadius: '10px', border: '1px dashed var(--border2)', display: 'grid', placeItems: 'center', fontSize: '12px', color: 'var(--muted)' }}>Kein Bild</div>}
        <div style={{ flex: 1, minWidth: '200px' }}>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => waehlen(e.target.files?.[0])} style={{ fontSize: '13px', color: 'var(--dim)' }} />
          {status && <p style={{ fontSize: '12px', color: status.startsWith('Fehler') ? '#ff7a93' : 'var(--cyan)', marginTop: '6px' }}>{status}</p>}
          <input value={wert.alt} placeholder="Bildbeschreibung für Google und Screenreader" onChange={(e) => aendern({ ...wert, alt: e.target.value })} style={{ ...inputStil, marginTop: '8px' }} />
        </div>
      </div>
    </Feld>
  );
}

function VideoWahl({ wert, aendern }: { wert: Kachel; aendern: (k: Kachel) => void }) {
  const [status, setStatus] = useState('');
  const waehlen = async (file?: File) => {
    if (!file) return;
    if (!/^video\/(mp4|webm)$/.test(file.type)) { setStatus('Fehler: Bitte ein MP4-Video auswählen.'); return; }
    try {
      setStatus('Vorschaubild wird erstellt …');
      const poster = await posterAus(file);
      setStatus('Video wird hochgeladen … 0 %');
      const url = await hochladen(`startseite/${dateiname(file.name)}.${file.type === 'video/webm' ? 'webm' : 'mp4'}`, file, file.type, (p) => setStatus(`Video wird hochgeladen … ${p} %`));
      let posterUrl = '';
      if (poster) posterUrl = await hochladen(`startseite/${dateiname(file.name)}-vorschau.${poster.type === 'image/webp' ? 'webp' : 'jpg'}`, poster, poster.type);
      aendern({ ...wert, video: url, poster: posterUrl || wert.poster });
      setStatus('Hochgeladen. Zum Übernehmen unten auf „Speichern“ klicken.');
    } catch (e) {
      setStatus('Fehler: ' + ((e as Error).message || 'Hochladen fehlgeschlagen'));
    }
  };
  return (
    <Feld label="Video" hilfe="MP4, am besten im Hochformat (9:16). Das Vorschaubild wird automatisch erstellt.">
      <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        {wert.video
          ? <video src={wert.video} poster={wert.poster} muted playsInline controls preload="none" style={{ width: '120px', height: '200px', objectFit: 'cover', borderRadius: '10px', background: '#000' }} />
          : <div style={{ width: '120px', height: '200px', borderRadius: '10px', border: '1px dashed var(--border2)', display: 'grid', placeItems: 'center', fontSize: '12px', color: 'var(--muted)' }}>Kein Video</div>}
        <div style={{ flex: 1, minWidth: '200px' }}>
          <input type="file" accept="video/mp4,video/webm" onChange={(e) => waehlen(e.target.files?.[0])} style={{ fontSize: '13px', color: 'var(--dim)' }} />
          {status && <p style={{ fontSize: '12px', color: status.startsWith('Fehler') ? '#ff7a93' : 'var(--cyan)', marginTop: '6px' }}>{status}</p>}
        </div>
      </div>
    </Feld>
  );
}

const zeilen = (l: string[]) => l.join('\n');
const ausZeilen = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

// ---------- Hauptkomponente ----------

export default function AdminStartseite() {
  const [std, setStd] = useState<Daten | null>(null);
  const [d, setD] = useState<Daten | null>(null);
  const [geaendert, setGeaendert] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [meldung, setMeldung] = useState('');
  const [speichert, setSpeichert] = useState(false);

  const laden = useCallback(async () => {
    const r = await fetch('/api/admin/startseite');
    if (!r.ok) { setMeldung('Inhalte konnten nicht geladen werden.'); return; }
    const j = await r.json();
    setStd(j.standard as Daten);
    setD(mische(j.standard as Daten, j.gespeichert));
    setGeaendert(j.geaendert);
    setDirty(false);
  }, []);

  useEffect(() => { laden(); }, [laden]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!d || !std) return <p style={{ color: 'var(--dim)' }}>{meldung || 'Lädt …'}</p>;

  const set = <K extends keyof Daten>(k: K, v: Daten[K]) => { setD({ ...d, [k]: v }); setDirty(true); setMeldung(''); };

  const speichern = async () => {
    setSpeichert(true); setMeldung('');
    const r = await fetch('/api/admin/startseite', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
    setSpeichert(false);
    if (r.ok) { setDirty(false); setMeldung('Gespeichert. Die Startseite zeigt die Änderungen in spätestens einer Minute.'); setGeaendert(new Date().toISOString()); }
    else setMeldung('Speichern fehlgeschlagen. Bitte noch einmal versuchen.');
  };

  const zuruecksetzen = async () => {
    if (!confirm('Alle Änderungen an der Startseite verwerfen und den ursprünglichen Stand wiederherstellen?')) return;
    const r = await fetch('/api/admin/startseite', { method: 'DELETE' });
    if (r.ok) { await laden(); setMeldung('Der ursprüngliche Stand ist wiederhergestellt.'); }
  };

  const bw = d.bewertungen.filter((b) => b.name.trim());
  const schnitt = bw.length ? (bw.reduce((a, b) => a + (Number(b.sterne) || 5), 0) / bw.length).toFixed(1).replace('.', ',') : '–';

  return (
    <div style={{ paddingBottom: '96px' }}>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontFamily: 'var(--font-d)', fontSize: '36px', letterSpacing: '.04em', textTransform: 'uppercase' }}>Startseite</h1>
        <p style={{ color: 'var(--dim)', fontSize: '13px', marginTop: '4px', maxWidth: '60em' }}>
          Bereich aufklappen, Texte ändern, dann unten auf „Speichern“. Eine Leerzeile im Text beginnt einen neuen Absatz.
          {geaendert ? ` Zuletzt gespeichert: ${new Date(geaendert.replace(' ', 'T') + (geaendert.includes('T') ? '' : 'Z')).toLocaleString('de-AT')}.` : ' Noch nichts geändert, die Seite zeigt den ursprünglichen Stand.'}
          {' '}Termine trägst du wie bisher im Tab „Kalender“ ein.
        </p>
      </div>

      <Bereich titel="Startbild" beschreibung="Überschrift, Untertitel, Beschreibung und Porträt ganz oben">
        <Text label="Überschrift, Zeile 1 (weiß)" wert={d.hero.zeile1} aendern={(v) => set('hero', { ...d.hero, zeile1: v })} />
        <Text label="Überschrift, Zeile 2 (Farbverlauf)" wert={d.hero.zeile2} aendern={(v) => set('hero', { ...d.hero, zeile2: v })} />
        <Text label="Untertitel (fett)" wert={d.hero.untertitel} zeilen={2} aendern={(v) => set('hero', { ...d.hero, untertitel: v })} />
        <Text label="Beschreibung" wert={d.hero.text} zeilen={4} aendern={(v) => set('hero', { ...d.hero, text: v })} />
        <BildWahl label="Porträt" wert={d.portraet} transparent hoch aendern={(b) => set('portraet', { ...d.portraet, ...b })}
          hilfe="Am besten ein freigestelltes Foto im Hochformat: PNG mit durchsichtigem Hintergrund, etwa 660 × 1260 Pixel oder größer. Der Kopf sollte oben Platz haben, unten blendet die Seite das Bild weich aus." />
      </Bereich>

      <Bereich titel="Zahlen" beschreibung="Kacheln unter dem Startbild (höchstens 4)">
        <Liste<Zahl>
          eintraege={d.zahlen} aendern={(l) => set('zahlen', l.slice(0, 4))} neuText="Zahl hinzufügen"
          neu={() => ({ zahl: '', plus: true, text: '' })}
          titel={(z) => `${z.zahl}${z.plus ? '+' : ''} ${z.text}`}
          render={(z, s) => (<>
            <Text label="Zahl" wert={z.zahl} hilfe="Zum Beispiel 40, 1.200 oder 24 h" aendern={(v) => s({ ...z, zahl: v })} />
            <label style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '12px', fontSize: '14px' }}>
              <input type="checkbox" checked={z.plus} onChange={(e) => s({ ...z, plus: e.target.checked })} /> Mit „+“ hinter der Zahl
            </label>
            <Text label="Beschreibung darunter" wert={z.text} aendern={(v) => s({ ...z, text: v })} />
          </>)}
        />
      </Bereich>

      <Bereich titel="Für jeden Anlass die passende Musik" beschreibung="Titel, Text und Bild">
        <Text label="Titel" wert={d.anlaesse.titel} aendern={(v) => set('anlaesse', { ...d.anlaesse, titel: v })} />
        <Text label="Text" wert={d.anlaesse.text} zeilen={3} aendern={(v) => set('anlaesse', { ...d.anlaesse, text: v })} />
        <BildWahl label="Bild" wert={d.anlaesse} aendern={(b) => set('anlaesse', { ...d.anlaesse, ...b })} />
      </Bereich>

      {d.gruppen.map((g, gi) => (
        <Bereich key={gi} titel={g.titel} beschreibung="Reihenfolge, Fotos und Beschreibungen der Anlässe">
          <Text label="Überschrift der Gruppe" wert={g.titel} aendern={(v) => set('gruppen', d.gruppen.map((x, j) => (j === gi ? { ...x, titel: v } : x)))} />
          <Liste<Karte>
            eintraege={g.karten} neuText="Anlass hinzufügen"
            aendern={(l) => set('gruppen', d.gruppen.map((x, j) => (j === gi ? { ...x, karten: l } : x)))}
            neu={() => ({ titel: '', text: '', bild: '', alt: '', pos: '50% 50%', hinweis: '', tags: [], link: '', linktext: '' })}
            titel={(k) => k.titel}
            render={(k, s) => (<>
              <Text label="Titel" wert={k.titel} aendern={(v) => s({ ...k, titel: v })} />
              <Text label="Beschreibung" wert={k.text} zeilen={4} aendern={(v) => s({ ...k, text: v })} />
              <BildWahl label="Foto" wert={k} aendern={(b) => s({ ...k, ...b })} />
              <Text label="Hinweis auf dem Foto" wert={k.hinweis} hilfe="Zum Beispiel „Symbolfoto“ oder „Foto: Golden Goose“. Leer lassen bei eigenen Fotos." aendern={(v) => s({ ...k, hinweis: v })} />
              <Feld label="Bildausschnitt">
                <select value={k.pos || '50% 50%'} onChange={(e) => s({ ...k, pos: e.target.value })} style={inputStil}>
                  <option value="50% 20%">Oben</option>
                  <option value="50% 40%">Etwas über der Mitte</option>
                  <option value="50% 50%">Mitte</option>
                  <option value="50% 65%">Etwas unter der Mitte</option>
                  <option value="50% 85%">Unten</option>
                  {!['50% 20%', '50% 40%', '50% 50%', '50% 65%', '50% 85%'].includes(k.pos || '50% 50%') && <option value={k.pos}>Wie bisher</option>}
                </select>
              </Feld>
              <Text label="Orte (je Zeile einer, optional)" wert={zeilen(k.tags)} zeilen={3} aendern={(v) => s({ ...k, tags: ausZeilen(v) })} />
              <Feld label="Link zur Unterseite">
                <select value={k.link} onChange={(e) => s({ ...k, link: e.target.value })} style={inputStil}>
                  <option value="">Kein Link</option>
                  {STARTSEITE_SEITEN.map((p: string) => <option key={p} value={p}>{SEITEN_NAMEN[p] || p}</option>)}
                </select>
              </Feld>
              <Text label="Linktext" wert={k.linktext} hilfe="Zum Beispiel „Mehr über Hochzeiten“" aendern={(v) => s({ ...k, linktext: v })} />
            </>)}
          />
        </Bereich>
      ))}

      <Bereich titel="Ihr bringt die Gäste" beschreibung="Foto, Titel und Text über Raphael">
        <Text label="Titel" wert={d.gaeste.titel} zeilen={2} hilfe="Ein Zeilenumbruch bleibt auch auf der Seite ein Zeilenumbruch." aendern={(v) => set('gaeste', { ...d.gaeste, titel: v })} />
        <Text label="Text" wert={d.gaeste.text} zeilen={8} aendern={(v) => set('gaeste', { ...d.gaeste, text: v })} />
        <BildWahl label="Foto" wert={d.gaeste} aendern={(b) => set('gaeste', { ...d.gaeste, ...b })} />
      </Bereich>

      <Bereich titel="DJ RAPHX live erleben" beschreibung="Überschrift, Text und Videos">
        <Text label="Überschrift" wert={d.live.titel} aendern={(v) => set('live', { ...d.live, titel: v })} />
        <Text label="Text" wert={d.live.text} zeilen={2} aendern={(v) => set('live', { ...d.live, text: v })} />
        <Liste<Kachel>
          eintraege={d.live.kacheln} neuText="Video hinzufügen" aendern={(l) => set('live', { ...d.live, kacheln: l })}
          neu={() => ({ typ: 'video', id: 'video' + Date.now().toString(36), video: '', poster: '', alt: '', titel: '', untertitel: '', knopf: 'Video ansehen' })}
          titel={(k) => `${k.typ === 'bild' ? 'Foto' : 'Video'}: ${k.titel}`}
          render={(k, s) => (<>
            <Text label="Titel (fett)" wert={k.titel} aendern={(v) => s({ ...k, titel: v })} />
            <Text label="Zweite Zeile" wert={k.untertitel} aendern={(v) => s({ ...k, untertitel: v })} />
            {k.typ === 'bild'
              ? <BildWahl label="Foto" wert={{ bild: k.bild || '', alt: k.alt }} aendern={(b) => s({ ...k, bild: b.bild, alt: b.alt })} />
              : (<>
                <VideoWahl wert={k} aendern={s} />
                <Text label="Beschriftung des Knopfs" wert={k.knopf || ''} hilfe="„Mit Ton ansehen“ oder „Video ansehen“" aendern={(v) => s({ ...k, knopf: v })} />
                <Text label="Kurzbeschreibung des Videos" wert={k.alt} hilfe="Für Google und Screenreader" aendern={(v) => s({ ...k, alt: v })} />
              </>)}
          </>)}
        />
      </Bereich>

      <Bereich titel={`Bewertungen (${bw.length}, Schnitt ${schnitt})`} beschreibung="Anzahl und Sterne-Schnitt werden automatisch berechnet">
        <Liste<Bewertung>
          eintraege={d.bewertungen} neuText="Bewertung hinzufügen" aendern={(l) => set('bewertungen', l)}
          neu={() => ({ kurz: '', name: '', anlass: '', quelle: 'g', text: '', sterne: 5, bild: '' })}
          titel={(b) => `${'★'.repeat(Number(b.sterne) || 5)} ${b.name}`}
          render={(b, s) => (<>
            <Text label="Name" wert={b.name} aendern={(v) => s({ ...b, name: v })} />
            <Text label="Anlass oder Funktion" wert={b.anlass} hilfe="Zum Beispiel „50. Geburtstag“" aendern={(v) => s({ ...b, anlass: v })} />
            <Feld label="Sterne">
              <select value={b.sterne} onChange={(e) => s({ ...b, sterne: Number(e.target.value) })} style={inputStil}>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)} ({n})</option>)}
              </select>
            </Feld>
            <Feld label="Herkunft">
              <select value={b.quelle} onChange={(e) => s({ ...b, quelle: e.target.value === 'r' ? 'r' : 'g' })} style={inputStil}>
                <option value="g">Google-Bewertung</option>
                <option value="r">Persönliche Referenz</option>
              </select>
            </Feld>
            <Text label="Hervorgehobener Satz" wert={b.kurz} zeilen={2} hilfe="Ein Satz aus der Bewertung, wortgleich" aendern={(v) => s({ ...b, kurz: v })} />
            <Text label="Ganze Bewertung" wert={b.text} zeilen={6} hilfe="Bitte wortgleich übernehmen" aendern={(v) => s({ ...b, text: v })} />
            <BildWahl label="Foto der Person (optional)" wert={{ bild: b.bild, alt: '' }} aendern={(x) => s({ ...b, bild: x.bild })} />
          </>)}
        />
      </Bereich>

      <Bereich titel="DJ-Pakete" beschreibung="Überschrift, Beschreibung und die Pakete">
        <Text label="Überschrift" wert={d.pakete.titel} aendern={(v) => set('pakete', { ...d.pakete, titel: v })} />
        <Text label="Beschreibung" wert={d.pakete.text} zeilen={3} aendern={(v) => set('pakete', { ...d.pakete, text: v })} />
        <Liste<Paket>
          eintraege={d.pakete.liste} neuText="Paket hinzufügen" aendern={(l) => set('pakete', { ...d.pakete, liste: l })}
          neu={() => ({ name: '', titel: '', untertitel: '', umfang: '', anlass: 'Etwas anderes', leistungen: [] })}
          titel={(p) => p.titel}
          render={(p, s) => (<>
            <Text label="Titel" wert={p.titel} aendern={(v) => s({ ...p, titel: v, name: !p.name || p.name === p.titel ? v : p.name })} />
            <Text label="Untertitel" wert={p.untertitel} aendern={(v) => s({ ...p, untertitel: v })} />
            <Text label="Umfang" wert={p.umfang} hilfe="Zum Beispiel „bis zu 8 Stunden“" aendern={(v) => s({ ...p, umfang: v })} />
            <Text label="Leistungen (je Zeile eine)" wert={zeilen(p.leistungen)} zeilen={7} aendern={(v) => s({ ...p, leistungen: ausZeilen(v) })} />
            <Feld label="Anlass im Anfrageformular" hilfe="Wird beim Klick auf „… anfragen“ im Formular vorausgewählt.">
              <select value={p.anlass} onChange={(e) => s({ ...p, anlass: e.target.value })} style={inputStil}>
                {ANLAESSE.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </Feld>
            <Text label="Paketname in der Anfrage" wert={p.name} hilfe="So steht das Paket in der Anfrage, die bei dir ankommt." aendern={(v) => s({ ...p, name: v })} />
          </>)}
        />
        <Text label="Hinweis unter den Paketen" wert={d.pakete.hinweis} zeilen={2} aendern={(v) => set('pakete', { ...d.pakete, hinweis: v })} />
      </Bereich>

      <Bereich titel="Zuhause in Kärnten" beschreibung="Überschrift und Beschreibung beim Einsatzgebiet">
        <Text label="Überschrift (weiß)" wert={d.zuhause.titel1} aendern={(v) => set('zuhause', { ...d.zuhause, titel1: v })} />
        <Text label="Überschrift (Farbverlauf)" wert={d.zuhause.titel2} aendern={(v) => set('zuhause', { ...d.zuhause, titel2: v })} />
        <Text label="Beschreibung" wert={d.zuhause.text} zeilen={4} aendern={(v) => set('zuhause', { ...d.zuhause, text: v })} />
      </Bereich>

      <Bereich titel="Termine & Verfügbarkeit" beschreibung="Überschrift und Beschreibung. Die Termine selbst kommen aus dem Tab „Kalender“.">
        <Text label="Überschrift" wert={d.termine.titel} aendern={(v) => set('termine', { ...d.termine, titel: v })} />
        <Text label="Beschreibung" wert={d.termine.text} zeilen={4} aendern={(v) => set('termine', { ...d.termine, text: v })} />
      </Bereich>

      <Bereich titel="Häufige Fragen" beschreibung="Fragen ändern, neue hinzufügen und beantworten">
        <Text label="Überschrift" wert={d.fragen.titel} aendern={(v) => set('fragen', { ...d.fragen, titel: v })} />
        <Liste<Frage>
          eintraege={d.fragen.liste} neuText="Frage hinzufügen" aendern={(l) => set('fragen', { ...d.fragen, liste: l })}
          neu={() => ({ frage: '', antwort: '' })}
          titel={(f) => f.frage}
          render={(f, s) => (<>
            <Text label="Frage" wert={f.frage} aendern={(v) => s({ ...f, frage: v })} />
            <Text label="Antwort" wert={f.antwort} zeilen={4} aendern={(v) => s({ ...f, antwort: v })} />
          </>)}
        />
      </Bereich>

      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 40, background: 'rgba(8,10,20,.96)', borderTop: '1px solid rgba(255,255,255,.08)', backdropFilter: 'blur(16px)' }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '14px 24px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={speichern} disabled={!dirty || speichert} style={{ fontFamily: 'inherit', opacity: !dirty || speichert ? 0.5 : 1 }}>
            {speichert ? 'Speichert …' : 'Speichern'}
          </button>
          <a href="/" target="_blank" rel="noopener" style={{ ...knopfStil, textDecoration: 'none' }}>Startseite ansehen</a>
          <span style={{ flex: 1, fontSize: '13px', color: meldung.includes('fehl') ? '#ff7a93' : 'var(--cyan)' }}>{meldung || (dirty ? 'Ungespeicherte Änderungen' : '')}</span>
          <button type="button" style={{ ...knopfStil, color: 'var(--muted)' }} onClick={zuruecksetzen}>Ursprünglichen Stand wiederherstellen</button>
        </div>
      </div>
    </div>
  );
}
