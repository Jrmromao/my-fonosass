'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useCSRF } from '@/hooks/useCSRF';
import {
  ISSUE_CATEGORIES,
  ISSUE_CATEGORY_LABELS,
  ISSUE_MESSAGE_MAX,
  ISSUE_MESSAGE_MIN,
  type IssueCategory,
} from '@/lib/support/issueReport';
import {
  openReportIssue,
  registerIssueDialog,
} from '@/lib/support/reportIssue';
import { Flag } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

type Status = 'idle' | 'sending' | 'sent' | 'error';

const triggerClass = {
  // Desktop sidebar: "Suporte", a row like the other items.
  sidebar:
    'flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700',
  sidebarCompact:
    'flex h-10 w-full items-center justify-center rounded-xl text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700',
  // Mobile "Mais" sheet: a row like the other sheet items.
  menu: 'flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-neutral-700 dark:text-neutral-300 transition-colors hover:bg-violet-50 dark:hover:bg-violet-950/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700',
} as const;

/** "Reportar problema" in the desktop sidebar or the mobile drawer
 * (`variant="menu"`). Opens the single ReportIssueDialog. */
export function ReportIssueButton({
  variant = 'sidebar',
}: {
  variant?: keyof typeof triggerClass;
}) {
  return (
    <button
      type="button"
      onClick={() => openReportIssue()}
      className={triggerClass[variant]}
      aria-label={
        variant === 'sidebarCompact' ? 'Reportar problema' : undefined
      }
      title={variant === 'sidebarCompact' ? 'Reportar problema' : undefined}
    >
      <Flag
        className={
          variant === 'menu' ? 'h-5 w-5' : 'h-[18px] w-[18px] shrink-0'
        }
        aria-hidden="true"
      />
      {variant !== 'sidebarCompact' && 'Reportar problema'}
    </button>
  );
}

/** The report form, mounted once in DashboardShell. */
export function ReportIssueDialog() {
  const { csrfToken } = useCSRF();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<IssueCategory>('PROBLEMA');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<Status>('idle');

  // Opened from an error message: start from what the screen said.
  useEffect(
    () =>
      registerIssueDialog((errorText) => {
        if (errorText) {
          setCategory('PROBLEMA');
          setStatus('idle');
          setMessage(`Erro exibido: ${errorText}\n`);
        }
        setOpen(true);
      }),
    []
  );

  const tooShort = message.trim().length < ISSUE_MESSAGE_MIN;

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next && status === 'sent') {
      setMessage('');
      setCategory('PROBLEMA');
    }
    if (!next) setStatus('idle');
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (tooShort || status === 'sending') return;
    setStatus('sending');
    try {
      const res = await fetch('/api/user/report-issue', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken ?? '',
        },
        body: JSON.stringify({
          category,
          message,
          pagePath: pathname || undefined,
        }),
      });
      setStatus(res.ok ? 'sent' : 'error');
    } catch {
      setStatus('error');
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-md">
          {status === 'sent' ? (
            <>
              <DialogHeader>
                <DialogTitle>Mensagem enviada</DialogTitle>
                <DialogDescription>
                  Obrigada por avisar. Vamos analisar e, se precisarmos de mais
                  detalhes, responderemos por e-mail.
                </DialogDescription>
              </DialogHeader>
              <Button
                type="button"
                className="bg-coral-700 text-white hover:bg-coral-700/90"
                onClick={() => handleOpenChange(false)}
              >
                Fechar
              </Button>
            </>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <DialogHeader>
                <DialogTitle>Reportar problema</DialogTitle>
                <DialogDescription>
                  Conte o que aconteceu. Enviamos a página em que você está para
                  facilitar a análise.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-1.5">
                <label
                  htmlFor="issue-category"
                  className="text-sm font-medium text-neutral-900 dark:text-neutral-100"
                >
                  Tipo
                </label>
                <select
                  id="issue-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as IssueCategory)}
                  className="h-9 w-full rounded-md border border-input bg-white dark:bg-neutral-900 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700"
                >
                  {ISSUE_CATEGORIES.map((value) => (
                    <option key={value} value={value}>
                      {ISSUE_CATEGORY_LABELS[value]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="issue-message"
                  className="text-sm font-medium text-neutral-900 dark:text-neutral-100"
                >
                  Descrição
                </label>
                <Textarea
                  id="issue-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={ISSUE_MESSAGE_MAX}
                  rows={5}
                  placeholder="O que você estava tentando fazer e o que aconteceu?"
                />
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Mínimo de {ISSUE_MESSAGE_MIN} caracteres.
                </p>
              </div>

              {status === 'error' && (
                <p
                  role="alert"
                  className="text-sm text-red-700 dark:text-red-300"
                >
                  Não foi possível enviar. Tente novamente em instantes.
                </p>
              )}

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenChange(false)}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={tooShort || status === 'sending'}
                  className="bg-coral-700 text-white hover:bg-coral-700/90"
                >
                  {status === 'sending' ? 'Enviando...' : 'Enviar'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
