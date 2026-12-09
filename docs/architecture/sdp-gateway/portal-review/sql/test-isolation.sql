\set ON_ERROR_STOP 0
insert into auth.users (id,email,email_confirmed_at) values
 ('aaaaaaaa-0000-0000-0000-00000000000a','a@t.test',now()),
 ('bbbbbbbb-0000-0000-0000-00000000000b','b@t.test',now()),
 ('cccccccc-0000-0000-0000-00000000000c','c@t.test',null);
create or replace function pg_temp.as_user(u uuid, em text) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', coalesce(u::text,''), false); perform set_config('request.jwt.claim.email', coalesce(em,''), false); end $$;
create table public.t_res (n text, ok boolean, info text); grant all on public.t_res to authenticated, anon;
-- T1 anon
set role anon; select pg_temp.as_user(null,'');
do $$ begin begin perform public.portal_workspace(); insert into t_res values ('T1 anon يستدعي portal_workspace',false,'نجح!'); exception when insufficient_privilege then insert into t_res values ('T1 anon يُمنع من portal_workspace',true,'permission denied'); end; end $$;
do $$ begin begin perform public.portal_request_site('x'); insert into t_res values ('T1b anon يستدعي portal_request_site',false,'نجح!'); exception when insufficient_privilege then insert into t_res values ('T1b anon يُمنع من portal_request_site',true,'permission denied'); end; end $$;
do $$ begin begin perform public._portal_uid(); insert into t_res values ('T1c anon يستدعي دالة داخلية',false,'نجح!'); exception when insufficient_privilege then insert into t_res values ('T1c الدوال الداخلية مغلقة على anon',true,'permission denied'); end; end $$;
reset role;
-- T2 مستخدم A يطلب موقعين، B واحداً
set role authenticated; select pg_temp.as_user('aaaaaaaa-0000-0000-0000-00000000000a','a@t.test');
insert into t_res select 'T2 A يطلب موقعاً', (r->>'ok')::boolean, r::text from (select public.portal_request_site('متجر A1','shop-a1','physical','platform',null) r) q;
insert into t_res select 'T2b A يطلب موقعاً ثانياً (عدة متاجر لحساب واحد)', (r->>'ok')::boolean, r::text from (select public.portal_request_site('متجر A2','shop-a2','digital','platform',null) r) q;
insert into t_res select 'T2c اسم فرعي محجوز يُرفض', (r->>'error')='sub_reserved', r::text from (select public.portal_request_site('x1','admin','ask','platform',null) r) q;
insert into t_res select 'T2d اسم فرعي مكرر يُرفض', (r->>'error')='sub_taken', r::text from (select public.portal_request_site('x2','shop-a1','ask','platform',null) r) q;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-00000000000b','b@t.test');
insert into t_res select 'T2e B يطلب موقعاً', (r->>'ok')::boolean, r::text from (select public.portal_request_site('متجر B1','shop-b1','physical','platform',null) r) q;
select pg_temp.as_user('cccccccc-0000-0000-0000-00000000000c','c@t.test');
insert into t_res select 'T2f بريد غير مؤكَّد يُرفض', (r->>'error')='email_not_confirmed', r::text from (select public.portal_request_site('متجر C','shop-c','ask','platform',null) r) q;
reset role;
-- حالة فعلية لاختبار الفتح: نجعل موقع B جاهزاً (يفعل المزوّد/الخدمة)، وA الأول موقوفاً
update public.saas_sites set status='active', origin='https://shop-b1.example.org' where sub='shop-b1';
update public.saas_sites set status='suspended' where sub='shop-a2';
create table public.t_ids as select sub, id from public.saas_sites where sub is not null; grant select on public.t_ids to authenticated;
-- T3 العزل في القوائم
set role authenticated; select pg_temp.as_user('aaaaaaaa-0000-0000-0000-00000000000a','a@t.test');
insert into t_res select 'T3 A يرى متجريه فقط (2)', jsonb_array_length(r->'sites')=2 and r::text not like '%shop-b1%' and r::text not like '%ALYSSUM%', jsonb_array_length(r->'sites')::text from (select public.portal_workspace() r) q;
insert into t_res select 'T3b portal_workspace لا تُرجع origin/token/notes', r::text !~* 'origin|api_token|notes|https://', left(r::text,160) from (select public.portal_workspace() r) q;
insert into t_res select 'T3c portal_my_sites لا تُرجع origin لموقع غير جاهز', r::text !~* 'shop-b1', 'لا يظهر موقع B' from (select public.portal_my_sites() r) q;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-00000000000b','b@t.test');
insert into t_res select 'T3d B يرى متجره فقط (1)', jsonb_array_length(r->'sites')=1 and r::text !~ 'shop-a', r::text from (select public.portal_workspace() r) q;
-- T4 فتح اللوحة
insert into t_res select 'T4 B يفتح متجره الجاهز ويحصل على الأصل', (r->>'ok')::boolean and r->>'origin'='https://shop-b1.example.org', r::text from (select public.portal_site_open((select id from t_ids where sub='shop-b1')) r) q;
insert into t_res select 'T4b B يحاول فتح متجر A ⇒ not_found', (r->>'error')='not_found', r::text from (select public.portal_site_open((select id from t_ids where sub='shop-a1')) r) q;
insert into t_res select 'T4c معرّف غير موجود ⇒ not_found (نفس الرد، لا كشف وجود)', (r->>'error')='not_found', r::text from (select public.portal_site_open(gen_random_uuid()) r) q;
insert into t_res select 'T4d فتح متجر أليسوم (غير مرتبط بمالك) ⇒ not_found', (r->>'error')='not_found', r::text from (select public.portal_site_open('22222222-2222-2222-2222-222222222222') r) q;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-00000000000a','a@t.test');
insert into t_res select 'T4e A يفتح متجره الموقوف ⇒ suspended', (r->>'error')='suspended', r::text from (select public.portal_site_open((select id from t_ids where sub='shop-a2')) r) q;
insert into t_res select 'T4f A يفتح متجره قيد المراجعة ⇒ not_ready', (r->>'error')='not_ready', r::text from (select public.portal_site_open((select id from t_ids where sub='shop-a1')) r) q;
-- T5 الوصول المباشر للجداول
do $$ declare n int; begin select count(*) into n from public.saas_sites; insert into t_res values ('T5 A لا يقرأ saas_sites مباشرة (RLS)', n=0, n::text); end $$;
do $$ declare n int; begin select count(*) into n from public.saas_customers; insert into t_res values ('T5b A لا يقرأ saas_customers مباشرة', n=0, n::text); end $$;
do $$ declare n int; begin select count(*) into n from public.saas_tickets; insert into t_res values ('T5c A لا يقرأ saas_tickets مباشرة', n=0, n::text); end $$;
do $$ begin begin insert into public.saas_sites (name,status) values ('hack','active'); insert into t_res values ('T5d A يدرج موقعاً مباشرة',false,'نجح!'); exception when others then insert into t_res values ('T5d A لا يدرج في saas_sites مباشرة',true,sqlerrm); end; end $$;
do $$ declare n int; begin update public.saas_sites set status='active' where sub='shop-a1'; get diagnostics n=row_count; insert into t_res values ('T5e A لا يعدّل حالة موقعه مباشرة', n=0, n::text); end $$;
do $$ declare n int; begin update public.saas_customers set owner_uid='aaaaaaaa-0000-0000-0000-00000000000a' where name='Alyssum'; get diagnostics n=row_count; insert into t_res values ('T5f A لا يستولي على عميل أليسوم (owner_uid)', n=0, n::text); end $$;
-- T6 الدعم والتذاكر
insert into t_res select 'T6 A يفتح تذكرة دعم', (r->>'ok')::boolean, r::text from (select public.portal_open_ticket('support','مشكلة','تفاصيل',null) r) q;
create table public.t_tk (num bigint); 
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-00000000000b','b@t.test');
insert into t_res select 'T6b B لا يرى تذاكر A', jsonb_array_length(r->'tickets')=1 and r::text !~ 'مشكلة', jsonb_array_length(r->'tickets')::text from (select public.portal_my_tickets() r) q;
reset role;
create table public.t_tid as select id from public.saas_tickets where subject='مشكلة'; grant select on public.t_tid to authenticated;
set role authenticated; select pg_temp.as_user('bbbbbbbb-0000-0000-0000-00000000000b','b@t.test');
insert into t_res select 'T6c B يرد على تذكرة A ⇒ not_found', (r->>'error')='not_found', r::text from (select public.portal_ticket_reply((select id from t_tid limit 1),'اختراق') r) q;
insert into t_res select 'T6d B يربط تذكرة بموقع A ⇒ not_found', (r->>'error')='not_found', r::text from (select public.portal_open_ticket('support','x1','',(select id from t_ids where sub='shop-a1')) r) q;
insert into t_res select 'T6e B يلغي طلب A ⇒ not_found', (r->>'error')='not_found', r::text from (select public.portal_cancel_request((select id from t_ids where sub='shop-a1')) r) q;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-00000000000a','a@t.test');
insert into t_res select 'T6f A يلغي طلبه (requested)', (r->>'ok')::boolean, r::text from (select public.portal_cancel_request((select id from t_ids where sub='shop-a1')) r) q;
-- T7 حدود المعدل والسقوف
insert into t_res select 'T7 A يطلب ثالثاً', (r->>'ok')::boolean, r::text from (select public.portal_request_site('A3','shop-a3','ask','platform',null) r) q;
insert into t_res select 'T7b سقف الطلبات بالساعة (4 طلبات ⇒ rate_limited/too_many_open)', (r->>'error') in ('rate_limited','too_many_open'), r::text from (select public.portal_request_site('A4','shop-a4','ask','platform',null) r) q;
-- T8 دالة المزوّد
do $$ begin begin perform public.saas_admin_link_owner('11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-00000000000a'); insert into t_res values ('T8 مستخدم عادي يربط عميلاً',false,'نجح!'); exception when others then insert into t_res values ('T8 غير المزوّد لا يربط عميلاً',true,sqlerrm); end; end $$;
-- T9 المزوّد (المالك) يرى كل شيء كما كان
select pg_temp.as_user('00000000-0000-0000-0000-0000000000aa','owner@alyssum.test');
do $$ declare n int; begin select count(*) into n from public.saas_sites; insert into t_res values ('T9 المزوّد ما زال يرى كل المواقع (RLS كما هي)', n>=5, n::text); end $$;
reset role;
select '==RESULTS==';
select case when ok then 'PASS' else 'FAIL' end||' | '||n||' | '||left(info,90) from t_res order by 1 desc, 2;
select 'PASS='||count(*) filter (where ok)||' FAIL='||count(*) filter (where not ok) from t_res;
