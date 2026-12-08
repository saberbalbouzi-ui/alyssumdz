# SDP Gateway — نتيجة التنفيذ (M1.P0 + M0 المحلي)

> **المرجع:** الدراسة المعتمدة `d243ed46` + `docs/architecture/SDP-GATEWAY-FINAL-DELIVERY.md`.
> **الفرع:** `claude/beautiful-curie-42qedq` — لا PR، لا دمج، لا نشر.
> **النطاق المنفَّذ:** المسار A = M1.P0 (إعادة هيكلة مولّد البوابة)، المسار B = M0 (إصلاحات أمنية + اختبارات محلية).
> **لم يُلمس:** Production، قاعدة Supabase الحية وإعداداتها، Cloudflare، `main`. كل اختبار قاعدة بيانات جرى على PostgreSQL 16 مؤقت محلي (socket فقط) حُذف بعد التشغيل (تحققتُ: 0 عملية postgres باقية).
> **التنفيذ:** وكيلان فرعيان بالتوازي (A وB)؛ ثم راجعتُ أنا الشيفرة وأعدتُ تشغيل التحققات على الحالة الموحَّدة (§5).

## الأحكام

| المسار | الحكم |
|---|---|
| **A — M1.P0 (إعادة هيكلة `build.py`)** | **PASS** |
| **B — M0 (إصلاحات أمنية محلية)** | **PASS للنطاق المحلي الآمن** — مع بقاء F3/`saas_submit` معزولاً ومعلَّقاً بـD19، وبقاء كل التطبيق على Beta/الحي غير منفَّذ بقرار (انظر §4) |

---

## 1. المسار A — M1.P0

### ما نُفِّذ (commit `564c1c07`)

| الملف | التغيير |
|---|---|
| `scripts/saber-digital-pro/build.py` | من 241 سطراً إلى 29: CLI فقط (`build.py` و`--check` و`SDP_BASE`) |
| `scripts/saber-digital-pro/pages.json` (جديد) | سجلّ الصفحات؛ فيه `home` فقط (`id/path/indexable/sections`) — لا صفحات جديدة |
| `scripts/saber-digital-pro/sdp/config.py` (39) | مسارات/ثوابت/محمِّل المحتوى (يقرأ مرة واحدة)/`pages()`/`page_dir`/`page_url` |
| `scripts/saber-digital-pro/sdp/components.py` (128) | الرموز، الشعار، `head`، JSON-LD، الترويسة، التذييل، `pic` |
| `scripts/saber-digital-pro/sdp/sections.py` (93) | أقسام الصفحة + سجلّ `SECTIONS` |
| `scripts/saber-digital-pro/sdp/render.py` (54) | بناء `{مسار: بايتات}` ثم الكتابة أو المقارنة (`--check`) |
| `scripts/saber-digital-pro/README.md` | فقرة البنية و`--check` |

نُقل منطق التوليد حرفياً؛ التعديل الوحيد أن `rel/head/jld/header/footer` تأخذ وسيط `page` من السجل (للصفحة `home` تعطي القيم نفسها). إضافة صفحة لاحقاً = مدخل في `pages.json` + قسم/محتوى، دون لمس المنطق. لم تُمسّ `content/*.json` ولا `css/site.css` ولا `js/site.js` ولا الصور ولا `test.js` ولا `og.js`. لا شيء تحت `lp/` تغيّر (`git diff HEAD -- lp` فارغ).

### نتائج التطابق البايتي

| التحقق | النتيجة |
|---|---|
| `diff -r` بين خط الأساس (بناء HEAD القديم `d243ed46`) و`lp/saber-digital-pro` الجديد | **فارغ**؛ 113 ملفاً بتجزئات sha256 متطابقة |
| الحالة المخصّصة `SDP_BASE=https://example.test/x` (قديم مقابل جديد) | **فارغ**، sha256 متطابقة؛ وبعد إعادة البناء الافتراضي `git status lp` = 0 |
| `ver` المطبوع | `b33d8f0a` كما قبل |
| `build.py --check` | rc=0 «7 ملفاً مطابقاً بايتاً ببايت»؛ rc=1 مع تعديل ملف مولَّد (يسمّي الملف)؛ rc=1 مع `SDP_BASE` مختلف (كما يلزم)؛ rc=0 بعد التراجع |
| الحتمية (بناءان متتاليان) | متطابقان |
| **`test.js` (Chromium، مع axe)** | **157 PASS / 0 FAIL** (151/0 بدون axe) |
| `tests/package-audit.py` | 25/25 PASS |

**أعدتُ أنا (القائد) على الحالة الموحَّدة:** `build.py --check` ⇒ rc=0؛ مقارنة sha256 مع `baseline-default.sha256` ⇒ `SHA_IDENTICAL`؛ `test.js` مع axe ⇒ «all passed (157 passed)».

### حدود صريحة
- `test.js` لم يُشغَّل إلا على Chromium (لا Firefox/WebKit).
- لم يُشغَّل `test.js` على بناء HEAD القديم؛ المخرجات بايتياً متطابقة وهو لا يقرأ سواها و`content/*.json`.
- لا صفحات/محتوى/تصميم جديد (P0 فقط، كما طُلب).

**الأدلة:** `docs/architecture/sdp-gateway/execution-evidence/path-a/` (`verify-byte-identity.log`، `test-js-with-axe.log`، ملفات sha256، README).

---

## 2. المسار B — M0 (محلي)

### بيئة الاختبار
PostgreSQL 16 مؤقت (socket فقط، ثلاث قواعد: `base` = الحالة الحالية، `after` = بعد `hardening-v02.sql`، `after_ss` = بعد الملف المعزول لـ`saas_submit`). بيانات اصطناعية. `run-m0.sh` يبني ويُشغّل ويحذف كل شيء.

### ما نُفِّذ (ملفات)

| البند | الملف/التغيير |
|---|---|
| **F7** `is_saas_admin()` يشترط `_aal_ok()` | `platform/supabase/hardening-v02.sql` |
| **F5** عدّاد فشل لا يُتراجَع (تسلسلات PostgreSQL) لمفتاح المحرر ومفتاح الخبير مع تبطئة تصاعدية 0.30→2ث؛ `ruqya_portal_claim2` يُرجِع `{ok:false,error:'invalid_link'}` بدل الاستثناء فيُحتسب `rate_hits` | `hardening-v02.sql` + سطر في `ruqya-patient/index.html` ليقرأ القيمة الجديدة |
| **F4** `saas_sites.verified` + trigger؛ `_ex_site` يشترط `verified`؛ الموجود اليوم يُوثَّق (توافق)؛ ما ينشئه `saas_submit` المجهول غير موثَّق؛ تعديل المزوّد/`service_role` يوثّق | `hardening-v02.sql` |
| **F1/F2 hub** تطبيع المسار قبل الحجب (`./x`، مدخل مجلد بلا `/`، `\`، أحرف تحكم)؛ مدخلات الشجرة blob عادية فقط (100644/100755)؛ `base_tree` إلزامي؛ من لديه عامل ثانٍ موثَّق وجلسته aal1 ⇒ 403 `mfa_required` على `/gh` و`/link` و`/unlink` | `platform/supabase/functions/hub/index.ts` |
| اختبارات hub | `scripts/test-hub.js` من 30 إلى **68** حالة |
| **F9/M0-7** حارس md5 للدوال | `platform/supabase/scripts/guard-fn-md5.sh` + `guard-fn-list.txt` |
| **F8** استعلام قراءة فقط للمالك | `platform/supabase/scripts/check-privileged-emails.sql` (+ `review-unverified-sites.sql` لمراجعة المواقع بعد التوثيق الدفعي) |
| **D19 (معزول)** إعادة كتابة `saas_submit` | `platform/supabase/hardening-v02-saas-submit.sql` — **غير مُدرج في الترقية الرئيسية**، ترويسته «معلّق بقرار D19» |
| إطار الاختبار | `docs/architecture/sdp-gateway/execution-evidence/path-b/` (`run-m0.sh` + `t1..t5` + `out/`) |

لم تُعدَّل الملفات الأساسية (`schema.sql`، `ruqya.sql`، `editor.sql`، `experts.sql`، `hardening-v01b.sql`)؛ التثبيت الجديد = الأساسية ثم `hardening-v02.sql` (بعد `roles.sql`). الترقية idempotent (طُبِّقت مرتين بلا خطأ).

### النتائج بالأرقام (إعادتي: `run-m0.sh` ⇒ **PASS=31 FAIL=0، exit=0**)

| البند | قبل الإصلاح (`base`) | بعده (`after`) |
|---|---|---|
| F7: مزوّد بجلسة aal1 ومعه MFA | يقرأ 3 مواقع | مرفوض؛ aal2 ومن بلا MFA يعملان |
| F5: تبطئة مفتاح المحرر/الخبير | ثابتة 0.30/0.40ث | تتصاعد (حتى 2ث) |
| F5: `claim2` رابط غير صالح | `rate_hits=0` ولا تحديد معدل | يُحتسب ويُحدَّد |
| F4: أنشأ `saas_submit` مجهول موقعاً ثم `expert_contact` | يعمل (ثغرة) | `unknown_site` |
| اختبارات F7/F5/F4 | 10 FAIL (تؤكد وجود الثغرات) | **26/26 PASS** |
| سلوك `saas_submit` الحالي (26 حالة golden) | — | **مطابق تماماً بين `base` و`after`** |
| مصفوفة العزل 52 جدولاً × 9 هويات | — | **0 فروق** مع `base`؛ anon لا يقرأ شيئاً، المستخدمان A/B لا يصلان لجداول المنصة |
| نطاق التغيير | — | 7 دوال بالضبط (`editor._auth`، `editor._nt_fail` جديدة، `_ex_auth`، `_ex_site`، `_saas_site_verify` جديدة، `is_saas_admin`، `claim2`)؛ لا تغيير في policies ولا صلاحيات الجداول؛ الإضافة الوحيدة عمود `verified` وtrigger |
| حارس md5 | OK على `base` | 5 DRIFT متوقعة؛ يكشف تعديلاً مقصوداً مدسوساً |
| F8 | — | يُبلّغ عن بريد مميّز بلا حساب وعن حساب غير مؤكَّد، ويتجاهل المؤكَّد وغير الفعّال |
| `test-experts.sql` | 56 PASS | 56 PASS |
| `scripts/test-hub.js` | 30/30 | **68/68** |
| `scripts/test-roles.js` | 49/49 | 49/49 |
| `tests/package-audit.py` | 25/25 | 25/25 (داخل `run-m0.sh`) |

**أعدتُ أنا خارج `run-m0.sh`:** `test-hub.js` 68/68، `test-roles.js` 49 ناجحاً.

### قياسات D19 (الملف المعزول `after_ss`، لم يُدمَج)

| القياس | `base` | `after_ss` |
|---|---|---|
| صفوف عميل غُيّرت بتركيبات الكتابة فوق (20 تركيبة) | 1 | **0** |
| مواقع `active` من أصول مجهولة بعد فيضان | 118 | **20** |
| تاجر حقيقي B/A بعد الفيضان | محدَّد المعدل (يُرفض) | **OK** |

يختلف `after_ss` عن السلوك الحالي في 10 أسطر golden (`out/g-diff-base-vs-after_ss.txt`)، أساساً: لا كتابة فوق بيانات عميل قائم، والتعامل مع الأصل غير الموثَّق. مفتاح `saas_settings['submit'].unknown_origin` افتراضيه `'active'` (= سلوك اليوم)؛ تحويله إلى `'requested'` يغيّر ما يراه المتجر عند أول تذكرة دعم ⇒ **يُختبر على Beta أولاً**. **الحكم:** الإصلاح المعزول متوافق مع السلوك الحالي عند الإعداد الافتراضي ويمنع الكتابة فوق الهوية؛ لكنه لا يُفعَّل قبل حسم D19.

### الاختبارات الفاشلة
لا اختبار فاشل في الحالة النهائية (31/31). أخطاء أثناء العمل كانت في اختبارات الوكيل نفسها وأُصلحت (بادئة `api/config` أُعيدت دلالتها كبادئة؛ `test-experts.sql` يحتاج قاعدة فارغة فصار يعمل على نسخة مفرَّغة؛ SQL خاطئ في اختبار F8 واستعلام المراجعة). الفشل العشرة على `base` متعمَّد (إثبات الثغرة قبل الإصلاح).

---

## 3. مراجعة القائد: آثار سلوكية يجب أن يعلمها المالك قبل أي تطبيق حي

1. **F4 يغيّر مسار الخبراء للمتاجر الجديدة:** موقع أنشأه `saas_submit` مجهولاً (أول ping لمتجر جديد) يصير غير موثَّق ⇒ `expert_contact/review/report` ترجع `unknown_site` إلى أن يعتمده المزوّد (`activate`/تعديل بجلسة المزوّد يوثّق تلقائياً). المتاجر القائمة تُوثَّق دفعة واحدة عند أول تطبيق — **قد يشمل مواقع أنشأها مجهولون سابقاً**؛ راجعها بـ`review-unverified-sites.sql` بعد التطبيق.
2. **F5/`claim2`:** صفحات `ruqya-patient` المخزَّنة مؤقتاً (قبل نشر التعديل) ستعرض «المحاولات المتبقية: undefined» لرابط غير صالح بدل رسالة الخطأ، حتى تُحدَّث الصفحة. تعديل الصفحة مفحوص نحوياً فقط (لم يُجرَّب في متصفح).
3. **hub `base_tree` إلزامي:** غيّر اختباراً قديماً واحداً (كان يرسل tree بلا `base_tree`)؛ تحقّقتُ أن كل عملاء النشر الفعليين (`assets/js/admin-pb.js` عند 4759/5744/13378/13390، و`scripts/pagebuilder-clean.js`) يرسلونه، وحذف الملفات (`sha:null`) يبقى مقبولاً. بلا `base_tree` كان الـcommit يمحو بقية المستودع.
4. **MFA في hub:** `/sites` لا يُطبَّق عليه aal2 عمداً؛ ومن بلا عامل موثَّق لا يتأثر.

---

## 4. ما بقي معطَّلاً فعلاً وسببه

| البند | السبب |
|---|---|
| تطبيق `hardening-v02.sql` على Beta/الحي | يحتاج إذن المالك + تشغيل `guard-fn-md5.sh` على القاعدة الحقيقية (لا اعتماد Beta في الجلسة) |
| تفعيل `hardening-v02-saas-submit.sql` | **D19 غير محسوم**؛ يُختبر على Beta بحزم حقيقية قبل أي دمج |
| نشر `hub/index.ts` | لم يُنشر لـDeno؛ اختُبر عبر محاكاة Node (`test-hub.js`) فقط |
| MFA الحقيقي | لا جلسة GoTrue حقيقية؛ المحاكاة بمطالبات JWT اصطناعية |
| فحص F8 على `auth.users` الحقيقي | يحتاج Beta/الحي (بيد المالك)؛ محلياً على بيانات اصطناعية |
| F2 في `ai-video` و`platform/functions/ai` (aal في `adminOf`) | **لم يُعدَّل**: لا اختبار محلي ممكن لهما فلم يُلمسا بلا اختبار |
| `ruqya-patient` في متصفح | تعديل سطر واحد، فُحص نحوياً فقط |
| Firefox/WebKit لـ`test.js` | لم تُشغَّل |
| نطاق M1.P1/M2/M3 | خارج هذا الأمر |

---

## 5. أوامر إعادة التشغيل والتحقق

من جذر المستودع (`export PYTHONDONTWRITEBYTECODE=1` لتفادي `__pycache__`):

```bash
# المسار A
python3 scripts/saber-digital-pro/build.py && git status --short lp          # فارغ
python3 scripts/saber-digital-pro/build.py --check; echo $?                   # 0
(cd lp/saber-digital-pro && find . -type f | sort | xargs sha256sum) \
  | diff docs/architecture/sdp-gateway/execution-evidence/path-a/baseline-default.sha256 -   # فارغ
python3 -m http.server 8765 &  PID=$!   # من جذر المستودع
NODE_PATH=/opt/node-tools/node_modules SDP_AXE=<مسار axe.min.js> node scripts/saber-digital-pro/test.js   # 157 passed
kill $PID

# المسار B (≈3 دقائق؛ exit 0 فقط إن نجح كل شيء؛ يحذف بيئة PostgreSQL المؤقتة)
bash docs/architecture/sdp-gateway/execution-evidence/path-b/run-m0.sh        # PASS=31 FAIL=0
node scripts/test-hub.js        # 68/68
node scripts/test-roles.js      # 49
python3 tests/package-audit.py  # 25/25
```

حارس الدوال على قاعدة حقيقية (يدوياً بيد المالك، قراءة فقط): `platform/supabase/scripts/guard-fn-md5.sh` قبل التطبيق وبعده؛ والتحقق من F8: `platform/supabase/scripts/check-privileged-emails.sql`.

---

## 6. الخلاصة

- **A: PASS** — إعادة هيكلة كاملة، 113 ملفاً مطابقاً بايتاً ببايت، `--check` يعمل ويفشل عند الحاجة، `test.js` 157/0.
- **B: PASS (محلي)** — F7/F5/F4/F1/F2 مُنفَّذة ومُثبَتة (فشل قبل/نجاح بعد)، 0 انحدار في 26 حالة golden وفي مصفوفة العزل 52×9، 31/31 في الإطار الموحَّد؛ F3 معزول بقرار D19 مع قياس أثره.
- **لم يُطبَّق شيء حياً**، والخطوة التالية بيد المالك: D19، ثم Beta + حارس md5، ثم إذن التطبيق الحي.
