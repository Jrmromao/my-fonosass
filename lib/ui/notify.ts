import { toast } from 'sonner';

/**
 * Feedback after an action (DESIGN_SYSTEM.md, "Feedback de ações"): one
 * short pt-BR sentence, in a toast. Success goes away on its own; errors
 * stay longer and have a close button, because the user must read them.
 * Field errors stay next to the field; the toast only says what happened.
 * Client code only (the toaster lives in the root layout).
 */
export const notify = {
  success(title: string, description?: string) {
    return toast.success(title, { description, duration: 4000 });
  },
  error(title: string, description?: string) {
    return toast.error(title, { description, duration: 8000 });
  },
  info(title: string, description?: string) {
    return toast(title, { description, duration: 5000 });
  },
};
