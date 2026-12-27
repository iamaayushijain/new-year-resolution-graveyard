-- Each goal gets 7 check-ins, spread evenly up to its deadline. Run once, after 0005.
-- checkins.week_number now holds the check-in's number, 1 to 7. Check-ins people
-- have already made keep counting.

-- The last check-in we emailed the owner about, so nobody gets the same reminder
-- twice. Server only: the public key isn't given access to this column.
alter table public.commitments add column if not exists reminded_checkin smallint not null default 0;
