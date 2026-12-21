import Phaser from 'phaser';
import { buildGameConfig } from './gameConfig';
import { installUiScale } from './uiScale';

/**
 * Creates the single Phaser.Game instance for the page.
 * Throws if the parent element is missing, so the caller can show the fatal overlay.
 */
export function createGame(parentId: string, scenes: Phaser.Types.Scenes.SceneType[]): Phaser.Game {
  const parent = document.getElementById(parentId);
  if (!parent) {
    throw new Error(`Game container #${parentId} was not found in index.html`);
  }
  const game = new Phaser.Game(buildGameConfig(parentId, scenes));
  installUiScale(game, parent);
  return game;
}
