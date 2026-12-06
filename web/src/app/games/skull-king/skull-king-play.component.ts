import { Component, computed, inject, signal } from '@angular/core';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog/confirm-dialog.component';
import { cumulativeTotals } from '../../core/ranking';
import { SkullKingStateService } from './skull-king-state.service';
import { skullKingCardsDealt, skullKingValidateRoundInput } from './skull-king-rules';

@Component({
  selector: 'app-skull-king-play',
  standalone: true,
  imports: [ConfirmDialogComponent],
  templateUrl: './skull-king-play.component.html',
  styleUrl: './skull-king-play.component.css',
})
export class SkullKingPlayComponent {
  protected readonly state = inject(SkullKingStateService);

  protected readonly bidInputs = signal<number[]>(this.freshInputs());
  protected readonly actualInputs = signal<number[]>(this.freshInputs());
  protected readonly bonusInputs = signal<number[]>(this.freshInputs());
  /** Whether the Kraken was played in the round in progress (its trick is discarded). */
  protected readonly krakenInput = signal(false);
  protected readonly showNewGameConfirm = signal(false);
  protected readonly showEndGameConfirm = signal(false);

  /** Which past round's row is currently open for editing in the score table, or null if
   *  none. Only one row can be edited at a time. */
  protected readonly editingRound = signal<number | null>(null);
  protected readonly editBids = signal<number[]>([]);
  protected readonly editActual = signal<number[]>([]);
  protected readonly editBonuses = signal<number[]>([]);
  protected readonly editKraken = signal(false);

  protected readonly playerIndices = computed(() => this.state.players().map((_, i) => i));

  protected readonly bidsError = computed(() =>
    validateBidOrActual(this.bidInputs(), this.state.cardsDealt(), 'prédiction', (values) =>
      skullKingValidateRoundInput(
        { bids: values },
        { players: this.state.players(), roundNumber: this.state.currentRound() },
      ),
    ),
  );

  protected readonly actualsError = computed(() => {
    const actualError = validateBidOrActual(
      this.actualInputs(),
      this.state.cardsDealt(),
      'nombre de plis remportés',
      (values) =>
        skullKingValidateRoundInput(
          { actual: values, krakenPlayed: this.krakenInput() },
          { players: this.state.players(), roundNumber: this.state.currentRound() },
        ),
    );
    return actualError ?? validateBonuses(this.bonusInputs());
  });

  protected readonly roundsWithTotals = computed(() => {
    const rounds = this.state.rounds();
    const playerCount = this.state.players().length;
    return rounds.map((round, i) => ({
      round,
      totals: cumulativeTotals(rounds.slice(0, i + 1), playerCount),
    }));
  });

  protected readonly editError = computed(() => {
    const roundNumber = this.editingRound();
    if (roundNumber === null) {
      return null;
    }
    const cardsDealt = skullKingCardsDealt(roundNumber);
    const ctx = { players: this.state.players(), roundNumber };
    return (
      validateBidOrActual(this.editBids(), cardsDealt, 'prédiction', (values) =>
        skullKingValidateRoundInput({ bids: values }, ctx),
      ) ??
      validateBidOrActual(this.editActual(), cardsDealt, 'nombre de plis remportés', (values) =>
        skullKingValidateRoundInput({ actual: values, krakenPlayed: this.editKraken() }, ctx),
      ) ??
      validateBonuses(this.editBonuses())
    );
  });

  protected updateBid(playerIndex: number, value: string): void {
    const next = [...this.bidInputs()];
    next[playerIndex] = Number(value);
    this.bidInputs.set(next);
  }

  protected updateActual(playerIndex: number, value: string): void {
    const next = [...this.actualInputs()];
    next[playerIndex] = Number(value);
    this.actualInputs.set(next);
  }

  protected updateBonus(playerIndex: number, value: string): void {
    const next = [...this.bonusInputs()];
    next[playerIndex] = Number(value);
    this.bonusInputs.set(next);
  }

  protected confirmBids(): void {
    if (this.bidsError()) {
      return;
    }
    const error = this.state.confirmBids(this.bidInputs());
    if (!error) {
      this.actualInputs.set(this.freshInputs());
      this.bonusInputs.set(this.freshInputs());
      this.krakenInput.set(false);
    }
  }

  protected confirmResults(): void {
    if (this.actualsError()) {
      return;
    }
    const error = this.state.confirmResults(
      this.actualInputs(),
      this.bonusInputs(),
      this.krakenInput(),
    );
    if (!error) {
      this.bidInputs.set(this.freshInputs());
      this.krakenInput.set(false);
    }
  }

  protected toggleKraken(checked: boolean): void {
    this.krakenInput.set(checked);
  }

  protected startEdit(roundNumber: number): void {
    const round = this.state.rounds().find((r) => r.roundNumber === roundNumber);
    if (!round) {
      return;
    }
    this.editBids.set([...round.data.bids]);
    this.editActual.set([...round.data.actual]);
    this.editBonuses.set([...round.data.bonuses]);
    this.editKraken.set(round.data.krakenPlayed ?? false);
    this.editingRound.set(roundNumber);
  }

  protected toggleEditKraken(checked: boolean): void {
    this.editKraken.set(checked);
  }

  protected updateEditBid(playerIndex: number, value: string): void {
    const next = [...this.editBids()];
    next[playerIndex] = Number(value);
    this.editBids.set(next);
  }

  protected updateEditActual(playerIndex: number, value: string): void {
    const next = [...this.editActual()];
    next[playerIndex] = Number(value);
    this.editActual.set(next);
  }

  protected updateEditBonus(playerIndex: number, value: string): void {
    const next = [...this.editBonuses()];
    next[playerIndex] = Number(value);
    this.editBonuses.set(next);
  }

  protected saveEdit(): void {
    const roundNumber = this.editingRound();
    if (roundNumber === null || this.editError()) {
      return;
    }
    const error = this.state.updateRoundData(
      roundNumber,
      this.editBids(),
      this.editActual(),
      this.editBonuses(),
      this.editKraken(),
    );
    if (!error) {
      this.editingRound.set(null);
    }
  }

  protected cancelEdit(): void {
    this.editingRound.set(null);
  }

  protected requestNewGame(): void {
    this.showNewGameConfirm.set(true);
  }

  protected confirmNewGame(): void {
    this.showNewGameConfirm.set(false);
    this.state.newGame();
  }

  protected cancelNewGame(): void {
    this.showNewGameConfirm.set(false);
  }

  protected requestEndGame(): void {
    this.showEndGameConfirm.set(true);
  }

  protected confirmEndGame(): void {
    this.showEndGameConfirm.set(false);
    this.state.endGameEarly();
  }

  protected cancelEndGame(): void {
    this.showEndGameConfirm.set(false);
  }

  private freshInputs(): number[] {
    return new Array(this.state.players().length).fill(0);
  }
}

function validateBidOrActual(
  values: number[],
  cardsDealt: number,
  label: string,
  ruleCheck: (values: number[]) => string | null,
): string | null {
  const outOfRange = values.some((n) => !Number.isInteger(n) || n < 0 || n > cardsDealt);
  if (outOfRange) {
    return `Chaque ${label} doit être un nombre entier entre 0 et ${cardsDealt}.`;
  }
  return ruleCheck(values);
}

function validateBonuses(values: number[]): string | null {
  const outOfRange = values.some((n) => !Number.isInteger(n) || n < 0);
  if (outOfRange) {
    return 'Chaque bonus doit être un nombre entier positif ou nul.';
  }
  return null;
}
