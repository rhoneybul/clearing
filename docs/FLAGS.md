# Feature flags

The switches the team flips without a deploy are feature flags in the app's PostHog project, the one `POSTHOG_KEY` points at (after Naz's `server/flags.js` and Aulo's).
The API reads them (`api/_lib/flags.ts`) and reports them in `/api/health` as `integrations.flags`, so the web app and every installed iPhone and Android app follow them with nothing to release.
The apps never ask PostHog for flags themselves: they read `flagOn(integrations, name)` from `src/lib/flags.ts`.
The template ships with no flags; with none, PostHog is never asked.

| Flag | On | Also needs | Read by |
| -- | -- | -- | -- |

## Adding a flag

1. Add its key to `FLAGS` in `api/_lib/flags.ts`, by the name the code uses (`newHome: 'new-home'`), and a row to the table above.
2. Read it with `flagOn('newHome')` in the route that needs it, and with `flagOn(integrations, 'newHome')` in the app.
3. Test the route with it on and off: `useFlags({ newHome: true })` puts a test's own answer in place.

## Creating and flipping one

PostHog → Feature flags → New feature flag.
Use the key exactly as in `FLAGS`, a release condition of **all users at 100%**, and no payload.
The API asks as a single id (the app's bundle id, then `:api`), so a flag is on for everyone or no one: a rollout percentage, a cohort or a person property means nothing to it.
Disable the flag to switch it off.

The API asks again every 30 seconds, so a change reaches everyone within half a minute; `/api/health` shows what it last saw.
Without `POSTHOG_KEY` every flag is off.

## When PostHog can't be reached

The API keeps the last answer PostHog gave.
With none yet (PostHog down as a function starts), every flag reads off, so write each flag so that off is the safe state.
