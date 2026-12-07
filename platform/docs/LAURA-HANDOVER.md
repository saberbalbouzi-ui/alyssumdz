# LAURA — تسليم: أرصدة + استمرارية الواجهتين + اختبارات حقيقية (فرع `claude/laura-live`، بلا دمج/نشر)

## الأرصدة (جاهزة، مغلقة افتراضياً)
- 1 رصيد = 0.01$. الباقات 500/$5 · 1,200/$10 · 3,000/$25 · 7,000/$50. الخصم: بسيط 1 · متوسط 2 · مركّب 3 · عميق 5 (تصنيف من عدد الأدوات/الجولات في `src/laura/credits.js`).
- التفعيل: `LAURA_CREDITS=on` (افتراضياً مغلق ← لا يتغيّر سلوك الإنتاج). جدولان جديدان بهجرة `0003_laura_credits.sql` (**لم تُطبَّق على أي قاعدة حقيقية**، وهي ضمن `schema.sql`).
- القواعد: رصيد مستقل لكل متجر؛ فحص ≥1 قبل أي نموذج (402 `insufficient_credits`)؛ الخصم بعد النتيجة الصالحة فقط؛ `req_id` يمنع الخصم المزدوج (إعادة الإرسال تُعيد الردّ المحفوظ بلا نموذج/أدوات/خصم)؛ لا رصيد سالب (يخصم المتاح ويسجّل `partial`)؛ فشل النموذج لا يخصم ويُسجَّل `fail` بتكلفته؛ الاحتياطي لا يضيف رسماً وتُسجَّل تكلفته الفعلية.
- المسارات: `GET /v1/laura/credits` (الرصيد + الباقات + آخر 30 عملية)، `GET /v1/laura/credits/report` (إيراد/تكلفة/هامش النماذج؛ الهامش النهائي `null` لأن التكاليف التشغيلية غير مقيسة)، `POST /admin/tenants/:id/laura-credits {credits, ref}` (منح بعد تأكيد الدفع خارجياً؛ لا شحن مالي حقيقي ولا تغيير في آلية الدفع).
- الواجهة: رصيد في رأس LAURA بالوحدتين (اللوحة وSpatial)، يرسل `req_id` لكل سؤال، رسالة «رصيد غير كافٍ» (FR مضافة).

## الاستمرارية
محرك وذاكرة (`lr_conv`) وأدوات وصلاحيات وأرصدة واحدة؛ النواة `assets/js/laura.js` واحدة تخدم اللوحة وSpatial (لا نواة في إطارات اللوحات). لم يُعدَّل تصميم Spatial.

## تشغيل وتجربة محلية
```
export NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt WRANGLER_BIN=<wrangler> NODE_PATH=/opt/node-tools/node_modules
node admin-preview/spatial-os/test/laura-real-continuity.js        # admin ↔ Spatial بنموذج Groq حقيقي وأرصدة (متجر PHP + وسيط + Worker حقيقي)
node platform/api/tools/laura-model-eval.mjs --sets core,periods,missing,parallel --reps 2 --fallback qwen/qwen3.8-27b
```
