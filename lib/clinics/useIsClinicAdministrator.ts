'use client';

import type { MyClinic } from '@/lib/clinics/team';
import { isClinicsEnabled } from '@/lib/features';
import { useQuery } from '@tanstack/react-query';

/**
 * Whether the signed-in user administers a clinic, to show "Minha clínica" in
 * the menu. Display only: every route checks the role on the server. Shares
 * the cache of the clinic banner.
 */
export function useIsClinicAdministrator(): boolean {
  const { data } = useQuery<{ clinics: MyClinic[] } | null>({
    queryKey: ['clinic-invites'],
    enabled: isClinicsEnabled(),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const res = await fetch('/api/painel/convites-clinica');
      const body = await res.json();
      return body.success ? (body.data ?? null) : null;
    },
  });
  return !!data?.clinics?.some(
    (c) => c.role === 'ADMIN' && c.status === 'ACTIVE'
  );
}
