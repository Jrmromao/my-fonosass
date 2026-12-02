'use client';

import { ABOUT_TAB_HASH } from '@/lib/publicTopics';
import { BookOpen, LayoutGrid } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';

type TabKey = 'atividades' | 'sobre';

interface TopicTabsProps {
  activitiesLabel: string;
  /** Shown as a small badge next to the activities tab. */
  activitiesCount?: number;
  aboutLabel: string;
  /** Used on small screens, where the full label doesn't fit. */
  aboutShortLabel?: string;
  activities: React.ReactNode;
  about: React.ReactNode;
}

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

/**
 * Two tabs on a topic page: the activities (default) and the clinical text.
 * Both panels are server-rendered and stay in the HTML; the inactive one is
 * only `hidden`, so crawlers read the text. "#sobre" in the URL (or a link
 * to it, e.g. from the page header or a blog post) opens the text tab.
 * Keyboard: arrow keys, Home and End move between tabs (WAI-ARIA tabs).
 */
export default function TopicTabs({
  activitiesLabel,
  activitiesCount,
  aboutLabel,
  aboutShortLabel,
  activities,
  about,
}: TopicTabsProps) {
  const [active, setActive] = useState<TabKey>('atividades');
  const baseId = useId();
  const tabRefs = useRef<Record<TabKey, HTMLButtonElement | null>>({
    atividades: null,
    sobre: null,
  });

  const fromHash = useCallback(() => {
    if (window.location.hash === `#${ABOUT_TAB_HASH}`) setActive('sobre');
  }, []);

  useEffect(() => {
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, [fromHash]);

  const select = (key: TabKey, focus = false) => {
    setActive(key);
    // Keep the URL shareable without adding history entries.
    const url =
      key === 'sobre' ? `#${ABOUT_TAB_HASH}` : window.location.pathname;
    window.history.replaceState(null, '', url);
    if (focus) tabRefs.current[key]?.focus();
  };

  const tabs: {
    key: TabKey;
    label: string;
    shortLabel?: string;
    icon: React.ReactNode;
    count?: number;
  }[] = [
    {
      key: 'atividades',
      label: activitiesLabel,
      icon: <LayoutGrid className="h-4 w-4" aria-hidden />,
      count: activitiesCount,
    },
    {
      key: 'sobre',
      label: aboutLabel,
      shortLabel: aboutShortLabel,
      icon: <BookOpen className="h-4 w-4" aria-hidden />,
    },
  ];

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const index = tabs.findIndex((t) => t.key === active);
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % tabs.length
        : event.key === 'ArrowLeft'
          ? (index - 1 + tabs.length) % tabs.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? tabs.length - 1
              : null;
    if (next === null) return;
    event.preventDefault();
    select(tabs[next].key, true);
  };

  return (
    <div
      id={ABOUT_TAB_HASH}
      className="scroll-mt-28 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8"
    >
      <div
        role="tablist"
        aria-label="Conteúdo do tema"
        className="-mt-2 flex gap-6 overflow-x-auto border-b border-neutral-200"
      >
        {tabs.map((tab) => {
          const selected = active === tab.key;
          return (
            <button
              key={tab.key}
              ref={(el) => {
                tabRefs.current[tab.key] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${tab.key}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${tab.key}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(tab.key)}
              onKeyDown={onKeyDown}
              className={`-mb-px inline-flex shrink-0 items-center gap-2 rounded-t-sm border-b-2 px-0.5 pb-3 pt-2 text-sm font-semibold transition-colors ${focusRing} ${
                selected
                  ? 'border-violet-950 text-violet-950'
                  : 'border-transparent text-neutral-600 hover:border-neutral-300 hover:text-neutral-900'
              }`}
            >
              {tab.icon}
              {tab.shortLabel ? (
                <>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </>
              ) : (
                tab.label
              )}
              {typeof tab.count === 'number' && tab.count > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    selected
                      ? 'bg-violet-100 text-violet-950'
                      : 'bg-neutral-100 text-neutral-600'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {tabs.map((tab) => (
        <div
          key={tab.key}
          role="tabpanel"
          id={`${baseId}-panel-${tab.key}`}
          aria-labelledby={`${baseId}-tab-${tab.key}`}
          hidden={active !== tab.key}
          tabIndex={0}
          className="mt-6 focus-visible:outline-none"
        >
          {tab.key === 'atividades' ? activities : about}
        </div>
      ))}
    </div>
  );
}
