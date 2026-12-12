# حزمة sabyor.com (Cloudflare Pages) — تجهيز بلا نشر

```
python3 scripts/sabyor/deploy/make-package.py       # dist/sabyor-pages/site + dist/sabyor-site.zip (dist/ خارج git)
python3 scripts/sabyor/deploy/verify-package.py     # 29 فحصاً ساكناً (بلا شبكة)
NODE_PATH=/opt/node-tools/node_modules node scripts/sabyor/deploy/test-package.js   # 61 فحصاً بمتصفح حقيقي + اختبار _worker.js
```
- يبني الموقع بـ`SABYOR_BASE=https://sabyor.com` و`SABYOR_PANEL_URL=https://alyssumdz.com/admin.html`، ويبقى التسجيل العام مغلقاً. المخرجات الحية `lp/saber-digital-pro` لا تتغير (`build.py --check` يثبت ذلك).
- يضيف: `robots.txt` و`sitemap.xml` (3 لغات + hreflang) و`404.html` ثلاثي اللغات و`_worker.js` (www ← 301 إلى النطاق الأساسي + رؤوس الأمان والتخزين المؤقت و`noindex` للحساب واللوحة والمعاينات). الصور والخطوط الثابتة تُنسخ من `lp/saber-digital-pro/assets`.

## النشر (يلزمه إذنك؛ لا يتم من هذه الجلسة)
رفع الأصول الثابتة عبر وسيط الجلسة يفشل (رمز الرفع المؤقت)، فيُنشر من جهازك أو من CI:
- **لوحة Cloudflare:** Workers & Pages ← `sabyor` ← Create deployment ← ارفع `dist/sabyor-site.zip` (يحتوي `_worker.js`).
- **سطر الأوامر:** `npx wrangler pages deploy dist/sabyor-pages/site --project-name sabyor --branch main` (برمز بصلاحية Pages:Edit).
- المشروع `sabyor` موجود وفيه الآن صفحة «قريباً» مؤقتة؛ النشر الإنتاجي يستبدلها.

## ما لا تغطيه الحزمة
Redirect URLs في Supabase (P3)، تحويل `alyssumdz.com/lp/saber-digital-pro/*` (P4.3)، وضع SSL Full (strict)، وفتح التسجيل العام (شروطه: قالبا البريد وSMTP وحماية كلمات المرور المسرَّبة).

## النشر التلقائي (GitHub Actions)
`.github/workflows/sabyor-pages.yml`: عند أي تعديل في `scripts/sabyor/**` أو أصول الموقع يبني ويفحص ويختبر دون أسرار. النشر **يدوي فقط**: Actions ← sabyor-pages ← Run workflow على `main` مع `deploy=true`.
1. Settings ← Secrets and variables ← Actions: أضف `CLOUDFLARE_API_TOKEN` (Account ← Cloudflare Pages ← Edit فقط) و`CLOUDFLARE_ACCOUNT_ID`.
2. (مستحسن) Settings ← Environments ← `sabyor-production` ← Required reviewers: نفسك؛ فلا يُنشر إلا بموافقتك.
3. بعد النشر يفحص المسار: `/` و`/ar/` و`/robots.txt` بـ200، و`www` ← 301، ووجود canonical (أي أن الموقع الكامل حلّ محل الصفحة المؤقتة).
