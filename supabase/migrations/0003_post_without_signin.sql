-- Goals can be posted without an account. Run once, after 0002_bookmarks.sql.

alter table public.commitments alter column user_id drop not null;
alter table public.checkins    alter column user_id drop not null;

-- Which browser posted a goal that has no account behind it. visitor_id is the
-- httpOnly cookie and works like a password for the goal, so it can't live on
-- commitments, which anyone can read. The row goes away once the poster signs in
-- and the goal moves to their account.
create table if not exists public.card_claims (
  commitment_id uuid primary key references public.commitments(id) on delete cascade,
  visitor_id    text not null check (char_length(visitor_id) >= 32),
  created_at    timestamptz not null default now()
);
create index if not exists card_claims_visitor_idx on public.card_claims (visitor_id);

-- Server only: no policies.
alter table public.card_claims enable row level security;
revoke all on public.card_claims from anon, authenticated;
grant select, insert, update, delete on public.card_claims to service_role;
