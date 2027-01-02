'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */
// Business-Dashboard: Startseite des Admin-Bereichs. Liest nur (Webseiten-Anfragen, Buchhaltung, Webseiten-Kalender);
// gespeichert werden nur die persönlichen Dashboard-Einstellungen (/api/admin/dashboard).
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import * as DDraw from '@/lib/dashboard-daten.js';

const DD: any = DDraw;

// ===== Typen =====
export type Ziel = { tab?: string; id?: number; filter?: string; buchhaltung?: string; aufgabe?: string; bereich?: string };
export type Aufgabe = { id: string; titel: string; faellig: string; erledigt: boolean; erstellt: string };
export type Groesse = 'klein' | 'gross' | 'breit';
export type Einst = { reihe: string[]; aus: string[]; zu: string[]; reihe2: string[]; aus2: string[]; groesse: Record<string, Groesse>; aufgaben: Aufgabe[]; ziele: Record<string, Record<string, string>>; gelesen: string[] };

// Bausteine des Dashboards (Statistiken wie Herkunft, Quote, Arten und Ziele stehen im Bereich „Statistiken“)
export const ABSCHNITTE: Record<string, { titel: string; gr: Groesse }> = {
  kennzahlen: { titel: 'Kennzahlen', gr: 'breit' },
  heute: { titel: 'Heute', gr: 'breit' },
  aufgaben: { titel: 'Zu erledigen', gr: 'gross' },
  naechster: { titel: 'Nächster Auftritt', gr: 'klein' },
  umsatz: { titel: 'Umsatz', gr: 'gross' },
  kalender: { titel: 'Kalender', gr: 'klein' },
  veranstaltungen: { titel: 'Nächste Veranstaltungen', gr: 'gross' },
  schnell: { titel: 'Schnellaktionen', gr: 'klein' },
  bhuebersicht: { titel: 'Buchhaltung · Als Nächstes', gr: 'breit' },
};
const STANDARD: Pick<Einst, 'reihe2' | 'aus2' | 'groesse'> = { reihe2: Object.keys(ABSCHNITTE), aus2: ['bhuebersicht'], groesse: {} };
const leer: Einst = { reihe: [], aus: [], zu: [], ...STANDARD, aufgaben: [], ziele: {}, gelesen: [] };

// ===== Daten laden =====
export function useDashboard() {
  const [bookings, setBookings] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [D, setD] = useState<any>(null);
  const [buchHinweis, setBuchHinweis] = useState('');
  const [einst, setEinst] = useState<Einst>(leer);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState('');
  const [stand, setStand] = useState(0);

  const lade = useCallback(async () => {
    setFehler('');
    const j = async (url: string) => { const r = await fetch(url, { cache: 'no-store' }); const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || `Fehler ${r.status}`), { status: r.status }); return d; };
    const [b, e, h, s] = await Promise.allSettled([j('/api/admin/bookings'), j('/api/admin/calendar'), j('/api/admin/buchhaltung/daten'), j('/api/admin/dashboard')]);
    if ([b, e, h, s].some(x => x.status === 'rejected' && (x.reason as any)?.status === 401)) { location.href = '/admin/login'; return; }
    if (b.status === 'fulfilled' && Array.isArray(b.value)) setBookings(b.value); else setFehler('Die Buchungsanfragen konnten nicht geladen werden.');
    if (e.status === 'fulfilled' && Array.isArray(e.value)) setEvents(e.value);
    if (h.status === 'fulfilled') {
      const vorb = h.value && h.value.daten ? DD.buchhaltungVorbereiten(h.value.daten) : null;
      setD(vorb); setBuchHinweis(vorb ? '' : 'In der Buchhaltung sind noch keine Daten gespeichert.');
    } else setBuchHinweis(`Buchhaltung nicht erreichbar: ${(h.reason as Error)?.message || 'unbekannter Fehler'}. Zahlen zu Umsatz, Ausgaben und Veranstaltungen fehlen deshalb.`);
    if (s.status === 'fulfilled') { const x = s.value.einstellungen || {}; setEinst({ ...leer, ...x, reihe2: mischReihe(x.reihe2), aus2: Array.isArray(x.aus2) ? x.aus2 : STANDARD.aus2, groesse: x.groesse && typeof x.groesse === 'object' && !Array.isArray(x.groesse) ? x.groesse : {}, zu: Array.isArray(x.zu) ? x.zu : [] }); }
    setStand(Date.now()); setLaedt(false);
  }, []);
  useEffect(() => { lade(); const t = setInterval(lade, 5 * 60_000); return () => clearInterval(t); }, [lade]);

  const speichern = useCallback(async (teil: Partial<Einst>) => {
    setEinst(e => ({ ...e, ...teil }));
    const r = await fetch('/api/admin/dashboard', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(teil) }).catch(() => null);
    if (!r || !r.ok) { setFehler('Die Einstellung konnte nicht gespeichert werden. Bitte nochmals versuchen.'); return false; }
    return true;
  }, []);
  return { bookings, events, D, buchHinweis, einst, laedt, fehler, stand, lade, speichern };
}
// gespeicherte Reihenfolge behalten; neue Bereiche an ihrer Standardstelle einfügen
const mischReihe = (r: unknown) => {
  const a = Array.isArray(r) ? (r as string[]).filter(x => ABSCHNITTE[x]) : [];
  if (!a.length) return Object.keys(ABSCHNITTE);
  const std = Object.keys(ABSCHNITTE);
  for (const id of std) if (!a.includes(id)) { const vor = std.slice(0, std.indexOf(id)).reverse().find(x => a.includes(x)); a.splice(vor ? a.indexOf(vor) + 1 : 0, 0, id); }
  return a;
};

// ===== Kleine Bausteine =====
const I = {
  pfeil: <path d="M5 12h14M13 6l6 6-6 6" />,
  kal: <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M8 2v4M16 2v4M3 10h18" /></>,
  ort: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  uhr: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  stift: <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />,
  auge: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  augeZu: <><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6" /></>,
  griff: <><circle cx="9" cy="6" r="1.3" /><circle cx="15" cy="6" r="1.3" /><circle cx="9" cy="12" r="1.3" /><circle cx="15" cy="12" r="1.3" /><circle cx="9" cy="18" r="1.3" /><circle cx="15" cy="18" r="1.3" /></>,
  hoch: <path d="M12 19V5M6 11l6-6 6 6" />,
  runter: <path d="M12 5v14M6 13l6 6 6-6" />,
  tel: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  euro: <path d="M17 6.5A6.5 6.5 0 0 0 7 9.5v5a6.5 6.5 0 0 0 10 3M4 10.5h9M4 13.5h9" />,
  beleg: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
  sperre: <><circle cx="12" cy="12" r="9" /><path d="M6 6l12 12" /></>,
  aufgabe: <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M8 12l3 3 5-6" /></>,
  web: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
  doku: <><path d="M14 3H6v18h12V7z" /><path d="M14 3v4h4M9 13h6M9 17h6" /></>,
  route: <><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="6" r="2.5" /><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" /></>,
  neu: <><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /><circle cx="12" cy="12" r="4" /></>,
  anfrage: <><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /><path d="M8 9h8M8 13h5" /></>,
  breite: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 12h10M7 12l2-2M7 12l2 2M17 12l-2-2M17 12l-2 2" /></>,
};
export const Ico = ({ n, s = 18 }: { n: keyof typeof I; s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{I[n]}</svg>
);
const Leer = ({ children }: { children: ReactNode }) => <p className="db-leer">{children}</p>;
const Ton = ({ ton, children }: { ton: string; children: ReactNode }) => <span className={`db-ton ${ton}`}>{children}</span>;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ===== Dashboard =====
type Props = { dash: ReturnType<typeof useDashboard>; gehe: (z: Ziel) => void };

// Zeitraum, Jahr und alle Berechnungen – gemeinsam für Dashboard und Statistiken (gleiche Zahlen überall)
function useAuswertung(dash: Props['dash']) {
  const { bookings, D, stand } = dash;
  const [jetzt, setJetzt] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setJetzt(Date.now()), 10_000); return () => clearInterval(t); }, []);
  const W = DD.jetztWien(new Date(jetzt)); const heute: string = W.iso;
  const [jahr, setJahr] = useState(() => +heute.slice(0, 4));
  const [art, setArt] = useState('jahr');
  const Z = useMemo(() => DD.zeitraum(jahr, art, heute), [jahr, art, heute]);
  const jahre = useMemo(() => {
    const ys = new Set<number>([+heute.slice(0, 4), +heute.slice(0, 4) + 1]);
    for (const b of bookings) { const y = +String(b.created_at || '').slice(0, 4); if (y > 2000) ys.add(y); }
    if (D) for (const g of D.gigs) { const y = +String(g.datum || '').slice(0, 4); if (y > 2000) ys.add(y); }
    return [...ys].sort((a, b) => b - a);
  }, [bookings, D, heute]);
  const R = useMemo(() => {
    const B = bookings;
    return {
      kz: DD.kennzahlen(D, B, Z, heute),
      kommend: DD.kommendeVeranstaltungen(D, heute, jetzt),
      anfragen: DD.neueAnfragen(D, B, jetzt),
      auto: DD.autoAufgaben(D, B, heute, jetzt),
      herkunft: DD.herkunft(D, B, Z.von, Z.bis, heute),
      quote: DD.buchungsquote(D, B, Z.von, Z.bis),
      arten: DD.veranstaltungsarten(D, Z.von, Z.bis, heute),
    };
    // jetzt ändert sich alle 10 s – Berechnung dafür nur einmal pro Minute genügt
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookings, D, Z, heute, Math.floor(jetzt / 60_000), stand]);
  const filter = (
    <div className="db-filter">
      <label><span>Jahr</span>
        <select value={jahr} onChange={e => setJahr(+e.target.value)}>{jahre.map(y => <option key={y} value={y}>{y}</option>)}</select>
      </label>
      <label><span>Zeitraum</span>
        <select value={art} onChange={e => setArt(e.target.value)}>
          <option value="jahr">Ganzes Jahr</option>
          {[1, 2, 3, 4].map(q => <option key={q} value={`q${q}`}>{q}. Quartal</option>)}
          {DD.MONATE.map((m: string, i: number) => <option key={m} value={`m${i + 1}`}>{m}</option>)}
        </select>
      </label>
    </div>
  );
  return { jetzt, W, heute, jahr, Z, R, filter };
}

const Hinweise = ({ dash }: { dash: Props['dash'] }) => (<>
  {dash.fehler && <div className="db-hinweis rot" role="alert">{dash.fehler} <button type="button" onClick={dash.lade}>Neu laden</button></div>}
  {dash.buchHinweis && <div className="db-hinweis">{dash.buchHinweis}</div>}
</>);
const Skelett = () => (
  <div className="db" role="status" aria-label="Dashboard wird geladen">
    <div className="st-skel kopf"><i /><i /></div>
    <div className="db-kpis">{[0, 1, 2, 3].map(i => <div key={i} className="st-skel karte"><i /><i /><i /></div>)}</div>
    <div className="db-raster"><div className="st-skel box gross"><i /><i /><i /><i /></div><div className="st-skel box klein"><i /><i /><i /></div></div>
  </div>
);

export default function AdminUebersicht({ dash, gehe }: Props) {
  const { bookings, events, D, einst, laedt, speichern } = dash;
  const { jetzt, W, heute, jahr, Z, R, filter } = useAuswertung(dash);
  const [anpassen, setAnpassen] = useState(false);

  const eigeneOffen = einst.aufgaben.filter(a => !a.erledigt);
  const gruss: string = DD.begruessung(W.stunde);
  const zusammenfassung = (() => {
    const t: string[] = [];
    const na = R.anfragen.length, faellig = eigeneOffen.filter(a => a.faellig && a.faellig <= heute).length;
    if (na) t.push(`${na} ${na === 1 ? 'Anfrage wartet' : 'Anfragen warten'} auf Antwort`);
    if (R.kz.offeneRechnungen.ueberfaellig) t.push(`${R.kz.offeneRechnungen.ueberfaellig} ${R.kz.offeneRechnungen.ueberfaellig === 1 ? 'Zahlung ist' : 'Zahlungen sind'} überfällig`);
    if (faellig) t.push(`${faellig} eigene ${faellig === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} fällig`);
    if (R.kommend[0]) t.push(R.kommend[0].tage === 0 ? 'heute hast du einen Auftritt' : `nächster Auftritt in ${R.kommend[0].tage} ${R.kommend[0].tage === 1 ? 'Tag' : 'Tagen'}`);
    if (!t.length) return 'Alles erledigt, keine dringenden Aufgaben.';
    const s = t.join(', ') + '.'; return s[0].toUpperCase() + s.slice(1);
  })();

  const reihe = einst.reihe2, aus = einst.aus2;
  const gr = (id: string): Groesse => einst.groesse[id] || ABSCHNITTE[id].gr;
  const schalteAus = (id: string) => speichern({ aus2: aus.includes(id) ? aus.filter(x => x !== id) : [...aus, id] });
  const schalteZu = (id: string) => speichern({ zu: einst.zu.includes(id) ? einst.zu.filter(x => x !== id) : [...einst.zu, id] });
  const groesser = (id: string) => { const f: Groesse[] = ['klein', 'gross', 'breit']; speichern({ groesse: { ...einst.groesse, [id]: f[(f.indexOf(gr(id)) + 1) % 3] } }); };
  const verschiebe = (id: string, nach: number) => { const r = reihe.filter(x => x !== id); r.splice(Math.max(0, Math.min(r.length, nach)), 0, id); speichern({ reihe2: r }); };
  const ziehId = useRef<string | null>(null);
  const heuteGig = R.kommend[0] && R.kommend[0].tage === 0;

  const inhalt: Record<string, () => ReactNode> = {
    kennzahlen: () => <KpiLeiste R={R} Z={Z} gehe={gehe} hatBuch={!!D} />,
    heute: () => <BhAnsicht name="heute" />,
    naechster: () => <NaechsterAuftritt v={R.kommend[0]} jetzt={jetzt} hatBuch={!!D} D={D} />,
    aufgaben: () => <Aufgaben auto={R.auto} einst={einst} speichern={speichern} gehe={gehe} heute={heute} kompakt />,
    umsatz: () => <Umsatz D={D} jahr={jahr} heute={heute} />,
    veranstaltungen: () => <Veranstaltungen liste={R.kommend.slice(0, 5)} hatBuch={!!D} gehe={gehe} />,
    kalender: () => <Kalender D={D} B={bookings} E={events} heute={heute} gehe={gehe} />,
    schnell: () => <Schnell gehe={gehe} />,
    bhuebersicht: () => <BhAnsicht name="start" />,
  };

  if (laedt) return <Skelett />;

  return (
    <div className="db">
      <section className="db-kopf">
        <div>
          <h1>{gruss}, Raphael!</h1>
          <p className="db-datum">{DD.datumLang(heute)}</p>
          <p className="db-summe">{zusammenfassung}</p>
        </div>
        <div className="db-kopf-r">
          {filter}
          <button type="button" className={`btn ${anpassen ? 'btn-primary' : 'btn-ghost'} db-anp`} onClick={() => setAnpassen(!anpassen)} aria-pressed={anpassen}>{anpassen ? 'Fertig' : 'Dashboard anpassen'}</button>
        </div>
      </section>

      <Hinweise dash={dash} />
      {anpassen && (
        <div className="db-hinweis blau">
          Bausteine ziehen oder mit den Pfeilen verschieben, mit dem Auge ein- und ausblenden, mit dem Rahmen-Symbol die Breite ändern. Alles wird sofort gespeichert.
          <button type="button" onClick={() => speichern({ ...STANDARD })}>Auf Standard zurücksetzen</button>
        </div>
      )}

      <div className="db-raster">
        {reihe.map((id, i) => {
          const a = ABSCHNITTE[id]; if (!a) return null;
          const weg = aus.includes(id);
          if (weg && !anpassen) return null;
          if (id === 'heute' && !heuteGig && !anpassen) return null; // „Heute“ nur an Tagen mit Auftritt
          const zu = einst.zu.includes(id) && !anpassen;
          const ohneRahmen = id === 'kennzahlen' && !anpassen;
          return (
            <section key={id} id={`db-${id}`} className={`db-box g-${gr(id)}${weg ? ' aus' : ''}${anpassen ? ' anp' : ''}${ohneRahmen ? ' nackt' : ''}`}
              draggable={anpassen} onDragStart={e => { ziehId.current = id; e.dataTransfer.effectAllowed = 'move'; }}
              onDragOver={e => { if (anpassen) e.preventDefault(); }}
              onDrop={e => { e.preventDefault(); if (ziehId.current && ziehId.current !== id) verschiebe(ziehId.current, reihe.filter(x => x !== ziehId.current).indexOf(id)); ziehId.current = null; }}>
              {!ohneRahmen && <header className="db-box-kopf">
                {anpassen && <span className="db-griff" title="Ziehen zum Verschieben"><Ico n="griff" /></span>}
                <h2>{id === 'kennzahlen' ? `Kennzahlen · ${Z.name}` : id === 'umsatz' ? `Umsatz ${jahr}` : a.titel}{id === 'heute' && !heuteGig ? ' (nur an Tagen mit Auftritt)' : ''}</h2>
                {anpassen ? (
                  <div className="db-werkz">
                    <button type="button" onClick={() => verschiebe(id, i - 1)} disabled={i === 0} aria-label={`${a.titel} nach vorne`}><Ico n="hoch" s={16} /></button>
                    <button type="button" onClick={() => verschiebe(id, i + 1)} disabled={i === reihe.length - 1} aria-label={`${a.titel} nach hinten`}><Ico n="runter" s={16} /></button>
                    <button type="button" onClick={() => groesser(id)} aria-label={`Breite von ${a.titel} ändern (jetzt ${gr(id) === 'breit' ? 'ganze Breite' : gr(id) === 'gross' ? 'breit' : 'schmal'})`} title="Breite ändern"><Ico n="breite" s={16} /></button>
                    <button type="button" onClick={() => schalteAus(id)} aria-label={weg ? `${a.titel} einblenden` : `${a.titel} ausblenden`}><Ico n={weg ? 'augeZu' : 'auge'} s={16} /></button>
                  </div>
                ) : (
                  <button type="button" className="db-zu" onClick={() => schalteZu(id)} aria-expanded={!zu} aria-label={zu ? `${a.titel} aufklappen` : `${a.titel} zuklappen`}><Ico n={zu ? 'runter' : 'hoch'} s={16} /></button>
                )}
              </header>}
              {!zu && !weg && <div className="db-box-inhalt">{inhalt[id]()}</div>}
              {weg && <p className="db-leer">Ausgeblendet</p>}
            </section>
          );
        })}
      </div>
      <p className="db-fuss">Alle Zahlen kommen aus den Anfragen, der Buchhaltung und dem Kalender und werden alle 5 Minuten aktualisiert. Ausführliche Auswertungen findest du unter Statistiken.</p>
    </div>
  );
}

// ===== Eigene Seite „Aufgaben und Erinnerungen“ =====
export function AufgabenSeite({ dash, gehe }: Props) {
  const { heute, R } = useAuswertung(dash);
  if (dash.laedt) return <Skelett />;
  return (
    <div className="db st-seite">
      <section className="db-kopf"><div><h1>Aufgaben und Erinnerungen</h1><p className="db-summe">Automatisch erkannte Aufgaben aus Anfragen und Buchhaltung, dazu deine eigenen Aufgaben.</p></div></section>
      <Hinweise dash={dash} />
      <section className="db-box"><Aufgaben auto={R.auto} einst={dash.einst} speichern={dash.speichern} gehe={gehe} heute={heute} /></section>
    </div>
  );
}

// ===== Eigene Seite „Statistiken“ (ausführliche Auswertungen, vom Dashboard hierher verschoben) =====
export function StatistikSeite({ dash, gehe }: Props) {
  const { D, bookings, einst, speichern } = dash;
  const { heute, jahr, Z, R, filter } = useAuswertung(dash);
  if (dash.laedt) return <Skelett />;
  const Box = ({ id, titel, children }: { id: string; titel: string; children: ReactNode }) => (
    <section className="db-box g-breit" id={id}><header className="db-box-kopf"><h2>{titel}</h2></header>{children}</section>
  );
  return (
    <div className="db st-seite">
      <section className="db-kopf">
        <div><h1>Statistiken</h1><p className="db-summe">{Z.name} · alle Werte aus den echten Daten, nach derselben Rechnung wie im Dashboard.</p></div>
        <div className="db-kopf-r">{filter}</div>
      </section>
      <Hinweise dash={dash} />
      <div className="db-raster">
        <Box id="st-kennzahlen" titel={`Kennzahlen · ${Z.name}`}><Kennzahlen kz={R.kz} Z={Z} gehe={gehe} hatBuch={!!D} /></Box>
        <Box id="st-umsatz" titel={`Umsatz, Einnahmen und Gewinn ${jahr}`}><Umsatz D={D} jahr={jahr} heute={heute} /></Box>
        <section className="db-box g-gross" id="st-quote"><header className="db-box-kopf"><h2>Buchungsquote</h2></header><Quote q={R.quote} /></section>
        <section className="db-box g-klein" id="st-arten"><header className="db-box-kopf"><h2>Veranstaltungsarten</h2></header><Arten a={R.arten} hatBuch={!!D} /></section>
        <Box id="st-herkunft" titel="Kundenherkunft"><Herkunft h={R.herkunft} Z={Z} /></Box>
        <Box id="st-ziele" titel={`Jahresziele ${jahr}`}><Ziele D={D} B={bookings} einst={einst} speichern={speichern} jahr={jahr} heute={heute} /></Box>
      </div>
    </div>
  );
}

// ===== Dashboard: vier zentrale Kennzahlen =====
function KpiLeiste({ R, Z, gehe, hatBuch }: { R: any; Z: any; gehe: (z: Ziel) => void; hatBuch: boolean }) {
  const a = R.kz.akt, v = R.kz.veraenderung, o = R.kz.offeneRechnungen, nb = !hatBuch;
  const K: { l: string; n: keyof typeof I; w: string; sub: string; p?: number | null; ziel: Ziel; fehlt?: boolean; ton?: string }[] = [
    { l: 'Offene Anfragen', n: 'anfrage', w: String(R.anfragen.length), sub: R.anfragen.length === 1 ? 'wartet auf deine Antwort' : 'warten auf deine Antwort', ziel: { tab: 'bookings', filter: 'new' }, ton: R.anfragen.some((x: any) => x.stunden > 24) ? 'warn' : '' },
    { l: 'Bestätigte Veranstaltungen', n: 'kal', w: String(a.bestaetigt), sub: `gebucht · ${Z.name}`, p: v.bestaetigt, ziel: { buchhaltung: '?aktion=kommend' }, fehlt: nb },
    { l: 'Umsatz', n: 'euro', w: DD.euro(a.umsatz), sub: `vereinbart · ${DD.euro(a.erhalten)} erhalten`, p: v.umsatz, ziel: { tab: 'statistik' }, fehlt: nb },
    { l: 'Offene Forderungen', n: 'beleg', w: DD.euro(o.summe), sub: o.ueberfaellig ? `${DD.euro(o.ueberSumme)} überfällig · ${o.anzahl} offen` : `${o.anzahl} ${o.anzahl === 1 ? 'Rechnung' : 'Rechnungen'} offen · nichts überfällig`, ziel: { buchhaltung: '?aktion=offen' }, fehlt: nb, ton: o.ueberfaellig ? 'rot' : '' },
  ];
  return (
    <div className="db-kpis">
      {K.map(k => (
        <button type="button" key={k.l} className={`db-kpi ${k.ton || ''}`} onClick={() => gehe(k.ziel)}>
          <span className="db-kpi-k"><span className="db-kpi-ic"><Ico n={k.n} s={17} /></span>{k.l}</span>
          <b>{k.fehlt ? '–' : k.w}</b>
          <small>{k.fehlt ? 'Buchhaltung nicht verfügbar' : k.sub}</small>
          {!k.fehlt && k.p != null && <Veraenderung p={k.p} />}
        </button>
      ))}
    </div>
  );
}

// ===== 2. Kennzahlen =====
function Veraenderung({ p, gutWennHoeher = true }: { p: number | null; gutWennHoeher?: boolean }) {
  if (p === null || p === undefined) return null;
  const gut = p === 0 ? null : (p > 0) === gutWennHoeher;
  return <small className={`db-vj ${gut === null ? 'neutral' : gut ? 'gut' : 'schlecht'}`}>{p > 0 ? '▲' : p < 0 ? '▼' : '■'} {Math.abs(p)} % zum Vorjahr</small>;
}
function Kennzahlen({ kz, Z, gehe, hatBuch }: { kz: any; Z: any; gehe: (z: Ziel) => void; hatBuch: boolean }) {
  const a = kz.akt, v = kz.veraenderung, o = kz.offeneRechnungen, nb = !hatBuch;
  const K: { l: string; w: string; sub?: string; p?: number | null; gut?: boolean; ziel: Ziel; fehlt?: boolean }[] = [
    { l: 'Neue Buchungsanfragen', w: String(a.anfragen), sub: `${a.anfragenOffen} noch unbeantwortet`, p: v.anfragen, ziel: { tab: 'bookings', filter: 'new' } },
    { l: 'Bestätigte Veranstaltungen', w: String(a.bestaetigt), sub: 'gebucht, im Zeitraum', p: v.bestaetigt, ziel: { buchhaltung: '?aktion=kommend' }, fehlt: nb },
    { l: 'Umsatz', w: DD.euro(a.umsatz), sub: `vereinbart · ${DD.euro(a.erhalten)} bereits erhalten`, p: v.umsatz, ziel: { buchhaltung: 'auswertung' }, fehlt: nb },
    { l: 'Offene Rechnungen', w: DD.euro(o.summe), sub: `${o.anzahl} ${o.anzahl === 1 ? 'Rechnung' : 'Rechnungen'}${o.ueberfaellig ? ` · ${o.ueberfaellig} überfällig` : ''} · aktueller Stand`, ziel: { buchhaltung: '?aktion=offen' }, fehlt: nb },
    { l: 'Abgeschlossene Veranstaltungen', w: String(a.abgeschlossen), sub: 'bereits gespielt', p: v.abgeschlossen, ziel: { buchhaltung: '?aktion=vergangen' }, fehlt: nb },
    { l: 'Durchschnittliche Gage', w: a.gagenAnzahl ? DD.euro(a.gageSchnitt) : '–', sub: a.gagenAnzahl ? `aus ${a.gagenAnzahl} ${a.gagenAnzahl === 1 ? 'Veranstaltung' : 'Veranstaltungen'}` : 'noch keine Veranstaltung', p: v.gageSchnitt, ziel: { buchhaltung: 'kennzahlen' }, fehlt: nb },
    { l: 'Gesamtausgaben', w: DD.euro(a.ausgaben), sub: 'bezahlt im Zeitraum', p: v.ausgaben, gut: false, ziel: { buchhaltung: 'belege' }, fehlt: nb },
    { l: 'Gewinn', w: DD.euro(a.gewinn), sub: 'Einnahmen minus Ausgaben, vor Steuern', p: v.gewinn, ziel: { buchhaltung: 'auswertung' }, fehlt: nb },
  ];
  return (
    <>
      <div className="db-stats">
        {K.map(k => (
          <button type="button" key={k.l} className="db-stat" onClick={() => gehe(k.ziel)}>
            <span className="db-stat-l">{k.l}</span>
            <b className={k.w.length > 9 ? 'lang' : ''}>{k.fehlt ? '–' : k.w}</b>
            <small className="db-stat-sub">{k.fehlt ? 'Buchhaltung nicht verfügbar' : k.sub}</small>
            {!k.fehlt && k.p !== undefined && <Veraenderung p={k.p} gutWennHoeher={k.gut !== false} />}
          </button>
        ))}
      </div>
      <p className="db-klein">Vergleich mit {DD.datum(Z.vj.von)} – {DD.datum(Z.vj.bis)}{Z.laeuft ? ' (beide Zeiträume bis zum heutigen Tag)' : ''}. Umsatz nach Veranstaltungsdatum, Einnahmen und Ausgaben nach Zahlungsdatum. Anzahlungen sind im Umsatz enthalten und werden nicht doppelt gezählt.</p>
    </>
  );
}

// ===== 3. Nächster Auftritt =====
function NaechsterAuftritt({ v, jetzt, hatBuch, D }: { v: any; jetzt: number; hatBuch: boolean; D: any }) {
  if (!hatBuch) return <Leer>Ohne Buchhaltungsdaten gibt es keine bestätigten Veranstaltungen.</Leer>;
  if (!v) return <Leer>Keine bestätigte Veranstaltung geplant.</Leer>;
  const ms = Math.max(0, v.start - jetzt), laeuft = v.start <= jetzt;
  const t = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
  const tel = String(v.telefon || '').replace(/[^\d+]/g, ''), wa = tel.replace(/^\+/, '').replace(/^0/, '43');
  return (
    <div className="db-next">
      <div className="db-count" aria-label={laeuft ? 'Die Veranstaltung läuft gerade' : `Noch ${t} Tage, ${h} Stunden und ${m} Minuten`}>
        {laeuft ? <div className="db-live">Läuft gerade</div> : <>
          <div><b>{t}</b><span>Tage</span></div><div><b>{h}</b><span>Stunden</span></div><div><b>{m}</b><span>Minuten</span></div>
        </>}
      </div>
      <h3>{v.titel}</h3>
      <dl className="db-dl">
        <div><dt>Art</dt><dd>{v.art}</dd></div>
        <div><dt>Datum</dt><dd>{DD.datum(v.datum)}{v.beginn ? `, ${v.beginn}${v.ende ? '–' + v.ende : ''} Uhr` : ''}</dd></div>
        <div><dt>Ort</dt><dd>{v.ort || <span className="db-fehlt">nicht eingetragen</span>}</dd></div>
        <div><dt>Kunde</dt><dd>{v.kunde}</dd></div>
        <div><dt>Gage</dt><dd>{DD.euro(v.gage, true)}</dd></div>
        <div><dt>Anzahlung</dt><dd><Ton ton={v.anzahlung.ton}>{v.anzahlung.text}</Ton></dd></div>
        <div><dt>Zahlung</dt><dd><Ton ton={v.zahlung.ton}>{v.zahlung.text}</Ton></dd></div>
      </dl>
      <Vorbereitung D={D} id={v.id} />
      <div className="db-knoepfe">
        <a className="btn btn-primary" href={`#gig-${v.id}`}>Gig-Mappe öffnen</a>
        {v.adresse ? <a className="btn btn-ghost" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(v.adresse)}`} target="_blank" rel="noopener"><Ico n="route" s={16} />Route öffnen</a>
          : <span className="btn btn-ghost db-aus" title="Kein Ort eingetragen"><Ico n="route" s={16} />Route öffnen</span>}
        {tel || v.email ? (
          <details className="db-menu">
            <summary className="btn btn-ghost"><Ico n="tel" s={16} />Kunden kontaktieren</summary>
            <div className="db-menu-in">
              {tel && <a href={`tel:${tel}`}><Ico n="tel" s={16} />Anrufen</a>}
              {tel && <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener"><Ico n="mail" s={16} />WhatsApp</a>}
              {v.email && <a href={`mailto:${v.email}`}><Ico n="mail" s={16} />E-Mail</a>}
            </div>
          </details>
        ) : <span className="btn btn-ghost db-aus" title="Keine Kontaktdaten eingetragen"><Ico n="tel" s={16} />Kunden kontaktieren</span>}
      </div>
    </div>
  );
}

// Vorbereitungsstand: nur Punkte, die in der Buchhaltung eindeutig erfasst sind
function Vorbereitung({ D, id }: { D: any; id: string }) {
  const v = DD.vorbereitung(D, id);
  if (!v) return null;
  return (
    <div className="db-vorb">
      <div className="db-vorb-k"><b>Vorbereitung</b><span>{v.prozent} %</span></div>
      <div className="db-bar" role="progressbar" aria-valuenow={v.prozent} aria-valuemin={0} aria-valuemax={100} aria-label="Vorbereitung"><i style={{ width: `${v.prozent}%` }} /></div>
      <ul>{v.punkte.map((p: any) => <li key={p.l} className={p.ok ? 'ok' : ''}><Ico n={p.ok ? 'check' : 'x'} s={14} />{p.l}</li>)}</ul>
    </div>
  );
}

// ===== 4. Umsatzentwicklung =====
function Umsatz({ D, jahr, heute }: { D: any; jahr: number; heute: string }) {
  const [modus, setModus] = useState<'monat' | 'quartal' | 'jahr'>('monat');
  const [tip, setTip] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [breite, setBreite] = useState(800);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(e => setBreite(Math.max(300, e[0].contentRect.width))); ro.observe(el); return () => ro.disconnect(); }, []);
  const V = useMemo(() => DD.umsatzVerlauf(D, jahr, heute), [D, jahr, heute]);
  const daten = useMemo(() => {
    if (modus === 'jahr') return DD.jahresVerlauf(D, jahr).map((x: any, i: number, l: any[]) => ({ name: String(x.jahr), ein: x.ein, aus: x.aus, gewinn: x.gewinn, zukunft: x.jahr === jahr ? V.mon.reduce((s: number, m: any) => s + m.zukunft, 0) : 0, vj: i ? l[i - 1].ein : null }));
    if (modus === 'quartal') return [0, 1, 2, 3].map(q => { const M = V.mon.slice(q * 3, q * 3 + 3), s = (k: string) => M.reduce((a: number, m: any) => a + m[k], 0); return { name: `Q${q + 1}`, ein: s('ein'), aus: s('aus'), gewinn: s('gewinn'), zukunft: s('zukunft'), vj: s('vjEin') }; });
    return V.mon.map((m: any, i: number) => ({ name: DD.MON_K[i], ein: m.ein, aus: m.aus, gewinn: m.gewinn, zukunft: m.zukunft, vj: m.vjEin }));
  }, [modus, V, D, jahr]);
  const H = 240, pl = 56, pr = 10, pt = 14, pb = 28, w = breite, ih = H - pt - pb, iw = w - pl - pr;
  const maxV = Math.max(1, ...daten.map((d: any) => Math.max(d.ein + d.zukunft, d.aus, d.vj || 0, d.gewinn)));
  const minV = Math.min(0, ...daten.map((d: any) => d.gewinn));
  const sk = (v: number) => pt + ih - (v - minV) / (maxV - minV) * ih;
  const gw = iw / daten.length, bw = Math.max(4, Math.min(22, gw * 0.3));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => minV + (maxV - minV) * f);
  const alleNull = daten.every((d: any) => !d.ein && !d.aus && !d.zukunft && !d.vj);
  const punkte = (k: string) => daten.map((d: any, i: number) => (d[k] === null ? null : `${pl + gw * i + gw / 2},${sk(d[k])}`)).filter(Boolean).join(' ');
  const summe = (k: string) => daten.reduce((s: number, d: any) => s + (d[k] || 0), 0);
  return (
    <div>
      <div className="db-zeile">
        <div className="db-seg" role="group" aria-label="Darstellung">
          {(['monat', 'quartal', 'jahr'] as const).map(m => <button key={m} type="button" aria-pressed={modus === m} onClick={() => { setModus(m); setTip(null); }}>{m === 'monat' ? 'Monat' : m === 'quartal' ? 'Quartal' : 'Jahr'}</button>)}
        </div>
        <div className="db-legende">
          <span><i className="l-ein" />Einnahmen erhalten</span><span><i className="l-zuk" />vereinbart, noch offen</span><span><i className="l-aus" />Ausgaben</span><span><i className="l-gew" />Gewinn</span><span><i className="l-vj" />{modus === 'jahr' ? 'Einnahmen Vorjahr' : `Einnahmen ${jahr - 1}`}</span>
        </div>
      </div>
      {!D ? <Leer>Ohne Buchhaltungsdaten kann keine Umsatzentwicklung angezeigt werden.</Leer> : (
        <div className="db-chart" ref={box} onMouseLeave={() => setTip(null)}>
          {alleNull && <p className="db-chart-leer">Für {modus === 'jahr' ? 'diese Jahre' : jahr} sind noch keine Zahlungen erfasst.</p>}
          <svg width={w} height={H} role="img" aria-label={`Umsatzentwicklung ${jahr}`}>
            <defs>
              <linearGradient id="dbEin" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#2563eb" /><stop offset="1" stopColor="#22d3ee" /></linearGradient>
            </defs>
            {ticks.map((t, i) => <g key={i}><line x1={pl} x2={w - pr} y1={sk(t)} y2={sk(t)} stroke="rgba(255,255,255,.07)" /><text x={pl - 8} y={sk(t) + 4} textAnchor="end" className="db-ax">{DD.euro(t).replace(/\s?€|€\s?/g, '')}</text></g>)}
            {minV < 0 && <line x1={pl} x2={w - pr} y1={sk(0)} y2={sk(0)} stroke="rgba(255,255,255,.25)" />}
            {daten.map((d: any, i: number) => {
              const x = pl + gw * i + gw / 2;
              return (
                <g key={d.name}>
                  <rect x={x - bw - 1} y={sk(d.ein)} width={bw} height={Math.max(0, sk(minV < 0 ? 0 : minV) - sk(d.ein))} rx="3" fill="url(#dbEin)" />
                  {d.zukunft > 0 && <rect x={x - bw - 1} y={sk(d.ein + d.zukunft)} width={bw} height={Math.max(0, sk(d.ein) - sk(d.ein + d.zukunft))} rx="3" fill="rgba(34,211,238,.12)" stroke="rgba(34,211,238,.7)" strokeDasharray="3 2" />}
                  <rect x={x + 1} y={sk(d.aus)} width={bw} height={Math.max(0, sk(minV < 0 ? 0 : minV) - sk(d.aus))} rx="3" fill="#7857ff" opacity=".75" />
                  <text x={x} y={H - 8} textAnchor="middle" className="db-ax">{modus === 'monat' && gw < 34 ? d.name.slice(0, 1) : d.name}</text>
                  <rect x={pl + gw * i} y={pt} width={gw} height={ih} fill="transparent" onMouseEnter={() => setTip(i)} onClick={() => setTip(i)} />
                </g>
              );
            })}
            <polyline points={punkte('vj')} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1.5" strokeDasharray="4 4" />
            <polyline points={punkte('gewinn')} fill="none" stroke="#fff" strokeWidth="2" />
            {daten.map((d: any, i: number) => <circle key={i} cx={pl + gw * i + gw / 2} cy={sk(d.gewinn)} r={tip === i ? 4.5 : 2.5} fill="#fff" />)}
          </svg>
          {tip !== null && daten[tip] && (
            <div className="db-tip" style={{ left: Math.min(w - 210, Math.max(0, pl + gw * tip + gw / 2 - 100)) }}>
              <b>{daten[tip].name}{modus !== 'jahr' ? ` ${jahr}` : ''}</b>
              <span>Einnahmen erhalten <em>{DD.euro(daten[tip].ein, true)}</em></span>
              {daten[tip].zukunft > 0 && <span>Vereinbart, noch offen <em>{DD.euro(daten[tip].zukunft, true)}</em></span>}
              <span>Ausgaben <em>{DD.euro(daten[tip].aus, true)}</em></span>
              <span>Gewinn <em>{DD.euro(daten[tip].gewinn, true)}</em></span>
              {daten[tip].vj !== null && <span>Einnahmen Vorjahr <em>{DD.euro(daten[tip].vj, true)}</em></span>}
            </div>
          )}
        </div>
      )}
      {D && <div className="db-mini">
        <div><span>Einnahmen erhalten</span><b>{DD.euro(summe('ein'))}</b></div>
        <div><span>Noch offen vereinbart</span><b>{DD.euro(summe('zukunft'))}</b></div>
        <div><span>Ausgaben</span><b>{DD.euro(summe('aus'))}</b></div>
        <div><span>Gewinn</span><b>{DD.euro(summe('gewinn'))}</b></div>
        {V.ueberfaellig > 0 && <div><span>Überfällig (nicht im Diagramm)</span><b className="rot">{DD.euro(V.ueberfaellig)}</b></div>}
      </div>}
    </div>
  );
}

// ===== 5. Nächste Veranstaltungen =====
function Veranstaltungen({ liste, hatBuch, gehe }: { liste: any[]; hatBuch: boolean; gehe: (z: Ziel) => void }) {
  if (!hatBuch) return <Leer>Ohne Buchhaltungsdaten gibt es keine bestätigten Veranstaltungen.</Leer>;
  return (
    <>
      {liste.length ? <ul className="db-liste">
        {liste.map(v => (
          <li key={v.id}><a href={`#gig-${v.id}`} className="db-zeile-link">
            <span className="db-dt"><b>{v.datum.slice(8, 10)}</b>{DD.MON_K[+v.datum.slice(5, 7) - 1]}</span>
            <span className="db-li-t"><b>{v.art} · {v.kunde}</b><small>{v.ort || 'Ort offen'} · {DD.euro(v.gage)}</small><Ton ton={v.zahlung.ton}>{v.zahlung.text}</Ton></span>
            <span className="db-tage">{v.tage === 0 ? 'heute' : v.tage === 1 ? 'morgen' : `in ${v.tage} Tagen`}</span>
          </a></li>
        ))}
      </ul> : <Leer>Keine bestätigten Veranstaltungen geplant.</Leer>}
      <a className="btn btn-ghost db-mehr" href="#gigs" onClick={e => { e.preventDefault(); gehe({ buchhaltung: '?aktion=kommend' }); }}>Alle Veranstaltungen anzeigen <Ico n="pfeil" s={16} /></a>
    </>
  );
}

// ===== 7. Aufgaben =====
function Aufgaben({ auto, einst, speichern, gehe, heute, kompakt = false }: { auto: any[]; einst: Einst; speichern: (t: Partial<Einst>) => Promise<boolean>; gehe: (z: Ziel) => void; heute: string; kompakt?: boolean }) {
  const [titel, setTitel] = useState(''); const [faellig, setFaellig] = useState('');
  const [edit, setEdit] = useState<string | null>(null); const [et, setEt] = useState(''); const [ef, setEf] = useState('');
  const [alleAuto, setAlleAuto] = useState(false); const [erledigteZeigen, setErledigteZeigen] = useState(false);
  const A = einst.aufgaben;
  const setze = (l: Aufgabe[]) => speichern({ aufgaben: l });
  const neu = (e: FormEvent) => { e.preventDefault(); const t = titel.trim(); if (!t) return; setze([...A, { id: uid(), titel: t.slice(0, 200), faellig, erledigt: false, erstellt: heute }]); setTitel(''); setFaellig(''); };
  const offen = A.filter(a => !a.erledigt).sort((a, b) => (a.faellig || '9999').localeCompare(b.faellig || '9999'));
  const fertig = A.filter(a => a.erledigt);
  const zeige = alleAuto ? auto : auto.slice(0, kompakt ? 5 : 8);
  const gruppen: Record<string, number> = {};
  for (const a of auto) gruppen[a.gruppe] = (gruppen[a.gruppe] || 0) + 1;
  return (
    <div id="db-aufgabenliste">
      {!kompakt && Object.keys(gruppen).length > 0 && <div className="db-chips">{Object.entries(gruppen).map(([g, n]) => <span key={g} className="db-chip">{g} <b>{n}</b></span>)}</div>}
      {zeige.length ? <ul className="db-liste">
        {zeige.map((a: any, i: number) => (
          <li key={i}><button type="button" className="db-zeile-link" onClick={() => gehe(a.ziel)}>
            <span className={`db-prio ${a.prio}`} title={`Priorität ${a.prio}`} />
            <span className="db-li-t"><b>{a.gruppe}: {a.titel}</b><small>{a.text}</small></span>
            <Ico n="pfeil" s={16} />
          </button></li>
        ))}
      </ul> : <Leer>Keine automatisch erkannten Aufgaben.</Leer>}
      {auto.length > zeige.length && !alleAuto && <button type="button" className="db-link" onClick={() => setAlleAuto(true)}>Alle {auto.length} anzeigen</button>}
      {alleAuto && <button type="button" className="db-link" onClick={() => setAlleAuto(false)}>Weniger anzeigen</button>}

      <h3 className="db-h3">Eigene Aufgaben</h3>
      <form className="db-neu" onSubmit={neu}>
        <input aria-label="Neue Aufgabe" placeholder="Neue Aufgabe …" value={titel} onChange={e => setTitel(e.target.value)} maxLength={200} />
        <input aria-label="Fällig am" type="date" value={faellig} onChange={e => setFaellig(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={!titel.trim()}><Ico n="plus" s={16} />Hinzufügen</button>
      </form>
      {offen.length ? <ul className="db-liste">
        {offen.map(a => edit === a.id ? (
          <li key={a.id}><form className="db-neu" onSubmit={e => { e.preventDefault(); if (!et.trim()) return; setze(A.map(x => x.id === a.id ? { ...x, titel: et.trim().slice(0, 200), faellig: ef } : x)); setEdit(null); }}>
            <input aria-label="Aufgabe" value={et} onChange={e => setEt(e.target.value)} autoFocus maxLength={200} />
            <input aria-label="Fällig am" type="date" value={ef} onChange={e => setEf(e.target.value)} />
            <button type="submit" className="btn btn-primary">Speichern</button>
            <button type="button" className="btn btn-ghost" onClick={() => setEdit(null)}>Abbrechen</button>
          </form></li>
        ) : (
          <li key={a.id} className="db-auf">
            <input type="checkbox" aria-label={`${a.titel} erledigt`} checked={false} onChange={() => setze(A.map(x => x.id === a.id ? { ...x, erledigt: true } : x))} />
            <span className="db-li-t"><b>{a.titel}</b>{a.faellig && <small className={a.faellig < heute ? 'rot' : a.faellig === heute ? 'gelb' : ''}>{a.faellig < heute ? 'überfällig seit' : 'fällig am'} {DD.datum(a.faellig)}</small>}</span>
            <button type="button" className="db-ib" aria-label={`${a.titel} bearbeiten`} onClick={() => { setEdit(a.id); setEt(a.titel); setEf(a.faellig); }}><Ico n="stift" s={16} /></button>
            <button type="button" className="db-ib rot" aria-label={`${a.titel} löschen`} onClick={() => { if (confirm(`Aufgabe „${a.titel}“ löschen?`)) setze(A.filter(x => x.id !== a.id)); }}><Ico n="x" s={16} /></button>
          </li>
        ))}
      </ul> : <Leer>Keine eigenen Aufgaben offen.</Leer>}
      {fertig.length > 0 && <>
        <button type="button" className="db-link" onClick={() => setErledigteZeigen(!erledigteZeigen)}>{erledigteZeigen ? 'Erledigte ausblenden' : `${fertig.length} erledigte anzeigen`}</button>
        {erledigteZeigen && <ul className="db-liste">{fertig.map(a => (
          <li key={a.id} className="db-auf erl">
            <input type="checkbox" aria-label={`${a.titel} wieder offen`} checked onChange={() => setze(A.map(x => x.id === a.id ? { ...x, erledigt: false } : x))} />
            <span className="db-li-t"><b>{a.titel}</b></span>
            <button type="button" className="db-ib rot" aria-label={`${a.titel} löschen`} onClick={() => setze(A.filter(x => x.id !== a.id))}><Ico n="x" s={16} /></button>
          </li>))}</ul>}
      </>}
    </div>
  );
}

// ===== 8. Jahresziele =====
const ZIELE: { k: string; l: string; geld?: boolean; hinweis?: string }[] = [
  { k: 'umsatz', l: 'Umsatz', geld: true }, { k: 'gewinn', l: 'Gewinn', geld: true, hinweis: 'Einnahmen minus Ausgaben' },
  { k: 'auftritte', l: 'Auftritte' }, { k: 'hochzeiten', l: 'Hochzeiten' }, { k: 'anfragen', l: 'Buchungsanfragen' },
  { k: 'bewertungen', l: 'Google-Bewertungen', hinweis: 'aktuellen Stand selbst eintragen' },
];
function Ziele({ D, B, einst, speichern, jahr, heute }: { D: any; B: any[]; einst: Einst; speichern: (t: Partial<Einst>) => Promise<boolean>; jahr: number; heute: string }) {
  const gespeichert = einst.ziele[jahr] || {};
  const vorlage = (D && D.settings && D.settings.kennzahlen && D.settings.kennzahlen.ziele && D.settings.kennzahlen.ziele[jahr]) || {};
  const Zi: Record<string, string> = { umsatz: vorlage.umsatz ? String(vorlage.umsatz) : '', auftritte: vorlage.gigs ? String(vorlage.gigs) : '', ...gespeichert };
  const [edit, setEdit] = useState(false); const [f, setF] = useState<Record<string, string>>(Zi);
  const [msg, setMsg] = useState('');
  useEffect(() => { setEdit(false); setMsg(''); }, [jahr]);
  const ist = useMemo(() => DD.zielIstwerte(D, B, jahr, heute), [D, B, jahr, heute]);
  const istVon = (k: string) => (k === 'bewertungen' ? +(Zi.bewertungenIst || 0) : ist[k]);
  const fmt = (k: string, v: number) => (ZIELE.find(z => z.k === k)?.geld ? DD.euro(v) : new Intl.NumberFormat('de-AT').format(v));
  const sichern = async () => { const ok = await speichern({ ziele: { ...einst.ziele, [jahr]: f } }); setMsg(ok ? 'Gespeichert.' : ''); if (ok) setEdit(false); };
  return (
    <div>
      {edit ? (
        <div className="db-ziel-form">
          {ZIELE.map(z => (
            <div className="field" key={z.k}><label htmlFor={`z-${z.k}`}>{z.l}{z.geld ? ' in €' : ''}</label>
              <input id={`z-${z.k}`} inputMode="decimal" value={f[z.k] || ''} onChange={e => setF({ ...f, [z.k]: e.target.value })} placeholder="kein Ziel" /></div>
          ))}
          <div className="field"><label htmlFor="z-bist">Google-Bewertungen aktuell</label><input id="z-bist" inputMode="numeric" value={f.bewertungenIst || ''} onChange={e => setF({ ...f, bewertungenIst: e.target.value })} placeholder="z. B. laut Google-Profil" /></div>
          <div className="db-knoepfe"><button type="button" className="btn btn-primary" onClick={sichern}>Ziele für {jahr} speichern</button><button type="button" className="btn btn-ghost" onClick={() => { setEdit(false); setF(Zi); }}>Abbrechen</button></div>
        </div>
      ) : (
        <>
          <div className="db-ziele">
            {ZIELE.map(z => {
              const soll = DD.zielWert(z.k, Zi[z.k]), i = istVon(z.k), p = soll ? Math.min(100, Math.round(i / soll * 100)) : 0, rest = Math.max(0, soll - i);
              const keinIst = z.k === 'bewertungen' && !Zi.bewertungenIst, keinBuch = !D && z.k !== 'anfragen' && z.k !== 'bewertungen';
              return (
                <div key={z.k} className="db-ziel">
                  <div className="db-ziel-k"><b>{z.l}</b><span>{keinBuch ? '–' : keinIst ? 'nicht eingetragen' : fmt(z.k, i)}{soll ? ` von ${fmt(z.k, soll)}` : ''}</span></div>
                  <div className="db-bar" role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={`${z.l}: ${p} Prozent`}><i style={{ width: `${p}%` }} /></div>
                  <small>{!soll ? 'Kein Ziel festgelegt' : p >= 100 ? 'Ziel erreicht' : `${p} % · noch ${fmt(z.k, rest)}`}{z.hinweis ? ` · ${z.hinweis}` : ''}</small>
                </div>
              );
            })}
          </div>
          <div className="db-knoepfe"><button type="button" className="btn btn-ghost" onClick={() => { setF(Zi); setEdit(true); setMsg(''); }}><Ico n="stift" s={16} />Ziele bearbeiten</button>{msg && <span className="db-ok">{msg}</span>}</div>
        </>
      )}
    </div>
  );
}

// ===== 9. Kundenherkunft =====
const FARBEN = ['#22d3ee', '#2563eb', '#7857ff', '#3b82f6', '#06b6d4', '#a78bfa', '#64748b'];
function Herkunft({ h, Z }: { h: any; Z: any }) {
  const [akt, setAkt] = useState<string | null>(null);
  const L = h.liste as any[];
  let a0 = -Math.PI / 2; const r = 70, c = 90;
  const boegen = L.filter(x => x.anfragen).map(x => {
    const w = x.anfragen / h.summe * Math.PI * 2, a1 = a0 + w;
    const p = (a: number) => `${c + r * Math.cos(a)},${c + r * Math.sin(a)}`;
    const d = w >= Math.PI * 2 - 1e-6 ? `M${c},${c - r} A${r},${r} 0 1 1 ${c - 0.01},${c - r}` : `M${p(a0)} A${r},${r} 0 ${w > Math.PI ? 1 : 0} 1 ${p(a1)}`;
    a0 = a1; return { x, d, farbe: FARBEN[QI(x.quelle)] };
  });
  return (
    <div className="db-herk">
      <div className="db-donut">
        <svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label="Anteil der Anfragen nach Herkunft">
          <circle cx={c} cy={c} r={r} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth="22" />
          {boegen.map(b => <path key={b.x.quelle} d={b.d} fill="none" stroke={b.farbe} strokeWidth={akt === b.x.quelle ? 28 : 22} opacity={akt && akt !== b.x.quelle ? 0.35 : 1} onMouseEnter={() => setAkt(b.x.quelle)} onMouseLeave={() => setAkt(null)} onClick={() => setAkt(akt === b.x.quelle ? null : b.x.quelle)} style={{ cursor: 'pointer', transition: 'stroke-width .2s, opacity .2s' }} />)}
          <text x={c} y={c - 2} textAnchor="middle" className="db-donut-z">{akt ? L.find(x => x.quelle === akt)?.anfragen : h.summe}</text>
          <text x={c} y={c + 18} textAnchor="middle" className="db-ax">{akt || 'Anfragen'}</text>
        </svg>
      </div>
      <div className="db-tab-w">
        <table className="db-tab">
          <thead><tr><th>Quelle</th><th>Anfragen</th><th>Anteil</th><th>Buchungen</th><th>Quote</th><th>Umsatz</th></tr></thead>
          <tbody>{L.map(x => (
            <tr key={x.quelle} className={akt === x.quelle ? 'an' : ''} onMouseEnter={() => setAkt(x.quelle)} onMouseLeave={() => setAkt(null)}>
              <td data-l="Quelle"><i className="db-punkt" style={{ background: FARBEN[QI(x.quelle)] }} />{x.quelle}</td>
              <td data-l="Anfragen">{x.anfragen}</td><td data-l="Anteil">{Math.round(x.anteil)} %</td><td data-l="Buchungen">{x.gebucht}</td>
              <td data-l="Quote">{x.quote === null ? '–' : `${x.quote} %`}</td><td data-l="Umsatz">{DD.euro(x.umsatz)}</td>
            </tr>))}</tbody>
        </table>
      </div>
      <p className="db-klein breit">{Z.name}. Webseiten-Anfragen nach ihrer erfassten Herkunft, Anfragen aus der Buchhaltung nach dem eingetragenen Anfragekanal (WhatsApp, Telefon und E-Mail zählen als „Sonstige“). Umsatz kommt aus beauftragten Gigs der Buchhaltung mit Veranstaltungsdatum im Zeitraum. Ältere Anfragen ohne Herkunftsangabe stehen unter „Unbekannt“.</p>
    </div>
  );
}
const QI = (q: string) => Math.max(0, DD.QUELLEN.indexOf(q));

// ===== 10. Veranstaltungsarten =====
function Arten({ a, hatBuch }: { a: any; hatBuch: boolean }) {
  if (!hatBuch) return <Leer>Ohne Buchhaltungsdaten keine Auswertung möglich.</Leer>;
  const L = (a.liste as any[]).filter(x => x.anzahl);
  if (!L.length) return <Leer>Im gewählten Zeitraum gibt es keine bestätigten Veranstaltungen.</Leer>;
  return (
    <ul className="db-arten">
      {L.map(x => (
        <li key={x.id}>
          <div className="db-ziel-k"><b>{x.name}</b><span>{x.anzahl}× · {DD.euro(x.umsatz)}</span></div>
          <div className="db-bar"><i style={{ width: `${Math.max(2, x.anteil)}%` }} /></div>
          <small>{Math.round(x.anteil)} % der Veranstaltungen · Ø Gage {DD.euro(x.schnitt)}</small>
        </li>
      ))}
    </ul>
  );
}

// ===== 11. Buchungsquote =====
function Quote({ q }: { q: any }) {
  const p = q.quote ?? 0, R = 52, U = 2 * Math.PI * R;
  return (
    <div className="db-quote">
      <div className="db-ring">
        <svg width="130" height="130" viewBox="0 0 130 130" aria-hidden="true">
          <defs><linearGradient id="dbRing" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#22d3ee" /><stop offset="1" stopColor="#2563eb" /></linearGradient></defs>
          <circle cx="65" cy="65" r={R} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="12" />
          <circle cx="65" cy="65" r={R} fill="none" stroke="url(#dbRing)" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${U * p / 100} ${U}`} transform="rotate(-90 65 65)" />
        </svg>
        <div><b>{q.quote === null ? '–' : `${q.quote} %`}</b><span>Buchungsquote</span></div>
      </div>
      <dl className="db-dl kompakt">
        <div><dt>Anfragen gesamt</dt><dd>{q.gesamt}</dd></div>
        <div><dt>Bestätigt oder abgeschlossen</dt><dd>{q.bestaetigt}</dd></div>
        <div><dt>Abgesagt</dt><dd>{q.abgesagt}</dd></div>
        <div><dt>Noch offen</dt><dd>{q.offen}</dd></div>
        <div><dt>Ø Antwortzeit</dt><dd>{q.antwortStd === null ? <span className="db-fehlt">noch keine Daten</span> : DD.dauer(q.antwortStd)}</dd></div>
      </dl>
      <p className="db-klein breit">Die Antwortzeit wird seit diesem Update erfasst, sobald du bei einer Webseiten-Anfrage den Status änderst.</p>
    </div>
  );
}

// ===== 12. Kalender =====
const WT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const KAL_NAME: Record<string, string> = { anfrage: 'Offene Anfrage', bestaetigt: 'Bestätigte Buchung', gesperrt: 'Blockiert', erledigt: 'Abgeschlossen', termin: 'Eigener Termin' };
function Kalender({ D, B, E, heute, gehe }: { D: any; B: any[]; E: any[]; heute: string; gehe: (z: Ziel) => void }) {
  const [ym, setYm] = useState(() => [+heute.slice(0, 4), +heute.slice(5, 7)]);
  const [tag, setTag] = useState<string | null>(heute);
  const [y, m] = ym;
  const K = useMemo(() => DD.kalenderMonat(D, B, E, y, m, heute), [D, B, E, y, m, heute]);
  const erster = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, tage = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const zellen: (string | null)[] = [...Array(erster).fill(null), ...Array.from({ length: tage }, (_, i) => `${y}-${String(m).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`)];
  const blaettern = (d: number) => { let nm = m + d, ny = y; if (nm < 1) { nm = 12; ny--; } if (nm > 12) { nm = 1; ny++; } setYm([ny, nm]); setTag(null); };
  const liste = tag ? K.tage[tag] || [] : [];
  return (
    <div>
      <div className="db-kal-kopf">
        <button type="button" className="db-ib" onClick={() => blaettern(-1)} aria-label="Vorheriger Monat"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 6l-6 6 6 6" /></svg></button>
        <b>{DD.MONATE[m - 1]} {y}</b>
        <button type="button" className="db-ib" onClick={() => blaettern(1)} aria-label="Nächster Monat"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 6l6 6-6 6" /></svg></button>
      </div>
      <div className="db-kal" role="grid" aria-label={`${DD.MONATE[m - 1]} ${y}`}>
        {WT.map(w => <span key={w} className="db-kal-wt">{w}</span>)}
        {zellen.map((d, i) => {
          if (!d) return <span key={'x' + i} />;
          const e = K.tage[d] || [], typen = [...new Set(e.map((x: any) => x.typ))] as string[];
          return (
            <button type="button" key={d} className={`db-kal-tag${d === heute ? ' heute' : ''}${d === tag ? ' an' : ''}${typen.length ? ' hat' : ''}`} onClick={() => setTag(d)} aria-label={`${DD.datum(d)}: ${e.length ? e.length + ' Einträge' : 'keine Einträge'}`} aria-pressed={d === tag}>
              <span>{+d.slice(8)}</span>
              <i className="db-kal-punkte">{typen.slice(0, 3).map(t => <em key={t} className={`k-${t}`} />)}</i>
            </button>
          );
        })}
      </div>
      <div className="db-legende kal">{Object.entries(KAL_NAME).map(([k, l]) => <span key={k}><i className={`k-${k}`} />{l}</span>)}<span><i className="k-heute" />Heute</span></div>
      {tag && (
        <div className="db-kal-liste">
          <b>{DD.datumLang(tag)}</b>
          {liste.length ? <ul className="db-liste">{liste.map((e: any, i: number) => (
            <li key={i}><button type="button" className="db-zeile-link" onClick={() => gehe(e.ziel)}>
              <i className={`db-kal-dot k-${e.typ}`} /><span className="db-li-t"><b>{e.titel}</b><small>{[KAL_NAME[e.typ], e.zeit && `${e.zeit} Uhr`, e.sub].filter(Boolean).join(' · ')}</small></span><Ico n="pfeil" s={16} />
            </button></li>))}</ul> : <Leer>Keine Einträge an diesem Tag.</Leer>}
        </div>
      )}
      <div className="db-knoepfe">
        <a className="btn btn-ghost" href="#kalender">Vollständiger Kalender <Ico n="pfeil" s={16} /></a>
        <button type="button" className="btn btn-ghost" onClick={() => gehe({ tab: 'calendar' })}>Webseiten-Kalender</button>
      </div>
    </div>
  );
}

// ===== 13. Schnellaktionen =====
function Schnell({ gehe }: { gehe: (z: Ziel) => void }) {
  const A: { l: string; n: keyof typeof I; z: Ziel; s?: string }[] = [
    { l: 'Neue Buchung erstellen', n: 'neu', z: { buchhaltung: '?aktion=neueAnfrage' } },
    { l: 'Kunden anlegen', n: 'person', z: { buchhaltung: '?aktion=kundeNeu' } },
    { l: 'Angebot erstellen', n: 'doku', z: { buchhaltung: '?aktion=neueAnfrage' }, s: 'neuer Gig, dann „Angebot“' },
    { l: 'Rechnung erstellen', n: 'beleg', z: { buchhaltung: '?aktion=nurRechnung' } },
    { l: 'Einnahme erfassen', n: 'euro', z: { buchhaltung: '?aktion=offen' }, s: 'Zahlung beim Gig eintragen' },
    { l: 'Ausgabe erfassen', n: 'euro', z: { buchhaltung: '?aktion=ausgabe' } },
    { l: 'Termin blockieren', n: 'sperre', z: { buchhaltung: '?aktion=sperre' } },
    { l: 'Aufgabe hinzufügen', n: 'aufgabe', z: { aufgabe: 'neu' } },
    { l: 'Webseite bearbeiten', n: 'web', z: { tab: 'startseite' } },
  ];
  return (
    <div className="db-schnell">
      {A.map(a => <button type="button" key={a.l} onClick={() => gehe(a.z)}><span className="db-schnell-i"><Ico n={a.n} s={20} /></span><span><b>{a.l}</b>{a.s && <small>{a.s}</small>}</span></button>)}
    </div>
  );
}

// ===== 14. Benachrichtigungen (Glocke in der Navigation) =====
export function Glocke({ dash, gehe }: Props) {
  const { D, bookings, einst, speichern, laedt } = dash;
  const [offen, setOffen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const heute = DD.jetztWien().iso;
  const N: any[] = useMemo(() => (laedt ? [] : DD.benachrichtigungen(D, bookings, einst, heute)), [D, bookings, einst, heute, laedt]);
  const gelesen = new Set(einst.gelesen);
  const neu = N.filter(n => !gelesen.has(n.id));
  useEffect(() => {
    if (!offen) return;
    const zu = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOffen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOffen(false); };
    document.addEventListener('mousedown', zu); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', zu); document.removeEventListener('keydown', esc); };
  }, [offen]);
  const lies = (ids: string[]) => speichern({ gelesen: [...einst.gelesen.filter(x => !ids.includes(x)), ...ids] });
  return (
    <div className="db-glocke" ref={ref}>
      <button type="button" className="db-glocke-btn" onClick={() => setOffen(!offen)} aria-expanded={offen} aria-label={`Benachrichtigungen, ${neu.length} ungelesen`}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10.3 21a1.9 1.9 0 0 0 3.4 0" /></svg>
        {neu.length > 0 && <span className="db-zaehler">{neu.length > 99 ? '99+' : neu.length}</span>}
      </button>
      {offen && (
        <div className="db-glocke-panel" role="dialog" aria-label="Benachrichtigungen">
          <div className="db-glocke-kopf"><b>Benachrichtigungen</b>{neu.length > 0 && <button type="button" className="db-link" onClick={() => lies(neu.map(n => n.id))}>Alle als gelesen markieren</button>}</div>
          {N.length ? <ul>{N.slice(0, 40).map(n => (
            <li key={n.id} className={gelesen.has(n.id) ? 'gelesen' : ''}>
              <button type="button" onClick={() => { lies([n.id]); setOffen(false); gehe(n.ziel); }}>
                <i className={`db-n-${n.typ}`} /><span><b>{n.titel}</b><small>{n.text}</small></span>
              </button>
              {!gelesen.has(n.id) && <button type="button" className="db-ib" aria-label="Als gelesen markieren" onClick={() => lies([n.id])}><Ico n="check" s={15} /></button>}
            </li>))}</ul> : <p className="db-leer">Keine Benachrichtigungen.</p>}
        </div>
      )}
    </div>
  );
}

// Datum und Uhrzeit oben rechts, läuft in Echtzeit mit (erst im Browser, damit Server- und Browserzeit nicht kollidieren)
export function Uhr() {
  const [text, setText] = useState('');
  useEffect(() => { const tick = () => setText(DD.uhrText(new Date())); tick(); const t = setInterval(tick, 1000); return () => clearInterval(t); }, []);
  return <div className="adm-uhr" aria-live="off"><time>{text}</time></div>;
}

// Übersicht bzw. „Heute“ aus der Buchhaltung, direkt im Dashboard (Knöpfe und Links funktionieren wie in der Buchhaltung)
function BhAnsicht({ name }: { name: 'start' | 'heute' }) {
  const ref = useRef<HTMLDivElement>(null);
  const [bereit, setBereit] = useState(false);
  useEffect(() => {
    let weg = false, t: ReturnType<typeof setTimeout> | undefined;
    let app: { ansichtHtml: (n: string) => string | null; ansichtNachher: (n: string) => void } | null = null;
    const zeichne = () => {
      const el = ref.current; if (!app || !el || weg) return false;
      // nicht neu zeichnen, während hier etwas eingegeben wird oder ein Fenster offen ist
      if (el.contains(document.activeElement) || document.querySelector('#modalRoot > *')) { t = setTimeout(zeichne, 1500); return true; }
      const html = app.ansichtHtml(name); if (html == null) return false;
      el.innerHTML = html; app.ansichtNachher(name); setBereit(true); return true;
    };
    const neu = () => { clearTimeout(t); t = setTimeout(zeichne, 150); };
    import('@/lib/buchhaltung/index').then(m => { app = m as any; if (!zeichne()) t = setTimeout(function nochmal() { if (!zeichne() && !weg) t = setTimeout(nochmal, 400); }, 400); });
    window.addEventListener('bh-geaendert', neu); window.addEventListener('bh-geladen', neu);
    return () => { weg = true; clearTimeout(t); window.removeEventListener('bh-geaendert', neu); window.removeEventListener('bh-geladen', neu); };
  }, [name]);
  return (
    <div className="bh bh-dash">
      {!bereit && <p className="db-leer">Buchhaltung wird geladen …</p>}
      <div ref={ref} />
    </div>
  );
}
