import { redirect } from 'next/navigation';

// Old English URL. Still reached from emails already sent and Stripe
// sessions created before the move, so every query parameter is kept
// (tab=assinatura&checkout=success...). The page is /painel/perfil.
export default async function OldProfilePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const v of Array.isArray(value) ? value : value ? [value] : []) {
      params.append(key, v);
    }
  }
  const qs = params.toString();
  redirect(qs ? `/painel/perfil?${qs}` : '/painel/perfil');
}
