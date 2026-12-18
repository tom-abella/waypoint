-- Waypoint: shared place log for two people.
-- Everything hangs off a space. Access is decided by membership, never by who created a row.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.plan_status as enum ('idea', 'planned', 'done');
create type public.would_return as enum ('yes', 'maybe', 'no');

create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.space_members (
  space_id uuid not null references public.spaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  -- Blinding: hide the other person's rating until you've added your own.
  hide_partner_until_rated boolean not null default true,
  joined_at timestamptz not null default now(),
  primary key (space_id, user_id),
  -- One space per person in Waypoint. Both people share that space.
  unique (user_id)
);

create table public.space_invites (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  code text not null unique check (code ~ '^[a-z0-9]{16,32}$'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_by uuid references auth.users (id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz
);

create index space_invites_space_idx on public.space_invites (space_id);

create table public.places (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  google_place_id text not null check (char_length(google_place_id) between 1 and 300),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  address text not null default '',
  category text not null default '',
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),
  google_maps_url text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (space_id, google_place_id),
  unique (id, space_id)
);

create index places_space_idx on public.places (space_id);

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  place_id uuid not null,
  visited_on date not null default current_date,
  added_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, space_id),
  foreign key (place_id, space_id) references public.places (id, space_id) on delete cascade
);

create index visits_space_date_idx on public.visits (space_id, visited_on desc, created_at desc);
create index visits_place_idx on public.visits (place_id);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  name text not null check (name = lower(btrim(name)) and char_length(name) between 1 and 24),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (space_id, name),
  unique (id, space_id)
);

create index tags_space_idx on public.tags (space_id);

create table public.visit_tags (
  visit_id uuid not null,
  tag_id uuid not null,
  space_id uuid not null references public.spaces (id) on delete cascade,
  primary key (visit_id, tag_id),
  foreign key (visit_id, space_id) references public.visits (id, space_id) on delete cascade,
  foreign key (tag_id, space_id) references public.tags (id, space_id) on delete cascade
);

create index visit_tags_tag_idx on public.visit_tags (tag_id);
create index visit_tags_space_idx on public.visit_tags (space_id);

create table public.visit_ratings (
  visit_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  space_id uuid not null references public.spaces (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  note text check (note is null or char_length(note) <= 1000),
  would_return public.would_return not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (visit_id, user_id),
  foreign key (visit_id, space_id) references public.visits (id, space_id) on delete cascade
);

create index visit_ratings_space_idx on public.visit_ratings (space_id);
create index visit_ratings_user_idx on public.visit_ratings (user_id);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  place_id uuid not null,
  status public.plan_status not null default 'idea',
  note text check (note is null or char_length(note) <= 500),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (place_id, space_id) references public.places (id, space_id) on delete cascade
);

-- A place can have one open plan at a time. Finished plans stay as history.
create unique index plans_one_open_per_place
  on public.plans (space_id, place_id)
  where status in ('idea', 'planned');
create index plans_space_idx on public.plans (space_id, status);

-- ---------------------------------------------------------------------------
-- Private helpers (security definer so policies can query membership/ratings
-- without recursing through RLS).
-- ---------------------------------------------------------------------------

create function private.is_space_member(p_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.space_members m
    where m.space_id = p_space_id
      and m.user_id = (select auth.uid())
  );
$$;

create function private.has_rated_visit(p_visit_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.visit_ratings r
    where r.visit_id = p_visit_id
      and r.user_id = (select auth.uid())
  );
$$;

create function private.hide_partner_until_rated(p_space_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select m.hide_partner_until_rated
      from public.space_members m
      where m.space_id = p_space_id
        and m.user_id = (select auth.uid())
    ),
    true
  );
$$;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger visit_ratings_set_updated_at
  before update on public.visit_ratings
  for each row execute function private.set_updated_at();

create trigger plans_set_updated_at
  before update on public.plans
  for each row execute function private.set_updated_at();

-- Logging a stop at a place crosses it off Up next automatically.
create function private.plans_mark_done_on_visit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.plans
  set status = 'done', updated_at = now()
  where space_id = new.space_id
    and place_id = new.place_id
    and status in ('idea', 'planned');
  return new;
end;
$$;

create trigger visits_mark_plan_done
  after insert on public.visits
  for each row execute function private.plans_mark_done_on_visit();

-- Removing a place from Up next shouldn't leave a ghost row that blocks suggestions.
create function private.plans_cleanup_orphan_place()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.places p
  where p.id = old.place_id
    and p.space_id = old.space_id
    and not exists (select 1 from public.visits v where v.place_id = p.id)
    and not exists (select 1 from public.plans pl where pl.place_id = p.id);
  return old;
end;
$$;

create trigger plans_cleanup_orphan_place
  after delete on public.plans
  for each row execute function private.plans_cleanup_orphan_place();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.space_invites enable row level security;
alter table public.places enable row level security;
alter table public.visits enable row level security;
alter table public.tags enable row level security;
alter table public.visit_tags enable row level security;
alter table public.visit_ratings enable row level security;
alter table public.plans enable row level security;

create policy "spaces_select_members" on public.spaces
  for select to authenticated
  using (private.is_space_member(id));

create policy "spaces_update_members" on public.spaces
  for update to authenticated
  using (private.is_space_member(id))
  with check (private.is_space_member(id));

create policy "space_members_select_members" on public.space_members
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_space_member(space_id));

create policy "space_members_update_own" on public.space_members
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "space_invites_select_members" on public.space_invites
  for select to authenticated
  using (private.is_space_member(space_id));

create policy "places_select_members" on public.places
  for select to authenticated
  using (private.is_space_member(space_id));

create policy "places_insert_members" on public.places
  for insert to authenticated
  with check (private.is_space_member(space_id) and created_by = (select auth.uid()));

create policy "places_delete_members" on public.places
  for delete to authenticated
  using (private.is_space_member(space_id));

create policy "visits_select_members" on public.visits
  for select to authenticated
  using (private.is_space_member(space_id));

create policy "visits_insert_members" on public.visits
  for insert to authenticated
  with check (private.is_space_member(space_id) and added_by = (select auth.uid()));

create policy "visits_update_members" on public.visits
  for update to authenticated
  using (private.is_space_member(space_id))
  with check (private.is_space_member(space_id));

create policy "visits_delete_members" on public.visits
  for delete to authenticated
  using (private.is_space_member(space_id));

create policy "tags_select_members" on public.tags
  for select to authenticated
  using (private.is_space_member(space_id));

create policy "tags_insert_members" on public.tags
  for insert to authenticated
  with check (private.is_space_member(space_id) and created_by = (select auth.uid()));

create policy "tags_delete_members" on public.tags
  for delete to authenticated
  using (private.is_space_member(space_id));

create policy "visit_tags_select_members" on public.visit_tags
  for select to authenticated
  using (private.is_space_member(space_id));

create policy "visit_tags_insert_members" on public.visit_tags
  for insert to authenticated
  with check (private.is_space_member(space_id));

create policy "visit_tags_delete_members" on public.visit_tags
  for delete to authenticated
  using (private.is_space_member(space_id));

-- You can always read your own rating. The other person's rating is hidden while
-- your hide_partner_until_rated setting is on and you haven't rated this visit yet.
create policy "visit_ratings_select_visible" on public.visit_ratings
  for select to authenticated
  using (
    private.is_space_member(space_id)
    and (
      user_id = (select auth.uid())
      or not private.hide_partner_until_rated(space_id)
      or private.has_rated_visit(visit_id)
    )
  );

create policy "visit_ratings_insert_own" on public.visit_ratings
  for insert to authenticated
  with check (private.is_space_member(space_id) and user_id = (select auth.uid()));

create policy "visit_ratings_update_own" on public.visit_ratings
  for update to authenticated
  using (private.is_space_member(space_id) and user_id = (select auth.uid()))
  with check (private.is_space_member(space_id) and user_id = (select auth.uid()));

create policy "visit_ratings_delete_own" on public.visit_ratings
  for delete to authenticated
  using (private.is_space_member(space_id) and user_id = (select auth.uid()));

create policy "plans_select_members" on public.plans
  for select to authenticated
  using (private.is_space_member(space_id));

create policy "plans_insert_members" on public.plans
  for insert to authenticated
  with check (private.is_space_member(space_id) and created_by = (select auth.uid()));

create policy "plans_update_members" on public.plans
  for update to authenticated
  using (private.is_space_member(space_id))
  with check (private.is_space_member(space_id));

create policy "plans_delete_members" on public.plans
  for delete to authenticated
  using (private.is_space_member(space_id));

-- ---------------------------------------------------------------------------
-- RPCs: the only ways to create a space, mint an invite, or join a space.
-- ---------------------------------------------------------------------------

create function public.create_space(p_name text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := btrim(coalesce(p_name, ''));
  v_display_name text := btrim(coalesce(p_display_name, ''));
  v_space_id uuid;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  if char_length(v_name) not between 1 and 60 then
    raise exception 'Give your log a name (1–60 characters).' using errcode = '22023';
  end if;
  if char_length(v_display_name) not between 1 and 40 then
    raise exception 'Add your name (1–40 characters).' using errcode = '22023';
  end if;
  if exists (select 1 from public.space_members where user_id = v_uid) then
    raise exception 'You are already in a space.' using errcode = '23505';
  end if;

  insert into public.spaces (name, created_by)
  values (v_name, v_uid)
  returning id into v_space_id;

  insert into public.space_members (space_id, user_id, display_name)
  values (v_space_id, v_uid, v_display_name);

  return v_space_id;
exception
  when unique_violation then
    raise exception 'You are already in a space.' using errcode = '23505';
end;
$$;

create function public.create_space_invite()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_space_id uuid;
  v_code text;
  v_attempt integer := 0;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;

  select space_id into v_space_id
  from public.space_members
  where user_id = v_uid;
  if not found then
    raise exception 'You need a space before inviting anyone.' using errcode = 'P0001';
  end if;

  -- Serialise invite creation and joining per space.
  perform 1 from public.spaces where id = v_space_id for update;

  if (select count(*) from public.space_members where space_id = v_space_id) >= 2 then
    raise exception 'Your space already has two people.' using errcode = 'P0001';
  end if;

  select code into v_code
  from public.space_invites
  where space_id = v_space_id
    and used_at is null
    and revoked_at is null
    and expires_at > now()
  order by created_at desc
  limit 1;
  if found then
    return v_code;
  end if;

  loop
    v_attempt := v_attempt + 1;
    v_code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 20);
    begin
      insert into public.space_invites (space_id, code, created_by)
      values (v_space_id, v_code, v_uid);
      return v_code;
    exception
      when unique_violation then
        if v_attempt >= 5 then
          raise;
        end if;
    end;
  end loop;
end;
$$;

create function public.redeem_space_invite(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_invite public.space_invites%rowtype;
  v_display_name text;
  v_existing_space uuid;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;

  select * into v_invite
  from public.space_invites
  where code = v_code
    and used_at is null
    and revoked_at is null
    and expires_at > now()
  for update;
  if not found then
    raise exception 'That invite is invalid or has expired.' using errcode = 'P0001';
  end if;

  select space_id into v_existing_space
  from public.space_members
  where user_id = v_uid;
  if found then
    if v_existing_space = v_invite.space_id then
      return v_invite.space_id;
    end if;
    raise exception 'You are already in another space.' using errcode = '23505';
  end if;

  -- Same lock as create_space_invite, so two people can't squeeze into one spot.
  perform 1 from public.spaces where id = v_invite.space_id for update;

  if (select count(*) from public.space_members where space_id = v_invite.space_id) >= 2 then
    raise exception 'That space is already full.' using errcode = 'P0001';
  end if;

  v_display_name := left(
    coalesce(
      nullif(btrim(auth.jwt() -> 'user_metadata' ->> 'display_name'), ''),
      nullif(split_part(coalesce(auth.jwt() ->> 'email', ''), '@', 1), ''),
      'Someone'
    ),
    40
  );

  insert into public.space_members (space_id, user_id, display_name)
  values (v_invite.space_id, v_uid, v_display_name);

  update public.space_invites
  set used_by = v_uid, used_at = now()
  where id = v_invite.id;

  return v_invite.space_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges. RLS decides rows; grants decide which verbs and columns exist.
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

grant select on public.spaces to authenticated;
grant update (name) on public.spaces to authenticated;
grant select on public.space_members to authenticated;
grant update (display_name, hide_partner_until_rated) on public.space_members to authenticated;
grant select on public.space_invites to authenticated;
grant select, insert, delete on public.places to authenticated;
grant select, insert, delete on public.visits to authenticated;
grant update (visited_on) on public.visits to authenticated;
grant select, insert, delete on public.tags to authenticated;
grant select, insert, delete on public.visit_tags to authenticated;
grant select, insert, delete on public.visit_ratings to authenticated;
grant update (rating, note, would_return) on public.visit_ratings to authenticated;
grant select, insert, delete on public.plans to authenticated;
grant update (status, note) on public.plans to authenticated;

grant execute on function private.is_space_member(uuid) to authenticated;
grant execute on function private.has_rated_visit(uuid) to authenticated;
grant execute on function private.hide_partner_until_rated(uuid) to authenticated;

grant execute on function public.create_space(text, text) to authenticated;
grant execute on function public.create_space_invite() to authenticated;
grant execute on function public.redeem_space_invite(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime. Replica identity full lets delete events be checked against RLS.
-- ---------------------------------------------------------------------------

alter table public.space_members replica identity full;
alter table public.places replica identity full;
alter table public.visits replica identity full;
alter table public.tags replica identity full;
alter table public.visit_tags replica identity full;
alter table public.visit_ratings replica identity full;
alter table public.plans replica identity full;

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;

  foreach t in array array[
    'space_members', 'places', 'visits', 'tags', 'visit_tags', 'visit_ratings', 'plans'
  ]
  loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
