import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageMetaService } from '../../core/page-meta.service';
import { PlayerSetupComponent } from '../../shared/player-setup/player-setup.component';
import { SkullKingEndComponent } from './skull-king-end.component';
import { SkullKingPlayComponent } from './skull-king-play.component';
import { SkullKingStateService } from './skull-king-state.service';
import { SKULL_KING_META } from './skull-king.meta';

@Component({
  selector: 'app-skull-king-page',
  standalone: true,
  imports: [RouterLink, PlayerSetupComponent, SkullKingPlayComponent, SkullKingEndComponent],
  providers: [SkullKingStateService],
  template: `
    <header class="app-header">
      <a routerLink="/" class="back-link">← Choix du jeu</a>
      <h1><span class="hat">☠️</span> Skull King <span class="subtitle">Compteur de points</span></h1>
    </header>

    @if (!state.session()) {
      <app-player-setup
        [gameId]="meta.id"
        [minPlayers]="meta.minPlayers"
        [maxPlayers]="meta.maxPlayers"
        (start)="state.startGame($event)"
      />
    } @else if (state.isFinished()) {
      <app-skull-king-end />
    } @else {
      <app-skull-king-play />
    }
  `,
})
export class SkullKingPageComponent {
  protected readonly state = inject(SkullKingStateService);
  protected readonly meta = SKULL_KING_META;

  constructor() {
    inject(PageMetaService).setForGame(this.meta);
  }
}
