'use client';

import { useQuery } from '@tanstack/react-query';

export interface Release {
  id: string;
  title: string;
  version: string | null;
  summary: string;
  sections: { title: string; items: string[] }[];
}

export interface BuildInfo {
  version: string | null;
  commit: string | null;
  /** Commits after the version's tag; null when unknown. */
  ahead: number | null;
}

interface AdminReleases {
  releases: Release[];
  build: BuildInfo;
}

/** Release notes and the running version/commit (admin only endpoint). */
export function useAdminReleases() {
  return useQuery<AdminReleases>({
    queryKey: ['admin-releases'],
    queryFn: async () => {
      const res = await fetch('/api/admin/releases');
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error('releases');
      return {
        releases: json.data.releases ?? [],
        build: json.data.build ?? { version: null, commit: null, ahead: null },
      };
    },
    staleTime: 5 * 60_000,
  });
}
