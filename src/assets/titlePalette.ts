/**
 * Colours of the dusk harbor on the splash and title screens (scenes/titleBackdrop.ts), kept free
 * of Phaser so the build can paint the home-screen icon with them too (platform/appIcon.ts).
 */

/** Sky bands from the top down (dusk), then the sea bands from the horizon down. */
export const SKY = [0x141a33, 0x1c2242, 0x2a2a4f, 0x3f3157, 0x5c3a5a, 0x84475a, 0xb05a55, 0xd57a4f, 0xeca055] as const;
export const SEA = [0x2b4a5c, 0x234152, 0x1d3747, 0x172e3d, 0x112433] as const;
export const SUN = 0xffd27a;
export const SUN_CORE = 0xfff0c2;
export const GLITTER = [0xffd27a, 0xf3a85c, 0xfff0c2] as const;
export const LAND = 0x1a1424;
/** Both screens fade from and to this colour, so the cut between them is seamless. */
export const NIGHT = 0x080812;
