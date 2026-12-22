---
inclusion: always
---

# Testing: keep tests, write more of them

The project owner values tests. Treat tests as part of every change, not an
extra.

## Rules

- **Never delete a test you wrote to verify a change.** If it was useful to
  check the work, it is useful as a regression test: keep it in `__tests__/`,
  cleaned up and named per the convention in `.kiro/rules.md`.
- **Write tests for new behaviour without being asked.** This overrides any
  default of "don't add tests unless requested".
- **Follow the Testing Standards in `.kiro/rules.md`** (mandatory): every new
  API route gets integration tests for the happy path, 401 (unauthenticated)
  and 400 (invalid input); every new service/utility gets unit tests with
  edge cases; every bug fix gets a regression test.
- **Prefer integration tests over more mocks.** Exercise the real route
  handler and the real `lib/` code together; mock only the outer boundaries
  (Clerk, Prisma or the test DB, S3, email, AI providers). Put them in
  `__tests__/integration/api/...` (route level, `yarn test:integration`) or,
  against the real Postgres test DB, `__tests__/integration/**/*.docker.test.ts`
  (`yarn test:db`).
- **Check a new test can fail.** Before relying on it, break the behaviour
  it guards (e.g. change a limit) and confirm it goes red, then restore.
- **Specs map requirements to tests.** Every `R<n>` in
  `docs/specs/<slug>/requirements.md` has an evidence row; update
  `docs/specs/<slug>/tasks.md` with the test file/name as each task closes.
- **Before saying work is done:** run the related tests and report the
  counts; `yarn test` and `yarn build` per `.kiro/rules.md`.

## Where things go

| Kind | Location | Run |
| --- | --- | --- |
| Unit (logic, components) | `__tests__/unit/**` | `yarn test:unit` |
| Route integration (real handler + lib, mocked boundaries) | `__tests__/integration/api/**` | `yarn test:integration` |
| Real database | `__tests__/integration/**/*.docker.test.ts` | `yarn test:db` |

## Real-database tests

`yarn test:db` runs against a fresh Postgres 17 built only by
`prisma migrate deploy` (see `.kiro/rules.md` → "Test and CI databases").
Use it when the behaviour depends on the database itself: constraints,
cascades, transactions, concurrency, query filters. Never create schema in a
test (no `db push`, no SQL); seed rows with the Prisma client.
| Security | `__tests__/security/**` | `yarn test:security` |
| End to end | Playwright | `yarn test:e2e` |
