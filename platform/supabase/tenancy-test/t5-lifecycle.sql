-- المجموعة 5: سياسة عدم النشاط 30 + 14 (تواريخ مُحاكاة بإرجاع الأزمنة المخزَّنة، لا انتظار حقيقي)
-- U10: الخط الزمني الكامل حتى الحذف المنطقي · U11: الاستعادة · U12: إلغاء بالنشاط وعدم احتساب الزيارات · U13: الالتزامات · U14: تأخر المجدول
do $t$ declare r jsonb; e text; s10 uuid; s11 uuid; s12 uuid; s13 uuid; s14 uuid; h10 text; c10 uuid; gap interval; n int; begin
  -- عزل الاختبار: مواقع المجموعات السابقة النشطة تُجمَّد (suspended) كي تعني عدّادات المجدول مواقع هذه المجموعة فقط
  perform tt.x($$update public.saas_sites set status = 'suspended' where lifecycle_managed and status = 'active'$$);
  -- ═══ U10: الخط الزمني ═══
  perform tt.as('U10'); r := public.portal_request_site('زمن', 'life-10', 'physical'); s10 := (r->>'site_id')::uuid; perform tt.approve(s10);
  perform tt.as('U10'); h10 := public.portal_account()->>'handle'; c10 := tt.q($$select id from public.saas_customers where owner_uid = (select id from tt.users where who='U10')$$)::uuid;
  perform tt.age(29); r := tt.run();
  perform tt.ok('L', 'اليوم 29: لا تنبيه', (r->>'noticed')::int = 0 and tt.state(s10) = 'active', r::text);
  perform tt.age(1); r := tt.run();
  perform tt.ok('L', 'اليوم 30: تنبيه عدم النشاط، والموقع يبقى active', (r->>'noticed')::int = 1 and tt.state(s10) = 'inactive_notice' and tt.col(s10, 'status') = 'active', r::text);
  perform tt.ok('L', 'outbox: تنبيه واحد (email) لهذا الموقع', tt.q(format($$select count(*) from public.saas_outbox where site_id='%s' and kind='inactive_notice'$$, s10)) = '1');
  perform tt.ok('L', 'حدث inactivity_notice مسجَّل', tt.q(format($$select count(*) from public.saas_site_events where site_id='%s' and kind='inactivity_notice'$$, s10)) = '1');
  perform tt.ok('L', 'تاريخ الأهلية = بعد 14 يوماً من التنبيه', tt.q(format($$select (delete_eligible_at - inactivity_notice_at = interval '14 days')::text from public.saas_sites where id='%s'$$, s10)) = 'true');
  perform tt.as('U10'); r := public.portal_site_lifecycle(s10);
  perform tt.ok('L', 'المالك يرى حالته وتاريخ الأهلية من portal_site_lifecycle', r->>'state' = 'inactive_notice' and r->>'delete_eligible_at' is not null, r::text);
  r := tt.run();
  perform tt.ok('L', 'إعادة التشغيل فوراً: لا تكرار (idempotent) لا في الأحداث ولا في outbox', (r->>'noticed')::int = 0 and tt.q(format($$select count(*) from public.saas_outbox where site_id='%s' and kind='inactive_notice'$$, s10)) = '1' and tt.q(format($$select count(*) from public.saas_site_events where site_id='%s' and kind='inactivity_notice'$$, s10)) = '1', r::text);
  perform tt.age(10); r := tt.run();
  perform tt.ok('L', 'اليوم 40: لا تنبيه أخير بعد', (r->>'final_warned')::int = 0 and tt.state(s10) = 'inactive_notice', r::text);
  perform tt.age(1); r := tt.run();
  perform tt.ok('L', 'اليوم 41: التنبيه الأخير قبل الأرشفة بثلاثة أيام', (r->>'final_warned')::int = 1 and tt.state(s10) = 'final_warning' and tt.q(format($$select count(*) from public.saas_outbox where site_id='%s' and kind='inactive_final'$$, s10)) = '1', r::text);
  r := tt.run();
  perform tt.ok('L', 'إعادة التشغيل: لا تنبيه أخير مكرر', (r->>'final_warned')::int = 0 and tt.q(format($$select count(*) from public.saas_outbox where site_id='%s' and kind='inactive_final'$$, s10)) = '1', r::text);
  perform tt.age(2); r := tt.run();
  perform tt.ok('L', 'اليوم 43: لا أرشفة بعد', (r->>'archived')::int = 0 and tt.col(s10, 'status') = 'active', r::text);
  perform tt.age(1); r := tt.run();
  perform tt.ok('L', 'اليوم 44: أرشفة (status=deleting، archived_at، سبب inactive)', (r->>'archived')::int = 1 and tt.state(s10) = 'archived' and tt.col(s10, 'status') = 'deleting' and tt.col(s10, 'closed_reason') = 'inactive', r::text);
  perform tt.ok('L', 'مهلة الاسترجاع 30 يوماً (deletion_at)', tt.q(format($$select (deletion_at between now() + interval '29 days' and now() + interval '31 days')::text from public.saas_sites where id='%s'$$, s10)) = 'true');
  perform tt.ok('L', 'إشعار الأرشفة «deleting» أُرسل عبر الزناد القائم', tt.q(format($$select count(*) from public.saas_outbox where site_id='%s' and kind='deleting'$$, s10)) = '1');
  select e2.created_at - e1.created_at into gap from public.saas_site_events e1, public.saas_site_events e2 where e1.site_id = s10 and e2.site_id = s10 and e1.kind = 'final_warning' and e2.kind = 'archived';
  perform tt.ok('L', 'لا أرشفة قبل التنبيه الأخير بثلاثة أيام على الأقل', gap >= interval '3 days', gap::text);
  perform tt.ok('L', 'الحساب والمقبض والنطاق الافتراضي سليمة بعد الأرشفة', tt.q(format($$select (handle = '%s' and tenant_managed)::text from public.saas_customers where id='%s'$$, h10, c10)) = 'true');
  perform tt.as('U10'); r := public.saas_touch_activity(s10, 'site_edit');
  perform tt.ok('L', 'موقع مؤرشف: لا نشاط يُسجَّل (archived) — الاستعادة صريحة فقط', r->>'error' = 'archived', r::text);
  perform tt.age(29); r := tt.run();
  perform tt.ok('L', 'بعد 29 يوماً من الأرشفة: لا حذف نهائي بعد', (r->>'purged')::int = 0 and tt.col(s10, 'status') = 'deleting', r::text);
  perform tt.age(1.5); r := tt.run();
  perform tt.ok('L', 'بعد انتهاء المهلة: حذف منطقي (status=deleted)', (r->>'purged')::int = 1 and tt.col(s10, 'status') = 'deleted', r::text);
  perform tt.ok('L', 'العنوان life-10 محجوز بعد الحذف (reason=purged)', tt.q($$select reason from public.saas_site_labels where label = 'life-10'$$) = 'purged');
  perform tt.ok('L', 'إشعار «deleted» أُرسل', tt.q(format($$select count(*) from public.saas_outbox where site_id='%s' and kind='deleted'$$, s10)) = '1');
  perform tt.ok('L', 'الحساب باقٍ بعد حذف موقعه الوحيد: عميل + مقبض + تذاكره + سجلاته', tt.q(format($$select (handle = '%s')::text from public.saas_customers where id='%s'$$, h10, c10)) = 'true' and tt.q(format($$select count(*) from public.saas_tickets where customer_id='%s'$$, c10)) = '1' and tt.q(format($$select count(*) from public.saas_site_events where customer_id='%s'$$, c10)) >= '6');
  perform tt.as('U11'); r := public.portal_request_site('Sniper', 'life-10', 'physical');
  perform tt.ok('L', 'تاجر آخر لا يستولي على العنوان المحذوف خلال مدة الحجز', r->>'error' = 'address_taken', r::text);
  perform tt.as('U10'); r := public.portal_account();
  perform tt.ok('L', 'U10 يرى حسابه سليماً: المقبض نفسه والمستعمل 0 (المحذوف لا يُحتسب)', r->>'handle' = h10 and (r->>'used')::int = 0, r::text);
  perform tt.as('U10'); r := public.portal_request_site('زمن جديد', 'life-10', 'physical');
  perform tt.ok('L', 'مالك العنوان القديم يستطيع أخذه من جديد', (r->>'ok')::boolean, r::text);

  -- ═══ U11: الاستعادة ═══
  perform tt.as('U11'); r := public.portal_request_site('Restore', 'life-11', 'physical'); s11 := (r->>'site_id')::uuid; perform tt.approve(s11);
  perform tt.age(30); perform tt.run(); perform tt.age(11.1); perform tt.run(); perform tt.age(3); r := tt.run();
  perform tt.ok('L', 'U11 وصل للأرشفة بعد 44 يوماً', tt.state(s11) = 'archived', r::text);
  perform tt.as('B'); r := public.portal_restore_site(s11);
  perform tt.ok('L', 'تاجر آخر لا يستعيد موقع غيره (not_found)', r->>'error' = 'not_found', r::text);
  perform tt.as('U11'); r := public.portal_restore_site(s11);
  perform tt.ok('L', 'المالك يستعيد: active وتُمسح حقول الدورة وdeletion_at', (r->>'ok')::boolean and tt.col(s11, 'status') = 'active' and tt.col(s11, 'archived_at') is null and tt.col(s11, 'inactivity_notice_at') is null and tt.col(s11, 'deletion_at') is null and tt.col(s11, 'closed_reason') is null, r::text);
  perform tt.ok('L', 'حدث restored مسجَّل', tt.q(format($$select count(*) from public.saas_site_events where site_id='%s' and kind='restored'$$, s11)) = '1');
  r := tt.run();
  perform tt.ok('L', 'بعد الاستعادة: لا تنبيه فوري (بدأ عدّ جديد)', tt.state(s11) = 'active' and tt.col(s11, 'inactivity_notice_at') is null, r::text);
  perform tt.as('U11'); r := public.portal_restore_site(s11);
  perform tt.ok('L', 'استعادة موقع غير مؤرشف: not_archived', r->>'error' = 'not_archived', r::text);

  -- ═══ U12: إلغاء بالنشاط وعدم احتساب الزيارات ═══
  perform tt.as('U12'); r := public.portal_request_site('Activity', 'life-12', 'physical'); s12 := (r->>'site_id')::uuid; perform tt.approve(s12);
  perform tt.age(30); r := tt.run();
  perform tt.ok('L', 'U12: تنبيه عدم النشاط', tt.state(s12) = 'inactive_notice', r::text);
  perform tt.x(format($$update public.saas_sites set last_seen = now() where id = '%s'$$, s12));
  perform tt.age(2); r := tt.run();
  perform tt.ok('L', 'زيارة/نبضة عامة (last_seen) لا تلغي التنبيه ولا تعيد العدّ', tt.state(s12) = 'inactive_notice' and tt.col(s12, 'inactivity_notice_at') is not null, r::text);
  perform tt.as('U12'); r := public.saas_touch_activity(s12, 'visit');
  perform tt.ok('L', 'نوع visit لا يُلغي التنبيه (مرفوض)', r->>'error' = 'not_qualifying' and tt.state(s12) = 'inactive_notice', r::text);
  perform tt.as('U12'); r := public.saas_touch_activity(s12, 'site_edit');
  perform tt.ok('L', 'تعديل الموقع من المالك يلغي التنبيه تلقائياً', (r->>'cancelled')::boolean and tt.state(s12) = 'active' and tt.col(s12, 'delete_eligible_at') is null and tt.col(s12, 'final_warning_at') is null, r::text);
  perform tt.ok('L', 'حدث deletion_cancelled مسجَّل', tt.q(format($$select count(*) from public.saas_site_events where site_id='%s' and kind='deletion_cancelled'$$, s12)) = '1');
  r := tt.run();
  perform tt.ok('L', 'الإلغاء ثابت: التشغيل التالي لا يعيد التنبيه', (r->>'noticed')::int = 0 and tt.state(s12) = 'active', r::text);
  perform tt.age(29); r := tt.run();
  perform tt.ok('L', 'بعد 29 يوماً من النشاط: لا تنبيه', tt.state(s12) = 'active', r::text);
  perform tt.age(2); r := tt.run();
  perform tt.ok('L', 'بعد 31 يوماً من آخر نشاط: تنبيه جديد', tt.state(s12) = 'inactive_notice', r::text);
  perform tt.as('U12'); r := public.saas_touch_activity(s12, 'settings_edit');
  perform tt.ok('L', 'التنبيه يُلغى حتى لو كان آخر نشاط قبل ثانية (لا يخضع للتخفيف)', (r->>'cancelled')::boolean, r::text);

  -- ═══ U13: الالتزامات المعلّقة تمنع الحذف ═══
  perform tt.as('U13'); r := public.portal_request_site('Blocked', 'life-13', 'physical'); s13 := (r->>'site_id')::uuid; perform tt.approve(s13);
  perform tt.as('U13'); e := tt.dml(format($$select public.saas_site_set_obligations('%s', 2)$$, s13));
  perform tt.ok('L', 'المالك لا يكتب عدّاد الالتزامات (42501)', e = '42501', e);
  perform tt.as('SVC', 'service_role'); r := public.saas_site_set_obligations(s13, 2);
  perform tt.ok('L', 'الخلفية بدور الخدمة تضبط الالتزامات', (r->>'ok')::boolean and tt.col(s13, 'open_obligations') = '2', r::text);
  perform tt.as('SVC', 'service_role'); r := public.saas_site_set_obligations(s13, -1);
  perform tt.ok('L', 'قيمة سالبة مرفوضة', r->>'error' = 'bad_count', r::text);
  perform tt.as('SVC', 'service_role'); r := public.saas_site_set_obligations(gen_random_uuid(), 1);
  perform tt.ok('L', 'موقع غير موجود: not_found', r->>'error' = 'not_found', r::text);
  perform tt.age(30); perform tt.run(); perform tt.age(11.1); perform tt.run(); perform tt.age(3); r := tt.run();
  perform tt.ok('L', 'اليوم 44 مع التزامات: لا أرشفة، حدث deletion_blocked مرة واحدة', tt.col(s13, 'status') = 'active' and tt.state(s13) = 'deletion_blocked' and tt.q(format($$select count(*) from public.saas_site_events where site_id='%s' and kind='deletion_blocked'$$, s13)) = '1', r::text);
  r := tt.run();
  perform tt.ok('L', 'إعادة التشغيل: لا يتكرر حدث الحجب', tt.q(format($$select count(*) from public.saas_site_events where site_id='%s' and kind='deletion_blocked'$$, s13)) = '1', r::text);
  perform tt.as('ADMIN'); r := public.saas_site_set_obligations(s13, 0);
  perform tt.ok('L', 'المدير يصفّر الالتزامات', (r->>'ok')::boolean, r::text);
  r := tt.run();
  perform tt.ok('L', 'بعد زوال الالتزامات: تُؤرشف في التشغيل التالي', tt.state(s13) = 'archived', r::text);
  perform tt.as('SVC', 'service_role'); perform public.saas_site_set_obligations(s13, 1);
  perform tt.age(31); r := tt.run();
  perform tt.ok('L', 'موقع مؤرشف عليه التزامات لا يُحذف نهائياً (purge_blocked)', tt.col(s13, 'status') = 'deleting' and tt.q(format($$select count(*) from public.saas_site_events where site_id='%s' and kind='purge_blocked'$$, s13)) = '1', r::text);
  perform tt.as('SVC', 'service_role'); perform public.saas_site_set_obligations(s13, 0);
  r := tt.run();
  perform tt.ok('L', 'بعد زوالها يُحذف منطقياً', tt.col(s13, 'status') = 'deleted', r::text);

  -- ═══ U14: تأخر المجدول (لا حذف دون تنبيه أخير بثلاثة أيام) ═══
  perform tt.as('U14'); r := public.portal_request_site('Late', 'life-14', 'physical'); s14 := (r->>'site_id')::uuid; perform tt.approve(s14);
  perform tt.age(60); r := tt.run();
  perform tt.ok('L', 'تشغيل أول بعد 60 يوماً: تنبيه فقط، لا أرشفة فورية رغم قِدم الموقع', (r->>'noticed')::int = 1 and (r->>'archived')::int = 0 and tt.state(s14) = 'inactive_notice', r::text);
  perform tt.age(20); r := tt.run();
  perform tt.ok('L', 'تأخر المجدول حتى بعد الأهلية: تنبيه أخير مؤجَّل ولا أرشفة', (r->>'final_warned')::int = 1 and (r->>'archived')::int = 0 and tt.col(s14, 'status') = 'active', r::text);
  perform tt.ok('L', 'الأهلية رُحِّلت إلى الآن + 3 أيام وحدث final_warning بعلامة postponed', tt.q(format($$select (delete_eligible_at between now() + interval '2 days 23 hours' and now() + interval '3 days 1 hour')::text from public.saas_sites where id='%s'$$, s14)) = 'true' and tt.q(format($$select (detail->>'postponed')::boolean::text from public.saas_site_events where site_id='%s' and kind='final_warning'$$, s14)) = 'true');
  perform tt.age(2.9); r := tt.run();
  perform tt.ok('L', 'قبل انقضاء الأيام الثلاثة: لا أرشفة', (r->>'archived')::int = 0, r::text);
  perform tt.age(0.2); r := tt.run();
  perform tt.ok('L', 'بعد الأيام الثلاثة: أرشفة', (r->>'archived')::int = 1 and tt.state(s14) = 'archived', r::text);

  -- ═══ الاستثناءات وحدود الاستدعاء ═══
  perform tt.as('U10'); e := tt.dml('select public.saas_tenant_lifecycle_run()');
  perform tt.ok('L', 'تاجر عادي لا يشغّل المجدول (42501)', e = '42501', e);
  perform tt.anon(); e := tt.dml('select public.saas_tenant_lifecycle_run()');
  perform tt.ok('L', 'anon لا يشغّل المجدول', e = '42501', e);
  perform tt.as('SVC', 'service_role'); r := public.saas_tenant_lifecycle_run();
  perform tt.ok('L', 'دور الخدمة يشغّل المجدول', r ? 'noticed', r::text);
  perform tt.as('ADMIN'); r := public.saas_tenant_lifecycle_run(now());
  perform tt.ok('L', 'المدير يشغّل المجدول', r ? 'noticed', r::text);

  -- مواقع غير خاضعة: requested/suspended لا تُنبَّه مهما قدمت
  perform tt.as('U16'); r := public.portal_request_site('Pending', 'life-16', 'physical');
  perform tt.as('U17'); r := public.portal_request_site('Susp', 'life-17', 'physical'); perform tt.approve((r->>'site_id')::uuid);
  perform tt.x(format($$update public.saas_sites set status = 'suspended' where id = '%s'$$, (r->>'site_id')));
  perform tt.age(200); r := tt.run();
  perform tt.ok('L', 'موقع requested (ينتظر المنصة) وموقع suspended لا يخضعان لسياسة عدم النشاط', tt.q($$select count(*) from public.saas_sites where sub in ('life-16','life-17') and inactivity_notice_at is not null$$) = '0', r::text);

  -- إعدادات مركزية: النوافذ قابلة للتعديل بلا كود
  perform tt.as('ADMIN'); perform tt.dml($$update public.saas_settings set value = value || '{"inactive_days":10,"grace_days":5,"final_warn_days":2,"retention_days":7}' where key = 'tenancy'$$);
  perform tt.as('U18'); r := public.portal_request_site('Cfg', 'life-18', 'physical'); perform tt.approve((r->>'site_id')::uuid);
  perform tt.age(10); r := tt.run(); n := (r->>'noticed')::int;
  perform tt.ok('L', 'إعداد مركزي: تنبيه بعد 10 أيام بدل 30', tt.q($$select (delete_eligible_at - inactivity_notice_at = interval '5 days')::text from public.saas_sites where sub = 'life-18'$$) = 'true', r::text);
  perform tt.age(3); r := tt.run();
  perform tt.ok('L', 'إعداد مركزي: تنبيه أخير قبل يومين من الأهلية', tt.state(tt.q($$select id from public.saas_sites where sub='life-18'$$)::uuid) = 'final_warning', r::text);
  perform tt.age(2.1); r := tt.run();
  perform tt.ok('L', 'إعداد مركزي: أرشفة بعد 15 يوماً', tt.state(tt.q($$select id from public.saas_sites where sub='life-18'$$)::uuid) = 'archived' and tt.q($$select (deletion_at - archived_at = interval '7 days')::text from public.saas_sites where sub='life-18'$$) = 'true', r::text);
  perform tt.as('ADMIN'); perform tt.dml($$update public.saas_settings set value = value || '{"inactive_days":30,"grace_days":14,"final_warn_days":3,"retention_days":30}' where key = 'tenancy'$$);
  perform tt.ok('L', 'أُعيدت الإعدادات الافتراضية', tt.q($$select (value->>'inactive_days') from public.saas_settings where key='tenancy'$$) = '30');

  -- الدالة القديمة saas_lifecycle_run: لا تعلّق موقع تاجر بسبب last_seen، وتبقى تعلّق غير المُدار كما كانت
  perform tt.x($$insert into public.saas_sites (id, customer_id, name, status, created_at) values ('44444444-4444-4444-4444-444444444444', '33333333-3333-3333-3333-333333333333', 'legacy-stale', 'active', now() - interval '100 days')$$);
  perform tt.x($$insert into public.saas_sites (id, customer_id, name, sub, status, lifecycle_managed, created_at, last_admin_activity_at) values ('55555555-5555-5555-5555-555555555555', (select id from public.saas_customers where owner_uid = (select id from tt.users where who='U12')), 'managed-stale', 'managed-stale', 'active', true, now() - interval '100 days', now())$$);
  perform tt.as('ADMIN'); r := public.saas_lifecycle_run();
  perform tt.ok('L', 'الدالة القديمة: موقع تاجر مُدار (last_seen قديم، خطة public) لا يُعلَّق', tt.col('55555555-5555-5555-5555-555555555555', 'status') = 'active', r::text);
  perform tt.ok('L', 'الدالة القديمة: موقع غير مُدار قديم ما زال يُعلَّق كما كان (سلوك محفوظ)', tt.col('44444444-4444-4444-4444-444444444444', 'status') = 'suspended', r::text);
  -- استثناء المالك: موقع بباقة owner مُدار ومتقادم جداً لا يُنبَّه ولا يُؤرشَف ولا يُحذف، بينما موقع عادي مماثل يتقدّم
  perform tt.x($$insert into public.saas_customers (id, name, email, status) values ('88888888-8888-8888-8888-888888888888', 'OwnerExemptTest', 'oe@t.test', 'active')$$);
  perform tt.x($$insert into public.saas_sites (id, customer_id, name, sub, status, lifecycle_managed, plan, created_at, last_admin_activity_at) values ('66666666-6666-6666-6666-666666666666', '88888888-8888-8888-8888-888888888888', 'owner-exempt', 'owner-exempt', 'active', true, 'owner', now() - interval '400 days', now() - interval '400 days')$$);
  perform tt.x($$insert into public.saas_sites (id, customer_id, name, sub, status, lifecycle_managed, plan, created_at, last_admin_activity_at) values ('77777777-7777-7777-7777-777777777777', '88888888-8888-8888-8888-888888888888', 'normal-old', 'normal-old', 'active', true, 'public', now() - interval '400 days', now() - interval '400 days')$$);
  r := tt.run();
  perform tt.ok('L', 'استثناء owner: لا تنبيه عدم نشاط لموقعه بينما يُنبَّه الموقع العادي المماثل', tt.col('66666666-6666-6666-6666-666666666666', 'inactivity_notice_at') is null and tt.col('77777777-7777-7777-7777-777777777777', 'inactivity_notice_at') is not null, r::text);
  perform tt.age(200); r := tt.run(); perform tt.age(200); r := tt.run(); perform tt.age(200); r := tt.run();
  perform tt.ok('L', 'استثناء owner: يبقى active بلا أي حدث دورة حياة بعد مرور مهل كاملة، والعادي يُؤرشَف/يُحذف', tt.col('66666666-6666-6666-6666-666666666666', 'status') = 'active' and tt.q($$select count(*) from public.saas_site_events where site_id = '66666666-6666-6666-6666-666666666666' and kind in ('inactivity_notice','final_warning','archived','purged')$$) = '0' and tt.col('77777777-7777-7777-7777-777777777777', 'status') in ('deleting','deleted'), tt.col('66666666-6666-6666-6666-666666666666', 'status') || '/' || tt.col('77777777-7777-7777-7777-777777777777', 'status'));
  perform tt.x($$update public.saas_sites set status = 'deleting', archived_at = now() - interval '90 days', deletion_at = now() - interval '60 days' where id = '66666666-6666-6666-6666-666666666666'$$);
  r := tt.run();
  perform tt.ok('L', 'استثناء owner: حتى لو صار deleting ومهلته منتهية لا يُحذف (الحلقة الثانية)', tt.col('66666666-6666-6666-6666-666666666666', 'status') = 'deleting', r::text);
  perform tt.x($$delete from public.saas_sites where id in ('66666666-6666-6666-6666-666666666666','77777777-7777-7777-7777-777777777777')$$);
end $t$;
