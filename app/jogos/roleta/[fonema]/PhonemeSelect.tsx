'use client';

import type { RoletaOption } from '@/lib/games/roletaWords';
import { ChevronDown } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

interface PhonemeSelectProps {
  current: string;
  options: RoletaOption[];
}

export default function PhonemeSelect({
  current,
  options,
}: PhonemeSelectProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <label className="inline-flex items-center gap-2 text-sm font-medium text-neutral-700">
      Fonema
      <span className="relative inline-flex items-center">
        <select
          aria-label="Escolher fonema"
          value={current}
          disabled={isPending}
          onChange={(event) => {
            const next = event.target.value;
            startTransition(() => {
              router.push(`/jogos/roleta/${next}`);
            });
          }}
          className="h-10 cursor-pointer appearance-none rounded-md border border-neutral-200 bg-white pl-3 pr-9 text-sm font-semibold text-violet-950 transition-colors hover:border-neutral-300 focus:border-coral-500 focus:outline-none focus:ring-2 focus:ring-coral-500/20 disabled:cursor-wait disabled:opacity-70"
        >
          {options.map((option) => (
            <option key={option.slug} value={option.slug}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 h-4 w-4 text-neutral-600"
          aria-hidden="true"
        />
      </span>
    </label>
  );
}
