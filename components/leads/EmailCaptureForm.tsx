'use client';

import type { LeadSource } from '@/lib/leads/leadSchema';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

interface EmailCaptureFormProps {
  source: LeadSource;
  phoneme?: string;
  heading?: string;
}

type FormStatus = 'idle' | 'loading' | 'success' | 'error';

export default function EmailCaptureForm({
  source,
  phoneme,
  heading = 'Receba atividades e novidades por e-mail',
}: EmailCaptureFormProps) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<FormStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const inputId = `lead-email-${source}-${phoneme ?? 'geral'}`;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === 'loading') return;

    const form = event.currentTarget;
    const honeypot =
      (form.elements.namedItem('website') as HTMLInputElement | null)?.value ??
      '';

    setStatus('loading');
    setError(null);

    try {
      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          source,
          ...(phoneme ? { phoneme } : {}),
          website: honeypot,
        }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          data?.error ?? 'Não foi possível salvar seu e-mail agora.'
        );
      }

      setStatus('success');
      setEmail('');
    } catch (err) {
      setStatus('error');
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar seu e-mail agora.'
      );
    }
  }

  if (status === 'success') {
    return (
      <div
        role="status"
        className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-left text-sm leading-relaxed text-emerald-900"
      >
        Quase pronto! Enviamos um e-mail de confirmação para você. Abra o e-mail
        e clique no link para confirmar sua inscrição.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="text-left">
      <label
        htmlFor={inputId}
        className="block text-sm font-semibold text-neutral-900"
      >
        {heading}
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id={inputId}
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder="seu@email.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={status === 'loading'}
          className="h-10 w-full flex-1 rounded-md border border-neutral-200 bg-white px-3 text-sm text-neutral-900 placeholder:text-neutral-600 focus:border-coral-500 focus:outline-none focus:ring-2 focus:ring-coral-500/20 disabled:opacity-70"
        />
        <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="hidden"
        />
        <button
          type="submit"
          disabled={status === 'loading'}
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-md bg-neutral-900 px-5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
        >
          {status === 'loading' ? 'Enviando…' : 'Quero receber'}
        </button>
      </div>
      {status === 'error' && error ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <p className="mt-2 text-xs leading-relaxed text-neutral-600">
        Sem spam. Você pode cancelar quando quiser. Ao enviar, você concorda com
        a{' '}
        <Link
          href="/privacidade"
          className="underline decoration-neutral-300 underline-offset-2 transition-colors hover:text-neutral-900"
        >
          Política de Privacidade
        </Link>
        .
      </p>
    </form>
  );
}
