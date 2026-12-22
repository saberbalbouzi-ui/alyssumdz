# التشغيل والنشر (مكتوب ولم يُنفَّذ — يلزم إذن صريح مستقل)
1. `wrangler d1 create sabyor-verify` ثم ضع `database_id` في `wrangler.toml`، `wrangler d1 execute sabyor-verify --file=schema.sql`.
2. `wrangler secret put` للأسرار في SECURITY.md (ومنها `SSO_SECRET` المشترك مع المنصة، و`VISION_SECRET` المطابق لـ`VERIFY_VISION_SECRET` في دالة Supabase `verify-vision`؛ الدالة تحمل `GEMINI_API_KEY` المركزي ولا مفتاح Google في Worker)؛ اضبط `PUBLIC_URL`, `MAIL_DOMAIN`.
3. Cloudflare Email Routing: وجّه `*@mail.<domain>` (catch-all) إلى Worker `sabyor-verify`؛ فعّل DNS لـMX.
4. `wrangler deploy`. أنشئ مدير بـ`X-Bootstrap-Token` ثم عطّله بإزالة السرّ.
5. من الإدارة: أضف `trusted_sender_domains` الفعلية لـBaridiMob بعد فحص رسائل حقيقية، وحدّد خطط الاشتراك.
6. المنصة: أضف متغيرات `VERIFY_*` وطبّق `migrations/0007_verify.sql` على D1 المنصة، ثم أنشئ الكتالوج.
7. الرجوع: أبقِ `VERIFY_API_URL` فارغاً لتعطيل التكامل فوراً دون مسّ بقية المنصة.
