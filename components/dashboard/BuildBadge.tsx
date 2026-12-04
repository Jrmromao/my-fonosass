'use client';

import { useAdminReleases } from '@/hooks/useAdminReleases';

/**
 * "v0.1 · eb29062" on the release itself, "v0.1+3 · e8f5aef" when the code
 * is 3 commits after the tag. Rendered only inside the admin page.
 */
export function BuildBadge() {
  const { data } = useAdminReleases();
  const build = data?.build;
  const ahead = build?.ahead && build.ahead > 0 ? `+${build.ahead}` : '';
  const parts = [
    build?.version ? `v${build.version}${ahead}` : null,
    build?.commit,
  ].filter(Boolean);
  if (parts.length === 0) return null;

  return (
    <p
      className="self-start rounded-full bg-white/70 px-3 py-1 font-mono text-xs font-semibold text-violet-950 dark:bg-neutral-900/60 dark:text-violet-100 lg:self-end"
      title="Versão da última release, commits depois dela (+N) e o commit em execução"
    >
      {parts.join(' · ')}
    </p>
  );
}
