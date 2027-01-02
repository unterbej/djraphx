'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */
// DJ RAPHX Studio – gemeinsame Oberfläche für Webseiten-Admin und Buchhaltung:
// eine Seitenleiste (einklappbar), eine Kopfleiste, am Handy eine Leiste unten.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import AdminBookings from './AdminBookings';
import AdminUebersicht, { AufgabenSeite, Glocke, StatistikSeite, Uhr, useDashboard, type Ziel } from './AdminUebersicht';
import { Icon, StudioLogo, type IconName } from './studio-icons';
import * as DDraw from '@/lib/dashboard-daten.js';

const DD: any = DDraw;

// Seltener genutzte Bereiche erst laden, wenn man sie öffnet (schnellerer Start)
const laedt = () => <div className="st-skel" role="status" aria-label="Lädt"><i /><i /><i /></div>;
const AdminCalendar = dynamic(() => import('./AdminCalendar'), { loading: laedt });
const AdminStartseite = dynamic(() => import('./AdminStartseite'), { loading: laedt });
const AdminSeiten = dynamic(() => import('./AdminSeiten'), { loading: laedt });
const StartseitenReihenfolge = dynamic(() => import('./AdminSeiten').then(m => m.StartseitenReihenfolge), { loading: laedt });
// Buchhaltung (eigene App aus src/lib/buchhaltung), eingebettet
const Buchhaltung = dynamic(() => import('./buchhaltung/Buchhaltung'), { ssr: false, loading: laedt });

type Tab = 'dashboard' | 'aufgaben' | 'statistik' | 'bookings' | 'calendar' | 'startseite' | 'anlaesse' | 'ueber' | 'partner' | 'recht';
const TABS: Tab[] = ['dashboard', 'aufgaben', 'statistik', 'bookings', 'calendar', 'startseite', 'anlaesse', 'ueber', 'partner', 'recht'];

const ANLASS_SEITEN = [
  { id: 'hochzeiten', name: 'Hochzeiten' }, { id: 'firmenfeiern', name: 'Firmenfeiern' }, { id: 'geburtstage', name: 'Geburtstage' },
  { id: 'club-bar', name: 'Club & Bar' }, { id: 'maturabaelle', name: 'Maturabälle' }, { id: 'zeltfeste', name: 'Zelt- & Vereinsfeste' },
];

// Menüpunkt: Webseiten-Bereich (tab), Seite der Buchhaltung (bh), dazu optional eine Aktion oder ein Abschnitt zum Hinscrollen
type Punkt = { id: string; label: string; tab?: Tab; bh?: string; aktion?: string; sek?: string; badge?: 'anfragen' | 'aufgaben' };
type Abschnitt = { id: string; label: string; icon: IconName; punkte: Punkt[] };

const NAV: Abschnitt[] = [
  { id: 'uebersicht', label: 'Übersicht', icon: 'layout', punkte: [
    { id: 'dashboard', label: 'Dashboard', tab: 'dashboard' },
    { id: 'heute', label: 'Heute', bh: 'heute' },
    { id: 'aufgaben', label: 'Aufgaben und Erinnerungen', tab: 'aufgaben', badge: 'aufgaben' },
  ] },
  { id: 'buchungen', label: 'Buchungen', icon: 'inbox', punkte: [
    { id: 'anfragen', label: 'Anfragen', tab: 'bookings', badge: 'anfragen' },
    { id: 'veranstaltungen', label: 'Veranstaltungen', bh: 'gigs', aktion: 'alle' },
    { id: 'kalender', label: 'Kalender', bh: 'kalender' },
    { id: 'kunden', label: 'Kunden', bh: 'kunden' },
  ] },
  { id: 'finanzen', label: 'Finanzen', icon: 'euro', punkte: [
    { id: 'finanzuebersicht', label: 'Finanzübersicht', bh: 'auswertung' },
    { id: 'angebote', label: 'Angebote', bh: 'gigs', aktion: 'kommend' },
    { id: 'rechnungen', label: 'Rechnungen', bh: 'gigs', aktion: 'offen' },
    { id: 'einnahmen', label: 'Einnahmen', bh: 'auswertung', aktion: 'einnahmen' },
    { id: 'ausgaben', label: 'Ausgaben und Belege', bh: 'belege' },
    { id: 'wiederkehrend', label: 'Wiederkehrende Ausgaben', bh: 'einstellungen', sek: 'aboCard' },
    { id: 'kassa', label: 'Kassa', bh: 'kassa' },
    { id: 'fahrten', label: 'Fahrtenbuch', bh: 'fahrten' },
    { id: 'privat', label: 'Privatentnahmen und Einlagen', bh: 'privat' },
    { id: 'anlagen', label: 'Anlagenverzeichnis', bh: 'anlagen' },
    { id: 'sparen', label: 'Sparziele', bh: 'sparen' },
    { id: 'steuer', label: 'Steuer und Export', bh: 'steuer' },
  ] },
  { id: 'dj', label: 'DJ-Management', icon: 'kopfhoerer', punkte: [
    { id: 'technik', label: 'Equipment und Technik', bh: 'technik' },
    { id: 'verm', label: 'Vermietungen', bh: 'verm' },
    { id: 'musik', label: 'Musikbibliothek', bh: 'musik' },
    { id: 'playlists', label: 'Playlists', bh: 'musik', sek: 'plCard' },
  ] },
  { id: 'auswertungen', label: 'Auswertungen', icon: 'chart', punkte: [
    { id: 'statistik', label: 'Statistiken', tab: 'statistik' },
    { id: 'st-umsatz', label: 'Umsatz und Gewinn', tab: 'statistik', sek: 'st-umsatz' },
    { id: 'st-quote', label: 'Buchungsquote', tab: 'statistik', sek: 'st-quote' },
    { id: 'st-herkunft', label: 'Kundenherkunft', tab: 'statistik', sek: 'st-herkunft' },
    { id: 'kundenwert', label: 'Kundenwert', bh: 'kundenwert' },
    { id: 'st-arten', label: 'Veranstaltungsarten', tab: 'statistik', sek: 'st-arten' },
    { id: 'st-ziele', label: 'Jahresziele', tab: 'statistik', sek: 'st-ziele' },
    { id: 'kennzahlen', label: 'Kennzahlen der Buchhaltung', bh: 'kennzahlen' },
  ] },
  { id: 'webseite', label: 'Webseite', icon: 'globus', punkte: [
    { id: 'startseite', label: 'Startseite', tab: 'startseite' },
    { id: 'anlaesse', label: 'Anlässe', tab: 'anlaesse' },
    { id: 'pakete', label: 'Pakete', tab: 'startseite', sek: 'bereich-pakete' },
    { id: 'ueber', label: 'Über mich', tab: 'ueber' },
    { id: 'partner', label: 'Partner', tab: 'partner' },
    { id: 'bewertungen', label: 'Bewertungen', tab: 'startseite', sek: 'bereich-bewertungen' },
    { id: 'webkalender', label: 'Kalender auf der Webseite', tab: 'calendar' },
    { id: 'recht', label: 'Rechtliches', tab: 'recht' },
  ] },
  { id: 'system', label: 'System', icon: 'zahnrad', punkte: [
    { id: 'einstellungen', label: 'Einstellungen', bh: 'einstellungen' },
    { id: 'versicherungen', label: 'Versicherungen', bh: 'versicherungen' },
    { id: 'notfall', label: 'Notfallplan', bh: 'notfall' },
    { id: 'daten', label: 'Daten und Sicherung', bh: 'einstellungen', sek: 'sec-daten' },
  ] },
];
const ALLE = NAV.flatMap(a => a.punkte.map(p => ({ ...p, abschnitt: a })));
// Unterseiten der Buchhaltung, die zu einem Menüpunkt gehören
const BH_PUNKT: Record<string, string> = { gig: 'gigs', heute: 'heute', kunde: 'kunden', location: 'technik', mehr: 'gigs' };
// Aktion aus dem Dashboard → passende Buchhaltungs-Seite, auf der das Fenster aufgeht
const AKTION_SEITE: Record<string, string> = { ausgabe: 'belege', sperre: 'kalender', kundeNeu: 'kunden', offen: 'gigs', kommend: 'gigs', vergangen: 'gigs', alle: 'gigs', einnahmen: 'auswertung', beleg: 'belege' };

// „+ Erstellen“: nur Einträge, hinter denen eine echte Funktion steht
const ERSTELLEN: { l: string; s?: string; n: IconName; z: Ziel }[] = [
  { l: 'Neue Anfrage', s: 'auch für eine neue Veranstaltung', n: 'anfrage', z: { buchhaltung: '?aktion=neueAnfrage' } },
  { l: 'Neuer Kunde', n: 'person', z: { buchhaltung: '?aktion=kundeNeu' } },
  { l: 'Neue Rechnung', s: 'ohne vorheriges Angebot', n: 'rechnung', z: { buchhaltung: '?aktion=nurRechnung' } },
  { l: 'Neue Ausgabe', n: 'ausgabe', z: { buchhaltung: '?aktion=ausgabe' } },
  { l: 'Beleg hochladen', s: 'PDF oder Foto', n: 'upload', z: { buchhaltung: '?aktion=beleg' } },
  { l: 'Termin blockieren', n: 'sperre', z: { buchhaltung: '?aktion=sperre' } },
  { l: 'Neue Aufgabe', n: 'aufgabe', z: { aufgabe: 'neu' } },
];

type Thema = 'dunkel' | 'hell';

export default function AdminDashboard({ buchhaltungAn = true }: { buchhaltungAn?: boolean }) {
  const [route, setRoute] = useState('');
  const [oeffne, setOeffne] = useState<{ id?: number; filter?: string; n: number }>({ n: 0 });
  const [bhAn, setBhAn] = useState(false);
  const [menue, setMenue] = useState(false);          // Seitenleiste am Handy
  const [kleinGewaehlt, setKlein] = useState(false);  // Seitenleiste eingeklappt (nur Desktop)
  const [breit, setBreit] = useState(true);
  const klein = kleinGewaehlt && breit;
  const [zu, setZu] = useState<string[]>([]);         // zugeklappte Menü-Abschnitte
  const [thema, setThema] = useState<Thema>('dunkel');
  const [erstellen, setErstellen] = useState(false);
  const [gewaehlt, setGewaehlt] = useState('');
  const [speicher, setSpeicher] = useState<{ s: string; t: string } | null>(null);
  const router = useRouter();
  const dash = useDashboard();

  const base = route.split('-')[0];
  const tab: Tab | 'bh' = route === '' ? 'dashboard' : TABS.includes(route as Tab) ? route as Tab : 'bh';
  const bhSeite = tab === 'bh' ? (BH_PUNKT[base] || base) : '';

  // gespeicherte Vorlieben (nur in diesem Browser)
  useEffect(() => {
    try {
      setKlein(localStorage.getItem('studio-leiste') === 'klein');
      setZu(JSON.parse(localStorage.getItem('studio-menue-zu') || '[]'));
      const t = localStorage.getItem('studio-thema');
      setThema(t === 'hell' || t === 'dunkel' ? t : matchMedia('(prefers-color-scheme: light)').matches ? 'hell' : 'dunkel');
    } catch { /* egal */ }
  }, []);
  useEffect(() => { document.documentElement.dataset.studioThema = thema; }, [thema]);
  useEffect(() => { const m = matchMedia('(min-width: 1024px)'); const f = () => setBreit(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  const merke = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* egal */ } };

  // Seite in der Adresse (#bookings, #gigs …), damit Zurück-Taste und Lesezeichen funktionieren
  useEffect(() => {
    const a = new URLSearchParams(location.search).get('aktion');
    if (a && !location.hash && AKTION_SEITE[a]) history.replaceState(null, '', location.pathname + location.search + '#' + AKTION_SEITE[a]);
    const lies = () => { if (location.hash === '#start') history.replaceState(null, '', location.pathname + location.search); setRoute(location.hash.slice(1)); };
    lies(); window.addEventListener('hashchange', lies); window.addEventListener('popstate', lies);
    return () => { window.removeEventListener('hashchange', lies); window.removeEventListener('popstate', lies); };
  }, []);
  useEffect(() => { if (buchhaltungAn) setBhAn(true); }, [buchhaltungAn]);

  // aktiver Menüpunkt: zuletzt gewählter, wenn er zur Seite passt, sonst der erste passende
  const passt = (p: Punkt) => p.tab ? p.tab === tab : p.bh === bhSeite;
  const aktivId = useMemo(() => {
    const g = ALLE.find(p => p.id === gewaehlt);
    if (g && passt(g)) return g.id;
    return ALLE.find(p => passt(p) && !p.aktion && !p.sek)?.id || ALLE.find(passt)?.id || '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gewaehlt, tab, bhSeite]);
  const aktiv = ALLE.find(p => p.id === aktivId);

  const setTab = useCallback((t: Tab) => {
    setRoute(t === 'dashboard' ? '' : t);
    if (location.hash.slice(1) !== (t === 'dashboard' ? '' : t)) history.pushState(null, '', t === 'dashboard' ? location.pathname : `#${t}`);
    window.scrollTo(0, 0);
    if (t === 'dashboard') dash.lade();
  }, [dash]);

  // Buchhaltungs-Seite zeigen (die Buchhaltung reagiert selbst auf die Adresse)
  const zeigeBh = useCallback((h: string | null, aktion?: string) => {
    if (aktion) {
      if (document.querySelector('.adm-bh .bh #main')) window.dispatchEvent(new CustomEvent('bh-aktion', { detail: aktion }));
      else history.replaceState(null, '', location.pathname + '?aktion=' + encodeURIComponent(aktion) + location.hash);
    }
    if (h == null) return; // Fenster (z. B. neue Anfrage) geht direkt auf der aktuellen Seite auf
    if (location.hash.slice(1) === h) window.dispatchEvent(new HashChangeEvent('hashchange'));
    else location.hash = h;
    window.scrollTo(0, 0);
  }, []);

  const zuBereich = (id: string) => { let n = 0; const t = setInterval(() => { const el = document.getElementById(id) as HTMLDetailsElement | null; if (el || ++n > 100) { clearInterval(t); if (el) { if ('open' in el) el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } } }, 100); };

  const gehe = useCallback((z: Ziel) => {
    if (z.buchhaltung) {
      if (z.buchhaltung.startsWith('?aktion=')) { const a = z.buchhaltung.slice(8); zeigeBh(AKTION_SEITE[a] ?? null, a); }
      else zeigeBh(z.buchhaltung.replace(/^#/, ''));
      return;
    }
    if (z.aufgabe) {
      setGewaehlt('aufgaben'); setTab('aufgaben');
      setTimeout(() => (document.querySelector('.st-seite input[aria-label="Neue Aufgabe"]') as HTMLInputElement | null)?.focus(), 200);
      return;
    }
    if (z.bereich) {
      const stat = ['herkunft', 'quote', 'arten', 'ziele'].includes(z.bereich);
      if (stat) { setTab('statistik'); zuBereich('st-' + z.bereich); } else { setTab('dashboard'); zuBereich('db-' + z.bereich); }
      return;
    }
    if (z.tab && TABS.includes(z.tab as Tab)) { setOeffne(o => ({ id: z.id, filter: z.filter, n: o.n + 1 })); setTab(z.tab as Tab); }
  }, [setTab, zeigeBh]);

  const waehle = (p: Punkt) => {
    setMenue(false); setGewaehlt(p.id);
    if (p.tab) { setTab(p.tab); if (p.sek) zuBereich(p.sek); }
    else if (p.bh) { zeigeBh(p.bh, p.aktion); if (p.sek) zuBereich(p.sek); }
  };

  const logout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.push('/admin/login');
    router.refresh();
  };

  // Handy-Menü: mit Escape schließen, Seite dahinter nicht scrollen
  useEffect(() => {
    if (!menue) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenue(false); };
    document.addEventListener('keydown', esc); document.body.classList.add('adm-menue-offen');
    return () => { document.removeEventListener('keydown', esc); document.body.classList.remove('adm-menue-offen'); };
  }, [menue]);

  // Speicherstand der Buchhaltung in der Kopfleiste anzeigen
  useEffect(() => {
    if (!bhAn) return;
    let mo: MutationObserver | null = null, t: ReturnType<typeof setInterval>;
    const lies = (el: Element) => setSpeicher({ s: el.className.replace('save', '').trim() || 'ok', t: el.textContent || '' });
    const such = () => { const el = document.getElementById('saveState'); if (!el) return false; lies(el); mo = new MutationObserver(() => lies(el)); mo.observe(el, { attributes: true, childList: true, characterData: true, subtree: true }); return true; };
    if (!such()) t = setInterval(() => { if (such()) clearInterval(t); }, 500);
    return () => { clearInterval(t); mo?.disconnect(); };
  }, [bhAn]);

  // Zahlen für die kleinen Badges in der Seitenleiste
  const badges = useMemo(() => {
    if (dash.laedt) return { anfragen: 0, aufgaben: 0 };
    const h = DD.jetztWien().iso;
    const anfragen = DD.neueAnfragen(dash.D, dash.bookings, Date.now()).length;
    const dringend = DD.autoAufgaben(dash.D, dash.bookings, h, Date.now()).filter((a: any) => a.prio === 'hoch' && a.gruppe !== 'Unbeantwortete Anfrage').length;
    const eigene = dash.einst.aufgaben.filter(a => !a.erledigt && a.faellig && a.faellig <= h).length;
    return { anfragen, aufgaben: dringend + eigene };
  }, [dash.laedt, dash.D, dash.bookings, dash.einst.aufgaben]);

  const schalteLeiste = () => { const k = !klein; setKlein(k); merke('studio-leiste', k ? 'klein' : 'gross'); };
  const schalteThema = () => { const t: Thema = thema === 'hell' ? 'dunkel' : 'hell'; setThema(t); merke('studio-thema', t); };
  const klappe = (id: string) => setZu(z => { const n = z.includes(id) ? z.filter(x => x !== id) : [...z, id]; merke('studio-menue-zu', JSON.stringify(n)); return n; });
  // in der schmalen Leiste: Abschnitt antippen → Leiste ausklappen und Abschnitt öffnen
  const abschnittKlein = (a: Abschnitt) => { setKlein(false); merke('studio-leiste', 'gross'); setZu(z => z.filter(x => x !== a.id)); };

  const suche = () => zeigeBh(null, 'suche');
  const assistent = () => zeigeBh(null, 'assistent');
  const pfad = aktiv ? (aktiv.abschnitt.id === 'uebersicht' && aktiv.id === 'dashboard' ? ['Dashboard'] : [aktiv.abschnitt.label, aktiv.label]) : tab === 'bh' && base === 'gig' ? ['Buchungen', 'Veranstaltung'] : ['Dashboard'];

  return (
    <div className={'adm studio' + (klein ? ' klein' : '')} data-theme={thema}>
      <a className="adm-skip" href="#adm-inhalt">Zum Inhalt springen</a>

      {/* ===== Seitenleiste ===== */}
      <aside className={'st-side' + (menue ? ' offen' : '')} id="adm-nav" aria-label="Navigation">
        <div className="st-side-kopf">
          <a className="st-logo" href="/admin" onClick={e => { e.preventDefault(); setMenue(false); setGewaehlt('dashboard'); setTab('dashboard'); }} aria-label="DJ RAPHX Studio, zum Dashboard"><StudioLogo klein={klein} /></a>
          <button type="button" className="st-ib st-nur-handy" onClick={() => setMenue(false)} aria-label="Menü schließen"><Icon n="zu" /></button>
        </div>
        <nav className="st-nav">
          {NAV.map(a => {
            const offen = !zu.includes(a.id), drin = a.punkte.some(p => p.id === aktivId);
            return (
              <div key={a.id} className={'st-abschnitt' + (drin ? ' drin' : '')}>
                {klein ? (
                  <button type="button" className={'st-abschnitt-ic' + (drin ? ' an' : '')} onClick={() => abschnittKlein(a)} title={a.label} aria-label={a.label}><Icon n={a.icon} /></button>
                ) : (
                  <button type="button" className="st-abschnitt-kopf" onClick={() => klappe(a.id)} aria-expanded={offen} aria-controls={'st-a-' + a.id}>
                    <Icon n={a.icon} s={15} /><span>{a.label}</span><Icon n="pfeil" s={14} className="st-pfeil" />
                  </button>
                )}
                {!klein && offen && (
                  <div className="st-punkte" id={'st-a-' + a.id}>
                    {a.punkte.map(p => {
                      const b = p.badge ? badges[p.badge] : 0;
                      return (
                        <button key={p.id} type="button" onClick={() => waehle(p)} aria-current={p.id === aktivId ? 'page' : undefined}>
                          <span>{p.label}</span>{b > 0 && <em className={'st-badge' + (p.badge === 'aufgaben' ? ' warn' : '')} aria-label={`${b} offen`}>{b > 99 ? '99+' : b}</em>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <div className="st-side-fuss">
          <a className="st-fuss-btn" href="/" target="_blank" rel="noopener" title="Öffentliche Webseite öffnen"><Icon n="extern" /><span>Öffentliche Webseite</span></a>
          <button type="button" className="st-fuss-btn" onClick={schalteThema} title={thema === 'hell' ? 'Dunkelmodus' : 'Hellmodus'}><Icon n={thema === 'hell' ? 'mond' : 'sonne'} /><span>{thema === 'hell' ? 'Dunkelmodus' : 'Hellmodus'}</span></button>
          <button type="button" className="st-fuss-btn st-profil" onClick={() => waehle(ALLE.find(p => p.id === 'einstellungen')!)} title="Profil und Firmendaten"><span className="st-avatar" aria-hidden="true">R</span><span><b>Raphael</b><small>Profil und Einstellungen</small></span></button>
          <button type="button" className="st-fuss-btn" onClick={logout} title="Abmelden"><Icon n="logout" /><span>Abmelden</span></button>
          <button type="button" className="st-fuss-btn st-nur-desktop" onClick={schalteLeiste} title={klein ? 'Seitenleiste ausklappen' : 'Seitenleiste einklappen'}><Icon n="leiste" /><span>Einklappen</span></button>
        </div>
      </aside>
      {menue && <div className="st-side-bg" onClick={() => setMenue(false)} aria-hidden="true" />}

      {/* ===== Kopfleiste ===== */}
      <header className="st-kopf">
        <button type="button" className="st-ib st-nur-desktop" onClick={schalteLeiste} aria-label={klein ? 'Seitenleiste ausklappen' : 'Seitenleiste einklappen'} aria-pressed={klein}><Icon n="leiste" /></button>
        <button type="button" className="st-ib st-nur-handy" onClick={() => setMenue(true)} aria-label="Menü öffnen" aria-expanded={menue} aria-controls="adm-nav"><Icon n="menue" /></button>
        <span className="st-nur-handy st-kopf-logo"><StudioLogo klein /></span>
        <nav className="st-pfad" aria-label="Pfad">{pfad.map((p, i) => <span key={i} aria-current={i === pfad.length - 1 ? 'page' : undefined}>{p}</span>)}</nav>
        <button type="button" className="st-suche" onClick={suche} aria-label="Suchen (Cmd + K)"><Icon n="suche" s={16} /><span>Suchen …</span><kbd>⌘K</kbd></button>
        <div className="st-kopf-r">
          <Uhr />
          {speicher && <span className={'st-save ' + speicher.s} title="Speicherstand der Buchhaltung"><i />{speicher.t}</span>}
          <button type="button" className="st-ib st-nur-handy" onClick={suche} aria-label="Suchen"><Icon n="suche" /></button>
          <Glocke dash={dash} gehe={gehe} />
          {buchhaltungAn && <button type="button" className="st-ib" onClick={assistent} aria-label="KI-Assistent (Cmd + J)" title="KI-Assistent (⌘J)"><Icon n="funke" /></button>}
          <Erstellen offen={erstellen} setOffen={setErstellen} gehe={gehe} />
        </div>
      </header>

      <main className="adm-main st-main" id="adm-inhalt">
        {tab === 'dashboard' && <AdminUebersicht dash={dash} gehe={gehe} />}
        {tab === 'aufgaben' && <AufgabenSeite dash={dash} gehe={gehe} />}
        {tab === 'statistik' && <StatistikSeite dash={dash} gehe={gehe} />}
        {tab === 'bookings' && <AdminBookings key={oeffne.n} oeffneId={oeffne.id ?? null} startFilter={oeffne.filter} />}
        {tab === 'calendar' && <AdminCalendar />}
        {tab === 'startseite' && (<>
          <details className="adm-card" style={{ padding: '16px 20px', marginBottom: '28px' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: '15px' }}>Reihenfolge der Bereiche auf der Startseite
              <span style={{ display: 'block', fontWeight: 400, fontSize: '12px', color: 'var(--muted)', marginTop: '3px' }}>Zum Beispiel die Karte „Zuhause in Kärnten“ mit den Bewertungen tauschen. Das Startbild bleibt immer oben.</span>
            </summary>
            <div style={{ marginTop: '14px' }}><StartseitenReihenfolge /></div>
          </details>
          <AdminStartseite />
        </>)}
        {tab === 'anlaesse' && <AdminSeiten titel="Anlässe" beschreibung="Anlass auswählen, dann Texte, Bilder, Listen und die Reihenfolge der Abschnitte ändern und speichern." seiten={ANLASS_SEITEN} />}
        {tab === 'ueber' && <AdminSeiten titel="Über mich" beschreibung="Texte, Bilder, Listen und die Reihenfolge der Abschnitte der Seite „Über mich“." seiten={[{ id: 'ueber-mich', name: 'Über mich' }]} />}
        {tab === 'partner' && <AdminSeiten titel="Partner" beschreibung="Partner hinzufügen, entfernen und umsortieren, Logos, Namen, Beschreibungen und Links ändern." seiten={[{ id: 'partner', name: 'Partner' }]} />}
        {tab === 'recht' && <AdminSeiten titel="Rechtliches" beschreibung="Impressum und Datenschutzerklärung. Bitte nur geprüfte Angaben eintragen." seiten={[{ id: 'impressum', name: 'Impressum' }, { id: 'datenschutz', name: 'Datenschutz' }]} />}
        {tab === 'bh' && !buchhaltungAn && (
          <section className="adm-card" style={{ padding: 24 }}>
            <h1 style={{ marginTop: 0 }}>Buchhaltung gesperrt</h1>
            <p>Auf dem Server ist noch kein eigenes Admin-Passwort gesetzt. Bitte in Vercel die Umgebungsvariable ADMIN_PASSWORD_HASH setzen.</p>
          </section>
        )}
        {/* Buchhaltung bleibt geladen (auf anderen Seiten nur ausgeblendet; Fenster und Meldungen bleiben sichtbar) */}
        {bhAn && buchhaltungAn && <div className={'adm-bh' + (tab !== 'bh' ? ' adm-bh-aus' : '')}><Buchhaltung fremdeRouten={TABS} /></div>}
      </main>

      {/* ===== Handy: Leiste unten ===== */}
      <nav className="st-unten" aria-label="Schnellnavigation">
        <button type="button" onClick={() => { setGewaehlt('dashboard'); setTab('dashboard'); }} aria-current={tab === 'dashboard' ? 'page' : undefined}><Icon n="haus" /><span>Start</span></button>
        <button type="button" onClick={() => waehle(ALLE.find(p => p.id === 'kalender')!)} aria-current={bhSeite === 'kalender' ? 'page' : undefined}><Icon n="kalender" /><span>Kalender</span></button>
        <button type="button" className="st-unten-plus" onClick={() => setErstellen(true)} aria-label="Erstellen"><Icon n="plus" s={22} /></button>
        <button type="button" onClick={() => waehle(ALLE.find(p => p.id === 'veranstaltungen')!)} aria-current={bhSeite === 'gigs' ? 'page' : undefined}><Icon n="kopfhoerer" /><span>Gigs</span></button>
        <button type="button" onClick={() => setMenue(true)} aria-expanded={menue}><Icon n="mehr" /><span>Mehr</span></button>
      </nav>
    </div>
  );
}

// „+ Erstellen“: Schnellmenü in der Kopfleiste (am Handy als Blatt von unten)
function Erstellen({ offen, setOffen, gehe }: { offen: boolean; setOffen: (o: boolean) => void; gehe: (z: Ziel) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!offen) return;
    const zu = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOffen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOffen(false); };
    document.addEventListener('mousedown', zu); document.addEventListener('keydown', esc);
    (ref.current?.querySelector('.st-erst-menue button') as HTMLButtonElement | null)?.focus();
    return () => { document.removeEventListener('mousedown', zu); document.removeEventListener('keydown', esc); };
  }, [offen, setOffen]);
  return (
    <div className="st-erst" ref={ref}>
      <button type="button" className="st-erst-btn" onClick={() => setOffen(!offen)} aria-expanded={offen} aria-haspopup="menu"><Icon n="plus" s={16} /><span>Erstellen</span></button>
      {offen && (<>
        <div className="st-erst-bg" onClick={() => setOffen(false)} aria-hidden="true" />
        <div className="st-erst-menue" role="menu" aria-label="Erstellen">
          {ERSTELLEN.map(e => (
            <button key={e.l} type="button" role="menuitem" onClick={() => { setOffen(false); gehe(e.z); }}>
              <span className="st-erst-ic"><Icon n={e.n} s={17} /></span><span><b>{e.l}</b>{e.s && <small>{e.s}</small>}</span>
            </button>
          ))}
        </div>
      </>)}
    </div>
  );
}
