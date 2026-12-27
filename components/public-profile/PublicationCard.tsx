'use client';

import { BusyLabel } from '@/components/ui/busy-label';
import { Check, Circle } from 'lucide-react';
import { useState } from 'react';
import { focusRing, type OwnerView, PRIMARY, SECONDARY } from './profileFields';
import { ShareProfileButton } from './ShareProfileButton';

/**
 * Where the profile stands and what to do next
 * (docs/specs/perfil-clinica-ux, R2, R3).
 */
export function PublicationCard({
  view,
  dirty,
  busy,
  onPublish,
  onUnpublish,
}: {
  view: OwnerView;
  dirty: boolean;
  busy: string | null;
  onPublish: () => void;
  onUnpublish: () => void;
}) {
  const [consent, setConsent] = useState(false);
  const status = view.moderationBlocked
    ? 'Suspenso pela equipe'
    : view.visible
      ? 'No ar'
      : view.published
        ? 'Publicado, mas fora do ar (assinatura inativa)'
        : 'Ainda não publicado';
  const checklist = [
    { done: true, label: 'Dados obrigatórios preenchidos' },
    { done: !!view.photoUrl, label: 'Foto de rosto (recomendado)' },
    { done: !!view.bio.trim(), label: 'Apresentação (recomendado)' },
  ];

  return (
    <section
      aria-labelledby="publicacao"
      className="rounded-3xl bg-white p-6 dark:bg-neutral-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2
            id="publicacao"
            className="font-display text-xl font-bold text-neutral-900 dark:text-neutral-100"
          >
            {status}
          </h2>
          {view.visible && view.profileUrl && (
            <p className="mt-1 break-all text-sm text-neutral-600 dark:text-neutral-300">
              {view.profileUrl.replace(/^https?:\/\/(www\.)?/, '')}
            </p>
          )}
          <ul className="mt-3 space-y-1.5">
            {checklist.map((item) => (
              <li
                key={item.label}
                className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-200"
              >
                {item.done ? (
                  <Check
                    className="h-4 w-4 text-coral-800 dark:text-coral-300"
                    aria-hidden
                  />
                ) : (
                  <Circle
                    className="h-4 w-4 text-neutral-500 dark:text-neutral-400"
                    aria-hidden
                  />
                )}
                {item.label}
                <span className="sr-only">
                  {item.done ? ': feito' : ': falta'}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={
              view.visible && view.profileUrl
                ? view.profileUrl
                : '/previa/perfil'
            }
            target="_blank"
            rel="noopener noreferrer"
            className={SECONDARY}
          >
            {view.visible ? 'Ver página' : 'Ver como os pais veem'}
          </a>
          {view.visible && view.profileUrl && (
            <ShareProfileButton
              url={view.shortUrl ?? view.profileUrl}
              title={`${view.displayName} · Fonoaudiologia`}
              label="Compartilhar"
            />
          )}
          {view.published && (
            <button
              type="button"
              className={SECONDARY}
              disabled={busy !== null}
              onClick={onUnpublish}
            >
              <BusyLabel busy={busy === 'unpublish'} busyText="Despublicando…">
                Despublicar
              </BusyLabel>
            </button>
          )}
        </div>
      </div>

      {!view.published && !view.moderationBlocked && (
        <div className="mt-5 space-y-3 border-t border-neutral-200 pt-5 dark:border-neutral-700">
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
            disabled={!consent || dirty || busy !== null}
            onClick={onPublish}
          >
            <BusyLabel busy={busy === 'publish'} busyText="Publicando…">
              Publicar perfil
            </BusyLabel>
          </button>
          {dirty && (
            <p className="text-sm text-neutral-600 dark:text-neutral-300">
              Salve as alterações antes de publicar.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
