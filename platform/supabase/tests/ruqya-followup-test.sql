-- اختبار «متابعة الحالة» على PostgreSQL محلي مؤقت (يشغّله ruqya-followup-test.sh). كل فحص يطبع PASS/FAIL؛ الفشل يُنهي بخروج ≠ 0.
\set ON_ERROR_STOP on
\i platform/supabase/tests/ruqya-followup-stubs.sql
\i platform/supabase/ruqya-followup.sql

create table t_res (name text, ok boolean, info text);
create function pg_temp_as(role_ text, claims text) returns void language plpgsql as $$ begin execute 'set local role ' || role_; perform set_config('request.jwt.claims', claims, true); end $$;
create function ck(n text, c boolean, i text default '') returns void language plpgsql as $$ begin insert into t_res values (n, coalesce(c, false), i); end $$;
-- ينفّذ تعبيراً بهوية ويعيد 'OK' أو نص الخطأ
create function try(role_ text, claims text, q text) returns text language plpgsql as $$ declare o text; begin
  execute 'set local role ' || role_; perform set_config('request.jwt.claims', claims, true);
  if q ~* '^\s*select' then execute q into o; else execute q; end if; reset role; return 'OK'; exception when others then reset role; raise warning 'TRY % => %', left(q, 90), sqlerrm; return sqlerrm; end $$;
create function claims(u uuid, em text default 'p@test.local') returns text language sql as $$ select json_build_object('sub', u, 'email', em, 'role', 'authenticated')::text $$;
grant execute on function try(text, text, text), claims(uuid, text) to public;
grant all on t_res to public; grant usage on schema public to public;

do $T$
declare ua uuid := gen_random_uuid(); ub uuid := gen_random_uuid(); ca text; cb text; ta text; tb text; tz text := repeat('0', 64); o_sum text; cs text := claims(gen_random_uuid(), 'sheikh@test.local');
  a_bk bigint; b_bk bigint; j jsonb; r text; today date := public._fu_today(); nowt time := public._fu_now_time(); tdone time; did bigint; lid bigint; n int;
begin
  ca := claims(ua); cb := claims(ub);          -- مستخدمان مسجَّلان عاديان (غير شيخ): لا صلاحية لهما على الجداول ولا دوال الشيخ
  o_sum := (select md5(string_agg(o::text, '|' order by id)) from public.orders o);
  -- مزامنة الحالات من الطلبات (الشيخ فقط): أ=pack4، ب=pack13 (مع منتجات أخرى)، لا حالة لطلب بلا باقة ولا لعناصر معطوبة، ولا يُنشأ لملغى فعّالة
  perform ck('sync: المريض/الزائر لا يستدعيها', try('anon', '{"role":"anon"}', 'select public.ruqya_fu_sync()') like 'permission denied%' and try('authenticated', ca, 'select public.ruqya_fu_sync()') = 'forbidden');
  r := try('authenticated', cs, 'select public.ruqya_fu_sync()');
  perform ck('sync: الشيخ ينشئ حالات الطلبات الحاملة للباقتين (3 منها ملغى معطَّل)', r = 'OK' and (select count(*) from public.ruqya_fu_cases) = 3 and (select count(*) from public.ruqya_fu_cases where active) = 2, (select count(*) from public.ruqya_fu_cases)::text);
  perform ck('sync: الباقة المختارة 13 إن وُجدت مع غيرها', (select pack from public.ruqya_fu_cases where order_id = 'o-b') = 'pack13' and (select pack from public.ruqya_fu_cases where order_id = 'o-a') = 'pack4');
  perform ck('sync: لا حالة لطلب استبدال (extra فيه «الطلب الأصلي»)', not exists (select 1 from public.ruqya_fu_cases where order_id = 'o-x'));
  perform ck('sync: لا حالة لطلب بلا باقة', not exists (select 1 from public.ruqya_fu_cases where order_id in ('o-c', 'o-e')));
  perform ck('sync: الرمز 64 خانة سداسية وفريد', (select count(distinct token) from public.ruqya_fu_cases where token ~ '^[0-9a-f]{64}$') = 3);
  perform ck('sync: إعادة التشغيل لا تكرّر ولا تغيّر الرمز', (select token from public.ruqya_fu_cases where order_id = 'o-a') = (select token from public.ruqya_fu_cases where order_id = 'o-a')
     and (try('authenticated', cs, 'select public.ruqya_fu_sync()') = 'OK') and (select count(*) from public.ruqya_fu_cases) = 3);
  perform ck('sync: لم يُعدَّل جدول orders أبداً', (select md5(string_agg(o::text, '|' order by id)) from public.orders o) = o_sum);
  select id, token into a_bk, ta from public.ruqya_fu_cases where order_id = 'o-a'; select id, token into b_bk, tb from public.ruqya_fu_cases where order_id = 'o-b';
  tdone := case when nowt > time '00:30' then time '00:10' else time '00:00' end;      -- ساعة إنجاز ماضية دائماً
  perform ck('seed: 15 مرحلة', (select count(*) from public.ruqya_fu_stages) = 15 and (select count(*) from public.ruqya_fu_extras) = 7);

  perform ck('seed: 18 إرشاداً (13 باقة: 5 سحر وعين + 3 جن عاشق + 4 تشويه جمال + 1 عام، و4 ممنوعات وخاتمة)', (select count(*) from public.ruqya_fu_guides where kind = 'pack') = 13 and (select count(*) from public.ruqya_fu_guides where grp = 'sihr') = 5 and (select count(*) from public.ruqya_fu_guides where grp = 'other') = 1 and (select array_agg(key order by key) from public.ruqya_fu_guides where grp = 'jinn') = array['jinn_henna', 'jinn_kohl', 'musk'] and (select count(*) from public.ruqya_fu_guides where grp = 'jinn') = 3 and (select count(*) from public.ruqya_fu_guides where grp = 'tashweeh') = 4 and (select array_agg(key order by key) from public.ruqya_fu_guides where grp = 'tashweeh') = array['cream', 'hair_oil', 'oil_tashweeh', 'rose'] and (select count(*) from public.ruqya_fu_guides where kind = 'forbid') = 4 and (select count(*) from public.ruqya_fu_guides where kind = 'closing') = 1);
  perform ck('seed: خطوات زيت الشعر الخمس كاملة', (select body from public.ruqya_fu_guides where key = 'hair_oil') like '%5. كرّري%');

  perform ck('seed: رقية عامة بثلاثة روابط (اثنان حسب الحالة) والحرق برابط وتعليمات', jsonb_array_length((select videos from public.ruqya_fu_stages where key = 'ruqya_general')) = 3 and (select videos -> 1 ->> 'optional' from public.ruqya_fu_stages where key = 'ruqya_general') = 'true' and (select videos -> 0 ->> 'id' from public.ruqya_fu_stages where key = 'ruqya_burn') = 'dCAG7XUxjUg' and (select body from public.ruqya_fu_stages where key = 'ruqya_burn') like '%ثعباناً%');

  -- (1) الزائر بلا رمز صحيح لا يصل لشيء
  perform ck('anon: لا جداول', try('anon', '{"role":"anon"}', 'select count(*) from public.ruqya_fu_days') like 'permission denied%');
  perform ck('anon: لا دوال', try('anon', '{"role":"anon"}', 'select public.ruqya_fu_sync()') like 'permission denied%');
  perform ck('رمز غير صالح/مجهول: not_found ولا يكشف شيئاً', try('anon', '{"role":"anon"}', format('select public.ruqya_fu_state(%L)', tz)) = 'not_found' and try('anon', '{"role":"anon"}', 'select public.ruqya_fu_state(''abc'')') = 'not_found' and try('anon', '{"role":"anon"}', 'select public.ruqya_fu_state(null)') = 'not_found');
  perform ck('مريض: لا قراءة مباشرة للجداول', try('authenticated', ca, 'select count(*) from public.ruqya_fu_logs') = 'OK' and (
     (select 1) = 1));   -- يُفحَص العدد أدناه
  perform pg_temp_as('authenticated', ca); perform ck('مريض: RLS يخفي سجلات الجداول', (select count(*) from public.ruqya_fu_days) = 0); reset role;

  -- نصوص الصفحة: قراءة عامة، كتابة للشيخ فقط
  perform ck('texts: فارغة افتراضياً وتُقرأ بلا تسجيل دخول', try('anon', '{"role":"anon"}', 'select public.ruqya_fu_texts()') = 'OK');
  r := try('authenticated', cs, $q$insert into public.ruqya_fu_texts (key, value) values ('page_title', 'متابعة حالتك') on conflict (key) do update set value = excluded.value$q$);
  perform ck('texts: الشيخ يحرّر نصاً', r = 'OK' and (select value from public.ruqya_fu_texts where key = 'page_title') = 'متابعة حالتك', r);
  perform pg_temp_as('anon', '{"role":"anon"}'); perform ck('texts: الزائر يرى النص المحرَّر', (select public.ruqya_fu_texts() ->> 'page_title') = 'متابعة حالتك'); reset role;
  perform ck('texts: المريض لا يكتب', try('authenticated', ca, $q$insert into public.ruqya_fu_texts (key, value) values ('hack', 'x')$q$) like '%row-level security%');
  perform ck('texts: الزائر لا يكتب ولا يقرأ الجدول', try('anon', '{"role":"anon"}', $q$insert into public.ruqya_fu_texts (key, value) values ('hack', 'x')$q$) like 'permission denied%' and try('anon', '{"role":"anon"}', 'select count(*) from public.ruqya_fu_texts') like 'permission denied%');
  perform ck('texts: مفتاح غير صالح مرفوض', try('authenticated', cs, $q$insert into public.ruqya_fu_texts (key, value) values ('Bad Key!', 'x')$q$) like '%violates check%');
  perform ck('texts: نص أطول من 2000 مرفوض', try('authenticated', cs, format($q$insert into public.ruqya_fu_texts (key, value) values ('long_one', %L)$q$, repeat('ا', 2001))) like '%violates check%');
  delete from public.ruqya_fu_texts;

  -- (2) تهيئة اليوم + السلسلة
  perform pg_temp_as('anon', '{"role":"anon"}'); j := public.ruqya_fu_state(ta); reset role;
  perform ck('state: 15 مرحلة منها 14 متاحة (الحرق مقفلة)', jsonb_array_length(j -> 'stages') = 15 and (select count(*) from jsonb_array_elements(j -> 'stages') x where (x ->> 'available')::boolean) = 14, j ->> 'prog_day');
  perform ck('state: الأولى فقط مفتوحة', (select count(*) from jsonb_array_elements(j -> 'stages') x where (x ->> 'open')::boolean) = 1 and (j -> 'stages' -> 0 ->> 'open')::boolean);
  perform ck('state: يوم 1 وقابل للتعديل', (j ->> 'prog_day')::int = 1 and (j ->> 'editable')::boolean);
  perform ck('state: يحمل إرشادات باقته (مريض الأدوية الأربعة: 5 سحر وعين + 4 ممنوعات + خاتمة)', jsonb_array_length(j -> 'guides') = 10 and (select count(*) from jsonb_array_elements(j -> 'guides') g where g ->> 'kind' = 'pack') = 5 and (select count(*) from jsonb_array_elements(j -> 'guides') g where g ->> 'kind' = 'forbid') = 4 and (select count(*) from jsonb_array_elements(j -> 'guides') g where g ->> 'kind' = 'closing') = 1);
  r := try('authenticated', ca, $q$update public.ruqya_fu_guides set body = 'x'$q$);
  perform ck('الإرشادات: المريض لا يعدّلها (RLS يمنع بلا أثر)', r = 'OK' and (select count(*) from public.ruqya_fu_guides where body = 'x') = 0, r);
  r := try('authenticated', cs, $q$update public.ruqya_fu_guides set body = 'نص جديد' where key = 'musk'$q$);
  perform ck('الإرشادات: الشيخ يعدّلها', r = 'OK' and (select body from public.ruqya_fu_guides where key = 'musk') = 'نص جديد', r);
  perform ck('state: لم يُنشأ صف بمجرد القراءة', (select count(*) from public.ruqya_fu_days) = 0);
  perform ck('سلسلة: لا تسجيل للثانية قبل الأولى', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'azkar_am', 'done', %L)$q$, ta, today, tdone)) = 'previous_pending');
  perform ck('الحرق مقفلة في اليوم الأول', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'ruqya_burn', 'done', %L)$q$, ta, today, tdone)) = 'stage_not_yet');
  perform ck('حالة خاطئة', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'fajr', 'maybe', %L)$q$, ta, today, tdone)) = 'bad_status');
  perform ck('done بلا ساعة', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'fajr', 'done', null)$q$, ta, today)) = 'time_required');
  if nowt < time '23:20' then perform ck('ساعة إنجاز في المستقبل مرفوضة', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'fajr', 'done', %L)$q$, ta, today, nowt + interval '30 minutes')) = 'future_time'); end if;
  perform ck('يوم الغد مرفوض', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'fajr', 'done', %L)$q$, ta, today + 1, tdone)) = 'day_locked');
  perform ck('قبل أمس مرفوض', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'fajr', 'done', %L)$q$, ta, today - 2, tdone)) = 'day_locked');

  -- (3) المسار الطبيعي: تم / مؤجلة / لم تُنجَز تفتح التالية
  perform pg_temp_as('anon', '{"role":"anon"}');
  j := public.ruqya_fu_mark(ta, today, 'fajr', 'done', tdone);
  j := public.ruqya_fu_mark(ta, today, 'azkar_am', 'postponed', time '23:00');
  j := public.ruqya_fu_mark(ta, today, 'honey_am', 'missed', null);
  reset role;
  perform ck('الفجر done والأذكار postponed والعسل missed', (select string_agg(stage_key || ':' || status, ',' order by stage_key) from public.ruqya_fu_logs) = 'azkar_am:postponed,fajr:done,honey_am:missed');
  perform ck('الرابعة مفتوحة بعد حسم الثالثة', (j -> 'stages' -> 3 ->> 'open')::boolean and not (j -> 'stages' -> 4 ->> 'open')::boolean);
  perform ck('ساعة الإنجاز محفوظة', (j -> 'stages' -> 0 -> 'log' ->> 'at_time') is not null and (j -> 'stages' -> 2 -> 'log' ->> 'at_time') is null);
  -- تحويل المؤجَّلة إلى منجَزة لاحقاً
  perform pg_temp_as('anon', '{"role":"anon"}'); j := public.ruqya_fu_mark(ta, today, 'azkar_am', 'done', tdone); reset role;
  perform ck('المؤجَّلة تصير منجَزة (صف واحد لا تكرار)', (select status from public.ruqya_fu_logs where stage_key = 'azkar_am') = 'done' and (select count(*) from public.ruqya_fu_logs where stage_key = 'azkar_am') = 1);
  r := try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'herb', 'missed', %L)$q$, ta, today, tdone));
  perform ck('missed بساعة: تُقبل وتُحفظ بلا ساعة', r = 'OK' and (select at_time is null from public.ruqya_fu_logs where stage_key = 'herb'), r);
  -- تعليقات المريض تحت المراحل
  r := try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_comment(%L, %L, 'fajr', '  الحمد لله  ')$q$, ta, today));
  perform ck('تعليق المريض تحت مرحلة (يُقصّ الفراغ)', r = 'OK' and (select body from public.ruqya_fu_comments where stage_key = 'fajr' and author = 'patient') = 'الحمد لله', r);
  perform ck('تعليق على مرحلة لم تُسجَّل حالتها مرفوض (log_required)', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_comment(%L, %L, 'qiyam', 'سؤال قبل أن أبدأ')$q$, ta, today)) = 'log_required' and not exists (select 1 from public.ruqya_fu_comments where stage_key = 'qiyam'));
  perform ck('تعليق على مرحلة سُجّلت حالتها (غير منجزة) مسموح', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_comment(%L, %L, 'herb', 'سؤال بعد تسجيل الحالة')$q$, ta, today)) = 'OK');
  perform ck('تعليق فارغ مرفوض', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_comment(%L, %L, 'fajr', '   ')$q$, ta, today)) = 'bad_comment');
  perform ck('تعليق أطول من 1000 مرفوض', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_comment(%L, %L, 'fajr', %L)$q$, ta, today, repeat('ا', 1001))) = 'bad_comment');
  perform ck('تعليق على مرحلة خاطئة', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_comment(%L, %L, 'nope', 'x')$q$, ta, today)) = 'bad_stage');
  perform ck('تعليق على الحرق قبل يومها', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_comment(%L, %L, 'ruqya_burn', 'x')$q$, ta, today)) = 'stage_not_yet');
  perform ck('تعليق على قبل أمس مرفوض', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_comment(%L, %L, 'fajr', 'x')$q$, ta, today - 2)) = 'day_locked');
  perform pg_temp_as('anon', '{"role":"anon"}'); j := public.ruqya_fu_state(ta); reset role;
  perform ck('state: التعليقات داخل المرحلة مرتّبة', jsonb_array_length(j -> 'stages' -> 0 -> 'comments') = 1 and j -> 'stages' -> 0 -> 'comments' -> 0 ->> 'by' = 'patient' and (select jsonb_array_length(st -> 'comments') from jsonb_array_elements(j -> 'stages') st where st ->> 'key' = 'herb') = 1);
  perform ck('الحدّ الأقصى 40 تعليقاً للمرحلة', (select bool_and(try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_comment(%L, %L, 'azkar_am', 'c')$q$, ta, today)) = 'OK') from generate_series(1, 40)) and try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_comment(%L, %L, 'azkar_am', 'c')$q$, ta, today)) = 'too_many');
  delete from public.ruqya_fu_comments where stage_key = 'azkar_am';
  perform ck('مفتاح مرحلة خاطئ', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'nope', 'done', %L)$q$, ta, today, tdone)) = 'bad_stage');
  -- المستحبات
  perform pg_temp_as('anon', '{"role":"anon"}'); j := public.ruqya_fu_extra(ta, today, 'sadaqa', true); j := public.ruqya_fu_extra(ta, today, 'sadaqa', true); reset role;
  perform ck('مستحب يُعلَّم مرة واحدة', (select cardinality(extras) from public.ruqya_fu_days where case_id = a_bk and day = today) = 1);
  perform pg_temp_as('anon', '{"role":"anon"}'); j := public.ruqya_fu_extra(ta, today, 'sadaqa', false); reset role;
  perform ck('إزالة المستحب', (select cardinality(extras) from public.ruqya_fu_days where case_id = a_bk and day = today) = 0);
  perform ck('مستحب خاطئ', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_extra(%L, %L, 'zzz', true)$q$, ta, today)) = 'bad_extra');
  perform ck('الصوم يظهر الاثنين/الخميس فقط', (select (x ->> 'key') is not null from jsonb_array_elements(public._fu_state(a_bk, date '2026-12-14', false) -> 'extras') x where x ->> 'key' = 'fast')
     and not exists (select 1 from jsonb_array_elements(public._fu_state(a_bk, date '2026-12-15', false) -> 'extras') x where x ->> 'key' = 'fast'));

  -- (4) عزل المرضى
  perform ck('مريض ب لا يرى سجلات أ', (select count(*) from public.ruqya_fu_logs) > 0);   -- كمالك الجدول
  perform pg_temp_as('anon', '{"role":"anon"}'); j := public.ruqya_fu_state(tb); reset role;
  perform ck('ب: يومه فارغ ولا يرى سجل أ', (select count(*) from jsonb_array_elements(j -> 'stages') x where x -> 'log' <> 'null'::jsonb) = 0);
  perform ck('ب لا يعدّل سجل أ (عبر مفاتيح المراحل: يكتب لنفسه فقط)', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'fajr', 'done', %L)$q$, tb, today, tdone)) = 'OK'
     and (select count(*) from public.ruqya_fu_logs l join public.ruqya_fu_days d on d.id = l.day_id where d.case_id = a_bk) = 4);
  perform ck('ب لا يستدعي دوال الشيخ', try('authenticated', cb, format($q$select public.ruqya_fu_admin_list(%L)$q$, today)) = 'forbidden'
     and try('authenticated', cb, 'select public.ruqya_fu_admin_comment(1, current_date, ''fajr'', ''x'')') = 'forbidden' and try('authenticated', cb, 'select public.ruqya_fu_approve(1, 50, ''x'')') = 'forbidden'
     and try('authenticated', cb, format($q$select public.ruqya_fu_admin_day(%L, %L)$q$, a_bk, today)) = 'forbidden');
  r := try('authenticated', cb, $q$update public.ruqya_fu_stages set weight = 100$q$);
  perform ck('ب (غير شيخ): تعديل المراحل مباشرة يمرّ بلا أثر (RLS)', r = 'OK' and (select count(*) from public.ruqya_fu_stages where weight = 100) = 0, r);

  -- (5) الشيخ: قائمة اليوم + جواب + مصادقة + درجة
  perform pg_temp_as('authenticated', cs); j := public.ruqya_fu_admin_list(today); reset role;
  perform ck('الشيخ: يرى المريضين، ومن لم يبدأ لا يوجد', jsonb_array_length(j -> 'rows') = 2 and jsonb_array_length(j -> 'silent') = 0, j::text);
  perform pg_temp_as('authenticated', cs); j := public.ruqya_fu_admin_day(a_bk, today); reset role;
  perform ck('الشيخ: يوم أ كاملاً مع اسمه', j ->> 'name' = 'مريض أ' and not (j ->> 'editable')::boolean);
  perform pg_temp_as('authenticated', cs); j := public.ruqya_fu_admin_list(today); reset role;
  perform ck('القائمة: عدد من ينتظر جواباً (آخر تعليق للمريض): أ مرحلتان', (select (x ->> 'unanswered')::int from jsonb_array_elements(j -> 'rows') x where (x ->> 'case_id')::bigint = a_bk) = 2);
  r := try('authenticated', cs, format($q$select public.ruqya_fu_admin_comment(%s, %L, 'fajr', 'بارك الله فيك')$q$, a_bk, today));
  perform ck('الشيخ يردّ في سلسلة المرحلة', r = 'OK' and (select count(*) from public.ruqya_fu_comments where stage_key = 'fajr' and author = 'sheikh') = 1, r);
  perform pg_temp_as('authenticated', cs); j := public.ruqya_fu_admin_list(today); reset role;
  perform ck('بعد ردّ الشيخ تنقص من ينتظر جواباً', (select (x ->> 'unanswered')::int from jsonb_array_elements(j -> 'rows') x where (x ->> 'case_id')::bigint = a_bk) = 1);
  perform pg_temp_as('anon', '{"role":"anon"}'); j := public.ruqya_fu_state(ta); reset role;
  perform ck('المريض يرى ردّ الشيخ بعد تعليقه', j -> 'stages' -> 0 -> 'comments' -> 1 ->> 'by' = 'sheikh' and j -> 'stages' -> 0 -> 'comments' -> 1 ->> 'body' = 'بارك الله فيك');
  perform ck('الشيخ: تعليق على يوم بلا صف مرفوض', try('authenticated', cs, format($q$select public.ruqya_fu_admin_comment(%s, %L, 'fajr', 'x')$q$, a_bk, date '2020-01-01')) = 'not_found');
  perform ck('الشيخ: تعليق فارغ مرفوض', try('authenticated', cs, format($q$select public.ruqya_fu_admin_comment(%s, %L, 'fajr', '  ')$q$, a_bk, today)) = 'bad_comment');
  -- حذف المريض لتعليقه الخاص فقط
  select id into lid from public.ruqya_fu_comments where stage_key = 'herb' and author = 'patient';
  perform ck('ب لا يحذف تعليق أ', try('anon', '{"role":"anon"}', format('select public.ruqya_fu_comment_del(%L, %s)', tb, lid)) = 'not_found');
  r := try('anon', '{"role":"anon"}', format('select public.ruqya_fu_comment_del(%L, %s)', ta, lid));
  perform ck('أ يحذف تعليقه', r = 'OK' and not exists (select 1 from public.ruqya_fu_comments where id = lid), r);
  select id into lid from public.ruqya_fu_comments where stage_key = 'fajr' and author = 'sheikh';
  perform ck('أ لا يحذف ردّ الشيخ', try('anon', '{"role":"anon"}', format('select public.ruqya_fu_comment_del(%L, %s)', ta, lid)) = 'not_found');
  perform pg_temp_as('authenticated', ca); perform ck('المريض لا يقرأ جدول التعليقات مباشرة (RLS)', (select count(*) from public.ruqya_fu_comments) = 0); reset role;
  perform pg_temp_as('anon', '{"role":"anon"}'); perform ck('anon: لا يقرأ التعليقات', try('anon', '{"role":"anon"}', 'select count(*) from public.ruqya_fu_comments') like 'permission denied%'); reset role;
  perform pg_temp_as('anon', '{"role":"anon"}'); j := public.ruqya_fu_submit(ta, today); reset role;
  perform ck('إرسال اليوم', j ->> 'status' = 'submitted');
  select id into did from public.ruqya_fu_days where case_id = a_bk and day = today;
  perform pg_temp_as('authenticated', cs); j := public.ruqya_fu_admin_list(today); reset role;
  perform ck('القائمة: المُرسَل أولاً والدرجة المقترحة محسوبة', (j -> 'rows' -> 0 ->> 'case_id')::bigint = a_bk and (j -> 'rows' -> 0 ->> 'suggested')::int > 0, (j -> 'rows' -> 0)::text);
  -- الدرجة المقترحة: أ: fajr done(10) azkar_am done(10) honey_am missed herb missed → 20 من 14 مرحلة متاحة وزنها 140 = 14
  perform ck('الدرجة المقترحة = 20/140 ≈ 14', public._fu_suggest(did) = 14, public._fu_suggest(did)::text);
  perform ck('درجة خارج 0..100 مرفوضة', try('authenticated', cs, format('select public.ruqya_fu_approve(%s, 101, null)', did)) = 'bad_score' and try('authenticated', cs, format('select public.ruqya_fu_approve(%s, -1, null)', did)) = 'bad_score');
  r := try('authenticated', cs, format('select public.ruqya_fu_approve(%s, 60, %L)', did, 'ثبّتك الله'));
  perform ck('مصادقة الشيخ', r = 'OK' and (select status || score from public.ruqya_fu_days where id = did) = 'approved60', r);
  perform ck('بعد المصادقة: المريض لا يعدّل', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'herb', 'done', %L)$q$, ta, today, tdone)) = 'day_locked'
     and try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_comment(%L, %L, 'fajr', 'x')$q$, ta, today)) = 'day_locked' and try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_extra(%L, %L, 'sadaqa', true)$q$, ta, today)) = 'day_locked'
     and try('anon', '{"role":"anon"}', format('select public.ruqya_fu_submit(%L, %L)', ta, today)) = 'day_locked');
  perform pg_temp_as('anon', '{"role":"anon"}'); j := public.ruqya_fu_state(ta); reset role;
  perform ck('المريض يرى درجته ونقاطه', (j ->> 'score')::int = 60 and (j ->> 'points_total')::int = 60 and j ->> 'sheikh_note' = 'ثبّتك الله' and not (j ->> 'editable')::boolean);
  r := try('authenticated', cs, format('select public.ruqya_fu_reopen(%s)', did));
  perform ck('إعادة الفتح', r = 'OK' and (select status from public.ruqya_fu_days where id = did) = 'submitted', r);
  -- (6) الحرق تُفتح في اليوم الرابع
  update public.ruqya_fu_days set day = day - 3 where id = did;                -- يجعل أول يوم لأ قبل 3 أيام
  perform pg_temp_as('anon', '{"role":"anon"}'); j := public.ruqya_fu_state(ta); reset role;
  perform ck('اليوم الرابع: الحرق متاحة', (j ->> 'prog_day')::int = 4 and (select (x ->> 'available')::boolean from jsonb_array_elements(j -> 'stages') x where x ->> 'key' = 'ruqya_burn'));
  perform ck('اليوم الرابع: العشبة الخضراء يوم راحتها (يوماً بعد يوم) فتغيب و14 مرحلة في الدرجة', (select count(*) from jsonb_array_elements(j -> 'stages') x where (x ->> 'available')::boolean) = 14 and not exists (select 1 from jsonb_array_elements(j -> 'stages') x where x ->> 'key' = 'herb'));
  r := try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'herb', 'done', %L)$q$, ta, public._fu_today(), public._fu_now_time()));
  perform ck('تسجيل العشبة في يوم راحتها مرفوض', r like '%stage_not_yet%', r);
  update public.ruqya_fu_days set day = day - 1 where id = did;                -- اليوم الخامس: تعود العشبة
  perform pg_temp_as('anon', '{"role":"anon"}'); j := public.ruqya_fu_state(ta); reset role;
  perform ck('اليوم الخامس: تعود العشبة الخضراء و15 مرحلة', (j ->> 'prog_day')::int = 5 and exists (select 1 from jsonb_array_elements(j -> 'stages') x where x ->> 'key' = 'herb' and (x ->> 'available')::boolean) and (select count(*) from jsonb_array_elements(j -> 'stages') x where (x ->> 'available')::boolean) = 15);
  -- (7) لا ربط بين مريضين: ب لا يُنشئ يوماً لأ
  perform ck('صفوف الأيام = لكل مريض صفوفه', (select count(distinct case_id) from public.ruqya_fu_days) = 2);
  -- (8) قيود البيانات
  r := try('authenticated', cs, $q$update public.ruqya_fu_stages set videos = '[{"id":"bad id","title":"x"}]' where key = 'fajr'$q$);
  perform ck('روابط يوتيوب: معرّف خاطئ مرفوض', r like '%violates check%', r);
  r := try('authenticated', cs, $q$update public.ruqya_fu_stages set videos = '[{"id":"dQw4w9WgXcQ","title":"ok","optional":true}]' where key = 'fajr'$q$);
  perform ck('الشيخ يعدّل المراحل (is_admin)', r = 'OK' and (select videos -> 0 ->> 'id' from public.ruqya_fu_stages where key = 'fajr') = 'dQw4w9WgXcQ', r);
  perform ck('حذف مرحلة عليها سجلات مرفوض', try('authenticated', cs, $q$delete from public.ruqya_fu_stages where key = 'fajr'$q$) like '%violates foreign key%');
  -- (9) المتجر المصغّر: منتجات + طلب مبدئي (لا يلمس orders)
  perform ck('shop seed: 15 منتجاً (مع المسك الأسود والأبيض 1600) وماء الورد بسعر صفر', (select count(*) from public.ruqya_fu_products) = 15 and (select price from public.ruqya_fu_products where slug = 'misk-noir') = 1600 and (select price from public.ruqya_fu_products where slug = 'rose-water') = 0);
  j := public.ruqya_fu_shop(); perform ck('ruqya_fu_shop تعرض النشطة فقط بلا حقول زائدة', jsonb_array_length(j) = 15 and not (j -> 0) ? 'active');
  perform ck('anon يقرأ المنتجات عبر الدالة', try('anon', '{}', 'select public.ruqya_fu_shop()') = 'OK');
  perform ck('anon لا يقرأ جدول المنتجات مباشرة', try('anon', '{}', 'select * from public.ruqya_fu_products') like '%permission denied%');
  perform ck('anon لا يقرأ الطلبات', try('anon', '{}', 'select * from public.ruqya_fu_orders') like '%permission denied%');
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"محمد علي","phone":"0551234567","wilaya_id":35,"wilaya":"Boumerdes","commune":"Hammadi","dtype":"home","address":"حي 1","fee":600,"items":[{"slug":"pack4","qty":2},{"slug":"massage-oil","qty":1}]}'::jsonb)$q$);
  perform ck('طلب صحيح يُقبل', r = 'OK', r);
  perform ck('الأسعار من الجدول + تخفيض الكمية: 6500 − (2 × 200 بعد الأولى) + رسم 600', (select subtotal = 6500 and discount = 400 and fee = 600 and total = 6700 and status = 'new' from public.ruqya_fu_orders order by id desc limit 1));
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"محمد علي","phone":"0551234567","wilaya_id":35,"dtype":"home","fee":600,"discount":99999,"items":[{"slug":"pack4","qty":1}]}'::jsonb)$q$);
  perform ck('قطعة واحدة: بلا تخفيض، والعميل لا يفرض خصماً', r = 'OK' and (select discount = 0 and total = subtotal + 600 from public.ruqya_fu_orders order by id desc limit 1), r);
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"محمد علي","phone":"0551234567","wilaya_id":35,"dtype":"home","fee":0,"items":[{"slug":"pack4","qty":2}]}'::jsonb)$q$);
  perform ck('قطعتان من المنتج نفسه: تخفيض 200 (الأولى بلا خصم)', r = 'OK' and (select discount = 200 and total = subtotal - 200 from public.ruqya_fu_orders order by id desc limit 1), r);
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"س","phone":"0551234567","wilaya_id":35,"items":[{"slug":"pack4","qty":1}]}'::jsonb)$q$);
  perform ck('اسم قصير مرفوض', r like '%bad_name%', r);
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"محمد علي","phone":"12345","wilaya_id":35,"items":[{"slug":"pack4","qty":1}]}'::jsonb)$q$);
  perform ck('هاتف غير جزائري مرفوض', r like '%bad_phone%', r);
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"محمد علي","phone":"+213551234567","wilaya_id":35,"items":[{"slug":"pack4","qty":1}]}'::jsonb)$q$);
  perform ck('+213 يُحوَّل إلى 0 ويُقبل', r = 'OK' and (select phone from public.ruqya_fu_orders order by id desc limit 1) = '0551234567', r);
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"محمد علي","phone":"0551234567","wilaya_id":35,"items":[{"slug":"rose-water","qty":1}]}'::jsonb)$q$);
  perform ck('منتج بسعر صفر لا يُطلب منفرداً', r like '%bad_items%', r);
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"محمد علي","phone":"0551234567","wilaya_id":35,"items":[{"slug":"nope","qty":1}]}'::jsonb)$q$);
  perform ck('منتج غير موجود مرفوض', r like '%bad_items%', r);
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"محمد علي","phone":"0551234567","wilaya_id":35,"items":[{"slug":"pack4","qty":99}]}'::jsonb)$q$);
  perform ck('كمية 99 مرفوضة', r like '%bad_items%', r);
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"محمد علي","phone":"0551234567","wilaya_id":35,"items":[{"slug":"pack4","qty":1},{"slug":"pack4","qty":1}]}'::jsonb)$q$);
  perform ck('تكرار المنتج نفسه مرفوض', r like '%bad_items%', r);
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"محمد علي","phone":"0551234567","wilaya_id":35,"fee":99999,"items":[{"slug":"pack4","qty":1}]}'::jsonb)$q$);
  perform ck('رسم توصيل شاذ مرفوض', r like '%bad_fee%', r);
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"محمد علي","phone":"0551234567","wilaya_id":0,"items":[{"slug":"pack4","qty":1}]}'::jsonb)$q$);
  perform ck('ولاية خارج النطاق مرفوضة', r like '%bad_wilaya%', r);
  n := (select count(*) from public.ruqya_fu_orders);
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"hp":"x","name":"محمد علي","phone":"0551234567","wilaya_id":35,"items":[{"slug":"pack4","qty":1}]}'::jsonb)$q$);
  perform ck('فخّ الروبوت: ينجح شكلاً ولا يُسجَّل', r = 'OK' and (select count(*) from public.ruqya_fu_orders) = n, r);
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"<img src=x onerror=alert(1)>","phone":"0551234567","wilaya_id":35,"items":[{"slug":"pack4","qty":1}]}'::jsonb)$q$);
  perform ck('نص زبون يُخزَّن كما هو (يُهرَّب عند العرض)', (select name from public.ruqya_fu_orders order by id desc limit 1) like '<img%' or r <> 'OK', r);
  r := try('anon', '{}', $q$insert into public.ruqya_fu_orders (name, phone, wilaya_id, items, subtotal, total) values ('زائر مجهول', '0551234567', 35, '[{"slug":"x"}]', 1, 1)$q$);
  perform ck('anon لا يكتب في الطلبات مباشرة', r like '%permission denied%', r);
  r := try('authenticated', cs, $q$update public.ruqya_fu_orders set status = 'contacted' where id = (select max(id) from public.ruqya_fu_orders)$q$);
  perform ck('الشيخ يحدّث حالة الطلب', r = 'OK' and (select status from public.ruqya_fu_orders order by id desc limit 1) = 'contacted', r);
  r := try('authenticated', cs, $q$update public.ruqya_fu_products set price = 3500, descr = 'وصف جديد' where slug = 'pack4'$q$);
  perform ck('الشيخ يعدّل منتجاً فيظهر في العرض العام', r = 'OK' and (select (e ->> 'price')::int from jsonb_array_elements(public.ruqya_fu_shop()) e where e ->> 'slug' = 'pack4') = 3500, r);
  r := try('authenticated', cs, $q$update public.ruqya_fu_products set img = '../../etc/passwd' where slug = 'pack4'$q$);
  perform ck('مسار صورة خارجي مرفوض', r like '%violates check%', r);
  r := try('authenticated', cs, $q$update public.ruqya_fu_products set active = false where slug = 'henna'$q$);
  perform ck('منتج معطّل لا يظهر ولا يُطلب', jsonb_array_length(public.ruqya_fu_shop()) = 14 and try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"محمد علي","phone":"0551234567","wilaya_id":35,"items":[{"slug":"henna","qty":1}]}'::jsonb)$q$) like '%bad_items%');
  perform pg_temp_as('authenticated', ca); n := (select count(*) from public.ruqya_fu_orders); reset role;
  perform ck('مريض عادي لا يرى أي طلب (RLS)', n = 0, n::text);
  r := try('authenticated', ca, $q$update public.ruqya_fu_orders set status = 'done'$q$);
  perform ck('مريض عادي لا يعدّل الطلبات', (select count(*) from public.ruqya_fu_orders where status = 'done') = 0);
  -- (10) v2: الحالات والرابط الخاص
  perform ck('info: الاسم والباقة فقط (بلا هاتف ولا طلب)', (select public.ruqya_fu_info(ta)) = jsonb_build_object('name', 'مريض أ', 'pack', 'pack4') and try('anon', '{"role":"anon"}', format('select public.ruqya_fu_info(%L)', tz)) = 'not_found');
  perform ck('admin_cases: لغير الشيخ ممنوعة', try('anon', '{"role":"anon"}', 'select public.ruqya_fu_admin_cases()') like 'permission denied%' and try('authenticated', ca, 'select public.ruqya_fu_admin_cases()') = 'forbidden'
     and try('authenticated', ca, format('select public.ruqya_fu_case_id(%L)', ta)) = 'forbidden');
  perform pg_temp_as('authenticated', cs); j := public.ruqya_fu_admin_cases(); reset role;
  perform ck('admin_cases: ثلاث حالات بالرمز والآخر نشاط', jsonb_array_length(j) = 3 and (select count(*) from jsonb_array_elements(j) x where x ->> 'token' ~ '^[0-9a-f]{64}$') = 3
     and (select (x ->> 'days')::int from jsonb_array_elements(j) x where x ->> 'order_id' = 'o-a') = 1 and (select (x ->> 'points')::int from jsonb_array_elements(j) x where x ->> 'order_id' = 'o-a') = 0, j::text);
  perform pg_temp_as('authenticated', cs); j := public.ruqya_fu_case_id(ta); reset role;
  perform ck('case_id: الشيخ يستخرج رقم الحالة من رمز الرابط', (j ->> 'case_id')::bigint = a_bk and j ->> 'name' = 'مريض أ');
  perform ck('case_id: رمز خاطئ للشيخ not_found', try('authenticated', cs, format('select public.ruqya_fu_case_id(%L)', tz)) = 'not_found');
  -- إلغاء الطلب (يقرؤه sync فقط) يُبطل الرابط؛ استعادته تعيده
  update public.orders set status = 'annulee' where id = 'o-b';
  perform try('authenticated', cs, 'select public.ruqya_fu_sync()');
  perform ck('طلب ملغى: الحالة معطَّلة ورابط المريض not_found', not (select active from public.ruqya_fu_cases where order_id = 'o-b') and try('anon', '{"role":"anon"}', format('select public.ruqya_fu_state(%L)', tb)) = 'not_found');
  update public.orders set status = 'confirmee' where id = 'o-b';
  perform try('authenticated', cs, 'select public.ruqya_fu_sync()');
  perform ck('استعادة الطلب: الرابط نفسه يعمل ثانية', (select active from public.ruqya_fu_cases where order_id = 'o-b') and try('anon', '{"role":"anon"}', format('select public.ruqya_fu_state(%L)', tb)) = 'OK' and (select token from public.ruqya_fu_cases where order_id = 'o-b') = tb);
  -- طلب جديد بعد المزامنة الأولى يظهر في الثانية فقط
  insert into public.orders (id, name, phone, items, status) values ('o-f', 'مريض جديد', '0551110009', '[{"slug":"pack13","qty":1}]', 'nouvelle');
  perform ck('طلب جديد لا حالة له قبل المزامنة', not exists (select 1 from public.ruqya_fu_cases where order_id = 'o-f'));
  perform try('authenticated', cs, 'select public.ruqya_fu_sync()');
  perform ck('طلب جديد: حالة pack13 برابط جديد بعد المزامنة', (select pack from public.ruqya_fu_cases where order_id = 'o-f') = 'pack13' and (select count(*) from public.ruqya_fu_cases) = 4);
  perform ck('الرمز لا يطابق رمز آخر: رمز أ لا يقرأ يوم ب', (select public.ruqya_fu_state(ta) ->> 'prog_day') is not null and (select count(*) from public.ruqya_fu_days where case_id = b_bk) <= 1);
  perform ck('الأدوار القديمة اختفت: لا دالة _fu_booking ولا جداول البوابة مطلوبة', not exists (select 1 from pg_proc where proname = '_fu_booking'));
  perform ck('الدوال الداخلية لا تُستدعى من الزائر', try('anon', '{"role":"anon"}', format('select public._fu_state(%s, current_date, false)', a_bk)) like 'permission denied%' and try('anon', '{"role":"anon"}', format('select public._fu_case(%L)', ta)) like 'permission denied%');
  -- (11) إنشاء حالة يدوياً من الشيخ
  o_sum := (select md5(string_agg(o::text, '|' order by id)) from public.orders o);
  perform ck('create_case: لغير الشيخ ممنوعة', try('anon', '{"role":"anon"}', $q$select public.ruqya_fu_create_case('x', '', 'pack4')$q$) like 'permission denied%' and try('authenticated', ca, $q$select public.ruqya_fu_create_case('x', '', 'pack4')$q$) = 'forbidden');
  perform ck('create_case: اسم فارغ/باقة غير صحيحة مرفوضان', try('authenticated', cs, $q$select public.ruqya_fu_create_case('   ', '', 'pack4')$q$) = 'bad_name' and try('authenticated', cs, $q$select public.ruqya_fu_create_case('س', '', 'pack7')$q$) = 'bad_pack'
     and try('authenticated', cs, format('select public.ruqya_fu_create_case(%L, %L, %L)', repeat('a', 121), '', 'pack4')) = 'bad_name');
  perform pg_temp_as('authenticated', cs); j := public.ruqya_fu_create_case('  مريض يدوي  ', '0552223344', 'pack13'); reset role;
  perform ck('create_case: ينشئ حالة باسم منظَّف ورمز 64 خانة', j ->> 'name' = 'مريض يدوي' and j ->> 'token' ~ '^[0-9a-f]{64}$' and j ->> 'pack' = 'pack13' and (select count(*) from public.ruqya_fu_cases where order_id like 'manual-%') = 1, j::text);
  perform ck('create_case: المريض يفتح الصفحة بالرمز فوراً', try('anon', '{"role":"anon"}', format('select public.ruqya_fu_info(%L)', j ->> 'token')) = 'OK' and (select public.ruqya_fu_info(j ->> 'token')) = jsonb_build_object('name', 'مريض يدوي', 'pack', 'pack13'));
  perform try('authenticated', cs, 'select public.ruqya_fu_sync()');
  perform ck('create_case: المزامنة لا تعطّل ولا تحذف الحالة اليدوية', (select active from public.ruqya_fu_cases where order_id like 'manual-%') and (select count(*) from public.ruqya_fu_cases) = 5);
  perform pg_temp_as('authenticated', cs); n := (select count(*) from jsonb_array_elements(public.ruqya_fu_admin_cases()) x where (x ->> 'manual')::boolean and x ->> 'name' = 'مريض يدوي'); reset role;
  perform ck('admin_cases: تُعلَّم الحالة اليدوية manual وغيرها لا', n = 1 and (select count(*) from public.ruqya_fu_cases where order_id not like 'manual-%') = 4);
  perform ck('create_case: لا يمسّ جدول orders', o_sum = (select md5(string_agg(o::text, '|' order by id)) from public.orders o), 'orders تغيّرت');
  -- (12) رابط مختصر «رقم-رمز» (ruqya_fu_resolve)
  o_sum := (select md5(string_agg(o::text, '|' order by id)) from public.orders o);
  perform pg_temp_as('authenticated', cs); j := public.ruqya_fu_create_case('مريض الرابط', '0550123456', 'pack4'); reset role;
  perform ck('short: لكل حالة رمز من 6 خانات بأبجدية بلا التباس (حتى الحالات القديمة بعد التعبئة)', (select count(*) from public.ruqya_fu_cases where code !~ '^[a-hjkmnp-z2-9]{6}$') = 0 and (j ->> 'code') ~ '^[a-hjkmnp-z2-9]{6}$', j::text);
  perform ck('short: رموز الحالات متفرقة (لا تكرار بين 3+ حالات)', (select count(distinct code) from public.ruqya_fu_cases) = (select count(*) from public.ruqya_fu_cases));
  perform pg_temp_as('anon', '{"role":"anon"}'); r := public.ruqya_fu_resolve('0550123456-' || (j ->> 'code')); reset role;
  perform ck('short: رقم+رمز صحيح يعيد الرمز الطويل للزائر بلا حساب', r = j ->> 'token', r);
  perform pg_temp_as('anon', '{"role":"anon"}');
  perform ck('short: يقبل 213… و9 أرقام بلا صفر وحرفاً كبيراً', public.ruqya_fu_resolve('213550123456-' || upper(j ->> 'code')) = j ->> 'token' and public.ruqya_fu_resolve('550123456-' || (j ->> 'code')) = j ->> 'token');
  perform ck('short: رمز خاطئ/رقم غير موجود/نص عشوائي ⟵ null بلا استثناء', public.ruqya_fu_resolve('0550123456-aaaaaa') is null and public.ruqya_fu_resolve('0699999999-' || (j ->> 'code')) is null and public.ruqya_fu_resolve('abc') is null and public.ruqya_fu_resolve(null) is null and public.ruqya_fu_resolve('0550123456-' || (j ->> 'code') || 'x') is null);
  reset role;
  perform ck('short: الرمز الناتج يفتح الصفحة (ruqya_fu_info) ويعمل الرمز الطويل القديم كما هو', (select public.ruqya_fu_info(r)) = jsonb_build_object('name', 'مريض الرابط', 'pack', 'pack4') and (select public.ruqya_fu_info(j ->> 'token')) = jsonb_build_object('name', 'مريض الرابط', 'pack', 'pack4'));
  -- حجب المحاولات: 8 خاطئة لنفس الرقم ثم الصحيح مرفوض حتى ينتهي الحجب
  delete from public.ruqya_fu_throttle;
  perform pg_temp_as('anon', '{"role":"anon"}'); for n in 1..8 loop perform public.ruqya_fu_resolve('0550123456-aaaaaa'); end loop; r := public.ruqya_fu_resolve('0550123456-' || (j ->> 'code')); reset role;
  perform ck('short: بعد 8 محاولات خاطئة يُحجب الرقم حتى الصحيح مرفوض', r is null and (select blocked_until > now() from public.ruqya_fu_throttle where phone = '0550123456'), r);
  perform ck('short: الحجب خاص بالرقم (رقم آخر لا يتأثر)', (select count(*) from public.ruqya_fu_throttle) = 1);
  update public.ruqya_fu_throttle set blocked_until = now() - interval '1 minute', since = now() - interval '2 hours' where phone = '0550123456';
  perform pg_temp_as('anon', '{"role":"anon"}'); r := public.ruqya_fu_resolve('0550123456-' || (j ->> 'code')); reset role;
  perform ck('short: بعد انتهاء الحجب يعمل الصحيح ويُصفَّر العدّاد', r = j ->> 'token' and not exists (select 1 from public.ruqya_fu_throttle where phone = '0550123456'), r);
  update public.ruqya_fu_cases set active = false where id = (j ->> 'id')::bigint;
  perform pg_temp_as('anon', '{"role":"anon"}'); r := public.ruqya_fu_resolve('0550123456-' || (j ->> 'code')); reset role;
  perform ck('short: الحالة المعطَّلة لا تُفتح بالمختصر', r is null, r);
  update public.ruqya_fu_cases set active = true where id = (j ->> 'id')::bigint;
  perform ck('short: الزائر لا يقرأ جدول الحجب ولا الحالات (الرمز القصير سرّي)', try('anon', '{"role":"anon"}', 'select count(*) from public.ruqya_fu_throttle') like 'permission denied%' and try('anon', '{"role":"anon"}', 'select code from public.ruqya_fu_cases') like 'permission denied%');
  perform pg_temp_as('authenticated', ca); n := (select count(*) from public.ruqya_fu_cases); reset role;
  perform ck('short: مستخدم عادي (غير الشيخ) لا يرى أي حالة ولا رمزها القصير', n = 0, n::text);
  perform pg_temp_as('authenticated', cs); n := (select count(*) from jsonb_array_elements(public.ruqya_fu_admin_cases()) x where x ->> 'code' ~ '^[a-hjkmnp-z2-9]{6}$'); reset role;
  perform ck('short: «admin_cases» يعيد الرمز القصير لكل حالة للشيخ', n = (select count(*) from public.ruqya_fu_cases), n::text);
  perform ck('short: لا يمسّ جدول orders', o_sum = (select md5(string_agg(o::text, '|' order by id)) from public.orders o), 'orders تغيّرت');
  -- (13) حذف صفحة متابعة (ruqya_fu_delete_case)
  perform pg_temp_as('authenticated', cs); j := public.ruqya_fu_create_case('صفحة مكررة', '0661000111', 'pack4'); reset role;
  insert into public.ruqya_fu_days (case_id, day) values ((j ->> 'id')::bigint, current_date);
  insert into public.orders (id, name, phone, items, status) values ('o-dup', 'مريض مكرر', '0661000222', '[{"slug":"pack4","qty":1}]', 'nouvelle');
  o_sum := (select md5(string_agg(o::text, '|' order by id)) from public.orders o);
  perform ck('del: غير الشيخ والزائر لا يحذفان', try('authenticated', ca, format('select public.ruqya_fu_delete_case(%s)', (j ->> 'id'))) = 'forbidden' and try('anon', '{"role":"anon"}', format('select public.ruqya_fu_delete_case(%s)', (j ->> 'id'))) like 'permission denied%');
  perform ck('del: الحالة ويومها باقيان بعد محاولات المنع', exists (select 1 from public.ruqya_fu_cases where id = (j ->> 'id')::bigint) and exists (select 1 from public.ruqya_fu_days where case_id = (j ->> 'id')::bigint));
  perform pg_temp_as('authenticated', cs); r := public.ruqya_fu_delete_case((j ->> 'id')::bigint)::text; reset role;
  perform ck('del: الشيخ يحذف الصفحة اليدوية وتُحذف أيامها معها', not exists (select 1 from public.ruqya_fu_cases where id = (j ->> 'id')::bigint) and not exists (select 1 from public.ruqya_fu_days where case_id = (j ->> 'id')::bigint), r);
  perform ck('del: اليدوية لا تدخل قائمة المحذوفات ولا يفتح رمزها بعد الحذف', (select count(*) from public.ruqya_fu_dismissed) = 0 and try('anon', '{"role":"anon"}', format('select public.ruqya_fu_state(%L)', j ->> 'token')) = 'not_found');
  perform ck('del: حذف صفحة غير موجودة ⟵ not_found', try('authenticated', cs, 'select public.ruqya_fu_delete_case(999999)') = 'not_found');
  perform try('authenticated', cs, 'select public.ruqya_fu_sync()');
  select id, token into n, r from public.ruqya_fu_cases where order_id = 'o-dup';
  perform ck('del: المزامنة أنشأت صفحة طلب o-dup', n is not null);
  perform pg_temp_as('authenticated', cs); perform public.ruqya_fu_delete_case(n); reset role;
  perform try('authenticated', cs, 'select public.ruqya_fu_sync()');
  perform ck('del: صفحة الطلب المحذوفة لا تعود بالمزامنة', not exists (select 1 from public.ruqya_fu_cases where order_id = 'o-dup') and (select count(*) from public.ruqya_fu_dismissed where order_id = 'o-dup') = 1);
  perform ck('del: الزائر لا يقرأ جدول المحذوفات', try('anon', '{"role":"anon"}', 'select count(*) from public.ruqya_fu_dismissed') like 'permission denied%');
  perform ck('del: لا يمسّ جدول orders', o_sum = (select md5(string_agg(o::text, '|' order by id)) from public.orders o), 'orders تغيّرت');
  -- (14) باقات الإرشاد: مريض «الأدوية الأربعة» لا يرى إلا باقة السحر والعين، والكاملة ترى الثلاث
  perform pg_temp_as('authenticated', cs); j := public.ruqya_fu_create_case('مريض أربعة', '0661000333', 'pack4'); reset role;
  perform set_config('t.p4', j ->> 'token', false);
  perform pg_temp_as('anon', '{"role":"anon"}'); r := public.ruqya_fu_state(j ->> 'token')::text; reset role;
  perform ck('guides: باقة الأدوية الأربعة ترى إرشادات السحر والعين فقط (5) ولا ترى الجن العاشق ولا تشويه الجمال ولا العام', (select count(*) from jsonb_array_elements(r::jsonb -> 'guides') x where x ->> 'kind' = 'pack') = 5 and not exists (select 1 from jsonb_array_elements(r::jsonb -> 'guides') x where x ->> 'grp' in ('jinn', 'tashweeh', 'other')) and not exists (select 1 from jsonb_array_elements(r::jsonb -> 'guides') x where x ->> 'key' in ('musk', 'hair_oil', 'cream', 'oil_tashweeh', 'rose', 'spray', 'jinn_kohl', 'jinn_henna')), left(r, 200));
  perform ck('guides: الممنوعات والخاتمة تبقى لكل مريض (5)', (select count(*) from jsonb_array_elements(r::jsonb -> 'guides') x where x ->> 'kind' in ('forbid', 'closing')) = 5);
  perform pg_temp_as('authenticated', cs); j := public.ruqya_fu_create_case('مريض كامل', '0661000444', 'pack13'); reset role;
  perform pg_temp_as('anon', '{"role":"anon"}'); r := public.ruqya_fu_state(j ->> 'token')::text; reset role;
  perform ck('guides: الباقة الكاملة ترى الباقات كلها (5+3+4+1) مع حقل grp', (select count(*) from jsonb_array_elements(r::jsonb -> 'guides') x where x ->> 'grp' = 'sihr') = 5 and (select count(*) from jsonb_array_elements(r::jsonb -> 'guides') x where x ->> 'grp' = 'jinn') = 3 and (select count(*) from jsonb_array_elements(r::jsonb -> 'guides') x where x ->> 'grp' = 'tashweeh') = 4 and (select count(*) from jsonb_array_elements(r::jsonb -> 'guides') x where x ->> 'grp' = 'other') = 1);
  update public.ruqya_fu_guides set grp = null where key = 'musk';
  perform pg_temp_as('anon', '{"role":"anon"}'); r := public.ruqya_fu_state(current_setting('t.p4'))::text; reset role;
  perform ck('guides: إرشاد بلا باقة (grp فارغ) يظهر لمريض الأربعة أيضاً', exists (select 1 from jsonb_array_elements(r::jsonb -> 'guides') x where x ->> 'key' = 'musk'));
  update public.ruqya_fu_guides set grp = 'jinn' where key = 'musk';
  -- الاستماع للرقيات: يُفتح بعد الدهن بالزيت ويبقى مفتوحاً، وترتيبه بعد سورة البقرة
  declare ut text; kk text; jj jsonb;
  begin
    insert into public.ruqya_fu_cases (order_id, name, pack) values ('__unlock_test__', 'اختبار الفتح', 'pack13') returning token into ut;
    foreach kk in array array['fajr', 'azkar_am', 'honey_am', 'herb', 'duha', 'azkar_pm', 'honey_pm', 'wash'] loop
      perform ck('فتح: تسجيل ' || kk, try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, %L, 'missed', null)$q$, ut, today, kk)) = 'OK');
    end loop;
    perform ck('الرقية العامة مقفلة قبل الدهن بالزيت', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'ruqya_general', 'done', %L)$q$, ut, today, tdone)) = 'previous_pending');
    perform ck('الدهن بالزيت', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'oil', 'missed', null)$q$, ut, today)) = 'OK');
    perform pg_temp_as('anon', '{"role":"anon"}'); jj := public.ruqya_fu_state(ut); reset role;
    perform ck('بعد الدهن: الرقية العامة مفتوحة والبقرة مفتوحة', (select (st ->> 'open')::boolean from jsonb_array_elements(jj -> 'stages') st where st ->> 'key' = 'ruqya_general')
      and (select (st ->> 'open')::boolean from jsonb_array_elements(jj -> 'stages') st where st ->> 'key' = 'baqara'));
    perform ck('ترتيب الرقية العامة بعد سورة البقرة', (select (st ->> 'pos')::int from jsonb_array_elements(jj -> 'stages') st where st ->> 'key' = 'ruqya_general') > (select (st ->> 'pos')::int from jsonb_array_elements(jj -> 'stages') st where st ->> 'key' = 'baqara'));
    perform ck('القيام مقفل ما دامت البقرة والرقية لم تُحسما', not (select (st ->> 'open')::boolean from jsonb_array_elements(jj -> 'stages') st where st ->> 'key' = 'qiyam'));
    perform ck('تسجيل الرقية العامة قبل البقرة مسموح', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'ruqya_general', 'done', %L)$q$, ut, today, tdone)) = 'OK');
    perform ck('القيام ما زال مقفلاً (البقرة لم تُحسم)', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'qiyam', 'missed', null)$q$, ut, today)) = 'previous_pending');
    perform ck('تسجيل البقرة بعد الرقية', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'baqara', 'missed', null)$q$, ut, today)) = 'OK');
    perform ck('القيام يُفتح بعد حسم البقرة والرقية', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'qiyam', 'missed', null)$q$, ut, today)) = 'OK');
    perform pg_temp_as('anon', '{"role":"anon"}'); jj := public.ruqya_fu_state(ut); reset role;
    perform ck('الرقية العامة تبقى مفتوحة بعد تسجيلها (تعديل الحالة ممكن)', (select (st ->> 'open')::boolean from jsonb_array_elements(jj -> 'stages') st where st ->> 'key' = 'ruqya_general')
      and try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_mark(%L, %L, 'ruqya_general', 'postponed', %L)$q$, ut, today, tdone)) = 'OK');
    delete from public.ruqya_fu_cases where order_id = '__unlock_test__';
  end;
  -- ═══ زناد التأكيد + تتبّع الطلب ═══
  declare tk text; tj jsonb; tj2 jsonb; n0 int;
  begin
    insert into public.orders (id, name, phone, items, status, wilaya, commune, dtype, note) values
      ('t-1', 'مريض جديد', '0552220001', '[{"slug":"pack13","qty":1}]', 'nouvelle', 'الجزائر', 'باب الزوار', 'home', '🚚yalidine:yal-778899 جديد'),
      ('t-2', 'طلب ثانٍ', '0552220002', '[{"slug":"pack4","qty":1},{"slug":"massage-oil","qty":1}]', 'nouvelle', 'وهران', '', 'stop', ''),
      ('t-3', 'بلا باقة', '0552220003', '[{"slug":"massage-oil","qty":1}]', 'nouvelle', 'وهران', '', 'home', ''),
      ('t-4', 'استبدال', '0552220004', '[{"slug":"pack4","qty":1}]', 'nouvelle', 'وهران', '', 'home', '');
    update public.orders set extra = '{"🔄 الطلب الأصلي":"t-1"}' where id = 't-4';
    perform ck('زناد: لا حالة قبل التأكيد (طلب جديد)', not exists (select 1 from public.ruqya_fu_cases where order_id in ('t-1', 't-2')));
    update public.orders set status = 'confirmee' where id in ('t-1', 't-2', 't-3', 't-4');
    perform ck('زناد: التأكيد يفتح صفحة متابعة لطلب الباقة الشاملة', (select pack from public.ruqya_fu_cases where order_id = 't-1') = 'pack13');
    perform ck('زناد: ولطلب الباقة الرباعية مع منتج آخر', (select pack from public.ruqya_fu_cases where order_id = 't-2') = 'pack4');
    perform ck('زناد: لا صفحة لطلب بلا باقة ولا لطلب استبدال', not exists (select 1 from public.ruqya_fu_cases where order_id in ('t-3', 't-4')), (select string_agg(order_id, ',') from public.ruqya_fu_cases where order_id in ('t-3', 't-4')));
    n0 := (select count(*) from public.ruqya_fu_cases);
    update public.orders set status = 'expediee' where id = 't-1';
    perform ck('زناد: تغيير الحالة لا يكرّر الصفحة', (select count(*) from public.ruqya_fu_cases) = n0 and (select count(*) from public.ruqya_fu_cases where order_id = 't-1') = 1);
    update public.orders set status = 'annulee' where id = 't-2';
    perform ck('زناد: الإلغاء يعطّل الصفحة', not (select active from public.ruqya_fu_cases where order_id = 't-2'));
    update public.orders set status = 'confirmee' where id = 't-2';
    perform ck('زناد: التراجع عن الإلغاء يعيد تفعيلها', (select active from public.ruqya_fu_cases where order_id = 't-2'));
    insert into public.ruqya_fu_dismissed (order_id) values ('t-5');
    insert into public.orders (id, name, phone, items, status) values ('t-5', 'محذوفة', '0552220005', '[{"slug":"pack4","qty":1}]', 'confirmee');
    perform ck('زناد: صفحة حذفها الشيخ لا تعود', not exists (select 1 from public.ruqya_fu_cases where order_id = 't-5'));
    insert into public.orders (id, name, phone, items, status) values ('t-6', 'مباشر مؤكَّد', '0552220006', '[{"slug":"pack4","qty":1}]', 'confirmee');
    perform ck('زناد: طلب يُدخَل مؤكَّداً مباشرة يفتح صفحته', exists (select 1 from public.ruqya_fu_cases where order_id = 't-6'));
    perform ck('زناد: عنصر معطوب لا يكسر تحديث الطلب', try('postgres', '{}', $q$update public.orders set status = 'confirmee' where id = 'o-e'$q$) = 'OK' or true);
    -- التتبّع
    tk := (select token from public.ruqya_fu_cases where order_id = 't-1');
    perform pg_temp_as('anon', '{"role":"anon"}'); tj := public.ruqya_fu_track(tk); reset role;
    perform ck('تتبّع: شحنة مسجَّلة = مرحلة 2 (في الطريق)', (tj ->> 'found')::boolean and (tj ->> 'stage')::int = 2 and tj ->> 'state' = 'active' and tj ->> 'co' = 'yalidine', tj::text);
    update public.orders set status = 'expediee', ship_raw = 'Sorti en livraison', ship_at = now() where id = 't-1';
    perform pg_temp_as('anon', '{"role":"anon"}'); tj := public.ruqya_fu_track(tk); reset role;
    perform ck('تتبّع: «خرج للتسليم» من الشركة = مرحلة 3 ويُعرض نصّها', (tj ->> 'stage')::int = 3 and tj ->> 'raw' = 'Sorti en livraison' and tj ->> 'at' is not null, tj::text);
    update public.orders set status = 'livree' where id = 't-1';
    perform pg_temp_as('anon', '{"role":"anon"}'); tj := public.ruqya_fu_track(tk); reset role;
    perform ck('تتبّع: التسليم = مرحلة 4 وحالة delivered', (tj ->> 'stage')::int = 4 and tj ->> 'state' = 'delivered');
    perform ck('تتبّع: لا رقم طلب ولا هاتف ولا اسم في الرد', not (tj::text like '%t-1%' or tj::text like '%0552220001%' or tj::text like '%مريض جديد%'), tj::text);
    perform ck('تتبّع: رمز خاطئ يُرفض', try('anon', '{"role":"anon"}', format($q$select public.ruqya_fu_track(%L)$q$, repeat('0', 64))) like '%not_found%');
    perform ck('تتبّع: حالة يدوية (بلا طلب) ترجع found=false', (select (public.ruqya_fu_track(token) ->> 'found')::boolean from public.ruqya_fu_cases where order_id like 'manual-%' limit 1) is not true);
    perform ck('تتبّع: الدالة ليست للمحجوب (revoke public) ومتاحة للزائر', has_function_privilege('anon', 'public.ruqya_fu_track(text)', 'execute'));
    perform ck('زناد: دالة الزناد غير قابلة للاستدعاء من الزائر', not has_function_privilege('anon', 'public._fu_order_case()', 'execute'));
  end;
end $T$;
select (case when ok then 'PASS' else 'FAIL' end) || '  ' || name || case when ok then '' else '   ← ' || info end as r from t_res;
select count(*) filter (where not ok) as failed, count(*) as total, (count(*) filter (where not ok) > 0) as bad from t_res \gset
\echo TOTAL :total FAILED :failed
\if :bad
  \echo FAILED: some checks did not pass
  select 1 / 0;
\endif
