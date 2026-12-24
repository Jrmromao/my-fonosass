import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { findInviteByToken } from '@/lib/clinics/team';
import { isClinicsEnabled } from '@/lib/features';
import { auth } from '@clerk/nextjs/server';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Convite para a equipe',
  robots: { index: false, follow: false },
  // The token is in the URL: never send it to other sites.
  referrer: 'no-referrer',
};

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';
const PRIMARY = `inline-flex h-11 items-center justify-center rounded-md bg-coral-700 px-5 text-sm font-semibold text-white hover:bg-coral-800 ${focusRing}`;
const SECONDARY = `inline-flex h-11 items-center justify-center rounded-md border border-neutral-300 bg-white px-5 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 ${focusRing}`;

const PANEL = '/painel/perfil-publico#clinicas';

/**
 * Landing page of the invitation e-mail (docs/specs/clinicas, R3, D4). It
 * never binds anything by itself: the invitation is accepted in the panel,
 * where the confirmed e-mail of the account must match the invitation.
 */
export default async function ClinicInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  if (!isClinicsEnabled()) notFound();
  const { token } = await params;
  const invite = await findInviteByToken(token);
  const { userId } = await auth();
  const back = encodeURIComponent(PANEL);

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <SharedNavbar />
      <main id="main-content" className="pb-16 pt-28 md:pt-32">
        <div className="mx-auto max-w-xl px-6">
          {!invite ? (
            <section className="rounded-3xl border border-neutral-200 p-8">
              <h1 className="font-display text-2xl font-bold">
                Convite não encontrado
              </h1>
              <p className="mt-3 text-base text-neutral-700">
                Este link não é válido ou o convite já foi usado. Peça um novo
                convite à clínica.
              </p>
            </section>
          ) : invite.expired ? (
            <section className="rounded-3xl border border-neutral-200 p-8">
              <h1 className="font-display text-2xl font-bold">
                Convite expirado
              </h1>
              <p className="mt-3 text-base text-neutral-700">
                O convite da {invite.clinicName} passou da validade. Peça um
                novo à clínica.
              </p>
            </section>
          ) : (
            <section className="rounded-3xl bg-sun-300 p-8 text-violet-950">
              <h1 className="font-display text-2xl font-bold md:text-3xl">
                Você foi convidada para a equipe da {invite.clinicName}
              </h1>
              <p className="mt-3 text-base">
                {invite.billing === 'CLINIC'
                  ? 'A clínica paga o seu acesso completo ao Almanaque da Fala enquanto você estiver na equipe.'
                  : 'Você aparece na equipe da clínica e mantém a sua própria assinatura.'}{' '}
                Sua conta e seu perfil continuam sendo seus.
              </p>
              <p className="mt-3 text-sm">
                Use a conta com o mesmo e-mail que recebeu o convite. O convite
                só aparece depois que esse e-mail for confirmado.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                {userId ? (
                  <Link href={PANEL} className={PRIMARY}>
                    Ver e aceitar o convite
                  </Link>
                ) : (
                  <>
                    <Link
                      href={`/cadastro?redirect_url=${back}`}
                      className={PRIMARY}
                    >
                      Criar conta
                    </Link>
                    <Link
                      href={`/entrar?redirect_url=${back}`}
                      className={SECONDARY}
                    >
                      Já tenho conta
                    </Link>
                  </>
                )}
              </div>
            </section>
          )}
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
