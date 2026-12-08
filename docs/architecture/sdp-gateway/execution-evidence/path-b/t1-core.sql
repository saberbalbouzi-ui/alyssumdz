-- M0 core: F7 (is_saas_admin+aal) · F5 (عدّاد فشل/تبطئة) · F4 (expert_contact لمواقع غير موثَّقة). يُشغَّل بدور authenticator على قاعدة :DB
-- يطبع أسطر RESULT|<id>|PASS/FAIL|<تفصيل>. التوقع على قاعدة base (قبل) وafter (بعد) يحدّده run-m0.sh.
\pset format unaligned
\pset tuples_only on
\set ECHO none
\i :LIB
insert into ids values
 ('mfasaas2', 'authenticated', '{"sub":"5a000000-0000-0000-0000-000000000002","email":"mfaprovider@test.local","role":"authenticated","aal":"aal2"}');
create function pg_temp.res(id text, ok boolean, d text default '') returns text language sql as $$ select 'RESULT|' || id || '|' || case when ok then 'PASS' else 'FAIL' end || '|' || coalesce(d, '') $$;
create function pg_temp.fn_bool(who text, q text) returns text language sql as $$ select pg_temp.call(who, q) $$;
create function pg_temp.peekq(q text) returns text language plpgsql as $f$ declare o text; begin reset role; o := sectest.peek(q); return o; end $f$;

-- ───────── F7: is_saas_admin ─────────
select pg_temp.res('F7.mfa-aal1-denied', pg_temp.call('mfasaas1', 'select public.is_saas_admin()') = 'OK:false', pg_temp.call('mfasaas1', 'select public.is_saas_admin()'));
select pg_temp.res('F7.mfa-aal2-allowed', pg_temp.call('mfasaas2', 'select public.is_saas_admin()') = 'OK:true', pg_temp.call('mfasaas2', 'select public.is_saas_admin()'));
select pg_temp.res('F7.no-mfa-allowed', pg_temp.call('saas', 'select public.is_saas_admin()') = 'OK:true', pg_temp.call('saas', 'select public.is_saas_admin()'));
select pg_temp.res('F7.ordinary-user-denied', pg_temp.call('A', 'select public.is_saas_admin()') = 'OK:false' and pg_temp.call('anon', 'select public.is_saas_admin()') <> 'OK:true', pg_temp.call('A', 'select public.is_saas_admin()') || ' / anon:' || pg_temp.call('anon', 'select public.is_saas_admin()'));
select pg_temp.res('F7.rls-mfa-aal1-reads-0-sites', pg_temp.call('mfasaas1', 'select count(*) from public.saas_sites') = 'OK:0', pg_temp.call('mfasaas1', 'select count(*) from public.saas_sites'));
select pg_temp.res('F7.rls-mfa-aal2-reads-sites', pg_temp.call('mfasaas2', 'select count(*) >= 2 from public.saas_sites') = 'OK:true', '');
select pg_temp.res('F7.rls-no-mfa-reads-sites', pg_temp.call('saas', 'select count(*) >= 2 from public.saas_sites') = 'OK:true', '');

-- ───────── F5: مفتاح المحرر: التبطئة تتصاعد فعلاً ─────────
create function pg_temp.timed(q text, n int) returns numeric[] language plpgsql as $f$
declare a numeric[] := '{}'; i int; t0 timestamptz;
begin
  perform pg_temp.become('anon'); perform set_config('request.headers', '{}', true);
  for i in 1..n loop
    t0 := clock_timestamp();
    begin execute q; exception when others then null; end;          -- كل محاولة معاملة فرعية تُتراجَع كما في PostgREST
    a := a || round(extract(epoch from clock_timestamp() - t0)::numeric, 2);
  end loop;
  reset role; return a;
end $f$;
-- الجلسة كلها داخل معاملة تُتراجَع في النهاية؛ التسلسلات تبقى (هذا بالضبط ما يُثبَت)
begin;
select 'INFO|editor-delays|' || array_to_string((select array[d[1], d[5], d[13], d[26]] from (select pg_temp.timed($$select public.editor_ping('{"key":"bad"}'::jsonb)$$, 26) d) x), ',') as x \gset
\echo :x
select pg_temp.res('F5.editor-escalation', (string_to_array(split_part(:'x', '|', 3), ',')::numeric[])[4] >= (string_to_array(split_part(:'x', '|', 3), ',')::numeric[])[1] + 0.9, split_part(:'x', '|', 3)) ;
select pg_temp.res('F5.editor-26th-delay>=1.2s', (string_to_array(split_part(:'x', '|', 3), ',')::numeric[])[4] >= 1.2, split_part(:'x', '|', 3));
select pg_temp.res('F5.editor-fails-or-counter>=26', coalesce((select (pg_temp.peekq('select count(*) from editor.fails'))::int >= 26), false) or coalesce((select (case when pg_temp.peekq($$select to_regclass('editor.nt_editor_cnt')::text$$) = '' then 0 else (pg_temp.peekq('select last_value from editor.nt_editor_cnt'))::int end) >= 26), false),
  'editor.fails=' || pg_temp.peekq('select count(*) from editor.fails') || ' nt_cnt=' || (case when pg_temp.peekq($$select to_regclass('editor.nt_editor_cnt')::text$$) = '' then 'n/a' else pg_temp.peekq('select last_value from editor.nt_editor_cnt') end));
select pg_temp.res('F5.editor-correct-key-still-works', pg_temp.call('anon', $$select public.editor_ping('{"key":"EDITOR-KEY-0123456789"}'::jsonb)$$) = 'OK:true', pg_temp.call('anon', $$select public.editor_ping('{"key":"EDITOR-KEY-0123456789"}'::jsonb)$$));
select pg_temp.res('F5.editor-contract-forbidden', pg_temp.call('anon', $$select public.editor_ping('{"key":"bad"}'::jsonb)$$) like 'ERR[42501]:forbidden%', pg_temp.call('anon', $$select public.editor_ping('{"key":"bad"}'::jsonb)$$));
rollback;

-- ───────── F5: مفتاح الخبير ─────────
begin;
select 'INFO|expert-delays|' || array_to_string((select array[d[1], d[6], d[12]] from (select pg_temp.timed($$select public.expert_me('{"id":"9a000000-0000-0000-0000-00000000000a","key":"wrong"}'::jsonb)$$, 12) d) x), ',') as y \gset
\echo :y
select pg_temp.res('F5.expert-escalation', (string_to_array(split_part(:'y', '|', 3), ',')::numeric[])[3] >= (string_to_array(split_part(:'y', '|', 3), ',')::numeric[])[1] + 0.35, split_part(:'y', '|', 3));
select pg_temp.res('F5.expert-correct-key-works', pg_temp.call('anon', $$select (public.expert_me('{"id":"9a000000-0000-0000-0000-00000000000a","key":"EXPERT-KEY-A"}'::jsonb))->>'name'$$) = 'OK:Expert A', pg_temp.call('anon', $$select (public.expert_me('{"id":"9a000000-0000-0000-0000-00000000000a","key":"EXPERT-KEY-A"}'::jsonb))->>'name'$$));
select pg_temp.res('F5.expert-contract-bad_key', pg_temp.call('anon', $$select public.expert_me('{"id":"9a000000-0000-0000-0000-00000000000a","key":"wrong"}'::jsonb)$$) like 'ERR[42501]:bad_key%', '');
rollback;

-- ───────── F5: ruqya_portal_claim2: رابط غير صالح يُحتسب في rate_hits ─────────
begin;
create function pg_temp.hammer2(who text, hdr text, n int, q text) returns text language sql as $$ select pg_temp.hammer(who, hdr, n, q) $$;
select pg_temp.hammer('B', '{"x-forwarded-for":"203.0.113.9"}', 14, $$select public.ruqya_portal_claim2('zz','000000')$$) as z \gset
select 'INFO|claim2-hammer|' || :'z';
select pg_temp.res('F5.claim2-rate_hits-counted', pg_temp.peekq($$select count(*) from public.rate_hits where kind='ruqya_claim'$$)::int >= 10, 'rate_hits=' || pg_temp.peekq($$select count(*) from public.rate_hits where kind='ruqya_claim'$$));
select pg_temp.res('F5.claim2-rate-limited-after-10', :'z' like '%rate_limited%', :'z');
rollback;
begin;
select pg_temp.res('F5.claim2-invalid-link-contract', (pg_temp.call('B', $$select public.ruqya_portal_claim2('zz','000000')$$) in ('OK:{"ok": false, "error": "invalid_link"}', 'ERR[P0001]:invalid_link')), pg_temp.call('B', $$select public.ruqya_portal_claim2('zz','000000')$$));
rollback;
-- مسار النجاح وbad_pin لا يتغيّران (انحدار S1)
select regexp_replace(pg_temp.scen(array[
 $$I:admin$$, $$V:inv=select public.ruqya_portal_invite2(9001)$$, $$V:tok=select '{inv}'::jsonb->>'token'$$, $$V:pin=select '{inv}'::jsonb->>'pin'$$,
 $$I:B$$, $$Q:select public.ruqya_portal_claim2('{tok}','000000')$$, $$Q:select public.ruqya_portal_claim2('{tok}','{pin}')$$, $$Q:select (public.ruqya_portal_me())->>'linked'$$
]), E'\n', '~', 'g') as c \gset
select 'INFO|claim2-flow|' || :'c';
select pg_temp.res('F5.claim2-badpin-and-success-unchanged', :'c' like '%"left": 4%' and :'c' like '%bad_pin%' and :'c' like '%"ok": true%' and :'c' like '%=> true%', :'c');

-- ───────── F4: expert_contact بأصول غير موثَّقة (سيناريو واحد متعدّد الخطوات؛ كل ما فيه يُتراجَع) ─────────
create function pg_temp.ec(o text) returns text language plpgsql as $f$ begin
  return o || '=' || coalesce(public.expert_contact(jsonb_build_object('origin', o, 'id', '9a000000-0000-0000-0000-00000000000a'))->>'wa', 'null');
exception when others then return o || '=ERR:' || sqlerrm; end $f$;
select regexp_replace(pg_temp.scen(array[
 $$I:anon$$,
 $$Q:select pg_temp.ec('https://site-a.example')$$,
 $$Q:select pg_temp.ec('https://site-a.example/admin')$$,
 $$Q:select pg_temp.ec('https://never-seen.example')$$,
 $$Q:select public.saas_submit('{"kind":"support","subject":"x","origin":"https://attacker-origin.example"}'::jsonb)->>'status'$$,
 $$Q:select pg_temp.ec('https://attacker-origin.example')$$,
 $$Q:select public.saas_submit('{"kind":"site_create","subject":"new","origin":"https://site-a.example","payload":{"new":{"name":"EvilShop","sub":"evilshop","url":"https://evil-shop.example","mode":"platform"}}}'::jsonb)->>'status'$$,
 $$Q:select pg_temp.ec('https://evil-shop.example')$$,
 $$I:saas$$, $$D:insert into public.saas_sites (name, origin, status) values ('PROV-MADE','https://prov-made.example','provisioning')$$,
 $$I:anon$$, $$Q:select pg_temp.ec('https://prov-made.example')$$,
 $$Q:select public.saas_submit('{"kind":"support","subject":"hi","origin":"https://auto2.example"}'::jsonb)->>'status'$$,
 $$I:saas$$, $$D:update public.saas_sites set notes='reviewed' where origin='https://auto2.example'$$,
 $$I:anon$$, $$Q:select pg_temp.ec('https://auto2.example')$$
]), E'\n', '~', 'g') as f4 \gset
select 'INFO|F4|' || :'f4';
select pg_temp.res('F4.registered-origin-works', :'f4' like '%site-a.example=213555000001%', '');
select pg_temp.res('F4.registered-origin-with-path-works', :'f4' like '%site-a.example/admin=213555000001%', '');
select pg_temp.res('F4.never-seen-origin-denied', :'f4' like '%never-seen.example=ERR:unknown_site%', '');
select pg_temp.res('F4.auto-created-by-saas_submit-denied', :'f4' like '%attacker-origin.example=ERR:unknown_site%', substring(:'f4' from 'attacker-origin.example=[^~]*'));
select pg_temp.res('F4.site_create-by-anon-denied', :'f4' like '%evil-shop.example=ERR:unknown_site%', substring(:'f4' from 'evil-shop.example=[^~]*'));
select pg_temp.res('F4.provider-created-site-works', :'f4' like '%prov-made.example=213555000001%', '');
select pg_temp.res('F4.provider-reviewed-autosite-becomes-registered', :'f4' like '%auto2.example=213555000001%', substring(:'f4' from 'auto2.example=[^~]*'));
