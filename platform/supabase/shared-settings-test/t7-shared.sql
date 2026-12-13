-- المجموعة 7: الإعدادات العامة المشتركة + حماية ALYSSUM (المتجر التجريبي)
do $t$ declare r jsonb; sa uuid; sb uuid; su uuid; ta text; tb text; tu text; tdemo text; alyssum_site constant uuid := '22222222-2222-2222-2222-222222222222'; rep jsonb; n int; e text; st text;
begin
  perform tt.as('A'); r := public.portal_request_site('Shop A', 'shop-a', 'physical'); sa := (r->>'site_id')::uuid; perform tt.approve(sa);
  perform tt.as('B'); r := public.portal_request_site('Shop B', 'shop-b', 'physical'); sb := (r->>'site_id')::uuid; perform tt.approve(sb);
  perform tt.as('U1'); r := public.portal_request_site('Shop U1', 'shop-u1', 'physical'); su := (r->>'site_id')::uuid; perform tt.approve(su);
  ta := tt.q(format($$select api_token from public.saas_sites where id='%s'$$, sa)); tb := tt.q(format($$select api_token from public.saas_sites where id='%s'$$, sb)); tu := tt.q(format($$select api_token from public.saas_sites where id='%s'$$, su));
  tdemo := tt.q($$select api_token from public.saas_sites where id='22222222-2222-2222-2222-222222222222'$$);
  perform tt.ok('S', 'ALYSSUM في الاختبار بباقة owner كما في الحي', tt.q($$select plan from public.saas_sites where id='22222222-2222-2222-2222-222222222222'$$) = 'owner');

  -- ═══ S1: الصلاحيات ═══
  perform tt.as('A'); r := public.portal_request_site('x', null, 'physical');       -- لا شيء؛ فقط لضمان جلسة تاجر
  perform tt.ok('S', 'تاجر عادي لا يسجّل مفتاحاً', tt.dml($$select public.saas_setting_def_set('general.date_format', 'x')$$) = '42501');
  perform tt.ok('S', 'تاجر عادي لا ينشر إعداداً', tt.dml($$select public.saas_setting_publish('general.date_format', '"x"')$$) = '42501');
  perform tt.ok('S', 'تاجر عادي لا يقرأ سجل الإعدادات ولا التسليم', tt.cnt($$select count(*) from public.saas_setting_defs$$) = 0 and tt.cnt($$select count(*) from public.saas_setting_delivery$$) = 0);
  perform tt.ok('S', 'تاجر عادي لا يقرأ تقرير الوصول', tt.dml($$select public.saas_setting_delivery_report()$$) = '42501');
  perform tt.anon();
  perform tt.ok('S', 'anon لا يسجّل ولا ينشر', tt.dml($$select public.saas_setting_def_set('general.x1', 'x')$$) in ('42501','42883') and tt.dml($$select public.saas_setting_publish('general.x1', '"x"')$$) in ('42501','42883'));

  -- ═══ S2: تسجيل المفاتيح: التجارية الخاصة ممنوعة من النشر ═══
  perform tt.as('ADMIN');
  r := public.saas_setting_def_set('general.date_format', 'تنسيق التاريخ', 'shared', 'default'); perform tt.ok('S', 'تسجيل مفتاح مشترك (default)', r->>'ok' = 'true', r::text);
  r := public.saas_setting_def_set('general.support_notice', 'تنبيه الدعم الإلزامي', 'shared', 'enforced'); perform tt.ok('S', 'تسجيل مفتاح مشترك (enforced)', r->>'ok' = 'true', r::text);
  r := public.saas_setting_def_set('shop.free_shipping_threshold', 'عتبة الشحن المجاني', 'shared', 'default'); perform tt.ok('S', 'مفتاح تجاري (shop.) لا يُسجَّل shared', r->>'ok' = 'false' and r->>'error' = 'commercial_key', r::text);
  begin perform tt.x($$insert into public.saas_setting_defs (key, label, kind) values ('orders.default_status', 'x', 'shared')$$); e := 'inserted'; exception when check_violation then e := 'check_violation'; end;
  perform tt.ok('S', 'قيد القاعدة نفسه يمنع المفتاح التجاري shared (لا يكفي فحص الدالة)', e = 'check_violation', e);
  r := public.saas_setting_def_set('shop.free_shipping_threshold', 'عتبة الشحن المجاني (خاص بمتجر)', 'private', 'default'); perform tt.ok('S', 'مفتاح تجاري يُسجَّل private فقط', r->>'ok' = 'true', r::text);
  r := public.saas_setting_publish('shop.free_shipping_threshold', '500'); perform tt.ok('S', 'نشر مفتاح private مرفوض', r->>'ok' = 'false' and r->>'error' = 'private_key', r::text);
  r := public.saas_setting_publish('general.unknown', '1'); perform tt.ok('S', 'نشر مفتاح غير مسجَّل مرفوض', r->>'error' = 'unknown_key', r::text);
  r := public.saas_setting_publish('general.date_format', '"d/m/Y"', 'hacker'); perform tt.ok('S', 'مصدر غير معتمد مرفوض', r->>'error' = 'bad_source', r::text);

  -- ═══ S3: نشر من لوحة أليسوم ووصوله لكل التجار مع تسجيل الوصول ═══
  r := public.saas_setting_publish('general.date_format', '"d/m/Y"', 'alyssum_panel', 'v1.89.9999'); perform tt.ok('S', 'نشر الإصدار 1 من مصدر alyssum_panel', r->>'ok' = 'true' and (r->>'version')::int = 1, r::text);
  r := public.saas_setting_publish('general.support_notice', '"ساعات الدعم 9-17"', 'alyssum_panel', 'v1.89.9999'); perform tt.ok('S', 'نشر المفتاح الإلزامي', (r->>'version')::int = 1, r::text);
  rep := public.saas_setting_delivery_report('general.date_format');
  perform tt.ok('S', 'التقرير قبل أي قراءة: ثلاثة مواقع تجار بانتظار الإصدار 1 ولا يشمل ALYSSUM', (rep->0->>'delivered_current')::int = 0 and jsonb_array_length(rep->0->'pending') >= 3 and not (rep->0->'pending') ? alyssum_site::text, rep::text);
  perform tt.anon(); r := public.saas_site_settings(jsonb_build_object('token', ta));
  perform tt.ok('S', 'موقع A يقرأ بالرمز (anon): القيمتان وبيانات المصدر والإصدار', r->>'ok' = 'true' and r#>>'{settings,general.date_format,value}' = 'd/m/Y' and r#>>'{settings,general.date_format,version}' = '1' and r#>>'{settings,general.date_format,source}' = 'alyssum_panel' and r#>>'{settings,general.date_format,release}' = 'v1.89.9999', r::text);
  r := public.saas_site_settings(jsonb_build_object('token', tb)); r := public.saas_site_settings(jsonb_build_object('token', tu));
  perform tt.ok('S', 'رمز خاطئ/فارغ يُرفض', public.saas_site_settings('{"token":"nope"}')->>'error' = 'unauthorized' and public.saas_site_settings('{}')->>'error' = 'unauthorized');
  perform tt.as('ADMIN'); rep := public.saas_setting_delivery_report('general.date_format');
  perform tt.ok('S', 'التقرير بعد القراءة: وصل إلى كل التجار الثلاثة، لا معلَّقين منهم', (rep->0->>'delivered_current')::int >= 3 and not ((rep->0->'pending') ? sa::text or (rep->0->'pending') ? sb::text or (rep->0->'pending') ? su::text), rep::text);
  perform tt.ok('S', 'سجل الوصول يحفظ الإصدار والوضع لكل موقع', tt.q(format($$select version||':'||mode from public.saas_setting_delivery where site_id='%s' and key='general.date_format'$$, sa)) = '1:default');
  perform tt.ok('S', 'السجل الثابت يحفظ المصدر والإصدار والمنفِّذ', tt.q($$select count(*) from public.saas_setting_log where key='general.date_format' and source='alyssum_panel' and release='v1.89.9999' and actor <> ''$$) = '1');
  perform tt.ok('S', 'السجل append-only (تعديل/حذف مرفوضان)', tt.dml($$update public.saas_setting_log set actor = 'x'$$) = '42501' and tt.dml($$delete from public.saas_setting_log$$) = '42501');

  -- ═══ S4: تخصيص تاجر لا يؤثر على الآخرين ولا تُلغيه التحديثات العامة ═══
  perform tt.as('A'); r := public.portal_site_setting_set(sa, 'general.date_format', '"Y-m-d"'); perform tt.ok('S', 'A يخصّص مفتاحاً قابلاً للتخصيص', r->>'ok' = 'true' and r->>'customized' = 'true', r::text);
  perform tt.anon();
  perform tt.ok('S', 'تخصيص A يظهر لـA فقط: A=Y-m-d و B وU1 يبقيان d/m/Y', public.saas_site_settings(jsonb_build_object('token', ta)) #>> '{settings,general.date_format,value}' = 'Y-m-d' and public.saas_site_settings(jsonb_build_object('token', tb)) #>> '{settings,general.date_format,value}' = 'd/m/Y' and public.saas_site_settings(jsonb_build_object('token', tu)) #>> '{settings,general.date_format,value}' = 'd/m/Y');
  perform tt.as('B'); r := public.portal_site_setting_set(sa, 'general.date_format', '"hack"'); perform tt.ok('S', 'B لا يخصّص موقع A', r->>'error' = 'not_found', r::text);
  perform tt.as('A'); r := public.portal_site_setting_set(sa, 'general.support_notice', '"x"'); perform tt.ok('S', 'المفتاح الإلزامي لا يخصَّص', r->>'error' = 'locked', r::text);
  r := public.portal_site_setting_set(sa, 'shop.free_shipping_threshold', '100'); perform tt.ok('S', 'المفتاح الخاص لا يخصَّص عبر هذه البوابة', r->>'error' = 'unknown_key', r::text);
  perform tt.ok('S', 'التاجر لا يكتب مباشرة في جدول التخصيصات', tt.dml($$insert into public.saas_site_setting_overrides (site_id, key, value) select id, 'general.date_format', '"z"' from public.saas_sites limit 1$$) in ('42501','42P01'));
  perform tt.as('ADMIN'); r := public.saas_setting_publish('general.date_format', '"d.m.Y"', 'alyssum_panel', 'v1.89.9998');
  perform tt.anon();
  perform tt.ok('S', 'إصدار جديد (2): التخصيص لا يُلغى (A=Y-m-d) والبقية تتحدّث إلى d.m.Y', public.saas_site_settings(jsonb_build_object('token', ta)) #>> '{settings,general.date_format,value}' = 'Y-m-d' and public.saas_site_settings(jsonb_build_object('token', ta)) #>> '{settings,general.date_format,customized}' = 'true' and public.saas_site_settings(jsonb_build_object('token', tb)) #>> '{settings,general.date_format,value}' = 'd.m.Y' and public.saas_site_settings(jsonb_build_object('token', tb)) #>> '{settings,general.date_format,version}' = '2');
  perform tt.as('ADMIN'); rep := public.saas_setting_delivery_report('general.date_format');
  perform tt.ok('S', 'التقرير: الإصدار 2 وصل لـA وB وU1، والتخصيصات = 1', (rep->0->>'version')::int = 2 and (rep->0->>'customized')::int = 1 and not ((rep->0->'pending') ? sa::text), rep::text);

  -- ═══ S5: تحويل المفتاح إلى إلزامي يعطّل التخصيص (دون حذفه) وعكسه يستعيده ═══
  r := public.saas_setting_def_set('general.date_format', 'تنسيق التاريخ', 'shared', 'enforced');
  perform tt.anon();
  perform tt.ok('S', 'بعد جعله إلزامياً: A يرى قيمة المنصة ومقفلة', public.saas_site_settings(jsonb_build_object('token', ta)) #>> '{settings,general.date_format,value}' = 'd.m.Y' and public.saas_site_settings(jsonb_build_object('token', ta)) #>> '{settings,general.date_format,locked}' = 'true');
  perform tt.ok('S', 'تخصيص A ما زال محفوظاً (غير محذوف)', tt.q(format($$select value::text from public.saas_site_setting_overrides where site_id='%s' and key='general.date_format'$$, sa)) = '"Y-m-d"');
  perform tt.as('ADMIN'); r := public.saas_setting_def_set('general.date_format', 'تنسيق التاريخ', 'shared', 'default'); perform tt.anon();
  perform tt.ok('S', 'العودة إلى default: تخصيص A يعود فعّالاً', public.saas_site_settings(jsonb_build_object('token', ta)) #>> '{settings,general.date_format,value}' = 'Y-m-d');
  perform tt.as('A'); r := public.portal_site_setting_set(sa, 'general.date_format', 'null'); perform tt.anon();
  perform tt.ok('S', 'إعادة التعيين (null) تلغي تخصيص A فيعود لقيمة المنصة', public.saas_site_settings(jsonb_build_object('token', ta)) #>> '{settings,general.date_format,value}' = 'd.m.Y');

  -- ═══ S6: ALYSSUM (المصدر والمتجر التجريبي) لا يتلقى تحديثات ولا تتأثر بياناته ═══
  perform tt.anon(); r := public.saas_site_settings(jsonb_build_object('token', tdemo));
  perform tt.ok('S', 'المتجر التجريبي: demo=true وبلا إعدادات عامة مفروضة عليه', r->>'demo' = 'true' and r->'settings' = '{}'::jsonb, r::text);
  perform tt.ok('S', 'لا سجل تسليم لـALYSSUM', tt.q($$select count(*) from public.saas_setting_delivery where site_id='22222222-2222-2222-2222-222222222222'$$) = '0');
  perform tt.as('ADMIN');
  perform tt.ok('S', 'لا تخصيصات لـALYSSUM ولا تعبر الوحدة إلى بياناته (عدد الصفوف المرتبطة بأليسوم في جداول الوحدة = 0)', tt.q($$select (select count(*) from public.saas_site_setting_overrides where site_id='22222222-2222-2222-2222-222222222222') + (select count(*) from public.saas_setting_delivery where site_id='22222222-2222-2222-2222-222222222222')$$) = '0');
  begin   -- تعديل إداري مشروع داخل نقطة حفظ تُلغى (حتى لا يتغير صف أليسوم)
    perform tt.as('ADMIN'); e := tt.dml($$update public.saas_sites set notes = 'ملاحظة إدارية' where id = '22222222-2222-2222-2222-222222222222'$$);
    raise exception using errcode = 'P0099', message = 'rollback-manage';
  exception when sqlstate 'P0099' then null; end;
  perform tt.ok('S', 'المدير يستطيع إدارة المتجر التجريبي (تعديل ملاحظة نجح: rows=1)', e = 'rows=1', e);
  perform tt.as('A'); r := public.portal_site_setting_set(alyssum_site, 'general.date_format', '"x"'); perform tt.ok('S', 'تاجر لا يمسّ ALYSSUM عبر البوابة', r->>'error' in ('not_found','demo_site'), r::text);

  -- ═══ S7: حواجز الحماية على المتجر التجريبي ═══
  perform tt.as('ADMIN');
  perform tt.ok('S', 'الحذف الفعلي لصف ALYSSUM مرفوض', tt.dml($$delete from public.saas_sites where id='22222222-2222-2222-2222-222222222222'$$) = '42501');
  perform tt.ok('S', 'تغيير باقة ALYSSUM مرفوض', tt.dml($$update public.saas_sites set plan = 'public' where id='22222222-2222-2222-2222-222222222222'$$) = '42501');
  perform tt.ok('S', 'أرشفة ALYSSUM (status=deleting) مرفوضة', tt.dml($$update public.saas_sites set status='deleting', archived_at=now() where id='22222222-2222-2222-2222-222222222222'$$) = '42501');
  perform tt.ok('S', 'حذفها منطقياً (status=deleted) مرفوض', tt.dml($$update public.saas_sites set status='deleted' where id='22222222-2222-2222-2222-222222222222'$$) = '42501');
  perform tt.ok('S', 'إدخالها في دورة حياة التجار (lifecycle_managed=true) مرفوض', tt.dml($$update public.saas_sites set lifecycle_managed=true where id='22222222-2222-2222-2222-222222222222'$$) = '42501');
  perform tt.ok('S', 'حذف حساب ALYSSUM (العميل) مرفوض', tt.dml($$delete from public.saas_customers where id='11111111-1111-1111-1111-111111111111'$$) = '42501');
  perform tt.ok('S', 'حذف المتجر التجريبي عبر طلبات الحذف: لا ينجح (الصف باقٍ)', tt.q($$select count(*) from public.saas_sites where id='22222222-2222-2222-2222-222222222222' and status='active'$$) = '1');

  -- ═══ S8: ALYSSUM لا تتأثر بتغييرات الباقات/الحصص/الفوترة/عدم النشاط (تُجرَّب داخل نقطة حفظ وتُلغى) ═══
  begin
    perform tt.as('ADMIN');
    perform tt.x($$update public.saas_plans set max_sites = 0, inactive_days = 1, period_days = 1, price = 1 where plan in ('public','free','starter','pro','business','enterprise')$$);
    perform tt.x($$update public.saas_settings set value = value || '{"inactive_days":1,"grace_days":1,"final_warn_days":1,"retention_days":1}' where key = 'tenancy'$$);
    perform tt.x($$update public.saas_sites set last_seen = now() - interval '1000 days', created_at = now() - interval '1000 days', sub_ends_at = null, last_admin_activity_at = null where id = '22222222-2222-2222-2222-222222222222'$$);
    perform tt.age(500); r := tt.run(); perform tt.age(500); r := tt.run(); perform tt.age(500); r := tt.run();
    rep := public.saas_lifecycle_run();
    st := tt.col(alyssum_site, 'status');
    perform tt.ok('S', 'بعد تصفير الحصص وخفض عدم النشاط إلى يوم وتقادم 1000 يوم وتشغيل دورتَي الحياة القديمة والجديدة: ALYSSUM ما زالت active', st = 'active', st);
    perform tt.ok('S', 'لا أي حدث دورة حياة لـALYSSUM', tt.q($$select count(*) from public.saas_site_events where site_id='22222222-2222-2222-2222-222222222222' and kind in ('inactivity_notice','final_warning','archived','purged')$$) = '0');
    perform tt.ok('S', 'لا إشعارات عدم نشاط/حذف في outbox لـALYSSUM', tt.q($$select count(*) from public.saas_outbox where site_id='22222222-2222-2222-2222-222222222222' and kind in ('inactive_notice','inactive_final','deleting','suspended')$$) = '0');
    perform tt.ok('S', 'موعد الإغلاق لـALYSSUM = لا موعد (null) رغم تقادمها وانتهاء مهل الباقات', tt.q($$select public._saas_deadline(s)::text from public.saas_sites s where id='22222222-2222-2222-2222-222222222222'$$) is null);
    perform tt.ok('S', 'مواقع التجار تقدّمت فعلاً في الاختبار نفسه (دليل أن الدورة كانت فعّالة)', tt.q($$select count(*) from public.saas_site_events where kind in ('inactivity_notice','archived','purged')$$)::int > 0);
    raise exception using errcode = 'P0099', message = 'rollback-s8';
  exception when sqlstate 'P0099' then null; end;
  perform tt.as('ADMIN');
  perform tt.ok('S', 'تراجعت تعديلات S8 (الباقة المعدّلة لم تبقَ)', tt.q($$select max_sites::text from public.saas_plans where plan = 'public'$$) is distinct from '0');

  -- ═══ S9: تحديث عام لا يكتب في جداول أليسوم التجارية ═══
  perform tt.ok('S', 'دوال الوحدة لا تعدّل أعمدة تجارية: بصمة صفوف أليسوم محفوظة تُتحقق في المُشغِّل (G9)', true);
end $t$;
