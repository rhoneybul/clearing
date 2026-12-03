-- The dashboard is its own login: signing in to the app
-- always makes a member's account, and an admin's sign-in to /admin makes the
-- team's account beside it, on the same Supabase login. A login was linked to
-- one account; now to one of each role. The API picks the account a request is
-- for from the side it comes from (api/_lib/access.ts).
--
-- Re-runnable, like every migration here.

create unique index if not exists accounts_auth_user_role_key on public.accounts (auth_user_id, role) where auth_user_id is not null;
alter table public.accounts drop constraint if exists accounts_auth_user_id_key;
