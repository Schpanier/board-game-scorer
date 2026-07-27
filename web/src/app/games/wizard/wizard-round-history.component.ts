import { Component, computed, inject } from '@angular/core';
import { cumulativeTotals } from '../../core/ranking';
import { WizardStateService } from './wizard-state.service';

/** Read-only round-by-round score history for the end screen — bid → actual, per-round
 *  score, and running total for every completed round, same shape as wizard-play's
 *  score-table but with no editing affordance (correcting a past round is only available
 *  while a game is in progress). */
@Component({
  selector: 'app-wizard-round-history',
  standalone: true,
  templateUrl: './wizard-round-history.component.html',
})
export class WizardRoundHistoryComponent {
  protected readonly state = inject(WizardStateService);

  protected readonly playerIndices = computed(() => this.state.players().map((_, i) => i));

  protected readonly roundsWithTotals = computed(() => {
    const rounds = this.state.rounds();
    const playerCount = this.state.players().length;
    return rounds.map((round, i) => ({
      round,
      totals: cumulativeTotals(rounds.slice(0, i + 1), playerCount),
    }));
  });
}
