'use client';

import { EmptyState } from '@/components/panel/EmptyState';
import { Users } from 'lucide-react';
import type { TeamRow, TeamView } from '@/lib/clinics/team';
import { useState } from 'react';
import {
  CARD,
  FieldError,
  formatDateBR,
  GHOST,
  H2,
  inputClass,
  LABEL,
  PRIMARY,
  useSend,
} from './clientApi';
import { BusyLabel } from '@/components/ui/busy-label';
import { useConfirm } from '@/components/ui/use-confirm';
import { notify } from '@/lib/ui/notify';

const BILLING_LABEL = {
  CLINIC: 'A clínica paga',
  SELF: 'Só vincular',
} as const;

const BILLING_HINT = {
  CLINIC:
    'Ocupa uma vaga. A profissional tem acesso completo enquanto estiver na equipe.',
  SELF: 'Não ocupa vaga. A profissional aparece na equipe e paga a própria assinatura.',
} as const;

function rowStatus(m: TeamRow): string {
  if (m.status === 'INVITED') {
    return `Convite pendente até ${m.expiresAt ? formatDateBR(m.expiresAt) : ''}`;
  }
  if (m.pendingBilling === 'CLINIC') {
    return 'Aguardando ela aceitar "A clínica paga"';
  }
  if (m.accessUntil) {
    return `Acesso pago pela clínica até ${formatDateBR(m.accessUntil)}`;
  }
  if (m.ownSubscriptionEndsAt) {
    return `Assinatura própria até ${formatDateBR(m.ownSubscriptionEndsAt)}; depois, acesso pela clínica`;
  }
  if (m.acceptedAt) {
    return `Na equipe desde ${formatDateBR(m.acceptedAt)}`;
  }
  return 'Na equipe';
}

/** Team area of the owner panel (R3, R4, R4a, R4c). */
export function ClinicTeam({
  team,
  onChange,
  viewer = 'responsible',
}: {
  team: TeamView;
  onChange: () => Promise<void>;
  /** An administrator cannot touch who pays or who administers. */
  viewer?: 'responsible' | 'admin';
}) {
  const responsible = viewer === 'responsible';
  const send = useSend();
  const [email, setEmail] = useState('');
  const [billing, setBilling] = useState<'CLINIC' | 'SELF'>(
    viewer === 'responsible' ? 'CLINIC' : 'SELF'
  );
  const [fields, setFields] = useState<Record<string, string[] | undefined>>(
    {}
  );
  const [confirm, confirmDialog] = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const seatsFull = team.seatsUsed >= team.seatLimit;

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('invite');
    setFields({});
    const body = await send('/api/painel/clinica/convites', 'POST', {
      email,
      billing,
    });
    setBusy(null);
    if (body.success) {
      setEmail('');
      notify.success('Convite enviado por e-mail.', email.trim());
      await onChange();
    } else {
      setFields(body.fields ?? {});
      notify.error(body.error, undefined, { report: !body.fields });
      if (body.fields?.email) document.getElementById('invite-email')?.focus();
    }
  };

  const setRole = async (row: TeamRow) => {
    const promote = row.role !== 'ADMIN';
    const ok = await confirm({
      title: promote
        ? `Tornar ${row.name ?? 'a profissional'} administradora?`
        : 'Remover da administração?',
      description: promote
        ? 'Ela poderá editar a página, convidar e remover profissionais e ver o histórico da clínica, com os nomes da equipe e os e-mails convidados. Pagamentos, dados legais e publicação continuam só com você.'
        : 'Ela continua na equipe, mas deixa de administrar a clínica.',
      confirmText: promote ? 'Tornar administradora' : 'Remover',
      destructive: !promote,
    });
    if (!ok) return;
    setBusy(row.id);
    const body = await send(
      `/api/painel/clinica/equipe/${row.id}/papel`,
      'PATCH',
      { role: promote ? 'ADMIN' : 'PROFESSIONAL' }
    );
    setBusy(null);
    if (body.success) {
      notify.success(
        promote
          ? 'Agora ela é administradora.'
          : 'Ela deixou de ser administradora.',
        'Avisamos por e-mail.'
      );
      await onChange();
    } else {
      notify.error(body.error);
    }
  };

  const act = async (
    id: string,
    action: 'resend' | 'remove' | 'billing',
    next?: 'CLINIC' | 'SELF'
  ) => {
    if (
      action === 'remove' &&
      !(await confirm({
        title: 'Remover da equipe?',
        description:
          'Ela sai da página da clínica. Se a clínica pagava, ela mantém o acesso por 14 dias.',
        confirmText: 'Remover',
        destructive: true,
      }))
    ) {
      return;
    }
    setBusy(id);
    const body =
      action === 'resend'
        ? await send(`/api/painel/clinica/convites/${id}/reenviar`, 'POST')
        : action === 'remove'
          ? await send(`/api/painel/clinica/equipe/${id}`, 'DELETE')
          : await send(`/api/painel/clinica/equipe/${id}`, 'PATCH', {
              billing: next,
            });
    setBusy(null);
    if (body.success) {
      if (action === 'resend') notify.success('Convite reenviado.');
      else if (action === 'remove') notify.success('Removida da equipe.');
      else if (next === 'CLINIC')
        notify.success('Pedido enviado.', 'Muda quando ela aceitar.');
      else
        notify.success(
          'Agora ela paga a própria assinatura.',
          'Avisamos por e-mail, com 14 dias de acesso.'
        );
      await onChange();
    } else {
      notify.error(body.error);
    }
  };

  return (
    <section className={`space-y-5 ${CARD}`} aria-labelledby="equipe">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="equipe" className={H2}>
          Equipe
        </h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          {team.seatsUsed} de {team.seatLimit} vagas em uso
        </p>
      </div>

      <form onSubmit={invite} noValidate className="space-y-3">
        <div>
          <label htmlFor="invite-email" className={LABEL}>
            E-mail da profissional
          </label>
          <input
            id="invite-email"
            type="email"
            autoComplete="off"
            className={`${inputClass} mt-1`}
            placeholder="nome@exemplo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <FieldError messages={fields.email} />
        </div>
        <fieldset hidden={!responsible}>
          <legend className={LABEL}>Quem paga o acesso</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {(['CLINIC', 'SELF'] as const).map((value) => {
              const disabled = value === 'CLINIC' && seatsFull;
              return (
                <label
                  key={value}
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 text-sm ${
                    billing === value
                      ? 'border-coral-700'
                      : 'border-neutral-200 dark:border-neutral-700'
                  } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
                >
                  <input
                    type="radio"
                    name="billing"
                    className="mt-0.5 h-4 w-4 accent-coral-700"
                    value={value}
                    checked={billing === value}
                    disabled={disabled}
                    onChange={() => setBilling(value)}
                  />
                  <span>
                    <span className="block font-semibold text-neutral-900 dark:text-neutral-100">
                      {BILLING_LABEL[value]}
                    </span>
                    <span className="block text-neutral-600 dark:text-neutral-300">
                      {BILLING_HINT[value]}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          <p className="mt-2 rounded-xl bg-sun-100 dark:bg-sun-500/15 p-3 text-sm text-neutral-900 dark:text-neutral-100">
            Vai adicionar a si mesma? Escolha &quot;Só vincular&quot;. A sua
            assinatura já paga a clínica e não pode ser trocada por uma vaga.
          </p>
          {seatsFull && (
            <p className="mt-2 text-sm text-coral-800 dark:text-coral-300">
              Vagas esgotadas. Remova alguém ou peça mais vagas ao suporte.
            </p>
          )}
        </fieldset>
        <button
          type="submit"
          className={PRIMARY}
          disabled={
            busy !== null ||
            !email.trim() ||
            (billing === 'CLINIC' && seatsFull)
          }
        >
          <BusyLabel busy={busy === 'invite'} busyText="Enviando…">
            Enviar convite
          </BusyLabel>
        </button>
      </form>

      {team.members.length === 0 ? (
        <EmptyState icon={Users} title="Ninguém na equipe ainda">
          Convide pelo e-mail acima. Quem aceitar aparece aqui e na página da
          clínica.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {team.members.map((m) => (
            <li
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-neutral-900 dark:text-neutral-100">
                  {m.status === 'INVITED'
                    ? m.email
                    : (m.name ?? 'Profissional')}
                  {m.handle && (
                    <span className="ml-2 text-sm font-normal text-neutral-600 dark:text-neutral-300">
                      @{m.handle}
                    </span>
                  )}
                </p>
                <p className="text-sm text-neutral-600 dark:text-neutral-300">
                  <span className="mr-2 rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                    {BILLING_LABEL[m.billing]}
                  </span>
                  {m.role === 'ADMIN' && (
                    <span className="mr-2 rounded bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-950 dark:bg-violet-900 dark:text-violet-100">
                      Administradora
                    </span>
                  )}
                  {rowStatus(m)}
                </p>
                {m.isOwner && (
                  <p className="text-sm text-neutral-600 dark:text-neutral-300">
                    É você. Mantenha a sua própria assinatura: ela paga a
                    clínica.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {m.status === 'INVITED' && (
                  <button
                    type="button"
                    className={GHOST}
                    disabled={busy !== null}
                    onClick={() => act(m.id, 'resend')}
                  >
                    <BusyLabel busy={busy === m.id} busyText="Reenviando…">
                      Reenviar
                    </BusyLabel>
                  </button>
                )}
                {responsible && m.status === 'ACTIVE' && !m.isOwner && (
                  <button
                    type="button"
                    className={GHOST}
                    disabled={busy !== null}
                    onClick={() => setRole(m)}
                  >
                    {m.role === 'ADMIN'
                      ? 'Remover da administração'
                      : 'Tornar administradora'}
                  </button>
                )}
                {responsible &&
                  m.status === 'ACTIVE' &&
                  !m.pendingBilling &&
                  !(m.isOwner && m.billing === 'SELF') && (
                    <button
                      type="button"
                      className={GHOST}
                      disabled={
                        busy !== null || (m.billing === 'SELF' && seatsFull)
                      }
                      onClick={() =>
                        act(
                          m.id,
                          'billing',
                          m.billing === 'CLINIC' ? 'SELF' : 'CLINIC'
                        )
                      }
                    >
                      {m.billing === 'CLINIC'
                        ? 'Mudar para "Só vincular"'
                        : 'Mudar para "A clínica paga"'}
                    </button>
                  )}
                {(responsible || (m.role !== 'ADMIN' && !m.isOwner)) && (
                  <button
                    type="button"
                    className={`${GHOST} text-coral-800 dark:text-coral-300 hover:text-coral-900 dark:hover:text-coral-100`}
                    disabled={busy !== null}
                    onClick={() => act(m.id, 'remove')}
                  >
                    {m.status === 'INVITED' ? 'Cancelar convite' : 'Remover'}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {confirmDialog}
    </section>
  );
}
