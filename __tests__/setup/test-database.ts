/**
 * Throwaway Postgres for the real-database tests (`yarn test:db`), built the
 * same way production gets its schema:
 *
 *  - Postgres 17, the major version of the Supabase projects (AdF_prod,
 *    AdF_preview). Override with TEST_POSTGRES_IMAGE, e.g.
 *    TEST_POSTGRES_IMAGE=supabase/postgres:17.6.1.121 for Supabase's image.
 *  - Schema from the committed migrations with `prisma migrate deploy`, the
 *    command the Vercel production build runs (scripts/vercel-migrate.mjs).
 *    Never `db push` (.kiro/rules.md -> Database).
 *  - Then a drift check: the migrated database must equal schema.prisma, so
 *    a schema change without its migration fails here, not in production.
 *
 * By default a fresh container per run (testcontainers). Set
 * TEST_DATABASE_URL to use an existing, disposable database instead (CI
 * service container); it is migrated the same way, and its data is wiped by
 * the seed.
 */
import { execFileSync, spawnSync } from 'node:child_process';

const DEFAULT_IMAGE = 'postgres:17';
const SCHEMA = 'prisma/schema.prisma';

export interface TestDatabase {
  url: string;
  stop: () => Promise<void>;
}

/**
 * testcontainers finds Docker Desktop and CI's Docker on its own, but not
 * Colima: use the Docker CLI's current context when DOCKER_HOST is unset.
 */
function useDockerCliEndpoint(): void {
  if (process.env.DOCKER_HOST) return;
  try {
    const host = execFileSync(
      'docker',
      ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    ).trim();
    if (host && host !== 'unix:///var/run/docker.sock') {
      process.env.DOCKER_HOST = host;
      // The cleanup container (Ryuk) mounts the socket path inside the VM.
      process.env.TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE ??=
        '/var/run/docker.sock';
    }
  } catch {
    // No docker CLI: let testcontainers report the missing runtime.
  }
}

async function startContainer(): Promise<TestDatabase> {
  useDockerCliEndpoint();
  const { GenericContainer, Wait } = await import('testcontainers');
  const image = process.env.TEST_POSTGRES_IMAGE || DEFAULT_IMAGE;
  const container = await new GenericContainer(image)
    .withEnvironment({
      POSTGRES_USER: 'fonosass',
      POSTGRES_PASSWORD: 'fonosass',
      POSTGRES_DB: 'fonosass_test',
    })
    .withExposedPorts(5432)
    // Postgres logs this twice: after initdb, then for real.
    .withWaitStrategy(
      Wait.forLogMessage(/database system is ready to accept connections/, 2)
    )
    .withStartupTimeout(120_000)
    .start();
  const url = `postgresql://fonosass:fonosass@${container.getHost()}:${container.getMappedPort(5432)}/fonosass_test?schema=public`;
  return { url, stop: async () => void (await container.stop()) };
}

/** Run the Prisma CLI against `url` (passed via the environment). */
function prisma(args: string[], url: string) {
  return spawnSync('npx', ['prisma', ...args], {
    encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
  });
}

/** Apply the committed migrations, as the production build does. */
export function migrate(url: string): void {
  const result = prisma(['migrate', 'deploy', '--schema', SCHEMA], url);
  if (result.status !== 0) {
    throw new Error(
      `prisma migrate deploy failed on the test database:\n${result.stdout}${result.stderr}`
    );
  }
}

/** Fail when schema.prisma has changes that no migration creates. */
export function assertNoSchemaDrift(url: string): void {
  const result = prisma(
    [
      'migrate',
      'diff',
      '--from-schema-datasource',
      SCHEMA,
      '--to-schema-datamodel',
      SCHEMA,
      '--script',
      '--exit-code',
    ],
    url
  );
  if (result.status === 0) return;
  if (result.status === 2) {
    throw new Error(
      'schema.prisma does not match the migrations. Create the missing ' +
        'migration with `yarn prisma migrate dev --name <desc>`. ' +
        `SQL the migrations are missing:\n${result.stdout}`
    );
  }
  throw new Error(
    `prisma migrate diff failed:\n${result.stdout}${result.stderr}`
  );
}

/** Start (or reuse) the test database, migrate it and check for drift. */
export async function startTestDatabase(): Promise<TestDatabase> {
  const db = process.env.TEST_DATABASE_URL
    ? { url: process.env.TEST_DATABASE_URL, stop: async () => {} }
    : await startContainer();
  try {
    migrate(db.url);
    assertNoSchemaDrift(db.url);
  } catch (error) {
    await db.stop();
    throw error;
  }
  return db;
}
