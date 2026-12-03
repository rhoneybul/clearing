import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { apiBase, demoAllowed, isWeb } from './config';
import { mediaBody, type PickedMedia } from './media';
import { pageSide, sideHeaders, storageKeyOf, type Side } from './side';
import type { HeldLink } from './tappLink';
import type { LngLat, Profile, Snapped } from './routes';
import type { Line } from './finance/accounts';
import { EMPTY_DB, newId, type AiChat, type DB, type Role, type User } from './types';

/**
 * Where the app's data lives, and how people sign in.
 *  - 'api': the backend (/api over Postgres) with Supabase Auth email login.
 *    Used whenever /api/health reports a database and login settings.
 *  - 'local': demo mode. The device keeps the whole snapshot and accounts need
 *    no password, for local dev and unconfigured previews.
 * The app never talks to the database directly.
 */
export type Table = keyof DB;
export type Mode = 'api' | 'local';
export interface ProfileInput {
  name: string;
  /** On the dashboard only, where a coach's account is made (COACH_CODE). */
  coachCode?: string;
}
/** admin: the login is one of the team's, so the app links to the dashboard. notTeam: the dashboard refused a login that isn't. */
export type Who = { user: User; admin?: boolean } | { needsProfile: true; email: string } | { notTeam: true } | null;

/** Which integrations the server has switched on, with their public settings (from /api/health). */
export interface Integrations {
  billing: { priceCents: number; currency: string } | null;
  posthog: { key: string; host: string } | null;
  sentry: { dsn: string } | null;
  email: boolean;
  ai: boolean;
  google: boolean;
  /** Sign in with Apple: Supabase's Apple provider is on (the iPhone app only). */
  apple: boolean;
  push: boolean;
  /** The team's Slack pings (docs/SLACK.md): whether a webhook is set, never its URL. */
  slack: boolean;
  /** Tapp's share links: the two tokens its SDK starts with in the iOS and Android apps. */
  tapp: { authToken: string; tappToken: string } | null;
  /** Maps (Mapbox): the public token the route map draws with (docs/ROUTES.md). */
  maps: { token: string } | null;
  /** Open Banking (Plaid or TrueLayer, docs/CONNECTIONS.md): whether members can link their banks and cards. */
  banks: boolean;
  /** Which provider links them, named in the privacy policy; null while off (and from servers before Plaid). */
  banksVia?: 'plaid' | 'truelayer' | null;
  /** The feature flags the team flips in PostHog, by the name the code uses (FLAGS in api/_lib/flags.ts, docs/FLAGS.md); a flag not here is off (flagOn in src/lib/flags.ts). */
  flags: Record<string, boolean>;
}
export const NO_INTEGRATIONS: Integrations = { billing: null, posthog: null, sentry: null, email: false, ai: false, google: false, apple: false, push: false, slack: false, tapp: null, maps: null, banks: false, banksVia: null, flags: {} };

/** The private Storage bucket for members' and coaches' videos, photos and voice notes. */
export const MEDIA_BUCKET = 'member-media';

export interface Backend {
  mode: Mode;
  /** The app's login or the dashboard's (src/lib/side.ts). */
  side: Side;
  integrations: Integrations;
  load(): Promise<DB>;
  whoAmI(): Promise<Who>;
  /** On the dashboard a new login makes no profile here: whether it's the team's decides (GET /api/accounts). */
  signUp(email: string, password: string, p: ProfileInput): Promise<{ user: User } | { confirmEmail: true } | { signedUp: true }>;
  signIn(email: string, password: string): Promise<Who>;
  createProfile(p: ProfileInput): Promise<User>;
  signOut(): Promise<void>;
  upsertMany<T extends { id: string }>(table: Table, records: T[]): Promise<void>;
  remove(table: Table, id: string): Promise<void>;
  deleteAccount(): Promise<void>;
  /** Pro: a Stripe page to go to (checkout to buy, portal to manage). */
  billing(action: 'checkout' | 'portal', returnUrl: string): Promise<string>;
  /** Owner only: give a member Pro, or take it back. */
  setPlan(memberId: string, plan: 'pro' | 'free'): Promise<void>;
  /** The AI assistant (Pro). */
  ask(question: string): Promise<AiChat>;
  /** The points joined by the roads, for the route map (api/route.ts): each leg on a road, or straight with why. */
  snapRoute(points: LngLat[], profile: Profile): Promise<Snapped>;
  /** Open Banking (api/connect.ts): the bank's consent page to send the member to, a sync of every bank linked, and unlinking one. */
  connectBank(returnTo: string): Promise<string>;
  syncBanks(): Promise<{ line: string }>;
  removeBank(id: string): Promise<void>;
  /** The bank's answer finished by the member who asked (the state it came back with). */
  /** `connected: false` when the member left the bank's page without linking one (Plaid); older servers send no `connected`. */
  finishBank(state: string): Promise<{ line: string; connected?: boolean }>;
  /** A Plaid link left half done (Plaid's page never sent the member back) finished if a bank was linked; `pending` while they may still be on Plaid's page. */
  resumeBank(): Promise<{ line: string; connected?: boolean; pending?: boolean }>;
  /** Accounts read by AI from statements, screenshots or copied text (files as base64), for the member to check. */
  readStatements(input: { files: { mediaType: string; data: string }[]; text: string }): Promise<{ lines: Line[] }>;
  /** Uploads a video, photo or voice note into the caller's own folder; returns its path. */
  uploadMedia(media: PickedMedia): Promise<string>;
  /** A link that plays a file for the next hour (if the caller may see it). */
  mediaUrl(path: string): Promise<string>;
  removeMedia(path: string): Promise<void>;
  /** Owner only: a member's coach (null for none). */
  assignCoach(memberId: string, coachId: string | null): Promise<void>;
  /** Owner only: a member goes through onboarding again (their level and answers cleared). */
  resetOnboarding(memberId: string): Promise<void>;
  /** Owner only: a member's or coach's account and login, deleted for good. */
  removeAccount(memberId: string): Promise<void>;
  /** The caller's invite link (Tapp; null while it's off) and how many have joined through it. */
  invite(): Promise<{ link: string | null; joined: number }>;
  /** Hands the server what the link this phone installed through named (src/lib/tapp.native.ts). */
  claim(link: HeldLink): Promise<{ outcome: string }>;
  /** Web only: off to Google and back to / signed in (a first sign-in finishes its profile). */
  signInWithGoogle(): Promise<void>;
  /** The apps: signs in with an ID token from Apple or Google (src/lib/nativeSignIn.native.tsx), then who that is. */
  signInWithIdToken(provider: 'apple' | 'google', token: string, nonce?: string): Promise<Who>;
  /** Demo mode only: keep the whole snapshot on the device. */
  persist?(db: DB): Promise<void>;
}

/** Which app is asking, so the dashboard shows where each person was last (api/_lib/seen.ts). */
const CLIENT: Record<string, string> = { 'x-app-platform': Platform.OS, ...(Constants.expoConfig?.version ? { 'x-app-version': Constants.expoConfig.version } : {}) };

// ---------------------------------------------------------------------------
// API backend (Supabase Auth + /api)
// ---------------------------------------------------------------------------
function apiBackend(auth: SupabaseClient, integrations: Integrations, side: Side): Backend {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const { data } = await auth.auth.getSession();
    const token = data.session?.access_token;
    const res = await fetch(apiBase() + path, {
      ...init,
      headers: { 'content-type': 'application/json', ...CLIENT, ...sideHeaders(side), ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.headers ?? {}) },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(body.error ?? `Request failed (${res.status})`), { status: res.status, body });
    return body as T;
  }

  async function whoAmI(): Promise<Who> {
    const { data } = await auth.auth.getSession();
    if (!data.session) return null;
    try {
      const { user, admin } = await request<{ user: User; admin?: boolean }>('/api/accounts');
      return { user, admin };
    } catch (e: any) {
      if (e.status === 404 && e.body?.needsProfile) return { needsProfile: true, email: e.body.email };
      if (e.status === 403 && (e.body?.notTeam || side === 'dashboard')) {
        await auth.auth.signOut({ scope: 'local' });
        return { notTeam: true };
      }
      if (e.status === 401) {
        await auth.auth.signOut({ scope: 'local' });
        return null;
      }
      throw e;
    }
  }
  const createProfile = async (p: ProfileInput) => (await request<{ user: User }>('/api/accounts', { method: 'POST', body: JSON.stringify(p) })).user;

  return {
    mode: 'api',
    side,
    integrations,
    billing: async (action, returnUrl) => (await request<{ url: string }>('/api/billing', { method: 'POST', body: JSON.stringify({ action, returnUrl }) })).url,
    setPlan: async (memberId, plan) => void (await request('/api/accounts', { method: 'POST', body: JSON.stringify({ action: 'plan', memberId, plan }) })),
    ask: async (question) => (await request<{ chat: AiChat }>('/api/ai', { method: 'POST', body: JSON.stringify({ question }) })).chat,
    snapRoute: (points, profile) => request<Snapped>('/api/route', { method: 'POST', body: JSON.stringify({ points, profile }) }),
    connectBank: async (returnTo) => (await request<{ url: string }>('/api/connect', { method: 'POST', body: JSON.stringify({ action: 'start', returnTo }) })).url,
    syncBanks: () => request<{ line: string }>('/api/connect', { method: 'POST', body: JSON.stringify({ action: 'sync' }) }),
    removeBank: async (id) => void (await request('/api/connect', { method: 'POST', body: JSON.stringify({ action: 'remove', id }) })),
    finishBank: (state) => request<{ line: string; connected?: boolean }>('/api/connect', { method: 'POST', body: JSON.stringify({ action: 'finish', state }) }),
    resumeBank: () => request<{ line: string; connected?: boolean; pending?: boolean }>('/api/connect', { method: 'POST', body: JSON.stringify({ action: 'resume' }) }),
    readStatements: (input) => request<{ lines: Line[] }>('/api/connect', { method: 'POST', body: JSON.stringify({ action: 'read', ...input }) }),
    async uploadMedia(media) {
      const { data } = await auth.auth.getUser();
      if (!data.user) throw new Error('Sign in first');
      const path = `${data.user.id}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.${media.ext}`;
      const { error } = await auth.storage.from(MEDIA_BUCKET).upload(path, await mediaBody(media), { contentType: media.mimeType, upsert: false });
      if (error) throw new Error(/exceed|too large|payload/i.test(error.message) ? 'That file is too big. Try a shorter clip.' : error.message);
      return path;
    },
    async mediaUrl(path) {
      const { data, error } = await auth.storage.from(MEDIA_BUCKET).createSignedUrl(path, 3600);
      if (error || !data) throw new Error('That file can’t be played.');
      return data.signedUrl;
    },
    async removeMedia(path) {
      await auth.storage.from(MEDIA_BUCKET).remove([path]);
    },
    assignCoach: async (memberId, coachId) => void (await request('/api/accounts', { method: 'POST', body: JSON.stringify({ action: 'assign', memberId, coachId }) })),
    resetOnboarding: async (memberId) => void (await request('/api/accounts', { method: 'POST', body: JSON.stringify({ action: 'reset', memberId }) })),
    removeAccount: async (memberId) => void (await request('/api/accounts', { method: 'POST', body: JSON.stringify({ action: 'remove', memberId }) })),
    invite: () => request<{ link: string | null; joined: number }>('/api/accounts', { method: 'POST', body: JSON.stringify({ action: 'invite' }) }),
    claim: (link) => request<{ outcome: string }>('/api/accounts', { method: 'POST', body: JSON.stringify({ action: 'claim', ...link }) }),
    async signInWithGoogle() {
      const { error } = await auth.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: side === 'dashboard' ? `${window.location.origin}/admin` : window.location.origin } });
      if (error) throw error;
    },
    async signInWithIdToken(provider, token, nonce) {
      const { error } = await auth.auth.signInWithIdToken({ provider, token, ...(nonce ? { nonce } : {}) });
      if (error) throw new Error(error.message);
      return whoAmI();
    },
    load: () => request<DB>('/api/data').then((db) => ({ ...EMPTY_DB, ...db })),
    whoAmI,
    async signUp(email, password, p) {
      const { data, error } = await auth.auth.signUp({ email, password, options: { emailRedirectTo: isWeb ? `${window.location.origin}${side === 'dashboard' ? '/admin' : ''}` : apiBase() || undefined } });
      if (error) throw error;
      if (!data.session) return { confirmEmail: true };
      if (side === 'dashboard') return { signedUp: true };
      return { user: await createProfile(p) };
    },
    async signIn(email, password) {
      const { error } = await auth.auth.signInWithPassword({ email, password });
      if (error) throw new Error(/invalid login/i.test(error.message) ? 'That email and password don’t match.' : error.message);
      return whoAmI();
    },
    createProfile,
    // Local only: the app and the dashboard are the same Supabase user, and a global sign-out would end the other side's session too.
    signOut: async () => void (await auth.auth.signOut({ scope: 'local' })),
    upsertMany: async (table, records) => void (await request('/api/data', { method: 'POST', body: JSON.stringify({ collection: table, records }) })),
    remove: async (table, id) => void (await request(`/api/data?collection=${table}&id=${encodeURIComponent(id)}`, { method: 'DELETE' })),
    async deleteAccount() {
      await request('/api/accounts', { method: 'DELETE' });
      await auth.auth.signOut({ scope: 'local' });
    },
  };
}

// ---------------------------------------------------------------------------
// Demo mode: everything on the device
// ---------------------------------------------------------------------------
const KEY = 'clearing:db';
/** Who is signed in on this device in demo mode: each side its own. */
const meKey = (side: Side) => (side === 'dashboard' ? 'clearing:me:dashboard' : 'clearing:me');

function localBackend(side: Side): Backend {
  const read = async (): Promise<DB> => ({ ...EMPTY_DB, ...JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') });
  const write = (db: DB) => AsyncStorage.setItem(KEY, JSON.stringify(db));
  const ME = meKey(side);
  const meId = () => AsyncStorage.getItem(ME);
  async function signInAs(email: string, p?: ProfileInput): Promise<{ user: User }> {
    const db = await read();
    // Demo mode's dashboard lets anyone in as the team; the app makes members.
    const role: Role = side === 'dashboard' ? 'owner' : 'member';
    let user = db.users.find((u) => u.email === email.toLowerCase() && u.role === role);
    if (!user) {
      if (!p && side === 'app') throw new Error('No account with that email on this device. Create one.');
      user = { id: newId('usr'), role, name: p?.name || 'The team', email: email.toLowerCase(), createdAt: new Date().toISOString() };
      db.users.push(user);
      await write(db);
    }
    await AsyncStorage.setItem(ME, user.id);
    return { user };
  }
  const off = async (): Promise<never> => {
    throw new Error('That needs the real backend: it isn’t available in demo mode.');
  };
  return {
    mode: 'local',
    side,
    integrations: NO_INTEGRATIONS,
    billing: off,
    ask: off,
    snapRoute: off,
    connectBank: off,
    syncBanks: off,
    removeBank: off,
    finishBank: off,
    resumeBank: off,
    readStatements: off,
    uploadMedia: off,
    mediaUrl: off,
    removeMedia: async () => {},
    async assignCoach(memberId, coachId) {
      const db = await read();
      db.users = db.users.map((u) => (u.id === memberId ? { ...u, coachId: coachId ?? undefined } : u));
      await write(db);
    },
    async resetOnboarding(memberId) {
      const db = await read();
      db.users = db.users.map((u) => (u.id === memberId ? { ...u, level: undefined, assessment: undefined, assessedAt: undefined, onboarding: undefined } : u));
      await write(db);
    },
    async removeAccount(memberId) {
      const db = await read();
      const mine = <T extends { memberId: string }>(rows: T[]) => rows.filter((r) => r.memberId !== memberId);
      await write({ ...db, users: db.users.filter((u) => u.id !== memberId), entries: mine(db.entries), scores: mine(db.scores), checkins: mine(db.checkins), progress: mine(db.progress), ai: mine(db.ai), saved: mine(db.saved), devices: mine(db.devices), routes: mine(db.routes), plans: mine(db.plans), connections: mine(db.connections) });
    },
    signInWithGoogle: off,
    signInWithIdToken: off,
    invite: async () => ({ link: null, joined: 0 }),
    claim: async () => ({ outcome: 'unknown' }),
    async setPlan(memberId, plan) {
      const db = await read();
      db.users = db.users.map((u) => (u.id === memberId ? { ...u, plan, planSource: plan === 'pro' ? 'owner' : undefined } : u));
      await write(db);
    },
    load: read,
    async whoAmI() {
      const id = await meId();
      // Only this side's account: a demo member is never the team, nor the other way round.
      const user = id ? (await read()).users.find((u) => u.id === id && (u.role === 'member') === (side === 'app')) : undefined;
      return user ? { user } : null;
    },
    signUp: (email, _password, p) => signInAs(email, p),
    signIn: (email) => signInAs(email),
    async createProfile() {
      throw new Error('Not used in demo mode');
    },
    signOut: () => AsyncStorage.removeItem(ME),
    async upsertMany(table, records) {
      const db = await read();
      const list = db[table] as unknown as { id: string }[];
      for (const r of records) {
        const i = list.findIndex((x) => x.id === r.id);
        if (i >= 0) list[i] = { ...list[i], ...r };
        else list.push(r);
      }
      await write(db);
    },
    async remove(table, id) {
      const db = await read();
      (db as any)[table] = (db[table] as { id: string }[]).filter((x) => x.id !== id);
      await write(db);
    },
    async deleteAccount() {
      const id = await meId();
      const db = await read();
      await write({ users: db.users.filter((u) => u.id !== id), entries: db.entries.filter((e) => e.memberId !== id), scores: db.scores.filter((s) => s.memberId !== id), checkins: db.checkins.filter((s) => s.memberId !== id), progress: db.progress.filter((s) => s.memberId !== id), ai: db.ai.filter((s) => s.memberId !== id), saved: db.saved.filter((s) => s.memberId !== id), devices: db.devices.filter((s) => s.memberId !== id), routes: db.routes.filter((s) => s.memberId !== id), plans: db.plans.filter((s) => s.memberId !== id), connections: db.connections.filter((s) => s.memberId !== id) });
      await AsyncStorage.removeItem(ME);
    },
    persist: write,
  };
}

/** What a published app or site says when it can't reach the server (it never falls back to demo mode). */
export const UNREACHABLE = 'We can’t reach the server right now. Check your connection and try again.';

type Health = { db: string; auth: { url: string; key: string } | null; integrations?: Integrations };

/**
 * Picks the backend from what /api/health reports: a database and login
 * settings mean the real one. Demo mode only while developing
 * (`demoAllowed`); a published app or site tries a few times, then throws
 * UNREACHABLE, so nothing anyone does is ever kept only on the device.
 */
export async function connect(side: Side = pageSide(), { tries = 3, wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)) } = {}): Promise<Backend> {
  for (let attempt = 0; attempt < tries; attempt++) {
    const health = (await fetch(`${apiBase()}/api/health`)
      .then((r) => r.json())
      .catch(() => null)) as Health | null;
    if (health?.db === 'ok' && health.auth)
      return apiBackend(
        // In the apps the session is kept in AsyncStorage; on the web, in the browser's storage, the dashboard's under its own key.
        createClient(health.auth.url, health.auth.key, { auth: { persistSession: true, detectSessionInUrl: isWeb, storage: isWeb ? undefined : AsyncStorage, ...storageKeyOf(side) } }),
        { ...NO_INTEGRATIONS, ...health.integrations, flags: { ...health.integrations?.flags } },
        side,
      );
    // No backend while developing (plain `expo start`, a local export): demo mode.
    if (demoAllowed()) return localBackend(side);
    if (attempt < tries - 1) await wait(1000 * 2 ** attempt);
  }
  throw new Error(UNREACHABLE);
}
