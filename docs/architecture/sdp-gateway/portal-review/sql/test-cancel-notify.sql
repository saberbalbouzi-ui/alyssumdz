create or replace function pg_temp.as_user(u uuid, em text) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', u::text, false); perform set_config('request.jwt.claim.email', em, false); end $$;
select id as zid from saas_sites where sub='shop-a3' \gset
delete from q_log;
set role authenticated; select pg_temp.as_user('aaaaaaaa-0000-0000-0000-00000000000a','a@t.test');
select 'cancel-result: '||(public.portal_cancel_request(:'zid'))::text;
reset role;
select 'queue-log-after-cancel: '||coalesce(string_agg(k,','),'(none)') from q_log;
select 'system-msgs-in-merchant-view: '||(select count(*) from jsonb_array_elements(public_my_t.r->'tickets') t, jsonb_array_elements(t->'messages') m where m->>'author'='system') from (select 1) x, lateral (select null::jsonb r) public_my_t where false;
