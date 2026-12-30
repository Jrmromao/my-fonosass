'use client';

import { LoadingBlock } from '@/components/ui/spinner';
import { useUserRole } from '@/hooks/useUserRole';
import { KitsPanel } from './KitsPanel';

export function KitsPage() {
  const { role, isLoading } = useUserRole();
  if (isLoading) return <LoadingBlock label="Carregando…" />;
  // The API enforces the role; this only explains.
  if (role !== 'ADMIN') {
    return <p className="p-6 text-sm">Esta área é só para administradores.</p>;
  }
  return <KitsPanel />;
}
