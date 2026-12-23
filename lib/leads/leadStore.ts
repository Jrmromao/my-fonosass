import { createS3Client } from '@/lib/files/s3Client';
import { csvCell } from '@/lib/security/csv';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { randomBytes } from 'crypto';

export interface StoredLead {
  email: string;
  source: string;
  phoneme: string | null;
  date: string;
}

export interface PendingLead {
  token: string;
  email: string;
  source: string;
  phoneme: string | null;
  createdAt: string;
}

export const LEADS_PREFIX = 'leads/daily';
export const LEADS_PENDING_PREFIX = 'leads/pending';
export const LEAD_CONFIRMATION_TTL_MS = 48 * 60 * 60 * 1000;
export const LEAD_TOKEN_PATTERN = /^[a-f0-9]{48}$/;

export function createLeadToken(): string {
  return randomBytes(24).toString('hex');
}

export function pendingLeadKey(token: string): string {
  return `${LEADS_PENDING_PREFIX}/${token}.json`;
}

export function isPendingLeadExpired(
  pending: PendingLead,
  now = Date.now()
): boolean {
  const created = Date.parse(pending.createdAt);
  return !Number.isFinite(created) || now - created > LEAD_CONFIRMATION_TTL_MS;
}

export async function savePendingLead(pending: PendingLead): Promise<void> {
  const s3 = createS3Client();
  await s3.send(
    new PutObjectCommand({
      Bucket: leadsBucket(),
      Key: pendingLeadKey(pending.token),
      Body: JSON.stringify(pending),
      ContentType: 'application/json',
      ServerSideEncryption: 'AES256',
    })
  );
}

export async function getPendingLead(
  token: string
): Promise<PendingLead | null> {
  const s3 = createS3Client();
  try {
    const response = await s3.send(
      new GetObjectCommand({
        Bucket: leadsBucket(),
        Key: pendingLeadKey(token),
      })
    );
    const body = await response.Body?.transformToString();
    if (!body) return null;
    const parsed: unknown = JSON.parse(body);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as Partial<PendingLead>;
    if (
      typeof record.token !== 'string' ||
      typeof record.email !== 'string' ||
      typeof record.source !== 'string' ||
      typeof record.createdAt !== 'string'
    ) {
      return null;
    }
    return {
      token: record.token,
      email: record.email,
      source: record.source,
      phoneme: typeof record.phoneme === 'string' ? record.phoneme : null,
      createdAt: record.createdAt,
    };
  } catch (error) {
    if (isMissingKey(error)) return null;
    throw error;
  }
}

export async function deletePendingLead(token: string): Promise<void> {
  const s3 = createS3Client();
  try {
    await s3.send(
      new DeleteObjectCommand({
        Bucket: leadsBucket(),
        Key: pendingLeadKey(token),
      })
    );
  } catch (error) {
    if (!isMissingKey(error)) throw error;
  }
}

/** Confirma a inscrição: só aqui o e-mail entra na lista diária exportável. */
export async function confirmLead(
  pending: PendingLead,
  now = new Date()
): Promise<{ added: boolean }> {
  const saved = await saveLead({
    email: pending.email,
    source: pending.source,
    phoneme: pending.phoneme ?? undefined,
    now,
  });
  await deletePendingLead(pending.token);
  return saved;
}

export function leadsDailyKey(date: string): string {
  return `${LEADS_PREFIX}/leads-${date}.json`;
}

/** Acrescenta um e-mail à lista do dia, ignorando duplicatas. */
export function appendLead(
  entries: StoredLead[],
  lead: StoredLead
): { entries: StoredLead[]; added: boolean } {
  if (entries.some((entry) => entry.email === lead.email)) {
    return { entries, added: false };
  }
  return { entries: [...entries, lead], added: true };
}

export function leadsToCsv(entries: StoredLead[]): string {
  const header = 'email,source,phoneme,date\n';
  const rows = entries
    .map((entry) =>
      [entry.email, entry.source, entry.phoneme ?? '', entry.date]
        .map(csvCell)
        .join(',')
    )
    .join('\n');
  return rows ? header + rows : header;
}

function leadsBucket(): string {
  return process.env.AWS_S3_BUCKET_NAME || 'fonosapp';
}

function isMissingKey(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const record = error as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    record.name === 'NoSuchKey' ||
    record.Code === 'NoSuchKey' ||
    record.$metadata?.httpStatusCode === 404
  );
}

export async function getLeadsForDate(date: string): Promise<StoredLead[]> {
  const s3 = createS3Client();
  try {
    const response = await s3.send(
      new GetObjectCommand({ Bucket: leadsBucket(), Key: leadsDailyKey(date) })
    );
    const body = await response.Body?.transformToString();
    if (!body) return [];
    const parsed: unknown = JSON.parse(body);
    return Array.isArray(parsed) ? (parsed as StoredLead[]) : [];
  } catch (error) {
    if (isMissingKey(error)) return [];
    throw error;
  }
}

export async function saveLead(input: {
  email: string;
  source: string;
  phoneme?: string;
  now?: Date;
}): Promise<{ added: boolean }> {
  const now = input.now ?? new Date();
  const date = now.toISOString().slice(0, 10);
  const current = await getLeadsForDate(date);
  const { entries, added } = appendLead(current, {
    email: input.email,
    source: input.source,
    phoneme: input.phoneme ?? null,
    date: now.toISOString(),
  });
  if (!added) return { added: false };

  const s3 = createS3Client();
  await s3.send(
    new PutObjectCommand({
      Bucket: leadsBucket(),
      Key: leadsDailyKey(date),
      Body: JSON.stringify(entries, null, 2),
      ContentType: 'application/json',
      ServerSideEncryption: 'AES256',
    })
  );
  return { added: true };
}
