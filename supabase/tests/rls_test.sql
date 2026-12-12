-- Checks the household rules end to end. Runs with ON_ERROR_STOP, so any
-- failed assertion stops the run with its message.
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'you@example.com', '{"name":"You"}'),
  ('00000000-0000-0000-0000-00000000000b', 'mum@example.com', '{"name":"Mum"}'),
  ('00000000-0000-0000-0000-00000000000c', 'dad@example.com', '{"name":"Dad"}'),
  ('00000000-0000-0000-0000-00000000000d', 'alvin@example.com', '{}'),
  ('00000000-0000-0000-0000-00000000000e', 'stranger@example.com', '{}');

create function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;

create function pg_temp.fails(stmt text, msg text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice 'ok - % (%)', msg, sqlerrm;
    return;
  end;
  raise exception 'FAILED: expected an error: %', msg;
end $$;

select pg_temp.check((select display_name from profiles where id = '00000000-0000-0000-0000-00000000000d') = 'alvin',
  'new accounts get a profile named from their email');

set role authenticated;

-- You create the family home and invite your parents.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select set_config('test.family', (select id::text from create_home('Family home')), false);
select pg_temp.check((select count(*) from locations where home_id = current_setting('test.family')::uuid) = 4,
  'a new home starts with four locations');
select pg_temp.check((select role from memberships where home_id = current_setting('test.family')::uuid) = 'owner',
  'the creator is the owner');
select set_config('test.code', create_invite(current_setting('test.family')::uuid), false);
select pg_temp.check(current_setting('test.code') ~ '^[A-Z2-9]{4}-[A-Z2-9]{4}$', 'invite codes look like ABCD-2345');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select join_home(lower(current_setting('test.code')));
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select join_home(current_setting('test.code'));
select pg_temp.check((select count(*) from memberships where home_id = current_setting('test.family')::uuid) = 3,
  'mum and dad joined with the code');

-- Shared and private items.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into items (home_id, name, expiry_date) values (current_setting('test.family')::uuid, 'Fresh milk', current_date + 1);
insert into items (home_id, name, visibility, owner_id, opened_on, days_good_after_opening)
  values (current_setting('test.family')::uuid, 'Eye drops', 'private', auth.uid(), current_date, 28);
select pg_temp.check((select count(*) from items) = 2, 'you see both of your items');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select pg_temp.check((select count(*) from items) = 1, 'mum sees the shared item only');
select pg_temp.check((select name from items) = 'Fresh milk', 'the item mum sees is the milk');
select pg_temp.fails($$insert into items (home_id, name, visibility, owner_id)
  values (current_setting('test.family')::uuid, 'Sneaky', 'private', '00000000-0000-0000-0000-00000000000a')$$,
  'mum cannot add a private item owned by someone else');
select pg_temp.check((select count(*) from profiles) = 3, 'mum sees the profiles of her housemates only');

-- Roles and reminder settings.
select pg_temp.fails($$update memberships set role = 'owner' where user_id = auth.uid()$$,
  'members cannot make themselves owners');
update memberships set notify_expiry = false where user_id = auth.uid();
select pg_temp.check((select notify_expiry from memberships where user_id = auth.uid()) = false,
  'mum can mute expiry reminders for herself');
update memberships set notify_chores = false where user_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.check((select notify_chores from memberships where user_id = '00000000-0000-0000-0000-00000000000a'),
  'mum cannot change your reminder settings');
select pg_temp.fails($$select set_member_role(current_setting('test.family')::uuid, auth.uid(), 'owner')$$,
  'members cannot promote themselves through the function either');

-- Strangers see nothing.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
select pg_temp.check((select count(*) from homes) = 0, 'a stranger sees no homes');
select pg_temp.check((select count(*) from items) = 0, 'a stranger sees no items');
select pg_temp.fails($$insert into items (home_id, name) values (current_setting('test.family')::uuid, 'Spam')$$,
  'a stranger cannot add items to your home');
select pg_temp.fails($$select join_home('AAAA-AAAA')$$, 'a wrong invite code is refused');

-- Moving out: a second home with Alvin.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select pg_temp.fails($$select leave_home(current_setting('test.family')::uuid)$$,
  'the only owner cannot leave while others are still in the home');
select set_config('test.alvin', (select id::text from create_home('Home with Alvin')), false);
select set_config('test.code2', create_invite(current_setting('test.alvin')::uuid), false);
select pg_temp.check((select count(*) from homes) = 2, 'you are in two homes');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
select join_home(current_setting('test.code2'));
select pg_temp.check((select count(*) from homes) = 1, 'alvin sees only the home he joined');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select pg_temp.check((select count(*) from homes) = 1, 'mum does not see the home with alvin');

-- Items cannot point at another home's location.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select pg_temp.fails($$insert into items (home_id, location_id, name)
  select current_setting('test.family')::uuid, id, 'Wrong shelf' from locations
  where home_id = current_setting('test.alvin')::uuid limit 1$$,
  'an item cannot use a location from a different home');

-- Chores and points.
insert into chores (home_id, title, assignee_id, points, repeat_every_days)
  values (current_setting('test.family')::uuid, 'Take out the recycling', '00000000-0000-0000-0000-00000000000c', 15, 7);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select set_config('test.done', (select id::text from complete_chore((select id from chores limit 1))), false);
select pg_temp.check((select points from chore_completions) = 15, 'completing a chore records its points');
select pg_temp.check((select next_due from chores) = current_date + 7, 'a weekly chore moves to next week');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select pg_temp.fails($$select uncomplete_chore(current_setting('test.done')::uuid)$$,
  'mum cannot undo dad''s chore');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select uncomplete_chore(current_setting('test.done')::uuid);
select pg_temp.check((select next_due from chores) = current_date, 'undoing puts the chore back to today');
select pg_temp.check((select count(*) from chore_completions) = 0, 'undoing removes the points');

-- Leaving a home.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select leave_home(current_setting('test.family')::uuid);
select pg_temp.check((select count(*) from items) = 0, 'after leaving, mum no longer sees the fridge');
select pg_temp.check((select count(*) from homes) = 0, 'after leaving, mum has no homes');
select join_home(current_setting('test.code'));
select pg_temp.check((select count(*) from items) = 1, 'mum can rejoin with a valid code');

-- Expired invites.
reset role;
update invites set expires_at = now() - interval '1 minute';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
select pg_temp.fails($$select join_home(current_setting('test.code'))$$, 'an expired invite is refused');

-- Signed-out visitors get nothing.
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.fails($$select count(*) from homes$$, 'signed-out visitors cannot read homes');
select pg_temp.fails($$select create_home('Nope')$$, 'signed-out visitors cannot create homes');
reset role;

\o
\echo 'All database checks passed.'
