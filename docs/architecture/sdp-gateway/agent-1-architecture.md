# Agent 1 — Architecture & Integration: التحقق والنقد والمخطط النهائي

> نطاق: قراءة وتحليل فقط. لم يُعدَّل أي ملف خارج هذا التقرير، ولا SQL ولا شبكة ولا commit.
> الوسوم: **[مثبت بالكود]** (مع ملف:سطر) · **[مقترح]** · **[غير مُتحقَّق]** (يحتاج وصولاً حياً أو اختباراً).
> المرجع المنتقَد: `docs/architecture/SDP-GATEWAY-ARCHITECTURE-STUDY.md` (يُشار إليه بـ«الدراسة»).

---

## 0. الخلاصة (ما يغيّر القرار)

1. **الدراسة سليمة في ~80% من ادعاءاتها المعمارية**، لكن فيها **خطأ واحد جوهري** وثلاثة تضخيمات تغيّر التصميم:
   - **خطأ:** `platform-admin` ليس «واجهة إجراءات المزوّد بـservice_role»؛ هو وسيط (proxy) إلى Worker منصة API (المحفظة/السوق/الوكالة/المتجر) بقائمة سماح، بلا `service_role` وبلا أي جدول Supabase (`platform-admin/index.ts:1-42`). **لا إجراء اعتماد موقع فيه ولا يجوز وضعه فيه.**
   - **تضخيم G1:** «عزل المستخدم المسجَّل لم يُختبر» ← مخالف لتقرير V-01 الذي اختبره **على المشروع الحي** بمحاكاة الدور داخل معاملة تُلغى (`docs/V-01-TENANT-ISOLATION-2026-10-31.md:55-70`)، بما فيه `hub_*` و`saas_*`.
   - **تضخيم G14:** «تناقض مع changelog v1.89.785 بشأن Google/Apple» ← غير صحيح؛ الـchangelog نفسه يقول «لم يُفعَّل Google/Apple… المفعَّل: email فقط» (`changelog.md:1018`).
   - **قرار D1 ناقص:** إغلاق التسجيل «الآن» (الخيار ب) **يكسر بوابة المريض الحالية**: `ruqya-patient/index.html:75` يستعمل `/auth/v1/otp` مع `create_user:true` (إنشاء مستخدمين جدد) فيحتاج التسجيل مفتوحاً.
2. **الازدواجيات:** المقترحات `portal_site_requests` و`portal-handoff` و`platform-admin` الاعتمادية و`hub_members.user_id` **تُكرّر أو تتجاهل نظاماً قائماً**: خط سير «طلب موقع» موجود كاملاً (جداول `saas_*` + أزرار لوحة المزوّد) وينقصه فقط **ربط المالك بـ`auth.uid()`**. الدمج الأدنى في §5.
3. **عيب خفي يمنع إعادة استعمال `saas_submit` كما هو من البوابة** (§4.1): يربط العميل/الموقع بالأصل (origin) المُرسِل، فكل مستخدمي البوابة سيُنسبون إلى «عميل» واحد (أول من أرسل من أصل البوابة).
4. **التوصية المعمارية:** مصدر الحقيقة لـ«مواقعي» والطلبات = `saas_customers/saas_sites/saas_tickets` (سجلّ المنصة) + عمود `owner_uid` + 3–4 RPC جديدة (`portal.sql`)؛ **`hub_*` يُترك كما هو** (حقوق نشر GitHub لا ملكية)؛ لا Edge Function جديدة قبل SSO؛ البوابة على أصل مستقل (§7).

---

## 1. جدول التحقق من الادعاءات

الرموز: **م** مثبت · **خ** خاطئ · **ب** مبالغ فيه · **غ** غير قابل للتحقق (يحتاج شبكة/مشروعاً حياً).

### 1.1 §1.1 — SaberDigital Pro الحالية

| # | الادعاء | الحكم | الدليل |
|---|---|---|---|
| 1 | البنية: `content/{en,fr,ar}.json` + `site.css` 30KB + `site.js` 8KB + `build.py` 241 س + `test.js` 176 س + ٩ خدمات/٣ مجموعات | م | `wc`: build.py 241، test.js 176؛ css 30432 B، js 8282 B؛ `content/en.json`: services.list=9، groups=3؛ مفاتيح المخطط مطابقة للمذكور |
| 2 | النموذج بلا خادم (wa.me/mailto/نسخ) ولا «نجاح كاذب» | م، مع تحفّظ | `CLAUDE_IMPLEMENTATION_BRIEF.md:88`: الحفاظ على الشفافية **«unless a real secure backend endpoint exists»** ⇒ الملف نفسه يسمح بنقطة خلفية حقيقية؛ القيد ليس مطلقاً |
| 3 | `static-pages.json` مدخل واحد، يقرؤه `admin-pb.js:5910` و`pagebuilder-editor.js:4410` | م | الملفان + محتوى الملف (slug واحد، 3 لغات) |
| 3b | (إضافة) `static-pages.json` يصل العملاء؟ | م: **لا** | `shared-files.json:491` تحت `owner_only.files`؛ و`make-template.py:~186` يحذفه من الحزمة |
| 4 | «حفظ ونشر» في المطوّر يكتب فوق `lp/…/index.html` | غ | لم أتتبع مسار الحفظ؛ `admin-pb.js:5752` يؤكد أن نشر صفحات `lp/<slug>/` يكتب `lp/<slug>/index.html` للصفحات العادية، أما صفحة SDP المولَّدة فالتحذير في README فقط |
| 5 | الاستضافة: `CNAME = alyssumdz.com` (Pages) فالصفحة على أصل المتجر | م | `CNAME`؛ `BASE` في `build.py:10` |
| 6 | لا ذكر لـALYSSUM في المحتوى | م | `grep -ri alyssum content/` فارغ؛ الوحيد `BASE` في `build.py:10` |
| 7 | `lp/` غير مسجَّل في `shared-files.json` فلا يصل العملاء | م | لا `lp/` ولا `scripts/saber-digital-pro` في `shared`/`owner_only` |
| 8 | اختبارات القبول تثبّت ٩ عروض، كل الطلبات same-origin، الخارجي = wa/mailto، لا اسم دولة/مدينة | م | `test.js` (عيّنة سطور: same-origin، wa.me/213697236128، `org.makesOffer.length === 9`، `GEO`) |
| 9 | `seo.py` يلتقط `lp/*/seo-urls.txt` إلى الخريطة | م، **مع إغفال** | `seo.py:154-159` يضمّ فقط الروابط التي تبدأ بـ`BASE + "/"` (أصل المتجر) ⇒ نقل الأصل **يُسقِط صفحات البوابة من الخريطة بصمت**. و`sitemap.xml:41-43` تحوي الروابط الثلاثة الآن |
| 10 | (إغفال) قابلية إعادة تأسيس الأصل | م | `build.py:3,10`: `SDP_BASE` يغيّر canonical/hreflang/OG/JSON-LD بلا تعديل كود؛ لكن `test.js:~6` يثبّت `PROD = "https://alyssumdz.com/lp/saber-digital-pro"` و`seo-urls.txt` يُكتب بـ`BASE` (`build.py:236`) |

### 1.2 §1.2 — المصادقة

| # | الادعاء | الحكم | الدليل |
|---|---|---|---|
| 11 | خمسة نطاقات هوية منفصلة | م | (أ) `api.js:162-244` `API.sb` + `localStorage alyssum_sb_session` (`api.js:~177`)؛ (ب) `saas_admins`+`is_saas_admin()` `schema.sql:9-21` ولوحة `saas/app.js:64` تستعمل supabase-js بـ`persistSession:true` (مفتاح تخزين مختلف عن `alyssum_sb_session`)؛ (ج) PHP: `session_start()` `index.php:23` + `password_verify` `:341,346` + جدول `staff` `:67`؛ (د) زبون المتجر `api.js:126` `alyssum_cust` و`index.php:580-624`؛ (هـ) `ruqya-patient/index.html` مفتاح `alyssum_pt_session` |
| 12 | لا واجهة signup ولا recover في أي مكان | م، **مع تحفّظ** | بحث `signUp|recover|/signup|resetPassword` لا يجد شيئاً في الواجهات؛ **لكن** `ruqya-patient/index.html:75` يستدعي `/auth/v1/otp` بـ`create_user:true` ⇒ مسار إنشاء مستخدمين قائم فعلياً (رابط سحري) |
| 13 | سلوك `mailer_autoconfirm=false`/`disable_signup=false` الحي | غ | لا شبكة. **متسق** مع وجود `create_user:true`، ومخالف لـ`platform/supabase/README.md:8`(خطوة «عطّل التسجيل العام») |
| 14 | «تناقض مع changelog v1.89.785: Google/Apple معطّلان حياً» | **خ** | `changelog.md:1018` يقول صراحةً: «**لم يُفعَّل Google/Apple في Supabase Auth بعد (المفعَّل: email فقط)**… يحتاج بيانات اعتماد المالك + إضافة `https://alyssumdz.com/ruqya-patient/` إلى Redirect URLs». لا تناقض، وG14 يُحذف. الواجهة نفسها تفحص `/auth/v1/settings` وتعتذر (`ruqya-patient:~66`) |
| 15 | Redirect URLs: المعروف Beta فقط | م | `BETA-INTEGRATION-READINESS.md:167`؛ Production غير موثَّق. والـchangelog:1018 يذكر أن الإضافة مطلوبة ولم يُوثَّق إنجازها |
| 16 | «عزل المستخدم العادي لم يُختبر» (G1: حرجة) | **ب** | صحيح بحرفه في `BETA §11.3:189` (Beta، جلسة حقيقية). لكن **V-01 اختبره على الحي** بـ`SET LOCAL ROLE`+`request.jwt.claims` داخل معاملة تُلغى (`V-01-TENANT-ISOLATION…:55-70`): 28 جدولاً بينها `saas_*`/`hub_*`/`ruqya_bookings` ⇒ 0 صف/رفض؛ `hub_my_sites()` ⇒ فارغ. **الفجوة الحقيقية أضيق:** (أ) محاكاة دور لا جلسة GoTrue حقيقية، (ب) قائمة الجداول (`tests/v01-rls-test.sql:9`) **لا تشمل** `ruqya_portal_links/accounts` و`ruqya_visits/warnings/blocks` وما أُضيف بعد 2026-10-31 (ruqya_portal أُضيف 2026-11-20 حسب git)، (ج) دوال `authenticated` الجديدة. وبالمراجعة الساكنة: `ruqya_portal_invite/unlink/mark_noshow/wa_verify/invite2` تتحقق `is_admin()` و`claim/claim2/me` بـ`auth.uid()` (`ruqya.sql`) ⇒ المثال الذي ضربته الدراسة (ruqya_portal_*) **لا يمنح مسجَّلاً عادياً شيئاً** |
| 17 | `SUPABASE_URL = SAAS_URL` مشروع واحد لكل شيء | م | `config.js:30-33` (متطابقان) و`saas/config.js` و`saas-client.js:6` DEF |
| 18 | RLS: `saas_*` بـ`is_saas_admin()`؛ باقي الجداول `is_admin()` | م | `schema.sql:99-109` ونمط `grant … to authenticated` + سياسة `saas admin all` |

### 1.3 §1.3 — Hub

| # | الادعاء | الحكم | الدليل |
|---|---|---|---|
| 19 | `hub.sql` 43 س: ثلاثة جداول، RLS، `revoke all`، `hub_my_sites()`، بذرة `alyssum` | م | `hub.sql:1-43` |
| 20 | `hub_members` تربط بالبريد لا `uid` | م | `hub.sql:10-15,34` (`lower(m.email) = lower(auth.jwt()->>'email')`) و`index.ts:47-53` (`email=eq.`) |
| 21 | `hub` Edge Function: مسارات `/sites,/link,/unlink,/gh/*` فقط، لا إنشاء موقع/عضو | م | `index.ts:62,69,83,90` وما بعدها `404` |
| 22 | `who()` يشترط بريداً مؤكَّداً | م | `index.ts:42-46` (ويعيد `id` أيضاً لكن لا يُستعمل في أي فحص عضوية) |
| 23 | `backend='storage'` غير منفَّذ | م | `index.ts:93` يرفض أي backend غير `github` في `/gh`؛ ملاحظة: `/link` لا يفحص backend |
| 24 | CORS `*` | م | `index.ts:13` |
| 25 | `editor` يستطيع كتابة `admin.html`/`assets/js/*` (حقن JS في جلسة المالك) | م | `BLOCKED_PATH` `index.ts:30` يستثنيهما؛ `test-hub.js` يؤكد أن المحرّر ينشر |
| 26 | `hub.js` ليس «مواقعي» وهو عامل فقط حين `CONFIG.HUB_SITE` | م | `hub.js:9,37-47` (`/sites` يُستعمل فقط لجلب صف المتجر الحالي) |
| 27 | **«مواقعي» = `admin-stores.js` من `localStorage`** | م | `admin-stores.js:63` `stores()`، `:74-83` `open()`، `:85-87` `live()`، `:219` `createSite()` |
| 28 | `createSite` يرسل تذكرة `site_create` | م | `:219-247`: `notify(…,"site_create",{new:{name,sub,url,mode,kind}})` عبر `SaasClient.send` (`:154-161`) |
| 29 | (إغفال) `HUB_SITE` يُفرَّغ في حزم العملاء | م | `make-template.py:198` ⇒ **عملاء PHP لا يستعملون hub أصلاً**؛ `hub_sites` اليوم عملياً = `alyssum` وحده |
| 30 | (إغفال) المتجر الجديد `<sub>.alyssumdz.com` | م | `config.js:16` `PLATFORM_DOMAIN:"alyssumdz.com"` و`admin-stores.js:195-218,229-231`: يقترح `sub.alyssumdz.com`، **يتعارض** مع `multitenant-plan.md` (أولوية: «`alyssumdz.com` لا يُمسّ»، دومين المنصة `alyssumhub.fyi`) |

### 1.4 §1.4/1.5 — الإنشاء والحي

| # | الادعاء | الحكم | الدليل |
|---|---|---|---|
| 31 | الإنشاء يدوي: `make-template.py --target php` | م | `saas/app.js:220` يولّد «أمر إنشاء الحزمة» `mkcmd` للمزوّد؛ SKILL.md:«الإنشاء الفعلي… يدوي» |
| 32 | `tenant-router` «موجود ولم يُنشر» | **ب/متناقض** | `multitenant-plan.md` (الترويسة): «لم يُنشر شيء»، لكن **§15**: «**نُشر على Cloudflare** … demo ← 301، مضيف مجهول ← 404». لا أستطيع الحسم (غ). الأهم معمارياً: الموزّع **GET/HEAD فقط وواجهة ثابتة فقط** (`tenant-router.js:~101 405`) فلا يستضيف متجراً يستقبل طلبات |
| 33 | `saas_submit`: مجهول، `origin` من العميل، 12/ساعة/أصل، 120/ساعة عالمي | م | `schema.sql:169,182-189`؛ و`_saas_origin` (`:164`) يقبل أي https://host |
| 34 | `platform/api` `POST /v1/beta/signup` مستأجر API لا متجر | م | `platform/api/src/modules/beta.js:33-47` (`ctx.provision.createTenant`)؛ سجلّ **D1** مواز لـ`saas_customers` (وليس مرتبطاً بها في الكود الذي فحصته — غ) |
| 35 | الحي: `/auth/v1/settings`، `hub/sites`→401، PGRST301 | غ | لم أستدعِ شبكة (قيد المهمة) |
| 36 | وجود `hub_*` على الحي «غير مُتحقَّق» | **جزئياً خ** | V-01 (تشغيل على الحي) يسرد `hub_sites/hub_secrets/hub_members` ضمن الجداول المفحوصة (`v01-rls-test.sql:9`) ويفحص `hub_my_sites()` (`:35,44`) ⇒ موثَّق وجودها، وإن لم أتحقق حياً |

### 1.5 §2 و§3 — البنية المستهدفة

| # | الادعاء/المقترح | الحكم | الدليل/السبب |
|---|---|---|---|
| 37 | منهج `API.sb` (تجديد بقفل `navigator.locks`) قابل للنسخ | م | `api.js:211-243` (القفل `alyssum_sb_refresh`، `_freeze`، قراءة الجلسة قبل المسح). **لا تنسخ `ruqya-patient`'s `token()`** (`:~49-54`): أبسط، بلا قفل ولا حماية من إعادة استعمال refresh token |
| 38 | `ruqya-patient` = سابقة حساب نهائي، يفحص `/auth/v1/settings` | م | `ruqya-patient/index.html:~66` `providerOn()` |
| 39 | «`platform-admin`: إجراء اعتماد موقع بـservice_role داخله» | **خ** | `platform-admin/index.ts`: يستدعي `is_saas_admin` بجلسة المدير ثم `fetch(PF+path)` بـ`PLATFORM_ADMIN_TOKEN` إلى **Worker منصة API**؛ `ALLOW` = wallet/marketplace/agency/appstore فقط؛ **لا `service_role` في المستودع أبداً** (SKILL.md سطر «Supabase»). الاعتماد الفعلي اليوم = `saas/app.js:220-246` يحدّث `saas_sites`/`saas_tickets` بـRLS وجلسة المدير مباشرة (`updSite` `:239`) |
| 40 | تذكرة الطلب تصل لوحة المزوّد + يوافق ويجهّز | م — **وموجود أصلاً** | `saas/app.js:220` أزرار `prov/mkcmd/activate/reject`؛ `:243-246` انتقال `requested→provisioning→active` + ردّ للزبون؛ `:55,144,152` شارة «مواقع بانتظار التجهيز» |
| 41 | `hub_members.user_id` + تشديد `hub_my_sites` | **غير لازم** (§5.3) | hub لا يملك ملكية المتجر؛ يملك حق النشر عبر GitHub لمتاجر بمستودعات (أليسوم وحدها) |
| 42 | `portal_site_requests` جدول جديد | **مكرِّر** | `saas_sites(status='requested')` + `saas_tickets(kind='site_create')` يؤديان الوظيفة (§4) |
| 43 | `portal_my_sites()` يكرر `hub_my_sites()` | لا يكرّر إن بُني على `saas_sites` (§4) | مجموعتان مختلفتان: ملكية المتجر مقابل حق النشر |
| 44 | `portal-handoff/redeem` يكرر شيئاً؟ | لا يكرّر — لا يوجد SSO/handoff في الكود | grep `sso|handoff|impersonat|magic` (المطابقات خارج الموضوع) |
| 45 | SSO: «سرّ خاص بالموقع» بين PHP وredeem | **ناقص** | لا يوجد سرّ خادمي لدى المتجر؛ `saas_sites.api_token`/`AI_TOKEN` **عام** في `config.js` (`make-template.py:197`) فلا يصلح؛ يلزم سرّ جديد في `api/config.php` وتسليمه للمزوّد. وكوكي PHP `SameSite=Strict` (`index.php:22`): قبول `Set-Cookie` من POST عابر الأصل ثم التحويل — **غ** يحتاج اختبار متصفح |
| 46 | نقل `lp/` يؤثر على الحزم | م: لا يؤثر | `lp/` و`scripts/saber-digital-pro` ليسا في `shared`، لكن أي نص جديد في ملفات مشتركة (`admin-stores.js`/`hub.js`/`saas-client.js` مسجَّلة في `shared`) يمرّ على `_leak_scan` (`make-template.py:36-44`) الذي يحجب `alyssum`/`sb_publishable` إلا المسموح |

---

## 2. التصحيحات المطلوبة على الدراسة

1. **§2.2 المخطط و§3:** احذف «`platform-admin` [+] موافقة/تجهيز موقع» و«`platform-admin/index.ts`: إجراء اعتماد (service_role)». الاعتماد = لوحة المزوّد الحالية (`saas/app.js`) + RPC. `platform-admin` يبقى كما هو.
2. **§0.1 و§5 G1:** بدّل «لم يُختبر» بـ«اختُبر بمحاكاة دور على الحي (V-01)؛ المطلوب: توسيع القائمة لما بعد 2026-10-31 + جلسة GoTrue حقيقية على Beta». G1 تنزل من «حرجة» إلى «عالية (تغطية)».
3. **§5 G14 والفقرة 1.2 «تناقض»:** احذف. الـchangelog يصرّح أن Google/Apple غير مفعّلين.
4. **§8 D1:** الخيار (ب) «إغلاق التسجيل الآن» **يعطّل مرضى الرقية الجدد** (OTP بـ`create_user:true`). صيغة صحيحة: «التسجيل مفتوح فعلياً وربما بقصد بوابة المريض؛ أي إغلاق يتطلب أولاً استبدال مسار الرقية (دعوة المدير/إنشاء المستخدم بـservice_role) أو الإبقاء مع إثبات العزل».
5. **§1.3/§4:** أضف أن عملاء PHP لا يستعملون hub (`HUB_SITE` يُفرَّغ: `make-template.py:198`) ⇒ لا تُدرَج «hub_sites/hub_members» ضمن آلية ملكية المتاجر الجديدة.
6. **§1.4:** حدّث حالة `tenant-router`: متناقضة في وثائق المستودع (§الترويسة مقابل §15)؛ واذكر أنه GET-only.
7. **§1.1:** أضف أثر `seo.py` (إسقاط صامت للروابط خارج `BASE`) و`SDP_BASE` القائم و`test.js:PROD`.
8. **§4 «saas_submit/saas_tickets… قناة الطلبات»:** صحيح كقناة، لكن **`saas_submit` غير صالح من أصل مشترك** (§4.1 أدناه).
9. **§7 المرحلة 3:** «إجراء الاعتماد في platform-admin» ← «لا تغيير في الاعتماد؛ RPC جديدة فقط (`portal.sql`)».
10. **G4:** «ملكية hub بالبريد» أقل خطورة مما وُصف: `who()` يشترط بريداً مؤكَّداً، ولا تسجيل بلا تأكيد، وتغيير البريد يتطلب تأكيداً في GoTrue [غ: إعداد Secure email change الحي]. تبقى ملاحظة التدوير (HUB_KEY واحد) ودور `editor`.

---

## 3. قائمة إعادة الاستعمال (ما يُمدَّد وما يُترك)

| المكوّن | القرار | كيف |
|---|---|---|
| Supabase Auth (المشروع الحالي) | **يُستعمل كما هو** | بريد+كلمة مرور من البوابة بالمفتاح العام. لا نظام موازٍ |
| `saas_customers` | **يُمدَّد** | عمود `owner_uid uuid` (فريد، null مسموح، `references auth.users on delete set null`) **[مقترح]** |
| `saas_sites` (+ آلة الحالات requested→provisioning→active، `sub` فريد، `plan`، `sub_ends_at`، `domain*`، `origin`) | **يُستعمل كما هو** — هو سجلّ «مواقعي» | لا أعمدة جديدة مبدئياً |
| `saas_tickets/saas_messages` (+ `kind='site_create'`) | **يُستعمل كما هو** — هو «طلب الموقع» | الدعم المرتبط بالحساب يستعمل `customer_id` |
| لوحة المزوّد `saas/app.js` (prov/mkcmd/activate/reject، بطاقة «مواقع بانتظار التجهيز»، Realtime) | **تُترك** (تعديل اختياري: عرض بريد صاحب الحساب) | لا Edge Function |
| `saas_site_status(p)` + بطاقة «اشتراك الموقع» في `admin-stores.js` | **تُترك** | تعمل بالأصل `origin`؛ تبقى صالحة للموقع المُجهَّز |
| `hub_sites/hub_members/hub_secrets` + دالة `hub` + `hub.js` + `test-hub.js` | **تُترك دون تعديل** | حق نشر GitHub للمتاجر المستضافة بمستودع. لا `user_id`، لا مسارات جديدة |
| `admin-stores.js` («مواقعي» المحلية) | **تُترك**؛ تغيير اختياري لاحق: زر «اربط حسابي» | لا يمكنها قراءة جلسة البوابة (أصل آخر) |
| `ruqya-patient` | **مرجع نمط فقط** + يمنع إغلاق التسجيل | يُنسخ منه نمط الصفحة/`providerOn()`/تخزين مفتاح مستقل؛ التجديد من `API.sb` |
| `API.sb` (`token()` بقفل) | **يُنسخ منطقه** إلى `portal-auth.js` بمفتاح `sdp_session` وقفل `sdp_sb_refresh` | بلا توريد `api.js` (لأنه يحمل `CONFIG`/`PHP` وغيرها) |
| `make-template.py` + `php-edition` | **تُترك** — التجهيز يبقى يدوياً | المرحلة 6 فقط |
| `build.py` + `site.css` + `site.js` + `test.js` | **تُعمَّم** (سجلّ صفحات) | `SDP_BASE` موجود؛ حدّث `PROD` و`seo-urls.txt` |
| `platform-admin` | **يُترك** | خارج مسار البوابة |
| `tenant-router`/`publish-site.py` | **خيار استضافة** للبوابة (§7) أو يُترك | يلزم قرار المالك |
| `static-pages.json` | **يُحدَّث**: وسم «مُدار من المصدر»/إزالة المدخل إن غادر `lp/` | `owner_only` أصلاً |

---

## 4. الازدواجيات والتعارضات

### 4.1 العيب الذي يمنع إعادة استعمال `saas_submit` من البوابة **[مثبت بالكود]**

`saas_submit` (`schema.sql:169-229`):
- يحدّد الموقع من `org = _saas_origin(p.origin)` ثم `select id, customer_id into sid, cid from saas_sites where origin = org` (`:191`).
- إن لم يوجد: ينشئ **`saas_customers` جديداً + `saas_sites` بحالة `active`** للأصل نفسه (`:192-199`).
- فمن أصل البوابة: أول مستخدم ينشئ «عميل البوابة» و«موقع البوابة»، وكل مستخدم لاحق **يُنسب إلى `cid` نفسه** (`:191`) وطلبات `site_create` الخاصة بهم تُنشأ تحت العميل الأول (`:206-216`).
- بالإضافة: إن تعارض `sub` (`unique_violation`) يرتبط الطلب بموقع **شخص آخر** (`:218-220`).
- المعدّل العالمي 120/ساعة مشترك مع كل متاجر العملاء (`:189`) ⇒ تذاكر البوابة تستهلك حصة الدعم.
- (جانبي) الفهرس `saas_sites_sub_uq` معرَّف مرتين بالاسم نفسه (`:56` و`:732`)؛ بسبب `if not exists` يسري الأول (حسّاس لحالة الأحرف، يستثني `deleted`) إن طُبِّق أولاً [غ على الحي]. **على أي RPC جديدة خفض `sub` إلى lower وفحصه صراحةً.**

⇒ **الحل:** RPC جديدة مخصّصة (`portal_request_site`) تقرأ الهوية من `auth.uid()` لا من `origin`، لا الاعتماد على `saas_submit`.

### 4.2 جدول الازدواجيات

| المقترح في الدراسة | يكرّر | الحكم | الدمج الأدنى |
|---|---|---|---|
| `portal_site_requests` (جدول) | `saas_sites(requested)` + `saas_tickets(site_create)` | **مكرِّر** | احذفه؛ RPC تكتب في الجدولين القائمين |
| `portal_my_sites()` | `hub_my_sites()` | **لا يكرّر إن اعتمد `saas_sites`**؛ يكرّر الاسم فقط | سمّه `portal_my_sites` وابنِه على `saas_customers.owner_uid` |
| `hub_members.user_id` | `saas_customers.owner_uid` | **مكرِّر لمفهوم الملكية** | لا تعدّل hub |
| إجراء اعتماد في `platform-admin` | `saas/app.js` `quick()` | **خاطئ+مكرِّر** | لا شيء |
| `portal-handoff` + `portal-redeem` (دالتان) | لا شيء قائم | غير مكرِّر لكن **مبكر**، ومعتمد على سرّ غير موجود | مؤجَّل (§8) |
| `portal_request_site` يربط بـ`auth.uid()` | `SaasClient.send`→`saas_submit` | يستبدل القناة للحساب | يبقى `saas_submit` لزوار/متاجر العملاء بلا حساب |
| لوحة «طلباتي/الدعم» في البوابة | `SaasClient.list()` (يعتمد ids في localStorage) | يتجاوز قيد الجهاز الواحد | RPC `portal_my_tickets()` |
| جدول عملاء/مستأجرين ثالث | D1 `tenants` (`platform/api`) + `saas_customers` | **تحذير** | لا تنشئ سجلاً ثالثاً؛ ربط `saas_sites`↔`tenant` اليدوي يبقى كما هو (غ) |

### 4.3 تعارضات في الشيفرة/الوثائق تؤثر على البوابة

- `PLATFORM_DOMAIN:"alyssumdz.com"` (`config.js:16`) يعرض على التاجر `<sub>.alyssumdz.com` بينما خطة الاستضافة تمنع استعمال `alyssumdz.com` للمواقع الفرعية. إن بقيت البوابة على `alyssumdz.com` فالمتاجر الفرعية تصير **إخوة نطاق** لأصل البوابة (محتوى يتحكم به العميل: صفحات HTML مخصص). قرار D2 يجب أن يشمل هذا.
- README الإشراف يقول عطّل التسجيل (`supabase/README.md`) والكود الحي (ruqya) يعتمد عليه.
- `multitenant-plan.md` متناقض داخلياً حول نشر الموزّع.

---

## 5. تخزين طلبات إنشاء الموقع وربط المالك — القرار

### 5.1 الجواب على السؤال
**لا يكفي تمديد `hub_members` بـ`user_id`+تذكرة، ولا يلزم.** الموضع الأمثل: **سجلّ المنصة `saas_*`** لأن:
1. هو الذي تعمل عليه لوحة المزوّد فعلاً (الاعتماد، الحالات، الاشتراكات، الإغلاق التلقائي `saas_lifecycle_run`، الدومين، `saas_site_by_host`).
2. `hub` لا يعرف إلا مواقع GitHub ولا يخدم عملاء PHP (`HUB_SITE` مُفرَّغ).
3. `saas_sites` يحمل `origin` الذي يستعمله `saas_site_status`/`saas_site_ping` (المتجر نفسه يكتب نبضه بهذا الأصل).

### 5.2 التصميم الأدنى **[مقترح]** (`platform/supabase/portal.sql` — يُطبَّق على Beta أولاً)
```
alter table saas_customers add column if not exists owner_uid uuid unique references auth.users(id) on delete set null;
-- RLS/GRANT: لا تغيير (المزوّد وحده يصل الجدول؛ المستخدم يصله عبر RPC فقط)

portal_request_site(p jsonb)  -- authenticated فقط، SECURITY DEFINER
   يشترط auth.uid() غير null؛ يقرأ email من JWT؛ يطبّع sub (lower) ويتحقق من RESERVED
   حدّ المعدل لكل uid (مثلاً ≤3 طلبات مفتوحة، ≤5 يومياً) — عدّاد مستقل عن حدّ saas_submit
   upsert saas_customers by owner_uid (name/email من الطلب)
   insert saas_sites(customer_id, name, sub, domain_mode='platform'|'own'|'request', status='requested')
       → عند تعارض sub: raise 'sub_taken' (لا ربط بموقع آخر)
   insert saas_tickets(kind='site_create', customer_id, site_id, payload={new:{…}, source:'portal'}) + saas_messages(customer)
   returns {ticket_id, num, site_id}

portal_my_sites()   -- يعيد حقولاً محدّدة فقط: id,name,sub,origin,status,plan,domain,domain_status,deletion_at,sub_ends_at,created_at
                    -- ⛔ لا api_token ولا notes ولا dns ولا services ولا ai_*
portal_my_tickets() -- تذاكر العميل + الرسائل غير الداخلية (internal=false)
(ردّ العميل) يمكن إعادة استعمال saas_ticket_reply (إثبات ملكية = uuid التذكرة) أو غلاف portal_ticket_reply يتحقق customer.owner_uid
```
نقاط تصميم:
- كل RPC: `revoke all … from public, anon` ثم `grant execute … to authenticated` (نمط V-01)، و`set search_path = public`.
- ربط عميل قائم (أليسوم أو عميل موجود) بحساب: **يدوياً من المزوّد** (تعديل `owner_uid`) أو RPC `saas_admin_link_owner(customer, email)` محصورة بـ`is_saas_admin()`؛ لا ربط بالبريد تلقائياً.
- لا Edge Function. لا `service_role`.
- التجهيز والتفعيل: كما اليوم (`prov` → `mkcmd` → `activate`). بعد `activate` يظهر الموقع في `portal_my_sites` بحالة `active` والرابط `origin + '/admin.html'`.

### 5.3 متى يُستعمل hub مع البوابة؟
فقط إن نُفّذ `backend='storage'` أو أُنشئ مستودع GitHub لكل عميل (G3/المرحلة 6). حينها تُنشأ صفوف `hub_sites/hub_members` عبر RPC محصورة بـ`is_saas_admin()` (لا Edge Function) وتُربط بـ`saas_sites.sub` = `hub_sites.id`. خارج النطاق الآن.

---

## 6. المخطط النهائي القابل للتنفيذ

### 6.1 المكوّنات والحدود
```
┌─────────────────────────── أصل البوابة P (مستقل عن alyssumdz.com) ───────────────────────────┐
│ ملفات ثابتة: /, /services/, /alyssum-commerce/, /features/, /help/, /contact/ (EN|FR|AR)    │
│ /account/{login,register,reset,dashboard}  ← JS: portal-auth.js (مفتاح sdp_session) +       │
│                                               portal-account.js  — بلا طرف ثالث            │
└───────────────┬───────────────────────────────────────────────────────────────────────────┘
                │ HTTPS + المفتاح العام فقط (CORS: Supabase يقبل أي أصل لـREST/Auth)
                ▼
┌──────────────────────── مشروع Supabase القائم (Beta أولاً) ───────────────────────┐
│ GoTrue: signup/login/recover/refresh   (إعداد: Site URL/Redirect/SMTP/القوالب)      │
│ saas_customers(+owner_uid) · saas_sites · saas_tickets · saas_messages  (قائمة)     │
│ portal.sql: portal_request_site · portal_my_sites · portal_my_tickets (جديدة)       │
│ hub_* + دالة hub (قائمة، لا تتغير)  ·  platform-admin (قائمة، لا تتغير)              │
└───────────────┬───────────────────────────────────────────────────────────────────┘
                │ Realtime/RLS (is_saas_admin)
                ▼
        لوحة المزوّد saas/ — الاعتماد والتجهيز كما هو  ──►  make-template (يدوي)  ──►  متجر العميل (PHP) على أصله S
```
- **لا تدفق بين البوابة والمتجر** في المراحل 1–4 (الانتقال = رابط `https://S/admin.html` ودخول المتجر الخاص).
- **ما يتغير:** `build.py`/المحتوى/الاختبارات (البوابة)، `portal.sql`، إعدادات Auth، صفحات البوابة.
- **ما لا يتغير:** `hub*`، `platform-admin`، `saas/` (إلا اختيارياً)، `admin-stores.js`، حزم العملاء، `shared-files.json`، `php-edition`.

### 6.2 تدفق البيانات
1. **زيارة/اتصال:** نموذج wa/mailto كما هو (بلا شبكة جديدة).
2. **تسجيل:** `POST /auth/v1/signup {email,password,data:{lang}}` + `redirect_to` = `P/account/` ← بريد تأكيد ← رابط ← جلسة في `localStorage[sdp_session]` على P.
3. **طلب موقع:** `rpc/portal_request_site` (Bearer = JWT) ← صفّان (`saas_sites`,`saas_tickets`) ← Realtime يضيء لوحة المزوّد.
4. **اعتماد:** المزوّد `prov` ثم `mkcmd` (تجهيز يدوي) ثم `activate` (يحدّث `saas_sites.status` ويردّ على التذكرة).
5. **متابعة:** `rpc/portal_my_sites` + `portal_my_tickets` تعرض الحالة والردود.
6. **فتح اللوحة:** رابط `S/admin.html` (مرحلة 4). (SSO لاحقاً، §8).

### 6.3 ترتيب الاعتماديات
```
[قرارات المالك D1,D2,D4,D5,D6]
      │
M0  تغطية العزل: توسيع v01-rls-test.sql (+ruqya_portal_*, ruqya_visits/warnings/blocks, ما بعد 10/31) + جلسة GoTrue حقيقية على Beta  ── (بلا تغيير حي)
      │
M1  بوابة تسويقية بلا مصادقة  [تعميم build.py + تحديث test.js + أصل P + sitemap/robots خاصة]   ← لا تعتمد على M0
      │
M2  حساب (signup/login/recover): Redirect URLs/Site URL/قوالب/SMTP + portal-auth.js  ← يعتمد M0 + D1 + D4 + أصل P
      │
M3  portal.sql (owner_uid + 3 RPC) على Beta ثم الحي + شاشات «مواقعي/طلب موقع/تذاكري»  ← يعتمد M2
      │
M4  الانتقال لـ S/admin.html (+live())  ← يعتمد M3
      │
M5? SSO بكود لمرة واحدة  ← يعتمد M4 + سرّ خادمي جديد في PHP + نشر Edge Functions (قرار المالك) + تحديث بعيد للحزم + اختبار SameSite
M6? تجهيز آلي (storage/tenant-router + store_id)  ← مؤجَّل
```
M1 مستقلة تماماً ويمكن إصدارها قبل أي قرار يخصّ الحسابات (باستثناء D2 لتحديد `SDP_BASE`).

---

## 7. قرار الأصل (origin) للبوابة وآثاره

### 7.1 التوصية
**أصل مستقل (دومين/نطاق فرعي) من المرحلة 2 (الحسابات)؛ يُقبل البقاء على `alyssumdz.com/lp/…` للمرحلة 1 فقط.** أسباب مثبتة:
- `alyssumdz.com` يحمل في `localStorage` نفسه: `alyssum_sb_session` (المدير+MFA)، مفتاح supabase-js للمزوّد (`saas/`)، `alyssum_pt_session`، `alyssum_cust`، `alyssum_gh_cfg` (يحوي `token:"hub"` لا الرمز)، `alyssum_saas_tickets`. نموذج حساب بيانات المستخدم (اسم المتجر، الاسم الفرعي…) تُعرض داخل صفحة على هذا الأصل ⇒ أي ثغرة تهريب (XSS) تعني سرقة جلسة المدير/المزوّد.
- لا نستطيع إضافة CSP بترويسات على GitHub Pages (meta فقط، ضعيف).
- المتاجر الفرعية المقترحة `*.alyssumdz.com` (`admin-stores.js:229`) إخوة نطاق مع البوابة.

### 7.2 خيارات الاستضافة لأصل مستقل **[مقترح، يحتاج قرار D2]**
| الخيار | الوصف | مزايا | عيوب |
|---|---|---|---|
| A. مستودع GitHub Pages ثانٍ + CNAME | يُنشر ناتج `build.py` فيه | الأبسط، نفس سير العمل | مستودع جديد + CI نسخ؛ مفتاح تحرير المطوّر لا يصله |
| B. `tenant-router` مصدر `sb:<id>` | `publish-site.py` يرفع الملفات إلى `tenants/<id>/` | بنية موجودة؛ يخدم أصل `*.alyssumhub.fyi` | يتطلب `service_role` عند المالك + تأكد حالة النشر (متناقضة) + GET-only يكفي لبوابة ثابتة |
| C. Cloudflare Pages/Workers Assets | نشر ثابت | CSP/ترويسات حقيقية | حساب/إعداد جديد |
`alyssumhub.fyi` مخصص للتطوير/التجارب بحسب الخطة؛ **دومين التسويق لم يُحسم** (`multitenant-plan.md §14`) ⇒ D2 مرتبط بقرار الاسم.

### 7.3 أثر الأصل على كل بند
| البند | الأثر | الإجراء **[مقترح]** |
|---|---|---|
| `localStorage` | معزول بالأصل ⇒ لا مشاركة جلسة مع لوحة أليسوم/المزوّد ولا مع متاجر العملاء | مفتاح `sdp_session`؛ لا نقل جلسة؛ الانتقال للمتجر برابط (أو SSO لاحق) |
| CORS | REST/Auth في Supabase تقبل أي أصل (مفتاح publishable)؛ دالة `hub` `*`؛ **منصة API** (`api.alyssumhub.fyi`) تقيّد المفاتيح العامة بأصول الموقع | البوابة لا تحتاج منصة API؛ إن احتاجت (مثلاً نموذج) فسجّل الأصل هناك |
| Supabase Auth | Site URL **واحد للمشروع** + قائمة Redirect؛ قوالب البريد **مشتركة** بين البوابة والمريض والمدراء | أضف `P/**` للقائمة؛ مرّر `redirect_to` صراحةً من كل واجهة؛ قوالب ثلاثية اللغة عبر `user_metadata.lang` [غ: دعم القالب الشرطي حياً] |
| canonical/hreflang/OG/JSON-LD | `SDP_BASE` يغطيها كلها (`build.py:10,50-72`) | ابنِ بالأصل الجديد؛ حدّث `test.js:PROD`؛ تحقّق من reciprocity |
| `seo-urls.txt` + `seo.py` | `seo.py:157` يتجاهل صامتاً أي رابط خارج `BASE` | عند الانتقال: احذف روابط SDP من خريطة أليسوم، وولّد `sitemap.xml`+`robots.txt` للبوابة (غير موجودين من `build.py`) |
| `lp/saber-digital-pro/` على alyssumdz.com | روابط مفهرسة (sitemap محدَّث 2026-12-07) | أبقِ صفحة وسيطة (`canonical` → الأصل الجديد + `meta refresh`) أو احذف بعد فترة؛ GitHub Pages لا يوفّر 301 |
| `static-pages.json` والمطوّر | ملف الصفحة لم يعد في المستودع ⇒ «حفظ ونشر» يكتب في مكان ميت | احذف المدخل أو وسمه «مدار من المصدر» (الملف `owner_only` فلا أثر على العملاء) |
| `lp/` وحزم العملاء | لا أثر (`lp/` غير مشترك) | — |
| `shared-files.json` | أي كود في ملفات مشتركة (`admin-stores.js` …) يحمل رابط البوابة يصل كل العملاء | ضع الرابط في `CONFIG.PORTAL_URL` (يُفرَّغ/يُحدَّد عبر `make-template`)، لا تكتب اسم SABER/الدومين في ملف مشترك؛ شغّل `tests/package-audit.py` (`_leak_scan` يحجب `alyssum`) |
| `PLATFORM_DOMAIN` | تعارض قائم (§4.3) | يُحسم مع D2: لا تُبقِ `*.alyssumdz.com` إن أُريد عزل البوابة |

---

## 8. أسئلة لا تُحسم إلا بموافقة المالك

| # | القرار | المطروح |
|---|---|---|
| Q1 (=D1) | التسجيل العام الحي | هل تعمّد فتحه لمرضى الرقية؟ إن نعم: يبقى مفتوحاً (+M0). إن أُريد إغلاقه: يلزم بديل لـ`create_user:true` أولاً. لا أي تعديل حي دون إذنه |
| Q2 (=D2) | أصل البوابة واستضافتها | A/B/C (§7.2) أم الإبقاء على `alyssumdz.com/lp/` (مرحلة 1 فقط)؟ ودومين التسويق/الاسم؟ ومصير `PLATFORM_DOMAIN` |
| Q3 | مشروع Supabase | هل تقبل خلط عملاء البوابة في `auth.users` مع المدراء/المرضى (G2)؟ أم مشروع منصة منفصل؟ (يغيّر `portal.sql` ونطاق RLS) |
| Q4 (=D4) | SMTP المخصّص وقوالب البريد (لغات/علامة) | ضروري قبل أي تسجيل علني؛ الافتراضي محدود المعدل [غ] |
| Q5 | هل «طلب موقع» يشترط موافقة يدوية دائماً؟ وما الحدود (عدد الطلبات لكل حساب، الخطة الافتراضية `public`)؟ | يحدد حدود RPC |
| Q6 | ربط حسابات العملاء الحاليين (أليسوم/عملاء قائمون) | يدوي بيد المزوّد أم بدعوة؟ لا ربط بالبريد تلقائياً |
| Q7 (=D3) | SSO | هل هو مطلوب؟ يتطلب: دالتي Edge (نشر وأسرار عند المالك)، سرّاً خادمياً جديداً في `api/config.php` وتسليمه، تحديثاً بعيداً للحزم، واختبار `SameSite=Strict`. أوصي بالتأجيل |
| Q8 (=D6) | الشروط والخصوصية | صفحات قانونية قبل جمع بيانات |
| Q9 (=D7) | محتوى ALYSSUM COMMERCE | ما يُعلَن (خطط/أسعار/حدود) — لا أرقام مختلقة |
| Q10 | مصير `lp/saber-digital-pro` المفهرس على alyssumdz.com بعد النقل | redirect وسيط أم إبقاء |
| Q11 | حالة نشر `tenant-router` الفعلية وحاجة المرحلة 6 | وثائق متناقضة؛ تأكيد من المالك/Cloudflare |

---

## 9. ما لم يُتحقق منه (حدود هذا التقرير)

- كل ما يخص **الحي** (إعدادات Auth، وجود الجداول/الدوال، نشر `hub`/`tenant-router`، الفهرس `saas_sites_sub_uq` الفعلي، Redirect/SMTP/القوالب): غ.
- لم أشغّل أي اختبار (`test.js`، `test-hub.js`)، ولم أتتبع مسار «حفظ ونشر» في المطوّر لصفحة مولَّدة.
- سلوك `SameSite=Strict` عند POST عابر الأصل (SSO): غ — يحتاج اختبار Chromium/Firefox/Safari.
- لم أراجع كل دوال `grant execute … to authenticated` في المستودع؛ راجعتُ مجموعة `ruqya_portal_*` و`hub_my_sites` و`saas_*` فقط.
- ارتباط `saas_sites` بمستأجري D1 (محفظة/سوق/متجر التطبيقات) لم يُتتبَّع.
