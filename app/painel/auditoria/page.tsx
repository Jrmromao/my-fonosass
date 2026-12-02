'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCallback, useEffect, useState } from 'react';

interface AuditRow {
  id: string;
  createdAt: string;
  actorType: 'ADMIN' | 'USER' | 'MACHINE' | 'ANONYMOUS';
  actorId: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  ip: string | null;
  metadata: Record<string, string | number | boolean | null> | null;
  /** Looked up when read (lib/audit/describe.ts); the trail stores ids. */
  names: {
    actor: { name: string; email: string } | null;
    actorDeleted: boolean;
    target: string | null;
    targetDeleted: boolean;
  } | null;
}

const TARGET_LABEL: Record<string, string> = {
  Activity: 'Atividade',
  User: 'Usuário',
  DataCorrectionRequest: 'Pedido de correção',
  FreeSampleSelection: 'Atividades grátis de',
  LibraryTopicContent: 'Texto da biblioteca',
  LibraryTopicPublicContent: 'Texto da página pública',
};

// Metadata keys and values shown in Portuguese; unknown ones as key=value.
const FIELD_LABEL: Record<string, string> = {
  name: 'nome',
  description: 'descrição',
  phoneme: 'fonema',
  type: 'tipo',
  status: 'status',
};

function describeMetadata(
  metadata: NonNullable<AuditRow['metadata']>
): string[] {
  return Object.entries(metadata)
    .filter(([, value]) => value !== null && value !== '')
    .map(([key, value]) => {
      if (key === 'fields' && typeof value === 'string') {
        const fields = value
          .split(',')
          .map((f) => FIELD_LABEL[f.trim()] ?? f.trim());
        return `Campos alterados: ${fields.join(', ')}`;
      }
      if (key === 'count') return `Quantidade: ${value}`;
      if (key === 'files') return `Páginas: ${value}`;
      if (key === 'length') return `Tamanho do texto: ${value} caracteres`;
      if (key === 'outcome') return `Resultado: ${value}`;
      return `${key}=${String(value)}`;
    });
}

// Filter value = action prefix understood by the API ('' = everything).
const FILTERS = [
  { value: 'all', prefix: '', label: 'Tudo' },
  { value: 'admin.', prefix: 'admin.', label: 'Ações de administradores' },
  { value: 'security.', prefix: 'security.', label: 'Eventos de segurança' },
] as const;

const ACTION_LABEL: Record<string, string> = {
  'admin.waiting_list.read': 'Leitura da lista de espera',
  'admin.correction_request.resolve': 'Resposta a pedido de correção',
  'admin.activities.sync': 'Sincronização de atividades',
  'admin.free_samples.set': 'Definição das atividades grátis',
  'admin.free_samples.clear': 'Volta ao rodízio automático',
  'admin.library_topic.update': 'Texto da biblioteca alterado',
  'admin.library_topic.reset': 'Texto da biblioteca restaurado',
  'admin.library_topic.public_update': 'Texto da página pública alterado',
  'admin.library_topic.public_reset': 'Texto da página pública removido',
  'admin.monitoring.clear': 'Limpeza de dados de monitoramento',
  'admin.cache.clear': 'Limpeza de cache',
  'admin.user.insert': 'Usuário criado',
  'admin.user.invite': 'Convite enviado',
  'admin.user.update': 'Usuário alterado',
  'admin.user.remove': 'Usuário removido',
  'admin.audit.read': 'Consulta ao registro de auditoria',
  'admin.activity.update': 'Atividade editada',
  'admin.activity.archive': 'Atividade arquivada',
  'admin.activity.restore': 'Atividade restaurada',
  'admin.activity.delete': 'Atividade excluída',
  'security.admin_denied': 'Acesso admin negado a usuário comum',
  'security.approval_token_invalid': 'Token de revisão inválido',
  'security.csp_violation':
    'Violação da política de segurança de conteúdo (CSP)',
};

const ACTOR_LABEL = {
  ADMIN: 'Administrador',
  USER: 'Usuário',
  MACHINE: 'Automação',
  ANONYMOUS: 'Anônimo',
} as const;

export default function AuditTrailPage() {
  const [filter, setFilter] = useState<string>('all');
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(
    async (reset: boolean, after: string | null) => {
      setLoading(true);
      setError(false);
      try {
        const params = new URLSearchParams({ limit: '50' });
        const prefix = FILTERS.find((f) => f.value === filter)?.prefix;
        if (prefix) params.set('action', prefix);
        if (!reset && after) params.set('cursor', after);

        const res = await fetch(`/api/admin/audit-events?${params}`);
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error();
        const events: AuditRow[] = json.data.events;
        setRows((prev) => (reset ? events : [...prev, ...events]));
        setCursor(json.data.nextCursor);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    [filter]
  );

  useEffect(() => {
    load(true, null);
  }, [load]);

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6">
      <div>
        <h1 className="text-2xl font-bold text-violet-950 dark:text-violet-100">
          Registro de auditoria
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Ações de administradores sobre dados pessoais e eventos de segurança.
          Somente leitura. Os registros guardam apenas identificadores; os nomes
          são consultados na hora de exibir. Registros são apagados após 6
          meses.
        </p>
      </div>

      <div className="w-64">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FILTERS.map((f) => (
              <SelectItem key={f.value} value={f.value}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error && (
        <p className="text-sm text-red-600 dark:text-red-400">
          Não foi possível carregar o registro.
        </p>
      )}
      {!loading && !error && rows.length === 0 && (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Nenhum evento registrado.
        </p>
      )}

      <div className="divide-y rounded-lg border bg-white dark:bg-neutral-900">
        {rows.map((e) => (
          <div key={e.id} className="space-y-1 p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">
                {ACTION_LABEL[e.action] ?? e.action}
              </span>
              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                {new Date(e.createdAt).toLocaleString('pt-BR')}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-neutral-700 dark:text-neutral-300">
              <Badge variant="outline">{ACTOR_LABEL[e.actorType]}</Badge>
              {e.actorId && (
                <span title={`ID: ${e.actorId}`}>
                  {e.names?.actor ? (
                    <>
                      <span className="font-medium text-neutral-900 dark:text-neutral-100">
                        {e.names.actor.name}
                      </span>{' '}
                      <span className="text-neutral-500 dark:text-neutral-400">
                        ({e.names.actor.email})
                      </span>
                    </>
                  ) : (
                    <span className="italic text-neutral-500">
                      {e.names?.actorDeleted ? 'Usuário excluído' : e.actorId}
                    </span>
                  )}
                </span>
              )}
            </div>
            {e.targetType && (
              <p
                className="text-sm text-neutral-700 dark:text-neutral-300"
                title={e.targetId ? `ID: ${e.targetId}` : undefined}
              >
                <span className="text-neutral-500 dark:text-neutral-400">
                  {TARGET_LABEL[e.targetType] ?? e.targetType}:
                </span>{' '}
                {e.names?.target ? (
                  <span className="font-medium text-neutral-900 dark:text-neutral-100">
                    {e.names.target}
                  </span>
                ) : (
                  <span className="italic text-neutral-500">
                    {e.names?.targetDeleted
                      ? 'excluído(a)'
                      : (e.targetId ?? '')}
                  </span>
                )}
              </p>
            )}
            {((e.metadata && Object.keys(e.metadata).length > 0) || e.ip) && (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {[
                  ...(e.metadata ? describeMetadata(e.metadata) : []),
                  ...(e.ip ? [`IP ${e.ip}`] : []),
                ].join(' · ')}
              </p>
            )}
          </div>
        ))}
      </div>

      {cursor && (
        <Button
          variant="outline"
          loading={loading}
          onClick={() => load(false, cursor)}
        >
          {loading ? 'Carregando...' : 'Carregar mais'}
        </Button>
      )}
      {loading && rows.length === 0 && (
        <div role="status" aria-live="polite" className="space-y-2">
          <span className="sr-only">Carregando...</span>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-14 w-full rounded-lg bg-white dark:bg-neutral-900"
            />
          ))}
        </div>
      )}
    </div>
  );
}
