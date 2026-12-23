import { BootScene } from './BootScene';
import { HarborScene } from './HarborScene';
import { SplashScene } from './SplashScene';
import { UiScene } from './UiScene';

/** Scene list in draw order. SplashScene is first, so it starts on boot; it then starts BootScene (the title). */
export const scenes = [SplashScene, BootScene, HarborScene, UiScene];
