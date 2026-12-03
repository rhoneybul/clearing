/**
 * Open Banking through Plaid (docs/CONNECTIONS.md): a member's current and
 * savings accounts, cards, loans and investment accounts, read with their
 * consent through Plaid's hosted Link page, which works the same on the web
 * and in the apps. Balances only: no payments, no transactions kept. Off until
 * PLAID_CLIENT_ID and PLAID_SECRET are set; PLAID_ENV picks Plaid's sandbox
 * (the default, its test banks) or production.
 */
import { kindFrom, type Holding } from '../../src/lib/finance/accounts.js';
import { openBankingConfigured } from './openbanking.js';

export const plaidConfigured = () => !!(process.env.PLAID_CLIENT_ID && process.env.PLAID_SECRET);
export const plaidEnv = () => (process.env.PLAID_ENV === 'production' ? 'production' : 'sandbox');
/** Which Open Banking provider a new link goes through: Plaid first, once its keys are set, else TrueLayer. */
export const bankProvider = (): 'plaid' | 'truelayer' | null => (plaidConfigured() ? 'plaid' : openBankingConfigured() ? 'truelayer' : null);
const host = () => `https://${plaidEnv()}.plaid.com`;

/** A Plaid error, with its code: ITEM_LOGIN_REQUIRED means the bank wants the member's consent again. */
export class PlaidError extends Error {
  constructor(
    readonly code: string,
    status: number,
  ) {
    super(`Plaid ${code || status}`);
  }
}
export const needsConsent = (e: unknown) => e instanceof PlaidError && ['ITEM_LOGIN_REQUIRED', 'PENDING_EXPIRATION', 'ACCESS_NOT_GRANTED', 'USER_PERMISSION_REVOKED'].includes(e.code);

async function call<T>(path: string, body: Record<string, unknown>, fetcher: typeof fetch): Promise<T> {
  const r = await fetcher(`${host()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: process.env.PLAID_CLIENT_ID ?? '', secret: process.env.PLAID_SECRET ?? '', ...body }),
    signal: AbortSignal.timeout(15_000),
  });
  const j = (await r.json().catch(() => ({}))) as T & { error_code?: string };
  if (!r.ok) throw new PlaidError(j.error_code ?? '', r.status);
  return j;
}

/**
 * Plaid's hosted Link page for this member, and its link token. When they're
 * done (or leave), Plaid sends them to `completion` (our /api/connect, which
 * hands them back to Wealth to finish it signed in).
 */
export async function linkFor(memberId: string, completion: string, fetcher: typeof fetch = fetch): Promise<{ url: string; linkToken: string }> {
  const j = await call<{ link_token: string; hosted_link_url?: string }>(
    '/link/token/create',
    {
      client_name: 'Clearing',
      language: 'en',
      country_codes: ['GB'],
      user: { client_user_id: memberId },
      // Plaid needs one product to link a bank; transactions is the one every UK bank has. Clearing reads only balances.
      products: ['transactions'],
      transactions: { days_requested: 30 },
      hosted_link: { completion_redirect_uri: completion, url_lifetime_seconds: 1800 },
    },
    fetcher,
  );
  if (!j.hosted_link_url) throw new Error('Plaid gave no Link page');
  return { url: j.hosted_link_url, linkToken: j.link_token };
}

/** The bank the member linked in that Link session, as a one-time public token, or null if they left without one. */
export async function linkedIn(linkToken: string, fetcher: typeof fetch = fetch): Promise<{ publicToken: string; bank: string } | null> {
  const j = await call<{ link_sessions?: { results?: { item_add_results?: { public_token: string; institution?: { name?: string } }[] } }[] }>('/link/token/get', { link_token: linkToken }, fetcher);
  for (const s of j.link_sessions ?? []) {
    const [item] = s.results?.item_add_results ?? [];
    if (item?.public_token) return { publicToken: item.public_token, bank: item.institution?.name ?? '' };
  }
  return null;
}

/** The public token swapped for the access token Clearing keeps (it lasts until the member unlinks, or the bank asks again). */
export async function exchange(publicToken: string, fetcher: typeof fetch = fetch): Promise<string> {
  return (await call<{ access_token: string }>('/item/public_token/exchange', { public_token: publicToken }, fetcher)).access_token;
}

/** Unlinked at Plaid too, so it stops reading the bank. */
export async function removeItem(accessToken: string, fetcher: typeof fetch = fetch): Promise<void> {
  await call('/item/remove', { access_token: accessToken }, fetcher);
}

interface PlaidAccount {
  account_id: string;
  name?: string;
  official_name?: string | null;
  type?: string;
  subtype?: string | null;
  balances?: { current?: number | null; available?: number | null; iso_currency_code?: string | null };
}

/** One of Plaid's accounts as a holding: what kind it is from its type, owed for a card, a loan or an overdraft. */
export function holdingOf(a: PlaidAccount, bank: string): Holding | null {
  const current = Number(a.balances?.current ?? a.balances?.available ?? NaN);
  if (!Number.isFinite(current)) return null;
  // Balances in other currencies would be counted as pounds: left out until Clearing converts them.
  if (a.balances?.iso_currency_code && a.balances.iso_currency_code !== 'GBP') return null;
  const name = (a.name || a.official_name || 'Account').slice(0, 80);
  const kind: Holding['kind'] | null =
    a.type === 'credit'
      ? 'debt'
      : a.type === 'loan'
        ? a.subtype === 'mortgage'
          ? 'mortgage'
          : 'debt'
        : a.type === 'investment'
          ? kindFrom(name, a.subtype ?? '', 'investment')
          : a.type === 'depository'
            ? current < 0
              ? 'debt'
              : 'cash'
            : null;
  if (!kind) return null;
  return {
    ref: `pl:${a.account_id}`,
    label: bank && !name.toLowerCase().includes(bank.toLowerCase()) ? `${bank} ${name}` : name,
    provider: bank,
    kind,
    balance: Math.round(Math.abs(current) * 100) / 100,
  };
}

/** The member's accounts at the bank they linked, as holdings. */
export async function plaidHoldings(accessToken: string, bank: string, fetcher: typeof fetch = fetch): Promise<Holding[]> {
  const j = await call<{ accounts?: PlaidAccount[] }>('/accounts/get', { access_token: accessToken }, fetcher);
  return (j.accounts ?? []).flatMap((a) => holdingOf(a, bank) ?? []);
}
