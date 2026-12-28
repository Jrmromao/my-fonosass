'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  dialogFullScreenOnMobile,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebounce } from '@/hooks/use-debounce';
import { KIT_LIMITS } from '@/lib/kits/limits';
import type { KitActivityRef } from '@/lib/kits/service';
import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SheetZoom } from './SheetZoom';

/** Tap the sheets to add them to the kit. */
export function ActivityPicker({
  open,
  onOpenChange,
  chosen,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Ids already in the kit. */
  chosen: string[];
  onAdd: (added: KitActivityRef[]) => void;
}) {
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<KitActivityRef[]>([]);
  const term = useDebounce(search, 300);
  const room = KIT_LIMITS.items.max - chosen.length;

  useEffect(() => {
    if (open) {
      setPicked([]);
      setSearch('');
    }
  }, [open]);

  const { data, isLoading, isError } = useQuery<KitActivityRef[]>({
    queryKey: ['kit-activities', term],
    enabled: open,
    queryFn: async () => {
      const res = await fetch(
        `/api/admin/kits/atividades?busca=${encodeURIComponent(term)}`
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error('busca');
      return json.data;
    },
  });
  const results = (data ?? []).filter((a) => !chosen.includes(a.id));

  const toggle = (activity: KitActivityRef) =>
    setPicked((list) =>
      list.some((a) => a.id === activity.id)
        ? list.filter((a) => a.id !== activity.id)
        : list.length < room
          ? [...list, activity]
          : list
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`flex max-h-[90vh] max-w-2xl flex-col gap-4 bg-white dark:bg-neutral-900 ${dialogFullScreenOnMobile}`}
      >
        <DialogHeader>
          <DialogTitle>Adicionar atividades</DialogTitle>
          <DialogDescription>
            O kit pode ter até {KIT_LIMITS.items.max}. Faltam {room}.
          </DialogDescription>
        </DialogHeader>
        <Input
          type="search"
          aria-label="Buscar por nome ou fonema"
          placeholder="Buscar por nome ou fonema"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="min-h-0 flex-1 overflow-y-auto">
          {isLoading ? (
            <Skeleton className="h-48 w-full rounded-xl" />
          ) : isError ? (
            <p role="alert" className="text-sm text-destructive">
              Não foi possível buscar. Tente de novo.
            </p>
          ) : results.length === 0 ? (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Nenhuma atividade encontrada.
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {results.map((activity) => {
                const on = picked.some((a) => a.id === activity.id);
                return (
                  <li key={activity.id} className="relative">
                    <SheetZoom
                      id={activity.id}
                      title={activity.title}
                      className="!absolute left-2 top-2 z-10 h-6 w-6"
                    >
                      <span />
                    </SheetZoom>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(activity)}
                      className="relative block w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700"
                    >
                      <img
                        src={`/api/activities/${activity.id}/preview?w=480`}
                        alt=""
                        loading="lazy"
                        className={`aspect-[3/4] w-full rounded-xl bg-white object-cover dark:bg-white ${on ? 'border-4 border-neutral-900 dark:border-neutral-100' : 'border border-neutral-200 dark:border-neutral-700'}`}
                      />
                      {on && (
                        <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-neutral-900 text-white">
                          <Check className="h-4 w-4" aria-hidden />
                        </span>
                      )}
                      <span className="mt-1 block text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                        {activity.title}
                      </span>
                      <span className="block text-xs text-neutral-600 dark:text-neutral-400">
                        {activity.subject}
                        {activity.free ? ' · grátis' : ''}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <button
          type="button"
          disabled={picked.length === 0}
          onClick={() => {
            onAdd(picked);
            onOpenChange(false);
          }}
          className="h-11 rounded-md bg-coral-700 text-sm font-semibold text-white hover:bg-coral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2 disabled:opacity-60"
        >
          {picked.length === 0
            ? 'Escolha as atividades'
            : picked.length === 1
              ? 'Adicionar 1 atividade'
              : `Adicionar ${picked.length} atividades`}
        </button>
      </DialogContent>
    </Dialog>
  );
}
