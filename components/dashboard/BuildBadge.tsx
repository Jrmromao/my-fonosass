'use client';

import { useAdminReleases } from '@/hooks/useAdminReleases';

/** "v0.1 · 2e133c2": what is running. Rendered only inside the admin page. */
export function BuildBadge() {
  const { data } = useAdminReleases();
  const parts = [
    data?.build.version ? `v${data.build.version}` : null,
    data?.build.commit,
  ].filter(Boolean);
  if (parts.length === 0) return null;

  return (
    <p
      className="self-start rounded-full bg-white/70 px-3 py-1 font-mono text-xs font-semibold text-violet-950 dark:bg-neutral-900/60 dark:text-violet-100 lg:self-end"
      title="Versão da release mais recente e commit em execução"
    >
      {parts.join(' · ')}
    </p>
  );
}
