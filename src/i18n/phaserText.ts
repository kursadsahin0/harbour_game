import Phaser from 'phaser';
import { onLanguageChange, renderText } from './index';

type SourceText = Phaser.GameObjects.Text & { __src?: string };

/**
 * Hooks every Phaser text into the language (GDD 21 §21.19): a text set to a Turkish source is
 * drawn through renderText, and the source is kept on the object, so a language change redraws
 * every text already on screen. Installed once in main.ts; the rules never see translated text.
 */
export function installTextTranslation(game: Phaser.Game): () => void {
  const proto = Phaser.GameObjects.Text.prototype as unknown as { setText: (value: string | string[]) => Phaser.GameObjects.Text; __lhPatched?: boolean };
  if (!proto.__lhPatched) {
    const original = proto.setText;
    proto.setText = function (this: SourceText, value: string | string[]) {
      const src = Array.isArray(value) ? value.join('\n') : value === null || value === undefined ? '' : String(value);
      this.__src = src;
      return original.call(this, renderText(src));
    };
    proto.__lhPatched = true;
  }
  return onLanguageChange(() => {
    for (const scene of game.scene.getScenes(false)) {
      const visit = (list: readonly Phaser.GameObjects.GameObject[]): void => {
        for (const o of list) {
          if (o instanceof Phaser.GameObjects.Text) {
            const s = o as SourceText;
            if (s.__src !== undefined) s.setText(s.__src);
          } else if (o instanceof Phaser.GameObjects.Container) visit(o.list);
        }
      };
      visit(scene.children.list);
    }
  });
}
