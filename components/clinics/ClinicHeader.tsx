'use client';

import { ShareProfileButton } from '@/components/public-profile/ShareProfileButton';
import { BusyLabel } from '@/components/ui/busy-label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ClinicOwnerView } from '@/lib/clinics/ownerView';
import { useState } from 'react';
import { PRIMARY, SECONDARY } from './clientApi';

/** Status of the clinic page and what to do next (perfil-clinica-ux, R2). */

const PILL = {
  ok: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  warn: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200',
};

export function statusOf(clinic: ClinicOwnerView): {
  text: string;
  tone: keyof typeof PILL;
  /** Why, when there is something to know or to do. */
  detail?: string;
} {
  if (clinic.suspended) {
    return {
      text: 'Suspensa',
      tone: 'warn',
      detail:
        'Clínica suspensa pela equipe do Almanaque. Ela está fora do ar. Fale com o suporte.',
    };
  }
  if (clinic.status === 'DRAFT') return { text: 'Rascunho', tone: 'warn' };
  if (clinic.status === 'PENDING_REVIEW') {
    return {
      text: 'Em análise',
      tone: 'warn',
      detail: 'Aguardando aprovação. Avisamos por e-mail quando terminar.',
    };
  }
  if (clinic.status === 'REJECTED') {
    return {
      text: 'Precisa de ajustes',
      tone: 'warn',
      detail: `${clinic.rejectionReason ?? ''} Corrija e envie de novo.`.trim(),
    };
  }
  if (!clinic.published) return { text: 'Fora do ar', tone: 'warn' };
  if (clinic.visible) {
    return {
      text: 'No ar',
      tone: 'ok',
      detail: clinic.needsReview
        ? 'As últimas mudanças de nome, CNPJ ou endereço estão em revisão.'
        : undefined,
    };
  }
  return {
    text: 'Fora do ar',
    tone: 'warn',
    detail: 'Aprovada, mas fora do ar porque a sua assinatura não está ativa.',
  };
}

export function ClinicHeader({
  clinic,
  canSubmit,
  canUnpublish,
  busy,
  onSubmit,
  onUnpublish,
  onPreview,
}: {
  clinic: ClinicOwnerView;
  canSubmit: boolean;
  canUnpublish: boolean;
  busy: string | null;
  onSubmit: () => void;
  onUnpublish: () => void;
  onPreview: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [consent, setConsent] = useState(false);
  const status = statusOf(clinic);
  const submitText =
    clinic.status === 'APPROVED' ? 'Colocar no ar' : 'Enviar para aprovação';

  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-neutral-200 bg-white px-4 py-4 dark:border-neutral-800 dark:bg-neutral-900 sm:px-8">
      <h1 className="font-display text-xl font-bold text-neutral-900 dark:text-neutral-100">
        Minha clínica
      </h1>
      <span
        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${PILL[status.tone]}`}
      >
        {status.text}
      </span>

      <div className="ml-auto flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onPreview}
          className={`${SECONDARY} h-10 px-4 xl:hidden`}
        >
          Ver a página
        </button>
        {clinic.visible && (
          <>
            <a
              href={clinic.clinicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`${SECONDARY} hidden h-10 px-4 sm:inline-flex`}
            >
              Abrir página
            </a>
            <ShareProfileButton
              url={clinic.shortUrl ?? clinic.clinicUrl}
              title={`${clinic.name} · Fonoaudiologia`}
              label="Compartilhar página"
              className="h-10 px-4"
            />
          </>
        )}
        {canUnpublish && (
          <button
            type="button"
            className={`${SECONDARY} h-10 px-4`}
            disabled={busy !== null}
            onClick={onUnpublish}
          >
            <BusyLabel busy={busy === 'unpublish'} busyText="Tirando do ar…">
              Tirar do ar
            </BusyLabel>
          </button>
        )}
        {canSubmit && (
          <button
            type="button"
            className={`${PRIMARY} h-10 px-4`}
            disabled={busy !== null}
            onClick={() => {
              setConsent(false);
              setAsking(true);
            }}
          >
            <BusyLabel busy={busy === 'submit'} busyText="Enviando…">
              {submitText}
            </BusyLabel>
          </button>
        )}
      </div>

      {status.detail && (
        <p
          role="status"
          className="w-full text-sm text-neutral-600 dark:text-neutral-300"
        >
          {status.detail}
        </p>
      )}

      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent className="max-w-md bg-white dark:bg-neutral-900">
          <DialogHeader>
            <DialogTitle>{submitText}</DialogTitle>
            <DialogDescription>
              {clinic.status === 'APPROVED'
                ? 'A página volta a aparecer no site.'
                : 'A equipe confere os dados antes de a página ir ao ar.'}
            </DialogDescription>
          </DialogHeader>
          <label className="flex items-start gap-3 text-sm text-neutral-700 dark:text-neutral-200">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-coral-700"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            Confirmo que os dados são verdadeiros, que respondo por esta clínica
            e que eles podem ficar públicos no site.
          </label>
          <button
            type="button"
            className={PRIMARY}
            disabled={!consent}
            onClick={() => {
              setAsking(false);
              onSubmit();
            }}
          >
            Confirmar
          </button>
        </DialogContent>
      </Dialog>
    </header>
  );
}
