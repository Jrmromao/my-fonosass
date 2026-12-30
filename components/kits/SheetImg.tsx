'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * A sheet's thumbnail, by activity id or by address. Plain <img>: the preview
 * routes serve a sized WebP. A blank sheet takes its place when it cannot be
 * loaded.
 */
export function SheetImg({
  id,
  src = `/api/activities/${id}/preview?w=480`,
  alt = '',
  className = '',
  ...props
}: React.ImgHTMLAttributes<HTMLImageElement>) {
  const [broken, setBroken] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // Server rendered pages: it may have failed before onError was listening.
  useEffect(() => {
    if (img.current?.complete && img.current.naturalWidth === 0) {
      setBroken(true);
    }
  }, []);
  if (broken) {
    return (
      <span
        {...(alt
          ? { role: 'img', 'aria-label': alt }
          : { 'aria-hidden': true })}
        data-sheet="blank"
        style={props.style}
        className={`block ${className} !bg-neutral-100 dark:!bg-neutral-800`}
      />
    );
  }
  return (
    <img
      {...props}
      ref={img}
      src={src}
      alt={alt}
      onError={() => setBroken(true)}
      className={className}
    />
  );
}
