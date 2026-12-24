-- ═════════════════════════════════════════════════════════════════════════════════════════════════════════
-- web-kind.sql — TASK 02 (مقترح؛ **لم يُطبَّق على أي قاعدة حية — يُجرَّب على PostgreSQL محلي مؤقت فقط**)
-- الغرض: السماح بنوع الموقع «web» (موقع بلا تجارة) في بوابة التاجر portal_request_site، وإظهاره في مساحة التاجر portal_workspace، دون أي تغيير آخر.
-- التغييران: (1) شرط النوع في portal_request_site يصبح  kd not in ('physical','digital','ask','web')؛ (2) شرط kind في portal_workspace يضيف 'web' (ask لا يُعرض).
--   • لا جدول ولا عمود ولا فهرس ولا سياسة ولا منح ولا بيانات؛ دالتان فقط.
--   • مستقل عن النسخة: يقرأ التعريف الحالي للدالة من pg_get_functiondef ويستبدل السطر نفسه، فيعمل على
--     نسخة portal-core (الحية اليوم) ونسخة tenancy-core (المرشحة) معاً، ولا ينسخ جسم الدالة فلا ينجرف عنها.
--   • يفشل بلا أثر إن لم يجد الشرط المتوقع مرة واحدة بالضبط (يرفض التخمين). idempotent: التشغيل الثاني لا يغيّر شيئاً.
--   • النوع يُخزَّن في حمولة التذكرة (payload.new.kind) كغيره من الأنواع؛ لا يُنشئ مواقع ولا ملفات ولا DNS.
--   • لا يفعّل شيئاً في الخادم: حجب التجارة عن موقع web يتم في حزمة الموقع نفسها (api/config.php: commerce=false).
-- التطبيق (حين يُوافَق عليه حياً): داخل معاملة واحدة  begin; set local lock_timeout='5s'; \i web-kind.sql; commit;
-- التراجع: web-kind-rollback.sql (استبدال عكسي بالدقة نفسها). لا يلمس saas_submit ولا orders ولا أليسوم.
-- ═════════════════════════════════════════════════════════════════════════════════════════════════════════
do $wk$
declare
  d text;
  old_c constant text := $q$if kd not in ('physical', 'digital', 'ask') then$q$;
  new_c constant text := $q$if kd not in ('physical', 'digital', 'ask', 'web') then$q$;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = 'portal_request_site'
     and pg_get_function_identity_arguments(p.oid) = 'p_name text, p_sub text, p_kind text, p_mode text, p_domain text';
  if d is null then raise exception 'web-kind: الدالة portal_request_site غير موجودة (يلزم portal-core.sql)'; end if;
  if position(new_c in d) > 0 then return; end if;                                     -- مطبَّق سابقاً
  if (length(d) - length(replace(d, old_c, ''))) <> length(old_c) then
    raise exception 'web-kind: شرط النوع المتوقع غير موجود مرة واحدة بالضبط؛ لا تغيير';
  end if;
  execute replace(d, old_c, new_c);
end $wk$;

-- (2) مساحة التاجر: portal_workspace يُرجع kind من حمولة آخر تذكرة site_create للأنواع physical وdigital فقط؛ نضيف web ليظهر نوع الموقع للتاجر.
--     «ask» لا يُرجَع (نوع غير مؤكد لا يُعرض) والمواقع القديمة بلا نوع تبقى بلا حقل kind. تغيير شرط واحد في الدالة، بالأسلوب نفسه.
do $wk2$
declare
  d text;
  old_c constant text := $q$'kind', case when tk.skind in ('physical', 'digital') then tk.skind end,$q$;
  new_c constant text := $q$'kind', case when tk.skind in ('physical', 'digital', 'web') then tk.skind end,$q$;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = 'portal_workspace' and pg_get_function_identity_arguments(p.oid) = '';
  if d is null then raise exception 'web-kind: الدالة portal_workspace غير موجودة (يلزم portal-core.sql)'; end if;
  if position(new_c in d) > 0 then return; end if;                                     -- مطبَّق سابقاً
  if (length(d) - length(replace(d, old_c, ''))) <> length(old_c) then
    raise exception 'web-kind: شرط النوع المتوقع في portal_workspace غير موجود مرة واحدة بالضبط؛ لا تغيير';
  end if;
  execute replace(d, old_c, new_c);
end $wk2$;
