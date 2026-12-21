# SABYOR Verify

التحقق الآلي من مدفوعات BaridiMob وCCP ومكافحة الاحتيال الثلاثي للتجار الجزائريين. **تطبيق رسمي داخل منصة SABYOR (SABYOR Apps)** — ليس موقعاً ولا SaaS منفصلاً في الإصدار الحالي. يُفتح بحساب SABYOR الموحّد (SSO)، والاشتراك والرصيد والفوترة من نظام المنصة المركزي (`platform/api/src/modules/verify.js`). المحرك (Cloudflare Worker + D1) معزول داخلياً بواجهاته البرمجية ليمكن فصله مستقبلاً — متطلب معماري فقط وليس ضمن نطاق الإطلاق.

> ليست بوابة دفع ولا تمس الأموال: المشتري يحوّل مباشرة إلى حساب البائع، والخدمة تتحقق وتربط.

## ما تفعله
| الطبقة | الوظيفة | الحالة الناتجة |
|---|---|---|
| حماية الصفقة | Turnstile، Google اختياري، هاتف جزائري + OTP، بصمة جهاز، قائمة مخاطر بتظلّم، سؤال مطابقة بأربعة خيارات | `IDENTITY_CHECKED` ← `DEAL_MATCHED` ثم تُكشف بيانات الدفع |
| BaridiMob | عنوان بريد مؤقت `pay-XXXX@domain` (15 دقيقة)، استقبال تلقائي عبر Email Worker، DKIM/SPF/DMARC، محلل رسائل، txid فريد ذرّي | `TRANSFER_CONFIRMED` |
| CCP | بلا رمز طلب (المطابقة: المبلغ + المستفيد + وقت الوصل بعد بدء الطلب + مرجع العملية + بصمة الصورة)، كاميرا داخل الصفحة بإطار أحمر←أخضر والتقاط تلقائي (`web/pay/capture.js`، `docscan.js`)، OCR/Vision، جودة/تلاعب/إعادة استخدام | `TRANSFER_CONFIRMED` بمستوى إثبات `receipt_ocr` (قراءة وصل لا تحقق مالي) أو `REVIEW_REQUIRED` |
| ECCP SMS (اختياري) | تطبيق Android بـNotification Listener ← مطابقة وصول المبلغ | `SETTLEMENT_VERIFIED` (طبقة ثقة إضافية، لا شرط لشيء) |

`TRANSFER_CONFIRMED` معناها: «تم التحقق من إثبات التحويل وبيانات العملية وفق معايير SABYOR Verify». لا تنتظر SMS ولا ظهور الرصيد.

## المجلدات
- `src/` — المحرك: `core` (حالات/طلبات/سياق)، `antiscam`، `mail` (MIME/DKIM/BaridiMob)، `engine`، `ccp`، `settle`، `adapter` (Webhooks)، `api`، `jobs.js`، `worker.js`.
- `schema.sql` — جداول `vf_*` فقط (لا اعتماد على جداول المنصة).
- `web/` — واجهات المشتري والتاجر والإدارة (عربي RTL).
- `android/` — تطبيق ECCP الاختياري (Kotlin).
- `docs/API.md` — عقد الـAPI. `ARCHITECTURE.md`، `INTEGRATION.md`، `SECURITY.md`، `RUNBOOK.md` — هنا.

## التشغيل المحلي والاختبار
```bash
cd platform/verify
npm test                         # 438 فحصاً (8 ملفات) على D1 حقيقي (node:sqlite) وDKIM/RSA حقيقي
PORT=8788 node --no-warnings test/real-server.mjs   # خادم تطوير بذاكرة: واجهات + بيانات تجريبية (للتطوير فقط)
node --no-warnings ../api/test/verify-e2e.test.mjs  # تكامل الخدمتين (100 فحص)
```
`real-server.mjs` و`web/dev-mock.mjs` للتطوير فقط ولا يُنشران.

## تجربة التاجر (الوضع المتكامل)
1. SABYOR Apps ← بطاقة SABYOR Verify (`first_party` في `GET /v1/appstore/apps`) ← حالة الاشتراك والباقات.
2. شراء باقة `verify_*` من الكتالوج المركزي (BaridiMob عبر Verify نفسه) ← تُمنح في `pv_entitlements` وتُدفع لقطتها إلى الخدمة.
3. «افتح» ← `POST /v1/verify/launch` ← رابط SSO قصير الأجل ← واجهة التاجر (حسابات RIP/CCP، روابط الدفع، الطلبات، الحماية، ECCP، التقارير).
4. لا تسجيل ولا كلمة مرور ولا باقات ولا محفظة داخل الخدمة. كلمة المرور لمشغّلي SABYOR (لوحة الإدارة) فقط.

## رحلة التاجر الكاملة (اختبار تكامل في متصفح حقيقي)
`platform/api/test/journey/` يشغّل منصة SABYOR الحقيقية وVerify الحقيقي في عملية واحدة مع صفحة Apps مضيفة تركّب `apps-card` وتمرّر الطلبات عبر وكيل يحقن مفتاح المستأجر على الخادم:
`NODE_PATH=$(npm root -g) node platform/api/test/journey/journey.e2e.mjs` — البطاقة ← شراء Pro بـBaridiMob (حاجز الحماية + مطابقة الصفقة + بريد بالصيغة الحقيقية موقَّع) ← تأكيد التحويل ← Webhook ← منح ← «افتح» بـSSO ← إضافة RIP وإنشاء دفعة وتأكيدها ← شراء باقة Scout وخصم الرصيد. المحاكى: الشبكة بين الخدمتين، توقيع DKIM (مفتاح اختباري)، AliExpress.
