import { Component, computed, inject, signal } from '@angular/core';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog/confirm-dialog.component';
import { SkullKingRoundHistoryComponent } from './skull-king-round-history.component';
import { SkullKingStateService } from './skull-king-state.service';

@Component({
  selector: 'app-skull-king-end',
  standalone: true,
  imports: [ConfirmDialogComponent, SkullKingRoundHistoryComponent],
  templateUrl: './skull-king-end.component.html',
})
export class SkullKingEndComponent {
  protected readonly state = inject(SkullKingStateService);
  protected readonly showRestartConfirm = signal(false);

  protected readonly maxScore = computed(() => {
    const ranking = this.state.ranking();
    return ranking.length ? ranking[0].total : 0;
  });

  protected requestNewGame(): void {
    this.showRestartConfirm.set(true);
  }

  protected confirmNewGame(): void {
    this.showRestartConfirm.set(false);
    this.state.newGame();
  }

  protected cancelNewGame(): void {
    this.showRestartConfirm.set(false);
  }
}
