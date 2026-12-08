-- t-portal: اختبارات M2–M4 (portal.sql) بدور authenticator كما PostgREST، على قاعدة محلية مؤقتة وبيانات اصطناعية. كل شيء داخل معاملة تُتراجَع في النهاية.
-- يطبع أسطر RESULT|<id>|PASS/FAIL|<تفصيل>. الهويات (A/B/anon/saas…) من 26-lib.sql؛ الجديد: C (عميل ثالث لحدود المعدّل)، U (بريد غير مؤكَّد)، G (sub غير موجود في auth.users).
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
-- نفّذ استعلاماً يعيد jsonb بهوية معيّنة (بلا تراجع: الحالة تنتقل بين الخطوات)؛ الخطأ يُعاد كـ{"_err":..}
create function pg_temp.j(who text, q text) returns jsonb language plpgsql as $f$
declare r jsonb;
begin
  begin perform pg_temp.become(who); execute q into r; reset role; return r;
  exception when others then reset role; return jsonb_build_object('_err', sqlstate, '_msg', left(sqlerrm, 90)); end;
end $f$;
-- نفّذ استعلاماً يعيد قيمة نصية واحدة بهوية معيّنة
create function pg_temp.n(who text, q text) returns text language plpgsql as $f$
declare r text;
begin
  begin perform pg_temp.become(who); execute q into r; reset role; return coalesce(r, '<null>');
  exception when others then reset role; return 'ERR[' || sqlstate || ']:' || left(sqlerrm, 80); end;
end $f$;
create function pg_temp.keys_ok(r jsonb, allowed text[]) returns boolean language sql as $$
  select coalesce(bool_and(k = any (allowed)), true) from jsonb_array_elements(coalesce(r, '[]'::jsonb)) e, jsonb_object_keys(e) k $$;

create function pg_temp.run() returns text language plpgsql as $f$
declare
  o text := ''; r jsonb; r2 jsonb; q text; t text; i int; asite uuid; asite2 uuid; bsite uuid; atk uuid; csubs text[] := array['rl-one', 'rl-two', 'rl-three'];
  cases text[][] := array[
    ['requested','new','','review','f'], ['requested','open','','received','f'], ['requested','waiting','','waiting','f'],
    ['provisioning','open','','provisioning','f'], ['active','resolved','','provisioning','f'], ['active','resolved','http://shop.example','provisioning','f'],
    ['active','resolved','https://shop.example/x','provisioning','f'], ['active','resolved','https://shop.example','ready','t'],
    ['suspended','resolved','https://shop.example','suspended','f'], ['deleting','resolved','https://shop.example','deleting','f'],
    ['deleted','rejected','','rejected','f'], ['deleted','resolved','','cancelled','f']];
  fns text[] := array['select public.portal_my_sites()::text', 'select public.portal_my_tickets()::text', $q$select public.portal_request_site('x1','xsub1')::text$q$,
    $q$select public.portal_cancel_request('e0000000-0000-0000-0000-00000000000a')::text$q$, $q$select public.portal_open_ticket('support','hello')::text$q$,
    $q$select public.portal_ticket_reply('e0000000-0000-0000-0000-00000000000a','hi')::text$q$, $q$select public.saas_admin_link_owner('d0000000-0000-0000-0000-00000000000a','a0000000-0000-0000-0000-00000000000a')::text$q$];
begin
  begin
    -- مستخدمون اصطناعيون إضافيون (C مؤكَّد، U غير مؤكَّد)
    perform pg_temp.x($q$insert into auth.users (id, email, email_confirmed_at) values ('c1000000-0000-0000-0000-00000000000c', 'c@user.test', now()), ('a1000000-0000-0000-0000-0000000000a1', 'unconf@user.test', null)$q$);

    -- ═══ P1: المجهول (anon) لا ينفّذ أي دالة بوابة ═══
    foreach q in array fns loop
      t := pg_temp.n('anon', q);
      o := o || pg_temp.res('P1.anon-denied.' || left(substr(q, 8), 28), t like 'ERR[42501]%', t);
    end loop;

    -- ═══ P2: مستخدم غير مؤكَّد البريد / مستخدم لا وجود له في auth.users: قيمة خطأ بلا أي كتابة ═══
    r := pg_temp.j('U', $q$select public.portal_request_site('Shop U', 'shop-u')$q$);
    o := o || pg_temp.res('P2.unconfirmed-cannot-request', r ->> 'error' = 'email_not_confirmed' and (r ->> 'ok')::boolean = false, r::text);
    r := pg_temp.j('G', $q$select public.portal_request_site('Shop G', 'shop-g')$q$);
    o := o || pg_temp.res('P2.ghost-uid-cannot-request', r ->> 'error' = 'email_not_confirmed', r::text);
    r := pg_temp.j('U', $q$select public.portal_my_sites()$q$);
    o := o || pg_temp.res('P2.unconfirmed-cannot-list', r ->> 'error' = 'email_not_confirmed', r::text);
    o := o || pg_temp.res('P2.no-rows-created', pg_temp.p($q$select count(*) from public.saas_customers where owner_uid in ('a1000000-0000-0000-0000-0000000000a1','99000000-0000-0000-0000-000000000099')$q$) = '0', '');

    -- ═══ P3: A يطلب موقعاً (المسار الأساسي) ═══
    r := pg_temp.j('A', $q$select public.portal_request_site('متجر أ', 'MyShop-A', 'physical', 'platform')$q$);
    asite := (r ->> 'site_id')::uuid;
    o := o || pg_temp.res('P3.request-ok', (r ->> 'ok')::boolean and r ->> 'stage' = 'review', r::text);
    o := o || pg_temp.res('P3.site-requested-and-owned', pg_temp.p(format($q$select s.status || '/' || coalesce(s.sub,'-') || '/' || coalesce(s.origin,'-') || '/' || (c.owner_uid = 'a0000000-0000-0000-0000-00000000000a')::text || '/' || c.status from public.saas_sites s join public.saas_customers c on c.id = s.customer_id where s.id = %L$q$, asite)) = 'requested/myshop-a/-/true/lead', pg_temp.p(format($q$select s.status || '/' || coalesce(s.sub,'-') || '/' || coalesce(s.origin,'-') || '/' || (c.owner_uid is not null)::text from public.saas_sites s join public.saas_customers c on c.id = s.customer_id where s.id = %L$q$, asite)));
    o := o || pg_temp.res('P3.ticket-opened-by-and-payload', pg_temp.p(format($q$select t.kind || '/' || t.status || '/' || (t.opened_by = 'a0000000-0000-0000-0000-00000000000a')::text || '/' || (t.payload -> 'new' ->> 'source') || '/' || (t.payload -> 'new' ->> 'sub') || '/' || (t.payload -> 'new' ->> 'kind') from public.saas_tickets t where t.site_id = %L$q$, asite)) = 'site_create/new/true/portal/myshop-a/physical', '');
    o := o || pg_temp.res('P3.same-customer-reused', pg_temp.p($q$select count(*) from public.saas_customers where owner_uid = 'a0000000-0000-0000-0000-00000000000a'$q$) = '1', '');

    -- ═══ P4: العزل بين A وB ═══
    r := pg_temp.j('B', $q$select public.portal_my_sites()$q$);
    o := o || pg_temp.res('P4.B-sees-no-sites', (r ->> 'ok')::boolean and jsonb_array_length(r -> 'sites') = 0, r::text);
    r := pg_temp.j('A', $q$select public.portal_my_sites()$q$);
    o := o || pg_temp.res('P4.A-sees-own-only', (r ->> 'ok')::boolean and jsonb_array_length(r -> 'sites') = 1 and (r -> 'sites' -> 0 ->> 'id')::uuid = asite and r -> 'sites' -> 0 ->> 'stage' = 'review', r::text);
    r := pg_temp.j('B', format($q$select public.portal_cancel_request(%L)$q$, asite));
    o := o || pg_temp.res('P4.B-cancel-A-not_found', r ->> 'error' = 'not_found', r::text);
    o := o || pg_temp.res('P4.A-site-unchanged-after-B-cancel', pg_temp.p(format($q$select status from public.saas_sites where id = %L$q$, asite)) = 'requested', '');
    atk := pg_temp.p(format($q$select id from public.saas_tickets where site_id = %L$q$, asite))::uuid;
    r := pg_temp.j('B', format($q$select public.portal_ticket_reply(%L, 'مرحبا')$q$, atk));
    o := o || pg_temp.res('P4.B-reply-A-ticket-not_found', r ->> 'error' = 'not_found', r::text);
    r := pg_temp.j('B', $q$select public.portal_my_tickets()$q$);
    o := o || pg_temp.res('P4.B-sees-no-tickets', jsonb_array_length(r -> 'tickets') = 0, r::text);
    r := pg_temp.j('B', format($q$select public.portal_open_ticket('support', 'xx', 'y', %L)$q$, asite));
    o := o || pg_temp.res('P4.B-ticket-on-A-site-not_found', r ->> 'error' = 'not_found', r::text);
    r := pg_temp.j('A', format($q$select public.portal_open_ticket('support', 'xx', 'y', 'e0000000-0000-0000-0000-00000000000b')$q$));
    o := o || pg_temp.res('P4.A-ticket-on-B-site-not_found', r ->> 'error' = 'not_found', r::text);

    -- ═══ P5: RLS: المستخدم العادي لا يقرأ/يكتب جداول saas_* مباشرة؛ anon محجوب ═══
    foreach q in array array['saas_customers', 'saas_sites', 'saas_tickets', 'saas_messages'] loop
      o := o || pg_temp.res('P5.A-reads-0.' || q, pg_temp.n('A', 'select count(*) from public.' || q) = '0', pg_temp.n('A', 'select count(*) from public.' || q));
      o := o || pg_temp.res('P5.B-reads-0.' || q, pg_temp.n('B', 'select count(*) from public.' || q) = '0', '');
      o := o || pg_temp.res('P5.anon-denied.' || q, pg_temp.n('anon', 'select count(*) from public.' || q) like 'ERR[42501]%', pg_temp.n('anon', 'select count(*) from public.' || q));
    end loop;
    o := o || pg_temp.res('P5.A-cannot-self-activate-direct', pg_temp.n('A', format($q$with u as (update public.saas_sites set status = 'active', origin = 'https://evil.example' where id = %L returning 1) select count(*) from u$q$, asite)) = '0', '');
    o := o || pg_temp.res('P5.A-cannot-insert-site', pg_temp.n('A', $q$with i as (insert into public.saas_sites (name, status) values ('hax', 'active') returning 1) select count(*) from i$q$) like 'ERR[42501]%', pg_temp.n('A', $q$with i as (insert into public.saas_sites (name, status) values ('hax', 'active') returning 1) select count(*) from i$q$));
    o := o || pg_temp.res('P5.A-cannot-link-owner-direct', pg_temp.n('A', $q$with u as (update public.saas_customers set owner_uid = 'a0000000-0000-0000-0000-00000000000a' where id = 'd0000000-0000-0000-0000-00000000000b' returning 1) select count(*) from u$q$) = '0', '');
    o := o || pg_temp.res('P5.A-cannot-delete-B-site', pg_temp.n('A', $q$with d as (delete from public.saas_sites where id = 'e0000000-0000-0000-0000-00000000000b' returning 1) select count(*) from d$q$) = '0', '');
    o := o || pg_temp.res('P5.A-site-still-requested-no-origin', pg_temp.p(format($q$select status || '/' || coalesce(origin, '-') from public.saas_sites where id = %L$q$, asite)) = 'requested/-', '');

    -- ═══ P6: مفاتيح الإخراج المسموحة فقط؛ لا تسرّب api_token/notes/dns/services/ai_/cf_/host/source/plan ═══
    r := pg_temp.j('A', $q$select public.portal_my_sites()$q$);
    o := o || pg_temp.res('P6.sites-keys-whitelist', pg_temp.keys_ok(r -> 'sites', array['id', 'name', 'sub', 'stage', 'origin', 'domain_mode', 'domain', 'domain_status', 'created_at', 'activated_at']), r::text);
    o := o || pg_temp.res('P6.sites-no-secret-words', r::text !~* '(api_token|notes|"dns"|services|ai_|cf_|"host"|"source"|"plan"|customer_id|owner_uid)', '');
    r2 := pg_temp.j('A', $q$select public.portal_my_tickets()$q$);
    o := o || pg_temp.res('P6.tickets-keys-whitelist', pg_temp.keys_ok(r2 -> 'tickets', array['id', 'num', 'kind', 'subject', 'status', 'site_id', 'created_at', 'updated_at', 'messages']) and r2::text !~* '(opened_by|"payload"|"contact"|assignee|admin_read|"origin")', left(r2::text, 200));

    -- ═══ P7: التحقق من المدخلات ═══
    foreach t in array array['x:bad_name', 'Ab:bad_sub', 'a_b:bad_sub', '-ab:bad_sub', 'a--b:bad_sub', 'admin:sub_reserved', 'www:sub_reserved', 'myshop-a:sub_taken', 'site-a:sub_taken'] loop
      r := pg_temp.j('A', format($q$select public.portal_request_site(%L, %L)$q$, case when split_part(t, ':', 1) = 'x' then 'x' else 'Valid Name' end, case when split_part(t, ':', 1) = 'x' then 'okname' else split_part(t, ':', 1) end));
      o := o || pg_temp.res('P7.reject.' || t, r ->> 'error' = split_part(t, ':', 2) and not (r ->> 'ok')::boolean, r::text);
    end loop;
    r := pg_temp.j('A', $q$select public.portal_request_site('Valid', 'okname', 'weird', 'platform')$q$);
    o := o || pg_temp.res('P7.reject.bad_kind', r ->> 'error' = 'bad_kind', r::text);
    r := pg_temp.j('A', $q$select public.portal_request_site('Valid', 'okname', 'ask', 'hack')$q$);
    o := o || pg_temp.res('P7.reject.bad_mode', r ->> 'error' = 'bad_mode', r::text);
    r := pg_temp.j('A', $q$select public.portal_request_site('Valid', 'okname', 'ask', 'own', 'not a domain')$q$);
    o := o || pg_temp.res('P7.reject.bad_domain', r ->> 'error' = 'bad_domain', r::text);
    r := pg_temp.j('A', $q$select public.portal_request_site('Valid', 'okname', 'ask', 'own', '<script>.com')$q$);
    o := o || pg_temp.res('P7.reject.bad_domain_xss', r ->> 'error' = 'bad_domain', r::text);
    r := pg_temp.j('A', $q$select public.portal_request_site('Own domain shop', null, 'digital', 'own', 'My-Shop.example.com')$q$);
    asite2 := (r ->> 'site_id')::uuid;
    o := o || pg_temp.res('P7.own-domain-ok-no-sub', (r ->> 'ok')::boolean and pg_temp.p(format($q$select domain_mode || '/' || domain || '/' || domain_status || '/' || coalesce(sub, '-') from public.saas_sites where id = %L$q$, asite2)) = 'own/my-shop.example.com/requested/-', r::text);

    -- ═══ P8: المراحل المشتقّة وظهور origin فقط عند «جاهز» ═══
    for i in 1..array_length(cases, 1) loop
      perform pg_temp.x(format($q$update public.saas_sites set status = %L, origin = nullif(%L, '') where id = %L$q$, cases[i][1], cases[i][3], asite));
      perform pg_temp.x(format($q$update public.saas_tickets set status = %L where site_id = %L and kind = 'site_create'$q$, cases[i][2], asite));
      r := pg_temp.j('A', $q$select public.portal_my_sites()$q$);
      r2 := (select e from jsonb_array_elements(r -> 'sites') e where (e ->> 'id')::uuid = asite);
      o := o || pg_temp.res('P8.stage.' || cases[i][1] || '+' || cases[i][2] || '+' || coalesce(nullif(cases[i][3], ''), 'no-origin'),
        r2 ->> 'stage' = cases[i][4] and ((r2 ? 'origin') = (cases[i][5] = 't')), r2::text);
    end loop;
    perform pg_temp.x(format($q$update public.saas_sites set status = 'requested', origin = null where id = %L$q$, asite));
    perform pg_temp.x(format($q$update public.saas_tickets set status = 'new' where site_id = %L and kind = 'site_create'$q$, asite));

    -- ═══ P9: حدود المعدّل لكل uid (المستخدم C): ≤3 مفتوحة، 3/ساعة، 5/يوم؛ قيمة مرجَعة لا استثناء ═══
    for i in 1..3 loop
      r := pg_temp.j('C', format($q$select public.portal_request_site('RL %s', %L)$q$, i, csubs[i]));
      o := o || pg_temp.res('P9.c-request-' || i || '-ok', (r ->> 'ok')::boolean, r::text);
    end loop;
    r := pg_temp.j('C', $q$select public.portal_request_site('RL 4', 'rl-four')$q$);
    o := o || pg_temp.res('P9.fourth-open-rejected', r ->> 'error' = 'too_many_open' and not (r ? '_err'), r::text);
    bsite := (select (e ->> 'id')::uuid from jsonb_array_elements(pg_temp.j('C', $q$select public.portal_my_sites()$q$) -> 'sites') e where e ->> 'sub' = 'rl-one');
    r := pg_temp.j('C', format($q$select public.portal_cancel_request(%L)$q$, bsite));
    o := o || pg_temp.res('P9.cancel-own-ok', (r ->> 'ok')::boolean, r::text);
    r := pg_temp.j('C', $q$select public.portal_request_site('RL 4', 'rl-four')$q$);
    o := o || pg_temp.res('P9.hourly-limit-3', r ->> 'error' = 'rate_limited', r::text);
    perform pg_temp.x($q$update public.saas_tickets set created_at = now() - interval '2 hours' where opened_by = 'c1000000-0000-0000-0000-00000000000c'$q$);
    r := pg_temp.j('C', $q$select public.portal_request_site('RL 4', 'rl-four')$q$);
    o := o || pg_temp.res('P9.after-window-ok', (r ->> 'ok')::boolean, r::text);
    perform pg_temp.x($q$update public.saas_sites set status = 'deleted' where customer_id = (select id from public.saas_customers where owner_uid = 'c1000000-0000-0000-0000-00000000000c') and sub in ('rl-two', 'rl-three')$q$);
    r := pg_temp.j('C', $q$select public.portal_request_site('RL 5', 'rl-five')$q$);
    o := o || pg_temp.res('P9.fifth-of-day-ok', (r ->> 'ok')::boolean, r::text);
    perform pg_temp.x($q$update public.saas_sites set status = 'deleted' where customer_id = (select id from public.saas_customers where owner_uid = 'c1000000-0000-0000-0000-00000000000c') and sub in ('rl-four', 'rl-five')$q$);
    r := pg_temp.j('C', $q$select public.portal_request_site('RL 6', 'rl-six')$q$);
    o := o || pg_temp.res('P9.daily-limit-5', r ->> 'error' = 'rate_limited' and not (r ? '_err'), r::text);
    o := o || pg_temp.res('P9.global-bucket-not-consumed', pg_temp.p($q$select count(*) from public.saas_tickets where origin is not null and created_at > now() - interval '1 hour' and opened_by = 'c1000000-0000-0000-0000-00000000000c'$q$) = '0', 'سطل saas_submit (origin) لم يُستهلَك');

    -- ═══ P10: الإلغاء ═══
    r := pg_temp.j('A', format($q$select public.portal_cancel_request(%L)$q$, asite2));
    o := o || pg_temp.res('P10.cancel-requested-ok', (r ->> 'ok')::boolean, r::text);
    o := o || pg_temp.res('P10.cancel-effects', pg_temp.p(format($q$select s.status || '/' || t.status from public.saas_sites s join public.saas_tickets t on t.site_id = s.id where s.id = %L$q$, asite2)) = 'deleted/resolved', '');
    r := pg_temp.j('A', format($q$select public.portal_cancel_request(%L)$q$, asite2));
    o := o || pg_temp.res('P10.double-cancel-not_found', r ->> 'error' = 'not_found', r::text);
    r2 := (select e from jsonb_array_elements(pg_temp.j('A', $q$select public.portal_my_sites()$q$) -> 'sites') e where (e ->> 'id')::uuid = asite2);
    o := o || pg_temp.res('P10.cancelled-stage', r2 ->> 'stage' = 'cancelled', r2::text);
    perform pg_temp.x(format($q$update public.saas_sites set status = 'provisioning' where id = %L$q$, asite));
    r := pg_temp.j('A', format($q$select public.portal_cancel_request(%L)$q$, asite));
    o := o || pg_temp.res('P10.cannot-cancel-provisioning', r ->> 'error' = 'not_found', r::text);
    perform pg_temp.x(format($q$update public.saas_sites set status = 'requested' where id = %L$q$, asite));

    -- ═══ P11: الدعم: فتح تذكرة، ردّ، إخفاء الملاحظات الداخلية ورسائل النظام، منع الأنواع المدمّرة ═══
    r := pg_temp.j('A', format($q$select public.portal_open_ticket('support', 'سؤال عن القوالب', 'كيف أختار قالباً؟', %L)$q$, asite));
    o := o || pg_temp.res('P11.open-support-ok', (r ->> 'ok')::boolean, r::text);
    atk := (r ->> 'id')::uuid;
    r := pg_temp.j('A', $q$select public.portal_open_ticket('billing', 'فاتورة', '')$q$);
    o := o || pg_temp.res('P11.billing-high-priority', (r ->> 'ok')::boolean and pg_temp.p(format($q$select priority from public.saas_tickets where id = %L$q$, r ->> 'id')) = 'high', r::text);
    foreach t in array array['site_delete', 'domain_dns', 'other', 'site_create', 'zzz'] loop
      r := pg_temp.j('A', format($q$select public.portal_open_ticket(%L, 'x2', 'y')$q$, t));
      o := o || pg_temp.res('P11.kind-blocked.' || t, r ->> 'error' = 'bad_kind', r::text);
    end loop;
    perform pg_temp.x(format($q$insert into public.saas_messages (ticket_id, author, body, internal) values (%L, 'admin', 'ملاحظة داخلية سرية', true), (%L, 'admin', 'مرحباً، نساعدك الآن', false)$q$, atk, atk));
    perform pg_temp.x(format($q$update public.saas_tickets set status = 'waiting' where id = %L$q$, atk));
    r := pg_temp.j('A', format($q$select public.portal_ticket_reply(%L, 'شكراً')$q$, atk));
    o := o || pg_temp.res('P11.reply-ok-reopens-waiting', (r ->> 'ok')::boolean and pg_temp.p(format($q$select status from public.saas_tickets where id = %L$q$, atk)) = 'open', r::text);
    r := pg_temp.j('A', $q$select public.portal_my_tickets()$q$);
    o := o || pg_temp.res('P11.internal-and-system-hidden', r::text !~ 'سرية' and r::text !~ 'الحالة:' and r::text ~ 'مرحباً، نساعدك الآن' and r::text ~ 'شكراً', left(r::text, 300));
    r := pg_temp.j('A', format($q$select public.portal_ticket_reply(%L, %L)$q$, atk, repeat('x', 2001)));
    o := o || pg_temp.res('P11.reply-too-long', r ->> 'error' = 'bad_body', r::text);
    for i in 1..22 loop r := pg_temp.j('A', format($q$select public.portal_ticket_reply(%L, 'ping')$q$, atk)); end loop;
    o := o || pg_temp.res('P11.reply-rate-limited', r ->> 'error' = 'rate_limited' and not (r ? '_err'), r::text);

    -- ═══ P12: ربط عميل قائم بمستخدم (المزوّد فقط) ═══
    r := pg_temp.j('A', $q$select public.saas_admin_link_owner('d0000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-00000000000a')$q$);
    o := o || pg_temp.res('P12.non-admin-denied', r ->> '_err' = '42501', r::text);
    r := pg_temp.j('saas', $q$select public.saas_admin_link_owner('d0000000-0000-0000-0000-00000000000b', 'a1000000-0000-0000-0000-0000000000a1')$q$);
    o := o || pg_temp.res('P12.unconfirmed-user-refused', r ->> 'error' = 'user_not_confirmed', r::text);
    r := pg_temp.j('saas', $q$select public.saas_admin_link_owner('d0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-00000000000b')$q$);
    o := o || pg_temp.res('P12.admin-links-B-to-MERCHANT-B', (r ->> 'ok')::boolean, r::text);
    r := pg_temp.j('saas', $q$select public.saas_admin_link_owner('d0000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-00000000000a')$q$);
    o := o || pg_temp.res('P12.already-linked-refused', r ->> 'error' = 'already_linked', r::text);
    r := pg_temp.j('saas', $q$select public.saas_admin_link_owner('d0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a')$q$);
    o := o || pg_temp.res('P12.user-with-customer-refused', r ->> 'error' = 'user_has_customer', r::text);
    r := pg_temp.j('B', $q$select public.portal_my_sites()$q$);
    o := o || pg_temp.res('P12.B-now-sees-site-ready-with-https-origin', jsonb_array_length(r -> 'sites') = 1 and r -> 'sites' -> 0 ->> 'stage' = 'ready' and r -> 'sites' -> 0 ->> 'origin' = 'https://site-b.example', r::text);
    r := pg_temp.j('A', $q$select public.portal_my_sites()$q$);
    o := o || pg_temp.res('P12.A-never-sees-B-site', r::text !~ 'site-b', '');

    -- ═══ P13: saas_submit المجهول المُحصَّن ═══
    r := pg_temp.j('anon', $q$select public.saas_submit('{"kind":"support","subject":"s1","origin":"https://newstore.example","contact":{"email":"new@store.test"}}'::jsonb)$q$);
    o := o || pg_temp.res('P13.response-shape', r ? 'id' and r ? 'num' and r ->> 'status' = 'new' and (select count(*) from jsonb_object_keys(r)) = 3, r::text);
    o := o || pg_temp.res('P13.unknown-origin-is-requested-lead-unverified', pg_temp.p($q$select s.status || '/' || s.verified::text || '/' || c.status from public.saas_sites s join public.saas_customers c on c.id = s.customer_id where s.origin = 'https://newstore.example'$q$) = 'requested/false/lead', pg_temp.p($q$select s.status || '/' || s.verified::text || '/' || c.status from public.saas_sites s join public.saas_customers c on c.id = s.customer_id where s.origin = 'https://newstore.example'$q$));
    r := pg_temp.j('anon', $q$select public.saas_submit('{"kind":"site_create","subject":"s2","origin":"https://newstore.example","payload":{"new":{"name":"W","sub":"wanna","url":"https://wanna.example","mode":"platform"}}}'::jsonb)$q$);
    o := o || pg_temp.res('P13.unverified-origin-cannot-create-sites', pg_temp.p($q$select count(*) from public.saas_sites where sub = 'wanna' or origin = 'https://wanna.example'$q$) = '0' and pg_temp.p($q$select payload ->> 'new_blocked' from public.saas_tickets where subject = 's2'$q$) = 'unverified_origin', r::text);
    r := pg_temp.j('anon', $q$select public.saas_submit('{"kind":"site_create","subject":"s3","origin":"https://site-a.example","payload":{"new":{"name":"A3","sub":"a-three","url":"https://a-three.example","mode":"platform"}}}'::jsonb)$q$);
    o := o || pg_temp.res('P13.legacy-verified-unowned-site_create-still-works', pg_temp.p($q$select s.status || '/' || (s.customer_id = 'd0000000-0000-0000-0000-00000000000a')::text from public.saas_sites s where s.sub = 'a-three'$q$) = 'requested/true', r::text);
    perform pg_temp.x($q$update public.saas_customers set phone = '' where id = 'd0000000-0000-0000-0000-00000000000b'$q$);
    r := pg_temp.j('anon', $q$select public.saas_submit('{"kind":"site_create","subject":"s4","origin":"https://site-b.example","contact":{"phone":"0600000000","email":"evil@x.test"},"payload":{"new":{"name":"B3","sub":"b-three","url":"https://b-three.example","mode":"platform"}}}'::jsonb)$q$);
    o := o || pg_temp.res('P13.owner-managed-site_create-blocked', pg_temp.p($q$select count(*) from public.saas_sites where sub = 'b-three'$q$) = '0' and pg_temp.p($q$select payload ->> 'new_blocked' from public.saas_tickets where subject = 's4'$q$) = 'owner_managed', r::text);
    o := o || pg_temp.res('P13.owner-managed-contact-untouched', pg_temp.p($q$select coalesce(phone,'') || '/' || email from public.saas_customers where id = 'd0000000-0000-0000-0000-00000000000b'$q$) = '/b@user.test', pg_temp.p($q$select coalesce(phone,'') || '/' || email from public.saas_customers where id = 'd0000000-0000-0000-0000-00000000000b'$q$));
    r := pg_temp.j('anon', $q$select public.saas_submit('{"kind":"support","subject":"inject","origin":"https://site-b.example"}'::jsonb)$q$);
    r2 := pg_temp.j('B', $q$select public.portal_my_tickets()$q$);
    o := o || pg_temp.res('P13.anon-ticket-on-owned-site-invisible-in-portal', r2::text !~ 'inject' and pg_temp.p($q$select count(*) from public.saas_tickets where subject = 'inject' and opened_by is null$q$) = '1', left(r2::text, 120));
    r := pg_temp.j('anon', $q$select public.saas_submit('{"kind":"site_delete","subject":"s5","origin":"https://site-a.example","payload":{"target_origin":"https://site-b.example"}}'::jsonb)$q$);
    o := o || pg_temp.res('P13.foreign-target_origin-not-linked', pg_temp.p($q$select (payload ->> 'target_unverified') || '/' || (site_id = 'e0000000-0000-0000-0000-00000000000a')::text from public.saas_tickets where subject = 's5'$q$) = 'true/true', r::text);
    o := o || pg_temp.res('P13.per-origin-limit-12', pg_temp.hammer('anon', '{"x-forwarded-for":"198.51.100.1"}', 14, $q$select public.saas_submit('{"kind":"support","subject":"lim","origin":"https://limit-origin.example"}'::jsonb)$q$) like 'ok=12 errors={"53400:rate_limited"%', pg_temp.hammer('anon', '{"x-forwarded-for":"198.51.100.2"}', 14, $q$select public.saas_submit('{"kind":"support","subject":"lim2","origin":"https://limit-origin2.example"}'::jsonb)$q$));

    -- ═══ P14: F8 (فحص شرط لـM2): لا بريدان متطابقان (بلا اعتبار حالة الأحرف) في auth.users؛ والمزوّدون/المالكون لهم صفوف ═══
    o := o || pg_temp.res('P14.F8-no-duplicate-emails', pg_temp.p($q$select count(*) from (select lower(email) from auth.users group by 1 having count(*) > 1) d$q$) = '0', '');
    o := o || pg_temp.res('P14.F8-fixture-admin-emails-have-user-rows', pg_temp.p($q$select count(*) from public.saas_admins a where a.email like '%@test.local' and not exists (select 1 from auth.users u where lower(u.email) = lower(a.email))$q$) = '0', 'الحي: شغّل platform/supabase/scripts/check-privileged-emails.sql (قراءة فقط) — كل بريد مالك/مزوّد يجب أن يملك صفاً في auth.users');

    raise exception 'RB' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  reset role;
  return o;
end $f$;
select pg_temp.run();
