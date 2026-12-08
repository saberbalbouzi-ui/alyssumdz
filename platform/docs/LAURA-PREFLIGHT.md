# LAURA — التحقق قبل النشر (مطابقة D1 · أمر المفتاح · متطلبات فحص القبول)
> أُعدّ 2026-11-29. **لم يُنفَّذ شيء على الإنتاج** (قراءة فقط). لا أسرار هنا ولا يُكتب سر في المحادثة.

## 1) مطابقة D1 مع المتجر الفعلي
**المقاس في D1 الإنتاج (SELECT فقط، 2026-11-29 ≈15:20 UTC):**
| | D1 | المتجر | الحكم |
|---|---|---|---|
| المنتجات | 31 | 31 (`assets/js/data.js`) | **مطابقة**: نفس الـslugs بلا زيادة ولا نقص، الأسعار متطابقة 31/31. فرق وحيد: مخزون `tarkiz` (المتجر 14 · D1 90) — مزامنة الكتالوج تعمل من اللوحة فقط حين تكون مفتوحة |
| الطلبات | 76 (كانت 73 قبل ساعات) | **غير مُثبَت** | انظر أدناه |

**لماذا الطلبات غير مُثبَتة (وهي على الأرجح ناقصة):** طلبات D1 تُغذّيها `admin-platform-sync.js` كأحداث من اللوحة فقط: بلا ملء رجعي، ولا تُرسَل طلبات أقدم من 72 ساعة، وتتوقف إن لم تكن اللوحة مفتوحة. أقدم طلب في D1 بتاريخ 2026-10-13 (3 طلبات في أكتوبر و73 في نوفمبر)، ومصدر الحقيقة طلبات المتجر في Supabase (`public.orders`). فسيجيب LAURA عن «كم طلباً لدي؟» بأرقام ناقصة إن كانت `orders` أكبر.

D1 حسب الحالة: nouvelle 32 · confirmee 12 · livree 25 · annulee 7 (المجموع 76، مجموع المبالغ 237550).

**للتحقق (تشغّله أنت، تجميع فقط بلا بيانات زبائن)** في محرّر SQL لمشروع Supabase:
```sql
select to_char(created_at,'YYYY-MM') as m, status, count(*) n, coalesce(sum(total),0) t
from public.orders group by 1,2 order by 1,2;
select count(*) total_orders, min(created_at) first, max(created_at) last from public.orders;
```
ألصق الناتج (أرقام فقط) لأقارنه بـD1. **القبول:** عدد طلبات Supabase منذ 2026-10-13 يساوي عدد D1 (76 أو الأحدث عند المقارنة) وكل الحالات متطابقة؛ وإلا فالطلبات ناقصة وLAURA لا تُعلَن قبل **ملء رجعي** (كتابة على D1 الإنتاج — يحتاج قرارك وخطة منفصلة؛ لم يُنفَّذ).

## 2) أمر إصدار مفتاح LAURA للقراءة فقط (للمراجعة — لم يُنفَّذ)
الأداة `platform/api/tools/laura-issue-key.mjs` (dry-run افتراضياً). **الأمر النهائي بعد مراجعتك:**
```bash
# أ) معاينة بلا شبكة:
node platform/api/tools/laura-issue-key.mjs --tenant 1
# ب) التنفيذ على الإنتاج (بيدك، رمز الإدارة من بيئتك أنت):
ADMIN_TOKEN="$ADMIN_TOKEN" node platform/api/tools/laura-issue-key.mjs --tenant 1 --execute --out ~/laura-readonly-key.txt
```
يرسل `POST https://api.alyssumhub.fyi/admin/tenants/1/keys` بالجسم:
`{"scopes":["laura:chat","orders:read","catalog:read","carts:read","payments:read","wallet:read","sms:read","ads:read","sources:read","digital:read","appstore:read","marketplace:read","agency:read","modules:read"],"label":"laura-readonly"}`
— 14 نطاقاً، **بلا `*` وبلا أي `:write`** (الأداة ترفض غير ذلك). المفتاح يُكتب في ملف 0600 ولا يُطبع؛ تتحقق الأداة أن النطاقات المُعادة تطابق المطلوبة. `--tenant 1` هو مستأجر «Alyssum» الوحيد في D1. لا يمسّ `pk_live_*` ولا `pk_test_*`. التراجع: `DELETE /admin/keys/<id>` (يُلغي هذا المفتاح فقط).
يُصدَر بعد نشر الـWorker (وإلا لا أثر له)، ثم يُوضع في سرّ الوسيط/الاختبار بيدك.

## 3) متطلبات تشغيل `laura-prod-verify.mjs` (الأسرار خارج المحادثة والمستودع)
**قبل التشغيل يلزم:** (أ) نشر Worker فيه LAURA، (ب) `LAURA_ACTOR_SECRET` و`LAURA_LLM_KEY` كسرّين في الـWorker، (ج) هجرة `0002_laura.sql`، (د) مفتاح القراءة أعلاه. **اقتراح أسلم:** شغّله أولاً محلياً (`laura-local-e2e.mjs` / `laura-local-stack.mjs`) قبل الإنتاج. (بيئة Beta أُزيلت.)

| متغيّر | مصدره | ملاحظة |
|---|---|---|
| `VERIFY_API` | `https://api.alyssumhub.fyi` | |
| `VERIFY_KEY_A` | مفتاح القراءة الجديد | لا `pk_live_*` |
| `VERIFY_ACTOR_SECRET` + `VERIFY_TID_A` | نفس `LAURA_ACTOR_SECRET` ورقم مستأجرك (1) | لا يُطبع |
| `VERIFY_KEY_B` + `VERIFY_TID_B` | مفتاح/رقم **متجر آخر** | فحوص العزل D1–D4 (إلزامية). **لا يوجد في D1 الإنتاج إلا مستأجر واحد**؛ إنشاء مستأجر اختبار كتابة على الإنتاج — الأنسب تشغيل العزل محلياً (`laura-local-e2e.mjs`) |
| `VERIFY_PROXY_URL` + `VERIFY_JWT_OWNER` (+`VERIFY_ANON_KEY`) | جلسة المالك الحقيقية عبر Supabase | فحص B1 (دخول المالك الفعلي) |
| `VERIFY_JWT_STAFF` | جلسة موظف محدود | فحصا F1/F2 |
| `VERIFY_EXPECT_WRITES=off`، `VERIFY_LLM=real` | | مرحلة القراءة |
| `VERIFY_EXTRA_SECRETS` | قيم تُفحص ألا تظهر في أي ردّ (G1) | |

**تشغيل آمن:** ضع القيم في ملف خارج المستودع بصلاحية 0600 ثم:
```bash
umask 077; $EDITOR ~/.laura-verify.env      # VERIFY_*=… (لا تلصقها في المحادثة)
set -a; . ~/.laura-verify.env; set +a
node platform/api/tools/laura-prod-verify.mjs
```
`.env*` مُتجاهَل في git. **القبول:** `ACCEPTANCE: PROVEN` بلا تخطٍّ (الخروج 0). أي `SKIP` = `NOT PROVEN` (3) — لا إعلان. فحوص E3/E4 (كتابة حقيقية) لا تُشغَّل في مرحلة القراءة.
