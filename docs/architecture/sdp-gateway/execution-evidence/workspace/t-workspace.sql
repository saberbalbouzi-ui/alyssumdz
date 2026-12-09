-- t-workspace: اختبارات «مساحة عملي» (portal_workspace + portal_site_open من portal.sql §8) بدور authenticator كما PostgREST، على قاعدة محلية مؤقتة وبيانات اصطناعية.
-- كل شيء داخل معاملة تُتراجَع. يطبع RESULT|<id>|PASS/FAIL|<تفصيل>. الهويات من 26-lib.sql: A وB وanon؛ ويُضاف C (بلا متاجر) وU (بريد غير مؤكَّد) وG (sub غير موجود).
\pset format unaligned
\pset tuples_only on
\set ECHO none
\i :LIB
insert into ids values
 ('C', 'authenticated', '{"sub":"c1000000-0000-0000-0000-00000000000c","email":"c@user.test","role":"authenticated","aal":"aal1"}'),
 ('U', 'authenticated', '{"sub":"a1000000-0000-0000-0000-0000000000a1","email":"unconf@user.test","role":"authenticated","aal":"aal1"}'),
 ('G', 'authenticated', '{"sub":"99000000-0000-0000-0000-000000000099","email":"ghost@user.test","role":"authenticated","aal":"aal1"}');

create function pg_temp.res(id text, ok boolean, d text default '') returns text language sql as $$ select 'RESULT|' || id || '|' || case when ok then 'PASS' else 'FAIL' end || '|' || coalesce(left(d, 300), '') || E'\n' $$;
create function pg_temp.x(q text) returns void language plpgsql as $f$ begin reset role; perform sectest.exec(q); end $f$;
create function pg_temp.p(q text) returns text language plpgsql as $f$ begin reset role; return sectest.peek(q); end $f$;
create function pg_temp.j(who text, q text) returns jsonb language plpgsql as $f$
declare r jsonb;
begin
  begin perform pg_temp.become(who); execute q into r; reset role; return r;
  exception when others then reset role; return jsonb_build_object('_err', sqlstate, '_msg', left(sqlerrm, 90)); end;
end $f$;
create function pg_temp.n(who text, q text) returns text language plpgsql as $f$
declare r text;
begin
  begin perform pg_temp.become(who); execute q into r; reset role; return coalesce(r, '<null>');
  exception when others then reset role; return 'ERR[' || sqlstate || ']:' || left(sqlerrm, 80); end;
end $f$;
create function pg_temp.keys_ok(r jsonb, allowed text[]) returns boolean language sql as $$
  select coalesce(bool_and(k = any (allowed)), true) from jsonb_array_elements(coalesce(r, '[]'::jsonb)) e, jsonb_object_keys(e) k $$;
-- المتجر (إن وُجد) بمعرّفه من خرج portal_workspace
create function pg_temp.site(r jsonb, sid uuid) returns jsonb language sql as $$ select e from jsonb_array_elements(coalesce(r -> 'sites', '[]'::jsonb)) e where (e ->> 'id')::uuid = sid $$;

create function pg_temp.run() returns text language plpgsql as $f$
declare
  o text := ''; r jsonb; r2 jsonb; s jsonb; i int; asite uuid; dsite uuid; ksite uuid; atk uuid; cnt0 text; cnt1 text;
  -- حالة الموقع، حالة التذكرة، الأصل ← (المرحلة المتوقعة، هل تظهر في القائمة، ناتج portal_site_open)
  cases text[][] := array[
    ['requested','new','','review','t','not_ready'], ['requested','open','','received','t','not_ready'], ['requested','waiting','','waiting','t','not_ready'],
    ['provisioning','open','','provisioning','t','not_ready'], ['active','resolved','','provisioning','t','not_ready'], ['active','resolved','http://shop.example','provisioning','t','not_ready'],
    ['active','resolved','https://shop.example/x','provisioning','t','not_ready'], ['active','resolved','https://shop.example','ready','t','OPEN'],
    ['suspended','resolved','https://shop.example','suspended','t','suspended'], ['deleting','resolved','https://shop.example','deleting','t','not_ready'],
    ['deleted','rejected','','rejected','t','not_ready'], ['deleted','resolved','','cancelled','f','not_ready']];
begin
  begin
    perform pg_temp.x($q$insert into auth.users (id, email, email_confirmed_at) values ('c1000000-0000-0000-0000-00000000000c', 'c@user.test', now()), ('a1000000-0000-0000-0000-0000000000a1', 'unconf@user.test', null)$q$);

    -- ═══ W1: المجهول لا ينفّذ أيّاً من الدالتين؛ والامتياز لـauthenticated فقط ═══
    o := o || pg_temp.res('W1.anon-denied.portal_workspace', pg_temp.n('anon', 'select public.portal_workspace()::text') like 'ERR[42501]%', pg_temp.n('anon', 'select public.portal_workspace()::text'));
    o := o || pg_temp.res('W1.anon-denied.portal_site_open', pg_temp.n('anon', $q$select public.portal_site_open('e0000000-0000-0000-0000-00000000000a')::text$q$) like 'ERR[42501]%', pg_temp.n('anon', $q$select public.portal_site_open('e0000000-0000-0000-0000-00000000000a')::text$q$));
    o := o || pg_temp.res('W1.privileges', pg_temp.p($q$select has_function_privilege('anon','public.portal_workspace()','execute')::text || has_function_privilege('anon','public.portal_site_open(uuid)','execute')::text || has_function_privilege('public','public.portal_site_open(uuid)','execute')::text || has_function_privilege('authenticated','public.portal_workspace()','execute')::text || has_function_privilege('authenticated','public.portal_site_open(uuid)','execute')::text$q$) = 'falsefalsefalsetruetrue', '');

    -- ═══ W2: بريد غير مؤكَّد / uid غير موجود في auth.users: قيمة خطأ ═══
    for i in 1..2 loop
      r := pg_temp.j(case when i = 1 then 'U' else 'G' end, 'select public.portal_workspace()');
      o := o || pg_temp.res('W2.workspace-needs-confirmed.' || i, r ->> 'error' = 'email_not_confirmed' and not (r ->> 'ok')::boolean, r::text);
      r := pg_temp.j(case when i = 1 then 'U' else 'G' end, $q$select public.portal_site_open('e0000000-0000-0000-0000-00000000000a')$q$);
      o := o || pg_temp.res('W2.open-needs-confirmed.' || i, r ->> 'error' = 'email_not_confirmed' and not r ? 'origin', r::text);
    end loop;

    -- ═══ W3: مستخدم جديد بلا متاجر ═══
    r := pg_temp.j('C', 'select public.portal_workspace()');
    o := o || pg_temp.res('W3.new-user-empty', (r ->> 'ok')::boolean and jsonb_array_length(r -> 'sites') = 0 and (r ->> 'waiting')::int = 0, r::text);
    o := o || pg_temp.res('W3.read-creates-no-customer', pg_temp.p($q$select count(*) from public.saas_customers where owner_uid = 'c1000000-0000-0000-0000-00000000000c'$q$) = '0', '');

    -- ═══ W4: متجر واحد قيد الطلب (A): لا origin ولا مفاتيح خارج القائمة البيضاء ═══
    r := pg_temp.j('A', $q$select public.portal_request_site('متجر أ', 'ws-shop-a', 'physical', 'platform')$q$);
    asite := (r ->> 'site_id')::uuid;
    r := pg_temp.j('A', 'select public.portal_workspace()');
    s := pg_temp.site(r, asite);
    o := o || pg_temp.res('W4.one-store-review-physical', (r ->> 'ok')::boolean and jsonb_array_length(r -> 'sites') = 1 and s ->> 'stage' = 'review' and s ->> 'kind' = 'physical' and s ->> 'name' = 'متجر أ', r::text);
    o := o || pg_temp.res('W4.keys-whitelist', pg_temp.keys_ok(r -> 'sites', array['id', 'name', 'stage', 'kind', 'domain_mode', 'domain', 'domain_status', 'created_at', 'activated_at', 'reason']), r::text);
    o := o || pg_temp.res('W4.no-secret-or-origin-words', r::text !~* '(origin|api_token|notes|"dns"|services|ai_|cf_|"host"|"source"|"plan"|customer_id|owner_uid|"sub")', r::text);
    o := o || pg_temp.res('W4.top-level-keys', (select array_agg(k order by k) from jsonb_object_keys(r) k) = array['ok', 'sites', 'waiting'], r::text);

    -- ═══ W5: العزل بين المستخدمين وفتح المتجر ═══
    r := pg_temp.j('B', 'select public.portal_workspace()');
    o := o || pg_temp.res('W5.B-sees-nothing-of-A', jsonb_array_length(r -> 'sites') = 0 and r::text !~ 'ws-shop-a|متجر أ', r::text);
    r := pg_temp.j('B', format($q$select public.portal_site_open(%L)$q$, asite));
    o := o || pg_temp.res('W5.B-open-A-not_found', r ->> 'error' = 'not_found' and not r ? 'origin', r::text);
    r2 := pg_temp.j('A', format($q$select public.portal_site_open(%L)$q$, asite));
    o := o || pg_temp.res('W5.A-open-own-not-ready', r2 ->> 'error' = 'not_ready' and not r2 ? 'origin', r2::text);
    o := o || pg_temp.res('W5.unknown-and-foreign-look-identical', pg_temp.j('A', $q$select public.portal_site_open('11111111-1111-1111-1111-111111111111')$q$) = pg_temp.j('B', format($q$select public.portal_site_open(%L)$q$, asite)), '');
    r := pg_temp.j('A', 'select public.portal_site_open(null)');
    o := o || pg_temp.res('W5.null-site-not_found', r ->> 'error' = 'not_found', r::text);
    r := pg_temp.j('A', $q$select public.portal_site_open('e0000000-0000-0000-0000-00000000000a')$q$);
    o := o || pg_temp.res('W5.A-open-unowned-seed-site-not_found', r ->> 'error' = 'not_found', r::text);
    r := pg_temp.j('B', $q$select public.portal_site_open('e0000000-0000-0000-0000-00000000000b')$q$);
    o := o || pg_temp.res('W5.B-open-unowned-seed-site-not_found', r ->> 'error' = 'not_found', r::text);
    o := o || pg_temp.res('W5.malformed-id-rejected-by-type', pg_temp.n('A', $q$select public.portal_site_open('x'' or ''1''=''1')::text$q$) like 'ERR[22P02]%', pg_temp.n('A', $q$select public.portal_site_open('x'' or ''1''=''1')::text$q$));
    o := o || pg_temp.res('W5.direct-table-read-still-closed', pg_temp.n('A', 'select count(*) from public.saas_sites') = '0', '');

    -- ═══ W6: كل مرحلة ← ظهورها في القائمة وناتج portal_site_open (الأصل لا يخرج إلا عند «ready») ═══
    for i in 1..array_length(cases, 1) loop
      perform pg_temp.x(format($q$update public.saas_sites set status = %L, origin = nullif(%L, '') where id = %L$q$, cases[i][1], cases[i][3], asite));
      perform pg_temp.x(format($q$update public.saas_tickets set status = %L where site_id = %L and kind = 'site_create'$q$, cases[i][2], asite));
      r := pg_temp.j('A', 'select public.portal_workspace()');
      s := pg_temp.site(r, asite);
      r2 := pg_temp.j('A', format($q$select public.portal_site_open(%L)$q$, asite));
      o := o || pg_temp.res('W6.stage.' || cases[i][1] || '+' || cases[i][2] || '+' || coalesce(nullif(cases[i][3], ''), 'no-origin'),
        ((s is not null) = (cases[i][5] = 't')) and (s is null or s ->> 'stage' = cases[i][4]) and not (r::text ~* 'origin|https://shop')
        and case when cases[i][6] = 'OPEN' then (r2 ->> 'ok')::boolean and r2 ->> 'origin' = 'https://shop.example' else not (r2 ->> 'ok')::boolean and r2 ->> 'error' = cases[i][6] and not r2 ? 'origin' end, coalesce(s::text, 'absent') || ' | ' || r2::text);
    end loop;

    -- ═══ W7: النطاق المعروض: نطاق التاجر إن وُجد وإلا مضيف الأصل الجاهز (لا المسار ولا المنفذ ولا الأصل نفسه) ═══
    perform pg_temp.x(format($q$update public.saas_sites set status = 'active', origin = 'https://shop.example:8443', domain = null, domain_status = 'none' where id = %L$q$, asite));
    perform pg_temp.x(format($q$update public.saas_tickets set status = 'resolved' where site_id = %L and kind = 'site_create'$q$, asite));
    s := pg_temp.site(pg_temp.j('A', 'select public.portal_workspace()'), asite);
    o := o || pg_temp.res('W7.ready-shows-host-only', s ->> 'stage' = 'ready' and s ->> 'domain' = 'shop.example', s::text);
    perform pg_temp.x(format($q$update public.saas_sites set domain = 'my-brand.example.com', domain_mode = 'own', domain_status = 'connected' where id = %L$q$, asite));
    s := pg_temp.site(pg_temp.j('A', 'select public.portal_workspace()'), asite);
    o := o || pg_temp.res('W7.own-domain-and-status', s ->> 'domain' = 'my-brand.example.com' and s ->> 'domain_status' = 'connected' and s ->> 'domain_mode' = 'own', s::text);
    perform pg_temp.x(format($q$update public.saas_sites set status = 'provisioning', origin = null, domain = null, domain_mode = 'platform', domain_status = 'none' where id = %L$q$, asite));
    s := pg_temp.site(pg_temp.j('A', 'select public.portal_workspace()'), asite);
    o := o || pg_temp.res('W7.not-ready-no-domain-key', s ->> 'stage' = 'provisioning' and not s ? 'domain', s::text);

    -- ═══ W8: «reason» لمرحلة waiting فقط، وهو آخر رسالة فريق ظاهرة (لا داخلية ولا نظامية ولا من التاجر) ═══
    atk := pg_temp.p(format($q$select id from public.saas_tickets where site_id = %L and kind = 'site_create'$q$, asite))::uuid;
    perform pg_temp.x(format($q$update public.saas_sites set status = 'requested' where id = %L$q$, asite));
    perform pg_temp.x(format($q$update public.saas_tickets set status = 'waiting' where id = %L$q$, atk));
    perform pg_temp.x(format($q$insert into public.saas_messages (ticket_id, author, body, internal, created_at) values
      (%1$L, 'admin', 'الرد الظاهر الأول', false, now() - interval '3 min'),
      (%1$L, 'admin', 'ملاحظة داخلية سرّية', true, now() - interval '2 min'),
      (%1$L, 'system', 'تغيّرت الحالة', false, now() - interval '1 min'),
      (%1$L, 'customer', 'ردّ التاجر', false, now())$q$, atk));
    s := pg_temp.site(pg_temp.j('A', 'select public.portal_workspace()'), asite);
    o := o || pg_temp.res('W8.reason-last-visible-team-message', s ->> 'stage' = 'waiting' and s ->> 'reason' = 'الرد الظاهر الأول', s::text);
    o := o || pg_temp.res('W8.internal-never-leaks', s::text !~ 'سرّية', s::text);
    perform pg_temp.x(format($q$update public.saas_tickets set status = 'open' where id = %L$q$, atk));
    s := pg_temp.site(pg_temp.j('A', 'select public.portal_workspace()'), asite);
    o := o || pg_temp.res('W8.no-reason-outside-waiting', s ->> 'stage' = 'received' and not s ? 'reason', s::text);
    perform pg_temp.x(format($q$update public.saas_tickets set status = 'waiting' where id = %L$q$, atk));
    perform pg_temp.x(format($q$update public.saas_sites set status = 'suspended' where id = %L$q$, asite));
    s := pg_temp.site(pg_temp.j('A', 'select public.portal_workspace()'), asite);
    o := o || pg_temp.res('W8.suspended-has-no-reason-text', s ->> 'stage' = 'suspended' and not s ? 'reason', s::text);
    perform pg_temp.x(format($q$update public.saas_sites set status = 'requested' where id = %L$q$, asite));

    -- ═══ W9: عدّاد الإشعارات (تذاكر تنتظر ردّ التاجر) لحسابه فقط ═══
    r := pg_temp.j('A', 'select public.portal_workspace()');
    o := o || pg_temp.res('W9.waiting-count-A', (r ->> 'waiting')::int = 1, r::text);
    r := pg_temp.j('B', 'select public.portal_workspace()');
    o := o || pg_temp.res('W9.waiting-count-B-zero', (r ->> 'waiting')::int = 0, r::text);

    -- ═══ W10: عدة متاجر وأنواعها: رقمي، وask لا يُرجَع، وقيمة مفخَّخة في الحمولة لا تُرجَع ═══
    r := pg_temp.j('A', $q$select public.portal_request_site('متجر رقمي', 'ws-shop-d', 'digital', 'platform')$q$); dsite := (r ->> 'site_id')::uuid;
    r := pg_temp.j('A', $q$select public.portal_request_site('متجر غير محدد', 'ws-shop-k', 'ask', 'platform')$q$); ksite := (r ->> 'site_id')::uuid;
    perform pg_temp.x(format($q$update public.saas_sites set created_at = now() + interval '1 minute' where id = %L$q$, dsite));   -- داخل معاملة واحدة now() ثابت: نفرّق الأزمنة صراحةً
    perform pg_temp.x(format($q$update public.saas_sites set created_at = now() + interval '2 minute' where id = %L$q$, ksite));
    r := pg_temp.j('A', 'select public.portal_workspace()');
    o := o || pg_temp.res('W10.three-stores-newest-first', jsonb_array_length(r -> 'sites') = 3 and (r -> 'sites' -> 0 ->> 'id')::uuid = ksite and (r -> 'sites' -> 2 ->> 'id')::uuid = asite, r::text);
    o := o || pg_temp.res('W10.kind-digital', pg_temp.site(r, dsite) ->> 'kind' = 'digital', '');
    o := o || pg_temp.res('W10.kind-ask-not-returned', not pg_temp.site(r, ksite) ? 'kind', '');
    perform pg_temp.x(format($q$update public.saas_tickets set payload = jsonb_set(payload, '{new,kind}', '"<script>x</script>"') where site_id = %L$q$, ksite));
    r := pg_temp.j('A', 'select public.portal_workspace()');
    o := o || pg_temp.res('W10.tampered-kind-dropped', not pg_temp.site(r, ksite) ? 'kind' and r::text !~ 'script', '');

    -- ═══ W11: القراءة فقط — لا كتابة ولا إنشاء عميل ═══
    cnt0 := pg_temp.p($q$select (select count(*) from public.saas_customers) || '/' || (select count(*) from public.saas_sites) || '/' || (select count(*) from public.saas_tickets) || '/' || (select count(*) from public.saas_messages)$q$);
    perform pg_temp.j('A', 'select public.portal_workspace()'); perform pg_temp.j('C', 'select public.portal_workspace()'); perform pg_temp.j('B', format($q$select public.portal_site_open(%L)$q$, asite));
    cnt1 := pg_temp.p($q$select (select count(*) from public.saas_customers) || '/' || (select count(*) from public.saas_sites) || '/' || (select count(*) from public.saas_tickets) || '/' || (select count(*) from public.saas_messages)$q$);
    o := o || pg_temp.res('W11.no-writes', cnt0 = cnt1, cnt0 || ' -> ' || cnt1);

    -- ═══ W12: ربط حساب B بعميل قائم يُظهر موقعه ويفتحه (ملكية مُربوطة بيد المزوّد فقط) ═══
    r := pg_temp.j('saas', $q$select public.saas_admin_link_owner('d0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-00000000000b')$q$);
    r := pg_temp.j('B', 'select public.portal_workspace()');
    o := o || pg_temp.res('W12.B-sees-linked-site', jsonb_array_length(r -> 'sites') >= 1 and r::text ~ 'ready' and r::text !~ 'ws-shop', left(r::text, 200));
    r2 := pg_temp.j('B', $q$select public.portal_site_open('e0000000-0000-0000-0000-00000000000b')$q$);
    o := o || pg_temp.res('W12.B-opens-own-ready-site', (r2 ->> 'ok')::boolean and r2 ->> 'origin' = 'https://site-b.example', r2::text);
    r2 := pg_temp.j('A', $q$select public.portal_site_open('e0000000-0000-0000-0000-00000000000b')$q$);
    o := o || pg_temp.res('W12.A-still-cannot-open-B-site', r2 ->> 'error' = 'not_found' and not r2 ? 'origin', r2::text);

    raise exception 'RB' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  reset role;
  return o;
end $f$;
select pg_temp.run();
