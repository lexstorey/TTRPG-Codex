-- tools/sync/door.sql — v50.0: Cloudflare's login is the front door. Run it after lock.sql.
--
-- Cloudflare Access asks for an email and a code before the site opens. The app hands that sign-in on
-- (functions/door.js), tools/sync/door.ts checks it with Cloudflare's own keys, and the device is let in
-- here for three days at a time. A campaign's own password is then a lock somebody may put on it.
--
-- Nothing changes until the door is on:   update gate.house set door_on = true;
-- and it goes back to how it was with:    update gate.house set door_on = false;
-- (Campaigns without a lock then need their old password again. Nothing is open to everybody.)
create table gate.house (only_one boolean primary key default true check (only_one), door_on boolean not null default false);
insert into gate.house default values;
create table gate.let_in (                -- devices Cloudflare has signed in
  user_id  uuid primary key references auth.users(id) on delete cascade,
  person   text not null,                 -- Cloudflare's own id for them, not their email
  until    timestamptz not null,
  first_at timestamptz not null default now(),
  last_at  timestamptz not null default now()
);
create index let_in_person on gate.let_in (person);
alter table gate.house enable row level security;
alter table gate.let_in enable row level security;
revoke all on gate.house, gate.let_in from public, anon, authenticated;
alter table gate.campaigns add column locked boolean not null default true;
alter table gate.campaigns add column ask_key text;    -- opens the Ask box's address for whoever is in

create function gate.door_on() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select door_on from gate.house), false)
$$;
create function gate.through_door() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gate.let_in where user_id = gate.me() and until > now())
$$;

-- With the door on: through it, and either the campaign has no lock or this device has opened it.
create or replace function gate.is_member(p_campaign text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from gate.campaigns c left join gate.members m on m.campaign_id = c.id and m.user_id = gate.me()
    where c.id = p_campaign
      and case when gate.door_on() then gate.through_door() and (m.user_id is not null or not c.locked) else m.user_id is not null end)
$$;
create or replace function gate.is_dm(p_campaign text) returns boolean
language sql stable security definer set search_path = '' as $$
  select gate.is_member(p_campaign) and exists (
    select 1 from gate.campaigns c left join gate.members m on m.campaign_id = c.id and m.user_id = gate.me()
    where c.id = p_campaign and (m.role = 'dm' or c.dm_hash is null))
$$;

-- The list. Behind the door it is empty for a device that isn't through it: not even the names.
create or replace function gate.campaigns_for_me() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := gate.me(); door boolean := gate.door_on(); let timestamptz;
begin
  select until into let from gate.let_in where user_id = me and until > now();
  if door and let is null then return '[]'::jsonb; end if;
  if me is not null then
    update gate.members set last_seen = now(), ip = gate.caller_ip() where user_id = me and last_seen < now() - interval '1 hour';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('slug', id, 'name', name, 'createdAt', created_at, 'role', role, 'locked', locked,
                                        'dmLocked', case when role is null then null else dm_hash is not null end, 'door', door, 'until', let) order by created_at)
    from (select c.*, coalesce(m.role, case when door and not c.locked then 'player' end) as role
          from gate.campaigns c left join gate.members m on m.campaign_id = c.id and m.user_id = me
          where c.deleted_at is null) x), '[]'::jsonb);
end $$;

-- Only the checked sign-in may call this (service_role). Three days at most, and never past Cloudflare's own.
create function gate.let_device_in(p_user uuid, p_person text, p_until timestamptz) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t timestamptz := least(p_until, now() + interval '3 days');
begin
  if p_user is null or coalesce(p_person, '') = '' or t is null or t <= now() then return jsonb_build_object('ok', false, 'why', 'signin'); end if;
  if not exists (select 1 from auth.users where id = p_user) then return jsonb_build_object('ok', false, 'why', 'session'); end if;
  insert into gate.let_in (user_id, person, until) values (p_user, left(p_person, 120), t)
    on conflict (user_id) do update set person = excluded.person, until = excluded.until, last_at = now();
  perform gate.tidy();
  return jsonb_build_object('ok', true, 'until', t);
end $$;

-- A device behind the door has no campaign of its own to be remembered by, so the door counts too.
create or replace function gate.tidy() returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from gate.members where last_seen < now() - interval '180 days';
  delete from gate.let_in where until < now() - interval '180 days';
  delete from auth.users where id in (
    select u.id from auth.users u where u.is_anonymous and u.created_at < now() - interval '1 day'
      and not exists (select 1 from gate.members m where m.user_id = u.id)
      and not exists (select 1 from gate.let_in l where l.user_id = u.id) limit 500);
exception when others then raise warning 'gate.tidy: %', sqlerrm;   -- never in the way of joining
end $$;

-- Typing a password, from this side of the door only. (The rest is lock.sql's, word for word.)
alter function gate.join_campaign(text, text) rename to try_password;
create function gate.join_campaign(p_campaign text, p_password text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if gate.me() is not null and gate.door_on() and not gate.through_door() then return jsonb_build_object('ok', false, 'why', 'door'); end if;
  return gate.try_password(p_campaign, p_password);
end $$;

-- Starting a campaign: from this side of the door, with a lock only if somebody wants one.
create or replace function gate.create_campaign(p_slug text, p_name text, p_password text, p_dm_password text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := gate.me(); base text := p_slug; slug text := p_slug; k int := 2; door boolean := gate.door_on(); lock boolean := not door or coalesce(p_password, '') <> '';
begin
  if me is null or not (case when door then gate.through_door() else exists (select 1 from gate.members where user_id = me) end) then
    return jsonb_build_object('ok', false, 'why', case when door then 'door' else 'outside' end);
  end if;
  if p_slug !~ '^[a-z0-9]([a-z0-9-]{0,40}[a-z0-9])?$' or gate.picture_campaign(p_slug) <> p_slug then return jsonb_build_object('ok', false, 'why', 'slug'); end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 80 then return jsonb_build_object('ok', false, 'why', 'name'); end if;
  if lock and length(coalesce(p_password, '')) < 8 then return jsonb_build_object('ok', false, 'why', 'short'); end if;
  if (select count(*) from gate.campaigns) >= 30 then return jsonb_build_object('ok', false, 'why', 'full'); end if;
  while exists (select 1 from gate.campaigns where id = slug) or exists (select 1 from public.shackles_campaign_state where id = slug) loop
    slug := base || '-' || k; k := k + 1;
  end loop;
  insert into gate.campaigns (id, name, party_hash, dm_hash, locked)
    values (slug, trim(p_name), gate.lock_with(case when lock then p_password else encode(extensions.gen_random_bytes(24), 'hex') end),
            case when coalesce(p_dm_password, '') <> '' then gate.lock_with(p_dm_password) end, lock);
  insert into gate.members (user_id, campaign_id, role, ip) values (me, slug, 'dm', gate.caller_ip());
  return jsonb_build_object('ok', true, 'slug', slug, 'name', trim(p_name));
end $$;

-- The campaign's lock. A new one: from the DM's device. Another password, or none ('' takes it off, behind
-- the door only): the one in use is typed first. A new password puts every other device out.
create or replace function gate.set_party_password(p_campaign text, p_now text, p_new text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r jsonb; locked_now boolean; door boolean := gate.door_on();
begin
  if not gate.is_member(p_campaign) then return jsonb_build_object('ok', false, 'why', 'outside'); end if;
  select locked or not door into locked_now from gate.campaigns where id = p_campaign;
  if coalesce(p_new, '') = '' and door then
    if locked_now then
      r := gate.join_campaign(p_campaign, p_now);
      if not (r ->> 'ok')::boolean then return r; end if;
      update gate.campaigns set locked = false where id = p_campaign;
    end if;
    return jsonb_build_object('ok', true, 'locked', false);
  end if;
  if length(coalesce(p_new, '')) < 8 then return jsonb_build_object('ok', false, 'why', 'short'); end if;
  if locked_now then
    r := gate.join_campaign(p_campaign, p_now);          -- counts wrong guesses like the gate does
    if not (r ->> 'ok')::boolean then return r; end if;
  elsif not gate.is_dm(p_campaign) then return jsonb_build_object('ok', false, 'why', 'outside');
  end if;
  if (select gate.right_password(p_new, dm_hash) from gate.campaigns where id = p_campaign) then return jsonb_build_object('ok', false, 'why', 'same'); end if;
  update gate.campaigns set party_hash = gate.lock_with(p_new), locked = true where id = p_campaign;
  insert into gate.members (user_id, campaign_id, ip) values (gate.me(), p_campaign, gate.caller_ip()) on conflict do nothing;
  delete from gate.members where campaign_id = p_campaign and user_id <> gate.me();
  delete from gate.backup_keys where campaign_id = p_campaign;
  return jsonb_build_object('ok', true, 'locked', true);
end $$;

-- What the Ask box's address is locked with: only for a device that is in the campaign.
create function gate.ask_key_for(p_campaign text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare k text;
begin
  if not gate.is_member(p_campaign) then return jsonb_build_object('ok', false, 'why', 'outside'); end if;
  update gate.campaigns set ask_key = coalesce(ask_key, encode(extensions.gen_random_bytes(32), 'base64')) where id = p_campaign returning ask_key into k;
  return jsonb_build_object('ok', true, 'key', k);
end $$;

create function public.codex_ask_key(p_campaign text) returns jsonb language sql volatile set search_path = '' as $$ select gate.ask_key_for(p_campaign) $$;
create function public.codex_let_in(p_user uuid, p_person text, p_until timestamptz) returns jsonb language sql volatile set search_path = '' as $$ select gate.let_device_in(p_user, p_person, p_until) $$;

revoke all on function gate.door_on(), gate.through_door(), gate.try_password(text, text), gate.join_campaign(text, text), gate.let_device_in(uuid, text, timestamptz),
  gate.ask_key_for(text), gate.tidy(), public.codex_ask_key(text), public.codex_let_in(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function gate.join_campaign(text, text), gate.ask_key_for(text), public.codex_ask_key(text) to authenticated, service_role;
grant execute on function gate.let_device_in(uuid, text, timestamptz), public.codex_let_in(uuid, text, timestamptz) to service_role;
notify pgrst, 'reload schema';
