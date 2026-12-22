# Outstanding tasks: landing relaunch

Last updated: 2026-11-17. Production at commit `c104474` (deployed, verified live).

Status: `[ ]` open, `[~]` in progress, `[x]` done.
Owner: **Dev** = code change, **Eliane** = content or clinical decision, **João** = business or asset decision.

---

## P0: before publishing /s/ activities in production

The landing page hides the free /s/ offer until /s/ has published activities. These items must be done before that happens, or the page will promise something the backend does not do.

- [x] **Backend download rules match the free /s/ offer** (Dev)
  - Done: `lib/files/download.ts` (used by `POST /api/files/[fileId]/download`) gives non-subscribers only this month's free samples (`lib/access.ts`); there is no 5-download limit and `/api/download-limit` no longer exists.
  - Tests: `__tests__/integration/api/download-gating.test.ts` and `file-download-route.test.ts` cover 401, 403 (paid activity, free user), 200 (free sample) and 200 (PRO).

- [x] **Tests and rate limit for `/api/free-preview/[fileId]`** (Dev)
  - Done: 400, 404 (not a free sample, missing row, empty body), 200 and 429 are tested in `free-preview.test.ts`. The route uses `rateLimiters.general` (100 requests per 15 min per IP).

- [x] **Large preview size only for people who can download** (Dev)
  - `GET /api/activities/[id]/preview` returns the 960 px size only to admins, subscribers and free samples; everyone else gets 480 px. Tested in `activity-preview-access.test.ts`.

- [ ] **Publish /s/ activities in production, with image files attached** (Eliane)
  - Production currently has only 2 published activities (/b/ and /z/).
  - The popup shows images and the "Baixar" button only for activities with an `image/*` file.

---

## P1: content and correctness

- [ ] **Review the pending activities** (Eliane)
  - Local DB: 185 activities in `PENDING_REVIEW`, 180 files attached. Production count not checked yet (needs read-only access to the production `DATABASE_URL`).
  - Approve in `/dashboard/resources` (Revisão tab). The landing FAQ says "Nada é publicado sem revisão", so bulk approval without review would make that untrue.

- [ ] **Taxonomy follow-ups** (Eliane, then Dev)
  - Confirm group names: "Nasais, laterais e vibrantes" and "Arquifonema e encontro consonantal".
  - Decide whether Arquifonema and Encontro consonantal are split into /r/ and /l/ tiles (today: one tile each, both sounds).
  - New activities must use `phoneme` = `LH`, `ARQ` or `ENC` to appear in the new tiles.
  - Optional later: split /r/ into R forte and r fraco tiles; requires tagging each existing /r/ activity.
  - Source: `lib/phonemes.ts`.

- [ ] **"Alimentos" in Outros has no activity type** (Dev, after Eliane confirms topics)
  - `ActivityType` has no food value, so the tile stays "Em breve". Adding one needs a Prisma migration (`yarn prisma migrate dev --name add-food-activity-type`).

- [x] **Placeholder phone numbers on legal pages** (João: real contact data; Dev: replace)
  - `(11) 99999-9999` and `(11) 88888-8888` in `app/lgpd`, `app/dpo`, `app/privacidade`, `app/termos`, `app/cookies`, `components/seo/StructuredData.tsx`. Use real numbers or show email only.

- [x] **Public test routes** (Dev)
  - `/test-consent` and `/test-exercises` are in the production build. Also check `/api/test`, `/api/test-csrf` and `/dashboard/landing`. Delete or block.

- [x] **404s seen on the landing page** (Dev)
  - `/api/user/subscription` is called by `hooks/useSubscription.ts` but the route does not exist.
  - `/icon-144x144.png` is referenced by `public/manifest.json` but missing.

- [x] **Dashboard still shows a free plan card** (Dev)
  - `components/SubscriptionPlans.tsx` renders "Gratuito R$ 0,00" from `FREE_PLAN` in `lib/pricing.ts`. Align with the paid-only model plus free /s/.

- [x] **Run the full test suite** (Dev)
  - 2026-12-16: `yarn test` 113 suites / 1005 tests pass and `next build` succeeds.

- [x] **Migrations workflow** (Dev)
  - `scripts/dev.sh` runs `prisma migrate deploy`. The Vercel build runs `scripts/vercel-migrate.mjs`, which baselines `0_init` on production when the live schema matches `schema.prisma`.

---

## P2: design and cleanup

- [ ] **Real activity images in the hero** (João: pick 2 or 3 sheets; Dev: wire in)
  - Hero still draws placeholder sheets with dashed boxes. Use images of **our own** activities only. "Como cada bicho se move?" (WhatsApp image, 2026-10-28) is **not our IP** and must not be used on the site. Ideally include one /s/ sheet.
  - Same applies to the placeholder sheet on the sign-in/sign-up brand panel (`components/auth/AuthShell.tsx`).

- [ ] **Eliane's quote in her own words** (Eliane)
  - Current quote in `components/landing/HomeLanding.tsx` was drafted by us. Replace with her text.

- [ ] **Confirm the founder photo is a real, unretouched photo** (João)
  - `public/images/eliane_head.png`. A generated or heavily retouched photo undermines the trust section.

- [ ] **Logo looks low resolution in the navbar** (João: new asset)

- [ ] **Heading ink decision** (João)
  - `INK` toggle in `components/landing/HomeLanding.tsx`: `'neutral'` (current) or `'violet'`. If violet, apply it to names, FAQ questions and tiles too.

- [ ] **Shared navbar still uses `gray-*`** (Dev)
  - `components/layout/SharedNavbar.tsx` on other pages; `DESIGN_SYSTEM.md` requires `neutral-*`.

- [ ] **Remove dead files** (Dev, confirm before deleting)
  - `app/fomosaas-landing.tsx`, `app/landing-v2.tsx`, empty `app/coming-soon/`, unused `public/images/eliane.png` (1 MB, untracked), stray `--version/` directory, duplicate `next.config.js` / `next.config.mjs` / `next.config.ts`.

- [ ] **Outdated knowledge base** (Dev)
  - `docs/knowledge-base/project-status.md` (Dec 2024) describes prontuários, scheduling and R$ 97–497 pricing. Rewrite to match the activity-library product.

---

## Done in this relaunch

- [x] Lean server-rendered landing page with live catalog counts
- [x] Paid-only plan on the landing page (R$ 39,90/mês or R$ 399,90/ano)
- [x] Free /s/ preview popup with 2 downloadable activities (shown only when /s/ has content)
- [x] "Em breve" tiles for empty phonemes; headline adapts to catalog size
- [x] Clinical taxonomy from Eliane: pairs, nasais/laterais/vibrantes, arquifonema/encontro, Linguagem (single tile), Outros (temas)

- [x] Founder section with photo and CRFa 3-10032
- [x] Metadata repositioned as an activity library (not "prontuários/agendamentos")
- [x] Lavender theme, WCAG AA text contrast (0 failures in browser audit)
- [x] `DESIGN_SYSTEM.md` consolidated as single source of truth
