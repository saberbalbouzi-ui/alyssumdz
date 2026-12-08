-- يُشغَّل بدور postgres على قاعدة الاختبار المؤقتة فقط: دالة تنفيذ بصلاحية عليا للتهيئة/التحقق داخل الاختبارات (ليست جزءاً من المنتج)
create schema if not exists sectest;
create or replace function sectest.exec(q text) returns void language plpgsql security definer as $$ begin execute q; end $$;
grant usage on schema sectest to authenticator;
grant execute on function sectest.exec(text) to authenticator;
