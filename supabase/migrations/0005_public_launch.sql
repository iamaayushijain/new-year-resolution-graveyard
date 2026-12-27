-- Limits, reporting and privacy before sharing publicly. Run once, after 0004.
--
-- "connection" below is a keyed hash of the visitor's internet address, made by
-- the Next.js server. The address itself is never stored.

-- Votes ----------------------------------------------------------------------

alter table public.votes add column if not exists connection text;
create index if not exists votes_voter_idx on public.votes (voter_fingerprint);
create index if not exists votes_connection_idx on public.votes (commitment_id, connection);

drop function if exists public.cast_vote(uuid, text, vote_kind);

-- At most 10 people per connection can vote on the same goal. Homes, offices and
-- mobile networks share connections, so this can't be 1.
create or replace function public.cast_vote(
  p_commitment uuid, p_fingerprint text, p_vote vote_kind, p_connection text
) returns table (believe_count integer, doubt_count integer)
language plpgsql security definer set search_path = public as $$
begin
  if p_fingerprint is null or char_length(p_fingerprint) < 16 then
    raise exception 'bad fingerprint';
  end if;
  -- Locks the goal, so votes sent at the same moment can't slip past the cap.
  perform 1 from commitments c
    where c.id = p_commitment and c.status = 'alive' and c.moderation <> 'hidden' for update;
  if not found then
    raise exception 'Voting is closed on this card';
  end if;

  if p_vote is null then
    delete from votes v where v.commitment_id = p_commitment and v.voter_fingerprint = p_fingerprint;
  else
    if (select count(*) from votes v
        where v.commitment_id = p_commitment and v.connection = p_connection
          and v.voter_fingerprint <> p_fingerprint) >= 10 then
      raise exception 'vote_limit';
    end if;
    insert into votes (commitment_id, voter_fingerprint, vote_type, connection)
    values (p_commitment, p_fingerprint, p_vote, p_connection)
    on conflict (commitment_id, voter_fingerprint)
    do update set vote_type = excluded.vote_type, connection = excluded.connection, created_at = now();
  end if;

  update commitments c set
    believe_count = (select count(*) from votes v where v.commitment_id = c.id and v.vote_type = 'believe'),
    doubt_count   = (select count(*) from votes v where v.commitment_id = c.id and v.vote_type = 'doubt')
  where c.id = p_commitment;

  return query select c.believe_count, c.doubt_count from commitments c where c.id = p_commitment;
end $$;

-- Posting --------------------------------------------------------------------

create table if not exists public.post_log (
  id         bigint generated always as identity primary key,
  connection text not null,
  created_at timestamptz not null default now()
);
create index if not exists post_log_connection_idx on public.post_log (connection, created_at);
alter table public.post_log enable row level security; -- server only: no policies

-- True, and counts it, if this connection may post another goal: 5 in 24 hours.
create or replace function public.take_post_slot(p_connection text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_connection));
  delete from post_log where connection = p_connection and created_at < now() - interval '24 hours';
  if (select count(*) from post_log where connection = p_connection) >= 5 then
    return false;
  end if;
  insert into post_log (connection) values (p_connection);
  return true;
end $$;

-- Reporting -------------------------------------------------------------------
-- 'hidden' goals wait for you in the table editor. Set moderation to 'approved'
-- to bring one back for good (reports no longer hide it), or delete the row.

alter table public.commitments add column if not exists moderation text not null default 'visible'
  check (moderation in ('visible', 'hidden', 'approved'));

create table if not exists public.reports (
  commitment_id uuid not null references public.commitments(id) on delete cascade,
  connection    text not null,
  created_at    timestamptz not null default now(),
  primary key (commitment_id, connection)
);
alter table public.reports enable row level security; -- server only: no policies

-- Hides a goal once 3 different connections have reported it. True if hidden.
create or replace function public.report_goal(p_commitment uuid, p_connection text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform 1 from commitments where id = p_commitment for update;
  if not found then return false; end if;
  insert into reports (commitment_id, connection) values (p_commitment, p_connection) on conflict do nothing;
  if (select count(*) from reports where commitment_id = p_commitment) >= 3 then
    update commitments set moderation = 'hidden' where id = p_commitment and moderation = 'visible';
    return found;
  end if;
  return false;
end $$;

drop policy if exists "cards readable" on public.commitments;
create policy "cards readable" on public.commitments for select using (moderation <> 'hidden');
drop policy if exists "checkins readable" on public.checkins;
create policy "checkins readable" on public.checkins for select
  using (exists (select 1 from public.commitments c where c.id = commitment_id)); -- only for goals they can see

-- Privacy ----------------------------------------------------------------------
-- The public key can't read user_id, so goals can't be linked to one account.
-- A new public column on these tables needs adding here.

revoke select on public.commitments, public.checkins from anon, authenticated;
grant select (
  id, nickname, commitment_text, deadline, context, category, believe_count, doubt_count, created_at,
  is_featured, status, death_date, cause_of_death, died_at, survived_at, current_streak, total_checkins,
  consecutive_misses, last_checkin_at, checkin_status, moderation
) on public.commitments to anon, authenticated;
grant select (id, commitment_id, week_number, status, note, created_at) on public.checkins to anon, authenticated;

revoke all on public.post_log, public.reports from anon, authenticated;
grant select, insert, update, delete on public.post_log, public.reports to service_role;
revoke all on function public.cast_vote(uuid, text, vote_kind, text) from public, anon, authenticated;
revoke all on function public.take_post_slot(text) from public, anon, authenticated;
revoke all on function public.report_goal(uuid, text) from public, anon, authenticated;
grant execute on function public.cast_vote(uuid, text, vote_kind, text) to service_role;
grant execute on function public.take_post_slot(text) to service_role;
grant execute on function public.report_goal(uuid, text) to service_role;
