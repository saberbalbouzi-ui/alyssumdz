\pset format unaligned
\pset tuples_only on
\i /tmp/claude-0/-home-user-alyssumdz/a91d070d-656e-5a3b-a190-b97a117fe484/scratchpad/sec/26-lib.sql

\echo '=== S1: بوابة مريض الرقية (token + PIN): عزل A/B ==='
select pg_temp.scen(array[
 $$I:admin$$,
 $$V:inv=select public.ruqya_portal_invite2(9001)$$,
 $$V:tok=select '{inv}'::jsonb->>'token'$$,
 $$V:pin=select '{inv}'::jsonb->>'pin'$$,
 $$I:B$$,
 $$Q:select public.ruqya_portal_me()$$,
 $$Q:select public.ruqya_portal_claim2('{tok}','000000')$$,
 $$I:A$$,
 $$Q:select public.ruqya_portal_me()$$,
 $$Q:select public.ruqya_portal_claim2('{tok}','{pin}')$$,
 $$Q:select public.ruqya_portal_me()$$,
 $$Q:select count(*) from public.ruqya_visits$$,
 $$Q:select public.ruqya_portal_invite2(9002)$$,
 $$I:B$$,
 $$Q:select public.ruqya_portal_claim2('{tok}','{pin}')$$,
 $$Q:select public.ruqya_portal_me()$$,
 $$P:select user_id::text, booking_id from public.ruqya_portal_accounts$$
]);

\echo '=== S1b: تخمين الرمز: 5 أخطاء ثم الرمز الصحيح؛ وحدّ IP مع/بلا ترويسة IP ==='
select pg_temp.scen(array[
 $$I:admin$$,
 $$V:inv=select public.ruqya_portal_invite2(9001)$$,
 $$V:tok=select '{inv}'::jsonb->>'token'$$,
 $$V:pin=select '{inv}'::jsonb->>'pin'$$,
 $$I:B$$,
 $$Q:select public.ruqya_portal_claim2('{tok}','111111')$$,
 $$Q:select public.ruqya_portal_claim2('{tok}','111112')$$,
 $$Q:select public.ruqya_portal_claim2('{tok}','111113')$$,
 $$Q:select public.ruqya_portal_claim2('{tok}','111114')$$,
 $$Q:select public.ruqya_portal_claim2('{tok}','111115')$$,
 $$Q:select public.ruqya_portal_claim2('{tok}','{pin}')$$
]);
select pg_temp.scen(array[
 $$I:self$$,
 $$Q:select 'ruqya_claim x15 مع ترويسة IP  : ' || pg_temp.hammer('B','{"x-forwarded-for":"203.0.113.9"}',15,'select public.ruqya_portal_claim2(''zz'',''000000'')')$$,
 $$I:self$$,
 $$Q:select 'ruqya_claim x15 بلا ترويسة IP : ' || pg_temp.hammer('B','{}',15,'select public.ruqya_portal_claim2(''zz'',''000000'')')$$,
 $$P:select 'صفوف rate_hits المسجَّلة بعد 30 محاولة فاشلة: ' || count(*) from public.rate_hits where kind='ruqya_claim'$$
]);
select pg_temp.scen(array[
 $$I:self$$,
 $$Q:select 'ruqya_lookup x20 مع IP (يعيد قيمة ولا يرمي): ' || pg_temp.hammer('anon','{"x-forwarded-for":"203.0.113.9"}',20,'select public.ruqya_lookup(''0551110001'')')$$,
 $$P:select 'rate_hits(ruqya_lookup): ' || count(*) from public.rate_hits where kind='ruqya_lookup'$$
]);

\echo '=== S2: saas_submit من anon (لا مصادقة) ==='
select pg_temp.scen(array[
 $$P:select 'موقع A قبل: ' || c.email || ' / ' || c.phone from public.saas_customers c where c.id='d0000000-0000-0000-0000-00000000000a'$$,
 $$I:anon$$,
 $$Q:select public.saas_submit('{"kind":"support","subject":"hello","origin":"https://site-a.example","contact":{"email":"attacker@evil.test","phone":"0699999999"}}'::jsonb)$$,
 $$P:select 'موقع A بعد: ' || c.email || ' / ' || c.phone from public.saas_customers c where c.id='d0000000-0000-0000-0000-00000000000a'$$,
 $$P:select 'تذاكر موقع A: ' || count(*) from public.saas_tickets where site_id='e0000000-0000-0000-0000-00000000000a'$$,
 $$Q:select public.saas_submit('{"kind":"site_delete","subject":"احذف موقعي","origin":"https://attacker-origin.example","payload":{"target_origin":"https://site-b.example"}}'::jsonb)$$,
 $$P:select 'تذكرة الحذف: kind=' || kind || ' priority=' || priority || ' site=' || (select name from public.saas_sites where id=t.site_id) || ' origin_المرسل=' || origin from public.saas_tickets t where subject='احذف موقعي'$$,
 $$P:select 'موقع المهاجم أُنشئ: ' || name || ' status=' || status || ' domain_mode=' || domain_mode from public.saas_sites where origin='https://attacker-origin.example'$$,
 $$Q:select public.expert_contact('{"origin":"https://attacker-origin.example","id":"9a000000-0000-0000-0000-00000000000a"}'::jsonb)$$,
 $$Q:select public.expert_contact('{"origin":"https://never-seen.example","id":"9a000000-0000-0000-0000-00000000000a"}'::jsonb)$$
]);

\echo '=== S2b: saas_ticket_view / reply بالمعرّف فقط ==='
select pg_temp.scen(array[
 $$I:B$$,
 $$Q:select public.saas_ticket_view('{"ids":["f0000000-0000-0000-0000-00000000000a"]}'::jsonb)$$,
 $$Q:select public.saas_ticket_view('{"ids":["f0000000-0000-0000-0000-0000000000ff"]}'::jsonb)$$,
 $$Q:select public.saas_ticket_reply('{"id":"f0000000-0000-0000-0000-00000000000a","body":"من مجهول"}'::jsonb)$$,
 $$P:select count(*) || ' رسائل في تذكرة A' from public.saas_messages where ticket_id='f0000000-0000-0000-0000-00000000000a'$$
]);

\echo '=== S2c: استنزاف حدود saas_submit (12/ساعة لكل origin و120/ساعة عالمياً) ==='
select pg_temp.scen(array[
 $$I:self$$,
 $$Q:select 'anon يملأ حدّ موقع A: ' || pg_temp.hammer('anon','{}',13,'select public.saas_submit(''{"kind":"support","subject":"s","origin":"https://site-a.example"}''::jsonb)')$$,
 $$I:self$$,
 $$Q:select 'anon يملأ الحدّ العالمي (130 origin عشوائي): ' || pg_temp.hammer('anon','{}',130,'select public.saas_submit(jsonb_build_object(''kind'',''support'',''subject'',''s'',''origin'',''https://f''||floor(random()*1e12)::bigint||''.example''))')$$,
 $$I:self$$,
 $$P:select 'مواقع active أُنشئت بلا مصادقة: ' || count(*) || ' (من أصل ' || (select count(*) from public.saas_sites) || ')' from public.saas_sites where name like 'https://f%'$$,
 $$I:self$$,
 $$Q:select 'تاجر B الحقيقي بعد ذلك (بعد الاستنزاف، في نفس المعاملة): ' || pg_temp.hammer('anon','{}',1,'select public.saas_submit(''{"kind":"support","subject":"طلب حقيقي","origin":"https://site-b.example"}''::jsonb)')$$
]);

\echo '=== S3: خبراء: المفتاح، والتسجيل المفتوح وحدّه العالمي (30/ساعة) ==='
select pg_temp.scen(array[
 $$I:anon$$,
 $$Q:select public.expert_me('{"id":"9a000000-0000-0000-0000-00000000000a","key":"wrong"}'::jsonb)$$,
 $$Q:select left(public.expert_me('{"id":"9a000000-0000-0000-0000-00000000000a","key":"EXPERT-KEY-A"}'::jsonb)::text, 120)$$,
 $$I:self$$,
 $$Q:select 'تسجيل 33 خبيراً مجهولاً: ' || pg_temp.hammer('anon','{}',33,'select public.expert_register(jsonb_build_object(''consent'',''true'',''name'',''Spam Expert'',''headline'',''spam headline'',''cat'',''media_buyers'',''whatsapp'',''05''||lpad(floor(random()*1e8)::int::text,8,''0'')))')$$,
 $$I:self$$,
 $$Q:select 'تسجيل خبير حقيقي بعدها: ' || pg_temp.hammer('anon','{}',1,'select public.expert_register(jsonb_build_object(''consent'',''true'',''name'',''Real Expert'',''headline'',''real headline'',''cat'',''media_buyers'',''whatsapp'',''0555123456''))')$$
]);

\echo '=== S4: المحرر editor_*: تبطئة الفشل وتضخّم editor.fails ==='
select pg_temp.scen(array[
 $$I:self$$,
 $$V:t0=select clock_timestamp()$$,
 $$Q:select 'محاولة فاشلة #1: ' || pg_temp.hammer('anon','{}',1,'select public.editor_ping(''{"key":"bad"}''::jsonb)')$$,
 $$Q:select 'زمن #1 (ث) = ' || round(extract(epoch from clock_timestamp() - '{t0}'::timestamptz)::numeric, 2)$$,
 $$V:t1=select clock_timestamp()$$,
 $$Q:select 'محاولات فاشلة #2..#25: ' || pg_temp.hammer('anon','{}',24,'select public.editor_ping(''{"key":"bad"}''::jsonb)')$$,
 $$Q:select 'زمن 24 محاولة (ث) = ' || round(extract(epoch from clock_timestamp() - '{t1}'::timestamptz)::numeric, 2)$$,
 $$V:t2=select clock_timestamp()$$,
 $$Q:select 'محاولة فاشلة #26: ' || pg_temp.hammer('anon','{}',1,'select public.editor_ping(''{"key":"bad"}''::jsonb)')$$,
 $$Q:select 'زمن #26 (ث) = ' || round(extract(epoch from clock_timestamp() - '{t2}'::timestamptz)::numeric, 2)$$,
 $$V:t3=select clock_timestamp()$$,
 $$P:select 'editor.fails بعد 26 محاولة فاشلة: ' || count(*) from editor.fails$$,
 $$I:self$$,
 $$Q:select 'المفتاح الصحيح بعد 25 فشلاً: ' || pg_temp.hammer('anon','{}',1,'select public.editor_ping(''{"key":"EDITOR-KEY-0123456789"}''::jsonb)')$$,
 $$Q:select 'زمن الصحيح (ث) = ' || round(extract(epoch from clock_timestamp() - '{t3}'::timestamptz)::numeric, 2)$$
]);

\echo '=== S5: ادّعاء البريد (JWT.email) و MFA ==='
select pg_temp.scen(array[
 $$I:spoofhub$$,
 $$Q:select 'hub_my_sites لمن يحمل email=B@User.Test وsub=A: ' || (select string_agg(id, ',') from public.hub_my_sites())$$,
 $$I:A$$,
 $$Q:select 'hub_my_sites لـA: ' || (select string_agg(id, ',') from public.hub_my_sites())$$,
 $$I:mfasaas1$$,
 $$Q:select 'مزوّد بـMFA موثَّق وaal1: صفوف saas_sites المقروءة = ' || count(*) from public.saas_sites$$,
 $$I:mfaadm1$$,
 $$Q:select 'مالك بـMFA موثَّق وaal1: صفوف orders المقروءة = ' || count(*) from public.orders$$,
 $$I:mfaadm2$$,
 $$Q:select 'مالك بـMFA وaal2: صفوف orders المقروءة = ' || count(*) from public.orders$$,
 $$I:spoofadm$$,
 $$Q:select 'sub=A لكن email=بريد المالك: صفوف orders المقروءة = ' || count(*) from public.orders$$,
 $$Q:select 'sub=A لكن email=بريد المالك: staff_me = ' || (public.staff_me())::text$$,
 $$I:A$$,
 $$Q:select 'A: staff_me = ' || (public.staff_me())::text$$,
 $$Q:select 'A: audit_event(login) = ' || public.audit_event('login','x','{}'::jsonb)::text$$,
 $$I:agent$$,
 $$Q:select 'agent: audit_event(login) => ' || coalesce(public.audit_event('login','x','{}'::jsonb)::text,'OK(void)')$$,
 $$P:select 'سجل التدقيق بعد ذلك: ' || actor || ' ' || action from public.audit_log order by id desc limit 1$$
]);

\echo '=== S6: زبائن المتجر (رمز bearer) ومعرفات التتبع ==='
select pg_temp.scen(array[
 $$I:B$$,
 $$Q:select left(public.customer_me(jsonb_build_object('token', repeat('a',48)))::text, 160)$$,
 $$I:anon$$,
 $$Q:select public.customer_me('{"token":"wrong"}'::jsonb)$$,
 $$Q:select public.track_order('{"tracking":"TRACKA0001"}'::jsonb)$$,
 $$H:{"x-forwarded-for":"203.0.113.9"}$$,
 $$Q:select public.ruqya_lookup('0551110001')$$,
 $$Q:select public.ruqya_lookup('CUST-A')$$,
 $$Q:select public.validate_promo('{"code":"PROMO-A"}'::jsonb)$$,
 $$Q:select public.validate_promo('{"code":"PROMO-A","phone":"0551110002"}'::jsonb)$$
]);

\echo '=== S6b: validate_promo: عدّاد فشل عام (60/10د) ==='
select pg_temp.scen(array[
 $$I:self$$,
 $$Q:select 'anon 65 كوداً خاطئاً: ' || pg_temp.hammer('anon','{}',65,'select public.validate_promo(jsonb_build_object(''code'',''X''||floor(random()*1e9),''phone'',''0551110001''))')$$,
 $$I:B$$,
 $$Q:select 'زبون حقيقي بعدها (B): ' || public.validate_promo('{"code":"PROMO-A","phone":"0551110001"}'::jsonb)::text$$
]);

\echo '=== S7: صلاحيات التسلسلات (sequences) والتخزين ==='
select 'anon USAGE على كل تسلسل: ' || count(*) filter (where has_sequence_privilege('anon', c.oid, 'USAGE')) || ' من ' || count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='S' and n.nspname in ('public','editor');
select 'authenticated USAGE على كل تسلسل: ' || count(*) filter (where has_sequence_privilege('authenticated', c.oid, 'USAGE')) || ' من ' || count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='S' and n.nspname in ('public','editor');
select pg_temp.call('A', $$select nextval('public.ruqya_bookings_id_seq')$$) as "A nextval(ruqya_bookings_id_seq) (ليس عبر PostgREST)";
select pg_temp.call('anon', $$select nextval('public.ruqya_bookings_id_seq')$$) as "anon nextval";
select pg_temp.scen(array[
 $$P:select string_agg(id || '(public=' || public || ')', ', ') from storage.buckets$$,
 $$I:anon$$,
 $$D:insert into storage.objects (bucket_id, name) values ('tenants','x/evil.html')$$,
 $$D:insert into storage.objects (bucket_id, name) values ('editor','no-grant/x.png')$$,
 $$I:A$$,
 $$D:insert into storage.objects (bucket_id, name) values ('tenants','x/evil.html')$$
]);
