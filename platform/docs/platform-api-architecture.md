# معمارية API المنصة (MVC موجّه للـAPI) — الركيزة 2

**القرار (على معايير لجنة الخبراء):** Worker واحد على Cloudflare + D1، **طبقات صارمة** بدل PHP/MySQL (ملاءمة لبقية بنيتنا: بوابة الشحن، الموزّع، Supabase للهوية). كل وحدة (module) قابلة للتركيب والاختبار منفصلة، ولا وحدة تلمس جداول وحدة أخرى — التواصل بالأحداث فقط.

## الطبقات (`platform/api/src`)
| الطبقة | أين | المسؤولية |
|---|---|---|
| Router | `core.js` `createPlatform` | مطابقة المسار، المصادقة (`public`/`tenant`/`admin`)، النطاق `scope`، حدّ المعدّل، أخطاء موحّدة `{error:{code,message,fields?}}` |
| Controller | `modules/*.js` ← `routes(r, ctx)` | تحقق من المدخلات وتحويلها إلى استدعاءات الخدمة؛ لا منطق أعمال |
| Service | دوال نقية مثل `scoreOrder` | منطق الأعمال بلا قاعدة بيانات ولا شبكة (تُختبر مباشرة) |
| Repository | استعلامات SQL داخل الوحدة | الوصول إلى D1 فقط؛ `tenant_id` في كل استعلام |
| Adapter | `ctx.fetchFn` + ملف الوحدة | خدمات خارجية (Meta/TikTok/WhatsApp/…) |
| Event bus | `ctx.emit` + جدول `pf_events` + `cron()` | صندوق صادر (outbox) بإعادة محاولة [60,300,1800,7200,43200]ث؛ الوحدات تشترك بـ`on:{نوع_الحدث}` |

عقد الوحدة: `{ id, routes(r, ctx), on?: {حدث: handler}, cron?(ctx) }`. مستأجر ← مفاتيح `pk_live_/pk_test_` بنطاقات `وحدة:إجراء` (مثل `fraud:check`) أو `*`؛ مفتاح الاختبار لا يكتب بيانات. إدارة المزوّد `/admin/*` برمز `ADMIN_TOKEN` (يمرّ عبر دالة Supabase تتحقق `is_saas_admin` كما في `ship-admin`) وكل إجراء إداري في `pf_audit`.

## الأمان والخصوصية (القانون 18-07)
- لا هاتف ولا IP ولا بصمة جهاز صريحة تُخزَّن: بصمات HMAC-SHA256 بسرّ `PLATFORM_SECRET` (تدويره = فقدان الربط بين الفحوص السابقة، مقبول).
- البلاغات المشتركة تكشف **عدد التجّار المبلِّغين فقط** لا هويتهم ولا أسبابهم؛ المستأجر يسحب بلاغاته (`DELETE /v1/fraud/report/:phone`)، والمزوّد يمحو كل أثر لرقم (`POST /admin/fraud/erase`) عند طلب صاحبه؛ احتفاظ تلقائي: فحوص 90 يوماً، بلاغات 365.
- كل شيء يُهرَّب عند العرض؛ أخطاء الداخل لا تُسرَّب؛ جسم ≤256KB؛ حدّ معدّل لكل IP ولكل مفتاح ولمحاولات المصادقة الفاشلة.

## خارطة الوحدات (الركيزة 2) — كلها مبنية ومُختبرة بمحاكاة؛ **لا شيء منها منشور بعد**
| الوحدة | الملف | ما تفعله | اختبارات |
|---|---|---|---|
| `antifraud` | `modules/antifraud.js` | تقييم خطر الطلب (هاتف، اسم، تكرار، بصمة جهاز، IP، بلاغات مشتركة، مبلغ شاذ) + بلاغات + حق المحو. بصمات HMAC فقط | `platform.test.mjs` (50) |
| `platform` (نواة) | `modules/platform.js` + `core.js` | `POST /v1/events` موحّد (idempotent)، `GET /v1/events` (ترقيم بمؤشر لمشغّلات Zapier)، تكاملات المزوّدين بأسرار مشفّرة، مفاتيح عامة `pk_pub_` + CORS بقائمة أصول، `Idempotency-Key`، OpenAPI تلقائي | `core-modules.test.mjs` (52) |
| `capi` | `modules/capi.js` | Meta CAPI + TikTok Events API + Snapchat CAPI من الخادم عند `order.created`/`order.confirmed`؛ تجزئة SHA-256 حسب تطبيع كل منصة؛ `event_id` ثابت لإزالة التكرار مع بكسل المتصفح؛ إعادة المحاولة للمزوّد الفاشل فقط | `core-modules` |
| `hooks` | `modules/hooks.js` | webhooks صادرة موقَّعة (HMAC + طابع زمني) لأي حدث أو نمط `order.*` مع إعادة محاولة — تغذّي Zapier/Make/n8n | `core-modules` |
| `digital` | `modules/digital.js` | ملفات رقمية: روابط بمدة وعدد تنزيلات محدودين (الرمز 256 بتاً مجزّأ، العدّ ذرّي ويُردّ عند فشل المصدر)، موقع الملف مشفّر، بريد تلقائي عند `payment.confirmed` (يلغي المنحة ويعيد الحدث إن فشل البريد) | `commerce-modules.test.mjs` (53) |
| `whatsapp` | `modules/whatsapp.js` | قالب تأكيد معتمد عند `order.created` + استقبال ردّ «نعم/لا» (توقيع `X-Hub-Signature-256` على الجسم الخام) ← `order.customer_confirmed/cancelled` | `commerce-modules` |
| `sheets` | `modules/sheets.js` + `sheets/Code.gs` | المنصة ← الجدول (صف لكل طلب عبر Apps Script) والجدول ← المنصة (`order.sheet_update`) لمركز الاتصال | `commerce-modules` |
| `ab` | `modules/ab.js` | اختبار A/B أصلي: توزيع حتمي بهاش الزائر، مشاهدة/تحويل مرة واحدة، اختبار z لنسبتين مع حدّ أدنى للعينة | `growth-modules.test.mjs` (46) |
| `ai` | `modules/ai.js` | توليد نص صفحة هبوط (دارجة/فرنسية/إنجليزية/فصحى، 1–3 نسخ) عبر نموذج المستأجر؛ محث صارم يمنع الوعود العلاجية والآراء والأرقام المختلقة + كاشف ادعاءات + تنظيف HTML + حصة يومية | `growth-modules` |
| `carts` | `modules/carts.js` | سلال متروكة: التقاط من المتجر بمفتاح عام (`cart:capture`) **بموافقة صريحة `consent:true`**، الهاتف مشفّر + بصمة HMAC (صف لكل رقم)، يصير `recovered` تلقائياً عند `order.created` لنفس الرقم، قائمة للتاجر بعمر أدنى 15 دقيقة، محو برقم الزبون (18-07)، احتفاظ 30 يوماً | `carts.test.mjs` (25) |
| `payments` | `modules/payments.js` | **M1** دفع إلكتروني عبر Chargily Pay V2 (موثّق من dev.chargily.com): `POST /v1/payments/checkouts` (يُعاد الرابط نفسه للمبلغ ذاته، يرفض المدفوع)، إشعار موقّع `signature`=HMAC-SHA256(المفتاح السرّي، الجسم الخام)، تطابق المبلغ إلزامي قبل التأكيد، أحداث `payment.confirmed|failed|cancelled|mismatch` | `payments.test.mjs` (29) |
| `sms` | `modules/sms.js` | **M4** SMS بمحوّل HTTP عام (الرابط/التوثيق/أسماء الحقول من إعداد المستأجر فيعمل مع أي مزوّد REST)، قوالب لكل حدث `{name} {order_id} {total} {tracking}`، **رصيد شرائح لكل مستأجر** (خصم ذرّي قبل الإرسال، ردّ عند الفشل، دفتر حركات، شحن من المزوّد `POST /admin/tenants/:id/sms-credits`)، فريد لكل (حدث، نوع)، نافذة 08–21 توقيت الجزائر (تؤجَّل خارجها)، حدث `sms.credit_empty` | `sms.test.mjs` (26) |
| `commerce` | `modules/commerce.js` | **M7** كتالوج + مخزون + طلبات لكل مستأجر (`store_id`=tenant): `PUT /v1/catalog/products|coupons` (مزامنة من اللوحة)، `POST /v1/orders` (مفتاح عام `order:create`) يعيد التحقق من أسعار الأسطر (سعر الـSKU أو وحدة عرض معرّف)، المجموع، الكود، رسم التوصيل ضمن نطاق، والمخزون؛ **`order_mode=observe`** (افتراضي: يقبل ويعلّم) أو **`enforce`** (يرفض المخالف ويحجز المخزون ذرّياً بخصم مشروط وتعويض عند فشل سطر، ويعيد المحجوز عند `order.cancelled` مرة واحدة)؛ يصدر `order.created` بمعرّف المرجع فتعمل بقية الوحدات | `commerce.test.mjs` (34) |
| `sources` | `modules/sources.js` | **الهَب المركزي** (v1.89.165): يسحب طلبات متاجر Shopify (REST Admin) وWooCommerce (REST v3) وجداول Google (CSV عام) للقراءة فقط عبر cron، أسرار مشفّرة وهاتف/عنوان مشفّران، مزامنة تزايدية بصمة لكل طلب، قائمة موحّدة وإحصاءات اليوم/7/30 يوماً لكل متجر، تعليم «مستورد»؛ لا يصدر `order.*` | `sources.test.mjs` (68) |
| `sourcing` | `modules/sourcing.js` | **ماسح المنتجات المربحة**: cron يجلب يومياً منتجات AliExpress المخفّضة (Affiliate API، توقيع sha256) ويفحص سعر السوق الجزائري (Ouedkniss: متوسط أرخص 3) ويقيّم الربح بإعدادات كل متجر ويرفع تنبيهات؛ جداول `sc_*` (الكتالوج وسعر السوق عامان مشتركان، والإعدادات والتنبيهات لكل متجر). نطاقا `sourcing:read`/`sourcing:write`. التفعيل: `platform/docs/sourcing.md`. |
| `wallet` | `modules/wallet.js` | **Core Wallet & Ledger** (v1.89.233): دفتر قيد مزدوج + ضمان + إيداع/سحب + رسوم + رصيد إعلانات بالدولار — انظر القسم أدناه | `wallet` (73) |

### «بلا واجهة» ومتعدد القنوات (Headless / Mobile-first)
كل ما سبق REST/JSON خالص: ترقيم بمؤشر (`limit/after`)، أخطاء موحّدة، `Idempotency-Key` لإعادة الإرسال عند ضعف الشبكة، OpenAPI على `/openapi.json`، ومفاتيح بنطاقات (تطبيق Android للتاجر بمفتاح `events:read` + `integrations:*`؛ ومتصفح الزائر بـ`pk_pub_`). **نقطة البيع (POS)** تحتاج نموذج بيانات للطلبات والمخزون داخل المنصة (اليوم تبقى الطلبات في Supabase/PHP) — تُبنى كوحدة `orders` عند بدء الخلفية متعددة المستأجرين؛ لا تُحاكى هنا.

## النواة والوحدات والناقل (Core ← Satellites ← Event Bus) — مراجعة v1.89.233
**المبدأ (طلب صاحب المتجر):** النواة وحدها تملك الهوية والأموال، والوحدات «تطلب» منها وتتواصل بالأحداث فقط؛ تعطيل وحدة لا يكسر غيرها.

| الطبقة | ما يقوم بها اليوم | الحالة |
|---|---|---|
| **Auth & Tenant** | `pf_tenants` + مفاتيح بنطاقات + أصول مسموحة + تدقيق (`core.js`)؛ اشتراكات SaaS ودورة الإغلاق في Supabase (`platform/sql/schema.sql`) | مبني؛ **الاشتراك لم يُنقل بعد إلى المنصة** (يُقيَّد رسمه يدوياً عبر `POST /admin/wallet/:tid/fee`) |
| **Module switch (جديد)** | `settings.modules_off` لكل مستأجر: `PUT /admin/tenants/:id/modules {off:[…]}`؛ `GET /v1/modules`. وحدة معطّلة ← مساراتها 403 `module_disabled` ولا تستقبل أحداث ذلك المستأجر (تُعلَّم منجزة فلا تُعاد عند التفعيل لاحقاً). `admin` و`platform` لا تُعطَّلان | مبني ومُختبر |
| **Wallet & Ledger (جديد)** | `modules/wallet.js`: دفتر قيد مزدوج غير قابل للتعديل (`wl_tx`/`wl_legs`، مجموع الأرجل صفر لكل عملة، الأرصدة المخزَّنة نسخة منه، حسابات المستأجر لا تنزل تحت الصفر)، ضمان escrow، إيداع، سحب بمراجعة، رسم المنصة (نسبة + ثابت)، رصيد إعلانات بالدولار، قيد الاشتراك | مبني ومُختبر (73 فحصاً)؛ **بلا واجهة في اللوحة بعد** |
| Storefront | `commerce` (كتالوج/مخزون/طلبات + تحقق خادمي) + `carts` + `payments` + `digital` | مبني |
| Logistics | بوابة الشحن `platform/gateway` (محوّلات وwebhooks وبوليصات) + `AdminDispatch` في اللوحة | **خدمة مستقلة: لا تصدر بعد أحداثاً إلى ناقل المنصة** (`order.shipped/delivered` تأتي من اللوحة عبر `PlatformSync`) |
| Call Center (CRM) | في اللوحة (`admin-callcenter.js` + الأدوار + `audit_perf`) وليس وحدة منصة؛ المنصة تغذّي الجداول عبر `sheets` و`whatsapp` | **ثغرة معلومة:** لا طابور مؤكِّدات على المنصة (يعمل الآن لمالك المتجر داخل اللوحة) |
| Marketing/Agency | `ads` + `adsoauth` (إنفاق Meta/TikTok وربط OAuth) + `capi` (بكسلات من الخادم) + الآن رصيد الدولار والقيد على Master BM في المحفظة | الربط الآلي مع Business Manager الرئيسي (إسناد الحسابات للمستأجرين، فاتورة Meta) **غير مبني** — الإنفاق الفعلي يُقيَّد يدوياً `ads-spend` |

### الأحداث (Event Bus) — من يُصدر ومن يستمع
`pf_events` (صندوق صادر، معالجة مستقلة لكل وحدة، إعادة محاولة بتباعد، `extId` يمنع التكرار).
| الحدث | يصدره | يستمع إليه |
|---|---|---|
| `order.created` | `commerce` · المتجر/اللوحة عبر `/v1/events` | `antifraud`·`capi`·`whatsapp`·`sms`·`sheets`·`carts`·`hooks` |
| `order.confirmed/shipped/delivered/cancelled/failed` | اللوحة (`PlatformSync`) | `commerce` (الحالة والمخزون) · **`wallet` (delivered=تحرير الضمان، cancelled/failed=استرداد مستحق)** · `capi`·`sms`·`sheets`·`hooks` |
| `payment.confirmed/failed/cancelled` | `payments` (Chargily، `extId` يبدأ بـ`chargily:`) | **`wallet` (يحجز الضمان؛ لا يقبل إلا حدثاً داخلياً موثوقاً، لا حدثاً يرسله التاجر)** · `digital`·`sms`·`hooks` |
| `wallet.deposit/escrow_held/escrow_released/refund_due/withdrawal_requested/withdrawal_paid/withdrawal_rejected/ads_topup` | `wallet` | `hooks` (Zapier/Make) — جاهزة لاستماع `sms/whatsapp` لاحقاً |
| `ads.token_expiring/expired` | `adsoauth` | (لا مستمع بعد — اقتراح: واتساب المنصة) |

### المحفظة: قواعد لا تُكسر
- **الأموال لا يلمسها غير `wallet.js`** (دالة `post` الوحيدة التي تكتب الأرجل). وحدة أخرى تريد حركة مال ← تصدر حدثاً.
- **الضمان لا يبدأ إلا من أموال مرّت فعلاً بالمنصة** (دفع إلكتروني). الدفع عند الاستلام تحصّله شركة التوصيل وتصرفه للتاجر خارج المنصة، فلا ضمان له ولا رصيد (تسجيله «متوقعاً» بلا مال حقيقي كان سيشوّه الأرصدة).
- التحرير يحصل عند `order.delivered`؛ **إثبات التسليم يقدّمه التاجر حالياً** (حدث من اللوحة). لتشديده: أصدر `order.delivered` من بوابة الشحن (حالة الشركة) بدل التاجر.
- كل مبلغ صحيح بأصغر وحدة (دج، سنت)؛ كل مرجع `ref` فريد لكل مستأجر فلا يتكرر قيد.
- **فحص التوازن:** `GET /admin/wallet/summary` ← `balanced` (مجموع كل الأرصدة لكل عملة = 0).
- ما لم يُبنَ: دفع الصرف الفعلي للسحب (يدوي ثم «تأكيد صرف»)، سعر الدولار يحدّده المزوّد يدوياً (`usd_rate` يشمل هامشه)، نقل الأموال بين مستأجرين، وواجهة المحفظة في اللوحة.

## ما لم يُنجز / حدود صريحة
- **نُشرت** على `https://api.alyssumhub.fyi` (Worker + D1 + cron كل دقيقة) وتحقّقنا حياً من المصادقة والفحص والأحداث والمفتاح العام/CORS؛ **لم تُربط بالمتجر بعد**، وبقية الاختبارات بمحاكاة D1 (201 فحص).
- **صيغ المنصات الخارجية غير مُجرَّبة على حسابات حقيقية**: Meta CAPI وTikTok Events API وSnapchat CAPI وWhatsApp Cloud API وResend بُنيت من الوثائق العامة وتُراجع بـ«حدث اختبار» (`test_event_code`) قبل أي إنفاق؛ نقطة Snapchat (`tr.snapchat.com/v3/<pixel>/events`) أقلّها يقيناً.
- **R2** (ملفات المنتجات الرقمية) غير متاح برمز Cloudflare الحالي؛ حتى يُفعَّل تعمل الروابط الخارجية https (مثل تخزين موقّع) فقط.
- WhatsApp: القوالب يعتمدها Meta ويلزم حساب Business؛ ولا ردّ آلي حرّ خارج نافذة 24 ساعة.
- Google Sheets عبر Apps Script (حدود حصة Google): مناسب لمئات الطلبات يومياً لا آلافها.
- معايرة أوزان التقييم تحتاج بيانات حقيقية (الأوزان الحالية تقديرية من قواعد خبرة)؛ يُنصح بتشغيلها أولاً بوضع «مراجعة» لا «حجب».
- حدّ المعدّل على D1 مبدئي (نافذة بجدول)؛ يُستبدل بـDurable Objects/KV عند الحمل.
- بصمة الجهاز تُحسب في المتصفح (ليست دليل هوية)، وقابلة للتحايل.


## أحداث الشحن من البوابة إلى الناقل (v1.89.237)
`platform/gateway` يخزّن عند كل انتقال حالة (`advance`) صفاً في `gw_bus` (فريد `(tenant, ext_id)` = `<status>:<platformRef>`) ويرسله في `cron()` عبر Service Binding إلى `POST /admin/events` في المنصة (الرمز الإداري `PLATFORM_ADMIN_TOKEN`، الفاعل `gateway`). المنصة تحوّل `site_ref` إلى مستأجر وتُصدر الحدث بـextId `gw:<id>` وبياناته `source:"carrier"`. مرجع الطلب: `order.platformRef` الذي تضعه اللوحة في `gwPayload` (`extra["🔗 مرجع"]` أو رقم الطلب) وإلا `reference`. إعادة المحاولة 60ث/5د/30د/2س/12س؛ 4xx (غير 429) نهائي. طرود `sandbox` ومستأجرو البوابة بلا `site_ref` لا يصدرون. المحفظة: `order.delivered` من البوابة يحرّر الضمان دائماً، ومن التاجر فقط إن لم يُفعَّل `require_carrier` (`PUT /admin/wallet/:tid/settings {require_carrier:true}`)؛ `order.returned` يسترد الضمان.
