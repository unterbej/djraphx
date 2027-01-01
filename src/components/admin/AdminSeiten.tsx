'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BildWahl, Feld, inputStil, knopfStil, type Bild } from './AdminStartseite';

// Allgemeiner Editor für die Unterseiten (Anlässe, Über mich, Partner, Impressum, Datenschutz)
// und für die Reihenfolge der Abschnitte der Startseite. Aufbau kommt aus src/lib/seiten-schema.json
// (über /api/admin/seiten), gespeichert wird nur, was sich geändert hat.

type Wert = string | Bild;
interface FeldKnoten { typ: 'text' | 'dok' | 'bild' | 'link'; id: string; label: string; wert: Wert; lang?: boolean }
interface ListenKnoten { typ: 'liste'; id: string; label: string; eintraege: { id: string; kinder: Knoten[] }[] }
type Knoten = FeldKnoten | ListenKnoten;
interface Block { typ: 'kopf' | 'abschnitt'; id?: string; label: string; kinder: Knoten[] }
interface Schema { name: string; pfad: string; bloecke: Block[] }

interface Scope { felder?: Record<string, Wert>; listen?: Record<string, Eintrag[]> }
interface Eintrag extends Scope { von: string }
interface Daten extends Scope { reihe?: string[] }
interface Merged { felder: Record<string, Wert>; listen: Record<string, Eintrag[]> }

const misch = (m: Merged, e: Scope): Merged => ({ felder: { ...m.felder, ...(e.felder || {}) }, listen: { ...m.listen, ...(e.listen || {}) } });
const ohneMarkup = (s: string) => s.replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();

// Alle Vorlagen (Eintrags-ID -> Aufbau) einer Seite
function vorlagenAus(bloecke: Block[]): Record<string, Knoten[]> {
  const out: Record<string, Knoten[]> = {};
  const lauf = (ks: Knoten[]) => ks.forEach((k) => {
    if (k.typ === 'liste') k.eintraege.forEach((e) => { out[e.id] = e.kinder; lauf(e.kinder); });
  });
  bloecke.forEach((b) => lauf(b.kinder));
  return out;
}

// Eintrag vollständig kopieren (für „Neu wie …“)
function kopie(von: string, kinder: Knoten[], m: Merged): Eintrag {
  const e: Eintrag = { von, felder: {}, listen: {} };
  const lauf = (ks: Knoten[]) => ks.forEach((k) => {
    if (k.typ === 'liste') {
      const items = m.listen[k.id] || k.eintraege.map((x) => ({ von: x.id }));
      e.listen![k.id] = items.map((it) => {
        const vk = k.eintraege.find((x) => x.id === it.von)?.kinder || [];
        return kopie(it.von, vk, misch(m, it));
      });
    } else {
      e.felder![k.id] = m.felder[k.id] ?? k.wert;
    }
  });
  lauf(kinder);
  return e;
}

function ersterText(kinder: Knoten[], m: Merged): string {
  for (const k of kinder) {
    if (k.typ === 'text') {
      const v = m.felder[k.id] ?? k.wert;
      if (typeof v === 'string' && ohneMarkup(v)) return ohneMarkup(v);
    }
  }
  for (const k of kinder) {
    if (k.typ === 'bild') {
      const v = (m.felder[k.id] ?? k.wert) as Bild;
      if (v?.alt) return v.alt;
    }
  }
  return '';
}

const zeilen = (v: string, lang?: boolean) => Math.min(14, Math.max(lang ? 3 : 1, Math.ceil(v.length / 75) + (v.match(/\n/g) || []).length));

function Textfeld({ k, wert, aendern }: { k: FeldKnoten; wert: string; aendern: (v: string) => void }) {
  if (k.typ === 'dok') {
    return (
      <Feld label={k.label} hilfe="„## “ am Zeilenanfang = Überschrift, Leerzeile = neuer Absatz, „- “ = Aufzählung, **fett**, [Text](https://…) = Link">
        <textarea value={wert} rows={24} onChange={(e) => aendern(e.target.value)} style={{ ...inputStil, resize: 'vertical', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '13px' }} />
      </Feld>
    );
  }
  if (k.typ === 'link') {
    return <Feld label={k.label}><input value={wert} onChange={(e) => aendern(e.target.value)} style={inputStil} placeholder="https://…" /></Feld>;
  }
  return (
    <Feld label={k.label}>
      <textarea value={wert} rows={zeilen(wert, k.lang)} onChange={(e) => aendern(e.target.value)} style={{ ...inputStil, resize: 'vertical' }} />
    </Feld>
  );
}

interface KnotenProps { kinder: Knoten[]; scope: Scope; m: Merged; onScope: (s: Scope) => void; vorlagen: Record<string, Knoten[]> }

function Knotenliste({ kinder, scope, m, onScope, vorlagen }: KnotenProps) {
  const setFeld = (id: string, v: Wert) => onScope({ ...scope, felder: { ...(scope.felder || {}), [id]: v } });
  return (
    <>
      {kinder.map((k) => {
        if (k.typ === 'liste') return <Liste key={k.id} k={k} scope={scope} m={m} onScope={onScope} vorlagen={vorlagen} />;
        const wert = m.felder[k.id] ?? k.wert;
        if (k.typ === 'bild') return <BildWahl key={k.id} label={k.label} wert={wert as Bild} aendern={(b) => setFeld(k.id, b)} />;
        return <Textfeld key={k.id} k={k} wert={String(wert ?? '')} aendern={(v) => setFeld(k.id, v)} />;
      })}
    </>
  );
}

function Liste({ k, scope, m, onScope, vorlagen }: { k: ListenKnoten } & Omit<KnotenProps, 'kinder'>) {
  const items: Eintrag[] = m.listen[k.id] || k.eintraege.map((e) => ({ von: e.id }));
  const [vorlage, setVorlage] = useState(items.length - 1);
  const setItems = (l: Eintrag[]) => onScope({ ...scope, listen: { ...(scope.listen || {}), [k.id]: l } });
  const schiebe = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const l = items.slice();
    [l[i], l[j]] = [l[j], l[i]];
    setItems(l);
  };
  const neu = () => {
    const i = Math.min(Math.max(vorlage, 0), items.length - 1);
    const src = items[i] || { von: k.eintraege[k.eintraege.length - 1].id };
    const c = kopie(src.von, vorlagen[src.von] || [], misch(m, src));
    setItems([...items, c]);
  };
  const namen = items.map((it, i) => ersterText(vorlagen[it.von] || [], misch(m, it)) || `Eintrag ${i + 1}`);
  // verschiedene Bauarten (z. B. Partner mit Logo oder nur mit Schriftzug) zum Kopieren anbieten
  return (
    <div style={{ marginTop: '16px' }}>
      <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--dim)', marginBottom: '8px' }}>{k.label} ({items.length})</div>
      <div style={{ display: 'grid', gap: '8px' }}>
        {items.map((it, i) => (
          <details key={i + ':' + it.von} style={{ border: '1px solid var(--border)', borderRadius: '12px', background: 'rgba(255,255,255,.015)' }}>
            <summary style={{ cursor: 'pointer', padding: '10px 14px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ flex: 1, minWidth: '160px', fontSize: '14px' }}>{namen[i].slice(0, 90)}</span>
              <span style={{ display: 'flex', gap: '6px' }} onClick={(ev) => ev.preventDefault()}>
                <button type="button" style={knopfStil} onClick={() => schiebe(i, -1)} disabled={i === 0} aria-label="Nach oben">↑</button>
                <button type="button" style={knopfStil} onClick={() => schiebe(i, 1)} disabled={i === items.length - 1} aria-label="Nach unten">↓</button>
                <button type="button" style={{ ...knopfStil, color: '#ff7a93', borderColor: 'rgba(255,85,119,.25)' }} disabled={items.length <= 1}
                  onClick={() => { if (confirm(`„${namen[i].slice(0, 60)}“ entfernen?`)) setItems(items.filter((_, j) => j !== i)); }}>Entfernen</button>
              </span>
            </summary>
            <div style={{ padding: '0 14px 14px' }}>
              <Knotenliste kinder={vorlagen[it.von] || []} scope={it} m={misch(m, it)} vorlagen={vorlagen}
                onScope={(s) => setItems(items.map((x, j) => (j === i ? { ...(s as Eintrag), von: it.von } : x)))} />
            </div>
          </details>
        ))}
      </div>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '8px', flexWrap: 'wrap' }}>
        <button type="button" style={knopfStil} onClick={neu}>+ Hinzufügen</button>
        {items.length > 1 && (
          <label style={{ fontSize: '12px', color: 'var(--muted)', display: 'flex', gap: '6px', alignItems: 'center' }}>
            als Kopie von
            <select value={Math.min(vorlage, items.length - 1)} onChange={(e) => setVorlage(Number(e.target.value))} style={{ ...inputStil, width: 'auto', padding: '4px 8px', fontSize: '12px' }}>
              {namen.map((n, i) => <option key={i} value={i}>{n.slice(0, 40)}</option>)}
            </select>
          </label>
        )}
      </div>
    </div>
  );
}

function Rahmen({ titel, rechts, children, offen }: { titel: string; rechts?: ReactNode; children?: ReactNode; offen?: boolean }) {
  return (
    <details open={offen} style={{ border: '1px solid var(--border)', borderRadius: '14px', background: 'linear-gradient(180deg,rgba(255,255,255,.025),rgba(255,255,255,.005))', marginBottom: '10px' }}>
      <summary style={{ cursor: children ? 'pointer' : 'default', padding: '14px 18px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', listStyle: children ? 'revert' : 'none' }}>
        <span style={{ flex: 1, minWidth: '180px', fontWeight: 600, fontSize: '15px' }}>{titel}</span>
        {rechts && <span style={{ display: 'flex', gap: '6px' }} onClick={(e) => e.preventDefault()}>{rechts}</span>}
      </summary>
      {children && <div style={{ padding: '0 18px 18px' }}>{children}</div>}
    </details>
  );
}

// ---------- Editor für eine Seite ----------

function SeitenEditor({ seite, nurReihe, onDirty }: { seite: string; nurReihe?: boolean; onDirty?: (d: boolean) => void }) {
  const [schema, setSchema] = useState<Schema | null>(null);
  const [d, setD] = useState<Daten>({});
  const [dirty, setDirty] = useState(false);
  const [meldung, setMeldung] = useState('');
  const [speichert, setSpeichert] = useState(false);
  const [geaendert, setGeaendert] = useState<string | null>(null);

  const laden = useCallback(async () => {
    setSchema(null); setMeldung('');
    const r = await fetch('/api/admin/seiten?seite=' + encodeURIComponent(seite));
    if (!r.ok) { setMeldung('Inhalte konnten nicht geladen werden.'); return; }
    const j = await r.json();
    setSchema(j.schema); setD(j.gespeichert || {}); setGeaendert(j.geaendert); setDirty(false);
  }, [seite]);
  useEffect(() => { laden(); }, [laden]);

  useEffect(() => { onDirty?.(dirty); }, [dirty, onDirty]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);

  const vorlagen = useMemo(() => (schema ? vorlagenAus(schema.bloecke) : {}), [schema]);

  if (!schema) return <p style={{ color: 'var(--dim)' }}>{meldung || 'Lädt …'}</p>;

  const aendern = (n: Daten) => { setD(n); setDirty(true); setMeldung(''); };
  const m: Merged = { felder: d.felder || {}, listen: d.listen || {} };
  const abschnitte = schema.bloecke.filter((b) => b.typ === 'abschnitt');
  const standardReihe = abschnitte.map((b) => b.id!);
  const reihe = [...(d.reihe || []).filter((x) => standardReihe.includes(x)), ...standardReihe.filter((x) => !(d.reihe || []).includes(x))];
  const schiebe = (i: number, r: number) => {
    const j = i + r;
    if (j < 0 || j >= reihe.length) return;
    const l = reihe.slice();
    [l[i], l[j]] = [l[j], l[i]];
    aendern({ ...d, reihe: l });
  };

  const speichern = async () => {
    setSpeichert(true); setMeldung('');
    const r = await fetch('/api/admin/seiten?seite=' + encodeURIComponent(seite), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
    setSpeichert(false);
    if (r.ok) { setDirty(false); setGeaendert(new Date().toISOString()); setMeldung('Gespeichert. Die Seite zeigt die Änderungen in spätestens einer Minute.'); }
    else setMeldung('Speichern fehlgeschlagen. Bitte noch einmal versuchen.');
  };
  const zuruecksetzen = async () => {
    if (!confirm(`Alle Änderungen an „${schema.name}“ verwerfen und den ursprünglichen Stand wiederherstellen?`)) return;
    const r = await fetch('/api/admin/seiten?seite=' + encodeURIComponent(seite), { method: 'DELETE' });
    if (r.ok) { await laden(); setMeldung('Der ursprüngliche Stand ist wiederhergestellt.'); }
  };

  const blockInhalt = (b: Block) => (
    <Knotenliste kinder={b.kinder} scope={d} m={m} vorlagen={vorlagen} onScope={(s) => aendern({ ...d, ...s })} />
  );

  return (
    <div>
      {!nurReihe && (
        <p style={{ color: 'var(--muted)', fontSize: '12px', margin: '0 0 14px' }}>
          Im Text: **fett**, [Linktext](https://…) für einen Link, Enter für eine neue Zeile.
          {geaendert ? ` Zuletzt gespeichert: ${new Date(geaendert.replace(' ', 'T') + (geaendert.includes('T') ? '' : 'Z')).toLocaleString('de-AT')}.` : ''}
        </p>
      )}
      {!nurReihe && schema.bloecke.filter((b) => b.typ === 'kopf').map((b, i) => (
        <Rahmen key={'k' + i} titel={b.label} offen={schema.bloecke.length <= 2}>{blockInhalt(b)}</Rahmen>
      ))}
      {reihe.length > 1 && !nurReihe && <p style={{ fontSize: '12px', color: 'var(--muted)', margin: '16px 0 8px' }}>Abschnitte: mit ↑ ↓ die Reihenfolge auf der Seite ändern.</p>}
      {reihe.map((id, i) => {
        const b = abschnitte.find((x) => x.id === id)!;
        const pfeile = (
          <>
            <button type="button" style={knopfStil} onClick={() => schiebe(i, -1)} disabled={i === 0} aria-label="Nach oben">↑</button>
            <button type="button" style={knopfStil} onClick={() => schiebe(i, 1)} disabled={i === reihe.length - 1} aria-label="Nach unten">↓</button>
          </>
        );
        return (
          <Rahmen key={id} titel={b.label} rechts={pfeile}>{!nurReihe && b.kinder.length ? blockInhalt(b) : undefined}</Rahmen>
        );
      })}

      <div style={{ position: nurReihe ? 'static' : 'fixed', left: 0, right: 0, bottom: 0, zIndex: 40, marginTop: nurReihe ? '12px' : 0, background: nurReihe ? 'transparent' : 'rgba(8,10,20,.96)', borderTop: nurReihe ? 'none' : '1px solid rgba(255,255,255,.08)', backdropFilter: nurReihe ? undefined : 'blur(16px)' }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto', padding: nurReihe ? 0 : '14px 24px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={speichern} disabled={!dirty || speichert} style={{ fontFamily: 'inherit', opacity: !dirty || speichert ? 0.5 : 1 }}>
            {speichert ? 'Speichert …' : nurReihe ? 'Reihenfolge speichern' : 'Speichern'}
          </button>
          <a href={schema.pfad} target="_blank" rel="noopener" style={{ ...knopfStil, textDecoration: 'none' }}>Seite ansehen</a>
          <span style={{ flex: 1, fontSize: '13px', color: meldung.includes('fehl') ? '#ff7a93' : 'var(--cyan)' }}>{meldung || (dirty ? 'Ungespeicherte Änderungen' : '')}</span>
          <button type="button" style={{ ...knopfStil, color: 'var(--muted)' }} onClick={zuruecksetzen}>{nurReihe ? 'Ursprüngliche Reihenfolge' : 'Ursprünglichen Stand wiederherstellen'}</button>
        </div>
      </div>
    </div>
  );
}

// ---------- Tab mit Seitenauswahl ----------

export default function AdminSeiten({ titel, beschreibung, seiten }: { titel: string; beschreibung: string; seiten: { id: string; name: string }[] }) {
  const [seite, setSeite] = useState(seiten[0].id);
  const [dirty, setDirty] = useState(false);
  const wechsel = (id: string) => {
    if (id === seite) return;
    if (dirty && !confirm('Es gibt ungespeicherte Änderungen. Trotzdem wechseln?')) return;
    setDirty(false);
    setSeite(id);
  };
  return (
    <div style={{ paddingBottom: '96px' }}>
      <div style={{ marginBottom: '20px' }}>
        <h1 style={{ fontFamily: 'var(--font-d)', fontSize: '36px', letterSpacing: '.04em', textTransform: 'uppercase' }}>{titel}</h1>
        <p style={{ color: 'var(--dim)', fontSize: '13px', marginTop: '4px', maxWidth: '60em' }}>{beschreibung}</p>
      </div>
      {seiten.length > 1 && (
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '18px' }}>
          {seiten.map((s) => (
            <button key={s.id} type="button" onClick={() => wechsel(s.id)}
              style={{ ...knopfStil, fontSize: '13px', padding: '8px 14px', color: s.id === seite ? '#fff' : 'var(--dim)', background: s.id === seite ? 'rgba(34,211,238,.12)' : 'transparent', borderColor: s.id === seite ? 'rgba(34,211,238,.5)' : 'var(--border)' }}>
              {s.name}
            </button>
          ))}
        </div>
      )}
      <SeitenEditor key={seite} seite={seite} onDirty={setDirty} />
    </div>
  );
}

// Reihenfolge der Abschnitte der Startseite (eingebettet im Tab „Startseite“)
export function StartseitenReihenfolge() {
  return <SeitenEditor seite="home" nurReihe />;
}
