# AGENTS.md — Almanaque da Fala (my-fonosass)

Healthcare SaaS for Brazilian speech therapists (fonoaudiólogos).
Next.js 15.5 (App Router, Turbopack) + TypeScript + Tailwind CSS v3 + Prisma/PostgreSQL,
Clerk, Stripe, AWS S3, OpenAI, Resend. Deploy: Vercel. Package manager: **yarn only** (never npm).

**Central hub:** all agent rules live in `.agents/` at the repo root. Kiro and OpenCode
reach them through symlinks (`.kiro/**`, `AGENTS.md`, `opencode.jsonc`). Edit the canonical
files under `.agents/` (or `DESIGN_SYSTEM.md`), never the symlinks.

## Product

- Patient management, digital records (prontuários), interactive therapy tools, appointment scheduling.
- Billing and subscriptions (Stripe) and multi-user clinic support.
- Market: Brazil — pt-BR, `R$`, `DD/MM/AAAA`, phones `(11) 99999-9999`; CFFa regulations apply.
- LGPD pages: `/privacidade`, `/termos`, `/cookies`, `/lgpd`, `/dpo`.

## Canonical rules (loaded automatically)

| File in `.agents/` | Symlinked at | Covers |
| --- | --- | --- |
| `rules.md` | `.kiro/rules.md` | Main rules: pt-BR, brand, architecture, DB/migrations, security, API responses, logging, testing, git/releases |
| `design-system.md` | `.kiro/design-system.md` | Pointer to `DESIGN_SYSTEM.md` |
| `steering/testing.md` | `.kiro/steering/testing.md` | Tests are mandatory; keep tests and write them unprompted |
| `steering/api-and-logging.md` | `.kiro/steering/api-and-logging.md` | `apiOk`/`apiError`, `logger`, LGPD |
| `steering/security.md` | `.kiro/steering/security.md` | Security checks for every bug fix and feature |
| `skills/db-ops/SKILL.md` | `.kiro/skills/db-ops/SKILL.md` | Skill `db-ops`: migrations-only DB workflow, `.env.db`, `scripts/db.sh` |
| `opencode.jsonc` | `opencode.jsonc` | OpenCode project config |
| `AGENTS.md` | `AGENTS.md` | This entry point |

## Specs (spec-driven)

Specs are canonical in `docs/specs/<slug>/` (`requirements.md`, `design.md`,
`tasks.md`). Kiro reaches the same files through the `.kiro/specs` symlink;
OpenCode uses the global `spec-driven` skill. Read `docs/specs/README.md`
before planning a feature. Small changes (dependency bump, typo, one-file fix)
do not need a spec. The global `dev-workflow` skill routes any task to the
right procedure (`spec-driven`, `db-ops`, `dependency-triage`, `release`).

Also canonical: `DESIGN_SYSTEM.md` (single source of truth for UI — colors, typography,
buttons, layout, components), `docs/specs/` (feature specs and workflow) and
`docs/knowledge-base/` (full knowledge base, read before changes when relevant).

Legacy `.amazonq/rules/*.md` and `.cursor/rules/*.md` are **not** loaded automatically:
they are superseded and contain stale values (e.g. old `orange-500` brand colour). Use only
`.agents/` + `DESIGN_SYSTEM.md`; if `.amazonq/rules` disagree with them, the hub wins.

## Critical rules (never break)

- **Security checks** for every bug fix and feature: read and apply `.agents/steering/security.md`.
- **Portuguese (pt-BR)** for all user-facing text: accents, grammar, zero emojis, no English in UI.
- **Migrations only**: `yarn prisma migrate dev --name <desc>`. Never `db push`, `db execute`, raw SQL, or editing applied migrations.
- **Never use `any`** in TypeScript — use `unknown` + type guards.
- **Zod validation** on every server input (`.strict()`, types, lengths, enums).
- **Never call server actions from client components** — use API routes for client data fetching.
- **Tailwind CSS v3** — never upgrade to v4.
- **Auth is Clerk**; never remove LGPD compliance features or auth checks. Follow CFFa rules for clinical content.
- No hardcoded passwords, emails or personal data. Never mention AI in public copy.
- No `console.*` in app/shared code — use `logger` from `lib/logger.ts`.
- API routes answer with `apiOk(...)` / `apiError(...)` from `lib/api/response.ts`.
- **Never commit, push, or merge on the user's behalf** without explicit permission.

## Commands

- `yarn dev`, `yarn build`, `yarn test`
- `yarn test:unit`, `yarn test:integration`, `yarn test:security`, `yarn test:e2e`, `yarn test:db`
- Before declaring work done: `yarn test` (all pass) and `yarn build` (compiles clean).

## Tooling parity

- **Kiro** reads `.kiro/**`, which are relative symlinks into `.agents/**` (committed to git, so
  the rules stay versioned with the repo).
- **OpenCode** reads root `AGENTS.md` → `.agents/AGENTS.md`, root `opencode.jsonc` →
  `.agents/opencode.jsonc`, plus the shared hub at `~/.agents/`.
- Adding a rule: edit the canonical file in `.agents/` or `DESIGN_SYSTEM.md`; both agents
  pick it up through the symlinks.
