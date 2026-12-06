import { TestBed } from '@angular/core/testing';
import { GameSession, RoundRecord } from '../../core/game-session';
import { GAME_STATE_STORE, GameStateStore } from '../../core/game-state-store';
import { SkullKingStateService } from './skull-king-state.service';
import { SkullKingRoundData } from './skull-king-rules';

class FakeGameStateStore implements GameStateStore {
  private readonly data = new Map<string, GameSession<unknown>>();

  load<T>(gameId: string): GameSession<T> | null {
    return (this.data.get(gameId) as GameSession<T> | undefined) ?? null;
  }

  save<T>(gameId: string, session: GameSession<T>): void {
    this.data.set(gameId, session as GameSession<unknown>);
  }

  clear(gameId: string): void {
    this.data.delete(gameId);
  }
}

describe('SkullKingStateService', () => {
  let store: FakeGameStateStore;
  let service: SkullKingStateService;

  beforeEach(() => {
    store = new FakeGameStateStore();
    TestBed.configureTestingModule({
      providers: [SkullKingStateService, { provide: GAME_STATE_STORE, useValue: store }],
    });
    service = TestBed.inject(SkullKingStateService);
  });

  it('has no session initially', () => {
    expect(service.session()).toBeNull();
  });

  it('startGame creates a fixed 10-round session regardless of player count', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    expect(service.totalRounds()).toBe(10);
    expect(service.currentRound()).toBe(1);
    expect(service.phase()).toBe('bidding');
    expect(service.isFinished()).toBe(false);
    expect(store.load('skull-king')).not.toBeNull();
  });

  it('confirmBids places no restriction on the total (unlike Wizard) and advances to results', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    // round 1, cardsDealt 1: total bids of 1 would be rejected in Wizard, but not here
    const error = service.confirmBids([1, 0, 0, 0]);
    expect(error).toBeNull();
    expect(service.phase()).toBe('results');
    expect(service.pendingBids()).toEqual([1, 0, 0, 0]);
  });

  it('confirmResults rejects a tricks total that does not match cards dealt', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    service.confirmBids([0, 0, 0, 0]);
    // cardsDealt for round 1 is 1, but these sum to 2
    const error = service.confirmResults([1, 1, 0, 0], [0, 0, 0, 0]);
    expect(error).toContain('doit être égal');
    expect(service.phase()).toBe('results');
    expect(service.rounds().length).toBe(0);
  });

  it('confirmResults commits the round, computes scores including bonuses, and advances', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    // round 1, cardsDealt = 1: everyone bids 0
    service.confirmBids([0, 0, 0, 0]);
    // Dan wins the only trick, everyone else's bid of 0 is correct; Cid gets a 10-point bonus
    const error = service.confirmResults([0, 0, 0, 1], [0, 0, 10, 0]);
    expect(error).toBeNull();
    expect(service.currentRound()).toBe(2);
    expect(service.phase()).toBe('bidding');
    expect(service.rounds().length).toBe(1);
    expect(service.rounds()[0].scores).toEqual([10, 10, 20, -10]);
    expect(service.totals()).toEqual([10, 10, 20, -10]);
  });

  it('isFinished becomes true once currentRound exceeds the fixed 10 rounds', () => {
    service.startGame(['Alice', 'Bob', 'Cid']);
    for (let round = 1; round <= 10; round++) {
      service.confirmBids([0, 0, 0]);
      service.confirmResults([round, 0, 0], [0, 0, 0]);
    }
    expect(service.currentRound()).toBe(11);
    expect(service.isFinished()).toBe(true);
  });

  it('ranking reflects cumulative totals across rounds, sorted descending', () => {
    service.startGame(['Alice', 'Bob']);
    // round 1 (cardsDealt 1): Alice bids 0 but wins the trick (miss); Bob bids 0 and matches
    service.confirmBids([0, 0]);
    service.confirmResults([1, 0], [0, 0]);
    // round 2 (cardsDealt 2): same pattern
    service.confirmBids([0, 0]);
    service.confirmResults([2, 0], [0, 0]);

    expect(service.totals()).toEqual([-30, 30]); // Alice: -10 + -20; Bob: 10 + 20
    expect(service.ranking()).toEqual([
      { index: 1, total: 30, rank: 1 },
      { index: 0, total: -30, rank: 2 },
    ]);
  });

  it('endGameEarly does nothing when there is no session yet', () => {
    expect(() => service.endGameEarly()).not.toThrow();
    expect(service.session()).toBeNull();
  });

  it('endGameEarly marks the game finished from a partial set of rounds, keeping them', () => {
    service.startGame(['Alice', 'Bob', 'Cid']);
    service.confirmBids([0, 0, 0]);
    service.confirmResults([1, 0, 0], [0, 0, 0]); // round 1 committed
    expect(service.isFinished()).toBe(false);

    service.endGameEarly();

    expect(service.isFinished()).toBe(true);
    expect(service.rounds().length).toBe(1);
    expect(service.totals()).toEqual([-10, 10, 10]);
    expect(store.load<SkullKingRoundData>('skull-king')?.currentRound).toBe(11);
  });

  it('newGame clears both the in-memory session and the store', () => {
    service.startGame(['Alice', 'Bob', 'Cid']);
    service.newGame();
    expect(service.session()).toBeNull();
    expect(store.load('skull-king')).toBeNull();
  });

  it('updateRoundData does nothing when there is no session yet', () => {
    expect(service.updateRoundData(1, [0], [0], [0])).toBeNull();
  });

  it('updateRoundData rejects a tricks total that does not match cards dealt', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    service.confirmBids([0, 0, 0, 0]);
    service.confirmResults([0, 0, 0, 1], [0, 0, 0, 0]);

    const error = service.updateRoundData(1, [0, 0, 0, 0], [1, 1, 0, 0], [0, 0, 0, 0]); // sums to 2, cardsDealt is 1
    expect(error).toContain('doit être égal');
    expect(service.rounds()[0].data.actual).toEqual([0, 0, 0, 1]);
  });

  it('updateRoundData corrects a past round in place, recomputing its scores and the cumulative totals', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    service.confirmBids([0, 0, 0, 0]);
    service.confirmResults([0, 0, 0, 1], [0, 0, 0, 0]); // round 1: Dan wins, scores [10,10,10,-10]
    service.confirmBids([0, 0, 0, 0]);
    service.confirmResults([0, 0, 2, 0], [0, 0, 0, 0]); // round 2 (cardsDealt 2): Cid wins both (bid 0, mismatch)

    // Fix round 1: it was actually Alice who won the trick, and she earns a 20-point bonus.
    const error = service.updateRoundData(1, [0, 0, 0, 0], [1, 0, 0, 0], [20, 0, 0, 0]);
    expect(error).toBeNull();
    expect(service.rounds()[0].data).toEqual({
      bids: [0, 0, 0, 0],
      actual: [1, 0, 0, 0],
      bonuses: [20, 0, 0, 0],
      krakenPlayed: false,
    });
    expect(service.rounds()[0].scores).toEqual([10, 10, 10, 10]);
    // round 2 untouched, and currentRound/phase unaffected by editing history
    expect(service.rounds()[1].scores).toEqual([20, 20, -20, 20]);
    expect(service.currentRound()).toBe(3);
    expect(service.totals()).toEqual([30, 30, -10, 30]);
  });

  it('confirmResults with the Kraken accepts a tricks total of cards dealt minus one and records the flag', () => {
    service.startGame(['Alice', 'Bob', 'Cid']);
    service.confirmBids([0, 0, 0]);
    // round 1, cardsDealt = 1: with the Kraken, the only trick is discarded, so 0 tricks won
    const error = service.confirmResults([0, 0, 0], [0, 0, 0], true);
    expect(error).toBeNull();
    expect(service.rounds()[0].data.krakenPlayed).toBe(true);
    expect(service.currentRound()).toBe(2);
  });

  it('confirmResults without the Kraken rejects a tricks total of cards dealt minus one', () => {
    service.startGame(['Alice', 'Bob', 'Cid']);
    service.confirmBids([0, 0, 0]);
    const error = service.confirmResults([0, 0, 0], [0, 0, 0]);
    expect(error).toContain('doit être égal');
    expect(error).not.toContain('Kraken');
    expect(service.rounds().length).toBe(0);
  });

  it('confirmResults with the Kraken still rejects a tricks total equal to cards dealt', () => {
    service.startGame(['Alice', 'Bob', 'Cid']);
    service.confirmBids([0, 0, 0]);
    service.confirmResults([0, 0, 1], [0, 0, 0], true);
    // 1 trick won (== cards dealt) while the Kraken was played: must be rejected
    expect(service.rounds().length).toBe(0);
  });

  it('updateRoundData with the Kraken accepts cards dealt minus one, persists the flag, and recomputes scores', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    service.confirmBids([0, 0, 0, 0]);
    service.confirmResults([0, 0, 0, 1], [0, 0, 0, 0]); // round 1, no Kraken
    service.confirmBids([0, 0, 0, 0]);
    service.confirmResults([0, 0, 2, 0], [0, 0, 0, 0]); // round 2 (cardsDealt 2), no Kraken
    expect(service.rounds()[1].scores).toEqual([20, 20, -20, 20]);

    // Round 2 turns out to have had the Kraken: 2 cards dealt, 1 discarded trick, 1 won.
    const error = service.updateRoundData(2, [0, 0, 0, 0], [0, 0, 1, 0], [0, 0, 0, 0], true);
    expect(error).toBeNull();
    expect(service.rounds()[1].data.krakenPlayed).toBe(true);
    // Cid still missed his bid of 0, so the score is the same: the flag itself doesn't score.
    expect(service.rounds()[1].scores).toEqual([20, 20, -20, 20]);
    expect(service.currentRound()).toBe(3);
  });

  it('updateRoundData without the Kraken rejects a past round whose total is cards dealt minus one', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    service.confirmBids([0, 0, 0, 0]);
    service.confirmResults([0, 0, 0, 1], [0, 0, 0, 0]); // round 1, Kraken played
    service.updateRoundData(1, [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], true);

    const error = service.updateRoundData(1, [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], false);
    expect(error).toContain('doit être égal');
    expect(service.rounds()[0].data.krakenPlayed).toBe(true);
  });

  it('loads a session saved before krakenPlayed existed, and updateRoundData still works on it', () => {
    // Shape written by the app before the krakenPlayed field was introduced: no such key.
    const legacyRound: RoundRecord<SkullKingRoundData> = {
      roundNumber: 1,
      dealerRoleIndex: 0,
      data: { bids: [0, 0, 0, 0], actual: [0, 0, 0, 1], bonuses: [0, 0, 0, 0] },
      scores: [10, 10, 10, -10],
    };
    store.save('skull-king', {
      gameId: 'skull-king',
      players: ['Alice', 'Bob', 'Cid', 'Dan'],
      totalRounds: 10,
      currentRound: 2,
      phaseIndex: 0,
      pendingPhaseData: null,
      rounds: [legacyRound],
    });

    const reloaded = TestBed.runInInjectionContext(() => new SkullKingStateService());
    expect(reloaded.rounds().length).toBe(1);
    expect(reloaded.totals()).toEqual([10, 10, 10, -10]);

    const error = reloaded.updateRoundData(1, [0, 0, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0]);
    expect(error).toBeNull();
    // Alice bid 0 and now won the trick (-10); the other three bid 0 and won nothing (+10 each).
    expect(reloaded.rounds()[0].scores).toEqual([-10, 10, 10, 10]);
  });
});
