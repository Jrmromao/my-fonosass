'use client';

import Link from 'next/link';
import { ActivityManagerPanel } from '@/components/dashboard/ActivityManagerPanel';
import {
  ActivityReviewPanel,
  usePendingActivities,
} from '@/components/dashboard/ActivityReviewPanel';
import { AnalyticsPanel } from '@/components/dashboard/AnalyticsPanel';
import { BuildBadge } from '@/components/dashboard/BuildBadge';
import { ClinicModerationPanel } from '@/components/dashboard/ClinicModerationPanel';
import { ReleaseNotesPanel } from '@/components/dashboard/ReleaseNotesPanel';
import { isClinicsEnabled, isKitsEnabled } from '@/lib/features';
import { KitsPanel } from '@/components/kits/KitsPanel';
import { AdminPanel } from '@/components/settings/AdminPanel';
import { PageHeader } from '@/components/layout/PageHeader';
import { TONES } from '@/components/library/tones';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { LoadingBlock } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUserRole } from '@/hooks/useUserRole';
import { useEffect, useState } from 'react';

const TABS = [
  { value: 'atividades', label: 'Atividades' },
  { value: 'revisao', label: 'Revisão' },
  { value: 'estatisticas', label: 'Estatísticas' },
  { value: 'novidades', label: 'Changelog' },
  // Testing ("Ver como"), free activities of the month, topic texts. Used to
  // live in Perfil > Administração.
  { value: 'ferramentas', label: 'Ferramentas' },
  // Clinic approval queue (docs/specs/clinicas), behind its flag.
  ...(isClinicsEnabled()
    ? ([{ value: 'clinicas', label: 'Clínicas' }] as const)
    : []),
  // Shareable activity kits (docs/specs/kits-compartilhaveis), behind its flag.
  ...(isKitsEnabled() ? ([{ value: 'kits', label: 'Kits' }] as const) : []),
] as const;

// 2x2 equal segments on phones (all visible, nothing scrolls), one compact
// row from sm up. The active tab stands out from the bg-muted list.
const tabTriggerClass =
  'h-10 rounded-lg px-2 text-sm font-semibold text-neutral-600 hover:text-violet-950 data-[state=active]:bg-sun-300 data-[state=active]:text-violet-950 data-[state=active]:shadow-sm dark:text-neutral-400 dark:hover:text-neutral-100 dark:data-[state=active]:bg-background dark:data-[state=active]:text-foreground sm:h-auto sm:px-4 sm:py-2';

// The panels are focusable (Radix); their focus ring drew a coral frame
// around the whole tab after a click. Controls inside keep theirs.
const panelClass = 'focus-visible:ring-0 focus-visible:ring-offset-0';

export default function AdminResourcesPage() {
  const { role, isLoading } = useUserRole();
  const { data: pendingList } = usePendingActivities(role === 'ADMIN');
  const pendingCount =
    pendingList?.filter((a) => a.status === 'PENDING_REVIEW').length ?? 0;
  // ?tab=revisao opens Revisão directly (link shown after creating an
  // activity); ?tab=ferramentas is where "Sair do modo de teste" lands.
  const [tab, setTab] = useState<string>('atividades');
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('tab');
    if (requested && TABS.some((t) => t.value === requested)) setTab(requested);
  }, []);

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <LoadingBlock />
      </div>
    );
  }

  if (role !== 'ADMIN') {
    return (
      <div className="container mx-auto px-4 py-8">
        <Alert>
          <AlertDescription>
            Acesso negado. Esta área é só para administradores.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div>
      {/* Reviewing needs the height: no banner there. */}
      {tab === 'revisao' ? (
        <h1 className="px-4 pt-4 font-display text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
          Administração
        </h1>
      ) : (
        <PageHeader
          band={TONES.violet.band}
          title="Administração"
          description="Atividades, revisão, números da biblioteca, changelog e ferramentas de teste."
          actions={<BuildBadge />}
        />
      )}

      <div className="p-4">
        <Tabs value={tab} onValueChange={setTab} className="space-y-6">
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl bg-white p-1 shadow-sm ring-1 ring-violet-200/70 dark:bg-muted dark:ring-0 sm:inline-flex sm:w-auto sm:gap-1">
            {TABS.map((t) => (
              <TabsTrigger
                key={t.value}
                value={t.value}
                className={tabTriggerClass}
              >
                {t.label}
                {t.value === 'revisao' && pendingCount > 0 && (
                  <span className="ml-1.5 rounded-full bg-coral-700 px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums text-white">
                    {pendingCount}
                    <span className="sr-only"> pendentes</span>
                  </span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="atividades" className={`space-y-4 ${panelClass}`}>
            <div className="flex justify-end">
              <Link
                href="/painel/administracao/lote"
                className="inline-flex h-10 items-center rounded-md bg-coral-700 px-4 text-sm font-semibold text-white hover:bg-coral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2"
              >
                Enviar em lote
              </Link>
            </div>
            <ActivityManagerPanel />
          </TabsContent>

          <TabsContent value="revisao" className={`space-y-4 ${panelClass}`}>
            <ActivityReviewPanel />
          </TabsContent>

          <TabsContent value="estatisticas" className={panelClass}>
            <AnalyticsPanel />
          </TabsContent>

          <TabsContent value="novidades" className={panelClass}>
            <ReleaseNotesPanel />
          </TabsContent>

          <TabsContent value="ferramentas" className={panelClass}>
            <AdminPanel />
          </TabsContent>

          {isKitsEnabled() && (
            <TabsContent value="kits" className={panelClass}>
              <KitsPanel />
            </TabsContent>
          )}

          {isClinicsEnabled() && (
            <TabsContent value="clinicas" className={panelClass}>
              <ClinicModerationPanel />
            </TabsContent>
          )}
        </Tabs>
      </div>
    </div>
  );
}
