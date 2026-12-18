-- Personal + shared spaces, hike logging, pin-dropped places, and stats.

create type public.space_kind as enum ('personal', 'shared');

alter table public.spaces
  add column kind public.space_kind not null default 'shared';

-- One personal space per person. Shared spaces can be many.
create unique index spaces_one_personal_per_user
  on public.spaces (created_by)
  where kind = 'personal';

alter table public.space_members drop constraint if exists space_members_user_id_key;

-- ---------------------------------------------------------------------------
-- Signup: every new account gets its personal space from the database.
-- ---------------------------------------------------------------------------

create function private.create_personal_space_on_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_space_id uuid;
  v_display_name text := left(
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Me'
    ),
    40
  );
begin
  insert into public.spaces (name, kind, created_by)
  values ('Me', 'personal', new.id)
  returning id into v_space_id;

  insert into public.space_members (space_id, user_id, display_name)
  values (v_space_id, new.id, v_display_name);

  return new;
end;
$$;

create trigger on_auth_user_created_personal_space
  after insert on auth.users
  for each row execute function private.create_personal_space_on_signup();

-- Backfill personal spaces for existing accounts.
do $$
declare
  u record;
  v_space_id uuid;
  v_display_name text;
begin
  for u in
    select au.id, au.email, au.raw_user_meta_data
    from auth.users au
    where not exists (
      select 1 from public.spaces s where s.kind = 'personal' and s.created_by = au.id
    )
  loop
    v_display_name := left(
      coalesce(
        nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
        nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
        'Me'
      ),
      40
    );
    insert into public.spaces (name, kind, created_by)
    values ('Me', 'personal', u.id)
    returning id into v_space_id;
    insert into public.space_members (space_id, user_id, display_name)
    values (v_space_id, u.id, v_display_name);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Personal space rules (enforced in the database, not only the UI).
-- ---------------------------------------------------------------------------

create function private.enforce_personal_space_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind public.space_kind;
  v_created_by uuid;
begin
  select kind, created_by into v_kind, v_created_by
  from public.spaces
  where id = new.space_id;

  if v_kind = 'personal' then
    if v_created_by is distinct from new.user_id then
      raise exception 'A personal space belongs to its owner only.' using errcode = '42501';
    end if;
    if exists (
      select 1 from public.space_members m
      where m.space_id = new.space_id and m.user_id <> new.user_id
    ) then
      raise exception 'A personal space can only have one member.' using errcode = '23514';
    end if;
    if exists (
      select 1
      from public.space_members m
      join public.spaces s on s.id = m.space_id
      where m.user_id = new.user_id
        and s.kind = 'personal'
        and m.space_id <> new.space_id
    ) then
      raise exception 'You can only have one personal space.' using errcode = '23505';
    end if;
  end if;
  return new;
end;
$$;

create trigger space_members_enforce_personal
  before insert or update on public.space_members
  for each row execute function private.enforce_personal_space_membership();

create function private.enforce_personal_space_kind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'personal' then
    if new.created_by is null then
      raise exception 'A personal space needs an owner.' using errcode = '23514';
    end if;
    if exists (
      select 1 from public.space_members m
      where m.space_id = new.id and m.user_id is distinct from new.created_by
    ) then
      raise exception 'A personal space can only have one member.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger spaces_enforce_personal_kind
  before insert or update of kind, created_by on public.spaces
  for each row execute function private.enforce_personal_space_kind();

create function private.enforce_shared_space_invites()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.spaces where id = new.space_id and kind = 'shared') then
    raise exception 'Personal spaces cannot be shared.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger space_invites_shared_only
  before insert or update on public.space_invites
  for each row execute function private.enforce_shared_space_invites();

-- ---------------------------------------------------------------------------
-- Places and visits: pin-dropped place metadata and optional hike details.
-- ---------------------------------------------------------------------------

alter table public.places
  add column country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$');

alter table public.visits
  add column hike_details jsonb check (hike_details is null or jsonb_typeof(hike_details) = 'object');

-- would_return only applies in shared spaces; personal ratings may omit it.
alter table public.visit_ratings alter column would_return drop not null;

create function private.require_would_return_in_shared_space()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.would_return is null
    and exists (select 1 from public.spaces where id = new.space_id and kind = 'shared')
  then
    raise exception 'Say whether you would go back.' using errcode = '23502';
  end if;
  return new;
end;
$$;

create trigger visit_ratings_require_would_return
  before insert or update on public.visit_ratings
  for each row execute function private.require_would_return_in_shared_space();

-- ---------------------------------------------------------------------------
-- Shared-space RPCs.
-- ---------------------------------------------------------------------------

create or replace function public.create_space(p_name text, p_display_name text)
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
    raise exception 'Give your shared log a name (1–60 characters).' using errcode = '22023';
  end if;
  if char_length(v_display_name) not between 1 and 40 then
    raise exception 'Add your name (1–40 characters).' using errcode = '22023';
  end if;

  insert into public.spaces (name, kind, created_by)
  values (v_name, 'shared', v_uid)
  returning id into v_space_id;

  insert into public.space_members (space_id, user_id, display_name)
  values (v_space_id, v_uid, v_display_name);

  return v_space_id;
end;
$$;

drop function public.create_space_invite();

create function public.create_space_invite(p_space_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_kind public.space_kind;
  v_code text;
  v_attempt integer := 0;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  if p_space_id is null then
    raise exception 'Pick a space first.' using errcode = '22023';
  end if;

  select kind into v_kind
  from public.spaces
  where id = p_space_id
  for update;

  if not found or not exists (
    select 1 from public.space_members where space_id = p_space_id and user_id = v_uid
  ) then
    raise exception 'You need to be in that space first.' using errcode = 'P0001';
  end if;
  if v_kind <> 'shared' then
    raise exception 'Personal spaces cannot be shared.' using errcode = 'P0001';
  end if;

  if (select count(*) from public.space_members where space_id = p_space_id) >= 2 then
    raise exception 'Your space already has two people.' using errcode = 'P0001';
  end if;

  select code into v_code
  from public.space_invites
  where space_id = p_space_id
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
      values (p_space_id, v_code, v_uid);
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

create or replace function public.redeem_space_invite(p_code text)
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

  if exists (
    select 1 from public.spaces where id = v_invite.space_id and kind <> 'shared'
  ) then
    raise exception 'That invite is invalid or has expired.' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.space_members
    where space_id = v_invite.space_id and user_id = v_uid
  ) then
    return v_invite.space_id;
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
-- Stats: computed views/functions, always through the caller's RLS.
-- ---------------------------------------------------------------------------

create view public.space_stats
with (security_invoker = true)
as
with visited as (
  select
    v.space_id,
    v.place_id,
    v.hike_details,
    p.category,
    p.country_code
  from public.visits v
  join public.places p on p.id = v.place_id and p.space_id = v.space_id
),
stops as (
  select space_id, count(*)::int as stops from public.visits group by space_id
),
visited_places as (
  select space_id, count(distinct place_id)::int as places from public.visits group by space_id
),
countries as (
  select space_id, count(distinct upper(country_code))::int as countries
  from visited
  where country_code is not null and btrim(country_code) <> ''
  group by space_id
),
worth as (
  select v.space_id, count(distinct v.place_id)::int as worth_returning
  from public.visits v
  where exists (
    select 1
    from public.visit_ratings r
    where r.visit_id = v.id
      and r.space_id = v.space_id
      and r.would_return = 'yes'
    group by r.visit_id
    having count(distinct r.user_id) >= 2
  )
  group by v.space_id
),
up_next as (
  select space_id, count(*)::int as up_next
  from public.plans
  where status in ('idea', 'planned')
  group by space_id
)
select
  s.id as space_id,
  s.kind,
  coalesce(st.stops, 0)::int as stops,
  coalesce(vp.places, 0)::int as places,
  coalesce(c.countries, 0)::int as countries,
  case when s.kind = 'shared' then coalesce(w.worth_returning, 0)::int else 0 end as worth_returning,
  coalesce(u.up_next, 0)::int as up_next
from public.spaces s
left join stops st on st.space_id = s.id
left join visited_places vp on vp.space_id = s.id
left join countries c on c.space_id = s.id
left join worth w on w.space_id = s.id
left join up_next u on u.space_id = s.id;

create function public.my_stats(p_include_shared boolean default false)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with my_visits as (
    select
      v.place_id,
      v.space_id,
      v.hike_details,
      p.category,
      p.country_code,
      p.google_place_id
    from public.visits v
    join public.places p on p.id = v.place_id and p.space_id = v.space_id
    join public.spaces s on s.id = v.space_id
    where v.added_by = (select auth.uid())
      and exists (
        select 1 from public.space_members m
        where m.space_id = v.space_id and m.user_id = (select auth.uid())
      )
      and (
        s.kind = 'personal'
        or (coalesce(p_include_shared, false) and s.kind = 'shared')
      )
  )
  select jsonb_build_object(
    'countries', (
      select count(distinct upper(country_code))::int
      from my_visits
      where country_code is not null and btrim(country_code) <> ''
    ),
    'mountains', (
      select count(distinct coalesce(google_place_id, place_id::text))::int
      from my_visits
      where lower(btrim(category)) = 'hike'
        and coalesce(hike_details ->> 'summited', 'true') <> 'false'
    ),
    'hikes', (
      select count(*)::int
      from my_visits
      where lower(btrim(category)) = 'hike'
    )
  );
$$;

-- Members may correct a place's category (for example, mark a saved place as a hike).
create policy "places_update_members" on public.places
  for update to authenticated
  using (private.is_space_member(space_id))
  with check (private.is_space_member(space_id));

-- ---------------------------------------------------------------------------
-- Privileges.
-- ---------------------------------------------------------------------------

grant update (category, country_code) on public.places to authenticated;

revoke all on function private.create_personal_space_on_signup() from public, anon, authenticated;
revoke all on function private.enforce_personal_space_membership() from public, anon, authenticated;
revoke all on function private.enforce_personal_space_kind() from public, anon, authenticated;
revoke all on function private.enforce_shared_space_invites() from public, anon, authenticated;
revoke all on function private.require_would_return_in_shared_space() from public, anon, authenticated;

revoke all on public.space_stats from public, anon, authenticated;
grant select on public.space_stats to authenticated;

revoke all on function public.my_stats(boolean) from public, anon, authenticated;
grant execute on function public.my_stats(boolean) to authenticated;

revoke all on function public.create_space_invite(uuid) from public, anon;
grant execute on function public.create_space_invite(uuid) to authenticated;
