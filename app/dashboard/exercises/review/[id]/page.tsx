import { prisma } from '@/app/db';
import { phonemeLabel, subjectLabel } from '@/lib/activityLabels';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { safeEqual } from '@/lib/security/safeCompare';
import { notFound } from 'next/navigation';
import { createS3Client } from '@/lib/files/s3Client';

const s3 = createS3Client();
const BUCKET = process.env.AWS_S3_BUCKET_NAME || 'fonosapp';

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    token?: string;
    approved?: string;
    rejected?: string;
    already?: string;
  }>;
}

export default async function ExerciseReviewPage({
  params,
  searchParams,
}: Props) {
  const { id } = await params;
  const { token, approved, rejected, already } = await searchParams;

  const activity = await prisma.activity.findUnique({
    where: { id },
    include: {
      files: {
        select: { id: true, name: true, s3Key: true, fileType: true },
        take: 1,
      },
    },
  });
  if (!activity) notFound();

  // Verify token for unauthenticated access
  const hasValidToken = safeEqual(activity.approvalToken, token);

  // After an approve/reject action the token is consumed, so the redirect back
  // here carries a result flag instead of a valid token — show the outcome.
  const actionResult = approved || rejected || already;

  // The per-item page is publicly reachable (no Clerk) so Telegram magic links
  // work. Without a valid token (and no action result) we must not leak the
  // activity's contents — show a neutral message instead.
  if (!hasValidToken && !actionResult) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <div className="bg-white dark:bg-neutral-900 rounded-lg shadow p-6">
          <h1 className="text-xl font-bold mb-2">Link inválido ou expirado</h1>
          <p className="text-neutral-600 dark:text-neutral-400">
            Este link de revisão não é válido. Verifique o link enviado ou
            acesse o painel administrativo.
          </p>
        </div>
      </div>
    );
  }

  const exerciseData = (() => {
    try {
      return JSON.parse(activity.description);
    } catch {
      return { titulo: activity.name, instrucoes: [activity.description] };
    }
  })();

  // Presign the actual worksheet so the reviewer sees the real activity, not
  // just metadata. Only done once access is authorized (valid token/result).
  const file = activity.files[0];
  let fileUrl: string | null = null;
  if (file?.s3Key) {
    try {
      fileUrl = await getSignedUrl(
        s3,
        new GetObjectCommand({ Bucket: BUCKET, Key: file.s3Key }),
        { expiresIn: 3600 }
      );
    } catch {
      fileUrl = null;
    }
  }
  const isPdf =
    file?.fileType === 'application/pdf' ||
    file?.s3Key?.toLowerCase().endsWith('.pdf');

  return (
    <div className="max-w-4xl mx-auto p-6">
      {approved && (
        <div className="mb-4 p-4 bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-900 rounded-lg text-green-800 dark:text-green-200">
          Exercício aprovado e publicado com sucesso.
        </div>
      )}
      {rejected && (
        <div className="mb-4 p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-red-800 dark:text-red-200">
          Exercício rejeitado.
        </div>
      )}
      {already && (
        <div className="mb-4 p-4 bg-amber-50 dark:bg-amber-950/40 border border-yellow-200 dark:border-yellow-900 rounded-lg text-amber-800 dark:text-amber-200">
          Este exercício já foi aprovado anteriormente.
        </div>
      )}

      <div className="bg-white dark:bg-neutral-900 rounded-lg shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold">
            {exerciseData.titulo || activity.name}
          </h1>
          <span
            className={`px-3 py-1 rounded-full text-sm font-medium ${
              activity.status === 'PUBLISHED'
                ? 'bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-200'
                : activity.status === 'PENDING_REVIEW'
                  ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200'
                  : activity.status === 'REJECTED'
                    ? 'bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200'
                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200'
            }`}
          >
            {activity.status === 'PUBLISHED' && 'Publicado'}
            {activity.status === 'PENDING_REVIEW' && 'Aguardando revisão'}
            {activity.status === 'REJECTED' && 'Rejeitado'}
            {activity.status === 'DRAFT' && 'Rascunho'}
          </span>
        </div>

        {/* The actual activity — reviewers must see the real worksheet, not
            just the metadata, before approving or rejecting. */}
        <div className="mb-6">
          <h3 className="font-semibold text-neutral-700 dark:text-neutral-300 mb-2">
            Atividade
          </h3>
          {fileUrl ? (
            isPdf ? (
              <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
                <iframe
                  src={fileUrl}
                  title={file?.name || 'Atividade'}
                  className="w-full"
                  style={{ height: '80vh' }}
                />
              </div>
            ) : (
              <img
                src={fileUrl}
                alt={file?.name || 'Atividade'}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-800"
              />
            )
          ) : (
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Não foi possível carregar o arquivo da atividade.
            </p>
          )}
          {fileUrl && (
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block mt-2 text-sm text-coral-800 dark:text-coral-300 hover:underline"
            >
              Abrir em nova aba / Descarregar
            </a>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <span className="text-sm text-neutral-600 dark:text-neutral-400">
              {activity.phoneme ? 'Fonema:' : 'Categoria:'}
            </span>
            <span className="ml-2 font-medium">
              {subjectLabel(activity.phoneme, activity.type)}
            </span>
          </div>

          {exerciseData.objetivo && (
            <div>
              <h3 className="font-semibold text-neutral-700 dark:text-neutral-300">
                Objetivo
              </h3>
              <p className="text-neutral-600 dark:text-neutral-400">
                {exerciseData.objetivo}
              </p>
            </div>
          )}

          {exerciseData.instrucoes && (
            <div>
              <h3 className="font-semibold text-neutral-700 dark:text-neutral-300">
                Instruções
              </h3>
              <ol className="list-decimal list-inside space-y-1 text-neutral-600 dark:text-neutral-400">
                {exerciseData.instrucoes.map((step: string, i: number) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
          )}

          {exerciseData.materiais && (
            <div>
              <h3 className="font-semibold text-neutral-700 dark:text-neutral-300">
                Materiais
              </h3>
              <ul className="list-disc list-inside text-neutral-600 dark:text-neutral-400">
                {exerciseData.materiais.map((m: string, i: number) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}

          {exerciseData.tempo && (
            <div>
              <span className="text-sm text-neutral-600 dark:text-neutral-400">
                Tempo:
              </span>
              <span className="ml-2">{exerciseData.tempo}</span>
            </div>
          )}

          {exerciseData.observacoes && (
            <div>
              <h3 className="font-semibold text-neutral-700 dark:text-neutral-300">
                Observações
              </h3>
              <p className="text-neutral-600 dark:text-neutral-400">
                {exerciseData.observacoes}
              </p>
            </div>
          )}
        </div>

        {hasValidToken && activity.status === 'PENDING_REVIEW' && (
          <div className="mt-6 flex gap-3">
            <form
              method="POST"
              action={`/api/exercises/${id}/approve`}
              className="flex-1"
            >
              <input type="hidden" name="token" value={token} />
              <button
                type="submit"
                className="w-full text-center px-4 py-3 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700"
              >
                Aprovar e Publicar
              </button>
            </form>
            <form
              method="POST"
              action={`/api/exercises/${id}/reject`}
              className="flex-1"
            >
              <input type="hidden" name="token" value={token} />
              <button
                type="submit"
                className="w-full text-center px-4 py-3 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700"
              >
                Rejeitar
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
