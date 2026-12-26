'use client';
import { Button } from '@/components/ui/button';
import { useUserRole } from '@/hooks/useUserRole';
import { cn } from '@/lib/utils';
import { useUser } from '@clerk/nextjs';
import {
  BarChart2,
  BookOpen,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FolderCog,
  Contact,
  ShieldCheck,
} from 'lucide-react';
import {
  isClinicRegistrationOpen,
  isClinicsEnabled,
  isPublicProfileEnabled,
} from '@/lib/features';
import { Logo } from '@/components/brand/Logo';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import Footer from './footer';
import { MobileTabBar } from './MobileTabBar';

interface SidebarProps {
  className?: string;
}

export function Sidebar({ className }: SidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(true); // Start collapsed to match server
  const [isHydrated, setIsHydrated] = useState(false);
  const pathname = usePathname();
  const { user } = useUser();

  const userRole = useUserRole();

  const sidebarItems = [
    { title: 'Painel', icon: BarChart2, href: '/painel' },
    { title: 'Biblioteca', icon: BookOpen, href: '/painel/biblioteca' },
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
    (isClinicRegistrationOpen() || userRole.role === 'ADMIN')
      ? [{ title: 'Minha clínica', icon: Building2, href: '/painel/clinica' }]
      : []),
    // Admin only
    ...(userRole.role === 'ADMIN'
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
      : []),
  ];

  // Handle hydration and resize
  useEffect(() => {
    // Mark as hydrated
    setIsHydrated(true);

    const handleResize = () => {
      const width = window.innerWidth;
      if (width < 768) {
        // md breakpoint for tablet experience
        setIsCollapsed(true);
      } else {
        setIsCollapsed(false);
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div suppressHydrationWarning={true}>
      {/* Phones get the bottom tab bar; the sidebar is md and up. */}
      <MobileTabBar />

      {/* Sidebar */}
      <aside
        className={cn(
          // "Lúdico refinado": a white rounded card floating on the lavender.
          'fixed top-0 left-0 z-40 h-screen p-3 bg-violet-50 dark:bg-background transition-all duration-200',
          isCollapsed ? 'w-20' : 'w-64',
          'hidden md:block',
          className
        )}
        suppressHydrationWarning={true}
      >
        <div className="relative flex h-full flex-col overflow-hidden rounded-3xl bg-white dark:bg-neutral-900 shadow-sm">
          {/* Logo area. The collapse/expand toggle lives here in both states:
              beside the logo when open, right under it when collapsed. */}
          <div
            className={cn(
              'flex items-center',
              !isHydrated || isCollapsed
                ? 'flex-col justify-center gap-1 pt-4'
                : 'h-28'
            )}
          >
            {!isHydrated || isCollapsed ? (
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
                  'hidden h-7 w-7 rounded-md p-0 text-neutral-600 dark:text-neutral-400 hover:bg-violet-50 dark:hover:bg-violet-950/40 hover:text-violet-950 dark:hover:text-violet-100 md:flex',
                  !isCollapsed && 'ml-auto mr-2'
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

          {/* Nav items with professional styling */}
          <nav
            className={`flex-1 overflow-y-auto overflow-x-hidden transition-all duration-300 ${!isHydrated || isCollapsed ? 'px-2 py-4' : 'px-4 py-4'}`}
          >
            <ul className="space-y-2">
              {sidebarItems.map((item) => {
                const isActive =
                  pathname === item.href ||
                  (pathname.startsWith(item.href + '/') &&
                    item.href !== '/painel') ||
                  (item.href === '/painel' && pathname === '/painel');
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={cn(
                        'flex items-center rounded-2xl font-semibold transition-all duration-200 group relative',
                        !isHydrated || isCollapsed
                          ? 'justify-center p-2.5'
                          : 'px-4 py-3',
                        isActive
                          ? 'bg-sun-300 text-violet-950'
                          : 'text-neutral-600 dark:text-neutral-400 hover:bg-violet-50 dark:hover:bg-violet-950/40 hover:text-violet-950 dark:hover:text-violet-100'
                      )}
                      title={
                        !isHydrated || isCollapsed ? item.title : undefined
                      }
                      aria-label={
                        !isHydrated || isCollapsed ? item.title : undefined
                      }
                    >
                      <div className="flex items-center gap-2">
                        <item.icon
                          className={cn(
                            'flex-shrink-0 transition-colors',
                            isActive
                              ? 'text-violet-950' // on the sun-300 pill in both themes
                              : 'text-neutral-600 dark:text-neutral-400 group-hover:text-violet-950 dark:group-hover:text-violet-100',
                            'h-5 w-5'
                          )}
                        />
                      </div>

                      {isHydrated && !isCollapsed && (
                        <span
                          className="ml-3 text-sm"
                          suppressHydrationWarning={true}
                        >
                          {item.title}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* User profile section */}
          {user && (
            <div className="mt-auto border-t border-violet-100 dark:border-neutral-800 p-3 overflow-hidden">
              <div
                className={cn(
                  'flex items-center',
                  isCollapsed && 'justify-center'
                )}
              >
                <Footer isCollapsed={isCollapsed} />
              </div>
            </div>
          )}
        </div>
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
