import { Injectable, computed, inject, signal } from '@angular/core';
import { GameSession, RoundRecord } from '../../core/game-session';
import { GAME_STATE_STORE } from '../../core/game-state-store';
import { cumulativeTotals, rankPlayers } from '../../core/ranking';
import { SKULL_KING_META } from './skull-king.meta';
import {
  SkullKingRoundData,
  skullKingCardsDealt,
  skullKingComputeRoundScores,
  skullKingDealerIndex,
  skullKingTotalRounds,
  skullKingValidateRoundInput,
} from './skull-king-rules';

/** Owns the Skull King GameSession: creation, phase advancement, and persistence. Mirrors
 *  WizardStateService's shape exactly (see wizard-state.service.ts) so the two games stay
 *  architecturally consistent, minus the dealer's-bid restriction Skull King doesn't have. */
@Injectable()
export class SkullKingStateService {
  private readonly store = inject(GAME_STATE_STORE);

  private readonly _session = signal<GameSession<SkullKingRoundData> | null>(
    this.store.load<SkullKingRoundData>(SKULL_KING_META.id),
  );

  readonly session = this._session.asReadonly();

  readonly players = computed(() => this._session()?.players ?? []);
  readonly currentRound = computed(() => this._session()?.currentRound ?? 1);
  readonly totalRounds = computed(() => this._session()?.totalRounds ?? 0);
  readonly rounds = computed(() => this._session()?.rounds ?? []);
  readonly isFinished = computed(() => {
    const s = this._session();
    return !!s && s.currentRound > s.totalRounds;
  });
  readonly phase = computed<'bidding' | 'results'>(() =>
    this._session()?.phaseIndex === 1 ? 'results' : 'bidding',
  );
  readonly cardsDealt = computed(() => skullKingCardsDealt(this.currentRound()));
  readonly dealerIndex = computed(() =>
    skullKingDealerIndex(this.currentRound(), this.players().length),
  );
  readonly pendingBids = computed(
    () => (this._session()?.pendingPhaseData as { bids: number[] } | null)?.bids ?? null,
  );
  readonly totals = computed(() => cumulativeTotals(this.rounds(), this.players().length));
  readonly ranking = computed(() => rankPlayers(this.totals()));

  startGame(players: string[]): void {
    const session: GameSession<SkullKingRoundData> = {
      gameId: SKULL_KING_META.id,
      players,
      totalRounds: skullKingTotalRounds(),
      currentRound: 1,
      phaseIndex: 0,
      pendingPhaseData: null,
      rounds: [],
    };
    this._session.set(session);
    this.store.save(SKULL_KING_META.id, session);
  }

  /** Returns an error message if the bids are rejected, otherwise advances to the results
   *  phase and returns null. */
  confirmBids(bids: number[]): string | null {
    const s = this._session();
    if (!s) {
      return null;
    }
    const error = skullKingValidateRoundInput(
      { bids },
      { players: s.players, roundNumber: s.currentRound },
    );
    if (error) {
      return error;
    }
    const next: GameSession<SkullKingRoundData> = {
      ...s,
      phaseIndex: 1,
      pendingPhaseData: { bids },
    };
    this._session.set(next);
    this.store.save(SKULL_KING_META.id, next);
    return null;
  }

  /** Returns an error message if the tricks-won total is rejected (expected total lowered by
   *  one when krakenPlayed), otherwise commits the round, advances to the next round's bidding
   *  phase, and returns null. */
  confirmResults(actual: number[], bonuses: number[], krakenPlayed = false): string | null {
    const s = this._session();
    if (!s) {
      return null;
    }
    const ctx = { players: s.players, roundNumber: s.currentRound };
    const error = skullKingValidateRoundInput({ actual, krakenPlayed }, ctx);
    if (error) {
      return error;
    }

    const bids = (s.pendingPhaseData as { bids: number[] }).bids;
    const scores = skullKingComputeRoundScores({ bids, actual, bonuses }, ctx);
    const record: RoundRecord<SkullKingRoundData> = {
      roundNumber: s.currentRound,
      dealerRoleIndex: skullKingDealerIndex(s.currentRound, s.players.length),
      data: { bids, actual, bonuses, krakenPlayed },
      scores,
    };

    const next: GameSession<SkullKingRoundData> = {
      ...s,
      rounds: [...s.rounds, record],
      currentRound: s.currentRound + 1,
      phaseIndex: 0,
      pendingPhaseData: null,
    };
    this._session.set(next);
    this.store.save(SKULL_KING_META.id, next);
    return null;
  }

  newGame(): void {
    this.store.clear(SKULL_KING_META.id);
    this._session.set(null);
  }

  /** Ends the game at the current round instead of playing out the remaining ones, keeping
   *  every round played so far — same mechanism as Wizard's endGameEarly. */
  endGameEarly(): void {
    const s = this._session();
    if (!s) {
      return;
    }
    const next: GameSession<SkullKingRoundData> = {
      ...s,
      currentRound: s.totalRounds + 1,
      phaseIndex: 0,
      pendingPhaseData: null,
    };
    this._session.set(next);
    this.store.save(SKULL_KING_META.id, next);
  }

  /** Corrects a completed round's bids/actual/bonuses/krakenPlayed in place, re-validates
   *  (the tricks-won total is checked against the Kraken-adjusted expected total), recomputes
   *  that round's scores, and leaves currentRound/phaseIndex untouched. Returns an error
   *  message if rejected, otherwise null. */
  updateRoundData(
    roundNumber: number,
    bids: number[],
    actual: number[],
    bonuses: number[],
    krakenPlayed = false,
  ): string | null {
    const s = this._session();
    if (!s) {
      return null;
    }
    const ctx = { players: s.players, roundNumber };

    const bidsError = skullKingValidateRoundInput({ bids }, ctx);
    if (bidsError) {
      return bidsError;
    }
    const actualError = skullKingValidateRoundInput({ actual, krakenPlayed }, ctx);
    if (actualError) {
      return actualError;
    }

    const scores = skullKingComputeRoundScores({ bids, actual, bonuses }, ctx);
    const rounds = s.rounds.map((r) =>
      r.roundNumber === roundNumber
        ? { ...r, data: { bids, actual, bonuses, krakenPlayed }, scores }
        : r,
    );
    const next: GameSession<SkullKingRoundData> = { ...s, rounds };
    this._session.set(next);
    this.store.save(SKULL_KING_META.id, next);
    return null;
  }
}
