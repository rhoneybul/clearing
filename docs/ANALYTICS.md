# Analytics

Every event the app and the API send to PostHog (off until `POSTHOG_KEY` is set), with the question it answers.
The catalogue is `src/lib/events.ts`; `tests/events.test.ts` fails when the code sends an event it doesn't list, when it lists one nothing sends, or when this page misses one.
A new feature adds its events in the same change: here, in the catalogue, and in the code.
Events carry what people did, never what they wrote: no names, emails, notes or anything typed.
PostHog's own `$pageview` and `$identify` are sent too.

| Event | Sent from | Why |
| -- | -- | -- |
| `signed_up` | API, `api/accounts.ts` | A new account, its role (`role`) and how it signed up (`method`: `apple`, `google` or `email`, from Supabase's provider) |
| `signed_in` | App, the store | A sign-in, how (`method`: `apple`, `google` or `email`) and where (`side`: `app` or `dashboard`, two logins); Google on the web counts on its return from Google |
| `dashboard_link_opened` | App, Your account | A team login tapped Open the dashboard, the dashboard's own login |
| `onboarding_step_seen` | App, `src/app/onboarding.tsx` | A step of onboarding showed (`step`, `position`: 1 the opening to the end; a step the answers leave out keeps its number) |
| `onboarding_step_answered` | App, `src/app/onboarding.tsx` | A step answered: `step`, and for a choice, grid, multi or commit step its ids and enums (`answer`, `count`, `days`, `minutes`, or the step's own `count`); a date, a number measured or words typed send only `step` |
| `onboarding_skipped` | App, `src/app/onboarding.tsx` | Skip, or a step passed by itself (`step`, `reason`: for `notify`, `on`, `blocked` or `unsupported`, or `refused` after Notify me) |
| `onboarding_finished` | App, `src/app/onboarding.tsx` | A way out of onboarding (`how`: `build` for the end's action, `later`, `account`, or the place they're here for; `step`) |
| `onboarding_left` | App, `src/app/onboarding.tsx` | Left without finishing: the app or tab closed, or gone elsewhere (`step`) |
| `plan_created` | App, the store | A plan made: `kind` (`base` or `whatif`) and `changes`, how many changes a what-if makes |
| `plan_removed` | App, the store | A what-if deleted |
| `plan_updated` | App, Plan | A change to a plan on the web (`part`: `details`, `timeline`, `assumptions` or `order`) |
| `whatif_compared` | App, Plan | A what-if put side by side with the base plan (`changes`) |
| `drawdown_order_saved` | App, Drawdown | A drawdown order saved (`cheaper`: true when it pays less tax than the default) |
| `tax_position_checked` | App, Tax | An exact tax position worked out (`inTrap`) |
| `pot_balance_updated` | App, Wealth | A pot added or its balance typed in (`kind` of pot; never an amount) |
| `advice_booking_requested` | App, Coach | A flat-fee advice session asked for |
| `provider_connect_tapped` | App, Wealth | Connect tapped on a provider before live sync (`provider`) |
| `bank_connect_started` | API, `/api/connect` | Connect your bank asked for (Open Banking; `provider`: plaid or truelayer) |
| `bank_connected` | API, `/api/connect` | A bank linked (`accounts`, `cards`: counts only; `provider`; `resumed`, Plaid only: finished by Wealth because Plaid's page never sent the member back) |
| `bank_synced` | API, `/api/connect` | Linked banks read again (`banks`, `accounts`, `ok`: counts only) |
| `accounts_imported` | App, Import | Accounts added (`count`, `kinds`, `source`: file, paste or read; never a name or an amount) |
| `statement_read` | API, `/api/connect` | A statement, screenshot or text read by AI (`files`, `pdf`, `text`, `accounts`: counts and flags only) |
| `pension_tracing_opened` | App, Wealth | The government's Pension Tracing Service opened |
| `checked_in` | App, the store | A check-in after practice, and how it felt (`feel`) |
| `skill_done` | App, the store | A skill on the path done (`skillId`) |
| `entry_created` | App, the store | A member wrote to the owner or coach |
| `media_sent` | App, the store | A video or photo for the coach (`type`) |
| `profile_photo_set` | App, the store | A member added their own photo |
| `profile_photo_removed` | App, the store | A member took their photo off |
| `item_saved` | App, the store | A goal, course or session saved, or its status changed (`kind`, `status`) |
| `item_unsaved` | App, the store | Something un-saved (`kind`) |
| `game_finished` | App, the store | A round of the game (`game`, `points`) |
| `ai_question` | API, `api/ai.ts` | A question to the AI assistant |
| `checkout_started` | App, the store | Stripe Checkout opened for Pro |
| `billing_portal_opened` | App, the store | The billing portal opened |
| `pro_started` | API, `api/stripe-webhook.ts` | A Pro subscription started |
| `pro_ended` | API, `api/stripe-webhook.ts` | A Pro subscription ended |
| `invite_link_shared` | App, Your account | An invite link shared |
| `invite_link_created` | API, `api/accounts.ts` | An invite link made (Tapp) |
| `invite_claimed` | API, `api/accounts.ts` | An invite claimed (`outcome`) |
| `link_clicked` | API, `api/go.ts` | A `/go/<channel>` link opened (`channel`, `platform`, `via`) |
| `tapp_link_received` | App, `src/lib/tapp.native.ts` | An app opened from a link after its install (`source`, `kind`) |
| `landing_way_tapped` | App, `src/components/landing.tsx` | A way in tapped on the landing page (`way`: `app-store`, `google-play`, `web` or `sign-in`) |
| `consent_chosen` | App, `src/components/consent.tsx` | The cookie banner answered (`choice`: `counting` or `all`) |
| `onboarding_reset` | API, `api/accounts.ts` | The owner sent a member back through onboarding |
| `account_removed` | API, `api/accounts.ts` | The owner deleted an account (`role`) |
| `route_builder_opened` | App, `src/app/routes/new.tsx` | Plan a route opened (`from`: `routes`, `edit` or `link`) |
| `route_point_added` | App, `src/app/routes/new.tsx` | A point tapped onto the map (`points`: how many now; never where) |
| `route_saved` | App, the store | A route saved (`profile`, `points`, `distance`: a band such as `5_to_10km`, `straightLegs`) |
| `route_snap_failed` | App, `src/app/routes/new.tsx` | A leg found no road, or snapping failed (`reason`: `no_road`, `unreachable`, `rate_limited`, `off` or `error`) |

## Onboarding's funnel

`onboarding_step_seen` by `position`, then `onboarding_finished` with `how` = `build`: where new members leave on the way in (docs/ONBOARDING.md).
Beside it, `onboarding_finished` by `how`, `onboarding_skipped` by `step` and `reason`, `onboarding_left` by `step`, and `onboarding_step_answered` by its properties.
An app that ends onboarding on something it starts (a program) adds that event after it in the funnel.

## Dashboards

`npm run posthog` makes the app's dashboards in PostHog from this catalogue (`scripts/posthogDashboards.ts`, from Naz's `scripts/posthog-lib.mjs`), and makes them again in place when they change: each is found by its name.
It needs a personal API key with write access to dashboards and insights and the project's id, from PostHog → Settings, in the shell only: `POSTHOG_PERSONAL_API_KEY=phx_… POSTHOG_PROJECT_ID=12345 npm run posthog` (`POSTHOG_APP_HOST=https://eu.posthog.com` for an EU project; `-- --dry-run` says what it would make).
Without a key, `npm run posthog -- --json` prints them, and a Claude session makes them with the PostHog connector (the app-launch skill's `reference/posthog.md`).

- **Overview**: sign-ups a week, by `method` and by `role`; people active a week and their platforms (`$os`); sign-ins by `method`; checkout to Pro; Pro started a week.
- **Onboarding**: the funnel from its first screen (`onboarding_step_seen` with `position` 1) to `onboarding_finished`, a program built (`program_build_finished`) and a first session (`session_finished`, else `checked_in`), within a week; how far people get, their ways out, the steps skipped and where they leave.
- **Programs**, in an app that builds them: asked for, built, opened, a session started and finished, within two weeks; who wrote them (`fallback`), why builds failed (`reason`), the goals asked for (`goal`) and sessions finished a week.

A step whose event the catalogue lacks is left out, and so is an insight whose property isn't named, in backticks, on its event's row above: `tests/posthog.test.ts` holds every event and property the dashboards read to this page.
A new feature worth watching adds its insight or funnel to `DASHBOARDS` in the same change.
