import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useInAppBrowser } from '@/lib/browser/useInAppBrowser';
import { secondaryButtonClass } from './AuthShell';

interface GoogleButtonProps {
  onClick: () => void;
  disabled: boolean;
  loading: boolean;
}

export default function GoogleButton({
  onClick,
  disabled,
  loading,
}: GoogleButtonProps) {
  const inApp = useInAppBrowser();
  if (inApp) {
    return (
      <p className="mb-4 rounded-md bg-neutral-100 px-3 py-2 text-sm text-neutral-700">
        O Google não permite entrar por dentro deste aplicativo. Use seu email
        abaixo, ou abra o site no navegador do celular.
      </p>
    );
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      disabled={disabled}
      className={secondaryButtonClass}
    >
      {loading ? (
        <Spinner className="mr-2 h-4 w-4 text-current" />
      ) : (
        <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden>
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
      )}
      Continuar com Google
    </Button>
  );
}

export function OrDivider() {
  // Nothing to separate when the Google button is not offered.
  const inApp = useInAppBrowser();
  if (inApp) return null;

  return (
    <div className="relative my-5" role="separator" aria-label="ou">
      <div className="absolute inset-0 flex items-center" aria-hidden>
        <span className="w-full border-t border-neutral-200" />
      </div>
      <div className="relative flex justify-center">
        <span className="bg-white px-3 text-xs text-neutral-600">
          ou com seu email
        </span>
      </div>
    </div>
  );
}
