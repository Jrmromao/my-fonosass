import StartLanding from '@/components/landing/StartLanding';
import { getFreeSamples } from '@/lib/access';
import { toFreePreview } from '@/lib/freePreview';
import { logger } from '@/lib/logger';
import type { Metadata } from 'next';

// Shared on Instagram. Not indexed: the home page is the one for search.
export const metadata: Metadata = {
  title: 'Comece grátis',
  description:
    'Atividades de fonoaudiologia infantil prontas para imprimir, por fonema e por tema. Crie sua conta grátis.',
  robots: { index: false, follow: true },
};

export const revalidate = 3600;

export default async function StartPage() {
  const rows = await getFreeSamples().catch((error) => {
    logger.error('app', '[comecar] failed to load free activities', error);
    return [];
  });
  return <StartLanding freePreview={toFreePreview(rows)} />;
}
