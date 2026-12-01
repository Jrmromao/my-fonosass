import { redirect } from 'next/navigation';

// Old English URL (bookmarks, emails, the "Revisar" link in older builds).
// Administração now lives at /painel/administracao with Portuguese tabs.
const OLD_TABS: Record<string, string> = {
  activities: 'atividades',
  review: 'revisao',
  analytics: 'estatisticas',
  ferramentas: 'ferramentas',
};

export default async function OldResourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { tab } = await searchParams;
  const next = typeof tab === 'string' ? OLD_TABS[tab] : undefined;
  redirect(
    next ? `/painel/administracao?tab=${next}` : '/painel/administracao'
  );
}
