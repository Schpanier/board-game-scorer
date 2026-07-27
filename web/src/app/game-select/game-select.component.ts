import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GAME_MANIFEST } from '../core/game-manifest';
import { PageMetaService } from '../core/page-meta.service';

@Component({
  selector: 'app-game-select',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './game-select.component.html',
  styleUrl: './game-select.component.css',
})
export class GameSelectComponent {
  protected readonly games = GAME_MANIFEST;

  constructor() {
    inject(PageMetaService).reset();
  }
}
