# الأمن والخصوصية
- مصادقة: جلسة HttpOnly/Secure/SameSite=Strict + CSRF + فحص Origin؛ مفاتيح API بنطاقات؛ توقيع جهاز Android HMAC مع nonce أحادي ±300 ث؛ SSO بـjti أحادي.
- عزل التجار في كل استعلام (`merchant_id`)؛ اختبارات تسلل أفقي في `security.test.mjs`.
- Webhooks صادرة: `X-Sabyor-Signature: t=,v1=HMAC(secret, t.body)`؛ واردة (المنصة): تحقق بزمن ثابت + نافذة + dedupe.
- حدّ معدل للمشتري/العام/OTP؛ CSP صارم في الواجهات؛ هروب XSS؛ استعلامات مُعلَّمة فقط.
- قائمة المخاطر ليست حظراً مطلقاً: مصدر، تاريخ، انتهاء، وتظلّم (`vf_appeals`)؛ الخطأ الواحد في سؤال المطابقة لا يحظر.
- الاحتفاظ: تدقيق 3 سنوات، وصولات CCP وعناوين البريد المؤقتة تُحذف بسياسة الاحتفاظ؛ لا يُخزَّن نص SMS الخام (المبلغ والوقت فقط).
- الأسرار: `HASH_KEY SEAL_KEY SSO_SECRET BOOTSTRAP_TOKEN TURNSTILE_SECRET OTP_TOKEN OCR_TOKEN` عبر `wrangler secret put` — لا شيء في المستودع.
- CSP لأداة Google: `style-src https://accounts.google.com/gsi/style`، `connect-src` و`frame-src https://accounts.google.com/gsi/`.
