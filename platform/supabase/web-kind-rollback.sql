-- web-kind-rollback.sql — يعكس web-kind.sql بدقة: يعيد شرط النوع إلى ('physical','digital','ask') ولا شيء غيره.
-- لا يحذف بيانات: تذاكر/مواقع أُنشئت بنوع web تبقى كما هي (payload.new.kind='web') ولا تتأثر بالتراجع؛ فقط طلبات web الجديدة تُرفض bad_kind.
-- idempotent: إن كانت الدالة بلا 'web' أصلاً لا يفعل شيئاً. يفشل بلا أثر إن لم يجد الشرط المتوقع.
do $wk$
declare
  d text;
  old_c constant text := $q$if kd not in ('physical', 'digital', 'ask') then$q$;
  new_c constant text := $q$if kd not in ('physical', 'digital', 'ask', 'web') then$q$;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = 'portal_request_site'
     and pg_get_function_identity_arguments(p.oid) = 'p_name text, p_sub text, p_kind text, p_mode text, p_domain text';
  if d is null then raise exception 'web-kind-rollback: الدالة portal_request_site غير موجودة'; end if;
  if position(new_c in d) = 0 then return; end if;                                    -- غير مطبَّق
  if (length(d) - length(replace(d, new_c, ''))) <> length(new_c) then
    raise exception 'web-kind-rollback: الشرط المتوقع غير موجود مرة واحدة بالضبط؛ لا تغيير';
  end if;
  execute replace(d, new_c, old_c);
end $wk$;

-- (2) يعكس تعديل portal_workspace: يعيد الشرط إلى ('physical','digital') فلا يُعرض web.
do $wk2$
declare
  d text;
  old_c constant text := $q$'kind', case when tk.skind in ('physical', 'digital') then tk.skind end,$q$;
  new_c constant text := $q$'kind', case when tk.skind in ('physical', 'digital', 'web') then tk.skind end,$q$;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = 'portal_workspace' and pg_get_function_identity_arguments(p.oid) = '';
  if d is null then raise exception 'web-kind-rollback: الدالة portal_workspace غير موجودة (يلزم portal-core.sql)'; end if;
  if position(new_c in d) = 0 then return; end if;                                    -- غير مطبَّق
  if (length(d) - length(replace(d, new_c, ''))) <> length(new_c) then
    raise exception 'web-kind-rollback: شرط النوع المتوقع في portal_workspace غير موجود مرة واحدة بالضبط؛ لا تغيير';
  end if;
  execute replace(d, new_c, old_c);
end $wk2$;
