-- Clearing's connections: a member's bank accounts and cards linked through
-- Open Banking (TrueLayer's Data API, api/connect.ts, docs/CONNECTIONS.md),
-- read-only. Its tokens are the server's alone: /api/data's TABLES lists only
-- the columns the member and the dashboard see (the bank, its state, how many
-- accounts, when it last synced), never a token or the request's state.
-- Member-owned, written only by /api/connect; RLS on with no policies, as the
-- other member tables. Re-runnable.

create table if not exists connections (
  id text primary key,
  member_id text not null references accounts (id) on delete cascade,
  provider text not null default 'truelayer',
  bank text,
  status text not null default 'pending' check (status in ('pending', 'active', 'expired', 'error')),
  -- The one-time value that ties TrueLayer's answer to the member who asked; cleared once used.
  state text unique,
  -- Where the member goes once it's done: the website's Wealth page, or the app's.
  return_to text,
  -- The bank's answer, held until the member who asked finishes it signed in (so a link sent to someone else links nothing).
  code text,
  -- The accounts it brought (their refs in the plan), so unlinking hands exactly those back to the member.
  refs text[] not null default '{}',
  access_token text,
  access_expires_at timestamptz,
  refresh_token text,
  -- The 90 days a consent lasts before the bank asks again.
  consent_expires_at timestamptz,
  accounts integer not null default 0,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists connections_member_idx on connections (member_id, created_at desc);
alter table connections enable row level security;

-- Statements read by AI (api/connect.ts, action 'read'): when, for the daily limit. Nothing of the statement is kept.
create table if not exists statement_reads (
  member_id text not null references accounts (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists statement_reads_member_idx on statement_reads (member_id, created_at desc);
alter table statement_reads enable row level security;
