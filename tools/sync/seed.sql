-- tools/sync/seed.sql — v42.58
--
-- Run in the TEST project after schema.sql. Never in production.
--
-- 1. The sentinel. tools/sync-check.py refuses to run unless this row exists
--    with exactly this content. Production has no such row, and the app's key
--    cannot create or change it (see the policies in schema.sql), so a check
--    pointed at production stops before it writes anything.
insert into public.shackles_campaign_state (id, data, updated_at)
values ('__sync_test_sentinel',
        '{"purpose": "shackles-sync-tests", "not_production": true}'::jsonb,
        now())
on conflict (id) do update set data = excluded.data, updated_at = now();

-- 2. The campaign registry, listing only the synthetic test campaign. The
--    campaign row itself ('sync-test') is reset from
--    tools/sync/fixture-state.json at the start of every sync-check run.
insert into public.shackles_campaign_state (id, data, updated_at)
values ('__registry',
        '{"campaigns": [{"slug": "sync-test", "name": "Sync test (synthetic)"}]}'::jsonb,
        now())
on conflict (id) do update set data = excluded.data, updated_at = now();
