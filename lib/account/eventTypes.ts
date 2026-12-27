/**
 * Closed list of account history events (docs/specs/historico-conta, R1, R6).
 * Client-safe: the screens use the same pt-BR sentences.
 */

export type EventMetadata = Record<string, string | number | boolean | null>;

interface EventType {
  /** Billing and access events are kept 5 years, the rest 12 months. */
  billing: boolean;
  /** `name` is the professional, looked up when the history is read. */
  label: (meta: EventMetadata, name: string | null) => string;
}

const date = (value: unknown): string =>
  typeof value === 'string'
    ? new Date(value).toLocaleDateString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
      })
    : '';

const money = (value: unknown): string =>
  typeof value === 'number'
    ? (value / 100).toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
      })
    : '';

const clinic = (meta: EventMetadata) =>
  typeof meta.clinicName === 'string' ? meta.clinicName : 'clínica';

const who = (name: string | null) => name ?? 'Uma profissional';

export const EVENT_TYPES = {
  subscription_started: {
    billing: true,
    label: () => 'Assinatura iniciada',
  },
  payment_succeeded: {
    billing: true,
    label: (m) => `Pagamento de ${money(m.amount)} confirmado`,
  },
  payment_failed: {
    billing: true,
    label: (m) => `O pagamento de ${money(m.amount)} não foi aprovado`,
  },
  cancellation_scheduled: {
    billing: true,
    label: (m) =>
      `Cancelamento da assinatura agendado${m.until ? ` para ${date(m.until)}` : ''}`,
  },
  cancellation_undone: {
    billing: true,
    label: () => 'Cancelamento da assinatura desfeito',
  },
  subscription_ended: {
    billing: true,
    label: () => 'Assinatura encerrada',
  },
  seat_accepted: {
    billing: true,
    label: (m) =>
      m.overdueCancelled
        ? `Vaga aceita na ${clinic(m)}. A assinatura com pagamento pendente foi cancelada`
        : m.until
          ? `Vaga aceita na ${clinic(m)}. A sua assinatura termina em ${date(m.until)}`
          : `Vaga aceita na ${clinic(m)}`,
  },
  joined_clinic: {
    billing: true,
    label: (m) =>
      `Você entrou na equipe da ${clinic(m)}, mantendo a sua assinatura`,
  },
  invite_received: {
    billing: false,
    label: (m) => `A ${clinic(m)} convidou você para a equipe`,
  },
  invite_declined: {
    billing: false,
    label: (m) => `Você recusou o convite da ${clinic(m)}`,
  },
  billing_requested: {
    billing: true,
    label: (m) => `A ${clinic(m)} pediu para pagar o seu acesso`,
  },
  left_clinic: {
    billing: true,
    label: (m) => `Você saiu da equipe da ${clinic(m)}`,
  },
  removed_from_clinic: {
    billing: true,
    label: (m) => `Você foi removida da equipe da ${clinic(m)}`,
  },
  access_ending: {
    billing: true,
    label: (m) => `O acesso pago pela ${clinic(m)} termina em ${date(m.until)}`,
  },
  access_reminder: {
    billing: true,
    label: (m) => `Lembrete: o seu acesso termina em ${date(m.until)}`,
  },
  access_ended: {
    billing: true,
    label: (m) => `O acesso pago pela ${clinic(m)} terminou`,
  },
  payment_resumed: {
    billing: true,
    label: (m) => `A ${clinic(m)} voltou a pagar o seu acesso`,
  },
  kept_own_subscription: {
    billing: true,
    label: () => 'Você manteve a sua assinatura',
  },
  chose_free: {
    billing: true,
    label: () => 'Você escolheu continuar com a conta gratuita',
  },
  // The clinic's own history, read by the person responsible.
  clinic_invite_sent: {
    billing: false,
    label: () => 'Convite enviado',
  },
  clinic_member_joined: {
    billing: true,
    label: (m, name) =>
      `${who(name)} entrou na equipe (${m.paid ? 'a clínica paga' : 'só vincular'})`,
  },
  clinic_member_left: {
    billing: true,
    label: (_m, name) => `${who(name)} saiu da equipe`,
  },
  clinic_member_removed: {
    billing: true,
    label: (_m, name) => `${who(name)} foi removida da equipe`,
  },
  clinic_billing_changed: {
    billing: true,
    label: (m, name) =>
      m.billing === 'CLINIC'
        ? `Pedido para a clínica pagar o acesso de ${name ?? 'uma profissional'}`
        : `${who(name)} passou a pagar a própria assinatura`,
  },
  clinic_page_updated: {
    billing: false,
    label: () => 'Dados da página da clínica alterados',
  },
  clinic_submitted: {
    billing: false,
    label: () => 'Clínica enviada para aprovação',
  },
  clinic_unpublished: {
    billing: false,
    label: () => 'Página da clínica tirada do ar',
  },
  clinic_payment_failed: {
    billing: true,
    label: (m) =>
      `O pagamento da clínica${m.amount ? ` (${money(m.amount)})` : ''} não foi aprovado`,
  },
  clinic_approved: { billing: false, label: () => 'Clínica aprovada' },
  clinic_rejected: { billing: false, label: () => 'Clínica não aprovada' },
  clinic_suspended: { billing: true, label: () => 'Clínica suspensa' },
  clinic_unsuspended: { billing: true, label: () => 'Suspensão retirada' },
} satisfies Record<string, EventType>;

export type AccountEventType = keyof typeof EVENT_TYPES;

export function eventLabel(
  type: string,
  meta: EventMetadata,
  name: string | null = null
): string {
  const known = (EVENT_TYPES as Record<string, EventType>)[type];
  return known ? known.label(meta, name) : 'Atualização da conta';
}

export function typesByRetention(billing: boolean): AccountEventType[] {
  return (Object.keys(EVENT_TYPES) as AccountEventType[]).filter(
    (type) => EVENT_TYPES[type].billing === billing
  );
}
