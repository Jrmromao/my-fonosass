import { prisma } from '@/app/db';
import { guardAdmin } from '@/lib/activities/approval';
import { logger } from '@/lib/logger';
import { rateLimiters } from '@/lib/security/rateLimiter';
import { NextRequest, NextResponse } from 'next/server';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

type Check = { status: string; details: string; responseTime?: number };

/**
 * Health check.
 *
 * Public (uptime monitors, load balancers): only `{ status, timestamp }` and
 * the 200 / 503 code. Nothing about versions, memory, uptime or which
 * providers are configured.
 * Admin session: the full report. Failure details are generic; the real
 * error goes to the server log, never into the response.
 */
export async function GET(request: NextRequest) {
  const limit = await rateLimiters.general.checkAsync(request);
  if (!limit.success) {
    return NextResponse.json(
      { status: 'rate_limited' },
      { status: 429, headers: NO_STORE }
    );
  }

  const startTime = Date.now();
  const database = await checkDatabase();
  const isAdmin = (await guardAdmin()) === null;

  const timestamp = new Date().toISOString();

  if (!isAdmin) {
    const healthy = database.status === 'healthy';
    return NextResponse.json(
      { status: healthy ? 'healthy' : 'unhealthy', timestamp },
      { status: healthy ? 200 : 503, headers: NO_STORE }
    );
  }

  const checks = {
    database,
    storage: checkStorage(),
    external: checkExternalServices(),
  };
  const allChecksPassed = Object.values(checks).every(
    (check) => check.status === 'healthy'
  );
  const responseTime = `${Date.now() - startTime}ms`;

  return NextResponse.json(
    {
      timestamp,
      status: allChecksPassed ? 'healthy' : 'unhealthy',
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      checks,
      responseTime,
    },
    {
      status: allChecksPassed ? 200 : 503,
      headers: { ...NO_STORE, 'X-Response-Time': responseTime },
    }
  );
}

async function checkDatabase(): Promise<Check> {
  try {
    const startTime = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: 'healthy',
      details: 'Database connection successful',
      responseTime: Date.now() - startTime,
    };
  } catch (error) {
    logger.warn(
      'health',
      `Database check failed: ${error instanceof Error ? error.name : 'unknown'}`
    );
    return { status: 'unhealthy', details: 'Database connection failed' };
  }
}

function checkStorage(): Check {
  const hasS3Config = !!(
    process.env.AWS_ACCESS_KEY_ID &&
    process.env.AWS_SECRET_ACCESS_KEY &&
    process.env.AWS_S3_BUCKET_NAME
  );

  return hasS3Config
    ? { status: 'healthy', details: 'Storage configuration present' }
    : {
        status: 'warning',
        details: 'S3 configuration missing - file uploads may not work',
      };
}

function checkExternalServices(): Check {
  const services: string[] = [];
  if (process.env.CLERK_SECRET_KEY) services.push('Clerk (Authentication)');
  if (process.env.STRIPE_SECRET_KEY) services.push('Stripe (Payments)');
  if (process.env.RESEND_API_KEY) services.push('Resend (Email)');

  return services.length === 0
    ? { status: 'warning', details: 'No external services configured' }
    : {
        status: 'healthy',
        details: `External services configured: ${services.join(', ')}`,
      };
}
