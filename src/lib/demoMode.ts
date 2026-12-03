/**
 * Demo mode (everything kept on the device, nothing reaching the server) is
 * for developing only: `expo start`, or the web export served on this
 * machine (`npm run serve:local`, `npm run screens`). A published app or site
 * never falls back to it: when it can't reach the server it says so.
 */
export function demoAllowedFor({ dev, web, hostname }: { dev: boolean; web: boolean; hostname?: string }): boolean {
  if (dev) return true;
  return web && ['localhost', '127.0.0.1', '[::1]'].includes(hostname ?? '');
}
