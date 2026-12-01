import { S3Client, type S3ClientConfig } from '@aws-sdk/client-s3';

/**
 * S3 client used by the whole app. One place for region, credentials and
 * the local emulator switch.
 *
 * Local dev: scripts/dev.sh sets AWS_S3_ENDPOINT to LocalStack
 * (http://localhost:4566) with fake keys, so nothing reaches real AWS.
 * Path-style URLs (http://localhost:4566/<bucket>/<key>) are required there,
 * since <bucket>.localhost does not resolve.
 *
 * The endpoint is ignored on Vercel production, so a stray env var can never
 * send production files to an emulator.
 */
export function s3Endpoint(): string | undefined {
  if (process.env.VERCEL_ENV === 'production') return undefined;
  const endpoint = process.env.AWS_S3_ENDPOINT?.trim();
  return endpoint || undefined;
}

export function createS3Client(): S3Client {
  const config: S3ClientConfig = {
    region: process.env.AWS_REGION || 'us-east-1',
  };

  // Explicit keys when both are set; otherwise the SDK's default chain
  // (env, shared config, instance role), as before for the scripts.
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
  if (accessKeyId && secretAccessKey) {
    config.credentials = { accessKeyId, secretAccessKey };
  }

  const endpoint = s3Endpoint();
  if (endpoint) {
    config.endpoint = endpoint;
    config.forcePathStyle = true;
  }

  return new S3Client(config);
}
