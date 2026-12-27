'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useEffect, useRef, useState } from 'react';

/**
 * The real public page (/previa/perfil) in a frame of phone or computer size
 * (docs/specs/perfil-clinica-ux, R6, R7). The frame has its own viewport, so
 * the page lays out exactly as on that device; it is then scaled to fit.
 */

export type Device = 'mobile' | 'desktop';

const SIZES = {
  mobile: { width: 390, height: 780 },
  desktop: { width: 1280, height: 820 },
} as const;

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

export function DeviceToggle({
  device,
  onChange,
}: {
  device: Device;
  onChange: (next: Device) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Tamanho da prévia"
      className="inline-flex rounded-lg bg-neutral-100 p-0.5 dark:bg-neutral-800"
    >
      {(
        [
          ['mobile', 'Celular'],
          ['desktop', 'Computador'],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={device === value}
          onClick={() => onChange(value)}
          className={`rounded-md px-3 py-1 text-xs font-semibold ${focusRing} ${
            device === value
              ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-900 dark:text-neutral-100'
              : 'text-neutral-600 dark:text-neutral-300'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function PreviewFrame({
  device,
  version,
  maxWidth,
}: {
  device: Device;
  /** Changes after every save, to load the page again. */
  version: string;
  maxWidth?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(maxWidth ?? 340);
  const { width, height } = SIZES[device];

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) =>
      setAvailable(entry.contentRect.width)
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const bezel = device === 'mobile' ? 18 : 2;
  const scale = Math.min(
    1,
    (Math.min(available, maxWidth ?? available) - bezel) / width
  );

  return (
    <div ref={box} className="w-full">
      <div
        className={`mx-auto w-fit overflow-hidden bg-white dark:bg-white shadow-2xl shadow-neutral-900/10 ${
          device === 'mobile'
            ? 'rounded-[2.5rem] border-[9px] border-neutral-900 dark:border-neutral-700'
            : 'rounded-xl border border-neutral-200 dark:border-neutral-700'
        }`}
      >
        <div
          className="overflow-hidden"
          style={{ width: width * scale, height: height * scale }}
        >
          <iframe
            key={`${device}-${version}`}
            src="/previa/perfil?moldura=1"
            title={
              device === 'mobile'
                ? 'Prévia do perfil no celular'
                : 'Prévia do perfil no computador'
            }
            className="origin-top-left border-0"
            style={{ width, height, transform: `scale(${scale})` }}
          />
        </div>
      </div>
    </div>
  );
}

export function PreviewDialog({
  open,
  onOpenChange,
  initial,
  version,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: Device;
  version: string;
}) {
  const [device, setDevice] = useState<Device>(initial);
  useEffect(() => {
    if (open) setDevice(initial);
  }, [open, initial]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[94vh] max-w-5xl overflow-y-auto bg-neutral-50 dark:bg-neutral-900">
        <DialogHeader>
          <DialogTitle>Como os pais veem</DialogTitle>
          <DialogDescription>
            A última versão salva da sua página.
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-center">
          <DeviceToggle device={device} onChange={setDevice} />
        </div>
        <PreviewFrame
          device={device}
          version={version}
          maxWidth={device === 'mobile' ? 330 : undefined}
        />
      </DialogContent>
    </Dialog>
  );
}
