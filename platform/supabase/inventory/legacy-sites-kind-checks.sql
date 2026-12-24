-- legacy-sites-kind-checks.sql — تحقق مستقل من التكرارات والتعارضات في تذاكر site_create. **قراءة فقط. لم يُشغَّل على أي قاعدة حية.**
-- D1..D6 لا تستعمل منطق التصنيف إطلاقاً (تعدّ من الجداول الخام مباشرة). R1 يطابق أعداد التصنيف بحسابات مستقلة؛ أي سطر ok=false يعني خللاً في الحصر
-- فيُوقَف القرار حتى يُفحص. SELECT فقط على saas_sites وsaas_tickets. الفواصل `-- ==== Xn` يقرؤها الاختبار.

-- ==== D1 — مواقع لها أكثر من تذكرة site_create (أي حالة): قائمة التذاكر مرتبة الأحدث أولاً
select t.site_id, count(*) as site_create_tickets, count(*) filter (where t.status <> 'rejected') as live_tickets,
       jsonb_agg(jsonb_build_object('ticket', t.id, 'status', t.status, 'created_at', t.created_at, 'kind', t.payload #>> '{new,kind}') order by t.created_at desc, t.id desc) as tickets
from public.saas_tickets t
where t.kind = 'site_create' and t.site_id is not null
group by t.site_id having count(*) >= 2
order by count(*) desc, t.site_id;

-- ==== D2 — تعارض: أكثر من نوع صالح حرفياً بين التذاكر غير المرفوضة لموقع واحد
select t.site_id, array_agg(distinct t.payload #>> '{new,kind}' order by t.payload #>> '{new,kind}') as conflicting_kinds, count(*) as live_tickets
from public.saas_tickets t
where t.kind = 'site_create' and t.site_id is not null and t.status <> 'rejected' and t.payload #>> '{new,kind}' in ('ask', 'physical', 'digital', 'web')
group by t.site_id having count(distinct t.payload #>> '{new,kind}') >= 2
order by t.site_id;

-- ==== D3 — تذاكر site_create بلا موقع (site_id فارغ): لا تؤثر في تصنيف أي موقع لكنها تستحق المراجعة
select t.id as ticket_id, t.status, t.created_at, t.customer_id, t.payload #>> '{new,kind}' as kind_raw
from public.saas_tickets t where t.kind = 'site_create' and t.site_id is null order by t.created_at, t.id;

-- ==== D4 — اختلاف العميل: تذكرة site_create عميلها غير عميل الموقع (يرفضها المحلّل؛ تصنَّف K2/K3)
select t.id as ticket_id, t.site_id, s.customer_id as site_customer, t.customer_id as ticket_customer, t.status
from public.saas_tickets t join public.saas_sites s on s.id = t.site_id
where t.kind = 'site_create' and s.customer_id is not null and t.customer_id is not null and t.customer_id <> s.customer_id
order by t.created_at, t.id;

-- ==== D5 — تعداد أشكال الحمولة (أعداد فقط بلا معرّفات): يكشف أي مفاتيح أخرى يحملها payload.new دون أن نفترض أنها «نوع»
select shape, n from (
  select 'tickets_total' as shape, count(*) as n from public.saas_tickets where kind = 'site_create'
  union all select 'payload_new_is_object', count(*) from public.saas_tickets where kind = 'site_create' and jsonb_typeof(payload -> 'new') = 'object'
  union all select 'payload_new_kind_string', count(*) from public.saas_tickets where kind = 'site_create' and jsonb_typeof(payload #> '{new,kind}') = 'string'
  union all select 'payload_new_kind_exact_valid', count(*) from public.saas_tickets where kind = 'site_create' and payload #>> '{new,kind}' in ('ask', 'physical', 'digital', 'web')
  union all select 'payload_new_kind_other_type', count(*) from public.saas_tickets where kind = 'site_create' and jsonb_typeof(payload #> '{new,kind}') is not null and jsonb_typeof(payload #> '{new,kind}') <> 'string'
  union all select 'payload_new_key:' || k, count(*) from public.saas_tickets t, lateral jsonb_object_keys(case when jsonb_typeof(t.payload -> 'new') = 'object' then t.payload -> 'new' else '{}'::jsonb end) k where t.kind = 'site_create' group by k
) q order by shape;

-- ==== D6 — مواقع غير محذوفة بنفس العميل والاسم المطبَّع (للمراجعة البشرية فقط؛ لا تأثير في أي تصنيف)
select s.customer_id, lower(btrim(s.name)) as normalized_name, count(*) as sites, array_agg(s.id order by s.created_at, s.id) as site_ids
from public.saas_sites s where s.status <> 'deleted' and s.customer_id is not null
group by s.customer_id, lower(btrim(s.name)) having count(*) >= 2 order by count(*) desc, s.customer_id;

-- ==== R1 — مطابقة الأعداد: حسابات مستقلة (بنافذة الـ20 نفسها) من الجداول الخام مقابل التصنيف (كل سطر يجب ok=true)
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
, win as (   -- نافذة أحدث 20 تذكرة site_create لكل موقع (كما يقرأ المحلّل) بصياغة مستقلة عن tk0
  select w.* from (select t.*, row_number() over (partition by t.site_id order by t.created_at desc, t.id desc) as rn from public.saas_tickets t where t.kind = 'site_create' and t.site_id is not null) w where w.rn <= 20
),
ok_ind as (   -- OK بصياغة مستقلة (لا تمرّ على tkc/facts)
  select s.id from public.saas_sites s
  where s.status <> 'deleted'
    and (select t.payload #>> '{new,kind}' from win t where t.site_id = s.id and t.kind = 'site_create' and t.status <> 'rejected' order by t.created_at desc, t.id desc limit 1) in ('ask', 'physical', 'digital', 'web')
    and (select count(distinct t.payload #>> '{new,kind}') from win t where t.site_id = s.id and t.kind = 'site_create' and t.status <> 'rejected' and t.payload #>> '{new,kind}' in ('ask', 'physical', 'digital', 'web')) = 1
    and not exists (select 1 from win t where t.site_id = s.id and t.kind = 'site_create' and s.customer_id is not null and t.customer_id is not null and t.customer_id <> s.customer_id)
),
chk as (
  select 'sites_total' as check_name, (select count(*) from public.saas_sites) as expected, (select count(*) from classified) as actual
  union all select 'deleted_excluded', (select count(*) from public.saas_sites where status = 'deleted'), (select count(*) from classified where category = 'X_DELETED')
  union all select 'categories_sum_equals_non_deleted', (select count(*) from public.saas_sites where status <> 'deleted'), (select count(*) from classified where category in ('OK', 'K1_KNOWN_RECORDABLE', 'K2_NEEDS_REVIEW', 'K3_MULTI_OR_CONFLICT', 'K4_NO_SUFFICIENT_TICKET'))
  union all select 'OK_equals_independent_formulation', (select count(*) from ok_ind), (select count(*) from classified where category = 'OK')
  union all select 'K4_equals_sites_without_live_ticket', (select count(*) from public.saas_sites s where s.status <> 'deleted' and not exists (select 1 from win t where t.site_id = s.id and t.kind = 'site_create' and t.status <> 'rejected')), (select count(*) from classified where category = 'K4_NO_SUFFICIENT_TICKET')
  union all select 'K3_equals_multi_live_not_ok', (select count(*) from (select s.id from public.saas_sites s join win t on t.site_id = s.id and t.kind = 'site_create' and t.status <> 'rejected' where s.status <> 'deleted' group by s.id having count(*) >= 2) m where m.id not in (select id from ok_ind)), (select count(*) from classified where category = 'K3_MULTI_OR_CONFLICT')
  union all select 'K3_includes_all_D2_conflicts', (select count(*) from (select t.site_id from win t join public.saas_sites s on s.id = t.site_id where t.kind = 'site_create' and t.status <> 'rejected' and s.status <> 'deleted' and t.payload #>> '{new,kind}' in ('ask', 'physical', 'digital', 'web') group by t.site_id having count(distinct t.payload #>> '{new,kind}') >= 2) d), (select count(*) from classified where category = 'K3_MULTI_OR_CONFLICT' and reason = 'conflicting_valid_kinds')
  union all select 'no_unclassified_site', 0, (select count(*) from classified where category is null)
)
select check_name, expected, actual, (expected = actual) as ok from chk order by check_name;
