import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { GameMeta } from './game-definition';

const APP_TITLE = 'Compteur de points';
const DEFAULT_ICON = '🎮';

/** Sets the browser tab's title and favicon from a game's metadata, or back to the
 *  app-wide default on the game-select screen, so each game reads as its own tab. */
@Injectable({ providedIn: 'root' })
export class PageMetaService {
  private readonly title = inject(Title);

  setForGame(meta: GameMeta): void {
    this.title.setTitle(`${meta.displayName} - ${APP_TITLE}`);
    this.setFavicon(meta.icon ?? DEFAULT_ICON);
  }

  reset(): void {
    this.title.setTitle(APP_TITLE);
    this.setFavicon(DEFAULT_ICON);
  }

  private setFavicon(emoji: string): void {
    let link = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.type = 'image/svg+xml';
    link.href =
      'data:image/svg+xml,' +
      encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>${emoji}</text></svg>`,
      );
  }
}
