-- ترحيل «متابعة الحالة» من v1 (دخول المريض بحسابه) إلى v2 (رابط خاص بالرمز لكل طلب باقة).
-- يُشغَّل مرة واحدة قبل ruqya-followup.sql على قاعدة طُبِّق عليها v1. يرفض العمل إن وُجدت بيانات مرضى في جداول v1
-- (لا يُحذف شيء له قيمة): جداول الأيام والسجل والتعليقات في v1 كانت فارغة قبل الإطلاق.
begin;
do $$ begin
  if exists (select 1 from public.ruqya_fu_days) or exists (select 1 from public.ruqya_fu_logs) or exists (select 1 from public.ruqya_fu_comments) then
    raise exception 'v1_has_data: لا ترحيل آلي — راجع البيانات أولاً';
  end if;
end $$;
drop table if exists public.ruqya_fu_comments, public.ruqya_fu_logs, public.ruqya_fu_days;
drop function if exists public.ruqya_fu_state(date);
drop function if exists public.ruqya_fu_mark(date, text, text, time);
drop function if exists public.ruqya_fu_extra(date, text, boolean);
drop function if exists public.ruqya_fu_comment(date, text, text);
drop function if exists public.ruqya_fu_comment_del(bigint);
drop function if exists public.ruqya_fu_submit(date);
drop function if exists public.ruqya_fu_admin_day(bigint, date);
drop function if exists public.ruqya_fu_admin_comment(bigint, date, text, text);
drop function if exists public._fu_booking();
drop function if exists public._fu_progday(bigint, date);
drop function if exists public._fu_state(bigint, date, boolean);
commit;
