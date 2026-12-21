# SABYOR Verify — عقد الـAPI (v1)

> المصدر الملزِم للواجهات (الويب وAndroid والتكامل). كل المبالغ: `amount_minor` عدد صحيح بالسنتيم (1 دج = 100)، و`amount_dzd` نص عشري «1500.00». الردود JSON، الأخطاء: `{ "error": { "code": "...", "message": "ar", "fields"?: {} } }` بحالة HTTP مناسبة. كل الأوقات epoch ثوانٍ (`*_at`) ما لم يُذكر.

## المصادقة (أربعة أنماط)
| النمط | الاستخدام | الترويسة |
|---|---|---|
| جلسة | لوحتا التاجر والإدارة | كوكي `vf_sid` (HttpOnly, SameSite=Strict, Secure) + ترويسة `X-CSRF` في كل POST/PUT/DELETE (قيمتها من `login`) |
| مفتاح API | تكامل خادم↔خادم (الوضع Standalone ومحوّل SABYOR) | `Authorization: Bearer vk_live_…` + `Idempotency-Key` في كل POST |
| رمز المشتري | صفحة الدفع | المسار `/v1/pay/:token/*` (الرمز 43 حرفاً، يوضع في **جزء الرابط #** لا في المسار على الواجهة) |
| جهاز | تطبيق Android | `X-Device-Id`, `X-Timestamp` (epoch ثانية), `X-Nonce`, `X-Signature = hex(HMAC-SHA256(secret, ts + "." + nonce + "." + sha256hex(body)))` |

## الحالات (State machine)
`CREATED → IDENTITY_CHECKED → DEAL_MATCHED → PAYMENT_PENDING → PROOF_RECEIVED → VERIFYING → TRANSFER_CONFIRMED → SETTLEMENT_VERIFIED` + `REJECTED | EXPIRED | REVIEW_REQUIRED`.
`proof_level` (يُعرض دائماً): `transfer_email` (بريد تحويل موثَّق DKIM) · `receipt_ocr` (وصل CCP مقروء آلياً — لم يُتحقق من التنفيذ لدى المصدر) · `manual_review` (قرار مراجعة بشرية).
`assurance` لعرض التاجر: `transfer_verified` | `receipt_read` | `manual` ثم `settlement_verified` بوصفها طبقة إضافية.

## المشتري (عام، محدود المعدل) — `/v1/pay/:token`
- `GET /v1/pay/:token` → `{ id, merchant:{name}, title, amount_minor, amount_dzd, currency:"DZD", state, methods:["baridimob","ccp"], steps:{ turnstile:{required,site_key}, google:{required,client_id}, otp_required:bool, phone_done:bool, otp_done:bool, challenge_done:bool }, expires_at, pay:null | {…بعد الكشف…} }`
  - **`pay` يظل `null` حتى `DEAL_MATCHED`+اختيار وسيلة.** بعد الكشف:
    - baridimob: `{ method:"baridimob", rip, holder_name, amount_minor, amount_dzd, proof_email:"pay-XXXXXXXX@mail-domain", proof_deadline }`
    - ccp: `{ method:"ccp", ccp_number, ccp_key, holder_name, amount_minor, amount_dzd, code:"B-741", proof_deadline }`
- `POST /v1/pay/:token/identity` `{ phone, turnstile_token?, device_fp?, google_id_token? }` → `{ state, otp_required, risk_level }` (يرفض 403 `blocked` مع `appeal:true` إن وُجد إدراج حظر نشط)
- `POST /v1/pay/:token/otp/send` `{}` → `{ sent:true, resend_in }`  ·  `POST /v1/pay/:token/otp/verify` `{ code }` → `{ verified:true }`
- `GET /v1/pay/:token/challenge` → `{ question:"ما هي السلعة أو الخدمة التي تدفع مقابلها الآن؟", options:[{id,label}×4], attempt, max_attempts }`
- `POST /v1/pay/:token/challenge` `{ option_id }` → `{ matched:true, state:"DEAL_MATCHED" }` | `{ matched:false, retry:true }` | `{ matched:false, retry:false, state:"REJECTED" }`
- `POST /v1/pay/:token/method` `{ method, buyer_name?, buyer_name_latin? }` → الكائن `pay` أعلاه + `state:"PAYMENT_PENDING"` (يفشل 403 `deal_not_matched` قبل المطابقة).
  - **CCP فقط — اسم المودِع (منع إيداع الطرف الثالث):** لا تُكشف بيانات الحساب قبل معرفة اسم صاحب الطلب وإملائه اللاتيني كما سيُطبع في خانة Donneur d'ordre. إن لم يكن للطلب اسم مسجَّل (من التاجر أو Google) يلزم `buyer_name` (اسمان على الأقل، حروف عربية أو لاتينية فقط، بلا أرقام/رموز، ويُسجَّل مصدره `declared`). إن كان الاسم المسجَّل غير لاتيني يلزم `buyer_name_latin` متّسقاً معه صوتياً (بوابة إدخال فقط). أخطاء 400: `name_required` | `name_invalid` | `name_mismatch`. الاستدعاء المتكرر لا يستبدل الاسم. يعيد `pay.donor_name_expected` (الإملاء اللاتيني المطلوب على الوصل). BaridiMob لا يتأثر.
  - الاسم يظهر في `GET /v1/pay/:token` لجلسة المشتري نفسه (`buyer_name`, `buyer_name_latin`) ولا يظهر لغيره.
- `POST /v1/pay/:token/ccp-proof` : جسم خام صورة (`Content-Type: image/jpeg|png|webp`، ≤ 3MB) → `{ state:"PROOF_RECEIVED"|"VERIFYING"|…, outcome }`
  - النتيجة `outcome`: `confirmed|retry|review|rejected|ignored`. `reasons` رموز عامة (`third_party_deposit`، `proof_already_used`، `proof_not_accepted`، `recapture_needed`، `pending_review`…) لا تكشف قواعد كشف التزوير. التفاصيل الجنائية (`evidence.verdict_code`, `checks`, `signals`, `restricted`) للتاجر/المشغّل فقط. انظر `docs/CCP-FORENSICS.md`.
- `GET /v1/pay/:token/status` → `{ state, state_reason?, proof_level?, assurance?, return_url? }` (للاستعلام الدوري كل 3–5 ث)
- `POST /v1/pay/:token/appeal` `{ message }` → `{ ok:true }`

## التاجر (جلسة أو مفتاح API) — `/v1/merchant/*`
- `POST /v1/auth/register` `{ email, password, name }` · `POST /v1/auth/login` `{ email, password }` → `{ csrf, user:{id,email,role,merchant_id}, merchant }` · `POST /v1/auth/logout` · `POST /v1/auth/sso` `{ assertion }` · `GET /v1/me`
- `GET|PUT /v1/merchant/settings` — `{ display_name, session_ttl_min, protection:{ turnstile, require_google, otp:"auto|always|never", max_challenge_attempts, ccp_policy:"auto|review", allow_masked_beneficiary }, webhook:{ url, secret? (يظهر مرة عند التوليد) }, sms_layer:bool(قراءة فقط: يضبطه المدير) }`
- `GET|POST /v1/merchant/accounts` `{ type:"rip"|"ccp", label, rip? (20 رقماً), ccp_number?, ccp_key?, holder_name, is_default }` · `DELETE /v1/merchant/accounts/:id`
- `POST /v1/merchant/payments` `{ amount_dzd|amount_minor, title, buyer_label?, buyer_name?, category, description?, methods?, account_id?, external_ref?, return_url?, metadata?, session_ttl_min? }` → 201 `{ id, pay_url, pay_token, state:"CREATED", expires_at, amount_minor, … }` (`pay_token` يُعاد مرة واحدة فقط)
- `GET /v1/merchant/payments?state=&q=&limit=&after=` → `{ items:[…], next }` · `GET /v1/merchant/payments/:id` → التفاصيل + `events[]` + `proofs[]` + `checks[]` + `sms?`
- `POST /v1/merchant/payments/:id/cancel` · `POST /v1/merchant/payments/:id/review` `{ decision:"approve"|"reject", note }`
- `GET /v1/merchant/payments/export.csv?from=&to=&state=`
- `POST /v1/merchant/devices/pairing-code` → `{ code, expires_at }` · `GET /v1/merchant/devices` · `DELETE /v1/merchant/devices/:id`
- `GET /v1/merchant/sms-events` · `POST /v1/merchant/sms-events/:id/resolve` `{ order_id }`
- `GET|POST /v1/merchant/api-keys` · `DELETE /v1/merchant/api-keys/:id`
- `GET /v1/merchant/subscription` → `{ plan, period:{start,end}, usage:{ops,limit}, features:{sms_layer,ccp} }` · `PUT` `{ plan_id }` · `GET /v1/merchant/usage`
- `GET /v1/merchant/stats` → `{ counts_by_state, success_rate, confirmed_minor_total, … }`

## محوّل الدفع (Payment Adapter) — مفتاح API
نفس `POST /v1/merchant/payments` عبر `POST /v1/payments` (يشترط `Idempotency-Key` ويقبل `external_ref` فريداً لكل تاجر)، `GET /v1/payments/:id`, `GET /v1/payments?external_ref=`.
**Webhook الصادر** إلى `webhook.url`: `POST` JSON `{ id:"evt_…", type, created_at, data:{ payment_id, external_ref, state, proof_level, amount_minor, currency, method, payee:{ rip|ccp_number }, transfer:{ txid_hash, transfer_at }, merchant_id } }` بترويسة `X-Sabyor-Signature: t=<epoch>,v1=<hex HMAC-SHA256(secret, t + "." + body)>`؛ الأنواع: `payment.transfer_confirmed` · `payment.settlement_verified` · `payment.rejected` · `payment.expired` · `payment.review_required`. إعادة محاولة أسّية حتى 12 مرة؛ المستقبِل يجب أن يزيل التكرار بـ`id`.

## الجهاز (Android)
- `POST /v1/device/pair` `{ code, name }` (بلا توقيع) → `{ device_id, secret }` (يظهر مرة واحدة)
- موقّعة: `GET /v1/device/config` → `{ sender_patterns:[…], body_hints:[…], min_app_version }`
- `POST /v1/device/events` `{ events:[{ eid (UUID فريد للحدث), amount_minor, sms_at (epoch ms), kind:"eccp_credit" }] }` → `{ accepted, duplicates, matched:[…] }` (لا نص رسالة خام، لا مرسل، لا رقم)
- `POST /v1/device/heartbeat` `{ app_version }` · `POST /v1/device/unpair` (إلغاء الربط من الجهاز)

## الإدارة (جلسة دور admin) — `/v1/admin/*`
`POST /v1/admin/bootstrap` (مرة واحدة بـ`X-Bootstrap-Token`) · `GET /v1/admin/overview` · `GET|PUT /v1/admin/merchants[/:id]` (status, plan_id, sms_layer, limits) · `GET /v1/admin/payments?state=` · `GET /v1/admin/review-queue` · `GET /v1/admin/reuse-attempts` · `GET /v1/admin/fraud-events` · `GET|POST|PUT /v1/admin/risk-list` · `GET /v1/admin/appeals` · `POST /v1/admin/appeals/:id/resolve` · `GET|PUT /v1/admin/settings` · `GET|POST|PUT /v1/admin/plans` · `GET /v1/admin/devices` · `DELETE /v1/admin/devices/:id` · `GET /v1/admin/audit?after=` · `GET /v1/admin/usage`

## واجهة التكامل مع SABYOR Apps (في `platform/api`)
`GET /v1/verify/catalog` · `POST /v1/verify/checkout` `{ product_id }` · `GET /v1/verify/orders/:id` · `GET /v1/verify/orders` · `GET /v1/verify/entitlements` · `POST /v1/verify/webhook` (توقيع) — تفاصيلها في `docs/INTEGRATION.md`.

## الوضع المتكامل (`DEPLOYMENT=integrated`)
- `POST /v1/auth/register` و`POST /v1/auth/login` (للتجار) ← 403 `managed_by_sabyor`. الدخول بـ`POST /v1/auth/sso {assertion}`؛ التأكيد يحمل لقطة الاشتراك.
- `POST /v1/platform/sync` (موقَّع `x-sabyor-signature: t=,v1=` بسرّ SSO): يطبّق لقطة `{sub,name,status,as_of,plan|null}`.
- `PUT /v1/merchant/subscription` و`/v1/admin/plans` (كتابة) و`PUT /v1/admin/merchants/:id` لخطة/حدود التاجر المتكامل ← 403 `managed_by_sabyor`.
- `entitled=0` ← إنشاء الطلبات 402 `subscription_required`. `/v1/me` يعيد `deployment` و`apps_url`.


**`buyer_name` عند إنشاء الطلب (اختياري، يُنصح به لـCCP):** الاسم الكامل المسجَّل لصاحب الطلب في متجرك (عربي أو لاتيني). هو مرجع مطابقة المودِع على وصل CCP، ويُسجَّل مصدره `merchant` ويراه التاجر والمدير في تفاصيل الطلب (`buyer_name`, `buyer_name_latin`, `buyer_name_src`). قيمة غير صالحة → 400 `validation_error`. بترتيب الأولوية: التاجر ثم الحساب Google (claim `name` عند تفعيل Google) ثم ما يعلنه المشتري. ترحيل الأعمدة الجديدة: `migrations/0002_ccp_forensics.sql` (غير مُطبَّق على أي قاعدة حيّة).
