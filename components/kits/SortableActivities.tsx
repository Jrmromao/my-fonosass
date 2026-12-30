'use client';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { KIT_LIMITS } from '@/lib/kits/limits';
import type { KitActivityRef } from '@/lib/kits/service';
import { GripVertical, MoreHorizontal } from 'lucide-react';
import { useRef, useState } from 'react';
import { SheetImg } from './SheetImg';
import { SheetZoom } from './SheetZoom';

export function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/**
 * The kit's activities, in order. Drag by the handle (pointer events, so it
 * works by touch), or use the row menu, which also serves keyboards.
 */
export function SortableActivities({
  items,
  onChange,
  min = KIT_LIMITS.items.min,
}: {
  items: KitActivityRef[];
  onChange: (next: KitActivityRef[]) => void;
  /** "Tirar do kit" stops here (0 while the kit is being put together). */
  min?: number;
}) {
  const list = useRef<HTMLUListElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  // The drag handlers live on window and need the latest order.
  const current = useRef(items);
  current.current = items;

  const start = (id: string) => (event: React.PointerEvent) => {
    event.preventDefault();
    setDragging(id);
    const onMove = (e: PointerEvent) => {
      const rows = [...(list.current?.children ?? [])] as HTMLElement[];
      const from = current.current.findIndex((a) => a.id === id);
      const over = rows.findIndex((row) => {
        const box = row.getBoundingClientRect();
        return e.clientY >= box.top && e.clientY <= box.bottom;
      });
      if (over >= 0 && over !== from) {
        current.current = move(current.current, from, over);
        onChange(current.current);
      }
    };
    const stop = () => {
      setDragging(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

  return (
    <ul
      ref={list}
      className="divide-y divide-neutral-100 dark:divide-neutral-800"
    >
      {items.map((activity, index) => (
        <li
          key={activity.id}
          className={`flex items-center gap-3 bg-white py-2 pr-2 dark:bg-neutral-900 ${dragging === activity.id ? 'relative z-10 shadow-lg' : ''}`}
        >
          <span
            aria-hidden
            onPointerDown={start(activity.id)}
            className="cursor-grab touch-none select-none self-stretch px-2 text-neutral-400 dark:text-neutral-500"
          >
            <GripVertical className="mt-6 h-4 w-4" />
          </span>
          <SheetZoom id={activity.id} title={activity.title}>
            <SheetImg
              id={activity.id}
              draggable={false}
              className="h-[72px] w-[54px] rounded-md border border-neutral-200 bg-white object-cover dark:border-neutral-700 dark:bg-white"
            />
          </SheetZoom>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              {activity.title}
            </span>
            <span
              className={`block text-xs ${activity.free ? 'font-semibold text-emerald-700 dark:text-emerald-300' : 'text-neutral-500 dark:text-neutral-400'}`}
            >
              {activity.free ? 'Grátis este mês' : 'Assinatura'}
            </span>
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`Opções de ${activity.title}`}
              className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 dark:text-neutral-400 dark:hover:bg-neutral-800"
            >
              <MoreHorizontal className="h-4 w-4" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                disabled={index === 0}
                onSelect={() => onChange(move(items, index, index - 1))}
              >
                Subir
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={index === items.length - 1}
                onSelect={() => onChange(move(items, index, index + 1))}
              >
                Descer
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={items.length <= min}
                className="text-red-700 dark:text-red-300"
                onSelect={() =>
                  onChange(items.filter((a) => a.id !== activity.id))
                }
              >
                Tirar do kit
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </li>
      ))}
    </ul>
  );
}
