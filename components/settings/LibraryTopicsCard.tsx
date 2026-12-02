'use client';

import { Spinner } from '@/components/ui/spinner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useCSRF } from '@/hooks/useCSRF';
import { LIBRARY_PATH } from '@/lib/libraryUrl';
import {
  listPublicTopics,
  PUBLIC_ACTIVITIES_PATH,
  topicNoun,
} from '@/lib/publicTopics';
import {
  TEMPLATE_PLACEHOLDER,
  topicPublicTemplate,
} from '@/lib/topicPublicTemplate';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ExternalLink } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useState } from 'react';

// Admin: edit the paragraph shown at the top of each library topic page.
// Saved in LibraryTopicContent; "Restaurar padrão" deletes the custom text.

// Keep in sync with TOPIC_ABOUT_MAX / TOPIC_PUBLIC_MAX
// (lib/libraryTopicContent.ts, server-only).
const MAX = 800;
const PUBLIC_MAX = 6000;

interface TopicContent {
  slug: string;
  title: string;
  defaultAbout: string;
  customAbout: string | null;
  updatedAt: string | null;
  publicBody: string | null;
  publicUpdatedAt: string | null;
}

interface ListResponse {
  success: boolean;
  data?: TopicContent[];
  error?: string;
}

const QUERY_KEY = ['admin-library-topics'];

// Loaded only when a topic is opened: keeps the editor out of the admin bundle.
const RichTextEditor = dynamic(() => import('./RichTextEditor'), {
  ssr: false,
  loading: () => (
    <div className="min-h-[21rem] rounded-md border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900" />
  ),
});

export function LibraryTopicsCard() {
  const { data, isLoading, isError, refetch } = useQuery<TopicContent[]>({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const res = await fetch('/api/admin/library-topics');
      const json: ListResponse = await res.json().catch(() => ({
        success: false,
      }));
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || 'Falha ao carregar');
      }
      return json.data;
    },
  });
  const [open, setOpen] = useState<string | null>(null);
  const customCount = data?.filter((t) => t.customAbout !== null).length ?? 0;
  const publicCount = data?.filter((t) => t.publicBody !== null).length ?? 0;

  return (
    <section className="rounded-2xl bg-violet-50 dark:bg-violet-950/40 p-6">
      <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
        Textos da biblioteca
      </h3>
      <p className="mt-1 mb-5 text-sm text-neutral-600 dark:text-neutral-400">
        O parágrafo que aparece no topo da página de cada fonema e tema. Sem
        texto próprio, a página usa o texto padrão. Cada tema também pode ter um
        texto mais longo para a página pública (/atividades), que ajuda a página
        a aparecer no Google.
        {data &&
          ` ${customCount} de ${data.length} parágrafos personalizados, ${publicCount} com texto da página pública.`}
      </p>

      {isLoading ? (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-400"
        >
          <Spinner className="h-4 w-4" />
          Carregando…
        </p>
      ) : isError || !data ? (
        <p role="alert" className="text-sm text-destructive">
          Não foi possível carregar os textos.{' '}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => refetch()}
          >
            Tentar de novo
          </button>
        </p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800 rounded-md border border-neutral-200 dark:border-neutral-800">
          {data.map((topic) => (
            <li key={topic.slug}>
              <button
                type="button"
                aria-expanded={open === topic.slug}
                onClick={() => setOpen(open === topic.slug ? null : topic.slug)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800/50"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                    {topic.title}
                  </span>
                  <span
                    className={`rounded-sm px-1.5 py-0.5 text-[11px] font-semibold ${
                      topic.customAbout !== null
                        ? 'bg-sun-200 text-violet-950'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    {topic.customAbout !== null ? 'Personalizado' : 'Padrão'}
                  </span>
                  {topic.publicBody !== null && (
                    <span className="rounded-sm bg-sky-200 px-1.5 py-0.5 text-[11px] font-semibold text-violet-950">
                      Página pública
                    </span>
                  )}
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-neutral-600 dark:text-neutral-400 transition-transform ${
                    open === topic.slug ? 'rotate-180' : ''
                  }`}
                  aria-hidden
                />
              </button>
              {open === topic.slug && <TopicEditor topic={topic} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TopicEditor({ topic }: { topic: TopicContent }) {
  const queryClient = useQueryClient();
  const { csrfToken } = useCSRF();
  const [text, setText] = useState(topic.customAbout ?? topic.defaultAbout);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);

  const current = topic.customAbout ?? topic.defaultAbout;
  const dirty = text.trim() !== current.trim();
  const tooLong = text.length > MAX;

  const send = async (method: 'PUT' | 'DELETE') => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/admin/library-topics/${encodeURIComponent(topic.slug)}`,
        {
          method,
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrfToken ?? '',
          },
          body: method === 'PUT' ? JSON.stringify({ about: text }) : undefined,
        }
      );
      const json: { success?: boolean; error?: string } = await res
        .json()
        .catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Não foi possível salvar.');
      }
      if (method === 'DELETE') setText(topic.defaultAbout);
      setMessage({
        kind: 'ok',
        text: method === 'PUT' ? 'Texto salvo.' : 'Texto padrão restaurado.',
      });
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      // Topic pages read the text through ['library-topic', slug].
      queryClient.invalidateQueries({ queryKey: ['library-topic'] });
    } catch (error) {
      setMessage({
        kind: 'error',
        text:
          error instanceof Error ? error.message : 'Não foi possível salvar.',
      });
    } finally {
      setSaving(false);
    }
  };

  const fieldId = `topic-about-${topic.slug}`;

  return (
    <div className="space-y-3 border-t border-neutral-100 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50 px-4 py-4">
      <label htmlFor={fieldId} className="sr-only">
        Texto de {topic.title}
      </label>
      <Textarea
        id={fieldId}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        className="bg-white dark:bg-neutral-900 text-sm"
        aria-describedby={`${fieldId}-count`}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span
          id={`${fieldId}-count`}
          className={
            tooLong
              ? 'font-semibold text-destructive'
              : 'text-neutral-600 dark:text-neutral-400'
          }
        >
          {text.length}/{MAX} caracteres
        </span>
        <Link
          href={`${LIBRARY_PATH}/${topic.slug}`}
          target="_blank"
          className="inline-flex items-center gap-1 font-semibold text-neutral-900 dark:text-neutral-100 underline underline-offset-2"
        >
          Ver página
          <ExternalLink className="h-3 w-3" aria-hidden />
        </Link>
      </div>
      {topic.customAbout !== null && (
        <details className="text-xs text-neutral-600 dark:text-neutral-400">
          <summary className="cursor-pointer font-semibold">
            Ver texto padrão
          </summary>
          <p className="mt-1">{topic.defaultAbout}</p>
        </details>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          className="h-9 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200"
          disabled={saving || !csrfToken || !dirty || tooLong || !text.trim()}
          onClick={() => send('PUT')}
        >
          {saving ? 'Salvando…' : 'Salvar'}
        </Button>
        {topic.customAbout !== null && (
          <Button
            size="sm"
            variant="outline"
            className="h-9 border-neutral-300 dark:border-neutral-700"
            disabled={saving || !csrfToken}
            onClick={() => send('DELETE')}
          >
            Restaurar padrão
          </Button>
        )}
      </div>
      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={`text-sm ${
            message.kind === 'error'
              ? 'text-destructive'
              : 'text-green-800 dark:text-green-200'
          }`}
        >
          {message.text}
        </p>
      )}

      <PublicTextEditor topic={topic} />
    </div>
  );
}

/**
 * Longer public text of the topic (/atividades/[slug]), in markdown. Saved in
 * LibraryTopicPublicContent; "Remover" deletes it (the page then shows only
 * the short paragraph and the activities).
 */
function PublicTextEditor({ topic }: { topic: TopicContent }) {
  const queryClient = useQueryClient();
  const { csrfToken } = useCSRF();
  const publicTopic = listPublicTopics().find((t) => t.slug === topic.slug);
  const [text, setText] = useState(topic.publicBody ?? '');
  // Bumped to load new content into the editor (template, removal).
  const [editorKey, setEditorKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    kind: 'ok' | 'error';
    text: string;
  } | null>(null);

  const dirty = text.trim() !== (topic.publicBody ?? '').trim();
  const tooLong = text.length > PUBLIC_MAX;
  const hasPlaceholder = TEMPLATE_PLACEHOLDER.test(text);
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  const send = async (method: 'PUT' | 'DELETE') => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/admin/library-topics/${encodeURIComponent(topic.slug)}/public`,
        {
          method,
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrfToken ?? '',
          },
          body: method === 'PUT' ? JSON.stringify({ body: text }) : undefined,
        }
      );
      const json: { success?: boolean; error?: string } = await res
        .json()
        .catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Não foi possível salvar.');
      }
      if (method === 'DELETE') {
        setText('');
        setEditorKey((k) => k + 1);
      }
      setMessage({
        kind: 'ok',
        text:
          method === 'PUT'
            ? 'Texto da página pública salvo.'
            : 'Texto da página pública removido.',
      });
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    } catch (error) {
      setMessage({
        kind: 'error',
        text:
          error instanceof Error ? error.message : 'Não foi possível salvar.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (!publicTopic) return null;
  const fieldId = `topic-public-${topic.slug}`;
  const publicPath = `${PUBLIC_ACTIVITIES_PATH}/${publicTopic.publicSlug}`;

  return (
    <div className="mt-2 space-y-3 border-t border-neutral-200 dark:border-neutral-700 pt-4">
      <div>
        <p
          id={fieldId}
          className="text-sm font-semibold text-neutral-900 dark:text-neutral-100"
        >
          Texto da página pública
        </p>
        <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
          Aparece na aba &ldquo;Sobre&rdquo; de {publicPath}. Use os botões para
          títulos, negrito e listas, ou selecione um trecho para formatar. Entre
          200 e 400 palavras é o ideal.
        </p>
      </div>
      {!text.trim() && (
        <Button
          size="sm"
          variant="outline"
          className="h-8 border-neutral-300 dark:border-neutral-700"
          onClick={() => {
            setText(
              topicPublicTemplate(topicNoun(publicTopic), publicTopic.isPhoneme)
            );
            setEditorKey((k) => k + 1);
          }}
        >
          Inserir estrutura sugerida
        </Button>
      )}
      <RichTextEditor
        key={editorKey}
        initialMarkdown={text}
        onChange={setText}
        ariaLabel={`Texto da página pública de ${topic.title}`}
        ariaDescribedBy={`${fieldId}-count`}
        placeholder="Comece a escrever, ou use “Inserir estrutura sugerida”."
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span
          id={`${fieldId}-count`}
          className={
            tooLong
              ? 'font-semibold text-destructive'
              : 'text-neutral-600 dark:text-neutral-400'
          }
        >
          {words} palavras · {text.length}/{PUBLIC_MAX} caracteres
        </span>
        <Link
          href={publicPath}
          target="_blank"
          className="inline-flex items-center gap-1 font-semibold text-neutral-900 dark:text-neutral-100 underline underline-offset-2"
        >
          Ver página pública
          <ExternalLink className="h-3 w-3" aria-hidden />
        </Link>
      </div>
      {hasPlaceholder && (
        <p className="text-xs text-amber-800 dark:text-amber-200">
          Complete ou apague os trechos &ldquo;[Escreva aqui…]&rdquo; antes de
          salvar.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          className="h-9 bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200"
          disabled={
            saving ||
            !csrfToken ||
            !dirty ||
            tooLong ||
            hasPlaceholder ||
            !text.trim()
          }
          onClick={() => send('PUT')}
        >
          {saving ? 'Salvando…' : 'Salvar texto da página'}
        </Button>
        {topic.publicBody !== null && (
          <Button
            size="sm"
            variant="outline"
            className="h-9 border-neutral-300 dark:border-neutral-700"
            disabled={saving || !csrfToken}
            onClick={() => send('DELETE')}
          >
            Remover
          </Button>
        )}
      </div>
      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={`text-sm ${
            message.kind === 'error'
              ? 'text-destructive'
              : 'text-green-800 dark:text-green-200'
          }`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
