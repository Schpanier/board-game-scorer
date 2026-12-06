import { RoundConfig, RoundContext } from '../../core/game-definition';

const TOTAL_ROUNDS = 10;

export interface SkullKingRoundData {
  bids: number[];
  actual: number[];
  /** Manually-entered bonus points (14s kept at round end, captured Pirates/Mermaids/Skull
   *  King) — the app doesn't simulate card play, so these mirror the paper score sheet's
   *  bonus column (F), filled in by the players themselves. Always >= 0. */
  bonuses: number[];
  /** True when the Kraken was played this round: its trick is discarded and nobody wins
   *  it, so the tricks-won total is cardsDealt - 1. Optional so sessions saved before this
   *  field existed still load (absent = false). Doesn't affect scoring. */
  krakenPlayed?: boolean;
}

export const SKULL_KING_PHASES = ['bidding', 'results'] as const;

export function skullKingTotalRounds(): number {
  return TOTAL_ROUNDS;
}

export function skullKingCardsDealt(roundNumber: number): number {
  return roundNumber;
}

/** Number of tricks players must collectively win this round. With the Kraken played, its
 *  trick is discarded (nobody wins it), so one fewer trick is won than cards were dealt. */
export function skullKingExpectedTricks(cardsDealt: number, krakenPlayed = false): number {
  return krakenPlayed ? cardsDealt - 1 : cardsDealt;
}

export function skullKingDealerIndex(roundNumber: number, playerCount: number): number {
  return (roundNumber - 1) % playerCount;
}

export function skullKingRoundConfig(roundNumber: number, playerCount: number): RoundConfig {
  return {
    dealerRoleIndex: skullKingDealerIndex(roundNumber, playerCount),
    cardsDealt: skullKingCardsDealt(roundNumber),
  };
}

/** Classic Skull King scoring:
 *  - Bid 0, 0 tricks won: +10 points per card dealt this round.
 *  - Bid 0, 1+ tricks won: -10 points per card dealt this round.
 *  - Bid > 0, matched exactly: +20 points per trick bid.
 *  - Bid > 0, missed: -10 points per trick of difference.
 *  Bonus points (14s, captured Pirates/Mermaids/Skull King) are awarded independently of
 *  whether the bid was hit, so they're always added on top. */
export function computeSkullKingScore(
  bid: number,
  actual: number,
  cardsDealt: number,
  bonus = 0,
): number {
  const base =
    bid === 0
      ? actual === 0
        ? 10 * cardsDealt
        : -10 * cardsDealt
      : bid === actual
        ? 20 * bid
        : -10 * Math.abs(bid - actual);
  return base + bonus;
}

export function skullKingComputeRoundScores(data: SkullKingRoundData, ctx: RoundContext): number[] {
  const cardsDealt = skullKingCardsDealt(ctx.roundNumber);
  return ctx.players.map((_, i) =>
    computeSkullKingScore(data.bids[i], data.actual[i], cardsDealt, data.bonuses[i] ?? 0),
  );
}

/** Validates whichever phase's data is fully present. Unlike Wizard, Skull King places no
 *  restriction on the bids themselves (no dealer's-bid rule) — only the tricks-won total
 *  for a completed round must equal the expected total: the number of cards dealt, or one
 *  fewer when the Kraken was played (its discarded trick is won by nobody). Returns null (no
 *  error) while a phase's data is still partially entered, or once it's fully entered and valid. */
export function skullKingValidateRoundInput(
  data: Partial<SkullKingRoundData>,
  ctx: RoundContext,
): string | null {
  const playerCount = ctx.players.length;
  const cardsDealt = skullKingCardsDealt(ctx.roundNumber);
  const krakenPlayed = data.krakenPlayed ?? false;
  const expected = skullKingExpectedTricks(cardsDealt, krakenPlayed);

  if (data.actual && data.actual.length === playerCount) {
    const sum = data.actual.reduce((a, b) => a + b, 0);
    if (sum !== expected) {
      return krakenPlayed
        ? `Le total des plis remportés (${sum}) doit être égal au nombre de cartes distribuées moins le pli défaussé par le Kraken (${expected}).`
        : `Le total des plis remportés (${sum}) doit être égal au nombre de cartes distribuées (${cardsDealt}).`;
    }
  }

  return null;
}
