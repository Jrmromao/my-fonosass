'use client';

import { Maximize2 } from 'lucide-react';
import { useState } from 'react';
import { FreeSamplesDialog, type FreePreviewActivity } from './FreePhonemeTile';
import { SantaHat } from './SeasonalDecor';

/**
 * Hero with the real images of the free activities (the only ones that can
 * be shown publicly, see /api/free-preview). Two sheets, overlapping;
 * clicking either one opens the free-activities preview.
 */
export default function HeroSheetStack({
  activities,
  festive,
}: {
  activities: FreePreviewActivity[];
  festive: boolean;
}) {
  const [open, setOpen] = useState(false);
  const shown = activities.filter((a) => a.imageFileId).slice(0, 2);
  const placements = [
    'left-0 top-6 rotate-[-4deg]',
    'right-0 top-24 rotate-[3deg]',
  ];

  if (shown.length === 0) return null;

  return (
    <>
      <div className="relative mx-auto max-w-lg">
        <div className="relative h-[24rem] sm:h-[30rem]">
          {shown.map((a, i) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              aria-label={`Ver a atividade grátis: ${a.title}`}
              className={`group absolute block w-[62%] cursor-pointer overflow-hidden rounded-sm border border-neutral-200 bg-white text-left shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_32px_-12px_rgba(15,23,42,0.25)] transition-transform duration-200 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2 ${placements[i]}`}
              style={{ zIndex: i + 1 }}
            >
              <img
                src={`/api/free-preview/${a.imageFileId}?w=512`}
                srcSet={`/api/free-preview/${a.imageFileId}?w=512 512w, /api/free-preview/${a.imageFileId}?w=1024 1024w`}
                sizes="320px"
                alt={`Atividade grátis: ${a.title}, ${a.subject}`}
                className="block w-full"
                // Both sheets are above the fold: load them right away.
                fetchPriority="high"
              />
              <span className="absolute left-2 top-2 rounded-sm bg-coral-700 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                Grátis
              </span>
              <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-neutral-900/80 px-2 py-2 text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <Maximize2 size={13} aria-hidden />
                Ver atividade
              </span>
            </button>
          ))}
          {/* Worn by the front sheet (right-0 top-24, rotated 3deg). */}
          {festive && (
            <SantaHat className="-right-3 top-14 z-[3] rotate-[14deg]" />
          )}
        </div>
        <p className="mt-2 text-center text-sm text-neutral-600">
          Clique nas folhas para ver as atividades grátis.
        </p>
      </div>

      <FreeSamplesDialog
        open={open}
        onOpenChange={setOpen}
        activities={activities}
      />
    </>
  );
}
