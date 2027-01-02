'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import AdminBookings from './AdminBookings';
import AdminCalendar from './AdminCalendar';
import AdminStartseite from './AdminStartseite';
import AdminSeiten, { StartseitenReihenfolge } from './AdminSeiten';

// Die Tabs „Bewertungen“, „Galerie“, „Pakete“ und „Inhalte“ gehörten zur alten Website und sind
// ausgeblendet. Die neue Startseite wird im Tab „Startseite“ bearbeitet (inkl. Bewertungen und Pakete).
type Tab = 'bookings' | 'calendar' | 'startseite' | 'anlaesse' | 'ueber' | 'partner' | 'recht';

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

const IconReviews = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
  </svg>
);

const IconGallery = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2"/>
    <circle cx="8.5" cy="8.5" r="1.5"/>
    <polyline points="21 15 16 10 5 21"/>
  </svg>
);

const IconCMS = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
);

const IconPackages = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20.59 13.41 11 3.83A2 2 0 0 0 9.59 3.24H4a1 1 0 0 0-1 1v5.59a2 2 0 0 0 .59 1.41l9.58 9.58a2 2 0 0 0 2.83 0l4.59-4.59a2 2 0 0 0 0-2.83z"/>
    <circle cx="7.5" cy="7.5" r="1.5"/>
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

const tabs: { id: Tab; label: string; Icon: React.FC }[] = [
  { id: 'bookings',   label: 'Buchungen',  Icon: IconBookings },
  { id: 'calendar',   label: 'Kalender',   Icon: IconCalendar },
  { id: 'startseite', label: 'Startseite', Icon: IconCMS },
  { id: 'anlaesse',   label: 'Anlässe',    Icon: IconPackages },
  { id: 'ueber',      label: 'Über mich',  Icon: IconReviews },
  { id: 'partner',    label: 'Partner',    Icon: IconGallery },
  { id: 'recht',      label: 'Rechtliches', Icon: IconCMS },
];
const ANLASS_SEITEN = [
  { id: 'hochzeiten', name: 'Hochzeiten' }, { id: 'firmenfeiern', name: 'Firmenfeiern' }, { id: 'geburtstage', name: 'Geburtstage' },
  { id: 'club-bar', name: 'Club & Bar' }, { id: 'maturabaelle', name: 'Maturabälle' }, { id: 'zeltfeste', name: 'Zelt- & Vereinsfeste' },
];

export default function AdminDashboard() {
  const [tab, setTab] = useState<Tab>('bookings');
  const router = useRouter();

  const logout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.push('/admin/login');
    router.refresh();
  };

  return (
    <div className="adm">
      <header className="adm-hd">
        <div className="adm-hd-in">
          <a className="adm-logo" href="/admin" aria-label="DJ RAPHX Admin, Startseite des Admin-Bereichs">DJ RAPHX<small>Admin</small></a>

          <nav className="adm-nav" aria-label="Admin-Menü">
            {tabs.map(({ id, label, Icon }) => (
              <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}>
                <Icon />
                {label}
              </button>
            ))}
          </nav>

          <div className="adm-act">
            <a className="haupt" href="/admin/buchhaltung"><IconBuchhaltung /><span className="txt">Buchhaltung</span></a>
            <a className="neben" href="/" target="_blank" rel="noopener"><span className="txt">Webseite</span> <IconExternal /></a>
            <button type="button" className="leise" onClick={logout} aria-label="Abmelden"><IconLogout /><span className="txt">Abmelden</span></button>
          </div>
        </div>
      </header>

      <main className="adm-main">
        {tab === 'bookings' && <AdminBookings />}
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
