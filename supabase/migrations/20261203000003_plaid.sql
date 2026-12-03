-- Plaid beside TrueLayer (api/_lib/plaid.ts, docs/CONNECTIONS.md): a Plaid
-- link is started with a link token, held on the request until the member who
-- asked finishes it. The server's alone, like the tokens. Re-runnable.
alter table connections add column if not exists link_token text;
