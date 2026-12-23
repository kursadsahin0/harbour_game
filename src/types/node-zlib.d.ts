/**
 * The one Node API the build uses (vite.config.ts compresses the home-screen icons, see
 * src/platform/webApp.ts). Declared here because the project has no @types/node.
 */
declare module 'node:zlib' {
  export function deflateSync(data: Uint8Array): Uint8Array;
  export function inflateSync(data: Uint8Array): Uint8Array;
}
