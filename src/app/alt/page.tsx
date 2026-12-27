import { getCmsContent } from '@/lib/cms';
import { getBlocks } from '@/lib/blocks/data';
import type { Metadata } from 'next';
import DJPage from '@/components/DJPage';

// Gesicherte alte Startseite (bis 27.12.2026 unter djraphx.at). Bleibt erreichbar, wird aber nicht von Google aufgenommen.
export const metadata: Metadata = {
  title: 'DJ RAPHX – alte Website',
  alternates: { canonical: '/alt' },
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function AlteStartseite() {
  const [cms, blocks] = await Promise.all([getCmsContent(), getBlocks('home')]);
  return <DJPage cms={cms} blocks={blocks} />;
}
