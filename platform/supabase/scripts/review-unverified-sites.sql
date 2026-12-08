-- مراجعة المواقع المشبوهة بعد ترقية hardening-v02 (قراءة فقط — لا يغيّر شيئاً).
-- الترقية توثّق كل موقع قائم دفعة واحدة حفاظاً على عمل المتاجر؛ هذا الاستعلام يُظهر ما يستحق نظرة المزوّد قبل بقائه موثَّقاً:
-- مواقع أُنشئت تلقائياً من saas_submit المجهول (نمط: domain_mode=own بلا sub ولا خطة ولا تفعيل من المزوّد) أو عميل محتمل (lead) أو بلا عميل.
-- لإلغاء توثيق موقع (بجلسة مزوّد أو postgres):  update public.saas_sites set verified=false where id='<uuid>';
select s.id, s.origin, s.status, s.verified, s.created_at, s.last_seen,
       c.name as customer, c.status as customer_status,
       (select count(*) from public.saas_tickets t where t.site_id = s.id) as tickets,
       case when c.status = 'lead' then 'عميل محتمل' when s.domain_mode = 'own' and s.sub is null then 'أُنشئ من saas_submit (نمط تلقائي)' else '' end as hint
from public.saas_sites s left join public.saas_customers c on c.id = s.customer_id
where s.verified and (s.customer_id is null or c.status = 'lead' or (s.domain_mode = 'own' and s.sub is null and s.status = 'active' and s.plan is null and s.activated_at is null))
order by s.created_at desc limit 200;
