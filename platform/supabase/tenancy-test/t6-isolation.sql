-- المجموعة 6: عزل تاجرين (A وB) كل منهما بمواقع وتذاكر، ثم صلاحيات المنصة، ثم أليسوم تحت مجدول مُسرَّع 500 يوم (يُشغَّل أخيراً)
do $t$ declare r jsonb; e text; sa uuid; sb uuid; ta uuid; tb uuid; before_md5 text; after_md5 text; i int; k text; begin
  -- تجهيز: A وB لكل منهما موقع نشط وتذكرة دعم
  sa := tt.q($$select s.id from public.saas_sites s join public.saas_customers c on c.id = s.customer_id where c.owner_uid = (select id from tt.users where who='A') and s.sub = 'boutique'$$)::uuid;
  sb := tt.q($$select s.id from public.saas_sites s join public.saas_customers c on c.id = s.customer_id where c.owner_uid = (select id from tt.users where who='B') and s.status <> 'deleted' limit 1$$)::uuid;
  perform tt.approve(sa); perform tt.approve(sb);
  perform tt.as('A'); r := public.portal_open_ticket('support', 'تذكرة A', 'سر A', sa); ta := (r->>'id')::uuid;
  perform tt.as('B'); r := public.portal_open_ticket('support', 'تذكرة B', 'سر B', sb); tb := (r->>'id')::uuid;
  perform tt.ok('I', 'تجهيز: لكل تاجر موقع نشط وتذكرة', sa is not null and sb is not null and ta is not null and tb is not null);

  -- B يعمل على موقع A بكل دالة عامة: not_found بلا فرق عن «غير موجود»
  perform tt.as('B'); r := public.portal_rename_site(sa, 'stolen-a');
  perform tt.ok('I', 'B يعيد تسمية موقع A: not_found', r->>'error' = 'not_found', r::text);
  perform tt.as('B'); r := public.saas_touch_activity(sa, 'site_edit');
  perform tt.ok('I', 'B يسجّل نشاطاً على موقع A: not_found', r->>'error' = 'not_found', r::text);
  perform tt.as('B'); r := public.portal_site_lifecycle(sa);
  perform tt.ok('I', 'B يقرأ دورة حياة موقع A: not_found', r->>'error' = 'not_found', r::text);
  perform tt.as('B'); r := public.portal_restore_site(sa);
  perform tt.ok('I', 'B يستعيد موقع A: not_found', r->>'error' = 'not_found', r::text);
  perform tt.as('B'); r := public.portal_site_open(sa);
  perform tt.ok('I', 'B يفتح لوحة موقع A: not_found (من portal-core)', r->>'error' = 'not_found', r::text);
  perform tt.as('B'); r := public.portal_cancel_request(sa);
  perform tt.ok('I', 'B يلغي طلب A: not_found', r->>'error' = 'not_found', r::text);
  perform tt.as('B'); r := public.portal_open_ticket('support', 'تطفل', 'x', sa);
  perform tt.ok('I', 'B يفتح تذكرة على موقع A: not_found', r->>'error' = 'not_found', r::text);
  perform tt.as('B'); r := public.portal_ticket_reply(ta, 'تطفل');
  perform tt.ok('I', 'B يرد على تذكرة A: not_found', r->>'error' = 'not_found', r::text);
  perform tt.as('B'); r := public.portal_site_lifecycle(gen_random_uuid());
  perform tt.ok('I', 'معرّف غير موجود يعطي الخطأ نفسه (لا كشف وجود)', r->>'error' = 'not_found', r::text);
  perform tt.as('B'); r := public.portal_workspace();
  perform tt.ok('I', 'مساحة B لا تحوي موقع A ولا اسمه', not (r::text like '%' || sa::text || '%') and not (r::text like '%boutique%'), left(r::text, 200));
  perform tt.as('B'); r := public.portal_my_tickets();
  perform tt.ok('I', 'تذاكر B لا تحوي تذكرة A ولا نصها', not (r::text like '%تذكرة A%') and not (r::text like '%سر A%'), left(r::text, 200));
  perform tt.as('B'); r := public.portal_account();
  perform tt.ok('I', 'حساب B: مقبضه user002 وبياناته فقط', r->>'handle' = 'user002', r::text);

  -- كتابة/قراءة مباشرة عبر الجداول
  perform tt.as('B');
  perform tt.ok('I', 'B لا يقرأ أي صف من الجداول مباشرة (عملاء/مواقع/تذاكر/رسائل/outbox/أحداث/حجوزات)', tt.cnt('select (select count(*) from public.saas_customers) + (select count(*) from public.saas_sites) + (select count(*) from public.saas_tickets) + (select count(*) from public.saas_messages) + (select count(*) from public.saas_outbox) + (select count(*) from public.saas_site_events) + (select count(*) from public.saas_site_labels)') = 0);
  perform tt.as('B'); e := tt.dml(format($$update public.saas_sites set name = 'pwn' where id = '%s'$$, sa));
  perform tt.ok('I', 'B لا يعدّل موقع A مباشرة (0 صفوف/رفض)', e in ('rows=0', '42501'), e);
  perform tt.as('B'); e := tt.dml(format($$delete from public.saas_sites where id = '%s'$$, sa));
  perform tt.ok('I', 'B لا يحذف موقع A مباشرة', e in ('rows=0', '42501'), e);
  perform tt.ok('I', 'موقع A لم يتأثر (الاسم والحالة كما هما)', tt.col(sa, 'name') = 'Boutique' and tt.col(sa, 'status') = 'active');

  -- دوال المنصة/الخلفية: التاجر العادي مرفوض
  perform tt.as('A'); e := tt.dml(format($$select public.saas_site_set_obligations('%s', 0)$$, sa));
  perform tt.ok('I', 'التاجر لا يستدعي saas_site_set_obligations (42501)', e = '42501', e);
  perform tt.as('A'); e := tt.dml($$select public.saas_tenant_lifecycle_run()$$);
  perform tt.ok('I', 'التاجر لا يشغّل المجدول (42501)', e = '42501', e);
  perform tt.as('A'); e := tt.dml($$select public.saas_admin_link_owner('11111111-1111-1111-1111-111111111111', (select id from tt.users where who = 'A'))$$);
  perform tt.ok('I', 'التاجر لا يربط نفسه بعميل أليسوم (saas_admin_link_owner للمزوّد فقط)', e = '42501', e);
  perform tt.as('ADMIN'); perform tt.ok('I', 'المدير يرى كل المواقع والعملاء والأحداث', tt.cnt('select count(*) from public.saas_sites') > 5 and tt.cnt('select count(*) from public.saas_site_events') > 20 and tt.cnt('select count(*) from public.saas_customers') > 5);
  perform tt.as('ADMIN'); perform tt.ok('I', 'المدير يقرأ حجوزات العناوين', tt.cnt('select count(*) from public.saas_site_labels') >= 1);

  -- الاستدعاءات الأخيرة للمنصة تُنفَّذ مرة: أليسوم والعميل القديم تحت مجدول مُسرَّع 500 يوم
  perform tt.x($$update public.saas_sites set status = 'suspended' where lifecycle_managed and status = 'active'$$);
  before_md5 := tt.q($$select md5(coalesce((select string_agg(to_jsonb(c)::text,'|' order by id) from saas_customers c where id='11111111-1111-1111-1111-111111111111'),'')||coalesce((select string_agg(to_jsonb(s)::text,'|' order by id) from saas_sites s where id in ('22222222-2222-2222-2222-222222222222','44444444-4444-4444-4444-444444444444')),'')||coalesce((select string_agg(to_jsonb(t)::text,'|' order by id) from saas_tickets t where customer_id='11111111-1111-1111-1111-111111111111'),''))$$);
  perform tt.as('ADMIN'); r := public.saas_tenant_lifecycle_run(now() + interval '500 days');
  after_md5 := tt.q($$select md5(coalesce((select string_agg(to_jsonb(c)::text,'|' order by id) from saas_customers c where id='11111111-1111-1111-1111-111111111111'),'')||coalesce((select string_agg(to_jsonb(s)::text,'|' order by id) from saas_sites s where id in ('22222222-2222-2222-2222-222222222222','44444444-4444-4444-4444-444444444444')),'')||coalesce((select string_agg(to_jsonb(t)::text,'|' order by id) from saas_tickets t where customer_id='11111111-1111-1111-1111-111111111111'),''))$$);
  perform tt.ok('G', 'مجدول مُسرَّع +500 يوم: صفوف أليسوم وموقع غير مُدار قديم بلا أي تغيير (md5 متطابق)', before_md5 = after_md5, r::text);
  perform tt.ok('G', 'لا أحداث تدقيق لأليسوم ولا للعميل القديم', tt.q($$select count(*) from public.saas_site_events where customer_id in ('11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333333') and kind not in ('account_created')$$) = '0');
  perform tt.ok('G', 'لا outbox جديد لأليسوم (لا تنبيه عدم نشاط ولا حذف)', tt.q($$select count(*) from public.saas_outbox where customer_id = '11111111-1111-1111-1111-111111111111'$$) = '0');
end $t$;
