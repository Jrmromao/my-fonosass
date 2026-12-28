'use client';
import { useIsClinicAdministrator } from '@/lib/clinics/useIsClinicAdministrator';
import { Button } from '@/components/ui/button';
import { useUserRole } from '@/hooks/useUserRole';
import { cn } from '@/lib/utils';
import { useUser } from '@clerk/nextjs';
import {
  BookOpen,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Contact,
  CreditCard,
  FolderCog,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import {
  isClinicRegistrationOpen,
  isClinicsEnabled,
  isPublicProfileEnabled,
} from '@/lib/features';
import { Logo } from '@/components/brand/Logo';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import Footer from './footer';
import { MobileTabBar } from './MobileTabBar';
import { ReportIssueButton } from './ReportIssueButton';

interface SidebarProps {
  className?: string;
}

interface NavItem {
  title: string;
  icon: LucideIcon;
  href: string;
}

interface NavSection {
  /** Uppercase group label; none for the first group. */
  label?: string;
  items: NavItem[];
}

const SUBSCRIPTION_HREF = '/painel/perfil?tab=assinatura';

const ACCOUNT_ITEMS: NavItem[] = [
  { title: 'Configurações', icon: Settings, href: '/painel/perfil' },
  { title: 'Assinatura', icon: CreditCard, href: SUBSCRIPTION_HREF },
];

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

export function Sidebar({ className }: SidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(true); // Start collapsed to match server
  const [isHydrated, setIsHydrated] = useState(false);
  const pathname = usePathname() ?? '';
  const tab = useSearchParams()?.get('tab');
  const { user } = useUser();
  const userRole = useUserRole();
  const isAdmin = userRole.role === 'ADMIN';
  const administersClinic = useIsClinicAdministrator();

  const publicItems: NavItem[] = [
    ...(isPublicProfileEnabled()
      ? [
          {
            title: 'Perfil público',
            icon: Contact,
            href: '/painel/perfil-publico',
          },
        ]
      : []),
    ...(isClinicsEnabled() &&
    (isClinicRegistrationOpen() || isAdmin || administersClinic)
      ? [{ title: 'Minha clínica', icon: Building2, href: '/painel/clinica' }]
      : []),
  ];

  const sections: NavSection[] = [
    { items: [{ title: 'Início', icon: LayoutDashboard, href: '/painel' }] },
    {
      label: 'Materiais',
      items: [
        { title: 'Biblioteca', icon: BookOpen, href: '/painel/biblioteca' },
      ],
    },
    { label: 'Divulgação', items: publicItems },
    {
      label: 'Administração',
      items: isAdmin
        ? [
            {
              title: 'Administração',
              icon: FolderCog,
              href: '/painel/administracao',
            },
            {
              title: 'Correções LGPD',
              icon: ShieldCheck,
              href: '/painel/correcoes',
            },
            {
              title: 'Auditoria',
              icon: ClipboardList,
              href: '/painel/auditoria',
            },
          ]
        : [],
    },
  ].filter((section) => section.items.length > 0);

  const isActive = (href: string) => {
    // Settings and subscription share a page: the tab tells them apart.
    if (href === SUBSCRIPTION_HREF) {
      return pathname === '/painel/perfil' && tab === 'assinatura';
    }
    if (href === '/painel/perfil') {
      return pathname === href && tab !== 'assinatura';
    }
    if (href === '/painel') return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  // Handle hydration and resize
  useEffect(() => {
    // Mark as hydrated
    setIsHydrated(true);

    const handleResize = () => {
      // md breakpoint for tablet experience
      setIsCollapsed(window.innerWidth < 768);
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const compact = !isHydrated || isCollapsed;

  const renderItem = (item: NavItem) => {
    const active = isActive(item.href);
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          aria-current={active ? 'page' : undefined}
          title={compact ? item.title : undefined}
          aria-label={compact ? item.title : undefined}
          className={cn(
            'flex h-10 items-center gap-3 rounded-xl text-sm font-medium transition-colors',
            focusRing,
            compact ? 'justify-center' : 'px-3',
            active
              ? 'bg-coral-700 text-white shadow-sm'
              : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100'
          )}
        >
          <item.icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
          {!compact && <span className="truncate">{item.title}</span>}
        </Link>
      </li>
    );
  };

  return (
    <div suppressHydrationWarning={true}>
      {/* Phones get the bottom tab bar; the sidebar is md and up. */}
      <MobileTabBar />

      <aside
        className={cn(
          'fixed left-0 top-0 z-40 hidden h-screen flex-col border-r border-neutral-200 bg-white transition-all duration-200 dark:border-neutral-800 dark:bg-neutral-900 md:flex',
          isCollapsed ? 'w-20' : 'w-64',
          className
        )}
        suppressHydrationWarning={true}
      >
        {/* Logo area. The collapse/expand toggle lives here in both states:
            beside the logo when open, right under it when collapsed. */}
        <div
          className={cn(
            'flex shrink-0 items-center border-b border-neutral-200 dark:border-neutral-800',
            compact ? 'flex-col justify-center gap-1 pb-2 pt-4' : 'h-28'
          )}
        >
          {compact ? (
            <Logo size="icon" href="/painel" priority />
          ) : (
            <div className="flex flex-1 justify-center pl-9">
              <Logo size="lg" href="/painel" priority />
            </div>
          )}

          {isHydrated && (
            <Button
              variant="ghost"
              size="sm"
              aria-label={isCollapsed ? 'Expandir menu' : 'Recolher menu'}
              title={isCollapsed ? 'Expandir menu' : 'Recolher menu'}
              aria-expanded={!isCollapsed}
              className={cn(
                'h-7 w-7 shrink-0 rounded-md p-0 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100',
                !compact && 'ml-auto mr-2'
              )}
              onClick={() => setIsCollapsed(!isCollapsed)}
            >
              {isCollapsed ? (
                <ChevronRight className="h-4 w-4" aria-hidden />
              ) : (
                <ChevronLeft className="h-4 w-4" aria-hidden />
              )}
            </Button>
          )}
        </div>

        <nav
          aria-label="Menu do painel"
          className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4"
        >
          {sections.map((section, index) => (
            <div
              key={section.label ?? 'inicio'}
              className={index ? 'mt-5' : ''}
            >
              {section.label &&
                (compact ? (
                  <div className="mx-2 mb-3 border-t border-neutral-200 dark:border-neutral-800" />
                ) : (
                  <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-coral-800 dark:text-coral-400">
                    {section.label}
                  </p>
                ))}
              <ul className="space-y-1">{section.items.map(renderItem)}</ul>
            </div>
          ))}
        </nav>

        {/* Account: always at the bottom. */}
        <div className="shrink-0 border-t border-neutral-200 px-3 py-3 dark:border-neutral-800">
          <ul className="space-y-1">
            {ACCOUNT_ITEMS.map(renderItem)}
            <li>
              <ReportIssueButton
                variant={compact ? 'sidebarCompact' : 'sidebar'}
              />
            </li>
          </ul>
        </div>

        {user && (
          <div className="shrink-0 overflow-hidden border-t border-neutral-200 p-3 dark:border-neutral-800">
            <Footer isCollapsed={compact} />
          </div>
        )}
      </aside>

      {/* Content wrapper */}
      <div
        className={cn(
          'min-h-screen transition-all duration-300',
          isCollapsed ? 'md:ml-20' : 'md:ml-64'
        )}
      ></div>
    </div>
  );
}
