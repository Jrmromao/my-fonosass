# Almanaque da Fala — Project Rules

## Language & Content (ABSOLUTE)

All user-facing text MUST be written in correct Brazilian Portuguese (pt-BR):
- Proper accents: ã, õ, é, ê, í, ó, ô, ú, ç
- Correct grammar and concordância verbal/nominal
- Zero spelling errors — no tolerance
- Zero emojis in any user-facing content
- No English in UI (except: PDF, download, login)
- Common mistakes to avoid: "a" vs "à", "por que" vs "porque", "há" vs "a", "sessão" not "seção"

When generating or modifying Portuguese text, always verify accents and grammar before committing.

## Market, Language & Compliance

- **Market:** Brazil. Currency in `R$` (e.g. `R$ 299,00`), dates in `DD/MM/AAAA`, phone mask `(11) 99999-9999`.
- **LGPD:** applies to all personal and health data. Collect the minimum, never log PII, and keep the LGPD pages (`/privacidade`, `/termos`, `/cookies`, `/lgpd`, `/dpo`).
- **CFFa:** follow fonoaudiólogo regulations for clinical content and professional claims.
- **Test coverage:** target >80% where the suite reports coverage; never reduce existing coverage.

## Target Audience & Positioning

- Primary customer: **Fonoaudiólogos que atendem crianças** (speech therapists working with children)
- Value proposition: library of printable therapeutic activities for pediatric sessions, reviewed by a speech therapist
- Tone: Professional but warm. Approachable for clinicians who work with kids daily.
- The materials are kid-friendly (colorful, playful) but the platform/copy speaks to the professional
- Competitor reference: fonoclub.com.br (we differentiate with the size and variety of the library)

## Brand Standards

- Name: Almanaque da Fala
- Domain/watermark: almanaquedafala.com.br
- Full UI rules (colors, typography, components): see `DESIGN_SYSTEM.md` at the repo root. It is the single source of truth.
- Summary: navy text (`neutral-900`), coral accent (`coral-700` behind white text), white app backgrounds, light lavender (`violet-100` / `violet-50`) on the landing page only
- Typography: font-display (Nunito) for headings, font-sans (Inter) for body
- No multi-color gradients, no decorative blur blobs
- UI must look hand-crafted, not AI-generated
- **Mockup before building:** before building a new screen, a new feature with
  UI or a visual redesign, sketch a mockup (static page or image, made-up data,
  desktop and phone), show it to the owner and wait for approval. Bug fixes and
  small copy or spacing corrections do not need one.

## Architecture & Code Quality

### Data Fetching
- Server-side filtering and pagination for ALL data lists
- Never fetch entire collections client-side
- URL-based state for filters (useSearchParams)
- React Query with appropriate staleTime (30s for lists, 60s for stats)
- API routes return the standard shape: see "API responses" below

### Database
- ALL schema changes via Prisma migrations only (`yarn prisma migrate dev --name <desc>`)
- Never use `db push`, never edit migration files, never apply SQL directly
  — this includes test and CI databases
- `prisma migrate deploy` is the only way a database gets its schema:
  production (Vercel build), local dev (`scripts/dev.sh`), CI and the test
  database. It applies committed migrations; it never creates them.

#### Test and CI databases — replicate production
- Production is Supabase **Postgres 17** (AdF_prod, AdF_preview). Local dev,
  test and CI databases use the same major version (`postgres:17`). Local
  dev: `scripts/dev.sh` runs its own `fonosass-postgres` container on
  `localhost:5436` (volume `fonosass-postgres-data`).
- `yarn test:db` starts a throwaway Postgres 17 container (testcontainers,
  works with Colima/Docker Desktop), runs `prisma migrate deploy` from empty,
  then fails if `schema.prisma` differs from the migrated database (a schema
  change without its migration). Setup: `__tests__/setup/test-database.ts`.
  With `TEST_DATABASE_URL` set it uses that disposable database instead (CI).
- CI does the same on its service database: migrate deploy, drift check,
  `yarn test:db`. A missing migration fails CI before it can fail the
  production build.
- Test data comes from the Prisma client (seed in
  `__tests__/setup/docker-test.ts`), never from SQL files.
- To try Supabase's exact image: `TEST_POSTGRES_IMAGE=supabase/postgres:17.6.1.121 yarn test:db`.

#### Production migrations (automatic) — expand/contract rule
- Migrations are applied by the Vercel **production** build (`vercel.json` →
  `scripts/vercel-migrate.mjs` → `prisma migrate deploy`). Local builds skip
  it. Preview builds skip it too, except the UAT branch
  (`uat`, served at uat.almanaquedafala.com.br): it has
  `PREVIEW_RUN_MIGRATIONS=true` and migrates the separate preview database
  (Supabase project AdF_preview). Never set that flag where DATABASE_URL
  could be the production database.
- They run **before** the new code is live, while the previous deployment is
  still serving traffic. So **every migration must work with the code that is
  currently in production** (backward compatible):
  - ✅ In one release: add a table, add a nullable column or one with a
    default, add an enum value, add an index.
  - ❌ Never in the same release as the code change: drop or rename a
    column/table/enum value, make a column NOT NULL without a default, change
    a column type.
  - Removing or renaming takes **two deploys**: (1) ship code that no longer
    uses the old column (for a rename: add the new one, write both, read the
    new one); (2) in a later deploy, the migration that drops the old one.
- A failed migration fails the build; the current deployment stays live.
- Baseline: `prisma/migrations` starts with `0_init`, the whole schema
  squashed on 2026-11-19 (the old 29 migrations are in git history; they
  could not run on an empty database). `prisma migrate dev`, the shadow
  database and new environments all start from `0_init`. Databases created
  before the squash (production) get `0_init` recorded as applied by
  `scripts/vercel-migrate.mjs`, only if their schema matches
  `schema.prisma` exactly; otherwise the build fails.
- If `0_init` is ever recorded as failed (P3009), the database had a schema
  that did not match: compare it with
  `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma`,
  fix the cause, then `npx prisma migrate resolve --rolled-back 0_init`.
- Use proper indexes for filtered/sorted columns
- Singleton pattern for services (`getInstance()`)

### Security
- Validate all inputs with Zod on server: allowed fields (`.strict()`),
  types, lengths and enums. Store text as the user typed it.
- Never strip characters from input (`validateInput: true` in
  SecurityMiddleware is deprecated): Prisma parameterizes queries and React
  escapes output, so stripping only damages data. Escape at the output:
  `safeJsonLd` for JSON-LD, `sanitizeHtml` for HTML, and allow only `https://`,
  `http://` or `/` URLs in links.
- Sanitize user content before storage
- Rate limiting on upload/generation endpoints
- Presigned URLs for S3 file access (5 min expiry)
- ADMIN_API_KEY for machine-to-machine auth (GitHub Actions)
- Clerk for user auth. No token-based access: the Telegram review links
  (`approvalToken`, `/api/exercises/[id]/approve|reject`) were removed on
  2026-12-01; the `approvalToken` column stays until a later migration drops it

### API responses
- Every API route answers with one shape, built by `lib/api/response.ts`:
  - success: `apiOk(data, { status, noStore, pagination })` returns
    `{ success: true, data?, pagination? }`
  - failure: `apiError(message, status, { noStore, fields })` returns
    `{ success: false, error, fields? }`
- `error` is a short pt-BR message the user can read. Never put stack traces,
  SQL, Stripe/Resend/S3 messages or ids of other users in it.
- Use `noStore: true` for anything that depends on the signed-in user.
- Status codes mean what they say: 400 invalid input, 401 not signed in,
  403 signed in but not allowed, 404 not found (also for "exists but not
  yours"), 429 rate limited, 500 unexpected.
- Exceptions, only where a contract requires another shape: webhooks
  (Stripe, Svix), redirects, files and images, sitemap/robots.
- Changing the shape of an existing route changes what its client reads:
  update the client (and its test) in the same commit.

### Logging
- Server and shared code log through `lib/logger.ts`, never `console.*`:
  `logger.error(scope, message, error, context)`, `logger.warn`,
  `logger.info`, `logger.debug` (dev only).
- `scope` is a short area name (`'contact'`, `'stripe-webhook'`, `'sitemap'`).
- `logger.error` also reports to Sentry. Use it for failures someone must
  look at; use `warn` for handled, expected problems.
- LGPD: context carries ids and short codes only. Never names, emails, CPF,
  phone numbers, message bodies, tokens or patient data. The logger scrubs
  emails, CPF and phones as a safety net, not as permission.
- ESLint warns on `console.*` in `app/`, `lib/`, `services/`, `components/`
  and `hooks/`. Scripts (`scripts/`) and tests may use `console`.

### Gradual migration (boy scout rule)
- Many routes and files predate these two rules. Don't rewrite them in bulk.
- When you change a file for any reason, also move that file to `apiOk` /
  `apiError` and `logger` in the same PR, with its client and tests.
- New files follow both rules from the start.

### Package Manager
- ALWAYS use yarn (never npm)
- Commands: `yarn install`, `yarn test`, `yarn dev`, `yarn build`

## Specs (spec-driven)

- Canonical location: `docs/specs/<slug>/requirements.md`, `design.md` and
  `tasks.md`. Kiro reads the same files through the `.kiro/specs` symlink;
  OpenCode uses the global `spec-driven` skill. Read
  `docs/specs/README.md` before planning.
- Write a spec when the change touches the schema, permissions, a new public
  surface or more than one layer. Skip it for dependency bumps, copy fixes,
  typos and one-file bug fixes; a small PR with a regression test is enough.
- Requirements use EARS (`QUANDO ... o sistema DEVE ...`) and have one
  verification row per requirement. The design records decisions,
  alternatives and consequences. Tasks reference requirement ids (`R1`) and
  the test/command that proves them.
- Lifecycle: `draft` -> `review` -> `approved` -> `in progress` -> `shipped`.
  Do not start implementation before requirements and design are approved by
  the owner; clinical rules also need Eliane's review. The agent never marks
  a spec `approved` on its own.
- Never put personal data, e-mails, tokens or production ids in a spec. Use
  roles (`role = ADMIN`) and link issues/PRs instead.
- One source of truth: if a plan in `docs/` disagrees with a spec, the spec
  wins and the plan must link to it instead of repeating the data model.
- Definition of done: tasks checked, `yarn test` and `yarn build` pass,
  `yarn test:db` passes when the change touches migrations/constraints, status
  updated and PR linked.

## Testing Standards (MANDATORY)

### Every new API route MUST have:
- At least 1 integration test covering the happy path
- At least 1 test for unauthorized access (401)
- At least 1 test for invalid input (400)

### Every new service/utility MUST have:
- Unit tests covering core logic
- Edge case coverage (empty inputs, null values)

### Every bug fix MUST include:
- A regression test that would have caught the bug

### Test commands:
```bash
yarn test:unit          # Unit tests with coverage
yarn test:integration   # Integration tests
yarn test:security      # Security tests
yarn test:e2e           # Playwright end-to-end
```

### Test naming convention:
```typescript
it('should return 401 when user is not authenticated', ...)
it('should create activity when all fields are valid', ...)
it('should skip duplicate activities during sync', ...)
```

### Before declaring work done:
1. `yarn test` — all must pass
2. `yarn build` — must compile without errors
3. Target >80% coverage; no reduction in existing test coverage

## AI Usage (INTERNAL ONLY)

- AI is used internally to generate activities — NEVER mention this publicly: not on pages, e-mails, printed PDFs, legal copy about our content, or marketing (guarded by __tests__/unit/no-ai-mentions.test.ts)
- Public messaging: all materials are "criados por fonoaudióloga"
- Post-MVP vision: private AI model trained on patient data to assess progress and suggest exercises
- The AI quality check, generation pipeline, and automation are implementation details, not features to advertise

## Git & Deployment

- Never commit without user permission
- Stage only files modified in current session (no `git add .`)
- Commit messages: `type(scope): description` (feat, fix, refactor, test, docs)
- Vercel auto-deploys from main branch
- GitHub Actions for: content generation (2x/week), S3 sync

### Releases and the changelog

The Changelog tab (Administração) is generated from commit subjects, word for
word, so the subject is the release note. Nothing is rewritten later.

- Write the description in **pt-BR, as a full sentence an admin can read**,
  about what changed for the user, not how: `fix(assinatura): corrigido o
  plano anual que aparecia como mensal`, not `fix: billing interval bug`.
- Types decide the section: `feat` Novidades; `fix` Correções; `perf`,
  `refactor`, `copy` Melhorias; everything else (`chore`, `build`, `docs`,
  `test`, untyped) goes to Interno, collapsed. One change per commit, so each
  gets its own line.
- Never mention internal tooling or AI in a subject (see AI Usage).
- The readers of the Changelog are the non-technical admins (Eliane, Elisabete),
  so after generating a release, add a hand-written `## Destaques` section
  (3 to 5 plain pt-BR lines) above `## Novidades` in `docs/releases/<date>.md`.
  The panel shows it first. Write it by hand and have the owner review it;
  never generate it. Do it **after** `--write` (regenerating overwrites the
  file), so generate once, then edit.
- Cut a release every one or two weeks:
  `yarn release:notes --version 0.2 --write`, review `docs/releases/<date>.md`,
  commit it, then `git tag -a v0.2 -m "Release 0.2"` and
  `git push origin main v0.2`. The script starts at the last `v*` tag; it never
  tags or commits. Versions: `v0.1`, `v0.2`, ...

## Quality Gates for Activities

- Dedup: no duplicate activity (same phoneme + type + ageRange + name)
- Quality check on creation: spelling, grammar, age-appropriateness, no emojis
- New activities start as PENDING_REVIEW unless they pass quality check
- Admin approval required via /dashboard/resources (Revisão tab), signed in
