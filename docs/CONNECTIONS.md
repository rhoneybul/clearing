# Connecting a member's accounts

How a member's money gets into Clearing, and what each way can and can't do.
Every way lands in the same place: their base plan's pots, home, mortgage and debts (`src/lib/finance/accounts.ts`), matched by each account's `ref` so a second import or sync updates rather than adds.

## The ways in

| Way | Covers | Where | Switch |
| -- | -- | -- | -- |
| Onboarding's "What do you have?" | A rough total for each kind: cash, ISAs, workplace and personal pensions, Lifetime ISA, other investments, the home, the mortgage, cards and loans | `assets` in `ONBOARDING` (`src/lib/progression.ts`), `planFromAnswers` | Always on |
| Open Banking (Plaid) | Current and savings accounts, cards, loans and mortgages, and some investment accounts, at UK banks on Open Banking | `api/connect.ts`, `api/_lib/plaid.ts`, Wealth → Connect your bank | `PLAID_CLIENT_ID`, `PLAID_SECRET` (`PLAID_ENV`: sandbox, the default, or production); used before TrueLayer when both are set |
| Open Banking (TrueLayer) | Current and savings accounts, credit cards, at every UK bank on Open Banking | `api/connect.ts`, `api/_lib/openbanking.ts`, Wealth → Connect your bank | `TRUELAYER_CLIENT_ID`, `TRUELAYER_CLIENT_SECRET` |
| A statement or screenshot, read by AI | Anything a member can see: a PDF statement, screenshots of a banking, pension or investing app, or text copied from one, read by Claude into accounts and balances that the member checks before adding; nothing sent is kept | `src/app/import.tsx`, `action: 'read'` in `api/connect.ts`, `api/_lib/statements.ts` | `ANTHROPIC_API_KEY` (20 reads a member a day, `STATEMENT_READS_PER_DAY`) |
| Import from a file | Anything: a CSV exported from another app (an aggregator, a platform, a spreadsheet), or rows pasted in | `src/app/import.tsx`, `parseHoldings` | Always on |

And each balance can still be typed on a pot's page (the web).

## Why not pensions and platforms live

The UK has no open finance standard for pensions and investment platforms yet: Open Banking covers payment accounts and cards only.
Commercial aggregators that reach platforms (Moneyhub, for one) are contracts with a sales process, and the Pensions Dashboards Programme isn't open to consumer apps.
Until one is chosen, a platform's balance comes from a statement or screenshot read by AI, a file, or is typed, and Wealth's *Pensions and platforms* counts which platforms members hold (`provider_connect_tapped`) so the first to build is known.

## Open Banking, step by step

Plaid is used when its keys are set (TrueLayer's console is behind a sales process: Robert, Dec 2026); TrueLayer stays as the other way in. Both follow the same steps; where Plaid differs:

- **Start** makes a link token (`/link/token/create`, GB, products `transactions` because Plaid needs one, though only balances are read) and answers Plaid's hosted Link page, which works the same on the web and in the apps. The link token is held on the row (`link_token`).
- **Back from Plaid**: its Link page sends the member to `/api/connect?state&via=plaid` whether they linked a bank or left, so finishing asks Plaid (`/link/token/get`) which bank was linked; none, and nothing was connected.
- **Never sent back**: Plaid's page can end blank instead of sending the member back (seen Dec 2026, after a bank's own app). So Wealth, while a Plaid link is pending under the hour (`hasUnfinishedLink`), asks `action: 'resume'` when it opens and when the member comes back to the app: the server asks Plaid whether that Link session linked a bank, finishes it if so, and otherwise leaves it pending, since they may still be on Plaid's page.
- **Finish** swaps the public token for an access token that lasts (no refresh), and reads `/accounts/get`: depository accounts as cash (overdrawn as a debt), cards and loans owed, a mortgage as the mortgage, investment accounts by kind; balances not in pounds are left out.
- **Sync** reads `/accounts/get` again; a bank that wants consent again (`ITEM_LOGIN_REQUIRED` and the like) marks the link `expired`.
- **Unlink** also removes the Item at Plaid (`/item/remove`), so it stops reading the bank.

TrueLayer's:


1. Wealth → Connect your bank: `POST /api/connect { action: 'start', returnTo }` makes a pending `connections` row with a one-time `state` and answers TrueLayer's consent page.
2. The member picks their bank and says yes; TrueLayer sends them to `/api/connect?code&state`, which holds the code on the row and sends them back to Wealth with `?bank=finish&state=` (or `cancelled`, `expired`).
3. Wealth, signed in, sends `action: 'finish'` with the state: only the member who started it can finish it, so a consent link sent to someone else links nothing. The code is swapped for tokens, the accounts and cards are read with their balances and written into the base plan as `live` pots and debts.
4. Sync balances now (`action: 'sync'`) reads every linked bank again, one sync at a time (the row is locked); the new refresh token is saved before anything else is read, since TrueLayer's work once. Consent lasts 90 days; then the bank asks again (status `expired`).
5. Unlink (`action: 'remove'`) deletes the row and its tokens; its accounts (the row's `refs`) stay as balances the member updates.

A member's save of their plan never puts back balances older than a sync wrote (`keepingLive`, run on every plan save in `api/data.ts`): a tab open since before the sync keeps the synced balances.
An account that goes overdrawn moves from a pot to a debt (a card in credit the other way), never counted in both.

Read-only: the scopes are `info accounts balance cards offline_access`. No transactions are read or kept.
Tokens live only in `connections`, which `/api/data` lists without them; the member and the dashboard see the bank, its state, how many accounts and when it last synced.

## Turning it on

Plaid:

1. Sign up at Plaid's dashboard (the UK Free plan covers up to 10 linked banks).
2. Put its client id and secret in Doppler (`apps` project, `prd`, as `CLEARING__PLAID_CLIENT_ID` and `CLEARING__PLAID_SECRET`) and run the sync, never through the chat.
3. Sandbox first (the default): pick any test bank and log in as `user_good` / `pass_good`. Then ask Plaid for production access in its dashboard, put the production secret in `CLEARING__PLAID_SECRET` and set `CLEARING__PLAID_ENV=production`.
4. `/api/health` shows `integrations.banks: true` and `banksVia: 'plaid'`, Wealth shows Connect your bank, and the privacy policy names Plaid.

TrueLayer:

1. Sign up at TrueLayer's console and make an app; add `https://clearing.fohm.io/api/connect` as an allowed redirect URI.
2. Put its client id and secret in Doppler (`apps` project, `prd`, as `CLEARING__TRUELAYER_CLIENT_ID` and `CLEARING__TRUELAYER_CLIENT_SECRET`) and run the sync, never through the chat.
3. Try it on the sandbox first (`TRUELAYER_ENV=sandbox`, the mock bank's login is `john` / `doe`), then go live: TrueLayer reviews the app before live banks answer.
4. `/api/health` shows `integrations.banks: true` and `banksVia: 'truelayer'`, Wealth shows Connect your bank, and the privacy policy names TrueLayer.

## Bank marks

Wealth shows each bank's own mark (`assets/banks/`, `src/components/bank-mark.tsx`, matched from an account's provider or name by `bankOf` in `src/lib/finance/banks.ts`): the icons TrueLayer's own consent page shows, and for Starling, Chase, American Express, Wise and N26, which it has none for, their marks from Simple Icons (CC0) on the brand's colour.
`node scripts/bank-logos.mjs <mono.json>` draws them again; they're bundled, so no bank or logo service hears that someone opened Wealth.
They're the banks' trade marks, used only to say which bank an account is with.
Pensions and platforms have no mark here: no source we can use has them, so they're shown by name.

## The file format

Any CSV, or rows pasted from a sheet, with a header naming a name (or account), a type and a balance (or value), in any order and most apps' words; a provider column is read too.
Without a header, each row is a name and an amount.
The kind comes from the name first, then the type ("S&S ISA" with type "Equity" is an ISA; "Personal" with type "Transaction Account" is cash).
Accounts at nothing are left out; a row it can't place is added as cash and said so.
