-- tools/sync/schema.sql — v42.58
--
-- Schema for a SEPARATE Supabase project used only by tools/sync-check.py.
-- Never run this against the production project (zoaoavxefcuwrmvlipyc).
--
-- Run it once in the TEST project's SQL editor, then tools/sync/seed.sql.
--
-- What it mirrors, read from the client code (04-store-cloud.js,
-- 26-campaigns.js, 00b-campaign.js), since production's own DDL is not in the
-- repo:
--   · one table, shackles_campaign_state: one row per campaign (id = slug),
--     the whole campaign as JSON in `data`, optimistic concurrency on
--     `updated_at` (saves are UPDATE ... WHERE id = ? AND updated_at = ?)
--   · a '__registry' row listing the campaigns
--   · realtime postgres_changes on that table, filtered by id
--   · a public storage bucket, shackles-images, paths <slug>/<kind>/<file>
--   · every call is made with the publishable (anon) key — there is no login,
--     so the policies below grant the anon role what the app does
--
-- Before trusting results, compare two things with production (read-only
-- queries to run there are at the end of this file): the type of
-- updated_at, and the row-level-security policies. If production differs,
-- change this file to match it — the point is to test the real behaviour.

-- ---------------------------------------------------------------------------
-- The table
-- ---------------------------------------------------------------------------
create table if not exists public.shackles_campaign_state (
  id          text primary key,
  data        jsonb       not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

alter table public.shackles_campaign_state enable row level security;

-- The app reads, inserts (upsert) and updates rows. It never deletes one.
drop policy if exists "sync test: anon read"   on public.shackles_campaign_state;
drop policy if exists "sync test: anon insert" on public.shackles_campaign_state;
drop policy if exists "sync test: anon update" on public.shackles_campaign_state;

create policy "sync test: anon read"
  on public.shackles_campaign_state for select
  to anon using (true);

create policy "sync test: anon insert"
  on public.shackles_campaign_state for insert
  to anon with check (id <> '__sync_test_sentinel');

-- The sentinel row is what tells sync-check.py it is talking to the test
-- project. The app's key must not be able to change it.
create policy "sync test: anon update"
  on public.shackles_campaign_state for update
  to anon using (id <> '__sync_test_sentinel') with check (id <> '__sync_test_sentinel');

-- ---------------------------------------------------------------------------
-- Realtime: the app subscribes to UPDATEs on its own row
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'shackles_campaign_state'
  ) then
    alter publication supabase_realtime add table public.shackles_campaign_state;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Storage: the image bucket (public URLs, anon uploads and removals)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('shackles-images', 'shackles-images', true)
on conflict (id) do update set public = true;

drop policy if exists "sync test: anon read images"   on storage.objects;
drop policy if exists "sync test: anon upload images" on storage.objects;
drop policy if exists "sync test: anon update images" on storage.objects;
drop policy if exists "sync test: anon delete images" on storage.objects;

create policy "sync test: anon read images"
  on storage.objects for select to anon using (bucket_id = 'shackles-images');
create policy "sync test: anon upload images"
  on storage.objects for insert to anon with check (bucket_id = 'shackles-images');
create policy "sync test: anon update images"
  on storage.objects for update to anon using (bucket_id = 'shackles-images') with check (bucket_id = 'shackles-images');
create policy "sync test: anon delete images"
  on storage.objects for delete to anon using (bucket_id = 'shackles-images');

-- ---------------------------------------------------------------------------
-- READ-ONLY queries to run in PRODUCTION, to compare (they change nothing):
--
--   select column_name, data_type
--     from information_schema.columns
--    where table_schema = 'public' and table_name = 'shackles_campaign_state';
--
--   select policyname, cmd, roles, qual, with_check
--     from pg_policies
--    where schemaname = 'public' and tablename = 'shackles_campaign_state';
--
--   select policyname, cmd, roles, qual, with_check
--     from pg_policies
--    where schemaname = 'storage' and tablename = 'objects';
-- ---------------------------------------------------------------------------
