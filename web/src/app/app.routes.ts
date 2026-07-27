import { Routes } from '@angular/router';
import { GameSelectComponent } from './game-select/game-select.component';

export const routes: Routes = [
  { path: '', component: GameSelectComponent },
  {
    path: 'games/fixture',
    loadChildren: () => import('./games/fixture/fixture.routes').then((m) => m.FIXTURE_ROUTES),
  },
  {
    path: 'games/wizard',
    loadChildren: () => import('./games/wizard/wizard.routes').then((m) => m.WIZARD_ROUTES),
  },
  {
    path: 'games/skull-king',
    loadChildren: () =>
      import('./games/skull-king/skull-king.routes').then((m) => m.SKULL_KING_ROUTES),
  },
];
