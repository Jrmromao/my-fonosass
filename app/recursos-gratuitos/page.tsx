import { Metadata } from 'next';
import { SHARE_IMAGES } from '@/lib/shareImage';
import RecursosGratuitosClient from './RecursosGratuitosClient';

export const metadata: Metadata = {
  title: 'Recursos Gratuitos - Exercícios de Fonoaudiologia',
  description:
    'Baixe gratuitamente exercícios de fonoaudiologia, planilhas de avaliação, guias de desenvolvimento da fala e materiais didáticos para fonoaudiólogos.',
  keywords: [
    'recursos gratuitos fonoaudiologia',
    'exercícios fonoaudiológicos grátis',
    'materiais fonoaudiologia',
    'planilhas avaliação fala',
    'guias desenvolvimento linguagem',
    'exercícios crianças',
    'terapia da fala',
    'download grátis',
  ],
  openGraph: {
    title: 'Recursos Gratuitos - Exercícios de Fonoaudiologia',
    description:
      'Baixe gratuitamente exercícios de fonoaudiologia, planilhas de avaliação e guias de desenvolvimento da fala.',
    type: 'website',
    url: 'https://www.almanaquedafala.com.br/recursos-gratuitos',
    images: SHARE_IMAGES,
  },
  alternates: { canonical: '/recursos-gratuitos' },
  // The list is loaded in the browser and there are no published resources
  // yet, so crawlers only see "Carregando recursos...". Index it again (and
  // re-add it to app/sitemap.xml) once it has real content.
  robots: { index: false, follow: true },
};

export default function RecursosGratuitosPage() {
  return <RecursosGratuitosClient />;
}
