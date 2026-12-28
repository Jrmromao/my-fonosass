'use client';

import { useCSRF } from '@/hooks/useCSRF';
import { useCallback } from 'react';

/** Client side of the clinic panels: shared classes and a JSON sender. */

export const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';
export const inputClass =
  'h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 focus:border-coral-500 focus:outline-none focus:ring-2 focus:ring-coral-500/20 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100';
export const PRIMARY = `inline-flex h-11 items-center justify-center rounded-md bg-coral-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-coral-800 disabled:opacity-60 ${focusRing}`;
export const SECONDARY = `inline-flex h-11 items-center justify-center rounded-md border border-neutral-300 bg-white px-5 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 ${focusRing}`;
export const GHOST = `inline-flex h-9 items-center justify-center rounded-md px-3 text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-neutral-100 disabled:opacity-60 ${focusRing}`;
export const CARD =
  'rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-700 dark:bg-neutral-900';
export const H2 =
  'font-display text-lg font-bold text-neutral-900 dark:text-neutral-100';
export const LABEL =
  'text-sm font-semibold text-neutral-900 dark:text-neutral-100';

export type ApiBody<T> =
  | { success: true; data?: T }
  | {
      success: false;
      error: string;
      fields?: Record<string, string[] | undefined>;
    };

const FAILED = {
  success: false as const,
  error: 'Não foi possível concluir. Tente novamente.',
};

/** JSON request with the CSRF header; never throws. */
export function useSend() {
  const { csrfToken } = useCSRF();
  return useCallback(
    async <T,>(
      url: string,
      method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
      body?: unknown
    ): Promise<ApiBody<T>> => {
      try {
        const res = await fetch(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrfToken ?? '',
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        return ((await res.json().catch(() => null)) ?? FAILED) as ApiBody<T>;
      } catch {
        return FAILED;
      }
    },
    [csrfToken]
  );
}

export async function getJson<T>(url: string): Promise<ApiBody<T>> {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    return ((await res.json().catch(() => null)) ?? FAILED) as ApiBody<T>;
  } catch {
    return FAILED;
  }
}

/** DD/MM/AAAA in Brasília time. */
export function formatDateBR(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
  });
}

export function FieldError({ messages }: { messages?: string[] }) {
  if (!messages?.length) return null;
  return (
    <p className="mt-1 text-sm text-coral-800 dark:text-coral-300">
      {messages[0]}
    </p>
  );
}
