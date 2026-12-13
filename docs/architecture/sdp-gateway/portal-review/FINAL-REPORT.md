# تقرير الإعداد النهائي — portal-core.sql (نسخة مرشحة للتطبيق، **لم تُطبَّق على الحي**)

الأساس: `PORTAL-SQL-REVIEW.md` (Commit `f6e6460e`). لم يُنفَّذ أي SQL على Supabase الحي في هذه المرحلة (قراءة فقط سابقاً). لا دمج ولا نشر.

## 1) الملفات
| الملف | الحالة |
|---|---|
| `platform/supabase/portal-core.sql` | جديد: الأقسام 1–6 و8 حرفياً من المراجعة + القسم 9 (إصلاح زناد الإشعار). **بلا القسم 7 (`saas_submit`)** |
| `platform/supabase/portal-core-rollback.sql` | جديد: التراجع |
| `docs/architecture/sdp-gateway/portal-review/v2/base-live-v2.sql` | قاعدة محلية تحاكي الحي (أعمدة وقيود ودوال وزنادات وصلاحيات الحي كما قُرئت) |
| `docs/architecture/sdp-gateway/portal-review/v2/t-all.sql`، `docs/architecture/sdp-gateway/portal-review/v2/run.sh` | الاختبارات والمشغّل |
| `docs/architecture/sdp-gateway/portal-review/v2/out/*` | مخرجات آخر تشغيل |
| `docs/architecture/sdp-gateway/portal-review/FINAL-REPORT.md` | هذا التقرير |

لم يُمَسّ: ملفات اللوحة، `VERSION`، `shared-files.json`، `saas_submit`، `hardening-v02.sql`، ولا Supabase الحي.

## 2) التغيير الوحيد عن المراجعة: القسم 9
سطر واحد في `_saas_site_notify` (بقية الدالة نسخة الحي حرفياً):
`if old.status = 'requested' and new.status = 'deleted' then return new; end if;`
أي إلغاء التاجر لطلبه أو رفض المزوّد له لا يُصدر «حُذف موقعك بقرار إداري». وتبقى كل الإشعارات الأخرى: suspended وreactivated وdeleting وdeleted (من active أو provisioning أو deleting) وrequested←suspended.

## 3) فحص الأثر على الآليات الحالية
- **`_saas_fill`:** لا يتأثر؛ لا يقرأ حالة الموقع بشكل يغيّر سلوك `requested`.
- **`saas_outbox` وعامل `saas-notify`:** لا صفوف تُنشأ لموقع `requested` حتى يتغيّر وضعه. الصفوف تُنشأ من الزناد فقط عند انتقال الحالة. اختبار B2/B5/B6/B14: بلا صفوف عند الإلغاء أو الرفض. العامل يُشغَّل من زر المزوّد أو بمفتاح الخدمة (قراءة الكود)، ولم أتحقق من إعداد أسراره.
- **`saas_lifecycle_run`:** يعالج `active` و`provisioning` فقط. اختبار D1–D3: موقع `requested` عمره 60 يوماً لا يُمَسّ ولا إشعار له. **سلوك قائم** (D4/D5): موقع `provisioning` يبدأ عدّاد الـ30 يوماً من وقت إنشائه، فيُحذَّر ثم يُغلق إن لم يُستعمل (يُمدَّد بـ `extended_until`).
- **رصيد الذكاء:** `_saas_site_bi` يمنح رصيد خطة `public` (30 نصاً و3 صور) ورمز `api_token` عند الإدراج، حتى لطلب غير معتمد. لكن `saas_ai_charge` يرفض أي موقع حالته ليست `active` (C2/C5)، فلا استهلاك قبل اعتماد المزوّد. الرصيد لا يُمَسّ (C3) ولا صف استعمال (C4)، والرمز لا يظهر في أي مخرج للبوابة (C7) ولا يقرأه التاجر (C8). `saas_ai_charge` غير قابلة للاستدعاء من anon/authenticated (A4/A6). بعد اعتماد المزوّد يعمل ويخصم (C9)، وبعد الإيقاف يُرفض (C10).

## 4) نتائج الاختبارات (PostgreSQL 16 محلي مؤقت، آخر تشغيل)
**الخلاصة: ناجح 83، فاشل 0** (`bash docs/architecture/sdp-gateway/portal-review/v2/run.sh`).

مجموعات: **P** التطبيق ثلاث مرات والبصمات، **A** العزل والصلاحيات (A1–A38، بأدوار anon وauthenticated وبصفة المزوّد)، **B** الإلغاء والإشعارات، **C** رصيد الذكاء، **D** lifecycle، **R** التراجع.

| الاختبار | النتيجة |
|---|---|
| P0 تحكّم: زناد الحي الأصلي يُصدر إشعار deleted عند إلغاء requested (يثبت وجود المشكلة) | ناجح |
| P1 تطبيق portal-core.sql (المرة 1) | ناجح |
| P2 تطبيق portal-core.sql (المرة 2) | ناجح |
| P3 تطبيق portal-core.sql (المرة 3) | ناجح |
| P4 بصمة الدوال بعد المرة 3 = بعد المرة 1 (لا انجراف) | ناجح |
| P5 صفوف الحي القائمة (أليسوم) لم تتغير بعد 3 تطبيقات | ناجح |
| P6 زناد الإشعار تغيّر (الإصلاح مطبَّق) | ناجح |
| P7 الزناد ما زال مربوطاً وsecurity definer | ناجح |
| P8 saas_submit لم يُمَسّ (غير موجود في الملف) | ناجح |
| A1 anon ممنوع من portal_workspace | ناجح |
| A10 اسم فرعي مكرر يُرفض | ناجح |
| A11 B يطلب موقعاً | ناجح |
| A12 بريد غير مؤكَّد يُرفض | ناجح |
| A13 A يرى متجريه فقط (2) | ناجح |
| A14 portal_workspace لا تُرجع origin/api_token/notes | ناجح |
| A15 B يرى متجره فقط (1) | ناجح |
| A16 B يفتح متجره الجاهز ويحصل على الأصل | ناجح |
| A17 B يفتح متجر A ⇒ not_found | ناجح |
| A18 معرّف غير موجود ⇒ not_found (نفس الرد) | ناجح |
| A19 فتح متجر أليسوم ⇒ not_found | ناجح |
| A2 anon ممنوع من portal_request_site | ناجح |
| A20 A يفتح متجره الموقوف ⇒ suspended | ناجح |
| A21 A يفتح متجره قيد المراجعة ⇒ not_ready | ناجح |
| A22 A لا يقرأ saas_sites مباشرة | ناجح |
| A23 A لا يقرأ saas_customers مباشرة | ناجح |
| A24 A لا يقرأ saas_tickets مباشرة | ناجح |
| A25 A لا يقرأ saas_outbox مباشرة | ناجح |
| A26 A لا يدرج في saas_sites مباشرة | ناجح |
| A27 A لا يعدّل حالة موقعه مباشرة | ناجح |
| A28 A لا يرفع رصيد الذكاء مباشرة | ناجح |
| A29 A لا يستولي على عميل أليسوم | ناجح |
| A3 الدوال الداخلية مغلقة على anon | ناجح |
| A30 A يفتح تذكرة دعم | ناجح |
| A31 B لا يرى تذاكر A | ناجح |
| A32 B يرد على تذكرة A ⇒ not_found | ناجح |
| A33 B يربط تذكرة بموقع A ⇒ not_found | ناجح |
| A34 B يلغي طلب A ⇒ not_found | ناجح |
| A35 رسائل system لا تظهر للتاجر | ناجح |
| A36 غير المزوّد لا يربط عميلاً | ناجح |
| A37 غير المزوّد لا يشغّل lifecycle | ناجح |
| A38 المزوّد ما زال يرى كل المواقع | ناجح |
| A4 anon ممنوع من saas_ai_charge | ناجح |
| A5 الدوال الداخلية مغلقة على authenticated | ناجح |
| A6 authenticated ممنوع من saas_ai_charge | ناجح |
| A7 A يطلب موقعاً | ناجح |
| A8 A يطلب موقعاً ثانياً (عدة متاجر لحساب واحد) | ناجح |
| A9 اسم فرعي محجوز يُرفض | ناجح |
| B1 D يطلب موقعاً (بريد التاجر موجود في العميل) | ناجح |
| B10 active→deleting يصدر deleting | ناجح |
| B11 deleting→deleted يصدر deleted (إشعار حذف حقيقي باقٍ) | ناجح |
| B12 provisioning→deleted يصدر deleted (يبقى) | ناجح |
| B13 requested→suspended يصدر suspended (يبقى) | ناجح |
| B14 رفض المزوّد لطلب requested (→deleted) بلا إشعار حذف | ناجح |
| B2 قبل الإلغاء: لا صفوف outbox للموقع | ناجح |
| B3 D يلغي طلبه (requested) | ناجح |
| B4 حالة الموقع بعد الإلغاء = deleted | ناجح |
| B5 **لا إشعار «deleted»** في outbox بعد الإلغاء | ناجح |
| B6 لا أي صف outbox للموقع الملغى | ناجح |
| B7 التذكرة المرتبطة resolved | ناجح |
| B8 active→suspended يصدر إشعار suspended | ناجح |
| B9 suspended→active يصدر reactivated | ناجح |
| C1 الموقع requested يحمل رصيد خطة public (30/3) ورمز api (افتراضي الجدول) | ناجح |
| C10 الإيقاف يمنع الاستهلاك مجدداً | ناجح |
| C2 requested: saas_ai_charge مرفوض (suspended) | ناجح |
| C3 الرصيد لم يُمَسّ بعد المحاولة | ناجح |
| C4 لا صف استعمال saas_ai_usage | ناجح |
| C5 provisioning: مرفوض أيضاً | ناجح |
| C6 رمز غير معروف ⇒ unknown_token | ناجح |
| C7 رمز api لا يظهر في أي مخرج للبوابة | ناجح |
| C8 التاجر لا يقرأ رموز api عبر الجدول | ناجح |
| C9 بعد اعتماد المزوّد (active): يعمل ويخصم | ناجح |
| D1 lifecycle: طلب requested عمره 60 يوماً لا يُمَسّ | ناجح |
| D2 ولا إشعار له | ناجح |
| D3 كل مواقع requested كما هي بعد التشغيل | ناجح |
| D4 (سلوك قائم) provisioning عمره 60 يوماً بلا استعمال ⇒ suspended/inactive | ناجح |
| D5 (سلوك قائم) provisioning عمره 25 يوماً ⇒ تحذير warn قبل الإغلاق | ناجح |
| D6 إعادة تشغيل lifecycle لا تكرّر الإشعارات (dedupe) | ناجح |
| R1 تنفيذ portal-core-rollback.sql | ناجح |
| R2 بعد التراجع: زناد الإشعار مطابق للأصل بصمةً | ناجح |
| R3 بعد التراجع: لا دوال portal*/_portal* ولا saas_admin_link_owner | ناجح |
| R4 بعد التراجع: صفوف أليسوم كما كانت | ناجح |
| R5 بعد التراجع: العمودان باقيان (owner_uid, opened_by) وبياناتهما سليمة | ناجح |
| R6 إعادة التطبيق بعد التراجع تنجح | ناجح |

ملاحظات صدق:
- في أول تشغيل فشلت 6 اختبارات، كلها خلل في أداة الاختبار لا في SQL: صلاحية جداول الاختبار المؤقتة، ومقارنة صفوف أليسوم بعد إضافة العمودين الجديدين، واختبار lifecycle الذي كان يعمل بصفة `postgres` فيتجاوز فحص الصلاحية (أُعيد بجلسة `authenticator`-مكافئة)، وفحص C9 الذي قرأ لقطة قبل الخصم. أصلحتُها وأعدتُ التشغيل كاملاً.
- P0 تحكّم: الزناد الأصلي (قبل الإصلاح) يُصدر فعلاً إشعار `deleted` عند إلغاء requested، فالمشكلة حقيقية والإصلاح يزيلها.
- إعادة التطبيق 3 مرات: بصمة دوال البوابة متطابقة، وصفوف أليسوم (دون العمودين الجديدين) لم تتغيّر.

## 5) ما بقي غير مختبر
- **كل شيء على الحي:** الاختبارات على نسخة محلية تحاكي الحي من قراءة أعمدته ودواله وزناداته، لا على الحي نفسه. قد يوجد فرق لم أقرأه (دوال أو زنادات أو قيود أخرى).
- عامل `saas-notify` والأسرار وإرسال بريد أو واتساب فعلاً.
- أداء الدوال مع بيانات كبيرة، وتنفيذها عبر PostgREST (تنسيق JWT الحقيقي بدل محاكاته بـ `request.jwt.claim`).
- `get_advisors` الأمني بعد التطبيق.
- مهمة الإغلاق التلقائي المجدولة: لا pg_cron في الحي؛ لا أعرف من يستدعي `saas_lifecycle_run` فعلاً.
- الصفحات الأمامية مع الدوال الحية (اختُبرت على محاكاة فقط).

## 6) خطة التراجع
`platform/supabase/portal-core-rollback.sql`: يعيد `_saas_site_notify` إلى نسخة الحي الأصلية (بلا حارس requested) ثم يحذف دوال البوابة الاثنتي عشرة. **العمودان `owner_uid` و`opened_by` يبقيان** (إضافة غير مؤذية؛ تعليمات حذفهما في ملف التراجع لمن أراد). لا يمسّ أي صف. اختُبر: R1–R6 (يعيد بصمة الزناد الأصلي، يزيل الدوال، صفوف أليسوم كما كانت، وإعادة التطبيق بعده تنجح).

## 7) ترتيب التنفيذ المقترح على الإنتاج (بعد موافقتك الصريحة)
1. التأكد من وجود نسخة احتياطية أو استرجاع زمني (PITR) للمشروع، ومن أن لا مهمة نشر جارية.
2. قراءة فقط قبل التطبيق: تسجيل بصمة `_saas_site_notify` وعدد الصفوف في `saas_customers/sites/tickets/messages/outbox` وقائمة الدوال المعنية.
3. تطبيق `portal-core.sql` كما هو في معاملة واحدة (migration واحدة).
4. قراءة بعد التطبيق: وجود الدوال الاثنتي عشرة، صلاحياتها (anon بلا تنفيذ؛ authenticated على الدوال العامة فقط)، تطابق عدد الصفوف، وبصمة الزناد الجديدة.
5. `get_advisors` الأمني.
6. اختبار حي بحساب اختبار (تسجيل، طلب موقع، إلغاؤه، التأكد أن لا إشعار deleted، عزل الحسابات)، ثم حذف بيانات الاختبار بإذنك.
7. فقط بعد النجاح: دمج صفحات SDP المرتبطة ونشرها. التراجع عند أي فشل بالملف المرفق.

لا يغيّر هذا `saas_submit` الحي (ينشئ موقعاً `active` من أصل مجهول وهذا قائم اليوم) ولا يشغّل `hardening-v02.sql`. إصلاحهما قراران منفصلان.

## 8) SQL النهائي كاملاً — `platform/supabase/portal-core.sql`
```sql
-- ════════════════════════════════════════════════════════════════════
-- portal-core.sql — بوابة SDP (النسخة المرشحة للتطبيق على الحي؛ **لم تُطبَّق**): حساب التاجر ← مساحة عملي/مواقعي ← طلب موقع ← فتح لوحة موقعه.
-- المرجع: docs/architecture/sdp-gateway/portal-review/PORTAL-SQL-REVIEW.md ثم FINAL-REPORT.md. التطبيق بموافقة المالك الصريحة فقط.
-- هذا الملف **يحلّ مكان portal.sql** على الحي: الأقسام 1–6 و8 منه حرفياً، **بلا القسم 7 (saas_submit)** الذي يحتاج hardening-v02
-- (غير مطبَّق ولا ينطبق على الحي: لا مخطط editor ولا العمود saas_sites.verified). saas_submit الحي لا يُمَسّ إطلاقاً.
-- جديد هنا: القسم 9 — زناد _saas_site_notify لا يُصدر إشعار «حُذف موقعك» عند إلغاء/رفض طلب بحالة requested (يبقى كل إشعار آخر).
-- idempotent: add column if not exists / do-block للقيود / create or replace؛ بلا حذف بيانات؛ بلا جداول جديدة؛ RLS كما هي.
-- المتطلبات (موجودة في الحي): saas_customers/saas_sites/saas_tickets/saas_messages، is_saas_admin()، _saas_origin، الزنادات القائمة.
-- التراجع: portal-core-rollback.sql.
-- ════════════════════════════════════════════════════════════════════

-- 1) الملكية
alter table public.saas_customers add column if not exists owner_uid uuid;
alter table public.saas_tickets add column if not exists opened_by uuid;
do $$ begin
  begin alter table public.saas_customers add constraint saas_customers_owner_uid_key unique (owner_uid); exception when duplicate_object or duplicate_table then null; end;
  begin alter table public.saas_customers add constraint saas_customers_owner_uid_fkey foreign key (owner_uid) references auth.users (id) on delete set null; exception when duplicate_object then null; end;
  begin alter table public.saas_tickets add constraint saas_tickets_opened_by_fkey foreign key (opened_by) references auth.users (id) on delete set null; exception when duplicate_object then null; end;
end $$;
create index if not exists saas_tickets_opened_by_idx on public.saas_tickets (opened_by, created_at desc) where opened_by is not null;

-- 2) مساعدات داخلية (لا تُستدعى من الواجهة)
-- مستخدم موثَّق ببريد مؤكَّد وغير محظور؛ وإلا null
create or replace function public._portal_uid() returns uuid
language sql stable security definer set search_path = public as $$
  select u.id from auth.users u
   where u.id = auth.uid() and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until < now());
$$;
revoke all on function public._portal_uid() from public, anon, authenticated;

-- المسار الوحيد للملكية: عميل owner_uid = auth.uid() (يُنشأ عند الطلب فقط)
create or replace function public._portal_customer(p_create boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); c uuid; em text;
begin
  if u is null then return null; end if;
  select id into c from public.saas_customers where owner_uid = u;
  if c is null and p_create then
    select email into em from auth.users where id = u;
    insert into public.saas_customers (name, email, status, owner_uid)
    values (left(coalesce(nullif(split_part(coalesce(em, ''), '@', 1), ''), 'customer'), 120), left(em, 160), 'lead', u)
    on conflict (owner_uid) do nothing returning id into c;
    if c is null then select id into c from public.saas_customers where owner_uid = u; end if;
  end if;
  return c;
end $$;
revoke all on function public._portal_customer(boolean) from public, anon, authenticated;

-- المرحلة المعروضة للتاجر مشتقّة من (حالة الموقع، حالة آخر تذكرة site_create) — لا قيم status جديدة
create or replace function public._portal_stage(p_site_status text, p_ticket_status text, p_origin text) returns text
language sql immutable as $$
  select case p_site_status
    when 'requested' then case p_ticket_status when 'open' then 'received' when 'waiting' then 'waiting' else 'review' end
    when 'provisioning' then 'provisioning'
    when 'active' then case when coalesce(p_origin, '') ~* '^https://[a-z0-9.-]+(:[0-9]+)?$' then 'ready' else 'provisioning' end
    when 'suspended' then 'suspended'
    when 'deleting' then 'deleting'
    when 'deleted' then case when p_ticket_status = 'rejected' then 'rejected' else 'cancelled' end
    else 'review' end
$$;
revoke all on function public._portal_stage(text, text, text) from public, anon, authenticated;

-- 3) طلب موقع جديد
create or replace function public.portal_request_site(p_name text, p_sub text default null, p_kind text default 'ask', p_mode text default 'platform', p_domain text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  u uuid; cid uuid; sid uuid; tid uuid; tnum bigint; em text;
  nm text := btrim(coalesce(p_name, ''));
  sb text := lower(btrim(coalesce(p_sub, '')));
  kd text := coalesce(nullif(btrim(p_kind), ''), 'ask');
  md text := coalesce(nullif(btrim(p_mode), ''), 'platform');
  dm text := lower(btrim(coalesce(p_domain, '')));
  reserved text[] := array['www', 'admin', 'api', 'app', 'mail', 'saas', 'platform', 'support', 'help', 'static', 'cdn', 'ftp', 'smtp', 'imap', 'pop', 'ns1', 'ns2', 'alyssum', 'alyssumdz', 'sdp', 'store', 'shop', 'hub', 'login', 'account', 'auth', 'service', 'status', 'dev', 'test', 'staging', 'blog', 'docs'];
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  u := public._portal_uid();
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  if char_length(nm) not between 2 and 120 then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
  if kd not in ('physical', 'digital', 'ask') then return jsonb_build_object('ok', false, 'error', 'bad_kind'); end if;
  if md not in ('platform', 'own', 'request') then return jsonb_build_object('ok', false, 'error', 'bad_mode'); end if;
  if md = 'platform' or sb <> '' then
    if sb !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' or sb like '%--%' then return jsonb_build_object('ok', false, 'error', 'bad_sub'); end if;
    if sb = any (reserved) then return jsonb_build_object('ok', false, 'error', 'sub_reserved'); end if;
  else sb := null; end if;
  if md in ('own', 'request') then
    if char_length(dm) > 120 or dm !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$' then return jsonb_build_object('ok', false, 'error', 'bad_domain'); end if;
  else dm := ''; end if;
  if sb is not null and exists (select 1 from public.saas_sites where (lower(sub) = sb or lower(host) = sb) and status <> 'deleted') then
    return jsonb_build_object('ok', false, 'error', 'sub_taken');
  end if;

  cid := public._portal_customer(true);
  -- حدود لكل uid (سطل مستقل عن سقف saas_submit العالمي): ≤3 مفتوحة، 3/ساعة، 5/يوم — تُعاد قيمة لا استثناء
  if (select count(*) from public.saas_sites where customer_id = cid and status in ('requested', 'provisioning')) >= 3 then return jsonb_build_object('ok', false, 'error', 'too_many_open'); end if;
  if (select count(*) from public.saas_tickets where opened_by = u and kind = 'site_create' and created_at > now() - interval '1 hour') >= 3 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if (select count(*) from public.saas_tickets where opened_by = u and kind = 'site_create' and created_at > now() - interval '1 day') >= 5 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;

  begin
    insert into public.saas_sites (customer_id, name, sub, domain_mode, domain, domain_status, status)
    values (cid, nm, sb, md, nullif(dm, ''), case when md in ('own', 'request') then 'requested' else 'none' end, 'requested')
    returning id into sid;
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'sub_taken');
  end;
  select email into em from auth.users where id = u;
  insert into public.saas_tickets (kind, subject, body, payload, site_id, customer_id, origin, contact, priority, opened_by)
  values ('site_create', left('طلب موقع جديد: ' || nm, 200), '',
          jsonb_build_object('new', jsonb_strip_nulls(jsonb_build_object('name', nm, 'sub', sb, 'mode', md, 'domain', nullif(dm, ''), 'kind', kd, 'source', 'portal'))),
          sid, cid, null, jsonb_build_object('email', em), 'normal', u)
  returning id, num into tid, tnum;
  insert into public.saas_messages (ticket_id, author, body) values (tid, 'customer', left('طلب موقع جديد: ' || nm, 200));
  return jsonb_build_object('ok', true, 'site_id', sid, 'ticket_num', tnum, 'stage', 'review');
end $$;

-- 4) «مواقعي»
create or replace function public.portal_my_sites() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := public._portal_uid(); r jsonb;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  select coalesce(jsonb_agg(q.x order by q.created desc), '[]'::jsonb) into r from (
    select s.created_at as created,
           jsonb_strip_nulls(jsonb_build_object(
             'id', s.id, 'name', s.name, 'sub', s.sub,
             'stage', public._portal_stage(s.status, tk.status, s.origin),
             'origin', case when s.status = 'active' and public._portal_stage(s.status, tk.status, s.origin) = 'ready' then s.origin end,
             'domain_mode', s.domain_mode, 'domain', s.domain, 'domain_status', s.domain_status,
             'created_at', s.created_at, 'activated_at', s.activated_at)) as x
      from public.saas_sites s
      join public.saas_customers c on c.id = s.customer_id
      left join lateral (select t.status from public.saas_tickets t where t.site_id = s.id and t.kind = 'site_create' order by t.created_at desc limit 1) tk on true
     where c.owner_uid = u
     order by s.created_at desc limit 50) q;
  return jsonb_build_object('ok', true, 'sites', r);
end $$;

-- إلغاء طلب لم يبدأ تجهيزه (requested فقط)
create or replace function public.portal_cancel_request(p_site uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); n int;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  update public.saas_sites s set status = 'deleted'
   where s.id = p_site and s.status = 'requested'
     and exists (select 1 from public.saas_customers c where c.id = s.customer_id and c.owner_uid = u);
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  update public.saas_tickets set status = 'resolved' where site_id = p_site and kind = 'site_create' and status in ('new', 'open', 'waiting');
  return jsonb_build_object('ok', true);
end $$;

-- 5) الدعم: تذاكري (المفتوحة بحسابي فقط: opened_by) + فتح تذكرة + رد
create or replace function public.portal_my_tickets() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := public._portal_uid(); r jsonb;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  select coalesce(jsonb_agg(q.x order by q.created desc), '[]'::jsonb) into r from (
    select t.created_at as created,
           jsonb_build_object('id', t.id, 'num', t.num, 'kind', t.kind, 'subject', t.subject, 'status', t.status, 'site_id', t.site_id,
                              'created_at', t.created_at, 'updated_at', t.updated_at,
                              'messages', coalesce((select jsonb_agg(jsonb_build_object('author', m.author, 'body', m.body, 'created_at', m.created_at) order by m.created_at)
                                                      from (select * from public.saas_messages mm where mm.ticket_id = t.id and not mm.internal and mm.author <> 'system' order by mm.created_at desc limit 20) m), '[]'::jsonb)) as x
      from public.saas_tickets t where t.opened_by = u order by t.created_at desc limit 50) q;
  return jsonb_build_object('ok', true, 'tickets', r);
end $$;

create or replace function public.portal_open_ticket(p_kind text, p_subject text, p_body text default '', p_site uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); cid uuid; sid uuid; tid uuid; tnum bigint; em text;
  k text := coalesce(nullif(btrim(p_kind), ''), 'support'); sj text := btrim(coalesce(p_subject, '')); bd text := btrim(coalesce(p_body, ''));
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  if k not in ('support', 'billing') then return jsonb_build_object('ok', false, 'error', 'bad_kind'); end if;
  if char_length(sj) not between 2 and 200 then return jsonb_build_object('ok', false, 'error', 'bad_subject'); end if;
  if char_length(bd) > 6000 then return jsonb_build_object('ok', false, 'error', 'too_long'); end if;
  if (select count(*) from public.saas_tickets where opened_by = u and created_at > now() - interval '1 hour') >= 8 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if (select count(*) from public.saas_tickets where opened_by = u and created_at > now() - interval '1 day') >= 25 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if p_site is not null then                                                  -- التحقق من الملكية قبل إنشاء أي سجل عميل
    select s.id into sid from public.saas_sites s where s.id = p_site and s.customer_id = public._portal_customer(false);
    if sid is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  end if;
  cid := public._portal_customer(true);
  select email into em from auth.users where id = u;
  insert into public.saas_tickets (kind, subject, body, payload, site_id, customer_id, origin, contact, priority, opened_by)
  values (k, sj, bd, jsonb_build_object('source', 'portal'), sid, cid, null, jsonb_build_object('email', em), case when k = 'billing' then 'high' else 'normal' end, u)
  returning id, num into tid, tnum;
  insert into public.saas_messages (ticket_id, author, body) values (tid, 'customer', case when bd = '' then sj else bd end);
  return jsonb_build_object('ok', true, 'id', tid, 'num', tnum);
end $$;

create or replace function public.portal_ticket_reply(p_ticket uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); bd text := btrim(coalesce(p_body, '')); t public.saas_tickets;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  if char_length(bd) not between 1 and 2000 then return jsonb_build_object('ok', false, 'error', 'bad_body'); end if;
  select * into t from public.saas_tickets where id = p_ticket and opened_by = u;
  if t.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if (select count(*) from public.saas_messages m join public.saas_tickets x on x.id = m.ticket_id where x.opened_by = u and m.author = 'customer' and m.created_at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  insert into public.saas_messages (ticket_id, author, body) values (t.id, 'customer', bd);
  update public.saas_tickets set last_customer_at = now(), admin_read = false,
         status = case when status in ('waiting', 'resolved') then 'open' else status end
   where id = t.id;
  return jsonb_build_object('ok', true);
end $$;

-- 6) للمزوّد فقط: ربط عميل قائم (مثل أليسوم) بمستخدم Auth — لا ربط تلقائي بالبريد
create or replace function public.saas_admin_link_owner(p_customer uuid, p_uid uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cur uuid;
begin
  if not public.is_saas_admin() then raise exception 'unauthorized' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users where id = p_uid and email_confirmed_at is not null) then return jsonb_build_object('ok', false, 'error', 'user_not_confirmed'); end if;
  select owner_uid into cur from public.saas_customers where id = p_customer;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if cur is not null and cur <> p_uid then return jsonb_build_object('ok', false, 'error', 'already_linked'); end if;
  begin update public.saas_customers set owner_uid = p_uid where id = p_customer;
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'user_has_customer'); end;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.portal_request_site(text, text, text, text, text), public.portal_my_sites(), public.portal_cancel_request(uuid),
  public.portal_my_tickets(), public.portal_open_ticket(text, text, text, uuid), public.portal_ticket_reply(uuid, text), public.saas_admin_link_owner(uuid, uuid) from public, anon;
grant execute on function public.portal_request_site(text, text, text, text, text), public.portal_my_sites(), public.portal_cancel_request(uuid),
  public.portal_my_tickets(), public.portal_open_ticket(text, text, text, uuid), public.portal_ticket_reply(uuid, text), public.saas_admin_link_owner(uuid, uuid) to authenticated;

-- 8) «مساحة عملي» (My Workspace): قائمة متاجر الحساب بحالتها الفعلية + فتح لوحة متجر بعد تحقق الخادم من الملكية. لا جداول جديدة ولا تغيير لما سبق.
--    portal_workspace: لا تُرجع origin أبداً (الأصل لا يخرج إلا من portal_site_open عند الضغط)، ولا api_token/notes/dns/plan/host/source/ai_*/cf_*.
--       حقل reason لا يظهر إلا لمرحلة «waiting» وهو آخر رسالة ظاهرة للتاجر من الفريق (ليست داخلية ولا نظامية) — نفس ما يراه في «حسابي».
--       kind (physical|digital) من حمولة آخر تذكرة site_create (ما اختاره التاجر وقت الطلب)؛ قيمة «ask» لا تُرجَع. waiting = عدد تذاكر التاجر التي تنتظر ردّه (للجرس).
--    portal_site_open: الملكية من auth.uid() ← saas_customers.owner_uid؛ موقع غيري أو غير موجود ⇒ not_found بلا فرق (لا كشف وجود)؛ مرحلة غير «ready» ⇒ suspended/not_ready.
create or replace function public.portal_workspace() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := public._portal_uid(); r jsonb; n int;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  select coalesce(jsonb_agg(q.x order by q.created desc), '[]'::jsonb) into r from (
    select s.created_at as created,
           jsonb_strip_nulls(jsonb_build_object(
             'id', s.id, 'name', s.name, 'stage', st.stage,
             'kind', case when tk.skind in ('physical', 'digital') then tk.skind end,
             'domain_mode', s.domain_mode,
             'domain', coalesce(nullif(s.domain, ''), case when st.stage = 'ready' then substring(s.origin from '^https://([^/:]+)') end),
             'domain_status', s.domain_status,
             'created_at', s.created_at, 'activated_at', s.activated_at,
             'reason', case when st.stage = 'waiting' then msg.body end)) as x
      from public.saas_sites s
      join public.saas_customers c on c.id = s.customer_id
      left join lateral (select t.id, t.status, t.payload -> 'new' ->> 'kind' as skind
                           from public.saas_tickets t where t.site_id = s.id and t.kind = 'site_create' order by t.created_at desc limit 1) tk on true
      cross join lateral (select public._portal_stage(s.status, tk.status, s.origin) as stage) st
      left join lateral (select left(m.body, 400) as body from public.saas_messages m
                          where m.ticket_id = tk.id and not m.internal and m.author not in ('customer', 'system') order by m.created_at desc limit 1) msg on true
     where c.owner_uid = u and st.stage <> 'cancelled'
     order by s.created_at desc limit 50) q;
  select count(*) into n from public.saas_tickets t where t.opened_by = u and t.status = 'waiting';
  return jsonb_build_object('ok', true, 'sites', r, 'waiting', n);
end $$;

create or replace function public.portal_site_open(p_site uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := public._portal_uid(); r record; st text;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  select s.status as sstatus, s.origin as sorigin, tk.status as tstatus into r
    from public.saas_sites s
    join public.saas_customers c on c.id = s.customer_id and c.owner_uid = u
    left join lateral (select t.status from public.saas_tickets t where t.site_id = s.id and t.kind = 'site_create' order by t.created_at desc limit 1) tk on true
   where s.id = p_site;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  st := public._portal_stage(r.sstatus, r.tstatus, r.sorigin);
  if st = 'suspended' then return jsonb_build_object('ok', false, 'error', 'suspended'); end if;
  if st <> 'ready' then return jsonb_build_object('ok', false, 'error', 'not_ready'); end if;
  return jsonb_build_object('ok', true, 'origin', r.sorigin);
end $$;
revoke all on function public.portal_workspace(), public.portal_site_open(uuid) from public, anon;
grant execute on function public.portal_workspace(), public.portal_site_open(uuid) to authenticated;

-- 9) _saas_site_notify (زناد قائم): نسخة الحي حرفياً + سطر واحد (موسوم «جديد»).
--    إلغاء التاجر طلباً لم يبدأ (requested ← deleted) أو رفض المزوّد له لا يُرسل «تم حذف موقعك … بقرار إداري» لموقع لم يُنشأ أصلاً.
--    كل انتقال آخر يبقى كما كان: suspended / reactivated / deleting / deleted (من provisioning أو active …).
create or replace function public._saas_site_notify() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare k text; v jsonb;
begin
  if new.status is not distinct from old.status then return new; end if;
  if old.status = 'requested' and new.status = 'deleted' then return new; end if;                                   -- جديد
  v := jsonb_build_object('date', to_char(coalesce(new.deletion_at, now()), 'YYYY-MM-DD'), 'reason', case coalesce(new.closed_reason, '') when 'inactive' then 'لعدم الاستعمال خلال المدة المحددة' when 'expired' then 'لانتهاء الاشتراك' else 'بقرار إداري' end);
  k := case when new.status = 'suspended' then 'suspended' when new.status = 'active' and old.status = 'suspended' then 'reactivated' when new.status = 'deleting' then 'deleting' when new.status = 'deleted' then 'deleted' else null end;
  if k is not null then perform public._saas_queue(new, k, new.status || ':' || extract(epoch from now())::bigint, v); end if;
  return new;
end $$;

```

## 9) SQL التراجع — `platform/supabase/portal-core-rollback.sql`
```sql
-- ════════════════════════════════════════════════════════════════════
-- portal-core-rollback.sql — تراجع يدوي عن portal-core.sql (لا يُنفَّذ إلا بأمر المالك). لا يحذف بيانات المستخدمين.
-- 1) يعيد زناد _saas_site_notify إلى نسخة الحي الأصلية حرفياً.  2) يحذف دوال البوابة الاثنتي عشرة.
-- العمودان saas_customers.owner_uid وsaas_tickets.opened_by (والفهرس) يبقيان: لا شيء يقرؤهما غير دوال البوابة. لحذفهما (بعد أخذ نسخة):
--   alter table public.saas_customers drop column owner_uid; alter table public.saas_tickets drop column opened_by;  (يتطلب لا بيانات مرتبطة)
-- ════════════════════════════════════════════════════════════════════
create or replace function public._saas_site_notify() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare k text; v jsonb;
begin
  if new.status is not distinct from old.status then return new; end if;
  v := jsonb_build_object('date', to_char(coalesce(new.deletion_at, now()), 'YYYY-MM-DD'), 'reason', case coalesce(new.closed_reason, '') when 'inactive' then 'لعدم الاستعمال خلال المدة المحددة' when 'expired' then 'لانتهاء الاشتراك' else 'بقرار إداري' end);
  k := case when new.status = 'suspended' then 'suspended' when new.status = 'active' and old.status = 'suspended' then 'reactivated' when new.status = 'deleting' then 'deleting' when new.status = 'deleted' then 'deleted' else null end;
  if k is not null then perform public._saas_queue(new, k, new.status || ':' || extract(epoch from now())::bigint, v); end if;
  return new;
end $$;

drop function if exists public.portal_request_site(text,text,text,text,text), public.portal_my_sites(), public.portal_cancel_request(uuid),
  public.portal_my_tickets(), public.portal_open_ticket(text,text,text,uuid), public.portal_ticket_reply(uuid,text), public.portal_workspace(), public.portal_site_open(uuid),
  public.saas_admin_link_owner(uuid,uuid), public._portal_stage(text,text,text), public._portal_customer(boolean), public._portal_uid();

```
