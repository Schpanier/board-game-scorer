import {
  computeSkullKingScore,
  skullKingCardsDealt,
  skullKingComputeRoundScores,
  skullKingDealerIndex,
  skullKingExpectedTricks,
  skullKingRoundConfig,
  skullKingTotalRounds,
  skullKingValidateRoundInput,
} from './skull-king-rules';

describe('skullKingTotalRounds', () => {
  it('is always 10, regardless of player count', () => {
    expect(skullKingTotalRounds()).toBe(10);
  });
});

describe('skullKingCardsDealt', () => {
  it('equals the round number', () => {
    expect(skullKingCardsDealt(1)).toBe(1);
    expect(skullKingCardsDealt(10)).toBe(10);
  });
});

describe('skullKingDealerIndex', () => {
  it('rotates by one seat each round and wraps around', () => {
    const playerCount = 4;
    expect(skullKingDealerIndex(1, playerCount)).toBe(0);
    expect(skullKingDealerIndex(2, playerCount)).toBe(1);
    expect(skullKingDealerIndex(4, playerCount)).toBe(3);
    expect(skullKingDealerIndex(5, playerCount)).toBe(0);
  });
});

describe('skullKingRoundConfig', () => {
  it('bundles dealerRoleIndex and cardsDealt', () => {
    expect(skullKingRoundConfig(3, 4)).toEqual({ dealerRoleIndex: 2, cardsDealt: 3 });
  });
});

describe('computeSkullKingScore', () => {
  it('rewards a bid of 0 with 0 tricks won with 10 points per card dealt', () => {
    expect(computeSkullKingScore(0, 0, 7)).toBe(70);
  });

  it('penalizes a bid of 0 with any trick won with -10 points per card dealt', () => {
    expect(computeSkullKingScore(0, 1, 7)).toBe(-70);
    expect(computeSkullKingScore(0, 4, 7)).toBe(-70);
  });

  it('rewards an exact positive bid with 20 points per trick bid', () => {
    expect(computeSkullKingScore(3, 3, 7)).toBe(60);
  });

  it('penalizes a missed positive bid with -10 points per trick of difference', () => {
    expect(computeSkullKingScore(2, 5, 7)).toBe(-30);
    expect(computeSkullKingScore(5, 2, 7)).toBe(-30);
  });

  it('always adds bonus points on top, hit or miss', () => {
    expect(computeSkullKingScore(3, 3, 7, 40)).toBe(100);
    expect(computeSkullKingScore(2, 5, 7, 20)).toBe(-10);
    expect(computeSkullKingScore(0, 0, 7, 10)).toBe(80);
    expect(computeSkullKingScore(0, 2, 7, 30)).toBe(-40);
  });
});

describe('skullKingComputeRoundScores', () => {
  it("maps each player's bid/actual/bonus triple through computeSkullKingScore", () => {
    const scores = skullKingComputeRoundScores(
      { bids: [2, 0, 1], actual: [2, 1, 1], bonuses: [0, 0, 10] },
      { players: ['Alice', 'Bob', 'Cid'], roundNumber: 3 },
    );
    expect(scores).toEqual([40, -30, 30]);
  });
});

describe('skullKingValidateRoundInput', () => {
  const ctx = { players: ['Alice', 'Bob', 'Cid', 'Dan'], roundNumber: 3 };

  it('returns null while bids are still partially entered', () => {
    expect(skullKingValidateRoundInput({ bids: [1, 2] }, ctx)).toBeNull();
  });

  it('places no restriction on a completed bid set (unlike Wizard)', () => {
    // total bids (3) equals cardsDealt (3) -- fine for Skull King, no dealer's-bid rule
    expect(skullKingValidateRoundInput({ bids: [1, 1, 1, 0] }, ctx)).toBeNull();
  });

  it('rejects a completed actual-tricks set that does not sum to cards dealt', () => {
    const error = skullKingValidateRoundInput({ actual: [1, 1, 1, 2] }, ctx);
    expect(error).toContain('doit être égal');
  });

  it('accepts a completed actual-tricks set that sums to cards dealt', () => {
    expect(skullKingValidateRoundInput({ actual: [1, 1, 1, 0] }, ctx)).toBeNull();
  });
});

describe('skullKingExpectedTricks', () => {
  it('equals the cards dealt when the Kraken was not played', () => {
    expect(skullKingExpectedTricks(5)).toBe(5);
    expect(skullKingExpectedTricks(5, false)).toBe(5);
  });

  it('is one fewer than the cards dealt when the Kraken was played', () => {
    expect(skullKingExpectedTricks(5, true)).toBe(4);
  });
});

describe('skullKingValidateRoundInput with the Kraken', () => {
  const ctx = { players: ['Alice', 'Bob', 'Cid'], roundNumber: 3 };

  it('without the Kraken, requires the tricks total to equal cards dealt', () => {
    expect(skullKingValidateRoundInput({ actual: [1, 1, 1] }, ctx)).toBeNull();
    const error = skullKingValidateRoundInput({ actual: [1, 1, 0] }, ctx);
    expect(error).toContain('nombre de cartes distribuées (3)');
    expect(error).not.toContain('Kraken');
  });

  it('with the Kraken, requires the tricks total to equal cards dealt minus one', () => {
    expect(skullKingValidateRoundInput({ actual: [1, 1, 0], krakenPlayed: true }, ctx)).toBeNull();
    const error = skullKingValidateRoundInput({ actual: [1, 1, 1], krakenPlayed: true }, ctx);
    expect(error).toContain('Kraken');
    expect(error).toContain('(2)');
  });

  it('accepts a zero total in round 1 with the Kraken (the only trick is discarded)', () => {
    const round1 = { players: ['Alice', 'Bob', 'Cid'], roundNumber: 1 };
    expect(
      skullKingValidateRoundInput({ actual: [0, 0, 0], krakenPlayed: true }, round1),
    ).toBeNull();
  });

  it('treats an absent krakenPlayed flag exactly like false', () => {
    expect(skullKingValidateRoundInput({ actual: [1, 1, 0] }, ctx)).toEqual(
      skullKingValidateRoundInput({ actual: [1, 1, 0], krakenPlayed: false }, ctx),
    );
    expect(skullKingValidateRoundInput({ actual: [1, 1, 1] }, ctx)).toEqual(
      skullKingValidateRoundInput({ actual: [1, 1, 1], krakenPlayed: false }, ctx),
    );
  });

  it('does not change the scores computed for the same bids and actual tricks', () => {
    const bids = [1, 1, 0];
    const actual = [1, 0, 1];
    const bonuses = [0, 0, 0];
    const withoutFlag = skullKingComputeRoundScores({ bids, actual, bonuses }, ctx);
    const withKraken = skullKingComputeRoundScores(
      { bids, actual, bonuses, krakenPlayed: true },
      ctx,
    );
    expect(withKraken).toEqual(withoutFlag);
    expect(withKraken).toEqual([20, -10, -30]);
  });
});
