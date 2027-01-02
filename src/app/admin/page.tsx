import { isAdminAuthenticated } from '@/lib/auth';
import { redirect } from 'next/navigation';
import './buchhaltung/buchhaltung.css';
import './admin.css';
import { passwortGesetzt } from '@/lib/buchhaltung-server';
import AdminDashboard from '@/components/admin/AdminDashboard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'DJ RAPHX Studio', robots: { index: false, follow: false } };

export default async function AdminPage() {
  const authed = await isAdminAuthenticated();
  if (!authed) redirect('/admin/login');
  return <AdminDashboard buchhaltungAn={passwortGesetzt()} />;
}
