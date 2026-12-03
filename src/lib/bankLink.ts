import type { Connection } from './types';

/** How long a link started on Plaid's page can still be finished (the server's window for a pending link). */
export const LINK_WINDOW_MS = 60 * 60 * 1000;

/**
 * Whether Wealth should ask the server to finish a bank link: a Plaid link
 * still pending, started within the hour. Plaid's page doesn't always send the
 * member back (a blank page after the bank's own app), so Wealth asks when
 * it opens and when the member comes back to it.
 */
export function hasUnfinishedLink(connections: Connection[], now: Date): boolean {
  return connections.some((c) => c.provider === 'plaid' && c.status === 'pending' && now.getTime() - Date.parse(c.createdAt) < LINK_WINDOW_MS);
}
