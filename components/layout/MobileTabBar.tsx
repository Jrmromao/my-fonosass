'use client';

import { useIsClinicAdministrator } from '@/lib/clinics/useIsClinicAdministrator';
import { LogoutConfirmDialog } from '@/components/layout/LogoutConfirmDialog';
import { ReportIssueButton } from '@/components/layout/ReportIssueButton';
import { ThemeSwitcher } from '@/components/theme/ThemeSwitcher';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { useUserRole } from '@/hooks/useUserRole';
import {
  isClinicRegistrationOpen,
  isClinicsEnabled,
  isPublicProfileEnabled,
  isKitsEnabled,
} from '@/lib/features';
import { cn } from '@/lib/utils';
import { useClerk, useUser } from '@clerk/nextjs';
import {
  BarChart2,
  BookMarked,
  BookOpen,
  Building2,
  ClipboardList,
  Contact,
  FolderCog,
  HelpCircle,
  Layers,
  LogOut,
  Menu,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
}

// One tap away. Everything else lives in "Mais", so nothing is listed twice.
const tabs: NavItem[] = [
  { title: 'Painel', href: '/painel', icon: BarChart2 },
  { title: 'Biblioteca', href: '/painel/biblioteca', icon: BookOpen },
  { title: 'Perfil', href: '/painel/perfil', icon: UserRound },
];

// In "Mais" for everyone (behind its feature flag).
const moreItems: NavItem[] = [
  ...(isPublicProfileEnabled()
    ? [
        {
          title: 'Perfil público',
          href: '/painel/perfil-publico',
          icon: Contact,
        },
      ]
    : []),
];

const clinicItem: NavItem = {
  title: 'Minha clínica',
  href: '/painel/clinica',
  icon: Building2,
};

const adminItems: NavItem[] = [
  ...(isKitsEnabled()
    ? [{ title: 'Kits', href: '/painel/kits', icon: Layers }]
    : []),
  { title: 'Administração', href: '/painel/administracao', icon: FolderCog },
  { title: 'Correções LGPD', href: '/painel/correcoes', icon: ShieldCheck },
  { title: 'Auditoria', href: '/painel/auditoria', icon: ClipboardList },
  { title: 'Guia do admin', href: '/painel/ajuda', icon: BookMarked },
];

function isActive(pathname: string, href: string) {
  if (href === '/painel') return pathname === '/painel';
  return pathname === href || pathname.startsWith(href + '/');
}

const tabClass =
  'flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-coral-500/60';

// Icon pill turns sun-300 on the current tab, as in the desktop sidebar.
const pillClass = (active: boolean) =>
  cn(
    'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
    active
      ? 'bg-sun-300 text-violet-950'
      : 'text-neutral-600 dark:text-neutral-400'
  );

const rowClass =
  'flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-coral-700';

/**
 * Phone navigation (below md): a bottom tab bar for the main pages, and
 * "Mais" opening a bottom sheet with what the bar doesn't hold (admin
 * pages, theme, help, report a problem, sign out).
 */
export function MobileTabBar() {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const { user } = useUser();
  const { signOut } = useClerk();
  const { role } = useUserRole();
  const [moreOpen, setMoreOpen] = useState(false);
  const [confirmingLogout, setConfirmingLogout] = useState(false);

  const isAdmin = role === 'ADMIN';
  const administersClinic = useIsClinicAdministrator();
  // Until registration opens, only admins see the clinic panel.
  const visibleMore =
    isClinicsEnabled() &&
    (isClinicRegistrationOpen() || isAdmin || administersClinic)
      ? [...moreItems, clinicItem]
      : moreItems;
  // "Mais" is the current tab on pages that only it links to.
  const onMorePage = [...visibleMore, ...adminItems].some((item) =>
    isActive(pathname, item.href)
  );

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  const name = user?.fullName || user?.firstName || 'Usuário';
  const email = user?.primaryEmailAddress?.emailAddress;

  const handleLogout = async () => {
    await signOut();
    setConfirmingLogout(false);
    router.push('/entrar');
    router.refresh();
  };

  return (
    <>
      <nav
        aria-label="Navegação principal"
        data-bottom-bar
        className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm dark:border-neutral-800 dark:bg-neutral-900/95 md:hidden print:hidden"
      >
        <ul className="flex">
          {tabs.map((tab) => {
            const active = !moreOpen && isActive(pathname, tab.href);
            return (
              <li key={tab.href} className="flex flex-1">
                <Link
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    tabClass,
                    active
                      ? 'text-violet-950 dark:text-neutral-100'
                      : 'text-neutral-600 dark:text-neutral-400'
                  )}
                >
                  <span className={pillClass(active)}>
                    <tab.icon className="h-5 w-5" aria-hidden />
                  </span>
                  {tab.title}
                </Link>
              </li>
            );
          })}
          <li className="flex flex-1">
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              className={cn(
                tabClass,
                moreOpen || onMorePage
                  ? 'text-violet-950 dark:text-neutral-100'
                  : 'text-neutral-600 dark:text-neutral-400'
              )}
            >
              <span className={pillClass(moreOpen || onMorePage)}>
                <Menu className="h-5 w-5" aria-hidden />
              </span>
              Mais
            </button>
          </li>
        </ul>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] overflow-y-auto rounded-t-3xl border-0 bg-white px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] dark:bg-neutral-900 md:hidden"
        >
          <div
            aria-hidden
            className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-neutral-200 dark:bg-neutral-700"
          />

          {/* Account */}
          <div className="flex items-center gap-3 px-2 pb-3 pr-10">
            <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-neutral-100 text-sm font-semibold text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100">
              {user?.imageUrl ? (
                <img
                  src={user.imageUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                name.charAt(0).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <SheetTitle className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                {name}
              </SheetTitle>
              <SheetDescription className="truncate text-xs text-neutral-600 dark:text-neutral-400">
                {email ?? 'Mais opções'}
              </SheetDescription>
            </div>
          </div>

          <ThemeSwitcher className="mx-2 mb-3" />

          {isAdmin && (
            <>
              <p className="px-4 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                Só para administradores
              </p>
              <ul className="space-y-1 pb-2">
                {adminItems.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          rowClass,
                          active
                            ? 'bg-sun-300 text-violet-950'
                            : 'text-neutral-700 hover:bg-violet-50 dark:text-neutral-300 dark:hover:bg-violet-950/40'
                        )}
                      >
                        <item.icon className="h-5 w-5" aria-hidden />
                        {item.title}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <div className="mx-2 my-1 h-px bg-neutral-100 dark:bg-neutral-800" />
            </>
          )}

          {visibleMore.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  rowClass,
                  active
                    ? 'bg-sun-300 text-violet-950'
                    : 'text-neutral-700 hover:bg-violet-50 dark:text-neutral-300 dark:hover:bg-violet-950/40'
                )}
              >
                <item.icon className="h-5 w-5" aria-hidden />
                {item.title}
              </Link>
            );
          })}

          <Link
            href="/contato"
            className={cn(
              rowClass,
              'text-neutral-700 hover:bg-violet-50 dark:text-neutral-300 dark:hover:bg-violet-950/40'
            )}
          >
            <HelpCircle className="h-5 w-5" aria-hidden />
            Ajuda
          </Link>
          <ReportIssueButton variant="menu" />

          <div className="mx-2 my-1 h-px bg-neutral-100 dark:bg-neutral-800" />

          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              setConfirmingLogout(true);
            }}
            className={cn(
              rowClass,
              'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40'
            )}
          >
            <LogOut className="h-5 w-5" aria-hidden />
            Sair
          </button>
        </SheetContent>
      </Sheet>

      <LogoutConfirmDialog
        open={confirmingLogout}
        onOpenChange={setConfirmingLogout}
        onConfirm={handleLogout}
      />
    </>
  );
}
