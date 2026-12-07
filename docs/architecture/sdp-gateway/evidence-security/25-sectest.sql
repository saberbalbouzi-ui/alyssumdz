-- يُشغَّل بدور postgres: دالة قراءة بصلاحية عليا لاستخدامها في التحقق فقط (لا تُستعمل داخل الاختبارات كمهاجم)
create schema if not exists sectest;
create or replace function sectest.peek(q text) returns text language plpgsql security definer as $$
declare r text; begin execute 'select coalesce(string_agg(x::text, E'' ; ''),'''') from ('||q||') t(x)' into r; return r; end $$;
grant usage on schema sectest to authenticator;
grant execute on function sectest.peek(text) to authenticator;
