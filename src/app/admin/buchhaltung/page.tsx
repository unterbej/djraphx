import type { Metadata, Viewport } from 'next';
import { redirect } from 'next/navigation';
import { isAdminAuthenticated } from '@/lib/auth';
import { passwortGesetzt } from '@/lib/buchhaltung-server';
import Buchhaltung from '@/components/admin/buchhaltung/Buchhaltung';
import './buchhaltung.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'DJ RaphX Buchhaltung',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'Buchhaltung', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = {
  themeColor: '#05060d',
  viewportFit: 'cover',
};

export default async function BuchhaltungPage() {
  if (!(await isAdminAuthenticated())) redirect('/admin/login');

  if (!passwortGesetzt()) {
    return (
      <div className="bh">
        <main>
          <section className="startcard card">
            <h1>Buchhaltung gesperrt</h1>
            <p>
              Auf dem Server ist noch kein eigenes Admin-Passwort gesetzt. Das Standard-Passwort steht im
              öffentlichen GitHub-Code – deshalb bleibt die Buchhaltung gesperrt, bis du in Vercel die
              Umgebungsvariable <code>ADMIN_PASSWORD_HASH</code> gesetzt hast.
            </p>
            <div className="row"><a className="btn grad" href="/admin">Zurück zum Admin</a></div>
          </section>
        </main>
      </div>
    );
  }

  return <Buchhaltung />;
}
