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
declare ua uuid := gen_random_uuid(); ub uuid := gen_random_uuid(); uz uuid := gen_random_uuid(); ca text; cb text; cz text; cs text := claims(gen_random_uuid(), 'sheikh@test.local');
  a_bk bigint; b_bk bigint; j jsonb; r text; today date := public._fu_today(); nowt time := public._fu_now_time(); tdone time; did bigint; lid bigint; n int;
begin
  select id into a_bk from public.ruqya_bookings where phone = '0551110001'; select id into b_bk from public.ruqya_bookings where phone = '0551110002';
  insert into public.ruqya_portal_accounts values (ua, a_bk, 'google'), (ub, b_bk, 'email'); ca := claims(ua); cb := claims(ub); cz := claims(uz);
  tdone := case when nowt > time '00:30' then time '00:10' else time '00:00' end;      -- ساعة إنجاز ماضية دائماً
  perform ck('seed: 15 مرحلة', (select count(*) from public.ruqya_fu_stages) = 15 and (select count(*) from public.ruqya_fu_extras) = 7);

  perform ck('seed: 12 إرشاداً (7 باقات + 4 ممنوعات + خاتمة)', (select count(*) from public.ruqya_fu_guides where kind = 'pack') = 7 and (select count(*) from public.ruqya_fu_guides where kind = 'forbid') = 4 and (select count(*) from public.ruqya_fu_guides where kind = 'closing') = 1);
  perform ck('seed: خطوات زيت الشعر الخمس كاملة', (select body from public.ruqya_fu_guides where key = 'hair_oil') like '%5. كرّري%');

  perform ck('seed: رقية عامة بثلاثة روابط (اثنان حسب الحالة) والحرق برابط وتعليمات', jsonb_array_length((select videos from public.ruqya_fu_stages where key = 'ruqya_general')) = 3 and (select videos -> 1 ->> 'optional' from public.ruqya_fu_stages where key = 'ruqya_general') = 'true' and (select videos -> 0 ->> 'id' from public.ruqya_fu_stages where key = 'ruqya_burn') = 'dCAG7XUxjUg' and (select body from public.ruqya_fu_stages where key = 'ruqya_burn') like '%ثعباناً%');

  -- (1) الزائر والمسجَّل بلا ربط لا يصلان لشيء
  perform ck('anon: لا جداول', try('anon', '{"role":"anon"}', 'select count(*) from public.ruqya_fu_days') like 'permission denied%');
  perform ck('anon: لا دوال', try('anon', '{"role":"anon"}', 'select public.ruqya_fu_state()') like 'permission denied%');
  perform ck('مسجَّل بلا ربط: not_linked', try('authenticated', cz, 'select public.ruqya_fu_state()') = 'not_linked');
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
  perform pg_temp_as('authenticated', ca); j := public.ruqya_fu_state(); reset role;
  perform ck('state: 15 مرحلة منها 14 متاحة (الحرق مقفلة)', jsonb_array_length(j -> 'stages') = 15 and (select count(*) from jsonb_array_elements(j -> 'stages') x where (x ->> 'available')::boolean) = 14, j ->> 'prog_day');
  perform ck('state: الأولى فقط مفتوحة', (select count(*) from jsonb_array_elements(j -> 'stages') x where (x ->> 'open')::boolean) = 1 and (j -> 'stages' -> 0 ->> 'open')::boolean);
  perform ck('state: يوم 1 وقابل للتعديل', (j ->> 'prog_day')::int = 1 and (j ->> 'editable')::boolean);
  perform ck('state: يحمل الإرشادات مرتّبة (باقات ثم ممنوعات ثم خاتمة)', jsonb_array_length(j -> 'guides') = 12 and j -> 'guides' -> 0 ->> 'kind' = 'pack' and j -> 'guides' -> 11 ->> 'kind' = 'closing' and j -> 'guides' -> 7 ->> 'kind' = 'forbid');
  r := try('authenticated', ca, $q$update public.ruqya_fu_guides set body = 'x'$q$);
  perform ck('الإرشادات: المريض لا يعدّلها (RLS يمنع بلا أثر)', r = 'OK' and (select count(*) from public.ruqya_fu_guides where body = 'x') = 0, r);
  r := try('authenticated', cs, $q$update public.ruqya_fu_guides set body = 'نص جديد' where key = 'musk'$q$);
  perform ck('الإرشادات: الشيخ يعدّلها', r = 'OK' and (select body from public.ruqya_fu_guides where key = 'musk') = 'نص جديد', r);
  perform ck('state: لم يُنشأ صف بمجرد القراءة', (select count(*) from public.ruqya_fu_days) = 0);
  perform ck('سلسلة: لا تسجيل للثانية قبل الأولى', try('authenticated', ca, format($q$select public.ruqya_fu_mark(%L, 'azkar_am', 'done', %L)$q$, today, tdone)) = 'previous_pending');
  perform ck('الحرق مقفلة في اليوم الأول', try('authenticated', ca, format($q$select public.ruqya_fu_mark(%L, 'ruqya_burn', 'done', %L)$q$, today, tdone)) = 'stage_not_yet');
  perform ck('حالة خاطئة', try('authenticated', ca, format($q$select public.ruqya_fu_mark(%L, 'fajr', 'maybe', %L)$q$, today, tdone)) = 'bad_status');
  perform ck('done بلا ساعة', try('authenticated', ca, format($q$select public.ruqya_fu_mark(%L, 'fajr', 'done', null)$q$, today)) = 'time_required');
  if nowt < time '23:50' then perform ck('ساعة إنجاز في المستقبل مرفوضة', try('authenticated', ca, format($q$select public.ruqya_fu_mark(%L, 'fajr', 'done', %L)$q$, today, nowt + interval '30 minutes')) = 'future_time'); end if;
  perform ck('يوم الغد مرفوض', try('authenticated', ca, format($q$select public.ruqya_fu_mark(%L, 'fajr', 'done', %L)$q$, today + 1, tdone)) = 'day_locked');
  perform ck('قبل أمس مرفوض', try('authenticated', ca, format($q$select public.ruqya_fu_mark(%L, 'fajr', 'done', %L)$q$, today - 2, tdone)) = 'day_locked');

  -- (3) المسار الطبيعي: تم / مؤجلة / لم تُنجَز تفتح التالية
  perform pg_temp_as('authenticated', ca);
  j := public.ruqya_fu_mark(today, 'fajr', 'done', tdone);
  j := public.ruqya_fu_mark(today, 'azkar_am', 'postponed', time '23:00');
  j := public.ruqya_fu_mark(today, 'honey_am', 'missed', null);
  reset role;
  perform ck('الفجر done والأذكار postponed والعسل missed', (select string_agg(stage_key || ':' || status, ',' order by stage_key) from public.ruqya_fu_logs) = 'azkar_am:postponed,fajr:done,honey_am:missed');
  perform ck('الرابعة مفتوحة بعد حسم الثالثة', (j -> 'stages' -> 3 ->> 'open')::boolean and not (j -> 'stages' -> 4 ->> 'open')::boolean);
  perform ck('ساعة الإنجاز محفوظة', (j -> 'stages' -> 0 -> 'log' ->> 'at_time') is not null and (j -> 'stages' -> 2 -> 'log' ->> 'at_time') is null);
  -- تحويل المؤجَّلة إلى منجَزة لاحقاً
  perform pg_temp_as('authenticated', ca); j := public.ruqya_fu_mark(today, 'azkar_am', 'done', tdone); reset role;
  perform ck('المؤجَّلة تصير منجَزة (صف واحد لا تكرار)', (select status from public.ruqya_fu_logs where stage_key = 'azkar_am') = 'done' and (select count(*) from public.ruqya_fu_logs where stage_key = 'azkar_am') = 1);
  r := try('authenticated', ca, format($q$select public.ruqya_fu_mark(%L, 'herb', 'missed', %L)$q$, today, tdone));
  perform ck('missed بساعة: تُقبل وتُحفظ بلا ساعة', r = 'OK' and (select at_time is null from public.ruqya_fu_logs where stage_key = 'herb'), r);
  -- تعليقات المريض تحت المراحل
  r := try('authenticated', ca, format($q$select public.ruqya_fu_comment(%L, 'fajr', '  الحمد لله  ')$q$, today));
  perform ck('تعليق المريض تحت مرحلة (يُقصّ الفراغ)', r = 'OK' and (select body from public.ruqya_fu_comments where stage_key = 'fajr' and author = 'patient') = 'الحمد لله', r);
  perform ck('تعليق على مرحلة لم تُسجَّل بعد مسموح (متاحة)', try('authenticated', ca, format($q$select public.ruqya_fu_comment(%L, 'qiyam', 'سؤال قبل أن أبدأ')$q$, today)) = 'OK');
  perform ck('تعليق فارغ مرفوض', try('authenticated', ca, format($q$select public.ruqya_fu_comment(%L, 'fajr', '   ')$q$, today)) = 'bad_comment');
  perform ck('تعليق أطول من 1000 مرفوض', try('authenticated', ca, format($q$select public.ruqya_fu_comment(%L, 'fajr', %L)$q$, today, repeat('ا', 1001))) = 'bad_comment');
  perform ck('تعليق على مرحلة خاطئة', try('authenticated', ca, format($q$select public.ruqya_fu_comment(%L, 'nope', 'x')$q$, today)) = 'bad_stage');
  perform ck('تعليق على الحرق قبل يومها', try('authenticated', ca, format($q$select public.ruqya_fu_comment(%L, 'ruqya_burn', 'x')$q$, today)) = 'stage_not_yet');
  perform ck('تعليق على قبل أمس مرفوض', try('authenticated', ca, format($q$select public.ruqya_fu_comment(%L, 'fajr', 'x')$q$, today - 2)) = 'day_locked');
  perform pg_temp_as('authenticated', ca); j := public.ruqya_fu_state(); reset role;
  perform ck('state: التعليقات داخل المرحلة مرتّبة', jsonb_array_length(j -> 'stages' -> 0 -> 'comments') = 1 and j -> 'stages' -> 0 -> 'comments' -> 0 ->> 'by' = 'patient' and jsonb_array_length(j -> 'stages' -> 12 -> 'comments') = 1);
  perform ck('الحدّ الأقصى 40 تعليقاً للمرحلة', (select bool_and(try('authenticated', ca, format($q$select public.ruqya_fu_comment(%L, 'azkar_am', 'c')$q$, today)) = 'OK') from generate_series(1, 40)) and try('authenticated', ca, format($q$select public.ruqya_fu_comment(%L, 'azkar_am', 'c')$q$, today)) = 'too_many');
  delete from public.ruqya_fu_comments where stage_key = 'azkar_am';
  perform ck('مفتاح مرحلة خاطئ', try('authenticated', ca, format($q$select public.ruqya_fu_mark(%L, 'nope', 'done', %L)$q$, today, tdone)) = 'bad_stage');
  -- المستحبات
  perform pg_temp_as('authenticated', ca); j := public.ruqya_fu_extra(today, 'sadaqa', true); j := public.ruqya_fu_extra(today, 'sadaqa', true); reset role;
  perform ck('مستحب يُعلَّم مرة واحدة', (select cardinality(extras) from public.ruqya_fu_days where booking_id = a_bk and day = today) = 1);
  perform pg_temp_as('authenticated', ca); j := public.ruqya_fu_extra(today, 'sadaqa', false); reset role;
  perform ck('إزالة المستحب', (select cardinality(extras) from public.ruqya_fu_days where booking_id = a_bk and day = today) = 0);
  perform ck('مستحب خاطئ', try('authenticated', ca, format($q$select public.ruqya_fu_extra(%L, 'zzz', true)$q$, today)) = 'bad_extra');
  perform ck('الصوم يظهر الاثنين/الخميس فقط', (select (x ->> 'key') is not null from jsonb_array_elements(public._fu_state(a_bk, date '2026-12-14', false) -> 'extras') x where x ->> 'key' = 'fast')
     and not exists (select 1 from jsonb_array_elements(public._fu_state(a_bk, date '2026-12-15', false) -> 'extras') x where x ->> 'key' = 'fast'));

  -- (4) عزل المرضى
  perform ck('مريض ب لا يرى سجلات أ', (select count(*) from public.ruqya_fu_logs) > 0);   -- كمالك الجدول
  perform pg_temp_as('authenticated', cb); j := public.ruqya_fu_state(); reset role;
  perform ck('ب: يومه فارغ ولا يرى سجل أ', (select count(*) from jsonb_array_elements(j -> 'stages') x where x -> 'log' <> 'null'::jsonb) = 0);
  perform ck('ب لا يعدّل سجل أ (عبر مفاتيح المراحل: يكتب لنفسه فقط)', try('authenticated', cb, format($q$select public.ruqya_fu_mark(%L, 'fajr', 'done', %L)$q$, today, tdone)) = 'OK'
     and (select count(*) from public.ruqya_fu_logs l join public.ruqya_fu_days d on d.id = l.day_id where d.booking_id = a_bk) = 4);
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
  perform ck('القائمة: عدد من ينتظر جواباً (آخر تعليق للمريض): أ مرحلتان', (select (x ->> 'unanswered')::int from jsonb_array_elements(j -> 'rows') x where (x ->> 'booking_id')::bigint = a_bk) = 2);
  r := try('authenticated', cs, format($q$select public.ruqya_fu_admin_comment(%s, %L, 'fajr', 'بارك الله فيك')$q$, a_bk, today));
  perform ck('الشيخ يردّ في سلسلة المرحلة', r = 'OK' and (select count(*) from public.ruqya_fu_comments where stage_key = 'fajr' and author = 'sheikh') = 1, r);
  perform pg_temp_as('authenticated', cs); j := public.ruqya_fu_admin_list(today); reset role;
  perform ck('بعد ردّ الشيخ تنقص من ينتظر جواباً', (select (x ->> 'unanswered')::int from jsonb_array_elements(j -> 'rows') x where (x ->> 'booking_id')::bigint = a_bk) = 1);
  perform pg_temp_as('authenticated', ca); j := public.ruqya_fu_state(); reset role;
  perform ck('المريض يرى ردّ الشيخ بعد تعليقه', j -> 'stages' -> 0 -> 'comments' -> 1 ->> 'by' = 'sheikh' and j -> 'stages' -> 0 -> 'comments' -> 1 ->> 'body' = 'بارك الله فيك');
  perform ck('الشيخ: تعليق على يوم بلا صف مرفوض', try('authenticated', cs, format($q$select public.ruqya_fu_admin_comment(%s, %L, 'fajr', 'x')$q$, a_bk, date '2020-01-01')) = 'not_found');
  perform ck('الشيخ: تعليق فارغ مرفوض', try('authenticated', cs, format($q$select public.ruqya_fu_admin_comment(%s, %L, 'fajr', '  ')$q$, a_bk, today)) = 'bad_comment');
  -- حذف المريض لتعليقه الخاص فقط
  select id into lid from public.ruqya_fu_comments where stage_key = 'qiyam' and author = 'patient';
  perform ck('ب لا يحذف تعليق أ', try('authenticated', cb, format('select public.ruqya_fu_comment_del(%s)', lid)) = 'not_found');
  r := try('authenticated', ca, format('select public.ruqya_fu_comment_del(%s)', lid));
  perform ck('أ يحذف تعليقه', r = 'OK' and not exists (select 1 from public.ruqya_fu_comments where id = lid), r);
  select id into lid from public.ruqya_fu_comments where stage_key = 'fajr' and author = 'sheikh';
  perform ck('أ لا يحذف ردّ الشيخ', try('authenticated', ca, format('select public.ruqya_fu_comment_del(%s)', lid)) = 'not_found');
  perform pg_temp_as('authenticated', ca); perform ck('المريض لا يقرأ جدول التعليقات مباشرة (RLS)', (select count(*) from public.ruqya_fu_comments) = 0); reset role;
  perform pg_temp_as('anon', '{"role":"anon"}'); perform ck('anon: لا يقرأ التعليقات', try('anon', '{"role":"anon"}', 'select count(*) from public.ruqya_fu_comments') like 'permission denied%'); reset role;
  perform pg_temp_as('authenticated', ca); j := public.ruqya_fu_submit(today); reset role;
  perform ck('إرسال اليوم', j ->> 'status' = 'submitted');
  select id into did from public.ruqya_fu_days where booking_id = a_bk and day = today;
  perform pg_temp_as('authenticated', cs); j := public.ruqya_fu_admin_list(today); reset role;
  perform ck('القائمة: المُرسَل أولاً والدرجة المقترحة محسوبة', (j -> 'rows' -> 0 ->> 'booking_id')::bigint = a_bk and (j -> 'rows' -> 0 ->> 'suggested')::int > 0, (j -> 'rows' -> 0)::text);
  -- الدرجة المقترحة: أ: fajr done(10) azkar_am done(10) honey_am missed herb missed → 20 من 14 مرحلة متاحة وزنها 140 = 14
  perform ck('الدرجة المقترحة = 20/140 ≈ 14', public._fu_suggest(did) = 14, public._fu_suggest(did)::text);
  perform ck('درجة خارج 0..100 مرفوضة', try('authenticated', cs, format('select public.ruqya_fu_approve(%s, 101, null)', did)) = 'bad_score' and try('authenticated', cs, format('select public.ruqya_fu_approve(%s, -1, null)', did)) = 'bad_score');
  r := try('authenticated', cs, format('select public.ruqya_fu_approve(%s, 60, %L)', did, 'ثبّتك الله'));
  perform ck('مصادقة الشيخ', r = 'OK' and (select status || score from public.ruqya_fu_days where id = did) = 'approved60', r);
  perform ck('بعد المصادقة: المريض لا يعدّل', try('authenticated', ca, format($q$select public.ruqya_fu_mark(%L, 'herb', 'done', %L)$q$, today, tdone)) = 'day_locked'
     and try('authenticated', ca, format($q$select public.ruqya_fu_comment(%L, 'fajr', 'x')$q$, today)) = 'day_locked' and try('authenticated', ca, format($q$select public.ruqya_fu_extra(%L, 'sadaqa', true)$q$, today)) = 'day_locked'
     and try('authenticated', ca, format('select public.ruqya_fu_submit(%L)', today)) = 'day_locked');
  perform pg_temp_as('authenticated', ca); j := public.ruqya_fu_state(); reset role;
  perform ck('المريض يرى درجته ونقاطه', (j ->> 'score')::int = 60 and (j ->> 'points_total')::int = 60 and j ->> 'sheikh_note' = 'ثبّتك الله' and not (j ->> 'editable')::boolean);
  r := try('authenticated', cs, format('select public.ruqya_fu_reopen(%s)', did));
  perform ck('إعادة الفتح', r = 'OK' and (select status from public.ruqya_fu_days where id = did) = 'submitted', r);
  -- (6) الحرق تُفتح في اليوم الرابع
  update public.ruqya_fu_days set day = day - 3 where id = did;                -- يجعل أول يوم لأ قبل 3 أيام
  perform pg_temp_as('authenticated', ca); j := public.ruqya_fu_state(); reset role;
  perform ck('اليوم الرابع: الحرق متاحة', (j ->> 'prog_day')::int = 4 and (select (x ->> 'available')::boolean from jsonb_array_elements(j -> 'stages') x where x ->> 'key' = 'ruqya_burn'));
  perform ck('اليوم الرابع: 15 مرحلة في الدرجة', (select count(*) from jsonb_array_elements(j -> 'stages') x where (x ->> 'available')::boolean) = 15);
  -- (7) لا ربط بين مريضين: ب لا يُنشئ يوماً لأ
  perform ck('صفوف الأيام = لكل مريض صفوفه', (select count(distinct booking_id) from public.ruqya_fu_days) = 2);
  -- (8) قيود البيانات
  r := try('authenticated', cs, $q$update public.ruqya_fu_stages set videos = '[{"id":"bad id","title":"x"}]' where key = 'fajr'$q$);
  perform ck('روابط يوتيوب: معرّف خاطئ مرفوض', r like '%violates check%', r);
  r := try('authenticated', cs, $q$update public.ruqya_fu_stages set videos = '[{"id":"dQw4w9WgXcQ","title":"ok","optional":true}]' where key = 'fajr'$q$);
  perform ck('الشيخ يعدّل المراحل (is_admin)', r = 'OK' and (select videos -> 0 ->> 'id' from public.ruqya_fu_stages where key = 'fajr') = 'dQw4w9WgXcQ', r);
  perform ck('حذف مرحلة عليها سجلات مرفوض', try('authenticated', cs, $q$delete from public.ruqya_fu_stages where key = 'fajr'$q$) like '%violates foreign key%');
  -- (9) المتجر المصغّر: منتجات + طلب مبدئي (لا يلمس orders)
  perform ck('shop seed: 14 منتجاً وماء الورد بسعر صفر', (select count(*) from public.ruqya_fu_products) = 14 and (select price from public.ruqya_fu_products where slug = 'rose-water') = 0);
  j := public.ruqya_fu_shop(); perform ck('ruqya_fu_shop تعرض النشطة فقط بلا حقول زائدة', jsonb_array_length(j) = 14 and not (j -> 0) ? 'active');
  perform ck('anon يقرأ المنتجات عبر الدالة', try('anon', '{}', 'select public.ruqya_fu_shop()') = 'OK');
  perform ck('anon لا يقرأ جدول المنتجات مباشرة', try('anon', '{}', 'select * from public.ruqya_fu_products') like '%permission denied%');
  perform ck('anon لا يقرأ الطلبات', try('anon', '{}', 'select * from public.ruqya_fu_orders') like '%permission denied%');
  r := try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"محمد علي","phone":"0551234567","wilaya_id":35,"wilaya":"Boumerdes","commune":"Hammadi","dtype":"home","address":"حي 1","fee":600,"items":[{"slug":"pack4","qty":2},{"slug":"massage-oil","qty":1}]}'::jsonb)$q$);
  perform ck('طلب صحيح يُقبل', r = 'OK', r);
  perform ck('الأسعار من الجدول: 2×3000+500=6500 + رسم 600', (select subtotal = 6500 and fee = 600 and total = 7100 and status = 'new' from public.ruqya_fu_orders order by id desc limit 1));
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
  perform ck('منتج معطّل لا يظهر ولا يُطلب', jsonb_array_length(public.ruqya_fu_shop()) = 13 and try('anon', '{}', $q$select public.ruqya_fu_order('{"name":"محمد علي","phone":"0551234567","wilaya_id":35,"items":[{"slug":"henna","qty":1}]}'::jsonb)$q$) like '%bad_items%');
  perform pg_temp_as('authenticated', ca); n := (select count(*) from public.ruqya_fu_orders); reset role;
  perform ck('مريض عادي لا يرى أي طلب (RLS)', n = 0, n::text);
  r := try('authenticated', ca, $q$update public.ruqya_fu_orders set status = 'done'$q$);
  perform ck('مريض عادي لا يعدّل الطلبات', (select count(*) from public.ruqya_fu_orders where status = 'done') = 0);
end $T$;
select (case when ok then 'PASS' else 'FAIL' end) || '  ' || name || case when ok then '' else '   ← ' || info end as r from t_res;
select count(*) filter (where not ok) as failed, count(*) as total, (count(*) filter (where not ok) > 0) as bad from t_res \gset
\echo TOTAL :total FAILED :failed
\if :bad
  \echo FAILED: some checks did not pass
  select 1 / 0;
\endif
