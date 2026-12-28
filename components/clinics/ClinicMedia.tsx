'use client';

import { BusyLabel } from '@/components/ui/busy-label';
import { useConfirm } from '@/components/ui/use-confirm';
import { useCSRF } from '@/hooks/useCSRF';
import { MAX_CLINIC_PHOTOS } from '@/lib/clinics/amenities';
import type { ClinicOwnerView } from '@/lib/clinics/ownerView';
import { ChevronLeft, ChevronRight, ImagePlus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { SECONDARY } from './clientApi';

/** Logo, cover and photos: each change is saved at once. */

export type PhotoAction =
  { add: File } | { remove: string } | { order: string[] };

const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';

export function LogoEditor({
  clinic,
  busy,
  onUpload,
}: {
  clinic: ClinicOwnerView;
  busy: boolean;
  onUpload: (file: File | null, csrf: string) => Promise<void>;
}) {
  const { csrfToken } = useCSRF();
  const csrf = csrfToken ?? '';
  return (
    <div>
      {clinic.logoUrl ? (
        <img
          src={clinic.logoUrl}
          alt={`Logo da ${clinic.name}`}
          width={96}
          height={96}
          className="mt-3 h-24 w-24 rounded-full object-cover"
        />
      ) : (
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
          Sem logo. A página mostra a inicial do nome.
        </p>
      )}
      <label className={`${SECONDARY} mt-3 w-full cursor-pointer`}>
        <BusyLabel busy={busy} busyText="Enviando…">
          {clinic.logoUrl ? 'Trocar logo' : 'Enviar logo'}
        </BusyLabel>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onUpload(file, csrf);
            e.target.value = '';
          }}
        />
      </label>
      {clinic.logoUrl && (
        <button
          type="button"
          className="mt-2 w-full text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-neutral-100"
          disabled={busy}
          onClick={() => void onUpload(null, csrf)}
        >
          Remover logo
        </button>
      )}
      <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
        JPG, PNG ou WebP, até 5 MB.
      </p>
    </div>
  );
}

export function CoverEditor({
  clinic,
  busy,
  onUpload,
}: {
  clinic: ClinicOwnerView;
  busy: boolean;
  onUpload: (file: File | null, csrf: string) => Promise<void>;
}) {
  const { csrfToken } = useCSRF();
  const csrf = csrfToken ?? '';
  return (
    <div>
      {clinic.coverUrl ? (
        <img
          src={clinic.coverUrl}
          alt="Capa atual da página da clínica"
          width={320}
          height={120}
          className="mt-3 aspect-[8/3] w-full rounded-xl object-cover"
        />
      ) : (
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
          Sem capa. A página começa direto pelo nome da clínica.
        </p>
      )}
      <label className={`${SECONDARY} mt-3 w-full cursor-pointer`}>
        <BusyLabel busy={busy} busyText="Enviando…">
          {clinic.coverUrl ? 'Trocar capa' : 'Enviar capa'}
        </BusyLabel>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onUpload(file, csrf);
            e.target.value = '';
          }}
        />
      </label>
      {clinic.coverUrl && (
        <button
          type="button"
          className="mt-2 w-full text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-neutral-100"
          disabled={busy}
          onClick={() => void onUpload(null, csrf)}
        >
          Remover capa
        </button>
      )}
      <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
        Imagem horizontal, por exemplo 1600 x 600. JPG, PNG ou WebP, até 5 MB.
      </p>
    </div>
  );
}

export function PhotosEditor({
  clinic,
  busy,
  onChange,
}: {
  clinic: ClinicOwnerView;
  busy: boolean;
  onChange: (action: PhotoAction, csrf: string) => Promise<string | null>;
}) {
  const { csrfToken } = useCSRF();
  const csrf = csrfToken ?? '';
  const [error, setError] = useState<string | null>(null);
  const photos = clinic.photos;
  const full = photos.length >= MAX_CLINIC_PHOTOS;

  const [confirm, confirmDialog] = useConfirm();
  const run = async (action: PhotoAction) => {
    if ('remove' in action) {
      const ok = await confirm({
        title: 'Remover esta foto?',
        description: 'Ela sai da página da clínica e não pode ser recuperada.',
        confirmText: 'Remover foto',
        destructive: true,
      });
      if (!ok) return;
    }
    setError(null);
    setError(await onChange(action, csrf));
  };
  const move = (from: number, to: number) => {
    const order = photos.map((p) => p.id);
    const [id] = order.splice(from, 1);
    order.splice(to, 0, id);
    void run({ order });
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-neutral-600 dark:text-neutral-300">
        Até {MAX_CLINIC_PHOTOS} fotos. A primeira abre o carrossel na página.
        Sem pacientes nas fotos.
      </p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {photos.map((photo, i) => (
          <li
            key={photo.id}
            className="rounded-xl border border-neutral-200 dark:border-neutral-700 p-1.5"
          >
            <div className="relative">
              <img
                src={photo.url}
                alt={`Foto ${i + 1} do espaço`}
                width={160}
                height={120}
                className="aspect-[4/3] w-full rounded-lg object-cover"
              />
              <span className="absolute left-1 top-1 rounded-full bg-black/60 px-1.5 text-xs font-semibold text-white">
                {i + 1}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between">
              <button
                type="button"
                disabled={busy || i === 0}
                onClick={() => move(i, i - 1)}
                aria-label={`Mover foto ${i + 1} para antes`}
                className="rounded-md p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run({ remove: photo.id })}
                aria-label={`Remover foto ${i + 1}`}
                className="rounded-md p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-red-50 dark:hover:bg-red-950 hover:text-red-700 dark:hover:text-red-300 disabled:opacity-30"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                disabled={busy || i === photos.length - 1}
                onClick={() => move(i, i + 1)}
                aria-label={`Mover foto ${i + 1} para depois`}
                className="rounded-md p-1.5 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </li>
        ))}
        {!full && (
          <li>
            <label
              className={`flex aspect-[4/3] h-full min-h-28 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-neutral-300 dark:border-neutral-700 text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:border-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 ${busy ? 'cursor-wait opacity-60' : 'cursor-pointer'}`}
            >
              <ImagePlus className="h-5 w-5" aria-hidden />
              <BusyLabel busy={busy} busyText="Salvando…">
                Adicionar foto
              </BusyLabel>
              <input
                type="file"
                accept={PHOTO_ACCEPT}
                className="sr-only"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void run({ add: file });
                  e.target.value = '';
                }}
              />
            </label>
          </li>
        )}
      </ul>
      {error && (
        <p
          role="alert"
          className="text-sm font-medium text-red-700 dark:text-red-300"
        >
          {error}
        </p>
      )}
      <p className="text-xs text-neutral-500 dark:text-neutral-400">
        JPG, PNG ou WebP, até 5 MB cada. As mudanças são salvas na hora.
      </p>
      {confirmDialog}
    </div>
  );
}
