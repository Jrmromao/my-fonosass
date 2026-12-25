'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface Photo {
  id: string;
  url: string;
}

/**
 * Photos of the space, one at a time. A horizontal scroll-snap track, so
 * swiping works on phones and every photo is reachable without JavaScript;
 * arrows and dots are added on top. One photo shows with no controls.
 */
export function ClinicPhotoCarousel({
  photos,
  clinicName,
}: {
  photos: Photo[];
  clinicName: string;
}) {
  const track = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);
  const many = photos.length > 1;

  useEffect(() => {
    const el = track.current;
    if (!el || !many) return;
    const onScroll = () =>
      setCurrent(Math.round(el.scrollLeft / Math.max(el.clientWidth, 1)));
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [many]);

  const go = (index: number) => {
    const el = track.current;
    if (!el) return;
    const next = (index + photos.length) % photos.length;
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
  };

  return (
    <div
      role="region"
      aria-roledescription="carrossel"
      aria-label={`Fotos do espaço da ${clinicName}`}
      className="relative mt-3 max-w-3xl"
    >
      <ul
        ref={track}
        className="flex snap-x snap-mandatory overflow-x-auto rounded-2xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {photos.map((photo, i) => (
          <li
            key={photo.id}
            aria-roledescription="slide"
            aria-label={`${i + 1} de ${photos.length}`}
            className="w-full shrink-0 snap-center"
          >
            <img
              src={photo.url}
              alt={`Foto ${i + 1} do espaço da ${clinicName}`}
              width={1200}
              height={900}
              loading={i === 0 ? 'eager' : 'lazy'}
              className="aspect-[4/3] w-full bg-neutral-100 object-cover sm:aspect-[16/10]"
            />
          </li>
        ))}
      </ul>
      {many && (
        <>
          <button
            type="button"
            onClick={() => go(current - 1)}
            aria-label="Foto anterior"
            className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 text-neutral-900 shadow hover:bg-white"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => go(current + 1)}
            aria-label="Próxima foto"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 text-neutral-900 shadow hover:bg-white"
          >
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
          <div className="mt-3 flex justify-center gap-2">
            {photos.map((photo, i) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => go(i)}
                aria-label={`Ir para a foto ${i + 1}`}
                aria-current={i === current ? 'true' : undefined}
                className={`h-2 rounded-full transition-all ${i === current ? 'w-6 bg-[color:var(--clinic-primary)]' : 'w-2 bg-neutral-300 hover:bg-neutral-400'}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
