'use client';

import { useEffect, useId, useRef, useState } from 'react';

// Written out in full so Tailwind generates them.
const CLAMP = {
  3: 'line-clamp-3',
  4: 'line-clamp-4',
  5: 'line-clamp-5',
} as const;

/**
 * Long text shown as its first lines with "Ler mais". The whole text is in
 * the HTML (search engines and screen readers get all of it); only the view
 * is clamped. The button appears only when the text is really cut.
 */
export function ExpandableText({
  text,
  lines = 5,
  moreLabel = 'Ler mais',
  lessLabel = 'Mostrar menos',
  className = '',
}: {
  text: string;
  lines?: keyof typeof CLAMP;
  moreLabel?: string;
  lessLabel?: string;
  className?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      if (!open) setCut(el.scrollHeight > el.clientHeight + 1);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, text]);

  return (
    <div>
      <p
        id={id}
        ref={ref}
        className={`whitespace-pre-line ${open ? '' : CLAMP[lines]} ${className}`}
      >
        {text}
      </p>
      {(cut || open) && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="mt-2 text-sm font-semibold text-[color:var(--clinic-primary)] underline underline-offset-4 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--clinic-ring)] focus-visible:ring-offset-2"
        >
          {open ? lessLabel : moreLabel}
        </button>
      )}
    </div>
  );
}
