import { toast } from 'sonner';
import { canReportIssue, openReportIssue } from '@/lib/support/reportIssue';

/**
 * Feedback after an action (DESIGN_SYSTEM.md, "Feedback de ações"): one
 * short pt-BR sentence, in a toast. Success goes away on its own; errors
 * stay longer and have a close button, because the user must read them.
 * Field errors stay next to the field; the toast only says what happened.
 * In the signed-in area error toasts offer "Reportar problema"; pass
 * `report: false` when the user only has to fix the form.
 * Client code only (the toaster lives in the root layout).
 */
export const notify = {
  success(title: string, description?: string) {
    return toast.success(title, { description, duration: 4000 });
  },
  error(
    title: string,
    description?: string,
    { report = true }: { report?: boolean } = {}
  ) {
    return toast.error(title, {
      description,
      duration: 8000,
      ...(report && canReportIssue()
        ? {
            action: {
              label: 'Reportar problema',
              onClick: () => openReportIssue(title),
            },
          }
        : {}),
    });
  },
  info(title: string, description?: string) {
    return toast(title, { description, duration: 5000 });
  },
};
