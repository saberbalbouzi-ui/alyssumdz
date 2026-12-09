# خطة تطبيق portal-core.sql على الحي — مرحلة التحضير فقط (لا كتابة على Supabase الحي حتى موافقتك الصريحة)

## 0) ما أُنجز في هذه المرحلة
| الملف | الغرض |
|---|---|
| `platform/supabase/portal-core-check.sql` | فحص **قراءة فقط** (كتالوج وعدّادات). يُشغَّل قبل التطبيق وبعده ثم تُقارَن النتيجتان. العمود `ok_after` يجب أن يصير true في كل صفوفه بعد التطبيق |
| `platform/supabase/portal-core-postcheck.sh` | فحص PostgREST بـJWT حقيقي: `anon` (بلا حساب) و`users` (حسابا اختبار) و`admin` (المالك) |
| هذا الملف | الخطة وشروط الإيقاف والتراجع |

اختُبر `portal-core-check.sql` محلياً: قبل التطبيق 19 صف `ok_after=false` (متوقع: لم يُطبَّق)، وبعده كلها true، والصفوف المعلوماتية (أعداد السجلات، الزنادات، السياسات، المنح، بصمات الدوال الأخرى) **متطابقة حرفياً** قبل/بعد. وشُغِّل على الحي **قراءةً فقط** لتسجيل خط الأساس (أدناه).

## 1) خط الأساس الحي (قراءة فقط، الآن)
- **الأعداد:** `auth.users` 1، عملاء 1، مواقع 2 (`active=2`)، تذاكر 5، رسائل 5، `saas_outbox` 0، `saas_ai_usage` 15، خطط 2، إعدادات 3، `owner_uid` مربوطة 0.
- **المخطط:** لا `owner_uid` ولا `opened_by` ولا القيود ولا الفهرس؛ لا دوال `portal*`؛ لا حارس requested→deleted في الزناد.
- **الزنادات (6):** `saas_customers_touch`، `saas_sites_bi/bu/notify`، `saas_tickets_bu/au`، كلها مفعَّلة.
- **RLS:** مفعَّل على كل جداول `saas_*`؛ سياسة واحدة لكل جدول (المزوّد فقط) عدا `saas_admins` بلا سياسات؛ `anon` بلا أي منح على الجداول؛ `authenticated` عليه SIUD محكوم بـRLS.
- **بصمات الدوال الحية (md5 لـ `pg_get_functiondef`):** `_saas_site_notify` = `95540ca00ec638724b7d602f21cd6e90`، `saas_submit` = `8c5ce49061719e0e52af4328a55d8d77`، `saas_lifecycle_run` = `08b33b1ebe7cac569c03505c7702af15`، `saas_ai_charge` = `df5276af60b8c23ae6e146e5f50e06dc`، `_saas_queue` = `6162c8a824af75282bf1af9956bbdda1`، `_saas_fill` = `d452ec3d58713961ea3986f46f616cc5`، `_saas_deadline` = `354b9ae3c08dd97cb99eea036cc686ed`، `_saas_site_bi` = `9eb0b15cc846c4e30dcc2811d8622b76`، `_saas_site_bu` = `24f832b91f2f22e8b6a14a0dc542d3da`.
- **تأكيد مهم:** نسخة `_saas_site_notify` الأصلية في ملف التراجع تعطي **البصمة نفسها** `95540ca0…` كما في الحي، أي أن التراجع يعيدها حرفياً. (8 من 9 دوال مراقَبة تطابقت بصمتها مع قاعدتي المحلية؛ `is_saas_admin` محاكاة محلية فقط.)
- **لا pg_cron.** لا معاملات طويلة (0). المستخدم `postgres`.
- **get_advisors (أمني) — 5 تنبيهات قائمة:** `auth_leaked_password_protection` (WARN)، `function_search_path_mutable` (WARN)، `anon_security_definer_function_executable` (WARN، 40 دالة منها `saas_submit` و`saas_site_*` و`saas_ticket_*`)، `authenticated_security_definer_function_executable` (WARN، 77 دالة)، `rls_enabled_no_policy` (INFO، `saas_admins`).

## 2) خطة التنفيذ (بعد موافقتك فقط) — 7 خطوات
1. **قبل:** تأكد من نسخة احتياطية/PITR للمشروع. أعِد تشغيل `portal-core-check.sql` وقارنه بخط الأساس أعلاه (يجب التطابق).
2. **تطبيق:** `portal-core.sql` كما هو، **migration واحدة** (معاملة واحدة؛ الملف لا يحوي BEGIN/COMMIT فتُغلَّفه الأداة)، مع `set local lock_timeout = '5s'` في أول المعاملة (خارج الملف). أي خطأ ⇒ تتراجع المعاملة كلها تلقائياً.
3. **بعد، قراءة فقط:** `portal-core-check.sql` ⇒ كل `ok_after=true`، وكل الصفوف المعلوماتية مطابقة للأساس (أعداد، زنادات، RLS، منح، بصمات الدوال غير `_saas_site_notify`، وخصوصاً `saas_submit` = `8c5ce49061719e0e52af4328a55d8d77`).
4. **`get_advisors` (أمني + أداء):** المتوقع أن يضيف `authenticated_security_definer_function_executable` الدوال التسع (`portal_*` الثمان و`saas_admin_link_owner`)، وهو **بالتصميم** (كلها تتحقق من `auth.uid()` أو `is_saas_admin()`). **يجب ألا** يظهر أي `portal_*` في `anon_security_definer_function_executable`.
5. **PostgREST (من جهازك أو CI، لأن بيئة الجلسة تستبدل ترويسة Authorization بمفتاح غير JWT فتعطي نتائج غير صالحة — جُرِّبت وسُجِّل ذلك):**
   `bash platform/supabase/portal-core-postcheck.sh anon` ثم، بعد موافقتك على حسابَي اختبار، `A_EMAIL=… A_PASS=… B_EMAIL=… B_PASS=… bash platform/supabase/portal-core-postcheck.sh users` (قراءة فقط) ثم `WRITE=1 …` لسيناريو الطلب والإلغاء، ثم `admin` من المالك.
6. **تأكيد عدم إشعار الحذف:** بعد الإلغاء الحي: `select count(*) from saas_outbox where kind='deleted'` ⇒ يبقى 0.
7. **تنظيف:** حذف حسابَي الاختبار وما أنشآه (عميل/موقع/تذكرة/رسالة) بمعاملة فيها عدّ الصفوف قبل التثبيت، بإذنك، حتى تعود الأعداد إلى خط الأساس.

## 3) شروط الإيقاف (أي منها ⇒ توقّف فوراً، لا تتابع، ثم قرّر التراجع)
**قبل التطبيق:** اختلاف أي عدّاد أو بصمة عن الأساس (خصوصاً `_saas_site_notify` ≠ `95540ca0…` أو `saas_submit` ≠ `8c5ce490…`)، وجود دالة `portal*` أو عمود `owner_uid/opened_by` مسبقاً، معاملات طويلة >0، نسخة احتياطية غير مؤكدة.
**أثناء/بعد:** خطأ في الـmigration، انتهاء `lock_timeout`، أي `ok_after=false`، تغيّر أي صف معلوماتي (أعداد، زنادات، RLS، منح)، ظهور `portal_*` في قائمة anon، أي استدعاء anon ناجح (200) لدالة بوابة أو قراءة جدول `saas_*`، رؤية الحساب A لصفوف عبر الجداول، رؤية B لموقع A، `portal_workspace` يعيد `unauthenticated` رغم JWT صالح، ظهور إشعار `deleted` عند إلغاء طلب، تنبيه جديد في `get_advisors` غير متوقع.

## 4) التراجع
`platform/supabase/portal-core-rollback.sql` (معاملة واحدة): يعيد `_saas_site_notify` إلى بصمة الحي الأصلية `95540ca0…` ويحذف دوال البوابة الاثنتي عشرة. اختُبر محلياً (R1–R6). **قبل التراجع** إن وُجدت بيانات حقيقية أنشأتها البوابة: `select * from saas_sites where owner_uid is not null or id in (select site_id from saas_tickets where opened_by is not null)` ثم قرّر (احتفظ بها كصفوف عادية يراها المزوّد، أو احذفها إن كانت اختباراً). بعد التراجع: بصمات الدوال القائمة = الأساس، وعدّادات الصفوف = الأساس + ما أنشأه الاختبار.

## 5) ما يبقى بعد التراجع: `owner_uid` و`opened_by` والقيود والفهرس
تُترك عمداً (حذف عمود فيه بيانات إجراء لا رجعة فيه). الأثر:
- **الأعمدة (nullable بلا افتراضي):** لا تغيّر أي استعلام أو زناد أو سياسة قائمة. الأثر الوحيد أن `select *` أو `to_jsonb(row)` على `saas_customers/saas_tickets` يُظهر مفتاحين إضافيين بقيمة null؛ اللوحة والمنصة لا تعتمد على قائمة أعمدة صارمة لهذين الجدولين حسب فحصي لكنني **لم أختبر لوحة المزوّد الحية** بوجودهما.
- **القيدان `…_owner_uid_fkey` و`…_opened_by_fkey` (إلى `auth.users`, `on delete set null`):** حذف مستخدم Auth يصفّر الحقل بدل أن يفشل؛ كلفة إضافية ضئيلة عند حذف المستخدمين. لا يمنعان شيئاً.
- **`saas_customers_owner_uid_key` (unique):** يمنع ربط مستخدم واحد بعميلين فقط؛ القيم الفارغة متعددة مسموحة. لا أثر ما دام لا شيء يكتب الحقل بعد التراجع.
- **الفهرس الجزئي `saas_tickets_opened_by_idx`:** صغير جداً (يفهرس فقط الصفوف غير الفارغة)، كلفة كتابة لا تُذكر.
- **حذفها كلياً (إن أردتَ):** بعد التأكد أن كل القيم null: `alter table saas_tickets drop column opened_by; alter table saas_customers drop column owner_uid;` (يُسقط القيود والفهرس معها). قرار منفصل بموافقتك.

## 6) غير مُجرَّب في هذه المرحلة
- أي تنفيذ كتابي على الحي (لا شيء طُبِّق).
- `portal-core-postcheck.sh`: فُحص نحوياً (`bash -n`) وشُغِّل فعلاً فقط للتأكد أنه يكشف بيئتي ويرفض اعتبار نتائجها صالحة (18 SKIP). **منطق التوقعات (401/403/200) لم يُجرَّب على PostgREST حقيقي**، فاحتمل تعديلاً صغيراً عند أول تشغيل من جهازك.
- أن `apply_migration` يلفّ الملف بمعاملة واحدة كما أفترض (سأتأكد منه قبل التطبيق بقراءة وثائق الأداة أو بتغليف `begin/commit` صراحةً).
- أثر الأعمدة الجديدة على لوحة المزوّد الحية وعلى `saas-notify`.
- وصول البريد، Google/Apple، الأداء، ومن يستدعي `saas_lifecycle_run`.

**أتوقف هنا وأنتظر موافقتك الصريحة قبل أي كتابة على Supabase الحي.**
