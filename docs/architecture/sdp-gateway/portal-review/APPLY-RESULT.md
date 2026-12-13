# نتيجة تطبيق portal-core.sql على الحي (2026-12-09)

المشروع: ALYSSUMDZ (`qvdaiundlkfbmjlummni`، eu-west-1، Postgres 17.11). الهوية تأكدت قبل أي كتابة.

## ما نُفِّذ (بالترتيب)
1. فحص قبل التطبيق (قراءة): طابق الأساس (19 `ok_after=false` متوقعة، digest `e907bf02…`، `_saas_site_notify`=`95540ca0…`، `saas_submit`=`8c5ce490…`).
2. نسخة منطقية قبل التطبيق في مخطط مغلق `portal_bk_20261209` (عملاء 1، مواقع 2، تذاكر 5، رسائل 5، إعدادات، خطط، و35 تعريف دالة؛ RLS مفعّل وبلا أي منح لـanon/authenticated/PUBLIC). **لم أستطع التحقق من النسخ الاحتياطية المُدارة/PITR** (رمز واجهة الإدارة غير صالح). المخطط يحوي api_tokens فيُحذف بعد قرارك.
3. `apply_migration` باسم `portal_core_v1` داخل `begin … commit` مع `lock_timeout=5s` — نجح.
4. فحص بعد التطبيق: `false_n=0`، `true_n=20`، digest مطابق حرفياً للأساس (`e907bf02…`)، `saas_submit` = `8c5ce490…` (لم يتغير)، `_saas_site_notify` = `9d36030c…` (بالحارس)، الدوال التسع anon=false وauthenticated=true.
5. `get_advisors` الأمني: 5 تنبيهات كما قبل (لا نوع جديد). `anon_security_definer_function_executable` ما زال 40 دالة بلا أي `portal_*`؛ `authenticated_security_definer_function_executable` من 77 إلى 86 (الدوال التسع المتوقعة).
6. حسابا اختبار A وB (سُجِّلا بالتسجيل الحقيقي وأُكِّد بريدهما بـSQL) ثم اختبار كامل داخل معاملات تُلغى (`raise exception`) فلا أثر: نتائج أدناه. ثم حُذف الحسابان.

## نتائج العزل (محاكاة JWT بـ`request.jwt.claims` + `set role` على الحي، تُلغى كل معاملة)
- A جديد: `portal_workspace` ok وsites=0؛ القراءة المباشرة لجداول saas_* ⇒ 0 صفوف.
- A: `_portal_customer` و`saas_ai_charge` مرفوضتان؛ `saas_admin_link_owner` ⇒ unauthorized.
- A يطلب موقعاً ⇒ ok (stage=review)؛ `portal_my_sites`/`portal_workspace` لا تُظهران `origin` ولا مفاتيح حساسة (المفاتيح: created_at, domain_mode, domain_status, id, kind, name, stage)؛ `portal_site_open` على طلب غير جاهز ⇒ not_ready.
- B: لا يرى موقع A ولا تذكرته؛ `portal_site_open`/`portal_cancel_request`/`portal_ticket_reply` على موقع/تذكرة A ⇒ not_found؛ `portal_open_ticket` بموقع A ⇒ not_found؛ تذاكر B لا تتضمن تذكرة A؛ موقع A بقي `requested`.
- A يلغي طلبه ⇒ موقع `deleted`، تذكرة `resolved`، **صفوف outbox = 0 و`deleted` في outbox = 0** (لا إشعار حذف). الإلغاء الثاني ⇒ not_found.
- المالك (بريده في saas_admins): يرى 3 مواقع و7 تذاكر؛ `is_saas_admin`=true؛ `portal_workspace` ⇒ sites=[] (غير مربوط).
- anon: `portal_workspace` و`portal_request_site` مرفوضتان، وقراءة `saas_sites` مرفوضة.

## ما لم يُجرَّب فعلياً
- **PostgREST بـJWT حقيقي:** بيئة الجلسة تستبدل ترويسة Authorization بمفتاح غير JWT (`Expected 3 parts in JWT; got 1`) رغم نجاح تسجيل الدخول الحقيقي وإصدار JWT. المحاكاة أعلاه تستخدم نفس الأدوار والمطالبات لكنها ليست عبر البوابة؛ شغّل `portal-core-postcheck.sh` من جهازك.
- **`saas_lifecycle_run` لغير المزوّد:** في المحاكاة نجح الاستدعاء لأن `session_user` هنا `postgres` وهو مستثنى في شرط الدالة (`session_user in ('postgres','supabase_admin')`)؛ لم أستطع محاكاة `authenticator` (لا صلاحية SET SESSION AUTHORIZATION). تحت PostgREST الحقيقي `session_user=authenticator` فيُرفض حسب نص الدالة، **لم يُثبَت بالتجربة**. (الدالة غير متغيرة وبصمتها كما كانت، وهي ملاحظة قائمة قبل التطبيق.)
- إرسال الإشعارات (`saas-notify`) وأسراره، وصول البريد، Google/Apple، لوحة المزوّد الحية مع العمودين الجديدين.
- ترقيم التذاكر: المعاملات الملغاة استهلكت أرقاماً (7–11) فالتذكرة الحقيقية التالية لن تبدأ من 6؛ لا أثر وظيفي.

## تنبيه إعداد (من المالك)
`auth_leaked_password_protection` غير مفعَّل (تنبيه قائم). محاولة ضبطه عبر واجهة الإدارة رُفضت (رمز غير صالح). التفعيل: لوحة Supabase ← Authentication ← Sign In / Providers (أو Attack Protection) ← Prevent use of leaked passwords (قد يتطلب خطة Pro).

## التراجع الجاهز
`platform/supabase/portal-core-rollback.sql` (يعيد `_saas_site_notify` إلى `95540ca0…`). النسخة المنطقية في `portal_bk_20261209`.
