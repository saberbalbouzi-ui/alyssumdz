-- سياستا agent_questions للمنصة (مشروع sabyor المستقل). طُبِّقتا بـmigration sabyor_m1_13 بعد مراجعة:
--  * is_saas_admin() تتحقق من جدول saas_admins في المشروع نفسه (مديرو SABYOR لا ALYSSUM) عبر بريد الـJWT، وEXECUTE لـauthenticated/service_role فقط (لا anon).
--  * صلاحيات الجدول: authenticated SELECT وUPDATE فقط؛ anon لا شيء.
-- مصدرهما في المتجر: `admin read/update questions` تعتمدان is_admin() (دالة المتجر).
create policy "admin read questions" on public.agent_questions
  for select to authenticated
  using (public.is_saas_admin());
create policy "admin update questions" on public.agent_questions
  for update to authenticated
  using (public.is_saas_admin())
  with check (public.is_saas_admin());
