# sabyor-router — موزّع *.sabyor.com

Worker مستقل عن `alyssum-tenant-router` (لا يشاركه شيئاً ولا يلمسه). يحدّد الحساب/الموقع من اسم المضيف عبر دالة Supabase العلنية `tenancy_route` (تعيد النوع والحالة فقط، بلا أسماء ولا بريد ولا معرّفات؛ موقع أليسوم لا يظهر فيها أبداً).

## ما يفعله اليوم (بصدق)
| المضيف | النتيجة |
|---|---|
| `sabyor.com` و`www` و`origin` | يمرّ إلى الأصل (Pages) دون لمس |
| مقبض حساب أو عنوان موقع معروف | صفحة «قيد الإعداد» 200؛ و`/dashboard` صفحة «لوحة التاجر قيد التجهيز» (ع/FR حسب `Accept-Language`) |
| عنوان قُدِّم بعد إعادة تسمية | 301 إلى العنوان الجديد مع المسار والاستعلام |
| موقع مؤرشف/مغلق أو عنوان مُلغى | 410 |
| غير معروف | 404 |
| فشل البحث | 503 + `Retry-After` (لا تخمين ولا تخزين للفشل) |

**لا يخدم بعد:** محتوى المتجر ولا لوحة التاجر. هذا ينتظر محرك الخلفية (انظر `docs/architecture/sabyor-gateway/D1-LIVE-RESULTS.md`). الصفحات `no-store` و`noindex` ولا تعكس اسم المضيف.

## النشر والتشغيل (نُفِّذ 2026-12-13)
- `cd platform/sabyor-router && npx wrangler deploy` (يربط المسار `*.sabyor.com/*`؛ **ضع `routes` قبل `[vars]`** وإلا قرأه wrangler كمتغير ولم يربط شيئاً).
- سجل DNS: `AAAA * 100::` Proxied (لا خادم أصل فعلي). الشهادة: Universal SSL تغطي `*.sabyor.com`.
- اختبارات: `node --test platform/sabyor-router/test/router.test.mjs` (12، بلا شبكة؛ في CI ضمن «اختبارات المنطق»).
- SQL: `platform/supabase/tenancy-route.sql` (`tenancy_route` علنية؛ `portal_set_domain` و`portal_remove_domain` للمالك المسجَّل فقط).

## النطاق الخاص (لم يُفعَّل بعد)
1. تعيين المضيف الاحتياطي: سجل `origin AAAA 100:: Proxied` ثم `PUT /zones/<zone>/custom_hostnames/fallback_origin {"origin":"origin.sabyor.com"}`.
2. إضافة مسار `*/*` إلى الـWorker (يلتقط المضيفات الخاصة؛ الجذر يمرّ بالفعل لأن الموزّع يمرّره، وفي المقابل أضف مساراً بلا Worker لـ`sabyor.com/*` و`www.sabyor.com/*` لحماية الموقع الرسمي من أي عطل).
3. نشر دالة Edge `domains` (`platform/functions/domains`) مع أسرار `CF_API_TOKEN` (رمز مقيَّد: SSL and Certificates: Edit على المنطقة) و`CF_ZONE_ID` و`FALLBACK_ORIGIN=origin.sabyor.com`. لا أستطيع نقل قيمة الرمز بنفسي؛ يضعها صاحب الحساب في Supabase ← Edge Functions ← Secrets.
4. واجهة «ربط نطاق» في «مواقعي» (تستدعي `portal_set_domain`) ثم `domains{action:"add"}`.
