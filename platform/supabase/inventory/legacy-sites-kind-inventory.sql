-- legacy-sites-kind-inventory.sql — حصر المواقع القديمة التي ليس لها نوع (kind) موثَّق. **قراءة فقط. لم يُشغَّل على أي قاعدة حية.**
--
-- الغرض: قبل أن يرفض publish-site كل موقع بلا نوع موثَّق، نحصر أي المواقع ستُرفض ولماذا، كي يُقرَّر نوعها بيد المالك ثم يُسجَّل بـSQL مستقل بعد مراجعته.
-- قواعد صارمة:
--   • SELECT فقط على جدولين: saas_sites وsaas_tickets. لا كتابة ولا DDL ولا دوال ذات أثر. يكفيه صلاحية SELECT عليهما.
--   • لا تخمين للنوع من اسم الموقع أو محتواه أو نطاقه أو قالبه أو خطته: النوع «موثَّق» فقط إن سُجِّل في payload.new.kind لتذكرة site_create.
--     عمود display_name للتعريف البشري فقط ولا يدخل في أي شرط تصنيف (يفحص الاختبار ذلك).
--   • منطق «OK» مطابق لمحلّل platform/tools/resolve-site-kind.py (أحدث تذكرة غير مرفوضة بنوع صالح حرفياً، لا تذكرة أخرى بنوع صالح مختلف،
--     ولا اختلاف عميل بين الموقع وأي تذكرة). أي موقع ليس OK ولا محذوفاً هو «قديم» وسيُرفض نشره حتى يُسجَّل نوعه.
-- التشغيل (عند موافقتك المستقلة فقط): كل استعلام Q1..Q3 وحده في محرّر SQL أو عبر أداة قراءة؛ الفواصل `-- ==== Qn` يقرؤها الاختبار.
--
-- الفئات (حصرية):
--   OK                       موثَّق ويقبله المحلّل (ليس قديماً).
--   K1_KNOWN_RECORDABLE      نوع معروف ويمكن تسجيله: تذكرة واحدة غير مرفوضة قيمة نوعها صالحة بعد lower+trim فقط (مثل 'Web ' أو 'PHYSICAL'):
--                            القيمة صريحة والمشكلة في الصياغة وحدها؛ التسجيل = تطبيع القيمة بقرارك.
--   K2_NEEDS_REVIEW          نوع غير معروف ويحتاج مراجعة: تذكرة واحدة بلا نوع/نوع غير صالح/ليس نصاً/حمولة تالفة، أو اختلاف عميل التذكرة عن عميل الموقع.
--   K3_MULTI_OR_CONFLICT     تذاكر متعددة أو متعارضة: أكثر من تذكرة site_create غير مرفوضة ولا يحسمها المحلّل (أنواع صالحة متعارضة، أو الأحدث بلا نوع صالح…).
--   K4_NO_SUFFICIENT_TICKET  لا توجد تذكرة كافية: لا تذكرة site_create غير مرفوضة (لا شيء، أو كلها مرفوضة).
--   X_DELETED                موقع محذوف: يُستبعد من الحصر ويُعدّ فقط.
-- أعمدة إضافية: blocked_by_status (suspended/deleting/deleted: سيُرفض بالحالة أيضاً)، protected_owner_demo (plan='owner': أليسوم؛ لا يدخل أي تسجيل آلي أبداً).

-- ==== Q1 — الحصر التفصيلي: سطر لكل موقع قديم (كل ما ليس OK ولا محذوفاً)
with
-- >>> BASE_CTE_BEGIN  (هذا المقطع مطابق حرفياً في ملفّي الحصر والتحقق؛ يفحص الاختبار تطابقه)
kinds(k) as (values ('ask'), ('physical'), ('digital'), ('web')),
tk0 as (   -- تذاكر site_create المرتبطة بموقع، الأحدث أولاً؛ أحدث 20 فقط لكل موقع كما يقرأ resolve-site-kind.py
  select t.id as ticket_id, t.site_id, t.status as ticket_status, t.created_at, t.customer_id as ticket_customer,
         t.origin as ticket_origin, to_jsonb(t) ->> 'opened_by' as opened_by,
         case when jsonb_typeof(t.payload) = 'object' and jsonb_typeof(t.payload -> 'new') = 'object' then t.payload -> 'new' end as nw,
         row_number() over (partition by t.site_id order by t.created_at desc, t.id desc) as rn
  from public.saas_tickets t
  where t.kind = 'site_create' and t.site_id is not null
),
tk as (select tk0.*, jsonb_typeof(nw -> 'kind') as kt, case when jsonb_typeof(nw -> 'kind') = 'string' then nw ->> 'kind' end as kraw from tk0 where rn <= 20),
tkc as (   -- حالة نوع كل تذكرة: exact صالح حرفياً | normalizable صالح بعد lower+trim فقط | invalid_string | not_string | absent
  select tk.*, case when kt = 'string' and kraw in (select k from kinds) then 'exact'
                    when kt = 'string' and lower(btrim(kraw)) in (select k from kinds) then 'normalizable'
                    when kt = 'string' then 'invalid_string'
                    when kt is not null then 'not_string'
                    else 'absent' end as kstate
  from tk
),
live as (select * from tkc where ticket_status <> 'rejected'),
newest as (select distinct on (site_id) site_id, ticket_id, kstate, kraw, (nw is null) as nw_missing from live order by site_id, created_at desc, ticket_id desc),
agg as (
  select s.id as site_id,
         (select count(*) from tkc x where x.site_id = s.id) as n_all,
         (select count(*) from live x where x.site_id = s.id) as n_live,
         (select count(distinct x.kraw) from live x where x.site_id = s.id and x.kstate = 'exact') as n_exact_kinds,
         (select array_agg(distinct x.kraw order by x.kraw) from live x where x.site_id = s.id and x.kstate = 'exact') as exact_kinds,
         exists (select 1 from tkc x where x.site_id = s.id and s.customer_id is not null and x.ticket_customer is not null and x.ticket_customer <> s.customer_id) as cust_mismatch,
         exists (select 1 from tkc x where x.site_id = s.id and (x.nw ->> 'source' = 'portal' or x.opened_by is not null)) as via_portal,
         exists (select 1 from tkc x where x.site_id = s.id and x.ticket_origin is not null) as via_store_panel
  from public.saas_sites s
),
facts as (   -- لا يدخل اسم الموقع ولا محتواه في أي شرط تصنيف؛ يُعرض للتعريف فقط
  select s.id as site_id, s.status as site_status, s.plan, s.customer_id, s.created_at, s.name as display_name, s.origin, s.domain_mode,
         coalesce(to_jsonb(s) ->> 'lifecycle_managed', '') = 'true' as lifecycle_managed,
         coalesce(to_jsonb(s) ->> 'source', '') like 'sb:%' as published_from_storage,
         a.n_all, a.n_live, a.n_exact_kinds, a.exact_kinds, a.cust_mismatch, a.via_portal, a.via_store_panel,
         n.kstate as newest_kstate, n.kraw as newest_kraw, coalesce(n.nw_missing, false) as nw_missing,
         (s.status <> 'deleted' and a.n_live >= 1 and n.kstate = 'exact' and a.n_exact_kinds = 1 and not a.cust_mismatch) as is_ok
  from public.saas_sites s join agg a on a.site_id = s.id left join newest n on n.site_id = s.id
),
classified as (
  select f.*,
         case when f.site_status = 'deleted' then 'X_DELETED'
              when f.is_ok then 'OK'
              when f.n_live >= 2 then 'K3_MULTI_OR_CONFLICT'
              when f.n_live = 0 then 'K4_NO_SUFFICIENT_TICKET'
              when f.newest_kstate = 'normalizable' and not f.cust_mismatch then 'K1_KNOWN_RECORDABLE'
              else 'K2_NEEDS_REVIEW' end as category,
         case when f.site_status = 'deleted' then 'deleted_site_excluded'
              when f.is_ok then 'documented'
              when f.n_live >= 2 then case when f.cust_mismatch then 'multiple_live_tickets_customer_mismatch'
                                           when f.n_exact_kinds >= 2 then 'conflicting_valid_kinds'
                                           when f.newest_kstate <> 'exact' then 'multiple_live_tickets_newest_kind_not_valid'
                                           else 'multiple_live_tickets' end
              when f.n_live = 0 then case when f.n_all = 0 then 'no_site_create_ticket' else 'only_rejected_site_create_tickets' end
              when f.cust_mismatch then 'ticket_customer_mismatch'
              when f.newest_kstate = 'normalizable' then 'kind_value_needs_normalization'
              when f.nw_missing then 'payload_new_missing_or_malformed'
              when f.newest_kstate = 'absent' then 'kind_missing_in_ticket'
              when f.newest_kstate = 'not_string' then 'kind_not_a_string'
              else 'kind_value_invalid' end as reason,
         case when f.plan = 'owner' then 'owner_demo'
              when f.via_portal or f.lifecycle_managed then 'portal'
              when f.via_store_panel then 'store_panel_ticket'
              when f.n_all > 0 then 'other_ticket'
              when f.origin is not null and f.domain_mode = 'own' then 'auto_registered_store'
              else 'unknown_no_evidence' end as creation_source,
         (f.site_status in ('suspended', 'deleting', 'deleted')) as blocked_by_status,
         (f.plan = 'owner') as protected_owner_demo
  from facts f
)
-- <<< BASE_CTE_END
select c.site_id, c.site_status, c.creation_source,
       c.n_all as site_create_tickets, c.n_live as live_tickets,
       (select coalesce(jsonb_object_agg(q.k, q.n), '{}'::jsonb) from (select t.kind as k, count(*) as n from public.saas_tickets t where t.site_id = c.site_id group by t.kind) q) as ticket_kinds,
       (c.n_exact_kinds >= 1) as has_valid_kind_ticket, c.exact_kinds as recorded_kinds, left(c.newest_kraw, 60) as newest_ticket_kind_raw,
       c.category, c.reason, c.blocked_by_status, c.protected_owner_demo, c.published_from_storage, c.created_at, c.customer_id, left(c.display_name, 60) as display_name
from classified c
where c.category not in ('OK', 'X_DELETED')
order by c.category, c.created_at, c.site_id;

-- ==== Q2 — الأعداد الإجمالية لكل فئة (مع المجموع الكلي)
with
-- >>> BASE_CTE_BEGIN  (هذا المقطع مطابق حرفياً في ملفّي الحصر والتحقق؛ يفحص الاختبار تطابقه)
kinds(k) as (values ('ask'), ('physical'), ('digital'), ('web')),
tk0 as (   -- تذاكر site_create المرتبطة بموقع، الأحدث أولاً؛ أحدث 20 فقط لكل موقع كما يقرأ resolve-site-kind.py
  select t.id as ticket_id, t.site_id, t.status as ticket_status, t.created_at, t.customer_id as ticket_customer,
         t.origin as ticket_origin, to_jsonb(t) ->> 'opened_by' as opened_by,
         case when jsonb_typeof(t.payload) = 'object' and jsonb_typeof(t.payload -> 'new') = 'object' then t.payload -> 'new' end as nw,
         row_number() over (partition by t.site_id order by t.created_at desc, t.id desc) as rn
  from public.saas_tickets t
  where t.kind = 'site_create' and t.site_id is not null
),
tk as (select tk0.*, jsonb_typeof(nw -> 'kind') as kt, case when jsonb_typeof(nw -> 'kind') = 'string' then nw ->> 'kind' end as kraw from tk0 where rn <= 20),
tkc as (   -- حالة نوع كل تذكرة: exact صالح حرفياً | normalizable صالح بعد lower+trim فقط | invalid_string | not_string | absent
  select tk.*, case when kt = 'string' and kraw in (select k from kinds) then 'exact'
                    when kt = 'string' and lower(btrim(kraw)) in (select k from kinds) then 'normalizable'
                    when kt = 'string' then 'invalid_string'
                    when kt is not null then 'not_string'
                    else 'absent' end as kstate
  from tk
),
live as (select * from tkc where ticket_status <> 'rejected'),
newest as (select distinct on (site_id) site_id, ticket_id, kstate, kraw, (nw is null) as nw_missing from live order by site_id, created_at desc, ticket_id desc),
agg as (
  select s.id as site_id,
         (select count(*) from tkc x where x.site_id = s.id) as n_all,
         (select count(*) from live x where x.site_id = s.id) as n_live,
         (select count(distinct x.kraw) from live x where x.site_id = s.id and x.kstate = 'exact') as n_exact_kinds,
         (select array_agg(distinct x.kraw order by x.kraw) from live x where x.site_id = s.id and x.kstate = 'exact') as exact_kinds,
         exists (select 1 from tkc x where x.site_id = s.id and s.customer_id is not null and x.ticket_customer is not null and x.ticket_customer <> s.customer_id) as cust_mismatch,
         exists (select 1 from tkc x where x.site_id = s.id and (x.nw ->> 'source' = 'portal' or x.opened_by is not null)) as via_portal,
         exists (select 1 from tkc x where x.site_id = s.id and x.ticket_origin is not null) as via_store_panel
  from public.saas_sites s
),
facts as (   -- لا يدخل اسم الموقع ولا محتواه في أي شرط تصنيف؛ يُعرض للتعريف فقط
  select s.id as site_id, s.status as site_status, s.plan, s.customer_id, s.created_at, s.name as display_name, s.origin, s.domain_mode,
         coalesce(to_jsonb(s) ->> 'lifecycle_managed', '') = 'true' as lifecycle_managed,
         coalesce(to_jsonb(s) ->> 'source', '') like 'sb:%' as published_from_storage,
         a.n_all, a.n_live, a.n_exact_kinds, a.exact_kinds, a.cust_mismatch, a.via_portal, a.via_store_panel,
         n.kstate as newest_kstate, n.kraw as newest_kraw, coalesce(n.nw_missing, false) as nw_missing,
         (s.status <> 'deleted' and a.n_live >= 1 and n.kstate = 'exact' and a.n_exact_kinds = 1 and not a.cust_mismatch) as is_ok
  from public.saas_sites s join agg a on a.site_id = s.id left join newest n on n.site_id = s.id
),
classified as (
  select f.*,
         case when f.site_status = 'deleted' then 'X_DELETED'
              when f.is_ok then 'OK'
              when f.n_live >= 2 then 'K3_MULTI_OR_CONFLICT'
              when f.n_live = 0 then 'K4_NO_SUFFICIENT_TICKET'
              when f.newest_kstate = 'normalizable' and not f.cust_mismatch then 'K1_KNOWN_RECORDABLE'
              else 'K2_NEEDS_REVIEW' end as category,
         case when f.site_status = 'deleted' then 'deleted_site_excluded'
              when f.is_ok then 'documented'
              when f.n_live >= 2 then case when f.cust_mismatch then 'multiple_live_tickets_customer_mismatch'
                                           when f.n_exact_kinds >= 2 then 'conflicting_valid_kinds'
                                           when f.newest_kstate <> 'exact' then 'multiple_live_tickets_newest_kind_not_valid'
                                           else 'multiple_live_tickets' end
              when f.n_live = 0 then case when f.n_all = 0 then 'no_site_create_ticket' else 'only_rejected_site_create_tickets' end
              when f.cust_mismatch then 'ticket_customer_mismatch'
              when f.newest_kstate = 'normalizable' then 'kind_value_needs_normalization'
              when f.nw_missing then 'payload_new_missing_or_malformed'
              when f.newest_kstate = 'absent' then 'kind_missing_in_ticket'
              when f.newest_kstate = 'not_string' then 'kind_not_a_string'
              else 'kind_value_invalid' end as reason,
         case when f.plan = 'owner' then 'owner_demo'
              when f.via_portal or f.lifecycle_managed then 'portal'
              when f.via_store_panel then 'store_panel_ticket'
              when f.n_all > 0 then 'other_ticket'
              when f.origin is not null and f.domain_mode = 'own' then 'auto_registered_store'
              else 'unknown_no_evidence' end as creation_source,
         (f.site_status in ('suspended', 'deleting', 'deleted')) as blocked_by_status,
         (f.plan = 'owner') as protected_owner_demo
  from facts f
)
-- <<< BASE_CTE_END
select coalesce(c.category, 'TOTAL_ALL_SITES') as category,
       count(*) as sites,
       count(*) filter (where c.blocked_by_status) as blocked_by_status,
       count(*) filter (where c.protected_owner_demo) as protected_owner_demo,
       count(*) filter (where c.published_from_storage) as already_published_from_storage
from classified c
group by grouping sets ((c.category), ())
order by (c.category is null), c.category;

-- ==== Q3 — التفصيل: الفئة × السبب × مصدر الإنشاء (مصدر الإنشاء من قرائن بنيوية فقط: تذكرة بوابة/تذكرة لوحة المتجر/تسجيل آلي/أليسوم/بلا قرينة)
with
-- >>> BASE_CTE_BEGIN  (هذا المقطع مطابق حرفياً في ملفّي الحصر والتحقق؛ يفحص الاختبار تطابقه)
kinds(k) as (values ('ask'), ('physical'), ('digital'), ('web')),
tk0 as (   -- تذاكر site_create المرتبطة بموقع، الأحدث أولاً؛ أحدث 20 فقط لكل موقع كما يقرأ resolve-site-kind.py
  select t.id as ticket_id, t.site_id, t.status as ticket_status, t.created_at, t.customer_id as ticket_customer,
         t.origin as ticket_origin, to_jsonb(t) ->> 'opened_by' as opened_by,
         case when jsonb_typeof(t.payload) = 'object' and jsonb_typeof(t.payload -> 'new') = 'object' then t.payload -> 'new' end as nw,
         row_number() over (partition by t.site_id order by t.created_at desc, t.id desc) as rn
  from public.saas_tickets t
  where t.kind = 'site_create' and t.site_id is not null
),
tk as (select tk0.*, jsonb_typeof(nw -> 'kind') as kt, case when jsonb_typeof(nw -> 'kind') = 'string' then nw ->> 'kind' end as kraw from tk0 where rn <= 20),
tkc as (   -- حالة نوع كل تذكرة: exact صالح حرفياً | normalizable صالح بعد lower+trim فقط | invalid_string | not_string | absent
  select tk.*, case when kt = 'string' and kraw in (select k from kinds) then 'exact'
                    when kt = 'string' and lower(btrim(kraw)) in (select k from kinds) then 'normalizable'
                    when kt = 'string' then 'invalid_string'
                    when kt is not null then 'not_string'
                    else 'absent' end as kstate
  from tk
),
live as (select * from tkc where ticket_status <> 'rejected'),
newest as (select distinct on (site_id) site_id, ticket_id, kstate, kraw, (nw is null) as nw_missing from live order by site_id, created_at desc, ticket_id desc),
agg as (
  select s.id as site_id,
         (select count(*) from tkc x where x.site_id = s.id) as n_all,
         (select count(*) from live x where x.site_id = s.id) as n_live,
         (select count(distinct x.kraw) from live x where x.site_id = s.id and x.kstate = 'exact') as n_exact_kinds,
         (select array_agg(distinct x.kraw order by x.kraw) from live x where x.site_id = s.id and x.kstate = 'exact') as exact_kinds,
         exists (select 1 from tkc x where x.site_id = s.id and s.customer_id is not null and x.ticket_customer is not null and x.ticket_customer <> s.customer_id) as cust_mismatch,
         exists (select 1 from tkc x where x.site_id = s.id and (x.nw ->> 'source' = 'portal' or x.opened_by is not null)) as via_portal,
         exists (select 1 from tkc x where x.site_id = s.id and x.ticket_origin is not null) as via_store_panel
  from public.saas_sites s
),
facts as (   -- لا يدخل اسم الموقع ولا محتواه في أي شرط تصنيف؛ يُعرض للتعريف فقط
  select s.id as site_id, s.status as site_status, s.plan, s.customer_id, s.created_at, s.name as display_name, s.origin, s.domain_mode,
         coalesce(to_jsonb(s) ->> 'lifecycle_managed', '') = 'true' as lifecycle_managed,
         coalesce(to_jsonb(s) ->> 'source', '') like 'sb:%' as published_from_storage,
         a.n_all, a.n_live, a.n_exact_kinds, a.exact_kinds, a.cust_mismatch, a.via_portal, a.via_store_panel,
         n.kstate as newest_kstate, n.kraw as newest_kraw, coalesce(n.nw_missing, false) as nw_missing,
         (s.status <> 'deleted' and a.n_live >= 1 and n.kstate = 'exact' and a.n_exact_kinds = 1 and not a.cust_mismatch) as is_ok
  from public.saas_sites s join agg a on a.site_id = s.id left join newest n on n.site_id = s.id
),
classified as (
  select f.*,
         case when f.site_status = 'deleted' then 'X_DELETED'
              when f.is_ok then 'OK'
              when f.n_live >= 2 then 'K3_MULTI_OR_CONFLICT'
              when f.n_live = 0 then 'K4_NO_SUFFICIENT_TICKET'
              when f.newest_kstate = 'normalizable' and not f.cust_mismatch then 'K1_KNOWN_RECORDABLE'
              else 'K2_NEEDS_REVIEW' end as category,
         case when f.site_status = 'deleted' then 'deleted_site_excluded'
              when f.is_ok then 'documented'
              when f.n_live >= 2 then case when f.cust_mismatch then 'multiple_live_tickets_customer_mismatch'
                                           when f.n_exact_kinds >= 2 then 'conflicting_valid_kinds'
                                           when f.newest_kstate <> 'exact' then 'multiple_live_tickets_newest_kind_not_valid'
                                           else 'multiple_live_tickets' end
              when f.n_live = 0 then case when f.n_all = 0 then 'no_site_create_ticket' else 'only_rejected_site_create_tickets' end
              when f.cust_mismatch then 'ticket_customer_mismatch'
              when f.newest_kstate = 'normalizable' then 'kind_value_needs_normalization'
              when f.nw_missing then 'payload_new_missing_or_malformed'
              when f.newest_kstate = 'absent' then 'kind_missing_in_ticket'
              when f.newest_kstate = 'not_string' then 'kind_not_a_string'
              else 'kind_value_invalid' end as reason,
         case when f.plan = 'owner' then 'owner_demo'
              when f.via_portal or f.lifecycle_managed then 'portal'
              when f.via_store_panel then 'store_panel_ticket'
              when f.n_all > 0 then 'other_ticket'
              when f.origin is not null and f.domain_mode = 'own' then 'auto_registered_store'
              else 'unknown_no_evidence' end as creation_source,
         (f.site_status in ('suspended', 'deleting', 'deleted')) as blocked_by_status,
         (f.plan = 'owner') as protected_owner_demo
  from facts f
)
-- <<< BASE_CTE_END
select c.category, c.reason, c.creation_source, count(*) as sites
from classified c
where c.category <> 'X_DELETED'
group by c.category, c.reason, c.creation_source
order by c.category, c.reason, c.creation_source;
