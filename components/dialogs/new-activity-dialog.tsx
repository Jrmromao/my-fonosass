'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import {
  addActivityPage,
  createActivity,
  submitActivityForReview,
} from '@/lib/actions/activity.action';
import {
  ACCEPTED_PAGE_EXTENSIONS,
  MAX_ACTIVITY_PAGES,
  MAX_PAGE_LABEL,
  formatPageSize,
  newPagesError,
  pageFileError,
  sortPagesByName,
} from '@/lib/activities/uploadLimits';
import { ACTIVITY_CATEGORIES, findCategory } from '@/lib/activityCategories';
import { phonemeLabel } from '@/lib/activityLabels';
import { PHONEME_GROUPS } from '@/lib/phonemes';
import { Plus } from 'lucide-react';
import { useState } from 'react';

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
    setProgress(null);
  };

  const handleFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = sortPagesByName(Array.from(e.target.files ?? []));
    setPages(picked);
    setError(newPagesError(picked));
  };

  /** Best effort: remove a draft whose pages did not all upload. */
  const discardDraft = async (activityId: string) => {
    try {
      await fetch(`/api/admin/activities/${activityId}`, {
        method: 'DELETE',
        headers: { 'X-CSRF-Token': csrfToken ?? '' },
      });
    } catch {
      // Left as a Rascunho in Recursos, where it can be deleted.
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

  const triggerClass = 'h-9 text-sm mt-1';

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
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            Nova atividade
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2" noValidate>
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
              className="h-9 text-sm mt-1"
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
              className="text-sm mt-1 resize-none"
              placeholder="Pelo menos 10 caracteres"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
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
                <SelectTrigger className={triggerClass} aria-label="Categoria">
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
              {MAX_PAGE_LABEL} cada. A ordem segue o nome do arquivo (01, 02…).
            </p>
            <Input
              id="files"
              type="file"
              accept={ACCEPTED_PAGE_EXTENSIONS}
              multiple
              aria-describedby="files-hint"
              onChange={handleFilesChange}
              disabled={submitting}
              className="h-9 text-sm mt-1.5"
            />
            {pages.length > 0 && (
              <ol className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-md border border-neutral-200 p-2 text-xs dark:border-neutral-800">
                {pages.map((file, i) => {
                  const bad =
                    pageFileError(file) !== null || i >= MAX_ACTIVITY_PAGES;
                  return (
                    <li
                      key={`${file.name}-${i}`}
                      className={
                        bad
                          ? 'flex justify-between gap-2 text-red-700 dark:text-red-300'
                          : 'flex justify-between gap-2 text-neutral-700 dark:text-neutral-300'
                      }
                    >
                      <span className="truncate">
                        {i + 1}. {file.name}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatPageSize(file.size)}
                      </span>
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

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 text-sm"
              disabled={submitting}
              onClick={() => handleOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              className="h-9 bg-neutral-900 dark:bg-neutral-100 text-sm text-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200"
              disabled={submitting || (pages.length > 0 && !csrfToken)}
            >
              {submitting ? progress || 'Criando...' : 'Criar atividade'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
