/**
 * The app's side of the feature flags (docs/FLAGS.md): the server reads them
 * from PostHog (api/_lib/flags.ts) and hands them over in /api/health as
 * integrations.flags. Plain TypeScript, tested in Node (tests/flags.test.ts).
 */

/** Whether a feature flag is on: off until the server says so. */
export const flagOn = (integrations: { flags?: Record<string, boolean> }, name: string) => integrations.flags?.[name] === true;
