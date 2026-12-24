# التكامل مع SABYOR Apps (SABYOR Verify تطبيق رسمي داخل المنصة)

## إعداد (لا ينفَّذ تلقائياً)
في Verify: أنشئ تاجراً للمنصة، مفتاح API بنطاق `payments:write payments:read`، واضبط Webhook إلى `https://<api-host>/v1/verify/webhook` (يُرجَع السرّ مرة واحدة).
في Worker المنصة (أسرار/متغيرات): `VERIFY_API_URL` (https إلزامياً)، `VERIFY_API_KEY`، `VERIFY_WEBHOOK_SECRET`، `VERIFY_SSO_SECRET` (= `SSO_SECRET` في Verify) و`VERIFY_PUBLIC_URL` (عنوان واجهة Verify)، اختيارياً `VERIFY_ACCEPT_LEVELS` (افتراضي `transfer_email`)، `VERIFY_METHODS` (افتراضي `baridimob`). دون هذه القيم تعمل الوحدة بلا أثر (checkout يرفض بوضوح).
في Verify: `DEPLOYMENT=integrated`، `APPS_URL`، `SSO_SECRET`.
ثم عبر الإدارة `PUT /admin/verify/catalog/:id` أنشئ عناصر الكتالوج، ومنها **باقات SABYOR Verify** (`kind=subscription`، `grants:{days,plan:"verify_…",ops_limit,ccp,sms_layer}`) (لا كتالوج افتراضي مزروع): `scout_pack`, `scout_credits`, `subscription`, `wallet_topup`.

## نقاط المنصة
`GET /v1/appstore/apps` ← حقل `first_party` فيه SABYOR Verify بحالة الاشتراك والباقات · `GET /v1/verify/app` · `POST /v1/verify/launch` (رابط SSO لفتح الخدمة بحساب SABYOR) ·
`GET /v1/verify/catalog` · `POST /v1/verify/checkout {item_id}` (Idempotency-Key) · `GET /v1/verify/orders[/:id][?refresh=1]` · `GET /v1/verify/entitlements` · `POST /v1/verify/webhook` (عام، توقيع) · إدارة: `catalog`, `orders`, `fin-log`, `orders/:id/retry`, `orders/:id/approve`.

## ضمانات
السعر والمنح من الكتالوج فقط · المستأجر من الطلب المخزَّن لا من الحمولة · تطابق payment_id والمبلغ والعملة · توقيع `t=,v1=` ونافذة 300 ث · dedupe بـevt id · منح واحد لكل طلب (UNIQUE + claim ذرّي) · إعادة محاولة تلقائية بـbackoff (10 محاولات) ثم يدوياً من الإدارة · استعلام احتياطي بالـcron إن لم يصل Webhook · إثبات `receipt_ocr` يُحجز لموافقة الإدارة ما لم تُضبط الأمور على قبوله.

## نقطة الإنفاذ في Product Scout (منفَّذة، مُعطَّلة افتراضياً)
`ctx.entitlements`: `consume(tid, kind, n)` (خصم ذرّي من الأقدم انتهاءً، بلا خصم جزئي) · `balance(tid)` · `refund(tid, n, ref)` (مرجع فريد، يُسجَّل في `pv_fin_log`) · `active(tid, kind, {scoutOnly})`.
في `sourcing.js`: `POST /v1/sourcing/scan` تكلفتها 5 و`/check` تكلفتها 1 (`SCOUT_COST_SCAN/CHECK`)، و`GET /v1/sourcing/credits`. الخصم **يعمل فقط عند `SCOUT_ENFORCE=1`** (الافتراضي مُعطَّل فلا يتأثر المستأجرون الحاليون)، ولا يمسّ مفاتيح الاختبار. عند النفاد: `402 credits_required`؛ عند فشل الجلب/الفحص يُعاد الرصيد. اشتراك Scout فعّال يُعفي من الخصم، أما اشتراك `verify_*` فلا يُعفي. لا محفظة ولا نظام اشتراك موازٍ: الرصيد هو صفوف `pv_entitlements` نفسها.

## بطاقة Apps وبوابة الوكيل
- ودجت قابلة للتضمين خارج اللوحة المجمّدة: `platform/verify/web/apps-card/` (`SabyorVerifyCard.mount(el, {call})`؛ المضيف يملك المصادقة، والودجت بلا أسرار وتُدرج النصوص بـ`textContent`). تستعمل `GET /v1/verify/app` و`POST /v1/verify/launch` و`POST /v1/verify/checkout` فقط.
- `platform-proxy` يسمح الآن بـ`GET /v1/verify/(app|catalog|entitlements|orders[/id])` و`POST /v1/verify/(checkout|launch)` و`GET /v1/sourcing/credits`. **`/v1/verify/webhook` و`/admin/verify/*` ممنوعان عمداً**. لم تُنشر الدالة.
- **تركيب الودجت داخل صفحة SABYOR Apps/اللوحة نفسها يحتاج رفع التجميد (قرار صاحب المتجر)**؛ لم أعدّل أي ملف مجمّد.

## ما لم يُنفَّذ في واجهات المنصة
واجهة SABYOR Apps/لوحة التحكم الحالية في هذا المستودع **مجمّدة** (قرار صاحب المتجر)، ولم أعدّلها. المنصة تكشف البطاقة والحالة والفتح عبر API (`first_party`, `/v1/verify/app`, `/v1/verify/launch`)؛ رسم البطاقة وزر «افتح» في صفحة SABYOR Apps نفسها يحتاجان تعديلاً هناك.
