-- بيانات اصطناعية فقط (لا علاقة لها بأي قاعدة حية) لاختبار legacy-sites-kind-inventory.sql. تُحمَّل بصلاحية المالك على PostgreSQL محلي مؤقت.
-- كل موقع له معرّف ثابت f0000000-0000-0000-0000-0000000000NN والفئة المتوقعة في check-legacy-inventory.py (EXPECT).
insert into auth.users (id, email, email_confirmed_at) values ('aaaaaaaa-0000-0000-0000-000000000001', 'portal-user@t.test', now());
insert into public.saas_customers (id, name, status) values
  ('c1000000-0000-0000-0000-000000000001', 'Cust One', 'active'), ('c2000000-0000-0000-0000-000000000002', 'Cust Two', 'active');
create or replace function pg_temp.mk_site(n int, p_name text, p_status text default 'requested', p_cust text default 'c1000000-0000-0000-0000-000000000001', p_plan text default null, p_origin text default null, p_mode text default 'platform') returns void language plpgsql as $$
begin
  insert into public.saas_sites (id, customer_id, name, status, plan, origin, domain_mode, created_at)
  values (('f0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, nullif(p_cust, '')::uuid, p_name, p_status, p_plan, p_origin, p_mode, '2026-01-01'::timestamptz + n * interval '1 day');
end $$;
-- تذكرة: p_pay = JSON كاملة للحمولة؛ p_age = ترتيب زمني (أكبر = أحدث)
create or replace function pg_temp.mk_tk(n int, p_pay jsonb, p_status text default 'new', p_age int default 1, p_cust text default 'c1000000-0000-0000-0000-000000000001', p_kind text default 'site_create', p_origin text default null, p_opened uuid default null, p_subject text default 'طلب موقع جديد') returns void language plpgsql as $$
begin
  insert into public.saas_tickets (kind, status, subject, payload, site_id, customer_id, origin, opened_by, created_at)
  values (p_kind, p_status, p_subject, p_pay, case when n > 0 then ('f0000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid end, nullif(p_cust, '')::uuid, p_origin, p_opened, '2026-02-01'::timestamptz + p_age * interval '1 hour');
end $$;
select pg_temp.mk_site(g, 'OK-' || g) from generate_series(1, 5) g;                       -- 01..05 OK
select pg_temp.mk_tk(1, '{"new":{"kind":"web","source":"portal"}}', 'new', 1, 'c1000000-0000-0000-0000-000000000001', 'site_create', null, 'aaaaaaaa-0000-0000-0000-000000000001');  -- 01 web (بوابة)
select pg_temp.mk_tk(2, '{"new":{"kind":"physical"}}');                                    -- 02 physical
select pg_temp.mk_tk(3, '{"new":{"kind":"digital"}}');                                     -- 03 digital
select pg_temp.mk_tk(4, '{"new":{"kind":"ask"}}');                                         -- 04 ask
select pg_temp.mk_tk(5, '{"new":{"kind":"web"}}', 'new', 1); select pg_temp.mk_tk(5, '{"new":{"kind":"web"}}', 'resolved', 2);   -- 05 تذكرتان متفقتان ⇒ OK
select pg_temp.mk_site(6, 'OK-older-invalid'); select pg_temp.mk_tk(6, '{"new":{"name":"x"}}', 'new', 1); select pg_temp.mk_tk(6, '{"new":{"kind":"web"}}', 'new', 2);     -- 06 الأقدم بلا نوع يُهمَل ⇒ OK
select pg_temp.mk_site(7, 'OK-older-rejected'); select pg_temp.mk_tk(7, '{"new":{"kind":"physical"}}', 'rejected', 1); select pg_temp.mk_tk(7, '{"new":{"kind":"web"}}', 'new', 2);  -- 07 الأقدم المرفوضة بنوع آخر ⇒ OK
select pg_temp.mk_site(8, 'OK-older-bad-string'); select pg_temp.mk_tk(8, '{"new":{"kind":"shop"}}', 'new', 1); select pg_temp.mk_tk(8, '{"new":{"kind":"digital"}}', 'new', 2);   -- 08 الأقدم بنوع غير صالح يُهمَل ⇒ OK
-- K1: صالح بعد lower+trim فقط
select pg_temp.mk_site(10, 'K1-a'); select pg_temp.mk_tk(10, '{"new":{"kind":"Web "}}');
select pg_temp.mk_site(11, 'K1-b'); select pg_temp.mk_tk(11, '{"new":{"kind":"PHYSICAL"}}');
-- K2: تذكرة واحدة بنوع غير موثَّق
select pg_temp.mk_site(20, 'K2-absent', 'requested'); select pg_temp.mk_tk(20, '{"new":{"name":"x","sub":"y"}}', 'new', 1, 'c1000000-0000-0000-0000-000000000001', 'site_create', 'https://store-a.example');
select pg_temp.mk_site(21, 'K2-invalid-shop'); select pg_temp.mk_tk(21, '{"new":{"kind":"shop"}}');
select pg_temp.mk_site(22, 'K2-null'); select pg_temp.mk_tk(22, '{"new":{"kind":null}}');
select pg_temp.mk_site(23, 'K2-number'); select pg_temp.mk_tk(23, '{"new":{"kind":5}}');
select pg_temp.mk_site(24, 'K2-array'); select pg_temp.mk_tk(24, '{"new":{"kind":["web"]}}');
select pg_temp.mk_site(25, 'K2-no-new'); select pg_temp.mk_tk(25, '{}');
select pg_temp.mk_site(26, 'K2-new-string'); select pg_temp.mk_tk(26, '{"new":"web"}');
select pg_temp.mk_site(27, 'K2-payload-scalar'); select pg_temp.mk_tk(27, '"web"');
select pg_temp.mk_site(28, 'K2-customer-mismatch'); select pg_temp.mk_tk(28, '{"new":{"kind":"web"}}', 'new', 1, 'c2000000-0000-0000-0000-000000000002');
select pg_temp.mk_site(29, 'K2-empty-string'); select pg_temp.mk_tk(29, '{"new":{"kind":""}}');
select pg_temp.mk_site(30, 'K2-suspended-absent', 'suspended'); select pg_temp.mk_tk(30, '{"new":{"name":"z"}}');
select pg_temp.mk_site(31, 'K2-trap-subject'); select pg_temp.mk_tk(31, '{"new":{"name":"web"}}', 'new', 1, 'c1000000-0000-0000-0000-000000000001', 'site_create', null, null, 'موقع web فقط بلا تجارة physical digital');   -- الموضوع يذكر النوع لكن الحمولة لا
-- K3: متعدد/متعارض
select pg_temp.mk_site(40, 'K3-conflict'); select pg_temp.mk_tk(40, '{"new":{"kind":"web"}}', 'new', 1); select pg_temp.mk_tk(40, '{"new":{"kind":"physical"}}', 'new', 2);
select pg_temp.mk_site(41, 'K3-newest-missing'); select pg_temp.mk_tk(41, '{"new":{"kind":"web"}}', 'new', 1); select pg_temp.mk_tk(41, '{"new":{"name":"x"}}', 'new', 2);
select pg_temp.mk_site(42, 'K3-both-missing'); select pg_temp.mk_tk(42, '{"new":{"name":"a"}}', 'new', 1); select pg_temp.mk_tk(42, '{"new":{"name":"b"}}', 'new', 2);
select pg_temp.mk_site(43, 'K3-multi-customer-mismatch'); select pg_temp.mk_tk(43, '{"new":{"kind":"web"}}', 'new', 1); select pg_temp.mk_tk(43, '{"new":{"kind":"web"}}', 'new', 2, 'c2000000-0000-0000-0000-000000000002');
select pg_temp.mk_site(44, 'K2-rejected-ticket-customer-mismatch'); select pg_temp.mk_tk(44, '{"new":{"kind":"web"}}', 'new', 2); select pg_temp.mk_tk(44, '{"new":{"kind":"web"}}', 'rejected', 1, 'c2000000-0000-0000-0000-000000000002');   -- المحلّل يفحص العميل على كل التذاكر حتى المرفوضة
select pg_temp.mk_site(45, 'K3-newest-normalizable'); select pg_temp.mk_tk(45, '{"new":{"kind":"web"}}', 'new', 1); select pg_temp.mk_tk(45, '{"new":{"kind":"WEB"}}', 'new', 2);
-- K4: لا تذكرة كافية
select pg_temp.mk_site(50, 'K4-none-autoreg', 'active', 'c1000000-0000-0000-0000-000000000001', null, 'https://auto.example', 'own');
select pg_temp.mk_site(51, 'K4-only-rejected'); select pg_temp.mk_tk(51, '{"new":{"kind":"web"}}', 'rejected', 1);
select pg_temp.mk_site(52, 'K4-support-only'); select pg_temp.mk_tk(52, '{}', 'new', 1, 'c1000000-0000-0000-0000-000000000001', 'support');
select pg_temp.mk_site(53, 'web digital physical ask shop tpl-web store', 'requested');            -- فخ الاسم: لا قرينة نوع إلا الاسم ⇒ K4
select pg_temp.mk_site(54, 'متجر إلكتروني للأحذية', 'active', '', null, null, 'platform');          -- بلا عميل
select pg_temp.mk_site(55, 'K4-suspended-valid-none', 'suspended');
-- محذوف
select pg_temp.mk_site(60, 'X-deleted-valid', 'deleted'); select pg_temp.mk_tk(60, '{"new":{"kind":"web"}}');
select pg_temp.mk_site(61, 'X-deleted-none', 'deleted');
-- OK لكن بحالة تحجب النشر
select pg_temp.mk_site(62, 'OK-suspended', 'suspended'); select pg_temp.mk_tk(62, '{"new":{"kind":"physical"}}');
select pg_temp.mk_site(63, 'OK-deleting', 'deleting'); select pg_temp.mk_tk(63, '{"new":{"kind":"ask"}}');
-- تذكرة يتيمة بلا موقع (يجب أن يلتقطها D3 ولا تؤثر في أي موقع)
select pg_temp.mk_tk(0, '{"new":{"kind":"web"}}');
-- موقع المالك/العرض (أليسوم المحلي f0..: plan=owner) بلا تذكرة ⇒ K4 + protected
select pg_temp.mk_site(70, 'owner-demo-fixture', 'active', 'c1000000-0000-0000-0000-000000000001', 'owner', 'https://owner-demo.example', 'own');
-- أكثر من 20 تذكرة لموقع: المحلّل (limit=20) والحصر يقرآن أحدث 20 فقط؛ الأقدم physical خارج النافذة فلا يعارض ⇒ OK (يطابق المحلّل حرفياً)
select pg_temp.mk_site(80, 'OK-over-20-oldest-ignored'); select pg_temp.mk_tk(80, '{"new":{"kind":"physical"}}', 'new', 0);
select pg_temp.mk_tk(80, '{"new":{"kind":"web"}}', 'new', g) from generate_series(1, 21) g;
-- أسماء مكرَّرة لعميل واحد (D6 للمراجعة البشرية فقط)
select pg_temp.mk_site(90, 'Dup Name'); select pg_temp.mk_site(91, 'dup name ');
