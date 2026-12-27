'use client';

import type { MyClinic, ReceivedInvite } from '@/lib/clinics/team';
import { isClinicsEnabled } from '@/lib/features';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { focusRing, formatDateBR, getJson } from './clientApi';
import { openQuestion } from './MyClinics';

/**
 * Banner on every panel page (docs/specs/clinicas, R4d): a clinic stopped
 * paying and she has not answered yet, or an invitation is waiting.
 */
export function ClinicAccessBanner() {
  const pathname = usePathname();
  const enabled = isClinicsEnabled();
  const { data } = useQuery({
    queryKey: ['clinic-invites'],
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const body = await getJson<{
        invites: ReceivedInvite[];
        clinics: MyClinic[];
      }>('/api/painel/convites-clinica');
      return body.success ? (body.data ?? null) : null;
    },
  });
  // The full block is on the public profile page itself.
  if (!enabled || !data || pathname?.startsWith('/painel/perfil-publico'))
    return null;

  const question = data.clinics.find(openQuestion);
  const invite = data.invites[0];
  if (!question && !invite) return null;

  return (
    <div
      role="status"
      className="mx-4 mt-4 rounded-2xl bg-sun-100 dark:bg-sun-500/15 px-4 py-3 text-sm text-neutral-900 dark:text-neutral-100"
    >
      {question ? (
        <>
          A {question.clinicName} deixou de pagar o seu acesso. Ele continua até{' '}
          {formatDateBR(question.accessUntil!)}.{' '}
        </>
      ) : (
        <>
          {invite.billingChange
            ? `A ${invite.clinicName} quer pagar o seu acesso. `
            : `Você recebeu um convite da ${invite.clinicName}. `}
        </>
      )}
      <Link
        href="/painel/perfil-publico#clinicas"
        className={`rounded-sm font-semibold underline underline-offset-2 ${focusRing}`}
      >
        {question ? 'Quer continuar? Escolha aqui' : 'Ver convite'}
      </Link>
    </div>
  );
}
