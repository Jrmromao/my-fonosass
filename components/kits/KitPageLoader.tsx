'use client';

import { useUserRole } from '@/hooks/useUserRole';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { KitEditor } from './KitEditor';
import { type EditableKit, KIT_LIST_PATH, NEW_KIT } from './kitShared';
import { KitEditorSkeleton } from './KitSkeletons';

/** The editor's own page: full width, without the admin banner and tabs. */
export function KitPageLoader({ id }: { id: string | null }) {
  const { role, isLoading: roleLoading } = useUserRole();
  const { data, isLoading, isError } = useQuery<EditableKit[]>({
    queryKey: ['admin-kits', id],
    enabled: role === 'ADMIN' && id !== null,
    // The editor owns the content from here on.
    gcTime: 0,
    queryFn: async () => {
      const res = await fetch('/api/admin/kits');
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error('kits');
      return json.data;
    },
  });

  // A new kit needs no data: show the editor at once.
  const waiting = id !== null && (roleLoading || isLoading);
  if (waiting) return <KitEditorSkeleton />;
  // The API enforces the role; this only explains.
  if (!roleLoading && role !== 'ADMIN') {
    return <p className="p-6 text-sm">Esta área é só para administradores.</p>;
  }
  if (id === null) return <KitEditor initial={NEW_KIT} />;
  const kit = data?.find((k) => k.id === id);
  if (!kit) {
    return (
      <p className="p-6 text-sm">
        {isError ? 'Não foi possível carregar o kit.' : 'Kit não encontrado.'}{' '}
        <Link href={KIT_LIST_PATH} className="font-semibold underline">
          Voltar para os kits
        </Link>
      </p>
    );
  }
  return <KitEditor key={kit.id} initial={kit} />;
}
