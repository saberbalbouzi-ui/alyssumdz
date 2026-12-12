-- المجموعة 3: إعادة تسمية العنوان، حجز القديم، سقف التغيير، حلّ العناوين، ثبات سجل التدقيق
do $t$ declare r jsonb; e text; s6 uuid; s7 uuid; s8 uuid; s9 uuid; h6 text; begin
  perform tt.as('U6'); r := public.portal_request_site('متجر', 'rn-shop', 'physical'); s6 := (r->>'site_id')::uuid; perform tt.approve(s6);
  perform tt.as('U6'); h6 := public.portal_account()->>'handle';
  perform tt.as('U6'); r := public.portal_rename_site(s6, 'سوق');
  perform tt.ok('R', 'إعادة تسمية بعربي: address_not_latin', r->>'error' = 'address_not_latin', r::text);
  perform tt.as('U6'); r := public.portal_rename_site(s6, 'rn-shop');
  perform tt.ok('R', 'نفس العنوان: unchanged بلا حدث ولا استهلاك سقف', (r->>'ok')::boolean and (r->>'unchanged')::boolean, r::text);
  perform tt.as('U6'); r := public.portal_rename_site(s6, 'rn-shop-2');
  perform tt.ok('R', 'تغيير rn-shop → rn-shop-2 ok', (r->>'ok')::boolean and r->>'address' = 'rn-shop-2', r::text);
  perform tt.ok('R', 'حدث address_renamed مسجَّل بـfrom/to', tt.q(format($$select (detail->>'from' = 'rn-shop' and detail->>'to' = 'rn-shop-2')::text from public.saas_site_events where site_id='%s' and kind='address_renamed'$$, s6)) = 'true');
  perform tt.as('U7'); r := public.portal_request_site('Other', 'rn-shop', 'physical');
  perform tt.ok('R', 'العنوان القديم محجوز: تاجر آخر لا يأخذه (address_taken)', r->>'error' = 'address_taken', r::text);
  perform tt.as('SVC', 'service_role'); r := public.tenancy_resolve_label('rn-shop');
  perform tt.ok('R', 'الموزّع: العنوان القديم يُحوَّل redirect إلى rn-shop-2', r->>'kind' = 'redirect' and r->>'to' = 'rn-shop-2', r::text);
  perform tt.as('SVC', 'service_role'); r := public.tenancy_resolve_label('rn-shop-2');
  perform tt.ok('R', 'الموزّع: العنوان الحالي site بحالة موقع', r->>'kind' = 'site' and r->>'site_id' = s6::text, r::text);
  perform tt.as('SVC', 'service_role'); r := public.tenancy_resolve_label(h6);
  perform tt.ok('R', 'الموزّع: مقبض الحساب account (بلا موقع افتراضي لأن الموقع بعنوان)', r->>'kind' = 'account' and r->>'default_site_id' is null, r::text);
  perform tt.as('SVC', 'service_role'); r := public.tenancy_resolve_label('nothing-here');
  perform tt.ok('R', 'الموزّع: عنوان غير معروف ⇒ unknown', r->>'kind' = 'unknown', r::text);
  perform tt.as('SVC', 'service_role'); r := public.tenancy_resolve_label('RN-SHOP-2');
  perform tt.ok('R', 'الموزّع غير حساس لحالة الأحرف', r->>'kind' = 'site', r::text);
  perform tt.as('U6'); r := public.portal_rename_site(s6, 'rn-shop');
  perform tt.ok('R', 'المالك يستعيد عنوانه القديم (يرفع حجزه) — التغيير الثاني', (r->>'ok')::boolean and tt.q($$select count(*) from public.saas_site_labels where label = 'rn-shop'$$) = '0', r::text);
  perform tt.as('U6'); r := public.portal_rename_site(s6, 'rn-three');
  perform tt.ok('R', 'التغيير الثالث ok', (r->>'ok')::boolean, r::text);
  perform tt.as('U6'); r := public.portal_rename_site(s6, 'rn-four');
  perform tt.ok('R', 'التغيير الرابع خلال 30 يوماً: rename_limit (سقف 3)', r->>'error' = 'rename_limit', r::text);
  perform tt.as('U7'); r := public.portal_rename_site(s6, 'hijack');
  perform tt.ok('R', 'تاجر آخر لا يعيد تسمية موقع غيره (not_found)', r->>'error' = 'not_found', r::text);
  perform tt.as('U7'); r := public.portal_request_site('Other', 'rn-shop-2', 'physical');
  perform tt.ok('R', 'rn-shop-2 (حُجز بعد التغيير الثالث) غير متاح لغير مالكه', r->>'error' = 'address_taken', r::text);

  -- التسمية الأولى (من null) لا تُحتسب ضمن السقف
  perform tt.as('U8'); r := public.portal_request_site('بلا عنوان', null, 'ask'); s8 := (r->>'site_id')::uuid; perform tt.approve(s8);
  perform tt.as('U8'); r := public.portal_rename_site(s8, 'u8-a');
  perform tt.ok('R', 'التسمية الأولى للموقع الافتراضي ok وحدثها address_set', (r->>'ok')::boolean and tt.q(format($$select count(*) from public.saas_site_events where site_id='%s' and kind='address_set'$$, s8)) = '1', r::text);
  perform tt.as('U8'); perform public.portal_rename_site(s8, 'u8-b'); perform public.portal_rename_site(s8, 'u8-c'); r := public.portal_rename_site(s8, 'u8-d');
  perform tt.ok('R', 'بعد التسمية الأولى: ثلاث إعادات تسمية مسموحة (u8-d)', (r->>'ok')::boolean, r::text);
  perform tt.as('U8'); r := public.portal_rename_site(s8, 'u8-e');
  perform tt.ok('R', 'الرابعة: rename_limit', r->>'error' = 'rename_limit', r::text);
  perform tt.as('SVC', 'service_role'); r := public.tenancy_resolve_label(tt.q($$select handle from public.saas_customers where owner_uid = (select id from tt.users where who='U8')$$));
  perform tt.ok('R', 'بعد التسمية: مقبض الحساب لا يشير لموقع افتراضي (الموقع صار بعنوان)', r->>'kind' = 'account' and r->>'default_site_id' is null, r::text);

  -- مواقع غير نشطة لا تُعاد تسميتها
  perform tt.as('U9'); r := public.portal_request_site('معلّق', 'u9-site', 'ask'); s9 := (r->>'site_id')::uuid; perform tt.approve(s9);
  perform tt.x(format($$update public.saas_sites set status = 'suspended' where id = '%s'$$, s9));
  perform tt.as('U9'); r := public.portal_rename_site(s9, 'u9-new');
  perform tt.ok('R', 'موقع موقوف لا يُعاد تسميته (not_active)', r->>'error' = 'not_active', r::text);

  -- سجل التدقيق ثابت
  perform tt.as('ADMIN'); e := tt.dml($$update public.saas_site_events set kind = 'x' where kind = 'address_renamed'$$);
  perform tt.ok('R', 'سجل التدقيق: تعديل مرفوض حتى للمدير', e = '42501', e);
  perform tt.as('ADMIN'); e := tt.dml($$delete from public.saas_site_events$$);
  perform tt.ok('R', 'سجل التدقيق: حذف مرفوض حتى للمدير', e = '42501', e);
  perform tt.as('ADMIN'); perform tt.ok('R', 'المدير يقرأ السجل', tt.cnt('select count(*) from public.saas_site_events') > 0);
  perform tt.as('U6'); perform tt.ok('R', 'التاجر لا يقرأ السجل مباشرة', tt.cnt('select count(*) from public.saas_site_events') = 0);

  -- مرور الزمن: نافذة السقف 30 يوماً وحجز العنوان 90 يوماً
  perform tt.age(31);
  perform tt.as('U6'); r := public.portal_rename_site(s6, 'rn-four');
  perform tt.ok('R', 'بعد 31 يوماً: السقف يُفتح من جديد (rn-four ok)', (r->>'ok')::boolean, r::text);
  perform tt.as('U7'); r := public.portal_request_site('Other', 'rn-shop-2', 'physical');
  perform tt.ok('R', 'لا يزال rn-shop-2 محجوزاً قبل 90 يوماً', r->>'error' = 'address_taken', r::text);
  perform tt.age(60);
  perform tt.as('U7'); r := public.portal_request_site('Other', 'rn-shop-2', 'physical');
  perform tt.ok('R', 'بعد 91 يوماً: ينتهي الحجز ويأخذه تاجر آخر', (r->>'ok')::boolean, r::text);
  perform tt.as('SVC', 'service_role'); r := public.tenancy_resolve_label('rn-three');
  perform tt.ok('R', 'rn-three (حُجز قبل 60 يوماً فقط) ما زال يحوِّل إلى rn-four', r->>'kind' = 'redirect' and r->>'to' = 'rn-four', r::text);
  perform tt.age(31);
  perform tt.as('SVC', 'service_role'); r := public.tenancy_resolve_label('rn-three');
  perform tt.ok('R', 'بعد 91 يوماً من التغيير ينتهي التحويل (unknown)', r->>'kind' = 'unknown', r::text);
end $t$;
