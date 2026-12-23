'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  CONTACT_MESSAGE_MAX,
  CONTACT_SUBJECTS,
  CONTACT_SUBJECT_LABELS,
  contactMessageSchema,
} from '@/lib/support/contactMessage';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';

type ContactFormInput = z.input<typeof contactMessageSchema>;
type ContactFormOutput = z.output<typeof contactMessageSchema>;

const FIELD_CLASS =
  'h-10 border-neutral-200 bg-white text-sm focus-visible:border-coral-700 focus-visible:ring-2 focus-visible:ring-coral-700/30';

const ERROR_CLASS = 'mt-1.5 text-xs text-destructive';

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className={ERROR_CLASS}>
      {message}
    </p>
  );
}

export default function ContatoClient() {
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const confirmationRef = useRef<HTMLDivElement>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormInput, unknown, ContactFormOutput>({
    resolver: zodResolver(contactMessageSchema),
    defaultValues: {
      nome: '',
      email: '',
      assunto: undefined,
      mensagem: '',
      website: '',
    },
  });

  const messageLength = (watch('mensagem') ?? '').length;

  const onSubmit = async (values: ContactFormOutput) => {
    setServerError(null);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const body: { success?: boolean; error?: string } = await response
        .json()
        .catch(() => ({}));

      if (!response.ok || !body.success) {
        setServerError(
          body.error ?? 'Não foi possível enviar. Tente novamente.'
        );
        return;
      }

      reset();
      setSubmitted(true);
      // Move focus to the confirmation so screen reader users hear it.
      requestAnimationFrame(() => confirmationRef.current?.focus());
    } catch {
      setServerError(
        'Sem conexão com o servidor. Verifique a internet e tente novamente.'
      );
    }
  };

  if (submitted) {
    return (
      <div
        ref={confirmationRef}
        tabIndex={-1}
        role="status"
        className="rounded-2xl border border-neutral-200 bg-white p-8 text-center focus:outline-none"
      >
        <CheckCircle className="mx-auto h-8 w-8 text-emerald-600" aria-hidden />
        <h2 className="mt-3 font-display text-xl font-bold text-neutral-900">
          Mensagem enviada
        </h2>
        <p className="mt-2 text-sm text-neutral-600">
          Recebemos a sua mensagem e respondemos em até 24 horas úteis, no
          e-mail que você informou.
        </p>
        <Button
          type="button"
          variant="ghost"
          className="mt-5 text-sm font-medium text-neutral-600 hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2"
          onClick={() => setSubmitted(false)}
        >
          Enviar outra mensagem
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="relative space-y-5 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label
            htmlFor="nome"
            className="mb-1.5 block text-sm font-medium text-neutral-900"
          >
            Nome
          </Label>
          <Input
            id="nome"
            autoComplete="name"
            aria-invalid={Boolean(errors.nome)}
            aria-describedby={errors.nome ? 'nome-erro' : undefined}
            className={FIELD_CLASS}
            {...register('nome')}
          />
          <FieldError id="nome-erro" message={errors.nome?.message} />
        </div>
        <div>
          <Label
            htmlFor="email"
            className="mb-1.5 block text-sm font-medium text-neutral-900"
          >
            E-mail
          </Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'email-erro' : undefined}
            className={FIELD_CLASS}
            {...register('email')}
          />
          <FieldError id="email-erro" message={errors.email?.message} />
        </div>
      </div>

      <div>
        <Label
          htmlFor="assunto"
          className="mb-1.5 block text-sm font-medium text-neutral-900"
        >
          Assunto
        </Label>
        <select
          id="assunto"
          defaultValue=""
          aria-invalid={Boolean(errors.assunto)}
          aria-describedby={errors.assunto ? 'assunto-erro' : undefined}
          className={`${FIELD_CLASS} w-full rounded-md border px-3 focus-visible:outline-none`}
          {...register('assunto')}
        >
          <option value="" disabled>
            Selecione um assunto
          </option>
          {CONTACT_SUBJECTS.map((subject) => (
            <option key={subject} value={subject}>
              {CONTACT_SUBJECT_LABELS[subject]}
            </option>
          ))}
        </select>
        <FieldError id="assunto-erro" message={errors.assunto?.message} />
      </div>

      <div>
        <Label
          htmlFor="mensagem"
          className="mb-1.5 block text-sm font-medium text-neutral-900"
        >
          Mensagem
        </Label>
        <Textarea
          id="mensagem"
          rows={6}
          maxLength={CONTACT_MESSAGE_MAX}
          aria-invalid={Boolean(errors.mensagem)}
          aria-describedby={
            errors.mensagem
              ? 'mensagem-erro mensagem-contador'
              : 'mensagem-contador'
          }
          className="resize-none border-neutral-200 bg-white text-sm focus-visible:border-coral-700 focus-visible:ring-2 focus-visible:ring-coral-700/30 focus-visible:ring-offset-0"
          {...register('mensagem')}
        />
        <div className="flex items-start justify-between gap-4">
          <FieldError id="mensagem-erro" message={errors.mensagem?.message} />
          <p
            id="mensagem-contador"
            className="ml-auto mt-1.5 text-xs text-neutral-600"
          >
            {messageLength}/{CONTACT_MESSAGE_MAX}
          </p>
        </div>
      </div>

      {/* Honeypot: invisible and unreachable for people, filled in by bots. */}
      <div
        aria-hidden
        className="absolute -left-[9999px] h-0 w-0 overflow-hidden"
      >
        <label htmlFor="website">Não preencha este campo</label>
        <input
          id="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          {...register('website')}
        />
      </div>

      {serverError && (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {serverError}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-neutral-600">
          Usamos seus dados apenas para responder a esta mensagem. Veja a{' '}
          <a
            href="/privacidade"
            className="underline decoration-neutral-300 underline-offset-4 hover:text-neutral-900"
          >
            Política de Privacidade
          </a>
          .
        </p>
        <Button
          type="submit"
          loading={isSubmitting}
          className="h-10 shrink-0 bg-coral-700 px-6 text-sm font-semibold text-white shadow-none hover:bg-coral-800 focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2"
        >
          {isSubmitting ? 'Enviando...' : 'Enviar mensagem'}
        </Button>
      </div>
    </form>
  );
}
