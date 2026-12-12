-- shared-settings-rollback.sql — يُسقط وحدة الإعدادات المشتركة وحماية المتجر التجريبي بالكامل (لا يمسّ أي جدول قديم ولا tenancy-core).
-- تحذير: يحذف سجل الإعدادات والتخصيصات وسجل الوصول (بيانات هذه الوحدة وحدها). صدّر ما يلزم قبله: select * from saas_setting_log;
begin; set local lock_timeout = '5s';
drop trigger if exists saas_sites_demo_guard on public.saas_sites;
drop trigger if exists saas_customers_demo_guard on public.saas_customers;
drop table if exists public.saas_setting_delivery, public.saas_site_setting_overrides, public.saas_setting_log, public.saas_setting_defs;
drop function if exists public.saas_setting_delivery_report(text), public.portal_site_setting_set(uuid, text, jsonb), public.saas_site_settings(jsonb),
  public.saas_setting_publish(text, jsonb, text, text), public.saas_setting_def_set(text, text, text, text, text),
  public._saas_demo_guard(), public._saas_demo_guard_customer(), public._saas_setting_log_immutable();
drop function if exists public._saas_is_demo_plan(text);
commit;
