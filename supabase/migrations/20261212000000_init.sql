-- nook: households, expiry tracking and chores.
--
-- Everything belongs to a home. A person sees a home's data only while they
-- have an active membership in it (left_at is null). Private items are seen
-- only by their owner, even inside a shared home.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  -- Look & feel is per person, never per home.
  theme text not null default 'minimal'
    check (theme in ('minimal', 'sunny', 'soda', 'bubblegum', 'matcha', 'midnight')),
  -- null means "follow the theme's default" (off for minimal, on for the rest).
  fun_extras boolean,
  created_at timestamptz not null default now()
);

create table public.homes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.memberships (
  home_id uuid not null references public.homes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  -- Each member's own reminder settings for this home.
  notify_expiry boolean not null default true,
  notify_chores boolean not null default true,
  notify_upkeep boolean not null default true,
  primary key (home_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

create table public.invites (
  code text primary key,
  home_id uuid not null references public.homes (id) on delete cascade,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  kind text not null default 'other'
    check (kind in ('fridge', 'freezer', 'pantry', 'bathroom', 'other')),
  sort int not null default 0,
  unique (id, home_id)
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes (id) on delete cascade,
  location_id uuid,
  name text not null check (char_length(name) between 1 and 80),
  expiry_date date,
  opened_on date,
  days_good_after_opening int check (days_good_after_opening > 0),
  visibility text not null default 'shared' check (visibility in ('shared', 'private')),
  owner_id uuid references auth.users (id),
  status text not null default 'active' check (status in ('active', 'used', 'binned')),
  finished_at timestamptz,
  finished_by uuid references auth.users (id),
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now(),
  constraint items_private_has_owner check (visibility = 'shared' or owner_id is not null),
  -- A location must belong to the same home as the item.
  constraint items_location_same_home foreign key (location_id, home_id)
    references public.locations (id, home_id) on delete set null (location_id)
);
create index items_home_status_idx on public.items (home_id, status);

create table public.chores (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references public.homes (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  assignee_id uuid references auth.users (id),
  points int not null default 10 check (points between 0 and 100),
  -- null means a one-off chore.
  repeat_every_days int check (repeat_every_days > 0),
  -- null means done (one-off chores only).
  next_due date default current_date,
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now()
);
create index chores_home_idx on public.chores (home_id);

create table public.chore_completions (
  id uuid primary key default gen_random_uuid(),
  chore_id uuid not null references public.chores (id) on delete cascade,
  home_id uuid not null references public.homes (id) on delete cascade,
  user_id uuid not null references auth.users (id),
  points int not null,
  completed_on date not null default current_date,
  -- The chore's due date before this completion, so it can be undone.
  previous_due date,
  created_at timestamptz not null default now()
);
create index chore_completions_home_idx on public.chore_completions (home_id, completed_on);

-- ---------------------------------------------------------------------------
-- Membership helpers (security definer so policies can use them without
-- recursing into the memberships policies).
-- ---------------------------------------------------------------------------

create function public.is_member(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.home_id = h and m.user_id = auth.uid() and m.left_at is null
  );
$$;

create function public.is_owner(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.home_id = h and m.user_id = auth.uid() and m.left_at is null and m.role = 'owner'
  );
$$;

create function public.shares_home(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.memberships a
    join public.memberships b on b.home_id = a.home_id
    where a.user_id = auth.uid() and a.left_at is null
      and b.user_id = other and b.left_at is null
  );
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.homes enable row level security;
alter table public.memberships enable row level security;
alter table public.invites enable row level security;
alter table public.locations enable row level security;
alter table public.items enable row level security;
alter table public.chores enable row level security;
alter table public.chore_completions enable row level security;

create policy "see yourself and housemates" on public.profiles
  for select using (id = auth.uid() or public.shares_home(id));
create policy "edit your own profile" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

create policy "members see their homes" on public.homes
  for select using (public.is_member(id));
create policy "owners rename homes" on public.homes
  for update using (public.is_owner(id)) with check (public.is_owner(id));

create policy "members see the member list" on public.memberships
  for select using (public.is_member(home_id));
create policy "members edit their own reminder settings" on public.memberships
  for update using (user_id = auth.uid() and left_at is null)
  with check (user_id = auth.uid());

create policy "members see invites" on public.invites
  for select using (public.is_member(home_id));

create policy "members manage locations" on public.locations
  for all using (public.is_member(home_id)) with check (public.is_member(home_id));

create policy "members see shared items and their own private ones" on public.items
  for select using (
    public.is_member(home_id) and (visibility = 'shared' or owner_id = auth.uid())
  );
create policy "members add items" on public.items
  for insert with check (
    public.is_member(home_id)
    and created_by = auth.uid()
    and (visibility = 'shared' or owner_id = auth.uid())
  );
create policy "members change items they can see" on public.items
  for update using (
    public.is_member(home_id) and (visibility = 'shared' or owner_id = auth.uid())
  ) with check (
    public.is_member(home_id) and (visibility = 'shared' or owner_id = auth.uid())
  );
create policy "members remove items they can see" on public.items
  for delete using (
    public.is_member(home_id) and (visibility = 'shared' or owner_id = auth.uid())
  );

create policy "members manage chores" on public.chores
  for all using (public.is_member(home_id)) with check (public.is_member(home_id));

create policy "members see completions" on public.chore_completions
  for select using (public.is_member(home_id));

-- Table privileges. Column lists keep people from editing fields like their
-- role or a home's creator directly; those go through the functions below.
revoke all on public.profiles, public.homes, public.memberships, public.invites,
  public.locations, public.items, public.chores, public.chore_completions
  from anon, authenticated;

grant select on public.profiles, public.homes, public.memberships, public.invites,
  public.chore_completions to authenticated;
grant update (display_name, theme, fun_extras) on public.profiles to authenticated;
grant update (name) on public.homes to authenticated;
grant update (notify_expiry, notify_chores, notify_upkeep) on public.memberships to authenticated;
grant select, insert, update, delete on public.locations, public.items, public.chores
  to authenticated;

-- ---------------------------------------------------------------------------
-- New accounts get a profile.
-- ---------------------------------------------------------------------------

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(coalesce(new.email, ''), '@', 1)), 40)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Actions
-- ---------------------------------------------------------------------------

create function public.create_home(p_name text) returns public.homes
language plpgsql security definer set search_path = public as $$
declare
  h public.homes;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  insert into public.homes (name, created_by) values (trim(p_name), auth.uid()) returning * into h;
  insert into public.memberships (home_id, user_id, role) values (h.id, auth.uid(), 'owner');
  insert into public.locations (home_id, name, kind, sort) values
    (h.id, 'Fridge', 'fridge', 0),
    (h.id, 'Freezer', 'freezer', 1),
    (h.id, 'Pantry', 'pantry', 2),
    (h.id, 'Bathroom', 'bathroom', 3);
  return h;
end;
$$;

create function public.create_invite(p_home uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  new_code text;
begin
  if not public.is_member(p_home) then
    raise exception 'Only members can invite people';
  end if;
  loop
    new_code := '';
    for i in 1..8 loop
      new_code := new_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
      if i = 4 then new_code := new_code || '-'; end if;
    end loop;
    exit when not exists (select 1 from public.invites where code = new_code);
  end loop;
  insert into public.invites (code, home_id, created_by) values (new_code, p_home, auth.uid());
  return new_code;
end;
$$;

create function public.join_home(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  inv public.invites;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  select * into inv from public.invites
  where code = upper(trim(p_code)) and expires_at > now();
  if not found then
    raise exception 'That invite code is wrong or has expired';
  end if;
  insert into public.memberships (home_id, user_id, role)
  values (inv.home_id, auth.uid(), 'member')
  on conflict (home_id, user_id)
  do update set left_at = null, joined_at = now()
  where public.memberships.left_at is not null;
  return inv.home_id;
end;
$$;

create function public.leave_home(p_home uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  me public.memberships;
begin
  select * into me from public.memberships
  where home_id = p_home and user_id = auth.uid() and left_at is null;
  if not found then
    raise exception 'You are not in this home';
  end if;
  if me.role = 'owner'
     and not exists (
       select 1 from public.memberships
       where home_id = p_home and role = 'owner' and left_at is null and user_id <> auth.uid()
     )
     and exists (
       select 1 from public.memberships
       where home_id = p_home and left_at is null and user_id <> auth.uid()
     ) then
    raise exception 'Make someone else an owner before you leave';
  end if;
  update public.memberships set left_at = now()
  where home_id = p_home and user_id = auth.uid();
end;
$$;

create function public.set_member_role(p_home uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner(p_home) then
    raise exception 'Only owners can change roles';
  end if;
  if p_role not in ('owner', 'member') then
    raise exception 'Unknown role';
  end if;
  if p_user = auth.uid() and p_role = 'member'
     and not exists (
       select 1 from public.memberships
       where home_id = p_home and role = 'owner' and left_at is null and user_id <> auth.uid()
     ) then
    raise exception 'A home needs at least one owner';
  end if;
  update public.memberships set role = p_role
  where home_id = p_home and user_id = p_user and left_at is null;
end;
$$;

create function public.remove_member(p_home uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner(p_home) then
    raise exception 'Only owners can remove people';
  end if;
  if p_user = auth.uid() then
    raise exception 'Use leave home to remove yourself';
  end if;
  update public.memberships set left_at = now()
  where home_id = p_home and user_id = p_user and left_at is null;
end;
$$;

create function public.complete_chore(p_chore uuid) returns public.chore_completions
language plpgsql security definer set search_path = public as $$
declare
  c public.chores;
  done public.chore_completions;
begin
  select * into c from public.chores where id = p_chore for update;
  if not found or not public.is_member(c.home_id) then
    raise exception 'Chore not found';
  end if;
  insert into public.chore_completions (chore_id, home_id, user_id, points, previous_due)
  values (c.id, c.home_id, auth.uid(), c.points, c.next_due)
  returning * into done;
  update public.chores
  set next_due = case when repeat_every_days is null then null
                      else current_date + repeat_every_days end
  where id = c.id;
  return done;
end;
$$;

create function public.uncomplete_chore(p_completion uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  done public.chore_completions;
begin
  select * into done from public.chore_completions
  where id = p_completion and user_id = auth.uid();
  if not found then
    raise exception 'You can only undo your own chores';
  end if;
  update public.chores set next_due = done.previous_due where id = done.chore_id;
  delete from public.chore_completions where id = done.id;
end;
$$;

revoke execute on function public.create_home(text), public.create_invite(uuid),
  public.join_home(text), public.leave_home(uuid), public.set_member_role(uuid, uuid, text),
  public.remove_member(uuid, uuid), public.complete_chore(uuid), public.uncomplete_chore(uuid)
  from public, anon;
grant execute on function public.create_home(text), public.create_invite(uuid),
  public.join_home(text), public.leave_home(uuid), public.set_member_role(uuid, uuid, text),
  public.remove_member(uuid, uuid), public.complete_chore(uuid), public.uncomplete_chore(uuid)
  to authenticated;
