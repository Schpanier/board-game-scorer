import { TestBed } from '@angular/core/testing';
import { GameSession } from '../../core/game-session';
import { GAME_STATE_STORE, GameStateStore } from '../../core/game-state-store';
import { WizardStateService } from './wizard-state.service';
import { WizardRoundData } from './wizard-rules';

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

describe('WizardStateService', () => {
  let store: FakeGameStateStore;
  let service: WizardStateService;

  beforeEach(() => {
    store = new FakeGameStateStore();
    TestBed.configureTestingModule({
      providers: [WizardStateService, { provide: GAME_STATE_STORE, useValue: store }],
    });
    service = TestBed.inject(WizardStateService);
  });

  it('has no session initially', () => {
    expect(service.session()).toBeNull();
  });

  it('startGame creates a session sized for the player count', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    expect(service.totalRounds()).toBe(15); // floor(60/4)
    expect(service.currentRound()).toBe(1);
    expect(service.phase()).toBe('bidding');
    expect(service.isFinished()).toBe(false);
    expect(store.load('wizard')).not.toBeNull();
  });

  it('confirmBids rejects a bid set that triggers the dealer restriction and stays in bidding', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    // round 1, dealer is seat 0 (Alice); total bids of 1 == cardsDealt(1)
    const error = service.confirmBids([1, 0, 0, 0]);
    expect(error).toContain('Alice');
    expect(service.phase()).toBe('bidding');
  });

  it('confirmBids accepts a valid bid set and advances to results', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    const error = service.confirmBids([0, 0, 0, 0]);
    expect(error).toBeNull();
    expect(service.phase()).toBe('results');
    expect(service.pendingBids()).toEqual([0, 0, 0, 0]);
  });

  it('confirmResults rejects a tricks total that does not match cards dealt', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    service.confirmBids([0, 0, 0, 0]);
    // cardsDealt for round 1 is 1, but these sum to 2
    const error = service.confirmResults([1, 1, 0, 0]);
    expect(error).toContain('doit être égal');
    expect(service.phase()).toBe('results');
    expect(service.rounds().length).toBe(0);
  });

  it('confirmResults commits the round, computes scores, and advances the round/phase', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    // round 1, cardsDealt = 1: bids all 0 (sum 0, doesn't trigger the dealer restriction)
    service.confirmBids([0, 0, 0, 0]);
    // Dan wins the only trick, everyone else's bid of 0 is correct
    const error = service.confirmResults([0, 0, 0, 1]);
    expect(error).toBeNull();
    expect(service.currentRound()).toBe(2);
    expect(service.phase()).toBe('bidding');
    expect(service.rounds().length).toBe(1);
    expect(service.rounds()[0].scores).toEqual([20, 20, 20, -10]);
    expect(service.totals()).toEqual([20, 20, 20, -10]);
  });

  it('isFinished becomes true once currentRound exceeds totalRounds', () => {
    service.startGame(['Alice', 'Bob', 'Cid']); // totalRounds = floor(60/3) = 20
    for (let round = 1; round <= 20; round++) {
      // bids sum to 0 (never triggers the dealer restriction); Alice wins every trick
      // dealt that round, so actual sums to cardsDealt (= round number) each time.
      service.confirmBids([0, 0, 0]);
      service.confirmResults([round, 0, 0]);
    }
    expect(service.currentRound()).toBe(21);
    expect(service.isFinished()).toBe(true);
  });

  it('ranking reflects cumulative totals across rounds, sorted descending', () => {
    service.startGame(['Alice', 'Bob']);
    // round 1 (cardsDealt 1): Alice bids 0 but wins the trick (miss); Bob bids 0 and wins none (match)
    service.confirmBids([0, 0]);
    service.confirmResults([1, 0]);
    // round 2 (cardsDealt 2): same pattern, Alice keeps missing, Bob keeps matching
    service.confirmBids([0, 0]);
    service.confirmResults([2, 0]);

    expect(service.totals()).toEqual([-30, 40]); // Alice: -10 + -20; Bob: 20 + 20
    expect(service.ranking()).toEqual([
      { index: 1, total: 40, rank: 1 },
      { index: 0, total: -30, rank: 2 },
    ]);
  });

  it('endGameEarly does nothing when there is no session yet', () => {
    expect(() => service.endGameEarly()).not.toThrow();
    expect(service.session()).toBeNull();
  });

  it('endGameEarly marks the game finished from a partial set of rounds, keeping them', () => {
    service.startGame(['Alice', 'Bob', 'Cid']); // totalRounds = floor(60/3) = 20
    service.confirmBids([0, 0, 0]);
    service.confirmResults([1, 0, 0]); // round 1 committed
    expect(service.isFinished()).toBe(false);

    service.endGameEarly();

    expect(service.isFinished()).toBe(true);
    expect(service.rounds().length).toBe(1);
    expect(service.totals()).toEqual([-10, 20, 20]);
    expect(store.load<WizardRoundData>('wizard')?.currentRound).toBe(21);
  });

  it('newGame clears both the in-memory session and the store', () => {
    service.startGame(['Alice', 'Bob', 'Cid']);
    service.newGame();
    expect(service.session()).toBeNull();
    expect(store.load('wizard')).toBeNull();
  });

  it('updateRoundData does nothing when the session has no session yet', () => {
    expect(service.updateRoundData(1, [0], [0])).toBeNull();
  });

  it('updateRoundData rejects a bid set that triggers the dealer restriction, leaving the round unchanged', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    service.confirmBids([0, 0, 0, 0]);
    service.confirmResults([0, 0, 0, 1]); // round 1 committed, scores [20,20,20,-10]

    // round 1, dealer is seat 0 (Alice); total bids of 1 == cardsDealt(1)
    const error = service.updateRoundData(1, [1, 0, 0, 0], [0, 0, 0, 1]);
    expect(error).toContain('Alice');
    expect(service.rounds()[0].data.bids).toEqual([0, 0, 0, 0]);
    expect(service.rounds()[0].scores).toEqual([20, 20, 20, -10]);
  });

  it('updateRoundData rejects a tricks total that does not match cards dealt', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    service.confirmBids([0, 0, 0, 0]);
    service.confirmResults([0, 0, 0, 1]);

    const error = service.updateRoundData(1, [0, 0, 0, 0], [1, 1, 0, 0]); // sums to 2, cardsDealt is 1
    expect(error).toContain('doit être égal');
    expect(service.rounds()[0].data.actual).toEqual([0, 0, 0, 1]);
  });

  it('updateRoundData corrects a past round in place, recomputing its scores and the cumulative totals', () => {
    service.startGame(['Alice', 'Bob', 'Cid', 'Dan']);
    service.confirmBids([0, 0, 0, 0]);
    service.confirmResults([0, 0, 0, 1]); // round 1: Dan wins, scores [20,20,20,-10]
    service.confirmBids([0, 0, 0, 0]);
    service.confirmResults([0, 0, 2, 0]); // round 2 (cardsDealt 2): Cid wins both tricks (bid 0, mismatch)

    // Fix round 1: it was actually Alice who won the trick, not Dan.
    const error = service.updateRoundData(1, [0, 0, 0, 0], [1, 0, 0, 0]);
    expect(error).toBeNull();
    expect(service.rounds()[0].data).toEqual({ bids: [0, 0, 0, 0], actual: [1, 0, 0, 0] });
    expect(service.rounds()[0].scores).toEqual([-10, 20, 20, 20]);
    // round 2 untouched, and currentRound/phase unaffected by editing history
    expect(service.rounds()[1].scores).toEqual([20, 20, -20, 20]);
    expect(service.currentRound()).toBe(3);
    expect(service.totals()).toEqual([10, 40, 0, 40]);
  });
});
