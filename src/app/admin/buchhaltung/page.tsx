import { redirect } from 'next/navigation';

// Die Buchhaltung ist jetzt im Admin eingebaut (/admin#start, #gigs …).
// Alte Links und Lesezeichen leiten dorthin weiter; der Teil nach # bleibt beim Weiterleiten erhalten.
export const dynamic = 'force-dynamic';

export default async function BuchhaltungPage({ searchParams }: { searchParams: Promise<{ aktion?: string }> }) {
  const { aktion } = await searchParams;
  const erlaubt = /^[a-zA-Z]{1,30}$/.test(aktion || '');
  redirect(erlaubt ? `/admin?aktion=${aktion}` : '/admin');
}
