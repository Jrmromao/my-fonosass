'use client';

import { ReportIssueButton } from '@/components/layout/ReportIssueButton';
import { ClinicAccessBanner } from '@/components/clinics/ClinicAccessBanner';
import { Sidebar } from '@/components/layout/Sidebar';
import { ViewAsBanner } from '@/components/layout/ViewAsBanner';
import { DashboardThemeProvider } from '@/components/theme/DashboardThemeProvider';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

/** Signed-in app frame: sidebar + content, with the shared query client and
 * the dashboard theme (light / dark / system). */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <DashboardThemeProvider>
        {/* overflow-x-clip, not -hidden: hidden makes these boxes scroll
          containers, which breaks position: sticky in the pages. */}
        <div className="flex min-h-screen bg-violet-50 dark:bg-background text-neutral-900 dark:text-neutral-100 overflow-x-clip">
          <Sidebar />
          {/* pb clears the mobile tab bar (56px + iPhone home indicator) and,
              from md, the floating "Reportar problema" button. */}
          <main className="flex-1 overflow-x-clip min-w-0 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-20">
            <ViewAsBanner />
            <ClinicAccessBanner />
            {children}
          </main>
          <ReportIssueButton />
        </div>
      </DashboardThemeProvider>
    </QueryClientProvider>
  );
}
