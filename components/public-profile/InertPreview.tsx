'use client';

import { useEffect } from 'react';

/**
 * Inside the panel's preview frame, links must not navigate (other pages
 * refuse to be framed) and the cookie banner is not part of the profile.
 */
export function InertPreview() {
  useEffect(() => {
    const stop = (e: MouseEvent) => {
      if ((e.target as Element).closest('a')) e.preventDefault();
    };
    document.addEventListener('click', stop, true);
    return () => document.removeEventListener('click', stop, true);
  }, []);

  return (
    <style>
      {[
        '[aria-labelledby="analytics-consent-title"]{display:none}',
        // Phones show no scrollbar; a desktop one would also narrow the page.
        'html{scrollbar-width:none}',
        '::-webkit-scrollbar{display:none}',
      ].join('')}
    </style>
  );
}
