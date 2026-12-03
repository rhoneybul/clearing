/**
 * The switches the team flips without a deploy, kept as feature flags in the
 * app's PostHog project (docs/FLAGS.md), after Naz's (server/flags.js) and
 * Aulo's. The API asks PostHog's /flags endpoint as one distinct id, so a
 * flag is on for everyone or no one, and keeps the answer for half a minute.
 * PostHog out of reach keeps the last answer it gave; with none, or with no
 * POSTHOG_KEY, every flag reads off. The apps never ask PostHog for flags
 * themselves: they read them from /api/health (integrations.flags).
 */
import { BUNDLE_ID } from './app.js';

/**
 * Each flag's key in PostHog, by the name the code uses, e.g.
 * `newOnboarding: 'new-onboarding'`. Add a row to docs/FLAGS.md with each.
 */
export const FLAGS = {} as const satisfies Record<string, string>;

type Keys = Record<string, string>;
export type FlagState<K extends Keys = typeof FLAGS> = Record<keyof K, boolean>;
export type FlagName = keyof typeof FLAGS;

const FRESH_MS = 30_000;
const TIMEOUT_MS = 2_000;

/** Every flag off. */
export const allOff = <K extends Keys>(keys: K): FlagState<K> => Object.fromEntries(Object.keys(keys).map((name) => [name, false])) as FlagState<K>;

/** The PostHog keys that came back enabled, from a /flags?v=2 answer. */
export function enabledKeys(body: unknown): Set<string> {
  const flags = (body as { flags?: Record<string, { enabled?: boolean }> } | null)?.flags;
  if (!flags || typeof flags !== 'object') return new Set();
  return new Set(Object.entries(flags).filter(([, f]) => f?.enabled === true).map(([key]) => key));
}

/** Each of the app's flags, on or off, from the keys PostHog has on. */
export const flagStateFrom = <K extends Keys>(keys: K, on: Set<string>): FlagState<K> =>
  Object.fromEntries(Object.entries(keys).map(([name, key]) => [name, on.has(key)])) as FlagState<K>;

type Env = Record<string, string | undefined>;
type Fetch = (url: string, init: RequestInit) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface Flags<K extends Keys = typeof FLAGS> {
  /** Every flag, on or off: asked again once the last answer is half a minute old, one ask at a time. */
  current(): Promise<FlagState<K>>;
}

export function createFlags<K extends Keys = typeof FLAGS>({
  keys = FLAGS as unknown as K,
  env = process.env as Env,
  fetchImpl = fetch as unknown as Fetch,
  now = () => Date.now(),
  distinctId = `${BUNDLE_ID}:api`,
  onError = (e: unknown) => console.warn('flags:', (e as Error).message),
}: { keys?: K; env?: Env; fetchImpl?: Fetch; now?: () => number; distinctId?: string; onError?: (e: unknown) => void } = {}): Flags<K> {
  let known = allOff(keys);
  let askedAt = -Infinity;
  let asking: Promise<void> | null = null;

  async function ask(key: string) {
    const host = (env.POSTHOG_HOST || 'https://us.i.posthog.com').replace(/\/$/, '');
    const res = await fetchImpl(`${host}/flags?v=2`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ api_key: key, distinct_id: distinctId }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`PostHog flags ${res.status}`);
    const body = (await res.json()) as { errorsWhileComputingFlags?: boolean };
    if (body?.errorsWhileComputingFlags) throw new Error('PostHog flags came back incomplete');
    known = flagStateFrom(keys, enabledKeys(body));
  }

  return {
    async current() {
      const key = env.POSTHOG_KEY;
      if (!key || !Object.keys(keys).length) return allOff(keys);
      if (now() - askedAt < FRESH_MS) return known;
      asking ??= ask(key)
        .catch(onError)
        .finally(() => {
          askedAt = now();
          asking = null;
        });
      await asking;
      return known;
    },
  };
}

let flags: Flags = createFlags();

/** The flags the API reads, every route the same one. */
export const currentFlags = () => flags.current();
export const flagOn = async (name: FlagName) => (await flags.current())[name];

/** Tests only: put flags of the test's own in place (createFlags with a fake fetch, or a fixed answer). */
export function useFlags(next: Flags | FlagState) {
  flags = 'current' in next ? (next as Flags) : { current: async () => next as FlagState };
}
