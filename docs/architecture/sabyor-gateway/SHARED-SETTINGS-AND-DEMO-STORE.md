# الإعدادات العامة المشتركة وحماية ALYSSUM (المتجر التجريبي)

**الحالة:** SQL مرشَّح + 62 فحصاً محلياً على PostgreSQL 16 (محاكاة، لا Supabase الحي). **لم يُطبَّق على أي قاعدة حية.** ملفات: `platform/supabase/shared-settings.sql` · `shared-settings-rollback.sql` · `shared-settings-test/` (`run.sh` + `t7-shared.sql`) · تعديل `tenancy-core.sql` (`_saas_deadline`) · `tenancy-test/base-live.sql` (ALYSSUM بباقة owner كما في الحي).

## ALYSSUM = المتجر التجريبي الرسمي
- التعريف الوحيد: باقة `owner` (`_saas_is_demo_plan`). تبقى ظاهرة في القوائم ويستطيع المدير فتحها وإدارتها.
- محمية بزنادين: لا حذف لصف الموقع ولا لحساب العميل، لا تغيير للباقة، لا `deleting/deleted`، لا `lifecycle_managed`.
- مستثناة صراحةً: `saas_tenant_lifecycle_run` (حلقتان)، و`_saas_deadline` (فلا يُعلِّقها `saas_lifecycle_run` القديمة ولا يُحتسب لها انتهاء)، و`saas_site_settings` (تعيد `demo:true` بلا إعدادات ولا سجل تسليم)، و`portal_site_setting_set` (`demo_site`).
- الحصص: حساب ALYSSUM ليس `tenant_managed` فلا تدخل حدود المواقع؛ أُثبت بتصفير `max_sites` في الاختبار.
- لا دالة في الوحدة تكتب في أي جدول تجاري؛ اختبار `G9` يثبت أن صفوف ALYSSUM (العميل والموقع والتذاكر) حرفياً كما كانت بعد كل الاختبارات.

## الإعدادات العامة المشتركة
| العنصر | الجدول/الدالة | ملاحظة |
|---|---|---|
| سجل المفاتيح | `saas_setting_defs` | `kind`: `shared` تُنشر · `private` خاص بمتجر لا ينتقل. `mode`: `default` (للتاجر تخصيصه) · `enforced` (تفرضه المنصة) |
| منع التجاري | قيد CHECK + الدالة | المفاتيح `shop./orders./products./stock./customers./delivery./payments./alyssum.` لا تُسجَّل `shared` |
| النشر | `saas_setting_publish(key,value,source,release)` | المصدر `alyssum_panel` أو `platform_admin`؛ كل نشر يزيد الإصدار |
| سجل ثابت | `saas_setting_log` | المفتاح، الإصدار، القيمة، المصدر، رقم الإصدار، المنفِّذ، الوقت؛ لا تعديل ولا حذف |
| قراءة الموقع | `saas_site_settings({token})` | برمز API للموقع؛ تُسجِّل وصول الإصدار في `saas_setting_delivery` |
| تخصيص التاجر | `portal_site_setting_set(site,key,value)` | `default` فقط، لمالك الموقع فقط؛ `null` يعيد التعيين؛ `enforced` ← `locked` |
| تقرير الوصول | `saas_setting_delivery_report(key)` | لكل مفتاح: الإصدار، المؤهَّلون، من وصله، من ينتظر، عدد التخصيصات |

قاعدة الأولوية للموقع: `enforced` ← قيمة المنصة؛ `default` ← تخصيص التاجر إن وُجد وإلا قيمة المنصة. تحديث عام لا يلغي تخصيصاً أبداً؛ تحويل المفتاح إلى `enforced` يعطّل التخصيص دون حذفه، والعودة إلى `default` تستعيده.

## ما لم يُبنَ بعد (لا يوجد وصل بين الوحدة واللوحات)
1. **ALYSSUM ← النشر:** لا شيء يستدعي `saas_setting_publish` من لوحة ALYSSUM تلقائياً (ملفات اللوحة مجمّدة). المسار المقترح بلا مساس باللوحة: قسم في `sabyor.com/dashboard` ينشر قيمة المفتاح المعتمد.
2. **لوحات التجار ← القراءة:** لا لوحة تاجر تستدعي `saas_site_settings` بعد (تعديل `admin-*.js`/`config`، ويلزمه رفع التجميد وموافقة صريحة).
3. **أي مفاتيح فعلية:** المسجَّل في الاختبار مفاتيح تجريبية فقط؛ قائمة المفاتيح العامة المعتمدة من إعدادات ALYSSUM تحتاج قراراً منك.
4. **حقن CI:** `shared-settings-test/run.sh` لم يُضَف إلى `tests.yml` بعد.

## التطبيق (عند الموافقة)
بعد `tenancy-core.sql`: `begin; set local lock_timeout='5s'; \i shared-settings.sql; commit;` ثم التحقق من بصمة صفوف ALYSSUM وإعادة التشغيل مرتين. التراجع: `shared-settings-rollback.sql` (يحذف جداول الوحدة وحدها).
