'use client';
import { LogoutConfirmDialog } from '@/components/layout/LogoutConfirmDialog';
import { ThemeSwitcher } from '@/components/theme/ThemeSwitcher';
import { cn } from '@/lib/utils';
import { useClerk, useUser } from '@clerk/nextjs';
import { ChevronUp, HelpCircle, LogOut, User as UserIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';

const formatUsername = (user: any): string => {
  if (!user) return 'Usuário';
  if (user.firstName && user.lastName) {
    return `${user.firstName} ${user.lastName}`;
  }
  if (user.firstName) return user.firstName;
  if (user.emailAddresses?.[0]?.emailAddress) {
    const email = user.emailAddresses[0].emailAddress;
    const cleanEmail = email.split('+')[0];
    const localPart = cleanEmail.split('@')[0];
    return localPart
      .split(/[._]/)
      .map(
        (part: string) =>
          part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()
      )
      .join(' ');
  }
  return 'Usuário';
};

const getGravatarURL = (email: string | undefined, size: number = 80) => {
  if (!email) return null;
  // Use Clerk's built-in avatar or fallback to Gravatar
  return `https://www.gravatar.com/avatar/${email.trim().toLowerCase()}?s=${size}&d=mp`;
};

interface MenuItem {
  label: string;
  icon: React.ReactNode;
  action: () => void;
  variant?: 'default' | 'danger';
}

interface FooterProps {
  isCollapsed?: boolean;
}

const Footer = ({ isCollapsed = false }: FooterProps) => {
  const { user, isLoaded } = useUser();
  const { signOut } = useClerk();
  const router = useRouter();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      // The menu is portaled to <body>, so it is outside menuRef.
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Escape closes the menu and returns focus to the avatar button.
  useEffect(() => {
    if (!isMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isMenuOpen]);

  // Show loading state until both mounted and user data is loaded
  if (!isMounted || !isLoaded || !user) {
    return (
      <div className="relative w-full">
        <div
          className={cn('flex items-center gap-3 w-full p-2 rounded-lg', {
            'justify-center': isCollapsed,
          })}
        >
          <div className="size-10 rounded-full bg-neutral-200 dark:bg-neutral-700 animate-skeleton motion-reduce:animate-none" />
          {!isCollapsed && (
            <div className="flex-1 min-w-0">
              <div className="h-4 bg-neutral-200 dark:bg-neutral-700 rounded animate-skeleton motion-reduce:animate-none" />
            </div>
          )}
        </div>
      </div>
    );
  }

  const username = formatUsername(user);
  const firstLetter = username.charAt(0).toUpperCase();
  const userEmail = user.emailAddresses?.[0]?.emailAddress;
  const gravatarURL = getGravatarURL(userEmail, 40);

  const createAction = (path: string) => () => {
    router.push(path);
    setIsMenuOpen(false);
  };

  // "Sair" asks first (LogoutConfirmDialog); this runs on confirm.
  const askToLogout = () => {
    setIsMenuOpen(false);
    setConfirmingLogout(true);
  };

  const handleLogout = async () => {
    await signOut();
    setConfirmingLogout(false);
    router.push('/sign-in');
    router.refresh();
  };

  const menuItems: MenuItem[] = [
    {
      label: 'Meu Perfil',
      icon: <UserIcon className="size-4" />,
      action: createAction('/dashboard/profile'),
    },

    {
      label: 'Ajuda',
      icon: <HelpCircle className="size-4" />,
      action: createAction('/contato'),
    },
    {
      label: 'Sair',
      icon: <LogOut className="size-4" />,
      action: askToLogout,
      variant: 'danger',
    },
  ];

  const AvatarTrigger = (
    <button
      ref={triggerRef}
      type="button"
      onClick={() => setIsMenuOpen(!isMenuOpen)}
      aria-expanded={isMenuOpen}
      aria-controls="user-menu"
      aria-label={isCollapsed ? `Menu da conta de ${username}` : undefined}
      className={cn(
        'flex items-center gap-3 w-full p-2 rounded-lg transition-colors hover:bg-neutral-100 dark:hover:bg-neutral-800',
        { 'justify-center': isCollapsed }
      )}
    >
      <div
        className={cn(
          'relative flex items-center justify-center rounded-full bg-muted text-foreground font-medium text-sm transition-all duration-200 overflow-hidden flex-shrink-0',
          isCollapsed ? 'size-8' : 'size-9'
        )}
      >
        {user.imageUrl ? (
          <img
            src={user.imageUrl}
            alt={`Avatar de ${username}`}
            className="w-full h-full object-cover"
          />
        ) : gravatarURL ? (
          <img
            src={gravatarURL}
            alt={`Avatar de ${username}`}
            className="w-full h-full object-cover"
          />
        ) : (
          firstLetter
        )}
      </div>
      {!isCollapsed && (
        <>
          <div className="flex-1 min-w-0 text-left">
            <h3 className="text-sm font-medium text-foreground truncate">
              {username}
            </h3>
            <p className="text-xs text-muted-foreground truncate">
              {userEmail}
            </p>
          </div>
          <ChevronUp
            className={cn(
              'size-4 text-neutral-600 dark:text-neutral-400 transition-transform',
              {
                'rotate-180': isMenuOpen,
              }
            )}
          />
        </>
      )}
    </button>
  );

  const itemClass =
    'flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-left text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-coral-500/60';
  const separator = (
    <div
      className="-mx-1.5 my-1.5 border-t border-neutral-200 dark:border-neutral-800"
      role="separator"
    />
  );
  const avatarSrc = user.imageUrl || gravatarURL;
  const regularItems = menuItems.filter((item) => item.variant !== 'danger');
  const dangerItems = menuItems.filter((item) => item.variant === 'danger');

  // Not role="menu": that pattern needs arrow-key navigation. Plain buttons
  // in a labelled panel are tabbable and read correctly.
  const Menu = (
    <div
      ref={panelRef}
      id="user-menu"
      role="dialog"
      aria-label="Menu da conta"
      className={cn(
        'fixed z-[9999] w-[264px] rounded-2xl border border-neutral-200 bg-white p-1.5 shadow-xl shadow-neutral-900/10 dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-black/40',
        'origin-bottom-left transition duration-150 ease-out',
        // invisible (not just transparent) so a closed menu is out of the tab order
        isMenuOpen
          ? 'visible scale-100 opacity-100'
          : 'invisible pointer-events-none scale-95 opacity-0',
        {
          'left-20 bottom-4': isCollapsed,
          'left-4 bottom-20': !isCollapsed,
        }
      )}
    >
      <div className="flex items-center gap-3 px-2.5 py-2">
        <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-sm font-medium text-foreground">
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            firstLetter
          )}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
            {username}
          </p>
          <p className="truncate text-xs text-neutral-600 dark:text-neutral-400">
            {userEmail}
          </p>
        </div>
      </div>

      {separator}

      <ThemeSwitcher className="my-0.5" />

      {separator}

      {regularItems.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={item.action}
          className={cn(
            itemClass,
            'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
          )}
        >
          <span className="text-neutral-500 dark:text-neutral-400">
            {item.icon}
          </span>
          <span>{item.label}</span>
        </button>
      ))}

      {separator}

      {dangerItems.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={item.action}
          className={cn(
            itemClass,
            'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40'
          )}
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div ref={menuRef} className="relative w-full z-[10000]">
      {/* Portal: the sidebar clips overflow, which cut the menu off. */}
      {createPortal(Menu, document.body)}
      {AvatarTrigger}
      <LogoutConfirmDialog
        open={confirmingLogout}
        onOpenChange={setConfirmingLogout}
        onConfirm={handleLogout}
      />
    </div>
  );
};

export default Footer;
