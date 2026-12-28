'use client';

import { BusyLabel } from '@/components/ui/busy-label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useState } from 'react';
import { focusRing, type OwnerView, PRIMARY, SECONDARY } from './profileFields';
import { ShareProfileButton } from './ShareProfileButton';

/** Status of the page and what to do next (perfil-clinica-ux, R2). */

const PILL = {
  ok: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
  warn: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200',
};

export function statusOf(view: OwnerView): {
  text: string;
  tone: keyof typeof PILL;
} {
  if (view.moderationBlocked) {
    return { text: 'Suspenso pela equipe', tone: 'warn' };
  }
  if (view.visible) return { text: 'No ar', tone: 'ok' };
  if (view.published) {
    return { text: 'Fora do ar: assinatura inativa', tone: 'warn' };
  }
  return { text: 'Rascunho', tone: 'warn' };
}

export function ProfileHeader({
  view,
  busy,
  onPublish,
  onUnpublish,
  onPreview,
}: {
  view: OwnerView;
  busy: string | null;
  onPublish: () => void;
  onUnpublish: () => void;
  onPreview: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [consent, setConsent] = useState(false);
  const status = statusOf(view);

  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-3 border-b border-neutral-200 bg-white px-4 py-4 dark:border-neutral-800 dark:bg-neutral-900 sm:px-8">
      <h1 className="font-display text-xl font-bold text-neutral-900 dark:text-neutral-100">
        Perfil público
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
          Ver como os pais veem
        </button>
        {view.visible && view.profileUrl && (
          <ShareProfileButton
            url={view.shortUrl ?? view.profileUrl}
            title={`${view.displayName} · Fonoaudiologia`}
            label="Compartilhar"
            className="h-10 px-4"
          />
        )}
        {view.published && (
          <button
            type="button"
            className={`${SECONDARY} h-10 px-4`}
            disabled={busy !== null}
            onClick={onUnpublish}
          >
            <BusyLabel busy={busy === 'unpublish'} busyText="Despublicando…">
              Despublicar
            </BusyLabel>
          </button>
        )}
        {!view.published && !view.moderationBlocked && (
          <button
            type="button"
            className={`${PRIMARY} h-10 px-4`}
            disabled={busy !== null}
            onClick={() => {
              setConsent(false);
              setAsking(true);
            }}
          >
            <BusyLabel busy={busy === 'publish'} busyText="Publicando…">
              Publicar perfil
            </BusyLabel>
          </button>
        )}
      </div>

      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent className="max-w-md bg-white dark:bg-neutral-900">
          <DialogHeader>
            <DialogTitle>Publicar seu perfil</DialogTitle>
            <DialogDescription>
              Ele passa a aparecer no site e na busca por cidade.
            </DialogDescription>
          </DialogHeader>
          <label className="flex items-start gap-3 text-sm text-neutral-700 dark:text-neutral-200">
            <input
              type="checkbox"
              className={`mt-0.5 h-4 w-4 accent-coral-700 ${focusRing}`}
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            Concordo que nome, CRFa, cidade, especialidades, apresentação e
            WhatsApp fiquem públicos no Almanaque da Fala. Posso despublicar
            quando quiser.
          </label>
          <button
            type="button"
            className={PRIMARY}
            disabled={!consent}
            onClick={() => {
              setAsking(false);
              onPublish();
            }}
          >
            Publicar
          </button>
        </DialogContent>
      </Dialog>
    </header>
  );
}

export function NextStep({
  view,
  onPhoto,
  onBio,
}: {
  view: OwnerView;
  onPhoto: () => void;
  onBio: () => void;
}) {
  const done = [
    true, // the required data: the profile exists
    !!view.photoUrl,
    !!view.bio.trim(),
    view.published,
  ].filter(Boolean).length;

  const step = view.moderationBlocked
    ? {
        title: 'Seu perfil foi suspenso',
        text: 'Fale com o suporte para liberar.',
      }
    : !view.photoUrl
      ? {
          title: 'Adicione a sua foto',
          text: 'Uma foto de rosto passa mais confiança para os pais.',
          action: 'Enviar foto',
          run: onPhoto,
        }
      : !view.bio.trim()
        ? {
            title: 'Conte como você trabalha',
            text: 'Uma apresentação curta ajuda os pais a escolher.',
            action: 'Escrever',
            run: onBio,
          }
        : !view.published
          ? {
              title: 'Tudo pronto para publicar',
              text: 'Confira a prévia e toque em "Publicar perfil".',
            }
          : view.visible
            ? {
                title: 'Seu perfil está no ar',
                text: 'Compartilhe o link no Instagram e no WhatsApp.',
              }
            : {
                title: 'Seu perfil está fora do ar',
                text: 'Ele volta quando a assinatura for reativada.',
              };

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-neutral-200 bg-white px-5 py-4 dark:border-neutral-700 dark:bg-neutral-900">
      <span
        role="img"
        aria-label={`${done} de 4 passos concluídos`}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full"
        style={{
          background: `conic-gradient(#d23b36 ${done * 25}%, rgba(148,163,184,.25) 0)`,
        }}
      >
        <span className="grid h-[2.1rem] w-[2.1rem] place-items-center rounded-full bg-white text-xs font-semibold text-neutral-900 dark:bg-neutral-900 dark:text-neutral-100">
          {done}/4
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
          {step.title}
        </p>
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          {step.text}
        </p>
      </div>
      {step.action && (
        <button
          type="button"
          onClick={step.run}
          className={`${SECONDARY} h-9 px-4`}
        >
          {step.action}
        </button>
      )}
    </div>
  );
}
