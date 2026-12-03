-- Clearing's lifetime plans: each member's base plan and their what-ifs, each
-- a whole plan document (src/lib/finance/plan.ts: the household, incomes,
-- spending, pots, home, timeline events, assumptions, tax detail and
-- allowances), with the changes a what-if started from. Member-owned, read and
-- written only through /api (scoped in api/data.ts); RLS on with no policies,
-- as the other member tables. Re-runnable.

create table if not exists plans (
  id text primary key,
  member_id text not null references accounts (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  kind text not null default 'base' check (kind in ('base', 'whatif')),
  based_on text,
  changes jsonb not null default '[]' check (jsonb_typeof(changes) = 'array'),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  saved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists plans_member_idx on plans (member_id, updated_at desc);
alter table plans enable row level security;
