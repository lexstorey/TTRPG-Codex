-- tools/sync/lock.sql — v49.0: the cloud's half of the party password (the app's is assets/js/04b-party-lock.js).
--
-- Run it on a project that has the table public.shackles_campaign_state (row level security on, no other
-- policies) and the bucket shackles-images, with anonymous sign-ins switched on. Then add a campaign:
--   insert into gate.campaigns (id, name, party_hash) values ('my-table', 'My table', gate.lock_with('its password'));
--
-- Who is in which campaign, the passwords (bcrypt only), the functions the app calls (codex_*, thin doors over
-- the private schema gate), and the rules: a device reads and writes only the campaigns it has joined.
revoke all on public.shackles_campaign_state from anon, authenticated;

create schema if not exists gate;
revoke all on schema gate from public;
grant usage on schema gate to anon, authenticated, service_role;

create table gate.campaigns (
  id          text primary key check (id ~ '^[a-z0-9]([a-z0-9-]{0,46}[a-z0-9])?$'),
  name        text not null check (length(name) between 1 and 80),
  party_hash  text not null,
  dm_hash     text,
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  deleted_by  text,
  kept        jsonb                       -- a deleted campaign, for 30 days
);
create table gate.members (
  user_id     uuid not null references auth.users(id) on delete cascade,
  campaign_id text not null references gate.campaigns(id) on delete cascade,
  role        text not null default 'player' check (role in ('player', 'dm')),
  joined_at   timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  ip          text,
  primary key (user_id, campaign_id)
);
create index members_campaign on gate.members (campaign_id);
create table gate.tries (               -- wrong passwords, for an hour
  campaign_id text not null,
  ip          text not null,
  at          timestamptz not null default now()
);
create index tries_recent on gate.tries (campaign_id, at);
create table gate.backup_keys (         -- the PC's backups: read only, one campaign each
  key_hash    text primary key,
  campaign_id text not null references gate.campaigns(id) on delete cascade,
  made_by     uuid,
  made_at     timestamptz not null default now(),
  last_used   timestamptz
);
create index backup_keys_campaign on gate.backup_keys (campaign_id);
alter table gate.campaigns enable row level security;
alter table gate.members enable row level security;
alter table gate.tries enable row level security;
alter table gate.backup_keys enable row level security;
revoke all on all tables in schema gate from public, anon, authenticated;

-- --- small helpers ---------------------------------------------------------------------------
create function gate.me() returns uuid language sql stable set search_path = '' as $$
  select nullif(coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', ''), '')::uuid
$$;
create function gate.hashed(p text) returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(p, 'sha256'), 'hex')
$$;
create function gate.right_password(p text, hash text) returns boolean language sql stable set search_path = '' as $$
  select hash is not null and coalesce(p, '') <> '' and extensions.crypt(gate.hashed(p), hash) = hash
$$;
create function gate.lock_with(p text) returns text language sql volatile set search_path = '' as $$
  select extensions.crypt(gate.hashed(p), extensions.gen_salt('bf', 10))
$$;
create function gate.caller_ip() returns text language sql stable set search_path = '' as $$
  -- 2a06:98c0 is Cloudflare's own address, the same for everybody: then the forwarded one is the caller's.
  select coalesce(case when h ->> 'cf-connecting-ip' not like '2a06:98c0:%' then nullif(h ->> 'cf-connecting-ip', '') end,
                  nullif(trim(split_part(h ->> 'x-forwarded-for', ',', 1)), ''), 'unknown')
  from (select coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb) h) x
$$;

-- Is this device in this campaign? The rules below ask this for every row and picture.
create function gate.is_member(p_campaign text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gate.members m join gate.campaigns c on c.id = m.campaign_id
                 where m.user_id = gate.me() and m.campaign_id = p_campaign)
$$;
create function gate.is_dm(p_campaign text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from gate.members m join gate.campaigns c on c.id = m.campaign_id
                 where m.user_id = gate.me() and m.campaign_id = p_campaign and (m.role = 'dm' or c.dm_hash is null))
$$;
-- A picture's campaign is its first folder; pictures from before campaigns had folders are the first one's.
create function gate.picture_campaign(p_name text) returns text language sql immutable set search_path = '' as $$
  select case when split_part(p_name, '/', 1) in ('npcs', 'ships', 'flags', 'pcs', 'maps', 'roster', 'locations', 'place-gallery', 'map-levels', 'handouts', 'fittings')
              then 'the-eternal' else split_part(p_name, '/', 1) end
$$;

-- --- what the app calls ------------------------------------------------------------------------
-- The list for the picker (names only), and which ones this device is in.
create function gate.campaigns_for_me() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := gate.me();
begin
  if me is not null then
    update gate.members set last_seen = now(), ip = gate.caller_ip() where user_id = me and last_seen < now() - interval '1 hour';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('slug', c.id, 'name', c.name, 'createdAt', c.created_at, 'role', m.role,
                                        'dmLocked', case when m.role is null then null else c.dm_hash is not null end) order by c.created_at)
    from gate.campaigns c left join gate.members m on m.campaign_id = c.id and m.user_id = me
    where c.deleted_at is null), '[]'::jsonb);
end $$;

-- Type a password: the party's lets this device in, the DM's lets it in as the DM.
-- Answers {ok, role} | {ok:false, why:'wrong'|'wait'|'gone'|'session', wait: minutes}
create function gate.join_campaign(p_campaign text, p_password text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := gate.me(); my_ip text := gate.caller_ip(); c gate.campaigns; got text; had text;
  from_here int; from_all int; known boolean; first_try timestamptz;
begin
  if me is null then return jsonb_build_object('ok', false, 'why', 'session'); end if;
  select * into c from gate.campaigns where id = p_campaign and deleted_at is null;
  if not found then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  -- One guess at a time per address, so twenty at once can't slip under the count.
  perform pg_advisory_xact_lock(hashtextextended('gate.join|' || p_campaign || '|' || my_ip, 0));
  delete from gate.tries where at < now() - interval '1 hour';
  select count(*) filter (where ip = my_ip and at > now() - interval '15 minutes'),
         min(at) filter (where ip = my_ip and at > now() - interval '15 minutes'), count(*)
    into from_here, first_try, from_all from gate.tries where campaign_id = p_campaign;
  known := exists (select 1 from gate.members where campaign_id = p_campaign and (ip = my_ip or user_id = me));
  if from_here >= 10 or (from_all >= 100 and not known) then
    return jsonb_build_object('ok', false, 'why', 'wait', 'wait',
      greatest(1, ceil(extract(epoch from coalesce(first_try, now()) + interval '15 minutes' - now()) / 60))::int);
  end if;
  got := case when gate.right_password(p_password, c.dm_hash) then 'dm' when gate.right_password(p_password, c.party_hash) then 'player' end;
  if got is null then
    insert into gate.tries (campaign_id, ip) values (p_campaign, my_ip);
    return jsonb_build_object('ok', false, 'why', 'wrong');
  end if;
  select role into had from gate.members where user_id = me and campaign_id = p_campaign;
  insert into gate.members (user_id, campaign_id, role, ip) values (me, p_campaign, got, my_ip)
    on conflict (user_id, campaign_id) do update set last_seen = now(), ip = excluded.ip,
      role = case when gate.members.role = 'dm' then 'dm' else excluded.role end;
  if had is null then perform gate.tidy(); end if;
  return jsonb_build_object('ok', true, 'as', got, 'role', case when had = 'dm' then 'dm' else got end, 'dmLocked', c.dm_hash is not null);
end $$;

-- Devices that signed in and never joined anything, and ones not seen for half a year.
create function gate.tidy() returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from gate.members where last_seen < now() - interval '180 days';
  delete from auth.users where id in (
    select u.id from auth.users u where u.is_anonymous and u.created_at < now() - interval '1 day'
      and not exists (select 1 from gate.members m where m.user_id = u.id) limit 500);
exception when others then raise warning 'gate.tidy: %', sqlerrm;   -- never in the way of joining
end $$;

create function gate.leave_campaign(p_campaign text) returns jsonb
language sql volatile security definer set search_path = '' as $$
  with gone as (delete from gate.members where user_id = gate.me() and campaign_id = p_campaign returning 1)
  select jsonb_build_object('ok', true, 'left', (select count(*) from gone))
$$;

-- Only somebody already in a campaign here can start another.
create function gate.create_campaign(p_slug text, p_name text, p_password text, p_dm_password text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := gate.me(); base text := p_slug; slug text := p_slug; k int := 2;
begin
  if me is null or not exists (select 1 from gate.members where user_id = me) then return jsonb_build_object('ok', false, 'why', 'outside'); end if;
  if p_slug !~ '^[a-z0-9]([a-z0-9-]{0,40}[a-z0-9])?$' or gate.picture_campaign(p_slug) <> p_slug then return jsonb_build_object('ok', false, 'why', 'slug'); end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 80 then return jsonb_build_object('ok', false, 'why', 'name'); end if;
  if length(coalesce(p_password, '')) < 8 then return jsonb_build_object('ok', false, 'why', 'short'); end if;
  if (select count(*) from gate.campaigns) >= 30 then return jsonb_build_object('ok', false, 'why', 'full'); end if;
  while exists (select 1 from gate.campaigns where id = slug) or exists (select 1 from public.shackles_campaign_state where id = slug) loop
    slug := base || '-' || k; k := k + 1;
  end loop;
  insert into gate.campaigns (id, name, party_hash, dm_hash)
    values (slug, trim(p_name), gate.lock_with(p_password), case when coalesce(p_dm_password, '') <> '' then gate.lock_with(p_dm_password) end);
  insert into gate.members (user_id, campaign_id, role, ip) values (me, slug, 'dm', gate.caller_ip());
  return jsonb_build_object('ok', true, 'slug', slug, 'name', trim(p_name));
end $$;

create function gate.rename_campaign(p_campaign text, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not gate.is_member(p_campaign) then return jsonb_build_object('ok', false, 'why', 'outside'); end if;
  if length(trim(coalesce(p_name, ''))) not between 1 and 80 then return jsonb_build_object('ok', false, 'why', 'name'); end if;
  update gate.campaigns set name = trim(p_name) where id = p_campaign;
  return jsonb_build_object('ok', true);
end $$;

-- A new party password: the one in use (or the DM's) is typed first. Everybody else types the new one
-- next time, and the PC's backups get a new key.
create function gate.set_party_password(p_campaign text, p_now text, p_new text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare r jsonb;
begin
  if not gate.is_member(p_campaign) then return jsonb_build_object('ok', false, 'why', 'outside'); end if;
  if length(coalesce(p_new, '')) < 8 then return jsonb_build_object('ok', false, 'why', 'short'); end if;
  r := gate.join_campaign(p_campaign, p_now);          -- counts wrong guesses like the gate does
  if not (r ->> 'ok')::boolean then return r; end if;
  if (select gate.right_password(p_new, dm_hash) from gate.campaigns where id = p_campaign) then return jsonb_build_object('ok', false, 'why', 'same'); end if;
  update gate.campaigns set party_hash = gate.lock_with(p_new) where id = p_campaign;
  delete from gate.members where campaign_id = p_campaign and user_id <> gate.me();
  delete from gate.backup_keys where campaign_id = p_campaign;
  return jsonb_build_object('ok', true);
end $$;

-- The DM's password ('' removes it): from a device that has the DM's seat. Other devices take the seat again.
create function gate.set_dm_password(p_campaign text, p_new text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not gate.is_dm(p_campaign) then return jsonb_build_object('ok', false, 'why', 'outside'); end if;
  if coalesce(p_new, '') <> '' and length(p_new) < 4 then return jsonb_build_object('ok', false, 'why', 'short'); end if;
  if (select gate.right_password(p_new, party_hash) from gate.campaigns where id = p_campaign) then return jsonb_build_object('ok', false, 'why', 'same'); end if;
  update gate.campaigns set dm_hash = case when coalesce(p_new, '') <> '' then gate.lock_with(p_new) end where id = p_campaign;
  update gate.members set role = case when user_id = gate.me() then 'dm' else 'player' end where campaign_id = p_campaign;
  return jsonb_build_object('ok', true, 'dmLocked', coalesce(p_new, '') <> '');
end $$;

-- Deleting keeps the whole campaign for 30 days, then the marker stops other devices saving over it.
create function gate.delete_campaign(p_campaign text, p_by text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare whole jsonb;
begin
  if p_campaign = 'the-eternal' then return jsonb_build_object('ok', false, 'why', 'first'); end if;
  if not gate.is_dm(p_campaign) then return jsonb_build_object('ok', false, 'why', 'outside'); end if;
  select data into whole from public.shackles_campaign_state where id = p_campaign for update;
  update gate.campaigns set deleted_at = now(), deleted_by = left(coalesce(p_by, ''), 80), kept = whole where id = p_campaign and deleted_at is null;
  if not found then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  update public.shackles_campaign_state set data = jsonb_build_object('__deleted', true, 'deletedAt', now(), 'deletedBy', left(coalesce(p_by, ''), 80)), updated_at = now() where id = p_campaign;
  return jsonb_build_object('ok', true);
end $$;
create function gate.deleted_campaigns() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', c.id, 'name', c.name, 'deletedAt', c.deleted_at, 'deletedBy', c.deleted_by) order by c.deleted_at desc), '[]'::jsonb)
  from gate.campaigns c where c.deleted_at is not null and gate.is_dm(c.id)
$$;
create function gate.restore_campaign(p_campaign text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c gate.campaigns;
begin
  if not gate.is_dm(p_campaign) then return jsonb_build_object('ok', false, 'why', 'outside'); end if;
  select * into c from gate.campaigns where id = p_campaign and deleted_at is not null for update;
  if not found then return jsonb_build_object('ok', false, 'why', 'gone'); end if;
  if c.kept is not null then
    insert into public.shackles_campaign_state (id, data, updated_at) values (p_campaign, c.kept, now())
      on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at;
  end if;
  update gate.campaigns set deleted_at = null, deleted_by = null, kept = null where id = p_campaign;
  return jsonb_build_object('ok', true, 'name', c.name);
end $$;
-- After the 30 days (the app has removed the pictures first).
create function gate.purge_campaign(p_campaign text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not gate.is_dm(p_campaign) then return jsonb_build_object('ok', false, 'why', 'outside'); end if;
  if not exists (select 1 from gate.campaigns where id = p_campaign and deleted_at < now() - interval '30 days') then return jsonb_build_object('ok', false, 'why', 'early'); end if;
  delete from public.shackles_campaign_state where id = p_campaign and data ? '__deleted';
  delete from gate.campaigns where id = p_campaign;
  return jsonb_build_object('ok', true);
end $$;

-- --- the PC's backups ----------------------------------------------------------------------------
create function gate.make_backup_key(p_campaign text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare k text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if not gate.is_member(p_campaign) then return jsonb_build_object('ok', false, 'why', 'outside'); end if;
  delete from gate.backup_keys where campaign_id = p_campaign and key_hash not in
    (select key_hash from gate.backup_keys where campaign_id = p_campaign order by coalesce(last_used, made_at) desc limit 4);
  insert into gate.backup_keys (key_hash, campaign_id, made_by) values (gate.hashed(k), p_campaign, gate.me());
  return jsonb_build_object('ok', true, 'key', k);
end $$;
create function gate.backup_stamp(p_key text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c text; r jsonb;
begin
  update gate.backup_keys set last_used = now() where key_hash = gate.hashed(p_key) returning campaign_id into c;
  if c is null then return jsonb_build_object('ok', false); end if;
  select jsonb_build_object('ok', true, 'id', g.id, 'name', g.name, 'deleted', g.deleted_at is not null, 'updated_at', s.updated_at) into r
    from gate.campaigns g left join public.shackles_campaign_state s on s.id = g.id where g.id = c;
  return r;
end $$;
create function gate.backup_copy(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'updated_at', s.updated_at, 'data', s.data)
  from gate.backup_keys k join public.shackles_campaign_state s on s.id = k.campaign_id where k.key_hash = gate.hashed(p_key)
$$;

-- --- the doors: thin functions in public, which is all the API can see ---------------------------------
create function public.codex_campaigns() returns jsonb language sql volatile set search_path = '' as $$ select gate.campaigns_for_me() $$;
create function public.codex_join(p_campaign text, p_password text) returns jsonb language sql volatile set search_path = '' as $$ select gate.join_campaign(p_campaign, p_password) $$;
create function public.codex_leave(p_campaign text) returns jsonb language sql volatile set search_path = '' as $$ select gate.leave_campaign(p_campaign) $$;
create function public.codex_create(p_slug text, p_name text, p_password text, p_dm_password text) returns jsonb language sql volatile set search_path = '' as $$ select gate.create_campaign(p_slug, p_name, p_password, p_dm_password) $$;
create function public.codex_rename(p_campaign text, p_name text) returns jsonb language sql volatile set search_path = '' as $$ select gate.rename_campaign(p_campaign, p_name) $$;
create function public.codex_party_password(p_campaign text, p_now text, p_new text) returns jsonb language sql volatile set search_path = '' as $$ select gate.set_party_password(p_campaign, p_now, p_new) $$;
create function public.codex_dm_password(p_campaign text, p_new text) returns jsonb language sql volatile set search_path = '' as $$ select gate.set_dm_password(p_campaign, p_new) $$;
create function public.codex_delete(p_campaign text, p_by text) returns jsonb language sql volatile set search_path = '' as $$ select gate.delete_campaign(p_campaign, p_by) $$;
create function public.codex_deleted() returns jsonb language sql stable set search_path = '' as $$ select gate.deleted_campaigns() $$;
create function public.codex_restore(p_campaign text) returns jsonb language sql volatile set search_path = '' as $$ select gate.restore_campaign(p_campaign) $$;
create function public.codex_purge(p_campaign text) returns jsonb language sql volatile set search_path = '' as $$ select gate.purge_campaign(p_campaign) $$;
create function public.codex_backup_key(p_campaign text) returns jsonb language sql volatile set search_path = '' as $$ select gate.make_backup_key(p_campaign) $$;
create function public.codex_backup_stamp(p_key text) returns jsonb language sql volatile set search_path = '' as $$ select gate.backup_stamp(p_key) $$;
create function public.codex_backup_copy(p_key text) returns jsonb language sql stable set search_path = '' as $$ select gate.backup_copy(p_key) $$;

revoke all on all functions in schema gate from public, anon, authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname as name from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'codex\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
    if f.name in ('codex_campaigns', 'codex_backup_stamp', 'codex_backup_copy') then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;
grant execute on function gate.is_member(text), gate.picture_campaign(text), gate.me(), gate.join_campaign(text, text), gate.leave_campaign(text),
  gate.create_campaign(text, text, text, text), gate.rename_campaign(text, text), gate.set_party_password(text, text, text), gate.set_dm_password(text, text),
  gate.delete_campaign(text, text), gate.deleted_campaigns(), gate.restore_campaign(text), gate.purge_campaign(text), gate.make_backup_key(text) to authenticated, service_role;
grant execute on function gate.campaigns_for_me(), gate.backup_stamp(text), gate.backup_copy(text) to anon, authenticated, service_role;

-- --- the rules: a device reads and writes only the campaigns it has joined --------------------------------
grant select, insert, update on public.shackles_campaign_state to authenticated;
create policy "members read their campaign" on public.shackles_campaign_state for select to authenticated using (gate.is_member(id));
create policy "members save their campaign" on public.shackles_campaign_state for update to authenticated using (gate.is_member(id)) with check (gate.is_member(id));
create policy "members start their campaign" on public.shackles_campaign_state for insert to authenticated with check (gate.is_member(id));
create policy "members see their pictures" on storage.objects for select to authenticated using (bucket_id = 'shackles-images' and gate.is_member(gate.picture_campaign(name)));
create policy "members add pictures" on storage.objects for insert to authenticated with check (bucket_id = 'shackles-images' and gate.is_member(gate.picture_campaign(name)));
create policy "members replace pictures" on storage.objects for update to authenticated using (bucket_id = 'shackles-images' and gate.is_member(gate.picture_campaign(name))) with check (bucket_id = 'shackles-images' and gate.is_member(gate.picture_campaign(name)));
create policy "members remove pictures" on storage.objects for delete to authenticated using (bucket_id = 'shackles-images' and gate.is_member(gate.picture_campaign(name)));

-- --- every request: somebody not signed in may ask for the list of names and the PC's backups, nothing else ----
create or replace function gate.check_request() returns void language plpgsql stable set search_path = '' as $$
declare path text := coalesce(current_setting('request.path', true), ''); h jsonb;
begin
  if current_user <> 'anon' or path in ('/rpc/codex_campaigns', '/rpc/codex_backup_stamp', '/rpc/codex_backup_copy') then return; end if;
  h := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  raise sqlstate 'PGRST' using
    message = json_build_object('code', '403', 'message', case
      when coalesce(h->>'x-client-info','') like '%codex/%' then 'This device needs to sign in again'
      when coalesce(h->>'x-client-info','') like 'supabase-js%' then 'Codex+ has a new version. Close it, open it again and type the party password'
      else 'Not allowed' end)::text,
    detail  = json_build_object('status', 403, 'headers', json_build_object())::text;
end $$;
revoke all on function gate.check_request() from public;
grant execute on function gate.check_request() to anon, authenticated, service_role;
alter role authenticator set pgrst.db_pre_request = 'gate.check_request';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
