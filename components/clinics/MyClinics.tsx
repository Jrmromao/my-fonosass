'use client';

import type { MyClinic, ReceivedInvite } from '@/lib/clinics/team';
import { profilePath } from '@/lib/public-profile/options';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  CARD,
  formatDateBR,
  getJson,
  GHOST,
  H2,
  PRIMARY,
  SECONDARY,
  useSend,
} from './clientApi';
import { BusyLabel } from '@/components/ui/busy-label';
import { useConfirm } from '@/components/ui/use-confirm';
import { notify } from '@/lib/ui/notify';

interface Data {
  invites: ReceivedInvite[];
  clinics: MyClinic[];
}

export const DELETE_ACCOUNT_HREF = '/painel/perfil?tab=privacidade';

/** Open "quer continuar?" question (R4d). */
export function openQuestion(c: MyClinic): boolean {
  return (
    !!c.continuationAskedAt &&
    !c.continuationChoice &&
    !!c.accessUntil &&
    new Date(c.accessUntil) > new Date()
  );
}

/**
 * The professional's side (R3, R4, R4c, R4d): invitations to accept,
 * "Clínicas onde atendo", and the question when a clinic stops paying.
 * Renders nothing when there is nothing to show.
 */
export function MyClinics() {
  const send = useSend();
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const [confirm, confirmDialog] = useConfirm();

  const reload = useCallback(async () => {
    const body = await getJson<Data>('/api/painel/convites-clinica');
    if (body.success && body.data) setData(body.data);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  if (!data || (data.invites.length === 0 && data.clinics.length === 0))
    return null;

  const run = async (key: string, url: string, body?: unknown, ok?: string) => {
    setBusy(key);
    const res = await send(url, 'POST', body);
    setBusy(null);
    if (res.success) {
      if (ok) notify.success(ok);
      await reload();
    } else {
      notify.error(res.error);
    }
  };

  const subscribe = async () => {
    setBusy('subscribe');
    const res = await send<never>('/api/stripe/create-checkout', 'POST', {
      interval: 'monthly',
      origin: 'clinic',
    }).catch(() => null);
    // This route answers { url } (not the apiOk shape).
    const url = (res as unknown as { url?: string } | null)?.url;
    if (url) {
      window.location.href = url;
      return;
    }
    setBusy(null);
    notify.error('Não foi possível abrir o pagamento.', 'Tente de novo.');
  };

  return (
    <section
      id="clinicas"
      className={`mx-auto mt-6 w-[calc(100%-2rem)] max-w-2xl space-y-5 sm:w-[calc(100%-4rem)] xl:max-w-6xl ${CARD}`}
      aria-labelledby="clinicas-titulo"
    >
      <h2 id="clinicas-titulo" className={H2}>
        Clínicas
      </h2>

      {data.clinics.filter(openQuestion).map((c) => (
        <div
          key={`q-${c.id}`}
          className="rounded-2xl bg-sun-100 dark:bg-sun-500/15 p-4 text-neutral-900 dark:text-neutral-100"
        >
          <p className="font-semibold">
            A {c.clinicName} deixou de pagar o seu acesso. Ele continua até{' '}
            {formatDateBR(c.accessUntil!)}. Quer continuar?
          </p>
          <ul className="mt-2 space-y-1 text-sm text-neutral-800 dark:text-neutral-100">
            <li>
              {c.canKeepOwn
                ? 'Manter minha assinatura: desfazemos o cancelamento agendado e nada muda.'
                : `Assinar por conta própria: a primeira cobrança só acontece em ${formatDateBR(c.accessUntil!)}.`}
            </li>
            <li>
              Conta gratuita: sua conta, atividades, perfil e @ ficam guardados.
              O perfil público sai do ar até você voltar a ter acesso.
            </li>
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            {c.canKeepOwn ? (
              <button
                type="button"
                className={PRIMARY}
                disabled={busy !== null}
                onClick={() =>
                  run(
                    c.id,
                    `/api/painel/clinicas/${c.clinicId}/manter-assinatura`,
                    undefined,
                    'Assinatura mantida.'
                  )
                }
              >
                Manter minha assinatura
              </button>
            ) : (
              <button
                type="button"
                className={PRIMARY}
                disabled={busy !== null}
                onClick={subscribe}
              >
                <BusyLabel busy={busy === 'subscribe'} busyText="Abrindo…">
                  Assinar por conta própria
                </BusyLabel>
              </button>
            )}
            <button
              type="button"
              className={SECONDARY}
              disabled={busy !== null}
              onClick={() =>
                run(
                  c.id,
                  `/api/painel/clinicas/${c.clinicId}/continuar`,
                  { choice: 'FREE_ACCOUNT' },
                  'Combinado. Sua conta continua gratuita depois da data.'
                )
              }
            >
              Continuar com a conta gratuita
            </button>
            <Link href={DELETE_ACCOUNT_HREF} className={GHOST}>
              Excluir minha conta
            </Link>
          </div>
          <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-300">
            Se você não escolher, a conta continua gratuita. Nada é apagado nem
            cobrado sem você pedir.
          </p>
        </div>
      ))}

      {data.invites.map((inv) => {
        const needsConfirm =
          !!inv.ownSubscriptionEndsAt || inv.ownSubscriptionOverdue;
        return (
          <div
            key={inv.id}
            className="rounded-2xl border border-neutral-200 p-4 dark:border-neutral-700"
          >
            <p className="font-semibold text-neutral-900 dark:text-neutral-100">
              {inv.billingChange
                ? `A ${inv.clinicName} quer pagar o seu acesso`
                : `Convite da ${inv.clinicName}`}
            </p>
            <p className="mt-1 text-sm text-neutral-700 dark:text-neutral-200">
              {inv.billing === 'CLINIC'
                ? 'A clínica paga o seu acesso completo enquanto você estiver na equipe.'
                : 'Você aparece na equipe da clínica e mantém a sua própria assinatura.'}{' '}
              Sua conta e seu perfil continuam sendo seus. A página da clínica
              mostra os dados do seu perfil público, e o contato por ela vai
              para o WhatsApp da clínica.
            </p>
            {needsConfirm && (
              <div className="mt-3 rounded-xl bg-sun-100 dark:bg-sun-500/15 p-3 text-sm text-neutral-900 dark:text-neutral-100">
                {inv.ownSubscriptionOverdue ? (
                  <p>
                    Sua assinatura tem um pagamento pendente. Ao aceitar, ela é
                    cancelada agora e essa cobrança deixa de existir. Seu acesso
                    passa a ser pela clínica.
                  </p>
                ) : (
                  <p>
                    Sua assinatura será cancelada em{' '}
                    <strong>{formatDateBR(inv.ownSubscriptionEndsAt!)}</strong>,
                    no fim do período já pago. Não haverá novas cobranças nem
                    reembolso. Depois disso, seu acesso continua pela clínica.
                  </p>
                )}
                <label className="mt-2 flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-coral-700"
                    checked={!!confirmed[inv.id]}
                    onChange={(e) =>
                      setConfirmed((s) => ({
                        ...s,
                        [inv.id]: e.target.checked,
                      }))
                    }
                  />
                  Entendi e quero que a clínica passe a pagar o meu acesso.
                </label>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className={PRIMARY}
                disabled={busy !== null || (needsConfirm && !confirmed[inv.id])}
                onClick={() =>
                  run(
                    inv.id,
                    `/api/painel/convites-clinica/${inv.id}/aceitar`,
                    needsConfirm ? { confirmOwnCancel: true } : {},
                    'Pronto, você está na equipe.'
                  )
                }
              >
                <BusyLabel busy={busy === inv.id} busyText="Aceitando…">
                  Aceitar
                </BusyLabel>
              </button>
              {needsConfirm && !inv.billingChange && (
                <button
                  type="button"
                  className={SECONDARY}
                  disabled={busy !== null}
                  onClick={() =>
                    run(
                      inv.id,
                      `/api/painel/convites-clinica/${inv.id}/aceitar`,
                      { keepOwn: true },
                      'Pronto, você está na equipe e continua com a sua assinatura.'
                    )
                  }
                >
                  Entrar e manter a minha assinatura
                </button>
              )}
              <button
                type="button"
                className={SECONDARY}
                disabled={busy !== null}
                onClick={() =>
                  run(inv.id, `/api/painel/convites-clinica/${inv.id}/recusar`)
                }
              >
                Recusar
              </button>
            </div>
            <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
              Vale até {formatDateBR(inv.expiresAt)}.
            </p>
          </div>
        );
      })}

      {data.clinics.length > 0 && (
        <div>
          <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            Clínicas onde atendo
          </h3>
          <ul className="mt-2 divide-y divide-neutral-100 dark:divide-neutral-800">
            {data.clinics.map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div>
                  <Link
                    href={profilePath(c.clinicHandle)}
                    className="font-semibold text-neutral-900 underline-offset-2 hover:underline dark:text-neutral-100"
                  >
                    {c.clinicName}
                  </Link>
                  <p className="text-sm text-neutral-600 dark:text-neutral-300">
                    {c.status === 'ENDED'
                      ? 'Você saiu desta equipe.'
                      : c.billing === 'CLINIC'
                        ? 'A clínica paga o seu acesso.'
                        : 'Só vinculada: você paga a sua assinatura.'}
                    {c.accessUntil
                      ? ` Acesso pela clínica até ${formatDateBR(c.accessUntil)}.`
                      : ''}
                  </p>
                </div>
                <div className="flex gap-1">
                  {c.canKeepOwn && !openQuestion(c) && (
                    <button
                      type="button"
                      className={GHOST}
                      disabled={busy !== null}
                      onClick={() =>
                        run(
                          c.id,
                          `/api/painel/clinicas/${c.clinicId}/manter-assinatura`,
                          undefined,
                          'Assinatura mantida.'
                        )
                      }
                    >
                      Manter minha assinatura
                    </button>
                  )}
                  {c.status === 'ACTIVE' && (
                    <button
                      type="button"
                      className={GHOST}
                      disabled={busy !== null}
                      onClick={async () => {
                        if (
                          await confirm({
                            title: `Sair da equipe da ${c.clinicName}?`,
                            description:
                              'Você sai da página da clínica. Se a clínica pagava o seu acesso, ele continua por 14 dias.',
                            confirmText: 'Sair da equipe',
                            destructive: true,
                          })
                        ) {
                          void run(
                            c.id,
                            `/api/painel/clinicas/${c.clinicId}/sair`,
                            undefined,
                            'Você saiu da equipe.'
                          );
                        }
                      }}
                    >
                      Sair
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {confirmDialog}
    </section>
  );
}
