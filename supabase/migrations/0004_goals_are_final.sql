-- A goal can't be changed once it's up. Run once, after 0003.

-- 1. Browsers can only read goals. Posting, check-ins and burying already go
--    through the Next.js server, so nothing in the app used these.
drop policy if exists "post own card" on public.commitments;
drop policy if exists "owner updates card" on public.commitments;
revoke insert, update, delete, truncate on public.commitments, public.checkins from anon, authenticated;

-- 2. Even the server can't reword a goal. Status, votes, streaks and moving a
--    goal to an account still work. The Supabase dashboard is exempt, so you can
--    still fix or remove something yourself.
create or replace function public.guard_card_update()
returns trigger language plpgsql as $$
begin
  if current_user in ('anon', 'authenticated', 'service_role') and (
    (new.nickname, new.commitment_text, new.deadline, new.context, new.category, new.created_at)
    is distinct from
    (old.nickname, old.commitment_text, old.deadline, old.context, old.category, old.created_at)
  ) then
    raise exception 'A goal can''t be changed once it''s up';
  end if;
  return new;
end $$;
