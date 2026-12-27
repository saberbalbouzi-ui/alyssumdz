# جدول الفصل التام Sabyor ↔ ALYSSUM (وضع التنفيذ)

**الحالة 2026-12-26.** المرجع: `FULL-SEPARATION-PLAN.md` و`S2-THREE-TRACK-SEPARATION.md`. القاعدة الحاكمة: **sabyor هي المنصة العليا؛ ALYSSUM مستأجر مميّز (owner)**؛ الخطة المجانية؛ استمرار الموقع واللوحة في كل خطوة (توسيع ← ترحيل ← تقليص، فحص صحة قبل/بعد، تراجع جاهز).

## سياسة المصدر (تُنفَّذ من الآن)
- **`saberbalbouzi-ui/sabyor` هو بيت تطوير المنصة.** كل تطوير جديد للمنصة يتم هناك.
- **`alyssumdz` يبقى مصدر متجر أليسوم وملفاته المشتركة** (`admin.html`, `admin-*.js`, `pagebuilder*`…). الفرع `TASK01` **لا يُدمج** ويبقى سجلّاً؛ محتواه كله في `sabyor`.
- **المزامنة (مُنفَّذة):** `scripts/sabyor/sync/shared-drift.py` + `shared-drift.yml` أسبوعياً (الاثنين 05:41 UTC) يقارن 3083 مساراً مشتركاً بثلاث نقاط (alyssumdz@main الآن، sabyor الآن، alyssumdz عند الفصل `e2fdaf434`) ويصنّف: `synced | sabyor-only | PORT | CONFLICT | sabyor-new | removed`. لا نقل تلقائي: `PORT` يُنقل يدوياً بقرارك ثم يُسجَّل في `acknowledged.json`. حالياً: **3036 synced، 34 sabyor-only، 13 sabyor-new، 0 PORT، 0 CONFLICT**. اختباره 6/6 في CI.

## الجدول
| # | الخطوة | المسار | المنفِّذ | يعتمد على | حالة |
|---|---|---|---|---|---|
| F0 | Cloudflare: رموز مفصولة، `sabyor-web` من مستودع sabyor، الدومينان، SSL | CF | أنا | — | **منجز** |
| F1 | GitHub: مستودع sabyor عام + CI + نشر Pages | GH | أنا | — | **منجز** |
| F2 | Supabase: `alyssum` (21 جدول رقية) و`sabyor` (13 `saas_*`) + views + اختبار حي | SB | أنا | — | **منجز ومُختبَر بشرياً** |
| F3 | قناة التحديث: عاكس موثَّق + الافتراضي للحزم الجديدة | GH | أنا | F1 | **منجز** |
| F4 | سياسة المصدر + تقرير التباعد الأسبوعي | GH | أنا | F1 | **منجز (هذه الوثيقة)** |
| F5 | **محرّك نشر المواقع في sabyor:** أسرار `SUPABASE_SERVICE_KEY` وما يلزم إلى مستودع sabyor، تجربة `publish-site.yml` هناك بموقع تجريبي | GH+SB | **أنت** (أسرار) ثم أنا (تجربة) | F1 | **مطلوب منك: إضافة الأسرار** |
| F6 | تحويل تذاكر النشر/اللوحة إلى sabyor وتعطيل `publish-site.yml` و`sabyor-pages.yml` في alyssumdz | GH | أنا | F5 ناجح | **منجز 2026-12-27** (حُذف الملفان من `main`؛ النشر من sabyor مُثبَت بموقعين+موقع إنتاج دخان) |
| F7 | تنظيف `alyssumdz@main` **مباشرة** — **(أ) منجز 2026-12-27** (`platform/{d1-poc,tenancy,sabyor-router}` + خطوة CI؛ `8eb8c648e`)؛ (ب،ج) باقيان؛ (بلا دمج TASK01): (أ) المجلدات المعزولة `platform/{d1-poc,tenancy,sabyor-router}` + خطوات CI المرتبطة، (ب) `platform/verify` مع تعديل اختبارات `platform/api`، (ج) `docs/architecture`, `docs/pilots`, `scripts/sabyor` مع نقل ما يلزم | GH | أنا | F4، قرارك على (ب،ج) | بعد F6 |
| F8 | المسارات الحيّة المقدَّمة من alyssumdz.com: `saas/*` (كونسول قديم) و`lp/saber-digital-pro` و`saas/landing`: تحويل الروابط إلى sabyor.com ثم حذفها (تتطلب أن أنقل ما تعتمد عليه `gen-landing.py`/`gen-tool-pages.py`) | GH | أنا | F7 | بعد F7، **بموافقتك على كسر الروابط القديمة** |
| F9 | حذف Pages `sabyor-site` القديم و`sabyor` (sabyor.pages.dev) في Cloudflare | CF | أنا (بإذنك لأنه حذف مورد) | استقرار `sabyor-web` أسبوعاً (≈2027-01-02)؛ وقياس حركة `sabyor.pages.dev` | مؤجَّل لتاريخه |
| F10 | إلغاء/تقييد الرمز الواسع القديم في Cloudflare | CF | **أنت** | — | **مطلوب منك الآن (يُنصح بتحديد 7 أيام انتهاء)** |
| F11 | تقوية `sabyor.com`: Always HTTPS + TLS ≥1.2 | CF | **أنت** (لوحة CF؛ رمزي بلا صلاحية الإعدادات عمداً) | — | مطلوب منك |
| F12 | (اختياري لاحقاً) `saas_*` → عزل أقوى، أو مشروع Supabase مستقل عند الربح | SB | — | قرارك | غير مجدول |

## ما تحتاجه من جهتك لتبدأ تطوير المنصة
1. **F5:** ضع الأسرار في `Settings → Secrets and variables → Actions` لمستودع `sabyor` (القيم نفسها الموجودة في alyssumdz؛ أنا لا أقرؤها): `SUPABASE_SERVICE_KEY` وأي سرّ آخر يذكره `publish-site.yml` (أعطني أسماءها فقط إن أردت مراجعة القائمة).
2. **F10 و F11** من لوحة Cloudflare.
3. للتطوير نفسه لا تنتظر شيئاً: ابدأ في `sabyor`؛ ما تبقّى تنظيف لا يعيق.

## مخاطر معلومة
- مسار النشر (F5/F6) هو الوحيد الذي يلمس عملاء مستقبليين؛ لا عملاء الآن فالخطر منخفض.
- F8 يكسر روابط قديمة لـ`alyssumdz.com/saas/` و`/lp/saber-digital-pro/` (لا إعادة توجيه ممكنة من GitHub Pages؛ تحويل CF Rules يحتاج صلاحية لا يملكها رمزي).
- لم يُجرَّب: تشغيل `shared-drift.yml` على GitHub فعلياً (جُرِّب محلياً على القاعدة الحقيقية)، ونقل عنصر PORT حقيقي.
