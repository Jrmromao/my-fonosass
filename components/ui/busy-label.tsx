import { Spinner } from './spinner';

/**
 * Content of a button during an action: spinner + "Salvando…" while busy,
 * the normal label otherwise. The button itself must also get
 * `disabled={busy}` and `aria-busy={busy}` (no double submit).
 */
export function BusyLabel({
  busy,
  busyText,
  children,
}: {
  busy: boolean;
  busyText: string;
  children: React.ReactNode;
}) {
  if (!busy) return <>{children}</>;
  return (
    <span className="inline-flex items-center gap-2">
      <Spinner className="h-4 w-4 text-current" />
      {busyText}
    </span>
  );
}
