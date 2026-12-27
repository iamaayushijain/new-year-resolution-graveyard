-- Resolution Graveyard: schema, RLS, functions, realtime.
-- Run once in the Supabase SQL editor (or `supabase db push`).
--
-- One table of cards. The wall is status = 'alive', the graveyard is
-- status = 'dead', survivors are status = 'survived'. There is no separate
-- graveyard table: a card dies when its owner says so.
--
-- All writes go through the Next.js server (service role) after it checks
-- ownership or a signed email link. RLS below makes sure the browser can only
-- read, and owners can only do what owners should.

create extension if not exists pgcrypto;

do $$ begin
  create type commitment_category as enum
    ('health', 'money', 'career', 'relationships', 'habits', 'creative', 'learning');
exception when duplicate_object then null; end $$;

do $$ begin create type vote_kind as enum ('believe', 'doubt');
exception when duplicate_object then null; end $$;

do $$ begin create type commitment_status as enum ('alive', 'dead', 'survived');
exception when duplicate_object then null; end $$;

do $$ begin create type checkin_answer as enum ('alive', 'dead');
exception when duplicate_object then null; end $$;

do $$ begin create type checkin_state as enum ('active', 'missed_1', 'missed_2', 'missed_3', 'inactive');
exception when duplicate_object then null; end $$;

create table if not exists public.commitments (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users(id) on delete cascade,
  nickname           text not null check (char_length(nickname) between 1 and 60),
  commitment_text    text not null check (char_length(commitment_text) between 3 and 140),
  deadline           date not null,
  context            text check (context is null or char_length(context) <= 140),
  category           commitment_category not null default 'habits',
  believe_count      integer not null default 0,
  doubt_count        integer not null default 0,
  created_at         timestamptz not null default now(),
  is_featured        boolean not null default false,

  status             commitment_status not null default 'alive',
  death_date         text check (death_date is null or char_length(death_date) <= 60),
  cause_of_death     text check (cause_of_death is null or char_length(cause_of_death) <= 140),
  died_at            timestamptz,
  survived_at        timestamptz,

  current_streak     integer not null default 0,
  total_checkins     integer not null default 0,
  consecutive_misses integer not null default 0,
  last_checkin_at    timestamptz,
  checkin_status     checkin_state not null default 'active',

  constraint dead_has_cause check (status <> 'dead' or (cause_of_death is not null and died_at is not null))
);

create index if not exists commitments_status_idx   on public.commitments (status, created_at desc);
create index if not exists commitments_user_idx     on public.commitments (user_id);
create index if not exists commitments_deadline_idx on public.commitments (deadline) where status = 'alive';
create index if not exists commitments_died_idx     on public.commitments (died_at desc) where status = 'dead';

create table if not exists public.checkins (
  id            uuid primary key default gen_random_uuid(),
  commitment_id uuid not null references public.commitments(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  week_number   integer not null check (week_number between 1 and 104),
  status        checkin_answer not null,
  note          text check (note is null or char_length(note) <= 140),
  created_at    timestamptz not null default now(),
  unique (commitment_id, week_number)
);
create index if not exists checkins_commitment_idx on public.checkins (commitment_id, week_number);

create table if not exists public.votes (
  id                uuid primary key default gen_random_uuid(),
  commitment_id     uuid not null references public.commitments(id) on delete cascade,
  voter_fingerprint text not null,
  vote_type         vote_kind not null,
  created_at        timestamptz not null default now(),
  unique (commitment_id, voter_fingerprint)
);

create table if not exists public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  display_name    text,
  checkin_emails  boolean not null default true,
  email_slot      text not null default 'sun' check (email_slot in ('sun', 'mon')),
  signed_up_at    timestamptz not null default now()
);

-- One row per weekly email, so we never send two in a week and can compare
-- Sunday-evening vs Monday-morning check-in rates.
create table if not exists public.email_log (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  kind       text not null, -- 'weekly' | 'survived'
  slot       text,
  subject    text not null,
  sent_at    timestamptz not null default now()
);
create index if not exists email_log_user_idx on public.email_log (user_id, sent_at desc);

-- Make a profile for every new sign-in, split evenly between the two send slots.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name, email_slot)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    case when (('x' || substr(md5(new.id::text), 1, 2))::bit(8)::int % 2) = 0 then 'sun' else 'mon' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Row level security -------------------------------------------------------

alter table public.commitments enable row level security;
alter table public.checkins    enable row level security;
alter table public.votes       enable row level security;
alter table public.profiles    enable row level security;
alter table public.email_log   enable row level security;

drop policy if exists "cards readable" on public.commitments;
create policy "cards readable" on public.commitments for select using (true);

-- Signed-in users can post their own card, starting clean.
drop policy if exists "post own card" on public.commitments;
create policy "post own card" on public.commitments for insert to authenticated
  with check (
    user_id = auth.uid() and status = 'alive'
    and believe_count = 0 and doubt_count = 0 and is_featured = false
    and current_streak = 0 and total_checkins = 0
  );

-- Owners can update their own card; the trigger below limits what changes.
drop policy if exists "owner updates card" on public.commitments;
create policy "owner updates card" on public.commitments for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Owners may only bury a card (alive -> dead with a cause) or edit context.
-- Counts, streaks and survival are set by the server (service role) only.
create or replace function public.guard_card_update()
returns trigger language plpgsql as $$
begin
  if coalesce(auth.role(), '') = 'service_role' then return new; end if;

  if new.status is distinct from old.status
     and not (old.status = 'alive' and new.status = 'dead') then
    raise exception 'Only alive cards can be buried, and only by their owner';
  end if;

  new.user_id := old.user_id;
  new.created_at := old.created_at;
  new.believe_count := old.believe_count;
  new.doubt_count := old.doubt_count;
  new.is_featured := old.is_featured;
  new.survived_at := old.survived_at;
  new.current_streak := old.current_streak;
  new.total_checkins := old.total_checkins;
  new.consecutive_misses := old.consecutive_misses;
  new.last_checkin_at := old.last_checkin_at;
  new.checkin_status := old.checkin_status;
  if old.status <> 'alive' then
    new := old; -- dead and survived cards are final
  elsif new.status = 'dead' then
    new.died_at := coalesce(new.died_at, now());
  end if;
  return new;
end $$;

drop trigger if exists cards_guard on public.commitments;
create trigger cards_guard before update on public.commitments
  for each row execute function public.guard_card_update();

drop policy if exists "checkins readable" on public.checkins;
create policy "checkins readable" on public.checkins for select using (true);
-- No insert/update policy: check-ins are written by the server after it
-- verifies the owner (session) or a signed email link.

-- Votes: no client access at all. The voter id is an httpOnly cookie, so the
-- server calls cast_vote().

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- email_log: server only (no policies).

-- Voting --------------------------------------------------------------------

create or replace function public.cast_vote(
  p_commitment uuid, p_fingerprint text, p_vote vote_kind
) returns table (believe_count integer, doubt_count integer)
language plpgsql security definer set search_path = public as $$
begin
  if p_fingerprint is null or char_length(p_fingerprint) < 16 then
    raise exception 'bad fingerprint';
  end if;
  if not exists (select 1 from commitments where id = p_commitment and status = 'alive') then
    raise exception 'Voting is closed on this card';
  end if;

  if p_vote is null then
    delete from votes v where v.commitment_id = p_commitment and v.voter_fingerprint = p_fingerprint;
  else
    insert into votes (commitment_id, voter_fingerprint, vote_type)
    values (p_commitment, p_fingerprint, p_vote)
    on conflict (commitment_id, voter_fingerprint)
    do update set vote_type = excluded.vote_type, created_at = now();
  end if;

  update commitments c set
    believe_count = (select count(*) from votes v where v.commitment_id = c.id and v.vote_type = 'believe'),
    doubt_count   = (select count(*) from votes v where v.commitment_id = c.id and v.vote_type = 'doubt')
  where c.id = p_commitment;

  return query select c.believe_count, c.doubt_count from commitments c where c.id = p_commitment;
end $$;

create or replace function public.my_votes(p_fingerprint text)
returns table (commitment_id uuid, vote_type vote_kind)
language sql security definer set search_path = public as $$
  select v.commitment_id, v.vote_type from votes v where v.voter_fingerprint = p_fingerprint;
$$;

-- Owner emails for the weekly sender (service role only).
create or replace function public.owner_emails(p_users uuid[])
returns table (id uuid, email text, name text, checkin_emails boolean, email_slot text)
language sql security definer set search_path = public, auth as $$
  select u.id, u.email::text,
         coalesce(p.display_name, u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
         coalesce(p.checkin_emails, true), coalesce(p.email_slot, 'sun')
  from auth.users u left join public.profiles p on p.id = u.id
  where u.id = any(p_users);
$$;

revoke all on function public.cast_vote(uuid, text, vote_kind) from public, anon, authenticated;
revoke all on function public.my_votes(text) from public, anon, authenticated;
revoke all on function public.owner_emails(uuid[]) from public, anon, authenticated;

-- Realtime: live counts, streaks, deaths and new cards.
alter publication supabase_realtime add table public.commitments;
