# Connecting a member's accounts

How a member's money gets into Clearing, and what each way can and can't do.
Every way lands in the same place: their base plan's pots, home, mortgage and debts (`src/lib/finance/accounts.ts`), matched by each account's `ref` so a second import or sync updates rather than adds.

## The three ways in

| Way | Covers | Where | Switch |
| -- | -- | -- | -- |
| Onboarding's "What do you have?" | A rough total for each kind: cash, ISAs, workplace and personal pensions, Lifetime ISA, other investments, the home, the mortgage, cards and loans | `assets` in `ONBOARDING` (`src/lib/progression.ts`), `planFromAnswers` | Always on |
| Open Banking (TrueLayer) | Current and savings accounts, credit cards, at every UK bank on Open Banking | `api/connect.ts`, `api/_lib/openbanking.ts`, Wealth → Connect your bank | `TRUELAYER_CLIENT_ID`, `TRUELAYER_CLIENT_SECRET` |
| Import from a file | Anything: a CSV exported from another app (an aggregator, a platform, a spreadsheet), or rows pasted in | `src/app/import.tsx`, `parseHoldings` | Always on |

And each balance can still be typed on a pot's page (the web).

## Why not pensions and platforms live

The UK has no open finance standard for pensions and investment platforms yet: Open Banking covers payment accounts and cards only.
Commercial aggregators that reach platforms (Moneyhub, for one) are contracts with a sales process, and the Pensions Dashboards Programme isn't open to consumer apps.
Until one is chosen, a platform's balance comes from a file or is typed, and Wealth's *Pensions and platforms* counts which platforms members hold (`provider_connect_tapped`) so the first to build is known.

## Open Banking, step by step

1. Wealth → Connect your bank: `POST /api/connect { action: 'start', returnTo }` makes a pending `connections` row with a one-time `state` and answers TrueLayer's consent page.
2. The member picks their bank and says yes; TrueLayer sends them to `/api/connect?code&state`.
3. The code is swapped for tokens, the accounts and cards are read with their balances, written into the base plan as `live` pots and debts, and the member goes back to Wealth (`?bank=connected`, or `cancelled`, `failed`, `expired`).
4. Sync balances now (`action: 'sync'`) reads every linked bank again with its refresh token. Consent lasts 90 days; then the bank asks again (status `expired`).
5. Unlink (`action: 'remove'`) deletes the row and its tokens; the pots stay as balances the member updates.

Read-only: the scopes are `info accounts balance cards offline_access`. No transactions are read or kept.
Tokens live only in `connections`, which `/api/data` lists without them; the member and the dashboard see the bank, its state, how many accounts and when it last synced.

## Turning it on

1. Sign up at TrueLayer's console and make an app; add `https://clearing.fohm.io/api/connect` as an allowed redirect URI.
2. Put its client id and secret in Doppler (`apps` project, `prd`, as `CLEARING__TRUELAYER_CLIENT_ID` and `CLEARING__TRUELAYER_CLIENT_SECRET`) and run the sync, never through the chat.
3. Try it on the sandbox first (`TRUELAYER_ENV=sandbox`, the mock bank's login is `john` / `doe`), then go live: TrueLayer reviews the app before live banks answer.
4. `/api/health` shows `integrations.banks: true`, Wealth shows Connect your bank, and the privacy policy names TrueLayer.

## The file format

Any CSV, or rows pasted from a sheet, with a header naming a name (or account), a type and a balance (or value), in any order and most apps' words; a provider column is read too.
Without a header, each row is a name and an amount.
The kind comes from the name first, then the type ("S&S ISA" with type "Equity" is an ISA; "Personal" with type "Transaction Account" is cash).
Accounts at nothing are left out; a row it can't place is added as cash and said so.
