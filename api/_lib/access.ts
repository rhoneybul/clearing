/**
 * Who is calling, and what may they do. The app sends the Supabase Auth
 * access token; the server verifies it, finds the account linked to that
 * login, and decides access: members only their own rows, coaches their own
 * members' (accounts.coach_id), the owner everything.
 *
 * The app and the dashboard are two logins: the app's
 * requests are a member's, and the dashboard's say so in SIDE_HEADER. One
 * Supabase login can have an account on each side. On the app side it's
 * always a member's; on the dashboard's, the team's (role owner) for an email
 * in OWNER_EMAIL, confirmed, else a coach's (made with COACH_CODE).
 */
import { bearer, userFromToken, type AuthUser } from './auth.js';
import { HttpError, sql, toRecord } from './db.js';

export type Role = 'member' | 'coach' | 'owner';

export interface Actor {
  id: string;
  role: Role;
  /** Pro now: from Stripe or given by the owner, while plan_until is empty or ahead. */
  pro: boolean;
  /** The Supabase Auth user id: the caller's own folder in media storage. */
  authId: string;
}

type PlanRow = { plan?: string | null; plan_until?: Date | string | null };
/** The plan an account has now: Pro counts while plan_until is empty or still ahead. */
export const planOf = (row: PlanRow): 'free' | 'pro' => (row.plan === 'pro' && (!row.plan_until || new Date(row.plan_until).getTime() > Date.now()) ? 'pro' : 'free');

/** Paid features need Pro (owners and coaches always have them). */
export function requirePro(actor: Actor) {
  if (actor.role === 'member' && !actor.pro) throw new HttpError(402, 'That’s part of Pro.');
}

export const isOwner = (a: Actor) => a.role === 'owner';
/** The owner or a coach: the people who see and answer members. */
export const isStaff = (a: Actor) => a.role === 'owner' || a.role === 'coach';

export async function authUserFrom(req: Request): Promise<AuthUser> {
  return userFromToken(bearer(req));
}

/** Sent by the dashboard (src/lib/side.ts) on every request; the app sends none. */
export const SIDE_HEADER = 'x-app-side';
export type Side = 'app' | 'dashboard';
export const sideOf = (req: Request): Side => (req.headers.get(SIDE_HEADER) === 'dashboard' ? 'dashboard' : 'app');

/** The roles each side's account can have: a member's in the app, the team's or a coach's on the dashboard. */
export const ROLES_ON: Record<Side, readonly Role[]> = { app: ['member'], dashboard: ['owner', 'coach'] };

/** OWNER_EMAIL: the team's emails, comma-separated, who may open the dashboard. Not a secret: it counts only once Supabase has confirmed the email. */
export const adminEmails = () =>
  (process.env.OWNER_EMAIL ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

/** Whether this login is one of the team's, so may open the dashboard. */
export const isAdmin = (user: AuthUser) => user.confirmed && adminEmails().includes(user.email);

/** The login's account on this side (null for none yet). The team's account counts only while its email is in OWNER_EMAIL; else a coach's, if it has one. */
export async function accountFor(user: AuthUser, side: Side) {
  const roles = ROLES_ON[side].filter((r) => r !== 'owner' || isAdmin(user));
  const rows = await sql()`select * from accounts where auth_user_id = ${user.id} and role = any(${roles as Role[]}) order by (role = 'owner') desc limit 1`;
  if (rows.length) return toRecord('users', rows[0]);
  if (side === 'dashboard' && !isAdmin(user)) {
    const [team] = await sql()`select 1 from accounts where auth_user_id = ${user.id} and role = 'owner'`;
    if (team) throw new HttpError(403, 'This dashboard is for the team.');
  }
  return null;
}

export async function actorFrom(req: Request): Promise<Actor> {
  const user = await authUserFrom(req);
  const account = (await accountFor(user, sideOf(req))) as { id: string; role: Role; plan?: string; planUntil?: string } | null;
  if (!account) throw new HttpError(403, 'Finish setting up your account first');
  return { id: account.id, role: account.role, pro: planOf({ plan: account.plan, plan_until: account.planUntil }) === 'pro', authId: user.id };
}

export function requireOwner(actor: Actor) {
  if (!isOwner(actor)) throw new HttpError(403, 'Only the owner can do that');
}

/**
 * A role's code from the environment. Unset, local dev takes the default;
 * on Vercel (production, and previews, which share its database) there is
 * none, so nobody can claim the role with the code printed in the template.
 */
const roleCode = (value: string | undefined, devDefault: string) => (value || (process.env.VERCEL_ENV ? '' : devDefault)).trim().toLowerCase();

/** Set COACH_CODE in production to let coaches sign up; unset there, nobody can. */
export const coachCode = () => roleCode(process.env.COACH_CODE, 'coach-me');

export function requireCoachCode(code: unknown) {
  if (typeof code !== 'string' || !coachCode() || code.trim().toLowerCase() !== coachCode()) throw new HttpError(403, 'That coach code isn’t right.');
}
