-- Private "you and your friends" board: cards a signed-in person has saved.
-- Run once, after 0001_init.sql.

create table if not exists public.bookmarks (
  user_id       uuid not null references auth.users(id) on delete cascade,
  commitment_id uuid not null references public.commitments(id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (user_id, commitment_id)
);
create index if not exists bookmarks_commitment_idx on public.bookmarks (commitment_id);

-- Server only, like votes: no policies, so nobody can see who saved what.
alter table public.bookmarks enable row level security;

-- Say explicitly what the app needs. Newer Supabase projects don't expose new
-- tables to the API by default. Row level security still applies on top.
grant usage on schema public to anon, authenticated, service_role;
grant select on public.commitments, public.checkins to anon, authenticated;
grant select, insert, update, delete
  on public.commitments, public.checkins, public.votes, public.profiles, public.email_log, public.bookmarks
  to service_role;
grant execute on function public.cast_vote(uuid, text, vote_kind) to service_role;
grant execute on function public.my_votes(text) to service_role;
grant execute on function public.owner_emails(uuid[]) to service_role;
