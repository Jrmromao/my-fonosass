/**
 * Opens the "Reportar problema" dialog from anywhere in the signed-in area
 * (sidebar, mobile menu, error messages). The dialog registers itself while
 * mounted (DashboardShell); elsewhere there is nothing to open. Client only.
 */
type Opener = (errorText?: string) => void;

let opener: Opener | null = null;

export function registerIssueDialog(open: Opener): () => void {
  opener = open;
  return () => {
    if (opener === open) opener = null;
  };
}

export function canReportIssue(): boolean {
  return opener !== null;
}

export function openReportIssue(errorText?: string): void {
  opener?.(errorText);
}
