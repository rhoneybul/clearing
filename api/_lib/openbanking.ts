/**
 * Open Banking through TrueLayer's Data API (docs/CONNECTIONS.md): a member's
 * current and savings accounts and credit cards, read with their consent and
 * nothing else (no payments, no transactions kept). Off until
 * TRUELAYER_CLIENT_ID and TRUELAYER_CLIENT_SECRET are set; TRUELAYER_ENV=sandbox
 * points it at TrueLayer's sandbox and its mock bank.
 */
import type { Holding } from '../../src/lib/finance/accounts.js';

export const openBankingConfigured = () => !!(process.env.TRUELAYER_CLIENT_ID && process.env.TRUELAYER_CLIENT_SECRET);
const sandbox = () => process.env.TRUELAYER_ENV === 'sandbox';
const authHost = () => (sandbox() ? 'https://auth.truelayer-sandbox.com' : 'https://auth.truelayer.com');
const apiHost = () => (sandbox() ? 'https://api.truelayer-sandbox.com' : 'https://api.truelayer.com');

/** Read-only: who the accounts are for, the accounts and cards, their balances, and a refresh token so a sync needs no new consent for 90 days. */
export const SCOPES = 'info accounts balance cards offline_access';

/** Where TrueLayer sends the member back, with a code to swap for their tokens. */
export const redirectUri = (site: string) => `${site.replace(/\/$/, '')}/api/connect`;

/** The page where the member picks their bank and says yes; `state` ties the answer to this member's request. */
export function authLink(site: string, state: string): string {
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.TRUELAYER_CLIENT_ID ?? '',
    scope: SCOPES,
    redirect_uri: redirectUri(site),
    providers: sandbox() ? 'uk-cs-mock uk-ob-all uk-oauth-all' : 'uk-ob-all uk-oauth-all',
    state,
  });
  return `${authHost()}/?${q}`;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string;
}

async function token(form: Record<string, string>, fetcher: typeof fetch): Promise<Tokens> {
  const r = await fetcher(`${authHost()}/connect/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.TRUELAYER_CLIENT_ID ?? '',
      client_secret: process.env.TRUELAYER_CLIENT_SECRET ?? '',
      ...form,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`TrueLayer token ${r.status}`);
  const j = (await r.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };
  return {
    accessToken: j.access_token,
    refreshToken: j.refresh_token ?? null,
    expiresAt: new Date(Date.now() + (j.expires_in ?? 3600) * 1000).toISOString(),
  };
}

export const exchangeCode = (site: string, code: string, fetcher: typeof fetch = fetch) => token({ grant_type: 'authorization_code', redirect_uri: redirectUri(site), code }, fetcher);
export const refresh = (refreshToken: string, fetcher: typeof fetch = fetch) => token({ grant_type: 'refresh_token', refresh_token: refreshToken }, fetcher);

interface TlAccount {
  account_id: string;
  account_type?: string;
  display_name?: string;
  card_type?: string;
  provider?: { display_name?: string; provider_id?: string };
}

async function get<T>(path: string, accessToken: string, fetcher: typeof fetch): Promise<T[]> {
  const r = await fetcher(`${apiHost()}/data/v1${path}`, {
    headers: { authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  // A bank that has no cards (or no accounts) answers 501 or 404 for that part: nothing there, not an error.
  if (r.status === 404 || r.status === 501) return [];
  if (!r.ok) throw new Error(`TrueLayer ${path.split('/')[1]} ${r.status}`);
  return ((await r.json()) as { results?: T[] }).results ?? [];
}

/** The member's accounts and cards at their bank, as holdings: accounts as cash, a card's balance as what's owed. */
export async function holdingsAt(accessToken: string, fetcher: typeof fetch = fetch): Promise<{ holdings: Holding[]; bank: string }> {
  const [accounts, cards] = await Promise.all([get<TlAccount>('/accounts', accessToken, fetcher), get<TlAccount>('/cards', accessToken, fetcher)]);
  const holdings: Holding[] = [];
  let bank = '';
  for (const [list, isCard] of [
    [accounts, false],
    [cards, true],
  ] as const) {
    for (const a of list) {
      const [b] = await get<{ current?: number; available?: number }>(`/${isCard ? 'cards' : 'accounts'}/${encodeURIComponent(a.account_id)}/balance`, accessToken, fetcher);
      const current = Number(b?.current ?? 0);
      const provider = a.provider?.display_name ?? '';
      bank ||= provider;
      const label = (a.display_name || (isCard ? 'Credit card' : a.account_type === 'SAVINGS' ? 'Savings' : 'Current account')).slice(0, 80);
      // A card's current balance is what's owed (below nothing: in credit); an overdrawn account is owed too.
      const owed = isCard ? current > 0 : current < 0;
      holdings.push({
        ref: `tl:${a.account_id}`,
        label: provider && !label.includes(provider) ? `${provider} ${label}` : label,
        provider,
        kind: owed ? 'debt' : 'cash',
        balance: Math.round(Math.abs(current) * 100) / 100,
      });
    }
  }
  return { holdings, bank };
}
