'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useCSRF } from '@/hooks/useCSRF';
import { fullNameSchema } from '@/lib/account/nameSchema';
import { useClerk, useUser } from '@clerk/nextjs';
import { useState } from 'react';

/**
 * "Dados da conta": the user fixes their own name here (PUT /api/user/profile,
 * which updates Clerk and then the DB) and changes the email through Clerk's
 * account modal, which verifies the new address (LGPD art. 18 III).
 */
export function AccountDetails() {
  const { user } = useUser();
  const { openUserProfile } = useClerk();
  const { csrfToken } = useCSRF();
  const { toast } = useToast();

  const currentName = user?.fullName || 'Usuário';
  const email = user?.primaryEmailAddress?.emailAddress ?? '';

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startEditing = () => {
    setName(user?.fullName ?? '');
    setError(null);
    setEditing(true);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = fullNameSchema.safeParse(name);
    if (!parsed.success) {
      setError('Informe seu nome completo (de 2 a 100 caracteres).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/user/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken ?? '',
        },
        body: JSON.stringify({ fullName: parsed.data }),
      });
      if (!res.ok) throw new Error('save-failed');
      await user?.reload();
      setEditing(false);
      toast({ title: 'Nome atualizado' });
    } catch {
      setError('Não foi possível salvar o nome. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dl className="divide-y divide-violet-200/70 dark:divide-neutral-800/70 rounded-2xl bg-violet-50 dark:bg-violet-950/40 px-5">
      <div className="grid gap-1 py-4 sm:grid-cols-[8rem_1fr] sm:gap-4">
        <dt className="text-sm font-semibold text-neutral-600 dark:text-neutral-400">
          Nome
        </dt>
        <dd className="min-w-0">
          {editing ? (
            <form onSubmit={save} className="space-y-3" noValidate>
              <Label htmlFor="account-name" className="sr-only">
                Nome completo
              </Label>
              <Input
                id="account-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                maxLength={100}
                aria-invalid={!!error}
                aria-describedby={error ? 'account-name-error' : undefined}
              />
              {error && (
                <p
                  id="account-name-error"
                  role="alert"
                  className="text-sm text-red-700 dark:text-red-400"
                >
                  {error}
                </p>
              )}
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={saving}>
                  {saving ? 'Salvando…' : 'Salvar'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={saving}
                  onClick={() => setEditing(false)}
                >
                  Cancelar
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex items-start justify-between gap-3">
              <span className="block break-words text-sm text-neutral-900 dark:text-neutral-100">
                {currentName}
              </span>
              <button
                type="button"
                onClick={startEditing}
                className="shrink-0 text-sm font-semibold text-coral-800 dark:text-coral-300 hover:underline"
              >
                Editar
              </button>
            </div>
          )}
        </dd>
      </div>

      <div className="grid gap-1 py-4 sm:grid-cols-[8rem_1fr] sm:gap-4">
        <dt className="text-sm font-semibold text-neutral-600 dark:text-neutral-400">
          E-mail
        </dt>
        <dd className="min-w-0">
          <div className="flex items-start justify-between gap-3">
            <span className="block break-all text-sm text-neutral-900 dark:text-neutral-100">
              {email}
            </span>
            <button
              type="button"
              onClick={() => openUserProfile()}
              className="shrink-0 text-sm font-semibold text-coral-800 dark:text-coral-300 hover:underline"
            >
              Alterar
            </button>
          </div>
          <span className="text-xs text-neutral-600 dark:text-neutral-400">
            O novo endereço é verificado por segurança antes de valer.
          </span>
        </dd>
      </div>
    </dl>
  );
}
