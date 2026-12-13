-- admin-console-rollback.sql — تراجع كامل عن admin-console.sql (يحذف سجل تدقيق المديرين نفسه: صدّره قبل التراجع إن لزم).
-- لا يمسّ أي جدول أو دالة قائمة قبل admin-console.sql.
do $$ declare t text;
begin
  foreach t in array array['saas_customers', 'saas_sites', 'saas_plans', 'saas_settings', 'saas_outbox', 'saas_tickets', 'saas_admins'] loop
    if to_regclass('public.' || t) is not null then execute format('drop trigger if exists saas_admin_audit_t on public.%I', t); end if;
  end loop;
end $$;
drop function if exists public._saas_admin_audit();
drop function if exists public.saas_admin_list();
drop function if exists public.saas_admin_set(text, text, text);
drop function if exists public.saas_admin_remove(text);
drop function if exists public._saas_is_owner();
drop table if exists public.saas_admin_audit;
