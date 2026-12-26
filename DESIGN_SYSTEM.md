# Almanaque da Fala — Design System

## CRITICAL: Read this before writing ANY UI code.

This file is the single source of truth for UI decisions. `.kiro/design-system.md`
and the brand section of `.kiro/rules.md` point here. If they ever disagree, this
file wins; update it instead of working around it.

---

## Philosophy

Professional warmth. Like a well-designed pediatric clinic: clean, trustworthy,
not cold. The activities are colorful and playful; the platform around them is
restrained so the material stands out.

### Differentiation from FonoClub (direct competitor)

| FonoClub | Almanaque da Fala |
|----------|-------------------|
| "Ecossistema": clinic management, prontuário, AI assistant | Only activities: good, organized by phoneme, ready to print |
| Several plans, add-ons, AI credits | One plan, no credits, no add-ons |
| Deep purple brand (#523A8C) | Light lavender background, navy text, coral accent |
| Flat phoneme filter | Clinical taxonomy (voiceless/voiced pairs, R variants) |
| Markets AI openly | Never mentions AI; materials "criados por fonoaudióloga" |

---

## Colors

The brand accent is **coral** (warm salmon-red), implemented as a full ramp in
`app/globals.css` (`--coral-50` … `--coral-900`) and exposed in Tailwind as
`coral-50` … `coral-900`. The neutral family is a single navy-tinted ramp
(`neutral-50` … `neutral-900`). **Never hardcode a hex** (e.g. `bg-[#f97066]`) and
**never use `gray-*` or `slate-*`**: always use the `coral-*` / `neutral-*` tokens.

| Token | Value | Usage |
|-------|-------|-------|
| Accent (fills behind white text) | `coral-700`, hover `coral-800` | Primary CTA, "Grátis" badge |
| Accent (text on light backgrounds) | `coral-800` | Inline highlights such as the free phoneme |
| Accent tint | `coral-50` / `coral-100` | Highlighted tile backgrounds |
| Text | `neutral-900` | Primary text (app, dashboard) |
| Heading ink | `violet-950` | Landing and dashboard page headings (h1/h2), from the logo's dark purple |
| Text secondary | `neutral-600` | Body, descriptions, metadata |
| Text disabled | `neutral-400` | Disabled controls only; never for readable copy or placeholders |
| Dark button | `neutral-900`, hover `neutral-800` | Secondary primary action (navbar "Assinar", plan CTA) |
| Background (dashboard) | `violet-50` | Signed-in content area (same as the landing library section) |
| Dashboard sidebar | `violet-100`, border `violet-200` | Same as the landing navbar; active item `sun-300` with `violet-950` text and icon |
| Dashboard cards | `white`, border `neutral-200` | Cards, panels and form sections sit on the lavender as white surfaces |
| Dashboard dividers | `border-violet-200` | Page header bottom border |
| Background (landing page) | `violet-100` | Landing page body and navbar |
| Background alt (landing page) | `violet-50` | Alternating landing sections |
| Landing section divider | `border-violet-200` | Top border of alternating landing sections |
| Border | `neutral-100` / `neutral-200` | Card borders, dividers |

### Why coral-700 and not coral-500 for fills
White text on `coral-500` is 2.8:1 and fails WCAG AA (4.5:1). `coral-700` is
4.9:1. Use `coral-500` only for non-text decoration (rings, borders, dots).

### Text contrast (WCAG AA, mandatory)
- Normal text needs **4.5:1**, large text (24px+, or 18.66px+ bold) and icons **3:1**.
- Use **two greys** for text: `neutral-900` and `neutral-600`. `neutral-400` is
  allowed only for disabled items; never for readable copy.
- Decorative text inside `aria-hidden` elements (e.g. the watermark on hero sheets)
  is exempt.

### Lavender scope
`violet-*` is allowed **only as a background** (`violet-100`, `violet-50`,
`border-violet-200`) on the landing page and in the dashboard (content area,
sidebar, header dividers), and `violet-950` as heading ink. Do not use violet
for buttons, links or badges: those stay coral / neutral. Since Nov 2026 the
dashboard uses the landing colors, at the request of Eliane and the stakeholders. Use the navbar `tone="lavender"` prop on
pages with the lavender background so the header matches.

### Logo colors (sun and cream)
Taken from the logo: `sun-*` is the warm peach-beige of the "da Fala"
lettering (`sun-300` ≈ #e8d0a8). Tried and not chosen: the pure lemon #f0d818
(read as a discount brand next to coral), a muted honey #e9c87b and a brighter
gold #f3c649. `cream-*` is a light warm grey (`cream-300` ≈ #d1ccc7) that
stays distinct from sun. Tokens live in
`app/globals.css` and `tailwind.config.js`.

| Use | Token |
|-----|-------|
| Selected / active surfaces: sidebar item, filter chips (border `sun-500`) | `sun-300` |
| Attention banners (e.g. "atividades pendentes de revisão") | `sun-100`, border `sun-300` |
| Icon circles on Painel stat cards | `sun-300` |
| Warm header band (library topic page), hover on quick links | `cream-100`, border `cream-300` |

Rules:
- **Surfaces only.** Never use sun or cream as text color, and never put white
  text on them. Text on sun/cream is `violet-950` (10:1 on `sun-300`) or
  `neutral-900` / `neutral-600`.
- Buttons and CTAs stay coral; sun is for "selected" and "look here", not "click".
- Sun is not a warning color: warnings stay amber.

### Library group colors
Each library group has one color, used for its available tiles, its count
chip, its title dot and the header band of its topic pages. Defined in
`components/library/tones.ts` (keep it under `components/`: Tailwind does not
scan `lib/`).

| Group | Tone | Tile | Chip |
|-------|------|------|------|
| Pares surdo e sonoro | sky | `bg-sky-100 ring-sky-300` | `bg-sky-200` |
| Nasais, laterais e vibrantes | sun | `bg-sun-100 ring-sun-300` | `bg-sun-300` |
| Arquifonema | coral | `bg-coral-50 ring-coral-200` | `bg-coral-100` |
| Encontro consonantal | cream | `bg-cream-100 ring-cream-300` | `bg-cream-300` |
| Linguagem | violet | `bg-violet-100 ring-violet-200` | `bg-violet-200` |

Text on every tone is `violet-950` / `neutral-600`. Groups sit in white
`rounded-2xl` cards on the lavender page. Entries without published activities
are not shown on the landing page.

### WhatsApp button (exception to "buttons stay coral")
- Only on links that open a WhatsApp chat (`wa.me`), e.g. "Falar no WhatsApp" on public profiles.
- `bg-whatsapp-700 hover:bg-whatsapp-800 text-white` + the WhatsApp glyph (`components/public-profile/WhatsAppIcon.tsx`).
- `whatsapp-700` is #075E54 (white text 7.7:1). Never the light brand greens (#25D366, #128C7E) behind white text: they fail AA.
- On a screen with this button, it is the main action; other buttons use the outline style.

### Forbidden colors
- ❌ NO hardcoded hex values in classes (`bg-[#...]`): use tokens
- ❌ NO `gray-*` or `slate-*`: the neutral family is `neutral-*`
- ❌ NO pink, fuchsia, cyan, Tailwind `yellow-*` or indigo as UI colors; violet, sky, sun and cream only as described in their scope sections
- ❌ NO multi-color gradients on text
- ❌ NO `bg-gradient-to-*` on backgrounds (exception: `bg-brand-gradient` in the hero only)
- ✅ Activity sheets and balloons are the ONLY places where multiple bright colors appear
- ✅ Semantic status colors allowed: green (success), red/`destructive` (error), amber (warning)

---

## Typography

Type scale is defined in `tailwind.config.js` (sizes carry tuned line-height and
negative letter-spacing on larger sizes). Use the standard Tailwind size classes.

| Element | Classes |
|---------|---------|
| Landing hero title | `font-display text-[2.1rem] md:text-[3.25rem] font-bold leading-[1.08]` (3 lines desktop, 4 mobile) |
| Page title (h1) | `text-3xl md:text-4xl font-bold text-neutral-900 font-display` |
| Section title (h2) | `text-2xl` to `text-3xl font-bold text-neutral-900 font-display` |
| Card title (h3) | `text-base font-semibold text-neutral-900` |
| Quote / pull text | `font-display text-2xl md:text-[1.7rem] font-semibold leading-snug` |
| Eyebrow / label | `text-sm font-medium text-neutral-600` |
| Body text | `text-sm` or `text-base text-neutral-600` |
| Small/meta | `text-xs text-neutral-600` |
| Dashboard page title | `text-xl font-semibold text-neutral-900 font-display` |
| Phoneme notation | `font-mono` (e.g. `/s/`), lowercase between slashes |

### Rules
- Hero headline: weight **700**, no `tracking-tight`. Nunito is rounded; tight
  tracking at 800 makes letters collide.
- Keep the hero headline to **3 lines on desktop**. Adjust size or column width,
  not letter-spacing.
- Quotes in someone's voice use typographic quotes (`&ldquo;` / `&rdquo;`) inside
  `<blockquote>` with a `<figcaption>` attribution.

### Font families
- `font-display` = Nunito (headings only)
- `font-sans` = Inter (body, UI)
- `font-mono` = phoneme notation only (/P/, /R/…); never for credentials or numbers

---

## Buttons

| Type | Classes |
|------|---------|
| Primary (accent) | `bg-coral-700 text-white text-sm font-semibold hover:bg-coral-800` + radius |
| Primary (dark) | `bg-neutral-900 text-white text-sm font-semibold hover:bg-neutral-800` + radius |
| Secondary | `border border-neutral-200 text-neutral-700 text-sm font-medium hover:bg-neutral-50` + radius |
| Text link CTA | `text-sm font-medium text-neutral-700 underline decoration-neutral-300 underline-offset-4` |
| Ghost | `text-sm font-medium text-neutral-600 hover:text-neutral-900` |
| Danger | `text-sm text-destructive hover:bg-destructive/10` |

### Button rules
- **One accent (coral) action per visible screen.** Other actions use the dark or
  secondary style.
- Landing page: `rounded-md` (Linear/Stripe-style), dashboard: `rounded-lg`
- Always add `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2`
- Never use `shadow-lg` or `shadow-xl` on buttons
- Never use gradient backgrounds on buttons

---

## Layout

### Landing page
- Max width: `max-w-6xl` (content), `max-w-3xl` / `max-w-4xl` (quote, FAQ, pricing)
- Section padding: `py-20`
- Section order: **Hero → Quem cria os materiais → Como funciona → Planos → Biblioteca → FAQ → CTA final**. Credibility and price come before the long library grid.
- Background alternation: `violet-100` (hero + founder + steps) → `violet-50` (plans) → `violet-100` (library) → `violet-50` (FAQ) → `violet-100` (final CTA + footer), with `border-t border-violet-200` on the founder block, plans, library, FAQ and final CTA
- **Como funciona** is a compact 3-step strip: `border-t` hairline, `sm:grid-cols-3`, numbered in `font-display font-bold text-coral-800`, title + one-line detail, no icon cards. Copy: “Escolha o fonema ou tema → Baixe e imprima → Use na sessão.”
- **Final CTA** after the FAQ: centered `max-w-3xl`, `h2` “Comece pelas atividades grátis.”, one line with the free offer and yearly per-month price, the same primary CTA (`Ver as atividades grátis`) and `Ver planos` link.
- Server component by default; client components only for interactive parts (modal)
- No scroll animations (framer-motion) on the landing page

### Dashboard
- Sidebar (md and up): fixed, `w-64` expanded / `w-20` collapsed, white with `border-r`. Top: the large logo, centred, without a text name (the icon when collapsed). Middle: groups with a small uppercase `text-coral-800` label (Materiais, Divulgação, Administração). Current page: solid `bg-coral-700 text-white rounded-xl`, `aria-current="page"`. Bottom, always: Configurações, Assinatura, Reportar problema, account menu (no floating button: it covered page content). Phones use the bottom tab bar.
- Page header: white bg, `border-b border-neutral-100`, `px-8 py-6`
- Content area: `p-8`, `bg-neutral-50`
- Cards: `bg-white border border-neutral-200 rounded-xl`

### Spacing
- Card gap: `gap-4`
- Element spacing within cards: `space-y-4`

---

## Components

### Cards
```
bg-white border border-neutral-200 rounded-xl p-6
```
- Cards are always white, also on lavender backgrounds
- NO `shadow-xl`, only `shadow-sm` if needed on hover
- NO gradient backgrounds inside cards

### Paper sheets (landing hero only)
Activity sheets in the hero imitate printed paper on a table: white, `rounded-sm`,
slight rotation, and a soft layered shadow
(`shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_32px_-12px_rgba(15,23,42,0.18)]`).
This is the **only** exception to the `shadow-sm` rule. Prefer real activity images
over drawn placeholders. Each sheet is a button that opens the free-activities
preview dialog (`HeroSheetStack`), with a small "Clique nas folhas…" hint below.

### Phoneme library (landing)
- Taxonomy lives in `lib/phonemes.ts` (`PHONEME_GROUPS`, `LANGUAGE_TOPICS`), defined with Eliane Mota. Rendered by `components/landing/PhonemeLibrary.tsx`.
- Groups, in order: **Pares surdo e sonoro** (p/b, t/d, f/v, k/g, ch/j, s/z, shown as joined pairs), **Nasais, laterais e vibrantes** (m, n, l, lh, R forte, r fraco — the R is split per Eliane, codes `R_FORTE` / `R_FRACO`; legacy `R` activities show as an extra "/r/ forte e fraco" tile until reclassified), **Arquifonema e encontro consonantal** (r and l), and **Linguagem** (cores, animais, alimentos, números), which is a separate topic counted by activity type, not phoneme.
- Group heading: `font-display text-lg font-bold` with a one-line `text-sm text-neutral-600` description.
- Show only entries with published activities: zero-count phonemes and topics are hidden, along with any group that ends up empty. A short line under the grid says "Novos fonemas e temas entram na biblioteca todo mês, sem custo extra para assinantes." Never show a wall of grey "Em breve" cards before launch. Phonemes in the DB but not in the taxonomy are appended to the second group so nothing published is hidden.
- Each entry is a **word card** (`components/landing/PhonemeLibrary.tsx`, `ExampleWord.tsx`): phoneme small at the top (`font-mono text-base`) with the count on the right, and an example word below (`font-display text-2xl font-bold`) with the target sound underlined (`decoration-[3px]`). Example words live in `lib/phonemes.ts` as `'[p]ato'`, to be confirmed by Eliane.
- Cards are separate (`rounded-lg`, `gap-2`; pairs `gap-1.5`).
- Card (Eliane's choice): `bg-sky-100` with `border-2 border-sky-300`, coral underline (`decoration-coral-500`), hover `bg-neutral-900` with white text. **Sky is allowed only for library cards** (now one of the library group colors, see "Library group colors"); never for text, buttons or badges.
- Free phoneme (`FREE_PHONEME` in `lib/pricing.ts`): `bg-coral-50`, `ring-2 ring-inset ring-coral-500`, "Grátis" badge (`bg-coral-700 text-white`), opens the preview modal. Only promoted when it has published activities.
- Headline quotes counts only above `MIN_ACTIVITIES_TO_SHOW_COUNT`; below that it talks about the catalog in general

### Tabs (dashboard)
```
TabsList: inline-flex bg-white border border-neutral-200 p-1 rounded-lg shadow-sm
TabsTrigger: px-4 py-2 text-sm rounded-md data-[state=active]:bg-coral-50 data-[state=active]:text-coral-800
```

### Tables (Vercel-style)
```
No card wrapper. Just rows with border-b border-neutral-100.
Header: text-xs uppercase tracking-wider text-neutral-600
Rows: hover:bg-neutral-50 cursor-pointer
```

### Badges/Tags
```
px-2.5 py-0.5 bg-neutral-100 text-neutral-600 rounded text-xs
Phoneme badge: font-mono text-xs px-2 py-0.5 bg-neutral-100 text-neutral-600 rounded
```
- Activity status (admin list): Publicado emerald, Pendente amber, Rejeitado red, Rascunho neutral-50, **Arquivado grey** (`bg-neutral-100 text-neutral-600 border-neutral-300`)
- NO colored badges unless semantic (green=success, red=error, amber=warning) or the "Grátis" badge

### Form inputs
- Use existing shadcn/ui components
- `h-9 border-neutral-200 rounded-md text-sm`, focus `ring-2 ring-coral-500/20 border-coral-500`
- Add `bg-white` when on neutral or lavender backgrounds

### Hero trust line
- Directly below the hero subtitle: one text line `Eliane Mota · Fonoaudióloga clínica · CRFa 3-10032` (`text-sm`, name `font-semibold text-neutral-900`, rest `text-neutral-600`). No photo here — the real photo appears once, in the founder block below.
- Hero primary CTA opens the free-activities preview (`Ver as atividades grátis`); "Ver planos" stays a text link. The navbar CTA says `Criar conta`, never `Assinar`.

### Founder / author block
- Placed right after the hero, on the same `violet-100` band, as a compact borderless two-column strip (`border-t border-violet-200 pt-10`, `md:grid-cols-[11rem_1fr] md:gap-12`). No white card and no repeated photo/name.
- Circular photo `h-20 w-20` on mobile, `md:h-40 md:w-40`, real photo only — no dashed "Foto" placeholder
- Name `font-semibold`, then role and CRFa in `text-sm text-neutral-600`, under the photo on desktop and beside it on mobile
- Heading "Quem cria os materiais" as `h2`, quote in `font-display text-xl md:text-2xl`, then the `founderBio` paragraph
- Founder details come from `FOUNDER` in `lib/founder.ts`; the plans section repeats the trust line under the pricing card

### Feedback de ações (salvar, excluir, enviar)
Every action the user starts gets visible feedback in under 100 ms and a clear result.
- **While it runs:** the button that started it shows a spinner and a gerund (`Salvando…`, `Enviando…`, `Removendo…`) with `<BusyLabel>` (`components/ui/busy-label.tsx`), gets `disabled` and `aria-busy`, and every other action that could conflict is disabled too (no double submit). The page never blocks.
- **Result:** a toast via `notify` (`lib/ui/notify.ts`), one short pt-BR sentence in the past tense (`Dados salvos.`, `Foto removida.`, `Convite enviado por e-mail.`), with an optional second line for what happens next (`Falta enviar para aprovação.`). Success closes after 4 s; errors stay 8 s and have a close button. Never `alert()`.
- **Errors in a form:** the message goes next to each field (`FieldError`), the toast only says `Revise os campos destacados.` (or the API's message), and focus moves to the first field with an error.
- **Reportar problema:** error toasts in the panel offer it (`notify.error` does it; the form opens with the error text). Pass `{ report: false }` for field validation errors, where the user only has to fix the form.
- **Errors inside a dialog** (e.g. the photo manager) stay inside the dialog, where the user is looking.
- **Destructive or hard-to-undo actions** (remover, excluir, despublicar, tirar do ar, sair da equipe, suspender) ask first with `useConfirm()` (`components/ui/use-confirm.tsx`), never `window.confirm`: title as a question (`Remover esta foto?`), one line of consequence, the confirm button repeats the verb (`Remover foto`, red), focus starts on `Cancelar`.
- **First load of a panel:** `<PanelSkeleton>` (`components/ui/panel-skeleton.tsx`) with the page's shape, not a `Carregando…` line. Inside a card that loads later: `LoadingBlock` or a short `Carregando…` text.
- **Copy feedback** (`Link copiado!`) stays next to the button in an `aria-live` region; no toast.
- One toaster for the app (`components/ui/app-toaster.tsx`, root layout). `hooks/use-toast` is legacy and forwards to it; new code calls `notify`.

---

## Anti-patterns (NEVER do these)

1. ❌ Gradient text (`bg-clip-text text-transparent bg-gradient-to-r`)
2. ❌ Floating decorative shapes (circles, squares, blobs)
3. ❌ `blur-3xl` decorative elements
4. ❌ Pink-to-yellow gradients
5. ❌ Avatar circles with gradient backgrounds or initials standing in for a real person
6. ❌ Oversized hero sections (landing hero follows the size above; other pages `text-3xl md:text-4xl` max)
7. ❌ "Junte-se a milhares" or fake social proof
8. ❌ Generic AI copy ("transforme", "revolucione", "potencialize", "otimize")
9. ❌ More than 2 font weights visible at once in a section
10. ❌ Shadows larger than `shadow-sm` (exception: hero paper sheets)
11. ❌ Stats strips with hardcoded numbers, icon-in-a-square feature cards, small eyebrow label above every section
12. ❌ Placeholder content shown to users (hide upcoming items instead of showing "Em breve" cards)

---

## Voice & Copy

- Language: Brazilian Portuguese (pt-BR)
- Tone: Professional but warm. Direct. No fluff.
- Target: Speech therapists (fonoaudiólogos) who work with kids
- Never mention AI to end users
- Never use fake testimonials or inflated numbers; quotes must be the person's own words
- CTAs should be specific: "Ver planos", "Criar conta e baixar grátis", not "Saiba mais"

---

## File naming
- Components: PascalCase (`ActivityReviewPanel.tsx`)
- Pages: lowercase with hyphens (Next.js convention)
- Utilities: camelCase (`generateContent.ts`)
