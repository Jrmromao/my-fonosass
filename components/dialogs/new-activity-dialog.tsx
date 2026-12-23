'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  dialogFullScreenOnMobile,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useCSRF } from '@/hooks/useCSRF';
import { cn } from '@/lib/utils';
import {
  addActivityPage,
  createActivity,
  submitActivityForReview,
} from '@/lib/actions/activity.action';
import {
  ACCEPTED_PAGE_EXTENSIONS,
  MAX_ACTIVITY_PAGES,
  MAX_PAGE_LABEL,
  findIdenticalPages,
  formatPageSize,
  newPagesError,
  pageFileError,
  sortPagesByName,
} from '@/lib/activities/uploadLimits';
import { ACTIVITY_CATEGORIES, findCategory } from '@/lib/activityCategories';
import { phonemeLabel } from '@/lib/activityLabels';
import { PHONEME_GROUPS } from '@/lib/phonemes';
import { Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';

const REQUIRED_SELECTS: { name: string; label: string }[] = [
  { name: 'category', label: 'categoria' },
];

interface NewActivityDialogProps {
  /** Called with the new activity's name after it is saved. */
  onSuccess?: (name: string) => void;
}

export function NewActivityDialog({ onSuccess }: NewActivityDialogProps) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Pages in upload order (sorted by file name).
  const [pages, setPages] = useState<File[]>([]);
  // copies[i] = index of an earlier page with the same content, or null.
  const [copies, setCopies] = useState<(number | null)[]>([]);
  const [checkingCopies, setCheckingCopies] = useState(false);
  const copyCheck = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // "Enviando página 3 de 10…" while uploading.
  const [progress, setProgress] = useState<string | null>(null);
  const { csrfToken } = useCSRF();
  const [categoryId, setCategoryId] = useState('');
  // Controlled so it can be cleared when the category changes.
  const [phoneme, setPhoneme] = useState('');
  const category = findCategory(categoryId);

  const resetFields = () => {
    setCategoryId('');
    setPhoneme('');
    setError(null);
    setPages([]);
    setCopies([]);
    setProgress(null);
  };

  /** Replace the page list, then look for identical files (async). */
  const updatePages = (next: File[]) => {
    const sorted = sortPagesByName(next);
    setPages(sorted);
    setCopies(sorted.map(() => null));
    setError(newPagesError(sorted));
    const run = ++copyCheck.current;
    setCheckingCopies(true);
    findIdenticalPages(sorted)
      .then((found) => {
        if (run === copyCheck.current) setCopies(found);
      })
      .catch(() => {
        // Unreadable file: the upload reports it.
      })
      .finally(() => {
        if (run === copyCheck.current) setCheckingCopies(false);
      });
  };

  // Each pick adds to the list; the list (with its remove buttons) is what
  // gets sent, so the input is cleared to allow picking the same file again.
  const handleFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length > 0) updatePages([...pages, ...picked]);
  };

  const removePage = (index: number) =>
    updatePages(pages.filter((_, i) => i !== index));

  const hasCopies = copies.some((c) => c !== null);

  /** Best effort: remove a draft whose pages did not all upload. */
  const discardDraft = async (activityId: string) => {
    try {
      await fetch(`/api/admin/activities/${activityId}`, {
        method: 'DELETE',
        headers: { 'X-CSRF-Token': csrfToken ?? '' },
      });
    } catch {
      // Left as a Rascunho in Administração > Atividades, where it can be deleted.
    }
  };

  const handleOpenChange = (next: boolean) => {
    if (submitting) return;
    setOpen(next);
    if (!next) resetFields();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const form = e.currentTarget;
    const formData = new FormData(form);
    // Controlled Radix selects: send the state, not the hidden <select>,
    // which falls back to its first option when the value is empty.
    formData.set('category', categoryId);
    formData.set('phoneme', category?.requiresPhoneme ? phoneme : '');

    // Radix selects don't block submit on their own: check them here.
    const missing = REQUIRED_SELECTS.filter((f) => !formData.get(f.name));
    if (category?.requiresPhoneme && !phoneme) {
      // Keep the message in form order: categoria, fonema
      missing.unshift({ name: 'phoneme', label: 'fonema' });
    }
    if (missing.length > 0) {
      setError(`Escolha: ${missing.map((f) => f.label).join(', ')}.`);
      return;
    }

    const pagesProblem = newPagesError(pages);
    if (pagesProblem) {
      setError(pagesProblem);
      return;
    }
    if (hasCopies) {
      setError('Há páginas repetidas, marcadas como cópia. Remova-as.');
      return;
    }

    setSubmitting(true);
    let draftId: string | null = null;
    try {
      setProgress('Criando atividade...');
      const created = await createActivity(formData);
      if (!created.success || !created.activity) {
        setError(created.error || 'Não foi possível criar a atividade.');
        return;
      }
      draftId = created.activity.id;

      // One request per page, in order: each stays under the body limit and
      // the library shows pages in upload order.
      for (const [index, file] of pages.entries()) {
        setProgress(`Enviando página ${index + 1} de ${pages.length}...`);
        const pageData = new FormData();
        pageData.set('activityId', draftId);
        pageData.set('file', file);
        const sent = await addActivityPage(pageData);
        if (!sent.success) {
          await discardDraft(draftId);
          setError(
            `Página ${index + 1} ("${file.name}"): ${sent.error || 'não foi enviada.'} Nada foi salvo.`
          );
          return;
        }
      }

      setProgress('Finalizando...');
      const submitted = await submitActivityForReview(draftId);
      if (!submitted.success) {
        await discardDraft(draftId);
        setError(
          `${submitted.error || 'Não foi possível enviar para revisão.'} Nada foi salvo.`
        );
        return;
      }

      const name = String(formData.get('name') || '').trim();
      form.reset();
      resetFields();
      setOpen(false);
      onSuccess?.(name);
    } catch {
      // Thrown by the framework, e.g. a body over the size limit or a
      // network failure: the action itself never ran.
      if (draftId) await discardDraft(draftId);
      setError(
        'Não foi possível enviar. Verifique a conexão e tente de novo. Nada foi salvo.'
      );
    } finally {
      setSubmitting(false);
      setProgress(null);
    }
  };

  // 44px tall on phones (touch), 36px from sm.
  const triggerClass = 'mt-1 h-11 text-sm sm:h-9';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          size="sm"
          className="h-9 bg-neutral-900 dark:bg-neutral-100 text-sm text-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200"
        >
          <Plus className="h-4 w-4 mr-1.5" aria-hidden />
          Nova atividade
        </Button>
      </DialogTrigger>
      <DialogContent
        className={cn(
          'flex max-h-[calc(100dvh-2rem)] max-w-lg flex-col gap-0 p-0',
          dialogFullScreenOnMobile
        )}
      >
        <DialogHeader className="border-b border-border px-4 py-4 pr-12 text-left sm:px-6">
          <DialogTitle className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            Nova atividade
          </DialogTitle>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
          noValidate
        >
          {/* Only this part scrolls; header and buttons stay put. */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
            <div>
              <Label
                htmlFor="name"
                className="text-sm text-neutral-900 dark:text-neutral-100"
              >
                Nome
              </Label>
              <Input
                id="name"
                name="name"
                required
                minLength={3}
                className="mt-1 h-11 text-base sm:h-9 md:text-sm"
                placeholder="Ex.: Caça-palavras: animais"
              />
            </div>

            <div>
              <Label
                htmlFor="description"
                className="text-sm text-neutral-900 dark:text-neutral-100"
              >
                Descrição
              </Label>
              <Textarea
                id="description"
                name="description"
                required
                minLength={10}
                rows={3}
                className="mt-1 resize-none text-base md:text-sm"
                placeholder="Pelo menos 10 caracteres"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
              <div>
                <Label className="text-sm text-neutral-900 dark:text-neutral-100">
                  Categoria
                </Label>
                <Select
                  name="category"
                  value={categoryId}
                  onValueChange={(v) => {
                    setCategoryId(v);
                    setPhoneme('');
                  }}
                >
                  <SelectTrigger
                    className={triggerClass}
                    aria-label="Categoria"
                  >
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {ACTIVITY_CATEGORIES.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {/* Always visible so it is easy to find; only used for Fonema. */}
              <div>
                <Label
                  className={
                    category && !category.requiresPhoneme
                      ? 'text-sm text-neutral-400 dark:text-neutral-500'
                      : 'text-sm text-neutral-900 dark:text-neutral-100'
                  }
                >
                  Fonema
                </Label>
                <Select
                  name="phoneme"
                  value={phoneme}
                  onValueChange={setPhoneme}
                  disabled={!category?.requiresPhoneme}
                >
                  <SelectTrigger className={triggerClass} aria-label="Fonema">
                    <SelectValue
                      placeholder={
                        !category
                          ? 'Escolha a categoria'
                          : category.requiresPhoneme
                            ? 'Selecione'
                            : 'Não se aplica'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {PHONEME_GROUPS.map((group) => (
                      <SelectGroup key={group.id}>
                        <SelectLabel>{group.title}</SelectLabel>
                        {group.entries.map((entry) => (
                          <SelectItem key={entry.code} value={entry.code}>
                            {phonemeLabel(entry.code)}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label
                htmlFor="files"
                className="text-sm text-neutral-900 dark:text-neutral-100"
              >
                Páginas
              </Label>
              <p
                id="files-hint"
                className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400"
              >
                Até {MAX_ACTIVITY_PAGES} páginas em PDF, PNG ou JPG, até{' '}
                {MAX_PAGE_LABEL} cada. A ordem segue o nome do arquivo (01,
                02…).
              </p>
              {/* The native input is hidden: its "N arquivos" text would not
                  follow removals from the list below. */}
              <input
                ref={fileInputRef}
                id="files"
                type="file"
                accept={ACCEPTED_PAGE_EXTENSIONS}
                multiple
                aria-describedby="files-hint"
                onChange={handleFilesChange}
                disabled={submitting}
                className="sr-only"
                tabIndex={-1}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2 h-11 w-full text-sm sm:h-9 sm:w-auto"
                disabled={submitting}
                onClick={() => fileInputRef.current?.click()}
              >
                <Plus className="mr-1.5 h-4 w-4" aria-hidden />
                {pages.length > 0
                  ? 'Adicionar mais arquivos'
                  : 'Escolher arquivos'}
              </Button>
              {pages.length > 0 && (
                <ol className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-md border border-neutral-200 p-1.5 text-xs dark:border-neutral-800">
                  {pages.map((file, i) => {
                    const copyOf = copies[i] ?? null;
                    const bad =
                      copyOf !== null ||
                      pageFileError(file) !== null ||
                      i >= MAX_ACTIVITY_PAGES;
                    return (
                      <li
                        key={`${i}-${file.name}-${file.size}-${file.lastModified}`}
                        className={cn(
                          'flex min-w-0 items-center gap-2 rounded pl-1.5',
                          bad
                            ? 'text-red-700 dark:text-red-300'
                            : 'text-neutral-700 dark:text-neutral-300'
                        )}
                      >
                        <span className="min-w-0 flex-1 truncate">
                          {i + 1}. {file.name}
                          {copyOf !== null && (
                            <span className="ml-1.5 font-semibold">
                              (cópia da página {copyOf + 1})
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {formatPageSize(file.size)}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-10 w-10 shrink-0 p-0 sm:h-7 sm:w-7"
                          disabled={submitting}
                          onClick={() => removePage(i)}
                          aria-label={`Remover ${file.name}`}
                          title="Remover"
                        >
                          <X className="h-4 w-4" aria-hidden />
                        </Button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-sm text-red-800 dark:text-red-200"
              >
                {error}
              </p>
            )}
          </div>

          {/* Phones: full-width buttons, primary at the bottom (thumb). */}
          <div className="flex flex-col-reverse gap-2 border-t border-border px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:flex-row sm:justify-end sm:px-6 sm:pb-4">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-11 w-full text-sm sm:h-9 sm:w-auto"
              disabled={submitting}
              onClick={() => handleOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              className="h-11 w-full bg-neutral-900 dark:bg-neutral-100 text-sm text-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 sm:h-9 sm:w-auto"
              disabled={
                submitting || checkingCopies || (pages.length > 0 && !csrfToken)
              }
            >
              {submitting ? progress || 'Criando...' : 'Criar atividade'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
