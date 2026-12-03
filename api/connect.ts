/**
 * A member's banks and cards, linked through Open Banking (TrueLayer's Data
 * API, read-only; docs/CONNECTIONS.md), their balances written into the
 * member's base plan as pots and debts (src/lib/finance/accounts.ts).
 *   POST /api/connect { action: 'start', returnTo } → { url }   the bank's consent page; returnTo is the site's or the app's Wealth page
 *   GET  /api/connect?code&state                    → 302      TrueLayer's answer: the tokens kept, the balances read, back to returnTo
 *   POST /api/connect { action: 'sync' }            → { line } every linked bank read again
 *   POST /api/connect { action: 'remove', id }      → { removed } the link and its tokens gone; its pots stay, as typed balances
 * Off (503) until TRUELAYER_CLIENT_ID and TRUELAYER_CLIENT_SECRET are set. The
 * tokens never leave the server: /api/data lists a connection's bank and
 * state only. No balance, account name or number goes to analytics.
 */
import { randomBytes } from 'node:crypto';

import type postgres from 'postgres';

import { withHoldings, importLine, type Holding } from '../src/lib/finance/accounts.js';
import type { PlanDoc } from '../src/lib/finance/plan.js';
import { actorFrom } from './_lib/access.js';
import { capture } from './_lib/analytics.js';
import { siteUrl } from './_lib/app.js';
import { HttpError, handle, sql } from './_lib/db.js';
import { authLink, exchangeCode, holdingsAt, openBankingConfigured, refresh, type Tokens } from './_lib/openbanking.js';

const CONSENT_DAYS = 90;
const newId = () => `con_${Date.now().toString(36)}${randomBytes(4).toString('hex')}`;

/** Back to the site's own pages, or the app's (its scheme): never anywhere else. */
export function safeReturn(site: string, to: unknown): string {
  const fallback = `${site}/wealth`;
  if (typeof to !== 'string' || !to) return fallback;
  if (/^clearing:\/\//.test(to)) return to.slice(0, 200);
  if (to.startsWith('/') && !to.startsWith('//')) return `${site}${to.slice(0, 200)}`;
  return to.startsWith(`${site}/`) ? to.slice(0, 300) : fallback;
}

const withParam = (url: string, k: string, v: string) => `${url}${url.includes('?') ? '&' : '?'}${k}=${encodeURIComponent(v)}`;

/** The member's base plan, with these holdings written in. Refused without one: onboarding makes it. */
async function writeIntoPlan(db: postgres.Sql, memberId: string, holdings: Holding[]): Promise<string> {
  const [row] = await db`select id, data from plans where member_id = ${memberId} and kind = 'base' order by updated_at desc limit 1`;
  if (!row) throw new HttpError(409, 'Build your plan first, then connect your bank.');
  const before = row.data as PlanDoc;
  const after = withHoldings(before, holdings, 'live');
  await db`update plans set data = ${db.json(after as any)}, updated_at = now() where id = ${row.id}`;
  return importLine(before, holdings);
}

/** A linked bank read again: a fresh token from the refresh token, its balances, the plan updated. */
async function syncOne(db: postgres.Sql, c: Record<string, any>): Promise<{ line: string; holdings: Holding[] } | null> {
  if (!c.refresh_token) return null;
  if (c.consent_expires_at && new Date(c.consent_expires_at) < new Date()) {
    await db`update connections set status = 'expired', updated_at = now() where id = ${c.id}`;
    return null;
  }
  try {
    const t = await refresh(c.refresh_token);
    const { holdings } = await holdingsAt(t.accessToken);
    const line = await writeIntoPlan(db, c.member_id, holdings);
    await db`update connections set status = 'active', access_token = ${t.accessToken}, access_expires_at = ${t.expiresAt}, refresh_token = ${t.refreshToken ?? c.refresh_token},
      accounts = ${holdings.length}, last_synced_at = now(), last_error = null, updated_at = now() where id = ${c.id}`;
    return { line, holdings };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    console.error('connect: sync failed', (e as Error).message);
    await db`update connections set status = 'error', last_error = ${String((e as Error).message).slice(0, 200)}, updated_at = now() where id = ${c.id}`;
    return null;
  }
}

export const POST = handle(async (req) => {
  const actor = await actorFrom(req);
  if (actor.role !== 'member') throw new HttpError(403, 'Banks are linked from the app.');
  const body = (await req.json().catch(() => null)) as {
    action?: string;
    returnTo?: unknown;
    id?: unknown;
  } | null;
  const db = sql();

  if (body?.action === 'remove') {
    if (typeof body.id !== 'string') throw new HttpError(400, 'Expected { action: remove, id }');
    const gone = await db`delete from connections where id = ${body.id} and member_id = ${actor.id} returning id`;
    if (!gone.length) throw new HttpError(404, 'That bank isn’t linked.');
    return Response.json({ removed: true });
  }

  if (!openBankingConfigured()) throw new HttpError(503, 'Connecting a bank isn’t switched on yet.');
  const site = siteUrl() || new URL(req.url).origin;

  if (body?.action === 'start') {
    const [plan] = await db`select 1 from plans where member_id = ${actor.id} and kind = 'base' limit 1`;
    if (!plan) throw new HttpError(409, 'Build your plan first, then connect your bank.');
    const state = randomBytes(24).toString('hex');
    // A request not finished within the hour is tidied away the next time one starts.
    await db`delete from connections where member_id = ${actor.id} and status = 'pending' and created_at < now() - interval '1 hour'`;
    await db`insert into connections (id, member_id, state, return_to) values (${newId()}, ${actor.id}, ${state}, ${safeReturn(site, body.returnTo)})`;
    await capture(actor.id, 'bank_connect_started', {});
    return Response.json({ url: authLink(site, state) });
  }

  if (body?.action === 'sync') {
    const linked = await db`select * from connections where member_id = ${actor.id} and status in ('active', 'error') and refresh_token is not null`;
    const lines: string[] = [];
    let accounts = 0;
    for (const c of linked) {
      const r = await syncOne(db, c);
      if (r) {
        lines.push(r.line);
        accounts += r.holdings.length;
      }
    }
    await capture(actor.id, 'bank_synced', {
      banks: linked.length,
      accounts,
      ok: lines.length,
    });
    return Response.json({
      line: linked.length ? (lines.length ? `Balances up to date: ${accounts} account${accounts === 1 ? '' : 's'}.` : 'Your bank didn’t answer. Try again in a while, or reconnect it.') : 'No banks linked yet.',
    });
  }

  throw new HttpError(400, 'Expected { action: start, sync or remove }');
});

/** TrueLayer's answer: a code (or an error) and the state the request was made with. */
export const GET = handle(async (req) => {
  const url = new URL(req.url);
  const state = url.searchParams.get('state') ?? '';
  const site = siteUrl() || url.origin;
  if (!state) return Response.redirect(`${site}/wealth`, 302);
  const db = sql();
  const [c] = await db`select * from connections where state = ${state} and status = 'pending' and created_at > now() - interval '1 hour'`;
  if (!c) return Response.redirect(withParam(`${site}/wealth`, 'bank', 'expired'), 302);
  const back = (outcome: string) => Response.redirect(withParam(c.return_to || `${site}/wealth`, 'bank', outcome), 302);
  const code = url.searchParams.get('code');
  if (!code || url.searchParams.get('error')) {
    await db`delete from connections where id = ${c.id}`;
    return back('cancelled');
  }
  let tokens: Tokens;
  let holdings: Holding[];
  let bank: string;
  try {
    tokens = await exchangeCode(site, code);
    ({ holdings, bank } = await holdingsAt(tokens.accessToken));
  } catch (e) {
    console.error('connect: callback failed', (e as Error).message);
    await db`update connections set status = 'error', state = null, last_error = ${String((e as Error).message).slice(0, 200)}, updated_at = now() where id = ${c.id}`;
    return back('failed');
  }
  await writeIntoPlan(db, c.member_id, holdings);
  await db`update connections set status = 'active', state = null, bank = ${bank || null}, access_token = ${tokens.accessToken}, access_expires_at = ${tokens.expiresAt},
    refresh_token = ${tokens.refreshToken}, consent_expires_at = now() + make_interval(days => ${CONSENT_DAYS}), accounts = ${holdings.length},
    last_synced_at = now(), last_error = null, updated_at = now() where id = ${c.id}`;
  await capture(c.member_id, 'bank_connected', {
    accounts: holdings.length,
    cards: holdings.filter((h) => h.kind === 'debt').length,
  });
  return back('connected');
});
