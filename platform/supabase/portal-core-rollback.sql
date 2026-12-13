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
