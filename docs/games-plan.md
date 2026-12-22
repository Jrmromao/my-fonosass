# Games: plan

Last updated: 2026-12-22. Status: **planning**, nothing built yet.

Status: `[ ]` open, `[~]` in progress, `[x]` done.
Owner: **Dev** = code change, **Eliane** = content or clinical decision, **João** = business or account decision.

Same rule as the other plans: each phase is committed and pushed on its own, after type-check, lint and the full Jest suite pass.

---

## Goal

Interactive games the fonoaudiólogo uses **during a session** with the child. They complement the printable library (PDFs) and give subscribers a reason to open the app every session, not only to download.

## Principles

1. **Word bank first, games second.** Every speech game is a template over the same data: word, target phoneme, position, image, audio. With the data in the database, each new game is mostly UI. (The old balloon game hard-coded its content; see "Existing code".)
2. **The therapist judges, not the app.** No speech recognition: it is unreliable for children's misarticulations. The game shows and plays the word; the fono taps **Acertou** / **Tentar de novo**. Clinically honest and much simpler.
3. **Built for the session:**
   - The child doesn't need to read.
   - Large touch targets.
   - Sound with a mute button.
   - `prefers-reduced-motion` respected.
   - Works on a tablet in the clinic and over screen share (teleconsulta).
4. **No child data.** Players are children. Don't store anything that identifies a child. Anonymous session counts are fine. Per-patient progress is patient data (LGPD) and needs its own design before it is built.
5. **Plain React.** CSS and framer-motion (already installed) are enough. No game engine.

## Open questions (answer before Phase 1)

- [ ] **João / Eliane:** who plays and where? Clinic tablet, teleconsulta, home practice with parents, or all three. This decides the first templates and whether a "parent mode" exists.
- [ ] **Eliane:** do word lists, images and audio exist? If yes, in what format? If not, which phonemes to start with?
- [ ] **Eliane:** audio. Should a fono record every word (recommended for exact phoneme modelling), or is TTS acceptable for some cases?
- [ ] **João:** access. Proposal: 1 game free (signed in), all games in Pro.
- [ ] **Dev:** rebuild the balloon game on the word bank, or keep it only as visual reference? Recommendation: rebuild.

## Word bank

The canonical requirements and data model live in
[`docs/specs/word-bank-curation/`](./specs/word-bank-curation/requirements.md).
This plan does not redefine them.

- **v1 (curation):** `BankWord` with word, phoneme, position, syllables,
  themes, vetted, author/reviewer and timestamps; `BankPhoneme` for the
  phoneme list. The activity generator keeps reading
  `lib/activities/wordBank.ts` until the curation UI is stable.
- **v2 (games):** after v1 is shipped, extend with image/audio keys and
  `MinimalPair` referencing `BankWord`. Only then switch
  `getBankWords`/`getDistractors` to the database.

Admin: the "Palavras" tab in Administração follows
`docs/specs/word-bank-curation/tasks.md` and reuses the upload/review patterns
of activities.

## Game templates (candidates)

| Template | Uses | Notes |
|---|---|---|
| **Pares mínimos** | `MinimalPair` | Two pictures; the fono says one, the child points. Fits the library's surdo/sonoro groups. |
| **Memória** | words of one phoneme | Match pairs of cards; the child names each card. |
| **Roleta** | words of one phoneme | Spin, the word comes up, the child says it. |
| **Trilha** | words of one phoneme | Board game with a die; each square is a target word. |
| **Estourar balões** | words of one phoneme | Rebuild of the existing balloon game. |

Common shell for all games:
- Choose the phoneme, position and number of rounds.
- Full-screen play view.
- Therapist controls: Acertou / Tentar de novo, next, pause, mute.
- End-of-session summary (e.g. 14 of 20 correct), shown and not saved.

## Phases

### Phase 0: decisions
- [ ] Answer the open questions above (**João / Eliane**)
- [ ] Choose the first phonemes and about 20 words for each (**Eliane**)

### Phase 1: word bank
- [ ] Execute T0–T17 from
  [`docs/specs/word-bank-curation/tasks.md`](./specs/word-bank-curation/tasks.md)
  (**Dev**)
- [ ] Validate the curated bank with Eliane before switching the generator
  (**Eliane**)
- [ ] Add image/audio keys and `MinimalPair` only after v1 is shipped
  (**Dev**, v2)

### Phase 2: game shell and first 2 games
- [ ] Route `/painel/jogos` and a game picker (**Dev**)
- [ ] Shared shell: setup, full-screen play, therapist controls, summary, mute, reduced motion (**Dev**)
- [ ] **Pares mínimos** (**Dev**)
- [ ] **Memória** (**Dev**)
- [ ] Access rule in `lib/access.ts`: 1 free game, the rest Pro (**Dev**)
- [ ] Clinical review of both games with real sessions (**Eliane**)

### Phase 3: more games
- [ ] **Roleta**, **Trilha**, **Estourar balões** (rebuild) (**Dev**)
- [ ] Remove the old balloon code (`components/Balloon/*`, `components/Balloon.tsx`, `RemoteControl.tsx`) (**Dev**)

### Later (not planned yet)
- Home practice / parent mode
- Per-patient progress (needs an LGPD design first)
- Offline use (PWA)

## Success measures

Decide the targets before launch (**João**):
- Share of active subscribers who start a game each week
- Sessions per game, and average rounds per session
- Upgrade rate from the free game to Pro

## Existing code

- `components/Balloon/*` and `components/Balloon.tsx` hold "Estourar Fonemas", a canvas balloon game (about 4,000 lines). Its content is hard-coded in `components/Balloon/constants.ts`. No page renders it since `/dashboard/games` became the library (`/painel/biblioteca`).
- `components/dialogs/phonemeDialog.tsx` and `components/Toolbar/EducationalToolbar.tsx` import from it.
- Keep it as reference until Phase 3 replaces it, then delete it.
