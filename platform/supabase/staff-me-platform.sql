-- staff_me للمنصة (مشروع sabyor المستقل): المدير = من في saas_admins عبر is_saas_admin().
-- بديل نسخة المتجر التي تعتمد public.staff/is_admin. طُبِّقت على المشروع الجديد (migration sabyor_m1_12).
create or replace function public.staff_me()
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'auth'
as $function$
declare mfa boolean;
begin
  if auth.uid() is null then return jsonb_build_object('role', null); end if;
  select exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified') into mfa;
  if public.is_saas_admin() then
    return jsonb_build_object('role', 'owner', 'owner', true, 'email', auth.jwt() ->> 'email', 'name', '', 'perms', jsonb_build_array('*'), 'mfa', mfa, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'));
  end if;
  return jsonb_build_object('role', null, 'mfa', mfa, 'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'));
end $function$;
revoke all on function public.staff_me() from public, anon;
grant execute on function public.staff_me() to authenticated, service_role;
