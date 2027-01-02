import { isAdminAuthenticated } from '@/lib/auth';
import { redirect } from 'next/navigation';
import '../admin.css';
import AdminLogin from '@/components/admin/AdminLogin';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Anmelden · DJ RAPHX Studio', robots: { index: false, follow: false } };

export default async function LoginPage() {
  const authed = await isAdminAuthenticated();
  if (authed) redirect('/admin');
  return <AdminLogin />;
}
