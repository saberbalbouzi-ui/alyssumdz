# معمارية SABYOR Verify

```
المشتري ──► /pay/#token ──► [Verify Worker]──D1 (vf_*)──R2(اختياري: وصولات CCP)
                               ▲   │ cron كل دقيقة: انتهاء، إعادة Webhooks، مطابقة SMS، احتفاظ
 Cloudflare Email Routing ─────┘   │
 (pay-*@mail.domain → email())     └─► Outbox ──► POST موقَّع ──► SABYOR Apps (/v1/verify/webhook)
 Android (ECCP) ── HMAC جهاز ──►/v1/device/*                          │
 التاجر/الإدارة ── جلسة+CSRF أو مفتاح API ──►/v1/merchant|admin/*      ▼ منح الاستحقاق (wallet/pv_entitlements)
```

## مبادئ
1. **الفصل:** محرك Verify لا يعرف جداول أو أسماء المنصة (يضمنه اختبار آلي في `verify-e2e`). المنصة لا تعرف البريد/DKIM/OCR.
2. **آلة حالات مركزية** (`src/core/states.js`): لا قفز؛ كل انتقال = دفعة D1 واحدة (UPDATE بتحكم تفاؤلي `seq`+`state` + حدث + outbox) ← ذرّية.
3. **txid ذرّي:** إدخال `vf_txids` (UNIQUE لكل تاجر) في الدفعة نفسها التي تؤكد الطلب؛ التعارض يتراجع بالكامل.
4. **مبالغ بالسنتيم الصحيح** (`amount_minor`)، المبلغ الأصلي دون سنتيمات مميزة.
5. **خصوصية:** الهاتف/البصمة/txid تُخزَّن HMAC فقط؛ الأسرار AES-GCM؛ سجلات التدقيق غير قابلة للتعديل (triggers).
6. **أصالة البريد:** DKIM ذاتي (rsa-sha256) + مجال موقِّع ضمن `trusted_sender_domains` ومتوافق مع From؛ Authentication-Results الخارجية فقط إن فُعّل `accept_upstream_auth`. تعذّر الإثبات ← `soft_fail`/مراجعة لا تأكيد.
7. **الانتهاء:** إثبات مرسل قبل المهلة ووصل متأخراً (≤ `late_grace_min`) يُقبل من حالة `EXPIRED`.

## جداول `vf_*` (الملف `schema.sql`)
تجار/مستخدمون/جلسات/مفاتيح API، `vf_orders` + `vf_order_events` (غير قابل للتعديل)، `vf_txids`، `vf_challenges`، `vf_risk_list` + `vf_appeals`، `vf_otp`، `vf_devices` + `vf_sms_events`، `vf_ccp_receipts`، `vf_outbox` (Webhooks)، `vf_plans`/`vf_usage`، `vf_settings`، `vf_audit`.

## جانب SABYOR Apps (`platform/api`)
جداول `pv_catalog, pv_orders, pv_events, pv_entitlements, pv_fin_log` (هجرة `0007_verify.sql`). دورة: `PAYMENT_CREATED → PAYMENT_PENDING → TRANSFER_CONFIRMED → ENTITLEMENT_PROCESSING → ENTITLEMENT_GRANTED` (+ `ENTITLEMENT_FAILED`, `PAYMENT_REJECTED`, `PAYMENT_EXPIRED`). تأكيد التحويل ومنح الاستحقاق حدثان منفصلان في `pv_fin_log` (غير قابل للتعديل). شحن المحفظة عبر `ctx.wallet.topup` على الدفتر القائم (قيد مزدوج، ref `pv:<order>` فريد) — استثناء موثّق وحيد لقاعدة عدم لمس الدفتر من وحدة أخرى.

## الوضع المتكامل (نطاق الإطلاق) والفصل المستقبلي
- `DEPLOYMENT=integrated` (الافتراضي): لا تسجيل ولا دخول بكلمة مرور للتجار، ولا باقات أو اشتراكات أو محفظة داخل الخدمة. الهوية = حساب المنصة؛ يصل التاجر بتأكيد SSO موقَّع (HMAC، `aud=sabyor-verify`، `jti` أحادي، ≤10 دقائق) يحمل **لقطة الاشتراك**: `{sub,name,status,as_of,plan{id,name,ops_limit,ccp,sms_layer,period_*}|null}`.
- الاشتراك مصدره المنصة وحدها: باقة `verify_*` في `pv_entitlements` (تُشترى من الكتالوج المركزي). تُرسَل اللقطة أيضاً خادمياً `POST /v1/platform/sync` (موقَّعة، نافذة 300 ث، `as_of` متزايد فلا ارتداد) عند المنح وعند التغيّر/الانتهاء (cron). بلا باقة ⇒ `entitled=0`: يبقى الاطلاع على السجل ويتوقف إنشاء الطلبات (402).
- إيقاف المنصة للمستأجر يوقف تاجره؛ إيقاف مشغّل Verify لسوء الاستخدام لا يرفعه تحديث المنصة.
- الفصل المستقبلي (`DEPLOYMENT=standalone`، كود قائم ومختبَر لكنه معطّل ولا يُطلق): تسجيل تجار وباقات `vf_plans` ولوحة ذاتية — دون إعادة بناء المحرك.
