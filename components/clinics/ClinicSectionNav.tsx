'use client';

import { useEffect, useRef, useState } from 'react';

export interface ClinicSection {
  id: string;
  label: string;
}

/**
 * Tabs of the clinic page: plain anchor links (work without JavaScript and
 * keep everything on one URL for search and the short link), with the
 * section in view highlighted (aria-current) as the visitor scrolls.
 */
export function ClinicSectionNav({
  sections,
  className = '',
}: {
  sections: ClinicSection[];
  className?: string;
}) {
  const [active, setActive] = useState(sections[0]?.id ?? '');

  const list = useRef<HTMLUListElement>(null);

  // Narrow phones: keep the current tab on screen. Scrolls only this bar
  // (scrollIntoView would also move the page).
  useEffect(() => {
    const bar = list.current;
    const item =
      bar?.querySelector<HTMLElement>('[aria-current]')?.parentElement;
    if (!bar || !item || !bar.scrollTo) return;
    bar.scrollTo({
      left: Math.max(0, item.offsetLeft + item.offsetWidth - bar.clientWidth),
      behavior: 'smooth',
    });
  }, [active]);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const visible = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visible.set(entry.target.id, entry.intersectionRatio);
          } else {
            visible.delete(entry.target.id);
          }
        }
        // First section (in page order) that is on screen.
        const first = sections.find((s) => visible.has(s.id));
        if (first) setActive(first.id);
      },
      // Ignore the sticky header area at the top.
      { rootMargin: '-112px 0px -45% 0px', threshold: [0, 0.25] }
    );
    for (const s of sections) {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [sections]);

  return (
    <nav aria-label="Seções da página" className={className}>
      <ul
        ref={list}
        className="relative flex overflow-x-auto [scrollbar-width:none] max-md:justify-between md:gap-1"
      >
        {sections.map((s) => {
          const current = s.id === active;
          return (
            <li key={s.id} className="shrink-0">
              <a
                href={`#${s.id}`}
                aria-current={current ? 'location' : undefined}
                onClick={() => setActive(s.id)}
                className={`inline-flex h-10 items-center rounded-full px-2 text-[13px] font-semibold md:px-4 md:text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--clinic-ring)] focus-visible:ring-offset-2 ${
                  current
                    ? 'bg-[color:var(--clinic-primary)] text-[color:var(--clinic-on-primary)]'
                    : 'text-neutral-700 hover:bg-[color:var(--clinic-soft)] hover:text-[color:var(--clinic-on-soft)]'
                }`}
              >
                {s.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
