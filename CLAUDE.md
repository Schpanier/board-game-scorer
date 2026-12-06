# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A multi-game score-tracking web app, built with **Angular** (standalone components + signals, no
NgModules, no NgRx). **Wizard** (3–6 players) is the first game and **Skull King** (2–8 players)
the second; the architecture is designed so each new game is one manifest entry + one new lazy
route, with zero changes to other games' files. No backend yet — everything persists to
`localStorage`, behind an abstraction so a backend can be swapped in later without a rewrite.

The Angular workspace lives in `web/` (not the repo root), so a future Spring Boot `api/` module can
be added later as a root-level sibling with zero directory churn. The legacy vanilla-JS single-game
version of this app has been decommissioned; there is no `index.html`/`css`/`js` at the repo root
anymore.

Deployed to GitHub Pages on every push to `main` (`.github/workflows/deploy.yml`):
https://schpanier.github.io/board-game-scorer/

## Running it

```
cd web
npm install
npm start          # ng serve, dev server with live reload
npm run build       # production build (ng build)
npm test             # unit/component tests — Vitest via the Angular CLI's test builder
npm run e2e          # end-to-end tests — Playwright, starts its own ng serve on a dedicated port
```

## Architecture

### Core abstraction (`web/src/app/core/`)

Two levels, so generic session mechanics stay separate from game-specific rules:

- `game-definition.ts` — `GameMeta` (id, displayName, icon, min/max players — cheap, eagerly
  imported) and `GameDefinition<TRoundData>` (full rules: `totalRounds()`, `roundConfig()`,
  `phases[]`, `computeRoundScores()`, optional `validateRoundInput()`, `ui.phaseComponents` — only
  ever imported from within that game's own lazy-loaded route chunk).
- `game-manifest.ts` — eager `GAME_MANIFEST: GameMeta[]` powering the game-select tile grid at `/`.
- `game-session.ts` — `GameSession<TRoundData>` / `RoundRecord<T>`, the generic in-progress-game
  shape every game persists (players, totalRounds, currentRound, phaseIndex, pendingPhaseData,
  completed rounds with `scores: number[]`).
- `game-state-store.ts` / `local-storage-game-state-store.ts` — `GameStateStore` DI-token
  abstraction with a `LocalStorageGameStateStore` implementation, namespaced per game
  (`scoreboard:<gameId>:session`), with structural validation on load so a corrupt/partial blob is
  treated as "no session" instead of crashing renders. Swapping in a future `HttpGameStateStore` is
  a one-line provider change in `app.config.ts`.
- `ranking.ts` — `cumulativeTotals()` / `rankPlayers()`, pure functions over `scores: number[]`,
  reusable by every game (ties share a rank).
- `setup-draft.ts` — a separate, lighter `scoreboard:<gameId>:setup-draft` key so the setup screen
  survives a reload mid-typing, without polluting the committed session key.
- `page-meta.service.ts` — `PageMetaService`: `setForGame(meta)` sets the browser tab title to
  `"<Game> - Compteur de points"` and swaps the favicon to that game's `icon` emoji (as an inline
  SVG data URI); `reset()` restores the neutral app-wide default. Each game's page component calls
  `setForGame` in its constructor; `GameSelectComponent` calls `reset()`.

### Routing (`app.routes.ts`)

`/` → `GameSelectComponent` (tile grid from `GAME_MANIFEST`). Each game is lazy-loaded at
`/games/:id` via `loadChildren`. `games/fixture` is a dev-only, non-real game proving the engine
wiring end to end (not listed in `GAME_MANIFEST`, still reachable directly, still covered by tests)
— don't remove it when adding a new game; it's a regression check on the abstraction itself.

### Shared components (`web/src/app/shared/`)

- `player-setup/PlayerSetupComponent` — count stepper + name inputs + duplicate-name validation +
  setup-draft persistence, parameterized by a game's min/max player count. Reusable across all
  games.
- `confirm-dialog/ConfirmDialogComponent` — destructive-action confirmation (backdrop, Escape to
  cancel). Use this for anything that discards game state; don't reach for the native `confirm()`.

### Wizard (`web/src/app/games/wizard/`)

- `wizard-rules.ts` — pure, DOM-free functions: `wizardTotalRounds` (`floor(60/n)`),
  `wizardCardsDealt` (= round number), `computeWizardScore` (`20 + 10×actual` if the bid matched,
  else `-10×|bid-actual|`), `wizardDealerIndex`/`wizardBiddingOrder` (bidding starts left of the
  dealer and wraps back around, so the dealer always bids last), and
  `wizardValidateRoundInput` (tricks-won total must equal cards dealt; the dealer's bid cannot make
  the bid total equal cards dealt).
- `wizard-state.service.ts` — `WizardStateService` owns the `GameSession<WizardRoundData>` end to
  end: creation, `confirmBids`/`confirmResults` (validate then advance phase/round), persistence,
  `updateRoundData()` (re-validates and recomputes a single past round in place, scoped to that
  one round — not arbitrary history editing), `endGameEarly()` (fast-forwards `currentRound` past
  `totalRounds` so `isFinished` picks it up exactly like a naturally completed game, keeping
  whatever rounds were already played), `newGame()`.
- `wizard-page`/`wizard-play`/`wizard-end` components — setup (via the shared
  `PlayerSetupComponent`) → score-sheet → final ranking. The score table is a single table at
  all viewport widths (horizontally scrollable via `.table-wrap` on narrow screens, not swapped
  for stacked cards). There are no separate "Prédictions"/"Plis remportés" cards: the current
  round's bid/actual inputs live directly in the table's last row (`.current-round-row`,
  always mounted — only the actual inputs' `disabled` state toggles between the bidding/results
  phases), and any past round can be corrected in place by clicking its round number
  (`.round-row`, toggles into `editingRound`/`editBids`/`editActual` state in
  `WizardPlayComponent`), which calls `WizardStateService.updateRoundData()` to re-validate and
  recompute just that round's scores — cumulative totals/ranking are derived selectors, so
  editing an old round ripples through automatically. Bid/actual inputs validate live
  (out-of-range or a rule violation disables the confirm/save button and shows an `aria-live`
  message) rather than silently clamping. `wizard-play` offers two distinct end-of-game actions
  with their own confirm-dialog copy: "Terminer la partie" (calls `endGameEarly()`, keeps the
  rounds played and routes to the ranking) and "Nouvelle partie" (calls `newGame()`, abandons and
  erases). `wizard-end` shows the final ranking plus a read-only round-by-round recap
  (`WizardRoundHistoryComponent`, same bid → actual / score / running-total shape as the
  in-progress score table, no editing) for both a naturally completed game and one ended early.

When modifying scoring, round progression, or validation, `wizard-rules.ts` and
`wizard-state.service.ts` are the two files to touch — the play/end components are purely
presentational over `WizardStateService`'s signals.

### Skull King (`web/src/app/games/skull-king/`)

Mirrors Wizard's architecture and screen shape deliberately (see `skull-king-state.service.ts`'s
own header comment) — same `page`/`play`/`end`/`round-history` component split, same
editable-score-sheet UI, same two end-of-game actions — so the two games stay structurally
consistent for anyone jumping between them. The differences are all in the rules:

- `skull-king-rules.ts` — fixed `skullKingTotalRounds()` of 10 (not player-count-derived like
  Wizard's), `skullKingCardsDealt` (= round number), `skullKingDealerIndex` (rotates one seat per
  round, no bidding-order rotation the way Wizard has), and `computeSkullKingScore`: bid 0 and 0
  tricks won → `+10 × cardsDealt`, bid 0 and 1+ tricks won → `-10 × cardsDealt`, bid > 0 and
  matched → `+20 × bid`, bid > 0 and missed → `-10 × |bid - actual|` — plus a manually-entered
  `bonus` (14s kept, captured Pirates/Mermaids/Skull King) always added on top, since the app
  doesn't simulate card play. `skullKingValidateRoundInput` only checks the tricks-won total
  against cards dealt — unlike Wizard, there's no dealer's-bid restriction. The optional
  `SkullKingRoundData.krakenPlayed` flag (absent = false, so sessions saved before it existed
  still load) lowers that expected total to `cardsDealt − 1` via `skullKingExpectedTricks`,
  because the Kraken's discarded trick is won by nobody; it has no effect on scoring.
- `skull-king-state.service.ts` — `SkullKingStateService`, same shape as `WizardStateService`
  (`confirmBids`/`confirmResults`/`updateRoundData`/`endGameEarly`/`newGame`), extended to also
  carry each player's per-round `bonuses` alongside `bids`/`actual`.
- `skull-king-play` adds a third "Bonus" input alongside bid/actual in both the current-round row
  and a past round's edit state (`edit-bonus-<roundNumber>-<playerIndex>` ids), alongside the same
  `bid-`/`actual-`/`edit-bid-`/`edit-actual-` id scheme Wizard uses. The "Kraken joué" checkbox
  sets `krakenPlayed`: `#kraken-current` in the current round (results phase) and
  `#edit-kraken-<roundNumber>` when a past round is open for editing.

## Testing

- Unit/component tests (`*.spec.ts`, run via `npm test`) cover pure logic (`wizard-rules`,
  `skull-king-rules`, `ranking`, `player-name-utils`) and component/service behavior via Angular's
  `TestBed`, using a fake `GameStateStore`/`localStorage` rather than the real browser APIs.
- `web/e2e/*.spec.ts` (run via `npm run e2e`) drive a real headless Chromium browser end to end —
  full game playthroughs, the responsive score-table breakpoint, confirm-dialog flows, editing a
  past round, and asserting zero console errors. The current-round row stays mounted across the
  bidding/results phases (only its actual inputs' `disabled` state changes), so there's no
  DOM-swap to wait out; select its inputs via `input[id^="bid-"]`/`input[id^="actual-"]` (fixed
  player-column order, not bidding order) rather than a phase-scoped class. A past round's edit
  inputs use `input[id^="edit-bid-<roundNumber>-"]`/`input[id^="edit-actual-<roundNumber>-"]`.
  Skull King's Kraken checkbox is `#kraken-current` (current round) or `#edit-kraken-<roundNumber>`
  (past round being edited).
