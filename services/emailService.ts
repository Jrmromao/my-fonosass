import { Resend } from 'resend';
import 'server-only';
import {
  FREE_DEFAULT_PHONEME,
  FREE_SAMPLE_COUNT,
} from '@/lib/access-constants';
import { phonemeLabel } from '@/lib/activityLabels';
import { formatBRL } from '@/lib/pricing';
import { EMAIL_LOGO_BASE64, EMAIL_LOGO_CID } from './emailLogo';
import { logger } from '@/lib/logger';

// Created on first send: without RESEND_API_KEY (e.g. a preview) the
// constructor throws, which must fail that one e-mail (logged below), not
// every route or job that imports this module.
let resendClient: Resend | null = null;
function resend(): Resend {
  resendClient ??= new Resend(process.env.RESEND_API_KEY);
  return resendClient;
}
const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL || 'https://www.almanaquedafala.com.br';

const WELCOME_FROM = 'Eliane Mota <noreply@almanaquedafala.com.br>';
// Optional: where replies to the welcome email should go (e.g. Eliane's inbox).
const REPLY_TO = process.env.EMAIL_REPLY_TO;

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** "Olá, Ana!" from a full name; "Olá!" when there is no name. */
function greeting(userName: string) {
  const firstName = escapeHtml(userName.trim().split(/\s+/)[0] || '');
  return `<p>Olá${firstName ? `, ${firstName}` : ''}!</p>`;
}

const SIGNATURE = `<p style="margin-top: 24px;">Um abraço,<br><strong>Eliane Mota</strong><br><span style="color: #64748b; font-size: 12px;">Fonoaudióloga, Almanaque da Fala</span></p>`;

/** DD/MM/AAAA in Brasília time. */
function formatDateBR(date: Date) {
  return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

/**
 * Send from Eliane with the shared logo. Logs Resend errors and never throws,
 * unless `throwOnError` is set (for callers that must tell the user it failed).
 */
async function sendFromEliane(
  label: string,
  message: { to: string; subject: string; html: string; replyTo?: string },
  options: { throwOnError?: boolean } = {}
): Promise<boolean> {
  try {
    const { error } = await resend().emails.send({
      from: WELCOME_FROM,
      ...(REPLY_TO ? { replyTo: REPLY_TO } : {}),
      attachments: LOGO_ATTACHMENTS,
      ...message,
    });
    // The Resend SDK returns failures in `error` instead of throwing.
    if (error) throw error;
    return true;
  } catch (error) {
    const context: Record<string, string | number | boolean | null> = {
      label,
    };
    // Resend returns plain objects ({ name, message, statusCode }) instead of
    // Error instances; surface them so failures are diagnosable in the logs.
    if (!(error instanceof Error) && error && typeof error === 'object') {
      const record = error as {
        name?: unknown;
        message?: unknown;
        statusCode?: unknown;
      };
      if (typeof record.name === 'string') context.errorName = record.name;
      if (typeof record.message === 'string') {
        context.errorMessage = record.message.slice(0, 120);
      }
      if (typeof record.statusCode === 'number') {
        context.statusCode = record.statusCode;
      }
    }
    logger.error('email', 'Email failed', error, context);
    if (options.throwOnError) throw error;
    return false;
  }
}

export interface SubscriptionEmailPlan {
  /** Price in BRL, e.g. 39.9 */
  amount: number;
  interval: 'month' | 'year';
  /** Next renewal date. */
  renewsAt: Date;
}

// ─── Base Template ────────────────────────────────────────────
// Table-based layout with inline styles: Gmail and Outlook drop or mangle
// div-based layouts (max-width, backgrounds), which broke the card.

const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

/** Inline logo attachment; pass to every send that uses baseTemplate. */
const LOGO_ATTACHMENTS = [
  {
    filename: 'logo.png',
    content: EMAIL_LOGO_BASE64,
    contentId: EMAIL_LOGO_CID,
  },
];

function baseTemplate(content: string) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc;">
    <tr>
      <td align="center" style="padding: 40px 16px;">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 560px; background-color: #ffffff; border-radius: 4px;">
          <tr>
            <td align="center" style="padding: 28px 40px 24px 40px;">
              <img src="cid:${EMAIL_LOGO_CID}" alt="Almanaque da Fala" width="141" height="112" style="display: block; border: 0; outline: none; text-decoration: none; width: 141px; height: 112px;" />
            </td>
          </tr>
          <tr>
            <td style="padding: 0 40px;"><div style="border-top: 1px solid #e2e8f0; font-size: 0; line-height: 0;">&nbsp;</div></td>
          </tr>
          <tr>
            <td style="padding: 32px 40px; font-family: ${FONT}; font-size: 14px; line-height: 1.7; color: #334155;">
              ${content}
            </td>
          </tr>
          <tr>
            <td style="padding: 0 40px;"><div style="border-top: 1px solid #e2e8f0; font-size: 0; line-height: 0;">&nbsp;</div></td>
          </tr>
          <tr>
            <td align="center" style="padding: 24px 40px; font-family: ${FONT};">
              <p style="color: #94a3b8; font-size: 11px; margin: 0 0 8px 0;">
                <a href="${APP_URL}/privacidade" style="color: #94a3b8; text-decoration: none;">Privacidade</a>
                &nbsp;&middot;&nbsp;
                <a href="${APP_URL}/faq" style="color: #94a3b8; text-decoration: none;">FAQ</a>
                &nbsp;&middot;&nbsp;
                <a href="${APP_URL}/contato" style="color: #94a3b8; text-decoration: none;">Contato</a>
              </p>
              <p style="color: #cbd5e1; font-size: 11px; margin: 0;">
                &copy; ${new Date().getFullYear()} Almanaque da Fala. Todos os direitos reservados.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function button(href: string, text: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin: 28px auto;">
    <tr>
      <td align="center" bgcolor="#1e293b" style="border-radius: 6px;">
        <a href="${href}" style="display: inline-block; padding: 12px 28px; font-family: ${FONT}; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 6px;">${text}</a>
      </td>
    </tr>
  </table>`;
}

function infoBox(content: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 20px 0;">
    <tr>
      <td bgcolor="#f8fafc" style="background-color: #f8fafc; border-radius: 6px; padding: 16px 20px; font-family: ${FONT}; font-size: 13px; line-height: 1.7; color: #334155;">${content}</td>
    </tr>
  </table>`;
}

// ─── Email Methods ────────────────────────────────────────────

export class EmailService {
  static async sendWelcomeEmail(userEmail: string, userName: string) {
    await sendFromEliane('Welcome', {
      to: userEmail,
      subject: 'Boas-vindas ao Almanaque da Fala',
      html: baseTemplate(`
        ${greeting(userName)}
        <p>Boas-vindas ao Almanaque da Fala. Aqui você encontra atividades de fonoaudiologia prontas para imprimir, organizadas por fonema. Eu mesma crio e reviso cada uma.</p>
        ${infoBox(`
          <strong>Para começar:</strong><br><br>
          &bull; Baixe grátis as ${FREE_SAMPLE_COUNT} atividades com o selo &ldquo;Grátis&rdquo;<br>
          &bull; Procure por fonema na biblioteca<br>
          &bull; Imprima e use direto na sessão
        `)}
        <p>Para baixar a biblioteca inteira, assine o plano Profissional. Você cancela quando quiser, e todo mês entram atividades novas no plano, sem custo extra.</p>
        ${button(`${APP_URL}/painel/biblioteca`, 'Ver atividades')}
        <p>Dúvidas ou sugestões? Responda a este e-mail.</p>
        ${SIGNATURE}
      `),
    });
  }

  /** Sent once when a checkout creates the Profissional subscription. */
  static async sendSubscriptionConfirmed(
    userEmail: string,
    userName: string,
    plan: SubscriptionEmailPlan
  ) {
    const period = plan.interval === 'year' ? 'anual' : 'mensal';
    const per = plan.interval === 'year' ? 'ano' : 'mês';
    return sendFromEliane('Subscription confirmed', {
      to: userEmail,
      subject: 'Sua assinatura do Almanaque da Fala está ativa',
      html: baseTemplate(`
        ${greeting(userName)}
        <p>Obrigada por assinar o Almanaque da Fala! Agora a biblioteca inteira é sua: todas as atividades, de todos os fonemas, prontas para baixar e imprimir.</p>
        ${infoBox(`
          <strong>Sua assinatura</strong><br><br>
          Plano Profissional ${period}: ${formatBRL(plan.amount)}/${per}<br>
          Próxima renovação: ${formatDateBR(plan.renewsAt)}
        `)}
        <p>Todo mês entram atividades novas no seu plano, sem custo extra.</p>
        ${button(`${APP_URL}/painel/biblioteca`, 'Abrir a biblioteca')}
        <p style="color: #64748b; font-size: 12px;">Você pode ver os recibos, trocar o cartão ou cancelar quando quiser em <a href="${APP_URL}/painel/perfil?tab=assinatura" style="color: #64748b;">Minha assinatura</a>.</p>
        <p>Qualquer dúvida, é só responder a este e-mail.</p>
        ${SIGNATURE}
      `),
    });
  }

  /**
   * Sent when a subscription is cancelled.
   * - accessUntil set: cancelled at period end, access continues until then.
   * - accessUntil null: subscription has already ended (e.g. unpaid).
   */
  static async sendSubscriptionCancelled(
    userEmail: string,
    userName: string,
    accessUntil: Date | null
  ) {
    const status = accessUntil
      ? `<p>Confirmamos o cancelamento da sua assinatura. Você continua com acesso a toda a biblioteca até <strong>${formatDateBR(accessUntil)}</strong>, e não haverá novas cobranças.</p>`
      : `<p>Sua assinatura do plano Profissional foi encerrada e não haverá novas cobranças.</p>`;
    return sendFromEliane('Subscription cancelled', {
      to: userEmail,
      subject: 'Sua assinatura foi cancelada',
      html: baseTemplate(`
        ${greeting(userName)}
        ${status}
        <p>Sua conta continua ativa. ${accessUntil ? 'Depois dessa data, você' : 'Você'} ainda pode baixar grátis as ${FREE_SAMPLE_COUNT} atividades do fonema ${phonemeLabel(FREE_DEFAULT_PHONEME)}.</p>
        <p>Se quiser voltar, é só assinar de novo. Tudo continua no mesmo lugar.</p>
        ${button(`${APP_URL}/painel/perfil?tab=assinatura`, 'Ver minha assinatura')}
        <p>Se puder, me conte por que cancelou respondendo a este e-mail. Isso me ajuda muito a melhorar o Almanaque.</p>
        ${SIGNATURE}
      `),
    });
  }

  /** Tells the DPO a correction request is waiting (LGPD: answer within 15 days). */
  static async sendCorrectionRequestToDpo(input: {
    dpoEmail: string;
    userEmail: string;
    userName: string;
    description: string;
    requestId: string;
  }) {
    await sendFromEliane('Correction request (DPO)', {
      to: input.dpoEmail,
      subject: 'Nova solicitação de correção de dados (LGPD)',
      html: baseTemplate(`
        <p>Nova solicitação de correção de dados.</p>
        ${infoBox(
          `<strong>${escapeHtml(input.userName)}</strong> (${escapeHtml(input.userEmail)})<br><br>${escapeHtml(input.description).replace(/\n/g, '<br>')}`
        )}
        <p>Responda pelo painel de administração (solicitações de correção). Prazo legal: 15 dias.</p>
        <p style="color: #64748b; font-size: 12px;">Protocolo: ${escapeHtml(input.requestId)}</p>
      `),
    });
  }

  /** Forwards an in-app issue report to support; replies go to the user. */
  static async sendIssueReport(input: {
    supportEmail: string;
    userEmail: string;
    userName: string;
    categoryLabel: string;
    message: string;
    pagePath?: string;
  }) {
    await sendFromEliane(
      'Issue report',
      {
        to: input.supportEmail,
        replyTo: input.userEmail,
        subject: `Relato de usuário: ${input.categoryLabel}`,
        html: baseTemplate(`
        <p>Novo relato enviado pela área logada.</p>
        ${infoBox(
          `<strong>${escapeHtml(input.userName)}</strong> (${escapeHtml(input.userEmail)})<br>Tipo: ${escapeHtml(input.categoryLabel)}${input.pagePath ? `<br>Página: ${escapeHtml(input.pagePath)}` : ''}<br><br>${escapeHtml(input.message).replace(/\n/g, '<br>')}`
        )}
        <p style="color: #64748b; font-size: 12px;">Responda este e-mail para falar direto com a pessoa.</p>
      `),
      },
      { throwOnError: true }
    );
  }

  /** Double opt-in: pede confirmação do e-mail antes de incluir na lista. */
  static async sendLeadConfirmation(input: { to: string; confirmUrl: string }) {
    await sendFromEliane(
      'Lead confirmation',
      {
        to: input.to,
        subject:
          'Confirme seu e-mail para receber as novidades do Almanaque da Fala',
        html: baseTemplate(`
        <p>Olá!</p>
        <p>Recebemos um pedido para cadastrar este e-mail na lista de atividades e novidades do Almanaque da Fala.</p>
        <p>Para confirmar a inscrição, clique no botão abaixo. O link vale por 48 horas.</p>
        ${button(input.confirmUrl, 'Confirmar inscrição')}
        <p>Se você não fez esse pedido, ignore este e-mail. Nenhum dado entra na lista sem a sua confirmação.</p>
        ${SIGNATURE}
      `),
      },
      { throwOnError: true }
    );
  }

  /** Forwards a message from the public contact page; replies go to the sender. */
  static async sendContactMessage(input: {
    supportEmail: string;
    senderName: string;
    senderEmail: string;
    subjectLabel: string;
    message: string;
  }) {
    await sendFromEliane(
      'Contact message',
      {
        to: input.supportEmail,
        replyTo: input.senderEmail,
        subject: `Contato pelo site: ${input.subjectLabel}`,
        html: baseTemplate(`
        <p>Nova mensagem enviada pela página de contato.</p>
        ${infoBox(
          `<strong>${escapeHtml(input.senderName)}</strong> (${escapeHtml(input.senderEmail)})<br>Assunto: ${escapeHtml(input.subjectLabel)}<br><br>${escapeHtml(input.message).replace(/\n/g, '<br>')}`
        )}
        <p style="color: #64748b; font-size: 12px;">Responda este e-mail para falar direto com a pessoa.</p>
      `),
      },
      { throwOnError: true }
    );
  }

  /** Tells the user their correction request was answered. */
  static async sendCorrectionRequestAnswered(input: {
    userEmail: string;
    userName: string;
    status: 'RESOLVED' | 'REJECTED';
    resolutionNote: string;
  }) {
    const firstName = escapeHtml(input.userName.trim().split(/\s+/)[0] || '');
    await sendFromEliane('Correction request (user)', {
      to: input.userEmail,
      subject:
        input.status === 'RESOLVED'
          ? 'Sua solicitação de correção foi atendida'
          : 'Resposta à sua solicitação de correção',
      html: baseTemplate(`
        <p>Olá${firstName ? ` ${firstName}` : ''},</p>
        <p>${
          input.status === 'RESOLVED'
            ? 'Atendemos a sua solicitação de correção de dados.'
            : 'Analisamos a sua solicitação de correção de dados e não foi possível atendê-la como pedido.'
        }</p>
        ${infoBox(escapeHtml(input.resolutionNote).replace(/\n/g, '<br>'))}
        <p style="color: #64748b; font-size: 12px;">Dúvidas? Responda este email.</p>
      `),
    });
  }

  // ─── Clínicas (docs/specs/clinicas) ───────────────────────────

  /**
   * Invitation to a clinic team (R3). Same text whether the address has an
   * account or not, so the clinic cannot tell (R3).
   */
  static async sendClinicInvite(input: {
    to: string;
    clinicName: string;
    inviteUrl: string;
    billing: 'CLINIC' | 'SELF';
    expiresAt: Date;
  }) {
    const clinic = escapeHtml(input.clinicName);
    await sendFromEliane('Clinic invite', {
      to: input.to,
      subject: `Convite para a equipe da ${input.clinicName}`,
      html: baseTemplate(`
        <p>Olá!</p>
        <p>A <strong>${clinic}</strong> convidou você para a equipe dela no Almanaque da Fala.</p>
        ${infoBox(
          input.billing === 'CLINIC'
            ? 'A clínica paga o seu acesso completo à biblioteca de atividades e ao perfil público enquanto você estiver na equipe.'
            : 'Você aparece na equipe da clínica e mantém a sua própria assinatura.'
        )}
        <p>Você decide se aceita. Sua conta e seu perfil continuam sendo seus, e a clínica não pode editá-los.</p>
        ${button(input.inviteUrl, 'Ver o convite')}
        <p style="color: #64748b; font-size: 12px;">O convite vale até ${formatDateBR(input.expiresAt)}. Se você não conhece esta clínica, ignore este email.</p>
        ${SIGNATURE}
      `),
    });
  }

  /**
   * A professional accepted the invitation: tell the owner how billing turned
   * out (sent only after she accepted, so nothing leaks before, R3).
   */
  static async sendClinicInviteAccepted(input: {
    to: string;
    ownerName: string;
    memberName: string;
    clinicName: string;
    result: 'paid' | 'paid_after_own' | 'self';
    ownSubscriptionEndsAt: Date | null;
  }) {
    const name = escapeHtml(input.memberName);
    const outcome =
      input.result === 'paid_after_own' && input.ownSubscriptionEndsAt
        ? `Ela já tinha assinatura própria, que termina em <strong>${formatDateBR(input.ownSubscriptionEndsAt)}</strong>. Depois disso, o acesso dela passa a ser pela clínica.`
        : input.result === 'self'
          ? 'Ela preferiu manter a própria assinatura: aparece na equipe como "Só vincular" e não ocupa vaga da clínica.'
          : 'A partir de agora, o acesso dela é pago pela clínica.';
    return sendFromEliane('Clinic invite accepted', {
      to: input.to,
      subject: `${input.memberName} entrou na equipe da ${input.clinicName}`,
      html: baseTemplate(`
        ${greeting(input.ownerName)}
        <p><strong>${name}</strong> aceitou o convite e já faz parte da equipe da <strong>${escapeHtml(input.clinicName)}</strong>.</p>
        ${infoBox(outcome)}
        ${button(`${APP_URL}/painel/clinica`, 'Ver a equipe')}
        ${SIGNATURE}
      `),
    });
  }

  /** The clinic wants to start paying for an existing team member (R4c). */
  static async sendClinicBillingRequest(input: {
    to: string;
    userName: string;
    clinicName: string;
  }) {
    return sendFromEliane('Clinic billing request', {
      to: input.to,
      subject: `A ${input.clinicName} quer pagar o seu acesso`,
      html: baseTemplate(`
        ${greeting(input.userName)}
        <p>A <strong>${escapeHtml(input.clinicName)}</strong> quer pagar o seu acesso ao Almanaque da Fala.</p>
        <p>Nada muda na sua cobrança até você aceitar. Antes do aceite mostramos o que acontece com a sua assinatura atual.</p>
        ${button(`${APP_URL}/painel/perfil-publico`, 'Ver e decidir')}
        ${SIGNATURE}
      `),
    });
  }

  /**
   * The clinic stopped paying: ask whether she wants to continue (R4d).
   * `kind` decides the opening line; the options are always the same.
   */
  static async sendClinicContinuationQuestion(input: {
    to: string;
    userName: string;
    clinicName: string;
    accessUntil: Date;
    kind: 'question' | 'reminder';
    reason:
      | 'owner_cancelled'
      | 'clinic_suspended'
      | 'removed'
      | 'billing_self'
      | 'left';
    canKeepOwn: boolean;
  }) {
    const clinic = escapeHtml(input.clinicName);
    const date = formatDateBR(input.accessUntil);
    const why: Record<typeof input.reason, string> = {
      owner_cancelled: `A <strong>${clinic}</strong> encerrou a assinatura que pagava o seu acesso.`,
      clinic_suspended: `A <strong>${clinic}</strong> deixou de pagar o seu acesso por enquanto.`,
      removed: `A <strong>${clinic}</strong> removeu você da equipe.`,
      billing_self: `A <strong>${clinic}</strong> deixou de pagar o seu acesso. Você continua na equipe.`,
      left: `Você saiu da equipe da <strong>${clinic}</strong>.`,
    };
    return sendFromEliane(`Clinic continuation ${input.kind}`, {
      to: input.to,
      subject:
        input.kind === 'reminder'
          ? `Seu acesso pela ${input.clinicName} termina em ${date}`
          : 'Quer continuar usando o Almanaque da Fala?',
      html: baseTemplate(`
        ${greeting(input.userName)}
        <p>${input.kind === 'reminder' ? `Lembrete: seu acesso pela clínica termina em <strong>${date}</strong>.` : why[input.reason]}</p>
        <p>Seu acesso completo continua até <strong>${date}</strong>. Depois disso, você escolhe:</p>
        ${infoBox(`
          <strong>${input.canKeepOwn ? 'Manter minha assinatura' : 'Assinar por conta própria'}</strong>: ${
            input.canKeepOwn
              ? 'desfazemos o cancelamento que estava agendado e nada muda para você.'
              : `a primeira cobrança só acontece em ${date}, sem pagar em dobro.`
          }<br><br>
          <strong>Continuar com a conta gratuita</strong>: sua conta, suas atividades salvas, seu perfil e o seu @ ficam guardados. O perfil público sai do ar até você voltar a ter acesso.<br><br>
          <strong>Excluir minha conta</strong>: apagamos os seus dados, com confirmação.
        `)}
        <p>Se você não responder, sua conta continua gratuita. Nada é apagado nem cobrado sem você pedir.</p>
        ${button(`${APP_URL}/painel/perfil-publico`, 'Escolher agora')}
        ${SIGNATURE}
      `),
    });
  }

  /** Clinic access has ended (R4d). */
  static async sendClinicAccessEnded(input: {
    to: string;
    userName: string;
    clinicName: string;
  }) {
    return sendFromEliane('Clinic access ended', {
      to: input.to,
      subject: 'Seu acesso pela clínica terminou',
      html: baseTemplate(`
        ${greeting(input.userName)}
        <p>O acesso que a <strong>${escapeHtml(input.clinicName)}</strong> pagava terminou. Sua conta continua gratuita, com os seus dados e o seu @ guardados.</p>
        <p>Quando quiser, você pode assinar e o seu perfil público volta ao ar.</p>
        ${button(`${APP_URL}/painel/perfil?tab=assinatura`, 'Assinar')}
        ${SIGNATURE}
      `),
    });
  }

  /** The clinic resumed paying before the date (R4d). */
  static async sendClinicPaymentResumed(input: {
    to: string;
    userName: string;
    clinicName: string;
  }) {
    return sendFromEliane('Clinic payment resumed', {
      to: input.to,
      subject: 'Tudo certo: a clínica continua pagando o seu acesso',
      html: baseTemplate(`
        ${greeting(input.userName)}
        <p>A <strong>${escapeHtml(input.clinicName)}</strong> voltou a pagar o seu acesso. Nada muda para você e não é preciso fazer nada.</p>
        ${SIGNATURE}
      `),
    });
  }

  /** She accepted a clinic seat and her own subscription changes (R3). */
  static async sendClinicSeatAccepted(input: {
    to: string;
    userName: string;
    clinicName: string;
    ownSubscriptionEndsAt: Date | null;
    overdueCancelled: boolean;
  }) {
    const outcome = input.overdueCancelled
      ? 'A sua assinatura com pagamento pendente foi cancelada e essa cobrança deixa de existir.'
      : input.ownSubscriptionEndsAt
        ? `A sua assinatura termina em <strong>${formatDateBR(input.ownSubscriptionEndsAt)}</strong>, sem novas cobranças. Depois disso, o seu acesso continua pela clínica.`
        : 'O seu acesso passa a ser pago pela clínica.';
    return sendFromEliane('Clinic seat accepted', {
      to: input.to,
      subject: `Você entrou na equipe da ${input.clinicName}`,
      html: baseTemplate(`
        ${greeting(input.userName)}
        <p>Você aceitou a vaga na <strong>${escapeHtml(input.clinicName)}</strong>.</p>
        ${infoBox(outcome)}
        ${button(`${APP_URL}/painel/perfil?tab=historico`, 'Ver o histórico')}
        ${SIGNATURE}
      `),
    });
  }

  /** The responsible made her an administrator of the clinic, or undid it. */
  static async sendClinicRoleChanged(input: {
    to: string;
    userName: string;
    clinicName: string;
    granted: boolean;
  }) {
    const clinic = escapeHtml(input.clinicName);
    return sendFromEliane('Clinic role changed', {
      to: input.to,
      subject: input.granted
        ? `Você agora é administradora da ${input.clinicName}`
        : `Você deixou de ser administradora da ${input.clinicName}`,
      html: baseTemplate(`
        ${greeting(input.userName)}
        <p>${
          input.granted
            ? `Agora você ajuda a cuidar da página e da equipe da <strong>${clinic}</strong>. O que envolve pagamento e os dados legais continua só com a responsável.`
            : `Você não é mais administradora da <strong>${clinic}</strong>. Nada muda no seu acesso nem na sua presença na equipe.`
        }</p>
        ${input.granted ? button(`${APP_URL}/painel/clinica`, 'Abrir a clínica') : ''}
        ${SIGNATURE}
      `),
    });
  }

  /** A renewal charge failed. */
  static async sendPaymentFailed(userEmail: string, userName: string) {
    return sendFromEliane('Payment failed', {
      to: userEmail,
      subject: 'Não conseguimos cobrar a sua assinatura',
      html: baseTemplate(`
        ${greeting(userName)}
        <p>O pagamento da sua assinatura não foi aprovado. Para não perder o acesso, atualize a forma de pagamento.</p>
        ${button(`${APP_URL}/painel/perfil?tab=assinatura`, 'Atualizar pagamento')}
        ${SIGNATURE}
      `),
    });
  }

  /** Clinic review result for the owner (R2). */
  static async sendClinicReviewResult(input: {
    to: string;
    userName: string;
    clinicName: string;
    approved: boolean;
    reason?: string;
  }) {
    await sendFromEliane('Clinic review result', {
      to: input.to,
      subject: input.approved
        ? 'Sua clínica foi aprovada'
        : 'Sua clínica precisa de ajustes',
      html: baseTemplate(`
        ${greeting(input.userName)}
        ${
          input.approved
            ? `<p>A página da <strong>${escapeHtml(input.clinicName)}</strong> foi aprovada e já está no ar. Agora você pode convidar a sua equipe.</p>`
            : `<p>Revisamos a <strong>${escapeHtml(input.clinicName)}</strong> e ela ainda não pode ir ao ar.</p>${infoBox(escapeHtml(input.reason ?? '').replace(/\n/g, '<br>'))}<p>Ajuste os dados e envie de novo.</p>`
        }
        ${button(`${APP_URL}/painel/clinica`, 'Abrir minha clínica')}
        ${SIGNATURE}
      `),
    });
  }

  /** The clinic was deleted with the owner's account (R10). */
  static async sendClinicDeleted(input: {
    to: string;
    userName: string;
    clinicName: string;
    accessUntil: Date | null;
  }) {
    await sendFromEliane('Clinic deleted', {
      to: input.to,
      subject: `A ${input.clinicName} saiu do Almanaque da Fala`,
      html: baseTemplate(`
        ${greeting(input.userName)}
        <p>A <strong>${escapeHtml(input.clinicName)}</strong> encerrou a conta no Almanaque da Fala e não aparece mais no site.</p>
        <p>Sua conta e o seu perfil continuam sendo seus.${input.accessUntil ? ` Seu acesso completo continua até <strong>${formatDateBR(input.accessUntil)}</strong>.` : ''}</p>
        ${button(`${APP_URL}/painel/perfil-publico`, 'Abrir meu painel')}
        ${SIGNATURE}
      `),
    });
  }
}
