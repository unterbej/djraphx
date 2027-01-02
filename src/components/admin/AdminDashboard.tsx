'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AdminBookings from './AdminBookings';
import dynamic from 'next/dynamic';

// Seltener genutzte Bereiche erst laden, wenn man sie öffnet (schnellerer Start des Dashboards)
const laedt = () => <p className="adm-laedt" style={{ padding: 24, color: '#8a93a8' }}>Lädt …</p>;
const AdminCalendar = dynamic(() => import('./AdminCalendar'), { loading: laedt });
const AdminStartseite = dynamic(() => import('./AdminStartseite'), { loading: laedt });
const AdminSeiten = dynamic(() => import('./AdminSeiten'), { loading: laedt });
const StartseitenReihenfolge = dynamic(() => import('./AdminSeiten').then(m => m.StartseitenReihenfolge), { loading: laedt });
import AdminUebersicht, { Glocke, Uhr, useDashboard, type Ziel } from './AdminUebersicht';
// Buchhaltung (eigene App aus src/lib/buchhaltung), eingebettet in den Admin
const Buchhaltung = dynamic(() => import('./buchhaltung/Buchhaltung'), { ssr: false, loading: laedt });

// Die Tabs „Bewertungen“, „Galerie“, „Pakete“ und „Inhalte“ gehörten zur alten Website und sind
// ausgeblendet. Die neue Startseite wird im Tab „Startseite“ bearbeitet (inkl. Bewertungen und Pakete).
type Tab = 'dashboard' | 'bookings' | 'calendar' | 'startseite' | 'anlaesse' | 'ueber' | 'partner' | 'recht';

const IconBookings = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
    <polyline points="14 2 14 8 20 8"/>
    <line x1="16" y1="13" x2="8" y2="13"/>
    <line x1="16" y1="17" x2="8" y2="17"/>
    <polyline points="10 9 9 9 8 9"/>
  </svg>
);

const IconCalendar = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
    <line x1="16" y1="2" x2="16" y2="6"/>
    <line x1="8" y1="2" x2="8" y2="6"/>
    <line x1="3" y1="10" x2="21" y2="10"/>
  </svg>
);

const IconCMS = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
);

const IconLogout = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
    <polyline points="16 17 21 12 16 7"/>
    <line x1="21" y1="12" x2="9" y2="12"/>
  </svg>
);

const IconExternal = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
    <polyline points="15 3 21 3 21 9"/>
    <line x1="10" y1="14" x2="21" y2="3"/>
  </svg>
);

const ANLASS_SEITEN = [
  { id: 'hochzeiten', name: 'Hochzeiten' }, { id: 'firmenfeiern', name: 'Firmenfeiern' }, { id: 'geburtstage', name: 'Geburtstage' },
  { id: 'club-bar', name: 'Club & Bar' }, { id: 'maturabaelle', name: 'Maturabälle' }, { id: 'zeltfeste', name: 'Zelt- & Vereinsfeste' },
];
const TABS: Tab[] = ['dashboard', 'bookings', 'calendar', 'startseite', 'anlaesse', 'ueber', 'partner', 'recht'];

const IconDashboard = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>
  </svg>
);
const IconKunden = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>
  </svg>
);
const IconZahnrad = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>
  </svg>
);
const Pfeil = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>;

type Eintrag = { label: string; tab?: Tab; bereich?: string; bh?: string; aktion?: string };
type Gruppe = { id: string; label: string; Icon: React.FC; eintraege: Eintrag[] };

const IconEuro = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 7a7 7 0 1 0 0 10M4 10h10M4 14h10"/>
  </svg>
);
const IconMenue = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
);
const IconZu = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
);

const GRUPPEN: Gruppe[] = [
  { id: 'buchungen', label: 'Buchungen', Icon: IconBookings, eintraege: [
    { label: 'Anfragen', tab: 'bookings' },
    { label: 'Gigs', bh: 'gigs' },
  ] },
  { id: 'kalender', label: 'Kalender', Icon: IconCalendar, eintraege: [
    { label: 'Terminkalender', bh: 'kalender' },
    { label: 'Webseiten-Kalender', tab: 'calendar' },
  ] },
  { id: 'buchhaltung', label: 'Buchhaltung', Icon: IconEuro, eintraege: [
    { label: 'Angebote', bh: 'gigs', aktion: 'kommend' },
    { label: 'Rechnungen', bh: 'gigs', aktion: 'offen' },
    { label: 'Einnahmen', bh: 'auswertung', aktion: 'einnahmen' },
    { label: 'Ausgaben', bh: 'belege' },
    { label: 'Statistiken', bh: 'kennzahlen' },
    { label: 'Kassa', bh: 'kassa' },
    { label: 'Privat', bh: 'privat' },
    { label: 'Anlagen', bh: 'anlagen' },
    { label: 'Technik', bh: 'technik' },
    { label: 'Musik', bh: 'musik' },
    { label: 'Sparen', bh: 'sparen' },
    { label: 'Auswertung', bh: 'auswertung' },
  ] },
  { id: 'webseite', label: 'Webseite', Icon: IconCMS, eintraege: [
    { label: 'Startseite', tab: 'startseite' },
    { label: 'Anlässe', tab: 'anlaesse' },
    { label: 'Pakete', tab: 'startseite', bereich: 'bereich-pakete' },
    { label: 'Über mich', tab: 'ueber' },
    { label: 'Partner', tab: 'partner' },
    { label: 'Bewertungen', tab: 'startseite', bereich: 'bereich-bewertungen' },
    { label: 'Rechtliches', tab: 'recht' },
  ] },
];
// Unterseiten der Buchhaltung, die zu einem Menüpunkt gehören (wie in der Buchhaltung selbst)
const BH_PUNKT: Record<string, string> = { gig: 'gigs', kunde: 'kunden', kundenwert: 'kunden', verm: 'technik', location: 'technik', fahrten: 'kassa', steuer: 'auswertung', versicherungen: 'einstellungen', notfall: 'einstellungen', mehr: 'gigs' };
// Aktion aus dem Dashboard → passende Buchhaltungs-Seite, auf der das Fenster aufgeht
const AKTION_SEITE: Record<string, string> = { ausgabe: 'belege', sperre: 'kalender', kundeNeu: 'kunden', offen: 'gigs', kommend: 'gigs', vergangen: 'gigs', alle: 'gigs', einnahmen: 'auswertung' };

export default function AdminDashboard({ buchhaltungAn = true }: { buchhaltungAn?: boolean }) {
  const [route, setRoute] = useState('');
  const [oeffne, setOeffne] = useState<{ id?: number; filter?: string; n: number }>({ n: 0 });
  const [bhAn, setBhAn] = useState(false);
  const [menue, setMenue] = useState(false);
  const [offen, setOffen] = useState<string[]>([]);
  const router = useRouter();
  const dash = useDashboard();

  const base = route.split('-')[0];
  const tab: Tab | 'bh' = route === '' ? 'dashboard' : TABS.includes(route as Tab) ? route as Tab : 'bh';
  const bhPunkt = tab === 'bh' ? (BH_PUNKT[base] || base) : '';

  // Seite in der Adresse (#bookings, #gigs …), damit Zurück-Taste und Lesezeichen funktionieren
  useEffect(() => {
    // alte Links /admin?aktion=… ohne Seite: in der Buchhaltung öffnen
    const a = new URLSearchParams(location.search).get('aktion');
    if (a && !location.hash && AKTION_SEITE[a]) history.replaceState(null, '', location.pathname + location.search + '#' + AKTION_SEITE[a]);
    // die Übersicht der Buchhaltung steckt jetzt im Dashboard
    const lies = () => { if (location.hash === '#start') history.replaceState(null, '', location.pathname + location.search); setRoute(location.hash.slice(1)); };
    lies(); window.addEventListener('hashchange', lies); window.addEventListener('popstate', lies);
    try { setOffen(JSON.parse(localStorage.getItem('adm-menue') || '[]')); } catch { /* egal */ }
    return () => { window.removeEventListener('hashchange', lies); window.removeEventListener('popstate', lies); };
  }, []);
  // Buchhaltung gleich laden: Übersicht und „Heute“ stehen auch im Dashboard
  useEffect(() => { if (buchhaltungAn) setBhAn(true); }, [buchhaltungAn]);

  const aktiv = (e: Eintrag) => !e.aktion && !e.bereich && (e.tab ? e.tab === tab : e.bh === bhPunkt);
  // Gruppe mit der aktuellen Seite automatisch aufklappen
  useEffect(() => {
    const g = GRUPPEN.find(g => g.eintraege.some(aktiv));
    if (g) setOffen(o => o.includes(g.id) ? o : [...o, g.id]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);
  const klappe = (id: string) => setOffen(o => { const n = o.includes(id) ? o.filter(x => x !== id) : [...o, id]; try { localStorage.setItem('adm-menue', JSON.stringify(n)); } catch { /* egal */ } return n; });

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
  }, []);

  const zuBereich = (id: string) => { let n = 0; const t = setInterval(() => { const el = document.getElementById(id) as HTMLDetailsElement | null; if (el || ++n > 100) { clearInterval(t); if (el) { if ('open' in el) el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } } }, 100); };

  const gehe = useCallback((z: Ziel) => {
    if (z.buchhaltung) {
      if (z.buchhaltung.startsWith('?aktion=')) { const a = z.buchhaltung.slice(8); zeigeBh(AKTION_SEITE[a] ?? null, a); }
      else zeigeBh(z.buchhaltung.replace(/^#/, ''));
      return;
    }
    if (z.aufgabe) {
      const { einst, speichern } = dash;
      if (einst.aus.includes('aufgaben') || einst.zu.includes('aufgaben')) speichern({ aus: einst.aus.filter(x => x !== 'aufgaben'), zu: einst.zu.filter(x => x !== 'aufgaben') });
      setTab('dashboard');
      setTimeout(() => { const el = document.getElementById('db-aufgaben'); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); (el?.querySelector('input[aria-label="Neue Aufgabe"]') as HTMLInputElement | null)?.focus({ preventScroll: true }); }, 150);
      return;
    }
    if (z.bereich) { setTab('dashboard'); zuBereich('db-' + z.bereich); return; }
    if (z.tab && TABS.includes(z.tab as Tab)) { setOeffne(o => ({ id: z.id, filter: z.filter, n: o.n + 1 })); setTab(z.tab as Tab); }
  }, [dash, setTab, zeigeBh]);

  const waehle = (e: Eintrag) => {
    setMenue(false);
    if (e.tab) { setTab(e.tab); if (e.bereich) zuBereich(e.bereich); }
    else if (e.bh) zeigeBh(e.bh, e.aktion);
  };

  const logout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.push('/admin/login');
    router.refresh();
  };

  // Menü am Handy: mit Escape schließen, Seite dahinter nicht scrollen
  useEffect(() => {
    if (!menue) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenue(false); };
    document.addEventListener('keydown', esc); document.body.classList.add('adm-menue-offen');
    return () => { document.removeEventListener('keydown', esc); document.body.classList.remove('adm-menue-offen'); };
  }, [menue]);

  const punkt = (e: Eintrag, Icon?: React.FC) => (
    <button key={e.label} type="button" onClick={() => waehle(e)} aria-current={aktiv(e) ? 'page' : undefined}>{Icon && <Icon />}{e.label}</button>
  );

  return (
    <div className="adm">
      <a className="adm-skip" href="#adm-inhalt">Zum Inhalt springen</a>
      <header className="adm-hd">
        <div className="adm-hd-in">
          <a className="adm-logo" href="/admin" onClick={e => { e.preventDefault(); setMenue(false); setTab('dashboard'); }} aria-label="DJ RAPHX Admin, zum Dashboard">DJ RAPHX<small>Admin</small></a>

          <button type="button" className="adm-menue-knopf" onClick={() => setMenue(!menue)} aria-expanded={menue} aria-controls="adm-nav" aria-label={menue ? 'Menü schließen' : 'Menü öffnen'}>{menue ? <IconZu /> : <IconMenue />}</button>

          <nav id="adm-nav" className={'adm-nav' + (menue ? ' offen' : '')} aria-label="Admin-Menü">
            {punkt({ label: 'Dashboard', tab: 'dashboard' }, IconDashboard)}
            {GRUPPEN.slice(0, 2).map(g => <MenueGruppe key={g.id} g={g} offen={offen.includes(g.id)} klappe={klappe} aktiv={aktiv} punkt={punkt} />)}
            {punkt({ label: 'Kunden', bh: 'kunden' }, IconKunden)}
            {GRUPPEN.slice(2).map(g => <MenueGruppe key={g.id} g={g} offen={offen.includes(g.id)} klappe={klappe} aktiv={aktiv} punkt={punkt} />)}
            {punkt({ label: 'Einstellungen', bh: 'einstellungen' }, IconZahnrad)}
            <a className="adm-extern" href="/" target="_blank" rel="noopener" onClick={() => setMenue(false)}><IconExternal />Webseite öffnen</a>
          </nav>
          {menue && <div className="adm-nav-bg" onClick={() => setMenue(false)} aria-hidden="true" />}

          <div className="adm-act">
            <Glocke dash={dash} gehe={gehe} />
            <button type="button" className="leise" onClick={logout} aria-label="Abmelden"><IconLogout /><span className="txt">Abmelden</span></button>
          </div>
        </div>
      </header>

      <main className="adm-main" id="adm-inhalt">
        <Uhr />
        {tab === 'dashboard' && <AdminUebersicht dash={dash} gehe={gehe} />}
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
        {/* Buchhaltung bleibt geladen (auf anderen Seiten nur ausgeblendet; Fenster und Meldungen bleiben sichtbar) */}
        {tab === 'bh' && !buchhaltungAn && (
          <section className="adm-card" style={{ padding: 24 }}>
            <h1 style={{ marginTop: 0 }}>Buchhaltung gesperrt</h1>
            <p>Auf dem Server ist noch kein eigenes Admin-Passwort gesetzt. Bitte in Vercel die Umgebungsvariable ADMIN_PASSWORD_HASH setzen.</p>
          </section>
        )}
        {bhAn && buchhaltungAn && <div className={'adm-bh' + (tab !== 'bh' ? ' adm-bh-aus' : '')}><Buchhaltung fremdeRouten={TABS} /></div>}
      </main>
    </div>
  );
}

function MenueGruppe({ g, offen, klappe, aktiv, punkt }: { g: Gruppe; offen: boolean; klappe: (id: string) => void; aktiv: (e: Eintrag) => boolean; punkt: (e: Eintrag) => React.ReactNode }) {
  const drin = g.eintraege.some(aktiv);
  return (
    <div className={'adm-gruppe' + (offen ? ' offen' : '')}>
      <button type="button" className={'adm-gruppe-kopf' + (drin ? ' drin' : '')} onClick={() => klappe(g.id)} aria-expanded={offen} aria-controls={'adm-g-' + g.id}><g.Icon />{g.label}<Pfeil /></button>
      <div className="adm-sub" id={'adm-g-' + g.id} hidden={!offen}>{g.eintraege.map(e => punkt(e))}</div>
    </div>
  );
}
