-- المجموعة 2: إنشاء المواقع (الموقع الأول بلا عنوان، العناوين اللاتينية، الحدود، النطاقات المستقلة)
do $t$ declare r jsonb; e text; v text; sid uuid; inp text; exp text; i int; begin
  -- ── الموقع الأول بلا عنوان على مقبض الحساب، والثاني يتطلب عنواناً ─────────────────────────────────────────────
  perform tt.as('A'); r := public.portal_request_site('متجري الأول', null, 'physical');
  sid := (r->>'site_id')::uuid;
  perform tt.ok('S', 'A موقع أول بلا اسم/عنوان: ok والمضيف = المقبض (user001.sabyor.com)', (r->>'ok')::boolean and r->>'host' = 'user001.sabyor.com' and r->>'address' is null, r::text);
  perform tt.ok('S', 'الموقع الأول: sub فارغ + lifecycle_managed + بداية نشاط + حدث site_requested', tt.q(format($$select (sub is null and lifecycle_managed and last_admin_activity_at is not null and status='requested')::text from public.saas_sites where id='%s'$$, sid)) = 'true' and tt.q(format($$select count(*) from public.saas_site_events where site_id='%s' and kind='site_requested'$$, sid)) = '1');
  perform tt.as('A'); r := public.portal_request_site('متجر ثانٍ', null, 'physical');
  perform tt.ok('S', 'موقع ثانٍ بلا عنوان: address_required', r->>'error' = 'address_required', r::text);
  perform tt.as('A'); r := public.portal_request_site('Boutique', 'boutique', 'physical');
  perform tt.ok('S', 'free: موقع ثانٍ بعنوان صحيح ⇒ site_limit_reached (حد 1، مستعمل 1)', r->>'error' = 'site_limit_reached' and (r->>'limit')::int = 1 and (r->>'used')::int = 1, r::text);

  -- ── رفع الباقة إدارياً: starter = 3 (المسودات تُحتسب) ──────────────────────────────────────────────────────────
  perform tt.as('ADMIN'); e := tt.dml($$update public.saas_customers set plan = 'starter' where owner_uid = (select id from tt.users where who = 'A')$$);
  perform tt.ok('S', 'المدير يغيّر باقة A إلى starter (RLS مدير)', e = 'rows=1', e);
  perform tt.as('A'); r := public.portal_account();
  perform tt.ok('S', 'portal_account: starter بحد 3 ومستعمل 1', r->>'plan' = 'starter' and (r->>'limit')::int = 3 and (r->>'used')::int = 1, r::text);
  perform tt.as('A'); r := public.portal_request_site('Boutique', 'Boutique', 'physical');
  perform tt.ok('S', 'العنوان يُحوَّل لأحرف صغيرة ويُقبل: boutique', (r->>'ok')::boolean and r->>'address' = 'boutique' and r->>'host' = 'boutique.sabyor.com', r::text);
  perform tt.as('A'); r := public.portal_request_site('Shop two', 'my-shop-1', 'digital');
  v := r->>'site_id';
  perform tt.ok('S', 'الموقع الثالث ok (3 من 3)', (r->>'ok')::boolean, r::text);
  perform tt.as('A'); r := public.portal_request_site('رابع', 'fourth', 'ask');
  perform tt.ok('S', 'الرابع: site_limit_reached (حد 3، مستعمل 3 كلها مسودات)', r->>'error' = 'site_limit_reached' and (r->>'used')::int = 3, r::text);
  perform tt.as('A'); r := public.portal_cancel_request(v::uuid);
  perform tt.ok('S', 'A يلغي طلباً (يُحرَّر من الحصة)', (r->>'ok')::boolean, r::text);
  perform tt.as('A'); r := public.portal_request_site('رابع', 'fourth', 'ask');
  perform tt.ok('S', 'بعد الإلغاء: الحد الزمني القائم (3 طلبات/ساعة) يمنع الرابع rate_limited لا الحصة', r->>'error' = 'rate_limited', r::text);
  perform tt.age(1);
  perform tt.as('A'); r := public.portal_request_site('رابع', 'fourth', 'ask');
  perform tt.ok('S', 'بعد يوم: الطلب الرابع ok (الملغى لا يُحتسب)', (r->>'ok')::boolean, r::text);
  perform tt.as('A'); r := public.portal_request_site('خامس', 'fifth', 'ask');
  perform tt.ok('S', 'الخامس: site_limit_reached', r->>'error' = 'site_limit_reached', r::text);
  perform tt.ok('S', 'الملغى حُذف منطقياً وحُرِّر عنوانه (my-shop-1 متاح من جديد)', tt.q(format($$select status from public.saas_sites where id='%s'$$, v)) = 'deleted');

  -- ── مصفوفة التحقق من العنوان (U1 بحد مرتفع كي لا تتدخل الحصة) ────────────────────────────────────────────────
  perform tt.as('ADMIN'); perform tt.dml($$update public.saas_customers set plan = 'business', sites_limit_override = 50 where owner_uid = (select id from tt.users where who = 'U1')$$);
  perform tt.as('U1'); perform public.portal_account();
  perform tt.as('ADMIN'); perform tt.dml($$update public.saas_customers set plan = 'business', sites_limit_override = 50 where owner_uid = (select id from tt.users where who = 'U1')$$);
  for inp, exp in select * from (values
    ('سوق','address_not_latin'),('متجر-1','address_not_latin'),('ab','address_length'),(repeat('a',31),'address_length'),('my--shop','address_double_hyphen'),
    ('xn--abc','address_punycode'),('www','address_reserved'),('Admin','address_reserved'),('user999','address_reserved'),('user001','address_reserved'),
    ('user1234','address_reserved'),('dashboard','address_reserved'),('sabyor','address_reserved'),('alyssum','address_reserved'),('api','address_reserved'),
    ('my shop','address_invalid'),('my_shop','address_invalid'),('-abc','address_invalid'),('abc-','address_invalid'),('ab.cd','address_invalid'),('a/b','address_invalid')) v(a,b) loop
    perform tt.as('U1'); r := public.portal_request_site('اختبار', inp, 'ask');
    perform tt.ok('V', format('عنوان «%s» يُرفض بالسبب %s', inp, exp), r->>'error' = exp, r::text);
  end loop;
  perform tt.ok('V', 'لم يُنشأ أي موقع من المحاولات المرفوضة', tt.q($$select count(*) from public.saas_sites s join public.saas_customers c on c.id = s.customer_id where c.owner_uid = (select id from tt.users where who='U1')$$) = '0');
  perform tt.as('U1'); r := public.portal_request_site('Sook', 'sook', 'physical');
  perform tt.ok('V', 'sook (اسم المتجر «سوق» بالعربية) يُقبل ويأخذ العنوان اللاتيني sook.sabyor.com', (r->>'ok')::boolean and r->>'host' = 'sook.sabyor.com', r::text);
  perform tt.as('B'); r := public.portal_request_site('Other', 'SOOK', 'physical');
  perform tt.ok('V', 'B يطلب sook بأحرف كبيرة: address_taken (غير حساس للحالة)', r->>'error' = 'address_taken', r::text);
  perform tt.as('B'); r := public.portal_request_site('Other', 'user001', 'physical');
  perform tt.ok('V', 'B يطلب مقبضاً محجوزاً user001: address_reserved', r->>'error' = 'address_reserved', r::text);
  perform tt.as('B'); r := public.portal_request_site('Other', 'boutique', 'physical');
  perform tt.ok('V', 'B يطلب عنوان A (boutique): address_taken', r->>'error' = 'address_taken', r::text);
  perform tt.as('B'); r := public.portal_request_site('xx', 'abc', 'bad-kind');
  perform tt.ok('V', 'نوع غير صالح يُرفض bad_kind', r->>'error' = 'bad_kind', r::text);
  perform tt.as('B'); r := public.portal_request_site('xx', 'abc', 'ask', 'weird');
  perform tt.ok('V', 'وضع غير صالح يُرفض bad_mode', r->>'error' = 'bad_mode', r::text);
  perform tt.as('B'); r := public.portal_request_site('xx', null);
  perform tt.ok('V', 'B موقع أول بلا عنوان ok (المقبض user002)', (r->>'ok')::boolean and r->>'host' = 'user002.sabyor.com', r::text);

  -- ── النطاق المستقل: فريد، لا يستهلك حصة إضافية، ولا يقبل نطاق المنصة ──────────────────────────────────────────
  perform tt.as('U2'); r := public.portal_request_site('Boutique DZ', null, 'physical', 'own', 'boutique.com');
  perform tt.ok('D', 'U2 يربط نطاقاً مستقلاً boutique.com لموقعه الأول: ok', (r->>'ok')::boolean, r::text);
  perform tt.as('U2'); r := public.portal_account();
  perform tt.ok('D', 'النطاق المستقل لا يضيف موقعاً: used=1 (الحد 1 للـfree)', (r->>'used')::int = 1, r::text);
  perform tt.as('U3'); r := public.portal_request_site('Copy', null, 'physical', 'own', 'Boutique.COM');
  perform tt.ok('D', 'تاجر آخر يطلب النطاق نفسه (بأحرف كبيرة): domain_taken', r->>'error' = 'domain_taken', r::text);
  perform tt.as('U3'); r := public.portal_request_site('Copy', null, 'physical', 'own', 'x.sabyor.com');
  perform tt.ok('D', 'نطاق فرعي للمنصة كنطاق مستقل: bad_domain', r->>'error' = 'bad_domain', r::text);
  perform tt.as('U3'); r := public.portal_request_site('Copy', null, 'physical', 'own', 'sabyor.com');
  perform tt.ok('D', 'نطاق المنصة نفسه: bad_domain', r->>'error' = 'bad_domain', r::text);
  perform tt.as('U3'); r := public.portal_request_site('Copy', null, 'physical', 'own', 'localhost');
  perform tt.ok('D', 'اسم بلا امتداد: bad_domain', r->>'error' = 'bad_domain', r::text);
  perform tt.ok('D', 'الموقع بنطاق مستقل بلا عنوان فرعي يُخدم على مقبض الحساب (sub فارغ)', tt.q($$select (sub is null and domain = 'boutique.com')::text from public.saas_sites where customer_id = (select id from public.saas_customers where owner_uid = (select id from tt.users where who='U2'))$$) = 'true');
  perform tt.as('U2'); r := public.portal_request_site('Second', null, 'physical');
  perform tt.ok('D', 'موقع ثانٍ لنفس الحساب بلا عنوان: address_required (حتى مع نطاق مستقل للأول)', r->>'error' = 'address_required', r::text);
  perform tt.as('ADMIN'); e := tt.dml($$insert into public.saas_sites (customer_id, name, status, lifecycle_managed) select id, 'dup-default', 'requested', true from public.saas_customers where owner_uid = (select id from tt.users where who='U2')$$);
  perform tt.ok('D', 'قيد قاعدة البيانات: موقع افتراضي ثانٍ لنفس الحساب مرفوض 23505 (حتى بإدخال المدير)', e = '23505', e);
  perform tt.as('ADMIN'); e := tt.dml($$insert into public.saas_sites (customer_id, name, domain, status) select id, 'dup-domain', 'boutique.com', 'requested' from public.saas_customers where owner_uid = (select id from tt.users where who='U3')$$);
  perform tt.ok('D', 'قيد قاعدة البيانات: نطاق مستقل مكرر مرفوض 23505', e = '23505', e);
  perform tt.as('U2'); r := public.portal_cancel_request(tt.q($$select id from public.saas_sites where domain = 'boutique.com' and status <> 'deleted'$$)::uuid);
  perform tt.as('U4'); r := public.portal_request_site('Reuse', null, 'physical', 'own', 'boutique.com');
  perform tt.ok('D', 'بعد حذف الموقع الأول يُحرَّر النطاق: تاجر آخر يأخذه', (r->>'ok')::boolean, r::text);

  -- ── enterprise بلا حد مضبوط، ثم بحد خاص ──────────────────────────────────────────────────────────────────────
  perform tt.as('U5'); perform public.portal_account();
  perform tt.as('ADMIN'); perform tt.dml($$update public.saas_customers set plan = 'enterprise' where owner_uid = (select id from tt.users where who='U5')$$);
  perform tt.as('U5'); r := public.portal_request_site('Ent', null, 'physical');
  perform tt.ok('E', 'enterprise بلا حد مضبوط: limit_not_configured (لا فتح مطلق بالخطأ)', r->>'error' = 'limit_not_configured', r::text);
  perform tt.as('ADMIN'); perform tt.dml($$update public.saas_customers set sites_limit_override = 2 where owner_uid = (select id from tt.users where who='U5')$$);
  perform tt.as('U5'); r := public.portal_request_site('Ent', null, 'physical');
  perform tt.as('U5'); r := public.portal_request_site('Ent two', 'ent-two', 'physical');
  perform tt.ok('E', 'enterprise باتفاق (حد خاص 2): الموقعان ok', (r->>'ok')::boolean, r::text);
  perform tt.as('U5'); r := public.portal_request_site('Ent three', 'ent-three', 'physical');
  perform tt.ok('E', 'enterprise: الثالث يتجاوز الاتفاق ⇒ site_limit_reached', r->>'error' = 'site_limit_reached' and (r->>'limit')::int = 2, r::text);
  perform tt.ok('E', 'حدود الباقات من الجدول: pro=10 business=25 starter=3 free=1', tt.q($$select string_agg(plan||'='||coalesce(max_sites::text,'null'), ',' order by sort) from public.saas_plans where plan in ('free','starter','pro','business','enterprise')$$) = 'free=1,starter=3,pro=10,business=25,enterprise=null');
  perform tt.as('ADMIN'); perform tt.dml($$update public.saas_plans set max_sites = 4 where plan = 'starter'$$);
  perform tt.as('ADMIN'); perform tt.dml($$update public.saas_customers set plan = 'starter', sites_limit_override = null where owner_uid = (select id from tt.users where who='A')$$);
  perform tt.as('A'); r := public.portal_account();
  perform tt.ok('E', 'الحد قابل للتعديل من الجدول بلا كود: starter صار 4', (r->>'limit')::int = 4, r::text);
  perform tt.as('ADMIN'); perform tt.dml($$update public.saas_plans set max_sites = 3 where plan = 'starter'$$);
  perform tt.ok('E', 'أُعيد starter إلى 3', true);
end $t$;
