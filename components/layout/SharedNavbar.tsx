'use client';

import { Logo } from '@/components/brand/Logo';
import { SantaHat } from '@/components/landing/SeasonalDecor';
import { isPublicProfileEnabled } from '@/lib/features';
import { CITY_PAGES_PATH } from '@/lib/public-profile/options';
import { useAuth } from '@clerk/nextjs';
import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

interface SharedNavbarProps {
  scrolled?: boolean;
  showWaitingList?: boolean;
  className?: string;
  /** Background tone; 'lavender' matches the landing page background. */
  tone?: 'white' | 'lavender';
  /** Christmas hat on the logo. Decided by the server page (isChristmasSeason). */
  festive?: boolean;
}

const TONE_CLASSES = {
  white: {
    scrolled: 'bg-white/95 backdrop-blur-md shadow-sm',
    top: 'bg-white/50 backdrop-blur-sm',
  },
  lavender: {
    scrolled: 'bg-violet-100/95 backdrop-blur-md shadow-sm',
    top: 'bg-violet-100',
  },
} as const;

const NAV_ITEMS = [
  { href: '/#biblioteca', label: 'Biblioteca' },
  { href: '/#planos', label: 'Planos' },
  { href: '/blog', label: 'Blog' },
  { href: '/contato', label: 'Contato' },
];

/** Site links, plus the professional search while public profiles are on. */
function navItems() {
  return isPublicProfileEnabled()
    ? [{ href: CITY_PAGES_PATH, label: 'Encontrar fono' }, ...NAV_ITEMS]
    : NAV_ITEMS;
}

export default function SharedNavbar({
  scrolled = false,
  showWaitingList = false,
  className = '',
  tone = 'white',
  festive = false,
}: SharedNavbarProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [hasScrolled, setHasScrolled] = useState(scrolled);
  const { isSignedIn } = useAuth();

  useEffect(() => {
    const handleScroll = () => setHasScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <header
      className={`fixed left-0 right-0 z-50 transition-all duration-200 ${
        showWaitingList ? 'top-16' : 'top-0'
      } ${hasScrolled ? TONE_CLASSES[tone].scrolled : TONE_CLASSES[tone].top} ${className}`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          {/* Logo */}
          {/* Logo + name on every screen size. */}
          <Link
            href="/"
            className="flex items-center gap-2"
            aria-label="Almanaque da Fala, página inicial"
          >
            <span className="relative block">
              <Logo size="nav" href={null} priority />
              {festive && (
                <SantaHat
                  size={30}
                  className="-top-[7px] left-[49%] rotate-[28deg]"
                />
              )}
            </span>
            <span
              aria-hidden
              className="text-base font-bold text-violet-950 font-display md:text-lg"
            >
              Almanaque da Fala
            </span>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden lg:flex items-center gap-1">
            {navItems().map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="px-3 py-2 text-sm text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2"
              >
                {item.label}
              </Link>
            ))}

            <div className="ml-4 flex items-center gap-2">
              {isSignedIn ? (
                <Link
                  href="/painel"
                  className="px-4 py-2 text-sm font-medium text-neutral-700 border border-neutral-200 rounded-md hover:bg-neutral-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2"
                >
                  Meu Painel
                </Link>
              ) : (
                <>
                  <Link
                    href="/entrar"
                    className="px-4 py-2 text-sm font-medium text-neutral-700 hover:text-neutral-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2 rounded-md"
                  >
                    Entrar
                  </Link>
                  <Link
                    href="/cadastro"
                    className="px-4 py-2 bg-neutral-900 text-white text-sm font-medium rounded-md hover:bg-neutral-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2"
                  >
                    Criar conta
                  </Link>
                </>
              )}
            </div>
          </nav>

          {/* Mobile menu button */}
          <button
            className="lg:hidden p-2 text-neutral-700 hover:bg-neutral-100 rounded-md transition-colors"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            aria-label={isMenuOpen ? 'Fechar menu' : 'Abrir menu'}
          >
            {isMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* Mobile nav */}
      {isMenuOpen && (
        <div
          className={`lg:hidden border-t border-neutral-200 shadow-sm ${
            tone === 'lavender' ? 'bg-violet-100' : 'bg-white'
          }`}
        >
          <div className="px-4 py-3 space-y-1">
            {navItems().map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="block px-3 py-2.5 text-sm text-neutral-700 hover:bg-neutral-100 rounded-md font-medium"
                onClick={() => setIsMenuOpen(false)}
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-3 mt-2 border-t border-neutral-200 space-y-2">
              {isSignedIn ? (
                <Link
                  href="/painel"
                  className="block px-3 py-2.5 text-sm font-medium text-neutral-900"
                  onClick={() => setIsMenuOpen(false)}
                >
                  Meu Painel
                </Link>
              ) : (
                <>
                  <Link
                    href="/entrar"
                    className="block px-3 py-2.5 text-sm font-medium text-neutral-700"
                    onClick={() => setIsMenuOpen(false)}
                  >
                    Entrar
                  </Link>
                  <Link
                    href="/cadastro"
                    className="block mx-3 px-4 py-2.5 text-center bg-neutral-900 text-white text-sm font-medium rounded-md hover:bg-neutral-800"
                    onClick={() => setIsMenuOpen(false)}
                  >
                    Criar conta
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
