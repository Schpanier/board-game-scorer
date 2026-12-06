import { Component, computed, inject } from '@angular/core';
import { cumulativeTotals } from '../../core/ranking';
import { SkullKingStateService } from './skull-king-state.service';

/** Read-only round-by-round score history for the end screen — bid → actual (+bonus), per-
 *  round score, and running total for every completed round, same shape as
 *  skull-king-play's score table but with no editing affordance. */
@Component({
  selector: 'app-skull-king-round-history',
  standalone: true,
  templateUrl: './skull-king-round-history.component.html',
  styleUrl: './skull-king-round-history.component.css',
})
export class SkullKingRoundHistoryComponent {
  protected readonly state = inject(SkullKingStateService);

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
