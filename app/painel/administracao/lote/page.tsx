'use client';

import { BatchUpload } from '@/components/batch/BatchUpload';
import { LoadingBlock } from '@/components/ui/spinner';
import { useUserRole } from '@/hooks/useUserRole';

export default function BatchUploadPage() {
  const { role, isLoading } = useUserRole();
  if (isLoading) return <LoadingBlock label="Carregando…" />;
  // The server actions enforce the role; this only explains.
  if (role !== 'ADMIN') {
    return <p className="p-6 text-sm">Esta área é só para administradores.</p>;
  }
  return <BatchUpload />;
}
