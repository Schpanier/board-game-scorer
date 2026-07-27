import {
  computeSkullKingScore,
  skullKingCardsDealt,
  skullKingComputeRoundScores,
  skullKingDealerIndex,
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
