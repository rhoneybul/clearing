/**
 * A member's accounts, brought in (docs/CONNECTIONS.md):
 *   POST /api/connect { action: 'start', returnTo }  → { url }    their bank's consent page (Open Banking, TrueLayer, read-only)
 *   GET  /api/connect?code&state                      → 302       TrueLayer's answer, held for the member; back to returnTo with ?bank=finish&state=
 *   POST /api/connect { action: 'finish', state }    → { line }   the member who asked, signed in, finishes it: tokens kept, balances into their plan
 *   POST /api/connect { action: 'sync' }             → { line }   every linked bank read again
 *   POST /api/connect { action: 'remove', id }       → { removed } the link and its tokens gone; its accounts stay, as balances the member types
 *   POST /api/connect { action: 'read', files?, text? } → { lines } accounts read by AI from a statement, a screenshot or copied text, for the member to check
 * Open Banking goes through Plaid when PLAID_CLIENT_ID and PLAID_SECRET are set,
 * else TrueLayer when TRUELAYER_CLIENT_ID and TRUELAYER_CLIENT_SECRET are, else
 * it's off (503); reading is off until ANTHROPIC_API_KEY is set. Tokens never leave the server:
 * /api/data lists a connection's bank and state only. No balance, account name
 * or file goes to analytics, and nothing a member sends to be read is kept.
 */
import { randomBytes } from 'node:crypto';

import type postgres from 'postgres';

import { importLine, unlinked, withHoldings, type Holding } from '../src/lib/finance/accounts.js';
import type { PlanDoc } from '../src/lib/finance/plan.js';
import { actorFrom, type Actor } from './_lib/access.js';
import { capture } from './_lib/analytics.js';
import { siteUrl } from './_lib/app.js';
import { HttpError, handle, sql } from './_lib/db.js';
import { authLink, exchangeCode, holdingsAt, refresh } from './_lib/openbanking.js';
import { bankProvider, exchange, linkFor, linkedIn, needsConsent, plaidHoldings, removeItem } from './_lib/plaid.js';
import { MAX_BASE64, READ_TYPES, readStatements, readingConfigured, type ReadFile } from './_lib/statements.js';

const CONSENT_DAYS = 90;
const READS_A_DAY = () => Number(process.env.STATEMENT_READS_PER_DAY || 20);
const newId = () => `con_${Date.now().toString(36)}${randomBytes(4).toString('hex')}`;

/** Back to the site's own pages, or the app's (its scheme): never anywhere else. */
export function safeReturn(site: string, to: unknown): string {
  const fallback = `${site}/wealth`;
  if (typeof to !== 'string' || !to) return fallback;
  if (/^clearing:\/\//.test(to)) return to.slice(0, 200);
  if (to.startsWith('/') && !to.startsWith('//')) return `${site}${to.slice(0, 200)}`;
  return to.startsWith(`${site}/`) ? to.slice(0, 300) : fallback;
}

const withParams = (url: string, params: Record<string, string>) => `${url}${url.includes('?') ? '&' : '?'}${new URLSearchParams(params)}`;

/** The member's base plan, with these holdings written in. Refused without one: onboarding makes it. */
async function writeIntoPlan(db: postgres.Sql | postgres.TransactionSql, memberId: string, holdings: Holding[]): Promise<string> {
  const [row] = await db`select id, data from plans where member_id = ${memberId} and kind = 'base' order by updated_at desc limit 1`;
  if (!row) throw new HttpError(409, 'Build your plan first, then connect your bank.');
  const before = row.data as PlanDoc;
  await db`update plans set data = ${db.json(withHoldings(before, holdings, 'live') as any)}, updated_at = now() where id = ${row.id}`;
  return importLine(before, holdings);
}

/**
 * A linked bank read again, one sync at a time (the row is locked): a fresh
 * token, saved at once (TrueLayer's refresh tokens work once, so a failure
 * after it must not leave the spent one), then its balances into the plan.
 */
async function syncOne(db: postgres.Sql, id: string): Promise<{ line: string; accounts: number } | null> {
  return db.begin(async (tx) => {
    const [c] = await tx`select * from connections where id = ${id} and status in ('active', 'error') and (refresh_token is not null or (provider = 'plaid' and access_token is not null)) for update skip locked`;
    if (!c) return null;
    if (c.provider === 'plaid') return syncPlaid(tx, c);
    if (c.consent_expires_at && new Date(c.consent_expires_at) < new Date()) {
      await tx`update connections set status = 'expired', updated_at = now() where id = ${c.id}`;
      return null;
    }
    let step = 'token';
    try {
      const t = await refresh(c.refresh_token);
      await tx`update connections set access_token = ${t.accessToken}, access_expires_at = ${t.expiresAt}, refresh_token = ${t.refreshToken ?? c.refresh_token}, updated_at = now() where id = ${c.id}`;
      step = 'balances';
      const { holdings } = await holdingsAt(t.accessToken);
      step = 'plan';
      const line = await writeIntoPlan(tx, c.member_id, holdings);
      await tx`update connections set status = 'active', accounts = ${holdings.length}, refs = ${holdings.map((h) => h.ref)}, last_synced_at = now(), last_error = null, updated_at = now() where id = ${c.id}`;
      return { line, accounts: holdings.length };
    } catch (e) {
      console.error(`connect: sync failed at ${step}`, (e as Error).message);
      await tx`update connections set status = 'error', last_error = ${`${step}: ${String((e as Error).message).slice(0, 180)}`}, updated_at = now() where id = ${c.id}`;
      return null;
    }
  });
}

/** A Plaid link read again: its access token lasts, so there's nothing to refresh; a bank that wants consent again marks it expired. */
async function syncPlaid(tx: postgres.TransactionSql, c: postgres.Row): Promise<{ line: string; accounts: number } | null> {
  try {
    const holdings = await plaidHoldings(c.access_token, c.bank ?? '');
    const line = await writeIntoPlan(tx, c.member_id, holdings);
    await tx`update connections set status = 'active', accounts = ${holdings.length}, refs = ${holdings.map((h) => h.ref)}, last_synced_at = now(), last_error = null, updated_at = now() where id = ${c.id}`;
    return { line, accounts: holdings.length };
  } catch (e) {
    console.error('connect: plaid sync failed', (e as Error).message);
    await tx`update connections set status = ${needsConsent(e) ? 'expired' : 'error'}, last_error = ${String((e as Error).message).slice(0, 180)}, updated_at = now() where id = ${c.id}`;
    return null;
  }
}

/** Plaid's half of finishing: the bank linked in the member's Link session, its token kept, its balances into the plan. Null when they left without linking one. */
async function finishPlaid(db: postgres.Sql, actor: Actor, c: postgres.Row): Promise<{ line: string; accounts: number; cards: number } | null> {
  const linked = await linkedIn(c.link_token);
  if (!linked) return null;
  const accessToken = await exchange(linked.publicToken);
  // Kept on the row at once, so if reading the balances fails, finish's clean-up removes the link at Plaid too.
  await db`update connections set access_token = ${accessToken}, bank = ${linked.bank || null}, link_token = null, updated_at = now() where id = ${c.id}`;
  const holdings = await plaidHoldings(accessToken, linked.bank);
  const line = await writeIntoPlan(db, actor.id, holdings);
  await db`update connections set status = 'active', accounts = ${holdings.length}, refs = ${holdings.map((h) => h.ref)}, last_synced_at = now(), last_error = null, updated_at = now() where id = ${c.id}`;
  return { line, accounts: holdings.length, cards: holdings.filter((h) => h.kind === 'debt').length };
}

async function finish(db: postgres.Sql, actor: Actor, state: unknown) {
  if (typeof state !== 'string' || !state) throw new HttpError(400, 'Expected { action: finish, state }');
  const [c] = await db`select * from connections where state = ${state} and member_id = ${actor.id} and status = 'pending' and code is not null and created_at > now() - interval '1 hour'`;
  if (!c) {
    // Plaid's page can come back after Wealth already finished the link itself (resume): that's a bank connected, not one expired.
    const [done] = await db`select 1 from connections where member_id = ${actor.id} and provider = 'plaid' and status = 'active' and updated_at > now() - interval '10 minutes' limit 1`;
    if (done) return Response.json({ connected: true, line: 'Balances are in your plan.' });
    throw new HttpError(404, 'That bank link has expired. Connect your bank again.');
  }
  // The code is spent whatever happens next: clear it first.
  await db`update connections set code = null, state = null, updated_at = now() where id = ${c.id}`;
  return finishRow(db, actor, c, false);
}

/**
 * A Plaid link the member left half done: Plaid's page never sent them back
 * (a blank page after the bank's own app, a tab closed), so Wealth asks when
 * they open it or come back to the app. Plaid says whether a bank was linked
 * in that Link session; if not yet, the link stays pending (they may still be
 * on Plaid's page) and nothing is said.
 */
async function resume(db: postgres.Sql, actor: Actor) {
  const [pending] = await db`select * from connections where member_id = ${actor.id} and provider = 'plaid' and status = 'pending' and code is null and link_token is not null and created_at > now() - interval '1 hour' order by created_at desc limit 1`;
  if (!pending) return Response.json({ connected: false, pending: false, line: '' });
  if (!(await linkedIn(pending.link_token))) return Response.json({ connected: false, pending: true, line: '' });
  // Claimed once: a second resume, or Plaid's late redirect, finds nothing left to finish.
  const [c] = await db`update connections set code = 'plaid', state = null, updated_at = now() where id = ${pending.id} and status = 'pending' and code is null returning *`;
  if (!c) return Response.json({ connected: false, pending: false, line: '' });
  await db`update connections set code = null, updated_at = now() where id = ${c.id}`;
  return finishRow(db, actor, c, true);
}

/** `resumed`: finished by Wealth asking, because Plaid's page never sent the member back. */
async function finishRow(db: postgres.Sql, actor: Actor, c: postgres.Row, resumed: boolean) {
  const site = siteUrl() || '';
  try {
    if (c.provider === 'plaid') {
      const done = await finishPlaid(db, actor, c);
      if (!done) {
        await db`delete from connections where id = ${c.id}`;
        return Response.json({ connected: false, line: 'Nothing was connected.' });
      }
      await capture(actor.id, 'bank_connected', { accounts: done.accounts, cards: done.cards, provider: 'plaid', resumed });
      return Response.json({ connected: true, line: done.line });
    }
    const tokens = await exchangeCode(site, c.code);
    const { holdings, bank } = await holdingsAt(tokens.accessToken);
    const line = await writeIntoPlan(db, actor.id, holdings);
    await db`update connections set status = 'active', bank = ${bank || null}, access_token = ${tokens.accessToken}, access_expires_at = ${tokens.expiresAt},
      refresh_token = ${tokens.refreshToken}, consent_expires_at = now() + make_interval(days => ${CONSENT_DAYS}), accounts = ${holdings.length}, refs = ${holdings.map((h) => h.ref)},
      last_synced_at = now(), last_error = null, updated_at = now() where id = ${c.id}`;
    await capture(actor.id, 'bank_connected', { accounts: holdings.length, cards: holdings.filter((h) => h.kind === 'debt').length, provider: 'truelayer' });
    return Response.json({ connected: true, line });
  } catch (e) {
    console.error('connect: finish failed', (e as Error).message);
    if (c.provider === 'plaid') await removeLink(db, c.id);
    else await db`delete from connections where id = ${c.id}`;
    if (e instanceof HttpError) throw e;
    throw new HttpError(502, 'Your bank didn’t connect. Try again in a minute, or import a file instead.');
  }
}

async function read(db: postgres.Sql, actor: Actor, body: { files?: unknown; text?: unknown }) {
  if (!readingConfigured()) throw new HttpError(503, 'Reading statements isn’t switched on yet.');
  const files = (Array.isArray(body.files) ? body.files : []).slice(0, 4).filter((f: any): f is ReadFile => f && READ_TYPES.includes(f.mediaType) && typeof f.data === 'string' && f.data.length > 0);
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 20_000) : '';
  if (!files.length && !text) throw new HttpError(400, 'Add a statement, a screenshot or some text first.');
  if (files.reduce((n, f) => n + f.data.length, 0) > MAX_BASE64) throw new HttpError(413, 'That’s too big to read in one go. Try one page or one screenshot at a time.');
  const [{ n }] = await db`select count(*)::int as n from statement_reads where member_id = ${actor.id} and created_at > now() - interval '1 day'`;
  if (n >= READS_A_DAY()) throw new HttpError(429, 'That’s today’s reading used up. Try again tomorrow, or import a file.');
  await db`insert into statement_reads (member_id) values (${actor.id})`;
  const lines = await readStatements(files, text);
  await capture(actor.id, 'statement_read', { files: files.length, pdf: files.some((f) => f.mediaType === 'application/pdf'), text: !!text, accounts: lines.length });
  return Response.json({ lines });
}

export const POST = handle(async (req) => {
  const actor = await actorFrom(req);
  if (actor.role !== 'member') throw new HttpError(403, 'Accounts are brought in from the app.');
  const body = (await req.json().catch(() => null)) as { action?: string; returnTo?: unknown; id?: unknown; state?: unknown; files?: unknown; text?: unknown } | null;
  const db = sql();

  if (body?.action === 'read') return read(db, actor, body);

  if (body?.action === 'remove') {
    if (typeof body.id !== 'string') throw new HttpError(400, 'Expected { action: remove, id }');
    const c = await removeLink(db, body.id, actor.id);
    if (!c) throw new HttpError(404, 'That bank isn’t linked.');
    const [plan] = await db`select id, data from plans where member_id = ${actor.id} and kind = 'base' order by updated_at desc limit 1`;
    if (plan && c.refs?.length) await db`update plans set data = ${db.json(unlinked(plan.data, c.refs) as any)}, updated_at = now() where id = ${plan.id}`;
    return Response.json({ removed: true });
  }

  const via = bankProvider();
  if (!via && body?.action !== 'finish' && body?.action !== 'resume' && body?.action !== 'sync') throw new HttpError(503, 'Connecting a bank isn’t switched on yet.');
  const site = siteUrl() || new URL(req.url).origin;

  if (body?.action === 'start') {
    const [plan] = await db`select 1 from plans where member_id = ${actor.id} and kind = 'base' limit 1`;
    if (!plan) throw new HttpError(409, 'Build your plan first, then connect your bank.');
    const state = randomBytes(24).toString('hex');
    // A request not finished within the hour is tidied away the next time one starts.
    await db`delete from connections where member_id = ${actor.id} and status = 'pending' and created_at < now() - interval '1 hour'`;
    const id = newId();
    const returnTo = safeReturn(site, body.returnTo);
    if (via === 'plaid') {
      const { url, linkToken } = await linkFor(actor.id, withParams(`${site}/api/connect`, { state, via: 'plaid' }));
      await db`insert into connections (id, member_id, provider, state, return_to, link_token) values (${id}, ${actor.id}, 'plaid', ${state}, ${returnTo}, ${linkToken})`;
      await capture(actor.id, 'bank_connect_started', { provider: 'plaid' });
      return Response.json({ url });
    }
    await db`insert into connections (id, member_id, state, return_to) values (${id}, ${actor.id}, ${state}, ${returnTo})`;
    await capture(actor.id, 'bank_connect_started', { provider: 'truelayer' });
    return Response.json({ url: authLink(site, state) });
  }

  if (body?.action === 'finish') return finish(db, actor, body.state);
  if (body?.action === 'resume') return resume(db, actor);

  if (body?.action === 'sync') {
    const linked = await db`select id from connections where member_id = ${actor.id} and status in ('active', 'error') and (refresh_token is not null or (provider = 'plaid' and access_token is not null))`;
    let ok = 0;
    let accounts = 0;
    for (const { id } of linked) {
      const r = await syncOne(db, id);
      if (r) {
        ok++;
        accounts += r.accounts;
      }
    }
    await capture(actor.id, 'bank_synced', { banks: linked.length, accounts, ok });
    const line = !linked.length ? 'No banks linked yet.' : ok ? `Balances up to date: ${accounts} account${accounts === 1 ? '' : 's'}.` : 'Your bank didn’t answer. Try again in a while, or reconnect it.';
    return Response.json({ line });
  }

  throw new HttpError(400, 'Expected { action: start, finish, resume, sync, remove or read }');
});

/** A link gone: the row deleted (its refs returned, to hand its accounts back), and a Plaid one removed at Plaid too, so it stops reading the bank. */
async function removeLink(db: postgres.Sql, id: string, memberId?: string): Promise<{ refs: string[] } | null> {
  const [c] = memberId ? await db`delete from connections where id = ${id} and member_id = ${memberId} returning refs, provider, access_token` : await db`delete from connections where id = ${id} returning refs, provider, access_token`;
  if (!c) return null;
  if (c.provider === 'plaid' && c.access_token) await removeItem(c.access_token).catch((e) => console.error('connect: plaid remove failed', (e as Error).message));
  return { refs: c.refs ?? [] };
}

/**
 * TrueLayer's answer, or Plaid's Link page done. The code is held on the request, never used here: the
 * member who asked finishes it signed in (action 'finish'), so a consent link
 * sent to someone else can't put their bank in another account.
 */
export const GET = handle(async (req) => {
  const url = new URL(req.url);
  const state = url.searchParams.get('state') ?? '';
  const site = siteUrl() || url.origin;
  if (!state) return Response.redirect(`${site}/wealth`, 302);
  const db = sql();
  const [c] = await db`select id, return_to, provider from connections where state = ${state} and status = 'pending' and code is null and created_at > now() - interval '1 hour'`;
  if (!c) return Response.redirect(withParams(`${site}/wealth`, { bank: 'expired' }), 302);
  const back = c.return_to || `${site}/wealth`;
  // Plaid's Link page comes back with nothing to hold (the link token is on the row already): the member finishes it, and learns there whether a bank was linked.
  const code = c.provider === 'plaid' ? 'plaid' : url.searchParams.get('code');
  if (!code || url.searchParams.get('error')) {
    await db`delete from connections where id = ${c.id}`;
    return Response.redirect(withParams(back, { bank: 'cancelled' }), 302);
  }
  await db`update connections set code = ${code.slice(0, 2000)}, updated_at = now() where id = ${c.id}`;
  return Response.redirect(withParams(back, { bank: 'finish', state }), 302);
});
