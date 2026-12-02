'use client';

import { useEffect, useState } from 'react';

interface FAQCategoryNavProps {
  categories: { id: string; label: string; count: number }[];
}

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

/** Category list that highlights the section currently on screen. */
export default function FAQCategoryNav({ categories }: FAQCategoryNavProps) {
  const [activeId, setActiveId] = useState(categories[0]?.id ?? '');

  useEffect(() => {
    const sections = categories
      .map((category) => document.getElementById(category.id))
      .filter((el): el is HTMLElement => el !== null);

    // A section counts as current once its top passes the band just below
    // the fixed navbar.
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveId(visible[0].target.id);
      },
      { rootMargin: '-120px 0px -55% 0px' }
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [categories]);

  return (
    <nav aria-label="Categorias">
      {/* Mobile: horizontal chips. Desktop: vertical list. */}
      <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
        {categories.map((category) => {
          const active = category.id === activeId;
          return (
            <li key={category.id}>
              <a
                href={`#${category.id}`}
                aria-current={active ? 'true' : undefined}
                onClick={() => setActiveId(category.id)}
                className={`flex items-center justify-between gap-3 rounded-md px-4 py-2.5 text-sm font-medium transition-colors ${focusRing} ${
                  active
                    ? 'bg-sun-300 text-violet-950'
                    : 'bg-white text-neutral-700 hover:bg-neutral-50 lg:bg-transparent lg:hover:bg-white'
                }`}
              >
                {category.label}
                <span
                  className={`hidden text-xs lg:inline ${active ? 'text-violet-950' : 'text-neutral-600'}`}
                >
                  {category.count}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
