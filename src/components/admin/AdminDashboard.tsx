'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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

const IconBuchhaltung = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>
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

type MenuEintrag = { label: string; tab?: Tab; bereich?: string; href?: string };
const BUCHHALTUNG: MenuEintrag[] = [
  { label: 'Übersicht', href: '/admin/buchhaltung#start' },
  { label: 'Angebote', href: '/admin/buchhaltung?aktion=kommend' },
  { label: 'Rechnungen', href: '/admin/buchhaltung?aktion=offen' },
  { label: 'Einnahmen', href: '/admin/buchhaltung#auswertung' },
  { label: 'Ausgaben', href: '/admin/buchhaltung#belege' },
  { label: 'Statistiken', href: '/admin/buchhaltung#kennzahlen' },
];
const WEBSEITE: MenuEintrag[] = [
  { label: 'Startseite', tab: 'startseite' },
  { label: 'Anlässe', tab: 'anlaesse' },
  { label: 'Pakete', tab: 'startseite', bereich: 'bereich-pakete' },
  { label: 'Über mich', tab: 'ueber' },
  { label: 'Partner', tab: 'partner' },
  { label: 'Bewertungen', tab: 'startseite', bereich: 'bereich-bewertungen' },
  { label: 'Rechtliches', tab: 'recht' },
];

// Aufklappmenü; die Liste liegt „fixed“, damit sie in der waagrecht scrollbaren Handy-Navigation nicht abgeschnitten wird
function Dropdown({ label, Icon, eintraege, aktiv, waehle }: { label: string; Icon: React.FC; eintraege: MenuEintrag[]; aktiv: boolean; waehle: (e: MenuEintrag) => void }) {
  const [offen, setOffen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const btn = useRef<HTMLButtonElement>(null), liste = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!offen) return;
    const zu = (e: Event) => { const t = e.target as Node; if (!btn.current?.contains(t) && !liste.current?.contains(t)) setOffen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOffen(false); btn.current?.focus(); } };
    const weg = () => setOffen(false);
    document.addEventListener('mousedown', zu); document.addEventListener('keydown', esc); window.addEventListener('resize', weg);
    document.querySelector('.adm-nav')?.addEventListener('scroll', weg); document.querySelector('.adm-hd-in')?.addEventListener('scroll', weg);
    return () => { document.removeEventListener('mousedown', zu); document.removeEventListener('keydown', esc); window.removeEventListener('resize', weg); document.querySelector('.adm-nav')?.removeEventListener('scroll', weg); document.querySelector('.adm-hd-in')?.removeEventListener('scroll', weg); };
  }, [offen]);
  const auf = () => {
    const r = btn.current!.getBoundingClientRect();
    // Seitenleiste (breite Bildschirme): Menü rechts neben dem Punkt, sonst darunter
    if (window.matchMedia('(min-width: 1024px)').matches) setPos({ left: r.right + 10, top: Math.max(8, Math.min(r.top, window.innerHeight - (eintraege.length * 42 + 20))) });
    else setPos({ left: Math.min(r.left, window.innerWidth - 230), top: r.bottom + 6 });
    setOffen(!offen);
  };
  return (
    <>
      <button ref={btn} type="button" onClick={auf} aria-expanded={offen} aria-haspopup="true" aria-current={aktiv ? 'page' : undefined}><Icon />{label}<Pfeil /></button>
      {offen && (
        <div ref={liste} className="adm-drop" style={{ left: pos.left, top: pos.top }} role="menu">
          {eintraege.map(e => e.href
            ? <a key={e.label} role="menuitem" href={e.href}>{e.label}</a>
            : <button key={e.label} role="menuitem" type="button" onClick={() => { setOffen(false); waehle(e); }}>{e.label}</button>)}
        </div>
      )}
    </>
  );
}

export default function AdminDashboard() {
  const [tab, setTabState] = useState<Tab>('dashboard');
  const [oeffne, setOeffne] = useState<{ id?: number; filter?: string; n: number }>({ n: 0 });
  const router = useRouter();
  const dash = useDashboard();

  // Tab in der Adresse (#buchungen …), damit Zurück-Taste und Lesezeichen funktionieren
  useEffect(() => {
    const lies = () => { const h = location.hash.slice(1) as Tab; if (TABS.includes(h)) setTabState(h); else if (!h) setTabState('dashboard'); };
    lies(); window.addEventListener('hashchange', lies); return () => window.removeEventListener('hashchange', lies);
  }, []);
  const setTab = useCallback((t: Tab) => {
    setTabState(t);
    if (location.hash.slice(1) !== t) history.pushState(null, '', t === 'dashboard' ? location.pathname : `#${t}`);
    window.scrollTo(0, 0);
    if (t === 'dashboard') dash.lade();
  }, [dash]);

  const zuBereich = (id: string) => { let n = 0; const t = setInterval(() => { const el = document.getElementById(id) as HTMLDetailsElement | null; if (el || ++n > 100) { clearInterval(t); if (el) { if ('open' in el) el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } } }, 100); };

  const gehe = useCallback((z: Ziel) => {
    if (z.buchhaltung) { location.href = '/admin/buchhaltung' + (z.buchhaltung.startsWith('?') ? z.buchhaltung : '#' + z.buchhaltung); return; }
    if (z.aufgabe) {
      const { einst, speichern } = dash;
      if (einst.aus.includes('aufgaben') || einst.zu.includes('aufgaben')) speichern({ aus: einst.aus.filter(x => x !== 'aufgaben'), zu: einst.zu.filter(x => x !== 'aufgaben') });
      setTab('dashboard');
      setTimeout(() => { const el = document.getElementById('db-aufgaben'); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); (el?.querySelector('input[aria-label="Neue Aufgabe"]') as HTMLInputElement | null)?.focus({ preventScroll: true }); }, 150);
      return;
    }
    if (z.bereich) { setTab('dashboard'); zuBereich('db-' + z.bereich); return; }
    if (z.tab && TABS.includes(z.tab as Tab)) { setOeffne(o => ({ id: z.id, filter: z.filter, n: o.n + 1 })); setTab(z.tab as Tab); }
  }, [dash, setTab]);

  const waehle = (e: MenuEintrag) => { if (e.tab) { setTab(e.tab); if (e.bereich) zuBereich(e.bereich); } };

  const logout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.push('/admin/login');
    router.refresh();
  };

  const einfach = (id: Tab, label: string, Icon: React.FC) => (
    <button type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}><Icon />{label}</button>
  );

  return (
    <div className="adm">
      <a className="adm-skip" href="#adm-inhalt">Zum Inhalt springen</a>
      <header className="adm-hd">
        <div className="adm-hd-in">
          <a className="adm-logo" href="/admin" onClick={e => { e.preventDefault(); setTab('dashboard'); }} aria-label="DJ RAPHX Admin, zum Dashboard">DJ RAPHX<small>Admin</small></a>

          <nav className="adm-nav" aria-label="Admin-Menü">
            {einfach('dashboard', 'Dashboard', IconDashboard)}
            {einfach('bookings', 'Buchungen', IconBookings)}
            {einfach('calendar', 'Kalender', IconCalendar)}
            <a href="/admin/buchhaltung#kunden"><IconKunden />Kunden</a>
            <Dropdown label="Buchhaltung" Icon={IconBuchhaltung} eintraege={BUCHHALTUNG} aktiv={false} waehle={waehle} />
            <Dropdown label="Webseite" Icon={IconCMS} eintraege={WEBSEITE} aktiv={['startseite', 'anlaesse', 'ueber', 'partner', 'recht'].includes(tab)} waehle={waehle} />
            <a href="/admin/buchhaltung#einstellungen"><IconZahnrad />Einstellungen</a>
          </nav>

          <div className="adm-act">
            <Glocke dash={dash} gehe={gehe} />
            <a className="neben" href="/" target="_blank" rel="noopener" aria-label="Webseite in neuem Tab öffnen"><span className="txt">Webseite öffnen</span> <IconExternal /></a>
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
      </main>
    </div>
  );
}
