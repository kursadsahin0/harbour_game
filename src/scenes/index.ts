import { BootScene } from './BootScene';
import { HarborScene } from './HarborScene';
import { UiScene } from './UiScene';

/** Scene list in draw order. BootScene is first, so it starts on boot. */
export const scenes = [BootScene, HarborScene, UiScene];
