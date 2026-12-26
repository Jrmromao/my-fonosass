'use client';

import { Toaster } from 'sonner';

/**
 * The one toaster of the app (mounted in the root layout). Toasts come from
 * lib/ui/notify.ts (and the old hooks/use-toast, which forwards here).
 * Bottom right on desktop, full width at the bottom on phones; screen
 * readers hear them through Sonner's live region.
 */
export function AppToaster() {
  return (
    <Toaster
      position="bottom-right"
      closeButton
      richColors
      // Above the clinic page's sticky WhatsApp bar on phones.
      mobileOffset={{ bottom: 88 }}
      toastOptions={{
        classNames: {
          toast: 'font-sans text-sm',
          title: 'font-semibold',
        },
      }}
    />
  );
}
