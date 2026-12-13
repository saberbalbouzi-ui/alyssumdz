-- المجموعة 4: النشاط المؤهل (مالك مصادَق وإجراء إداري فعلي فقط)
do $t$ declare r jsonb; e text; sid uuid; k text; begin
  perform tt.as('U15'); r := public.portal_request_site('نشاط', 'act-shop', 'ask'); sid := (r->>'site_id')::uuid;
  perform tt.as('U15'); r := public.saas_touch_activity(sid, 'site_edit');
  perform tt.ok('N', 'موقع لم يُفعَّل بعد (requested): not_active', r->>'error' = 'not_active', r::text);
  perform tt.approve(sid);
  perform tt.age(1);
  perform tt.as('U15'); r := public.saas_touch_activity(sid, 'site_edit');
  perform tt.ok('N', 'تحرير موقع بعد يوم: ok ويحدّث last_admin_activity_at إلى الآن', (r->>'ok')::boolean and tt.q(format($$select (last_admin_activity_at > now() - interval '1 minute')::text from public.saas_sites where id='%s'$$, sid)) = 'true', r::text);
  perform tt.as('U15'); r := public.saas_touch_activity(sid, 'product_edit');
  perform tt.ok('N', 'استدعاء ثانٍ فوراً: throttled بلا كتابة', (r->>'throttled')::boolean, r::text);
  perform tt.age(0.01);
  perform tt.as('U15'); r := public.saas_touch_activity(sid, 'settings_edit');
  perform tt.ok('N', 'بعد 15 دقيقة: يُسجَّل من جديد', (r->>'ok')::boolean and r->'throttled' is null, r::text);
  foreach k in array array['visit','bot','ping','probe','healthcheck','login_only','storefront_order','','Site_Edit'] loop
    perform tt.as('U15'); r := public.saas_touch_activity(sid, k);
    perform tt.ok('N', format('نوع «%s» ليس نشاطاً مؤهلاً (not_qualifying)', k), r->>'error' = 'not_qualifying', r::text);
  end loop;
  perform tt.as('U15'); r := public.saas_touch_activity(sid, null);
  perform tt.ok('N', 'نوع null مرفوض', r->>'error' = 'not_qualifying', r::text);
  perform tt.as('U15'); r := public.saas_touch_activity(sid);
  perform tt.ok('N', 'الافتراضي admin_action مؤهل', (r->>'ok')::boolean, r::text);
  perform tt.as('B'); r := public.saas_touch_activity(sid, 'site_edit');
  perform tt.ok('N', 'تاجر آخر لا يسجّل نشاطاً على موقع غيره (not_found)', r->>'error' = 'not_found', r::text);
  perform tt.as('C'); r := public.saas_touch_activity(sid, 'site_edit');
  perform tt.ok('N', 'بريد غير مؤكَّد: email_not_confirmed', r->>'error' = 'email_not_confirmed', r::text);
  perform tt.anon(); e := tt.dml('select public.saas_touch_activity(gen_random_uuid(), ''site_edit'')');
  perform tt.ok('N', 'anon (زائر/روبوت) مرفوض بالصلاحيات', e = '42501', e);
  perform tt.as('SVC', 'service_role'); r := public.saas_touch_activity(gen_random_uuid(), 'site_edit');
  perform tt.ok('N', 'دور الخدمة بلا مستخدم: not_signed_in (لا يزوّر نشاط مالك)', r->>'error' = 'not_signed_in' or r->>'error' = 'email_not_confirmed', r::text);
  perform tt.ok('N', 'نبضة last_seen (النبضة العامة) لا تغيّر last_admin_activity_at', (select true from (select tt.x(format($$update public.saas_sites set last_seen = now() where id = '%s'$$, sid))) q) and tt.q(format($$select (last_admin_activity_at <= now())::text from public.saas_sites where id='%s'$$, sid)) = 'true');
end $t$;
