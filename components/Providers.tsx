'use client';

import '@/lib/i18n'; // Initialize i18n
import '@/lib/zodConfig'; // zod without eval (CSP)
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    // No ThemeProvider here: public pages are light-only. The dashboard has
    // its own light/dark/system theme (components/theme/DashboardThemeProvider,
    // mounted in DashboardShell). next-themes is not used: its inline script
    // would be blocked by the signed-in area's nonce CSP.
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
