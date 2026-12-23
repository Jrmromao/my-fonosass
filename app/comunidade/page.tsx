import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { Metadata } from 'next';
import RecursosClient from './RecursosClient';

export const metadata: Metadata = {
  title: 'Recursos e Materiais',
  description:
    'Acesse biblioteca de exercícios, materiais didáticos e recursos para desenvolvimento da fala e linguagem.',
  alternates: { canonical: '/comunidade' },
  // No published resources yet, so the page has no content for search
  // engines. Index it again (and re-add it to app/sitemap.xml) once it does.
  robots: { index: false, follow: true },
};

export default function ComunidadePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50 dark:from-indigo-900 dark:via-indigo-800 dark:to-purple-900">
      <SharedNavbar />
      <main className="pt-24">
        <RecursosClient />
      </main>
      <LandingFooter />
    </div>
  );
}
