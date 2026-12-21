-- ═══════════════════════════════════════════════════════════════════════════
-- متابعة الحالة (برنامج المريض اليومي من الفجر إلى قيام الليل) — صفحة /ruqya-followup/?c=<الرمز>   (v2)
-- لا تسجيل دخول للمريض: كل طلب باقة (pack4 أو pack13) ينشئ «حالة» برمز عشوائي طويل = رابط خاص بالمريض.
-- الشيخ (is_admin) يتفاعل من الرابط نفسه بجلسة لوحة التحكم. المريض لا يصل إلى الجداول مباشرة (RLS + revoke)؛
-- كل شيء عبر دوال security definer مقيَّدة بالرمز. قراءة جدول orders فقط (SELECT) داخل ruqya_fu_sync، ولا كتابة عليه.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1) مراحل البرنامج (واحد لكل المرضى حالياً؛ يعدّله المدير فقط) ----------------
create or replace function public._fu_videos_ok(v jsonb) returns boolean language sql immutable as $$
  select jsonb_typeof(v) = 'array' and jsonb_array_length(v) <= 6 and not exists (
    select 1 from jsonb_array_elements(v) e
    where jsonb_typeof(e) <> 'object' or coalesce(e ->> 'id', '') !~ '^[A-Za-z0-9_-]{11}$' or char_length(coalesce(e ->> 'title', '')) > 120
       or (e ? 'optional' and jsonb_typeof(e -> 'optional') <> 'boolean'));
$$;

create table if not exists public.ruqya_fu_stages (
  key text primary key check (key ~ '^[a-z0-9_-]{2,40}$'),
  pos int not null unique check (pos between 1 and 99),
  title text not null check (char_length(title) between 2 and 120),
  grp text not null default '' check (char_length(grp) <= 60),              -- الفترة: «بعد الفجر» «بعد العصر»… (تجمع المراحل في الواجهة)
  from_day int not null default 1 check (from_day between 1 and 365),       -- تظهر المرحلة من اليوم رقم N من استعمال المريض للبرنامج (رقية الحرق: 4)
  from_time time, to_time time,                                            -- نافذة الوقت الإرشادية (اختيارية)
  body text not null default '' check (char_length(body) <= 4000),         -- ما يفعله المريض في هذه المرحلة
  videos jsonb not null default '[]'::jsonb check (public._fu_videos_ok(videos)),   -- [{"id":"<11 حرفاً>","title":"..."}] روابط الرقية على يوتيوب
  weight int not null default 10 check (weight between 0 and 100),         -- وزنها في درجة اليوم
  active boolean not null default true
);
-- مفتاح المرحلة التي تفتح هذه المرحلة (بدل «السابقة في الترتيب»): الاستماع للرقيات يُفتح بعد الدهن بالزيت ويبقى مفتوحاً، وترتيبه يبقى بعد سورة البقرة
alter table public.ruqya_fu_stages add column if not exists unlock_after text;
-- مرحلة «يوماً بعد يوم»: every_days = 2 تظهر في أيام البرنامج from_day و from_day+2 و+4… وتغيب في الأيام بينها (لا تدخل السلسلة ولا الدرجة)
alter table public.ruqya_fu_stages add column if not exists every_days int not null default 1;
alter table public.ruqya_fu_stages drop constraint if exists ruqya_fu_stages_every_days_check;
alter table public.ruqya_fu_stages add constraint ruqya_fu_stages_every_days_check check (every_days between 1 and 30);
-- هل المرحلة مطلوبة في يوم البرنامج رقم pd؟ (حان يومها، وليست في يوم راحتها)
create or replace function public._fu_stage_on(p_from int, p_every int, p_pd int) returns boolean language sql immutable as $$
  select p_from <= p_pd and (coalesce(p_every, 1) <= 1 or (p_pd - p_from) % p_every = 0)
$$;

-- المستحبات (اختيارية): weekdays = أيام ظهورها (1=الاثنين … 7=الأحد بحسب ISO)، null = كل يوم
create table if not exists public.ruqya_fu_extras (
  key text primary key check (key ~ '^[a-z0-9_-]{2,40}$'),
  pos int not null unique check (pos between 1 and 99),
  title text not null check (char_length(title) between 2 and 120),
  body text not null default '' check (char_length(body) <= 1000),
  weekdays int[] check (weekdays is null or weekdays <@ array[1,2,3,4,5,6,7]),
  active boolean not null default true
);
alter table public.ruqya_fu_extras enable row level security;
revoke all on public.ruqya_fu_extras from anon, authenticated;
grant select, insert, update, delete on public.ruqya_fu_extras to authenticated;
drop policy if exists "admin fu extras" on public.ruqya_fu_extras;
create policy "admin fu extras" on public.ruqya_fu_extras for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- نصوص الصفحة (عناوين وأوصاف وأزرار) التي يعدّلها الشيخ؛ ما لا يوجد هنا تعرضه الصفحة بنصّها الافتراضي
create table if not exists public.ruqya_fu_texts (
  key text primary key check (key ~ '^[a-z0-9_]{1,40}$'),
  value text not null check (char_length(value) <= 2000)
);
alter table public.ruqya_fu_texts enable row level security;
revoke all on public.ruqya_fu_texts from anon, authenticated;
grant select, insert, update, delete on public.ruqya_fu_texts to authenticated;
drop policy if exists "admin fu texts" on public.ruqya_fu_texts;
create policy "admin fu texts" on public.ruqya_fu_texts for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- قراءة عامة لنصوص الصفحة (تظهر قبل تسجيل الدخول): محتوى عرض لا بيانات مرضى
create or replace function public.ruqya_fu_texts() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from public.ruqya_fu_texts
$$;
revoke all on function public.ruqya_fu_texts() from public;
grant execute on function public.ruqya_fu_texts() to anon, authenticated;

-- الإرشادات تحت البرنامج: kind = pack (طريقة استعمال الباقات) | forbid (ممنوعات) | closing (خاتمة)؛ نصوص ثابتة يحرّرها الشيخ
create table if not exists public.ruqya_fu_guides (
  key text primary key,
  pos int not null unique,
  kind text not null check (kind in ('pack', 'forbid', 'closing')),
  title text not null check (length(title) between 1 and 120),
  body text not null default '' check (length(body) <= 2000),
  active boolean not null default true
);
-- باقة الإرشاد: sihr = السحر والعين (باقة الأدوية الأربعة) · jinn = الجن العاشق · tashweeh = تشويه الجمال · other = عام للباقة الكاملة فقط؛ فارغة = تظهر للجميع. مريض «الأدوية الأربعة» لا يرى إلا sihr
alter table public.ruqya_fu_guides add column if not exists grp text check (grp in ('sihr', 'jinn', 'tashweeh', 'other'));
alter table public.ruqya_fu_guides enable row level security;
revoke all on public.ruqya_fu_guides from anon, authenticated;
grant select, insert, update, delete on public.ruqya_fu_guides to authenticated;
drop policy if exists "admin fu guides" on public.ruqya_fu_guides;
create policy "admin fu guides" on public.ruqya_fu_guides for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 1ب) حالات المتابعة: واحدة لكل طلب باقة. token = رابط المريض الخاص (244 بتاً عشوائياً؛ لا يُخمَّن)
create table if not exists public.ruqya_fu_cases (
  id bigint generated always as identity primary key,
  order_id text not null unique,                                            -- orders.id (بلا مفتاح أجنبي: لا ارتباط بجدول المتجر)
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  name text not null check (char_length(name) between 1 and 120),
  phone text not null default '' check (char_length(phone) <= 20),
  pack text not null check (pack in ('pack4', 'pack13')),
  order_at timestamptz,
  created_at timestamptz not null default now(),
  active boolean not null default true                                      -- يُعطَّل برابطه حين يُلغى الطلب
);
alter table public.ruqya_fu_cases enable row level security;
revoke all on public.ruqya_fu_cases from anon, authenticated;
grant select, update on public.ruqya_fu_cases to authenticated;
drop policy if exists "admin fu cases" on public.ruqya_fu_cases;
create policy "admin fu cases" on public.ruqya_fu_cases for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 2) يوم المريض + سجل كل مرحلة ---------------------------------------------
create table if not exists public.ruqya_fu_days (
  id bigint generated always as identity primary key,
  case_id bigint not null references public.ruqya_fu_cases(id) on delete cascade,
  day date not null,
  status text not null default 'open' check (status in ('open', 'submitted', 'approved')),
  submitted_at timestamptz,
  score int check (score between 0 and 100),
  sheikh_note text not null default '' check (char_length(sheikh_note) <= 1000),
  extras text[] not null default '{}',                                       -- مفاتيح المستحبات التي علّمها المريض في هذا اليوم
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (case_id, day)
);
create table if not exists public.ruqya_fu_logs (
  id bigint generated always as identity primary key,
  day_id bigint not null references public.ruqya_fu_days(id) on delete cascade,
  stage_key text not null references public.ruqya_fu_stages(key) on update cascade on delete restrict,
  status text not null check (status in ('done', 'missed', 'postponed')),
  at_time time,                                                            -- done: ساعة الإنجاز الفعلية · postponed: الساعة التي سيؤدّيها فيها
  updated_at timestamptz not null default now(),
  unique (day_id, stage_key),
  check ((status = 'missed' and at_time is null) or (status <> 'missed' and at_time is not null))
);
create index if not exists ruqya_fu_days_day_idx on public.ruqya_fu_days (day);

-- سلسلة تعليقات تحت كل مرحلة: المريض والشيخ يتبادلان الرسائل (تحل محل ملاحظة واحدة وجواب واحد)
create table if not exists public.ruqya_fu_comments (
  id bigint generated always as identity primary key,
  day_id bigint not null references public.ruqya_fu_days(id) on delete cascade,
  stage_key text not null references public.ruqya_fu_stages(key) on update cascade on delete restrict,
  author text not null check (author in ('patient', 'sheikh')),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists ruqya_fu_comments_idx on public.ruqya_fu_comments (day_id, stage_key, created_at);
alter table public.ruqya_fu_comments enable row level security;
revoke all on public.ruqya_fu_comments from anon, authenticated;
grant select on public.ruqya_fu_comments to authenticated;
drop policy if exists "admin fu comments" on public.ruqya_fu_comments;
create policy "admin fu comments" on public.ruqya_fu_comments for select to authenticated using (public.is_admin());

alter table public.ruqya_fu_stages enable row level security;
alter table public.ruqya_fu_days enable row level security;
alter table public.ruqya_fu_logs enable row level security;
revoke all on public.ruqya_fu_stages, public.ruqya_fu_days, public.ruqya_fu_logs from anon, authenticated;
grant select, insert, update, delete on public.ruqya_fu_stages to authenticated;      -- المدير فقط عبر السياسة
grant select on public.ruqya_fu_days, public.ruqya_fu_logs to authenticated;
drop policy if exists "admin fu stages" on public.ruqya_fu_stages;
create policy "admin fu stages" on public.ruqya_fu_stages for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin fu days" on public.ruqya_fu_days;
create policy "admin fu days" on public.ruqya_fu_days for select to authenticated using (public.is_admin());
drop policy if exists "admin fu logs" on public.ruqya_fu_logs;
create policy "admin fu logs" on public.ruqya_fu_logs for select to authenticated using (public.is_admin());

-- 3) مساعدات داخلية (لا تُمنح لأحد) -----------------------------------------
create or replace function public._fu_today() returns date language sql stable as $$ select (now() at time zone 'Africa/Algiers')::date $$;
create or replace function public._fu_now_time() returns time language sql stable as $$ select (now() at time zone 'Africa/Algiers')::time $$;

-- رقم يوم المريض في البرنامج = أيام منذ أول يوم سجّله (اليوم الأول = 1)
create or replace function public._fu_progday(p_case bigint, p_day date) returns int language sql stable security definer set search_path = public as $$
  select greatest(1, p_day - coalesce((select min(day) from public.ruqya_fu_days where case_id = p_case), p_day) + 1)
$$;

-- حالة الرمز (الرابط الخاص) أو خطأ not_found؛ الرمز غير الصحيح لا يكشف شيئاً
create or replace function public._fu_case(p_token text) returns bigint language plpgsql stable security definer set search_path = public as $$
declare v bigint;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'not_found'; end if;
  select id into v from public.ruqya_fu_cases where token = p_token and active;
  if v is null then raise exception 'not_found'; end if;
  return v;
end $$;

-- 1ج) رابط مختصر للمريض: «رقم الهاتف-رمز قصير» (مثل 0550123456-k7m2xq) بدل الرمز الطويل. الرقم وحده لا يكفي (يُخمَّن): الرمز القصير سرّي (6 خانات من 31 = نحو 30 بتاً)
--     والمحاولات الخاطئة محدودة لكل رقم (8 في الساعة ثم حجب ساعة). الرمز الطويل القديم يبقى يعمل كما هو. الصفحة تستدعي ruqya_fu_resolve لتحويل المختصر إلى الرمز الطويل ثم تكمل بدوالها المعتادة.
alter table public.ruqya_fu_cases add column if not exists code text;
create or replace function public._fu_gen_code() returns text language plpgsql volatile set search_path = public as $$
declare a constant text := 'abcdefghjkmnpqrstuvwxyz23456789'; b bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex'); r text := ''; i int;      -- بلا 0/1/i/l/o لتفادي الالتباس
begin for i in 0..5 loop r := r || substr(a, 1 + (get_byte(b, i) % 31), 1); end loop; return r; end $$;
update public.ruqya_fu_cases set code = public._fu_gen_code() where code is null;
alter table public.ruqya_fu_cases alter column code set default public._fu_gen_code();
alter table public.ruqya_fu_cases alter column code set not null;
-- رقم الهاتف بصيغة موحَّدة (0XXXXXXXXX): يقبل +213… و213… و9 أرقام بلا صفر
create or replace function public._fu_norm_phone(p text) returns text language sql immutable as $$
  select case when d ~ '^213[567][0-9]{8}$' then '0' || substr(d, 4) when d ~ '^[567][0-9]{8}$' then '0' || d else d end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x $$;
create table if not exists public.ruqya_fu_throttle (
  phone text primary key, fails int not null default 0, since timestamptz not null default now(), blocked_until timestamptz);
alter table public.ruqya_fu_throttle enable row level security;
revoke all on public.ruqya_fu_throttle from anon, authenticated;
-- يحوّل «رقم-رمز» إلى الرمز الطويل (أو null: خطأ/معطَّل/محجوب بلا تفريق بينها، فلا يُكشف وجود الرقم). يعيد null ولا يرمي استثناءً كي تُحفظ عدّادات الفشل.
create or replace function public.ruqya_fu_resolve(p_ref text) returns text
language plpgsql security definer set search_path = public as $$
declare m text[] := regexp_match(lower(btrim(coalesce(p_ref, ''))), '^([0-9]{9,12})-([a-z0-9]{6})$'); ph text; v public.ruqya_fu_cases; th public.ruqya_fu_throttle;
begin
  if m is null then return null; end if;
  ph := public._fu_norm_phone(m[1]);
  if random() < 0.02 then delete from public.ruqya_fu_throttle where since < now() - interval '1 day' and (blocked_until is null or blocked_until < now()); end if;
  select * into th from public.ruqya_fu_throttle where phone = ph;
  if found and th.blocked_until is not null and th.blocked_until > now() then return null; end if;
  select * into v from public.ruqya_fu_cases c where public._fu_norm_phone(c.phone) = ph and c.code = m[2] and c.active order by c.id limit 1;
  if found then delete from public.ruqya_fu_throttle where phone = ph; return v.token; end if;
  insert into public.ruqya_fu_throttle as t (phone, fails, since) values (ph, 1, now())
    on conflict (phone) do update set fails = case when t.since < now() - interval '1 hour' then 1 else t.fails + 1 end,
      since = case when t.since < now() - interval '1 hour' then now() else t.since end,
      blocked_until = case when (case when t.since < now() - interval '1 hour' then 1 else t.fails + 1 end) >= 8 then now() + interval '1 hour' else null end;
  return null;
end $$;
revoke all on function public.ruqya_fu_resolve(text) from public;
grant execute on function public.ruqya_fu_resolve(text) to anon, authenticated;

-- درجة مقترحة = مجموع أوزان المنجَز + نصف وزن المؤجَّل، من مجموع أوزان المراحل (المصادقة النهائية للشيخ)
create or replace function public._fu_suggest(p_day_id bigint) returns int language sql stable security definer set search_path = public as $$
  select coalesce(round(100.0 * sum(case l.status when 'done' then s.weight when 'postponed' then s.weight * 0.5 else 0 end) / nullif(sum(s.weight), 0))::int, 0)
  from public.ruqya_fu_days d
  join public.ruqya_fu_stages s on s.active and public._fu_stage_on(s.from_day, s.every_days, public._fu_progday(d.case_id, d.day))        -- المراحل التي لم يحن يومها لا تدخل في الدرجة
  left join public.ruqya_fu_logs l on l.stage_key = s.key and l.day_id = d.id
  where d.id = p_day_id
$$;

-- حالة يوم لمريض: المراحل مرتبةً مع سجل كل منها، والمفتوح منها (سلسلة: لا تفتح مرحلة قبل أن تُحسم التي تسبقها)
create or replace function public._fu_state(p_case bigint, p_day date, p_admin boolean) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare gd jsonb; d public.ruqya_fu_days; ex jsonb; prev_done boolean := true; st jsonb := '[]'::jsonb; r record; l public.ruqya_fu_logs; op boolean; hist jsonb; tot int; pd int := public._fu_progday(p_case, p_day); av boolean; v_pack text; gate boolean;
begin
  select pack into v_pack from public.ruqya_fu_cases where id = p_case;
  select * into d from public.ruqya_fu_days where case_id = p_case and day = p_day;
  for r in select * from public.ruqya_fu_stages where active order by pos loop
    if r.every_days > 1 and r.from_day <= pd and not public._fu_stage_on(r.from_day, r.every_days, pd) then continue; end if;      -- يوم راحة هذه المرحلة (يوماً بعد يوم): لا تظهر ولا تدخل السلسلة
    l := null; if d.id is not null then select * into l from public.ruqya_fu_logs where day_id = d.id and stage_key = r.key; end if;
    av := r.from_day <= pd;                                                 -- مرحلة لم يحن يومها (مثل رقية الحرق بعد 3 أيام): تظهر مقفلة ولا تدخل في السلسلة
    if r.unlock_after is not null then                                      -- بوابة خاصة: تُفتح بتسجيل مرحلة بعينها (مثل الدهن بالزيت) لا بالسابقة في الترتيب
      gate := d.id is not null and exists (select 1 from public.ruqya_fu_logs g where g.day_id = d.id and g.stage_key = r.unlock_after);
    else gate := prev_done; end if;
    op := av and (gate or l.id is not null);                                -- مفتوحة إن حُسمت السابقة (منجزة/لم تُنجَز/مؤجَّلة) أو سُجِّلت هي
    st := st || jsonb_build_array(jsonb_build_object('key', r.key, 'pos', r.pos, 'title', r.title, 'grp', r.grp, 'from', r.from_time, 'to', r.to_time, 'body', r.body,
      'videos', r.videos, 'weight', r.weight, 'open', op, 'available', av, 'from_day', r.from_day,
      'log', case when l.id is null then null else jsonb_build_object('id', l.id, 'status', l.status, 'at_time', l.at_time) end,
      'comments', case when d.id is null then '[]'::jsonb else (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'by', c.author, 'body', c.body, 'at', c.created_at) order by c.created_at, c.id), '[]'::jsonb) from public.ruqya_fu_comments c where c.day_id = d.id and c.stage_key = r.key) end));
    if av then prev_done := (l.id is not null) and (r.unlock_after is null or prev_done); end if;   -- ما بعد مرحلة ببوابة خاصة ينتظر حسمها وحسم ما قبلها في الترتيب
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('key', e.key, 'title', e.title, 'body', e.body, 'on', coalesce(e.key = any (d.extras), false)) order by e.pos), '[]'::jsonb)
    into ex from public.ruqya_fu_extras e where e.active and (e.weekdays is null or extract(isodow from p_day)::int = any (e.weekdays));
  select coalesce(jsonb_agg(jsonb_build_object('key', g.key, 'kind', g.kind, 'grp', g.grp, 'title', g.title, 'body', g.body) order by g.pos), '[]'::jsonb) into gd from public.ruqya_fu_guides g
    where g.active and (g.kind <> 'pack' or g.grp is null or g.grp = 'sihr' or v_pack = 'pack13');
  select coalesce(jsonb_agg(jsonb_build_object('day', x.day, 'status', x.status, 'score', x.score) order by x.day desc), '[]'::jsonb)
    into hist from (select day, status, score from public.ruqya_fu_days where case_id = p_case and day < p_day order by day desc limit 14) x;
  select coalesce(sum(score), 0) into tot from public.ruqya_fu_days where case_id = p_case and status = 'approved';
  return jsonb_build_object('today', public._fu_today(), 'day', p_day, 'stages', st, 'extras', ex, 'guides', gd, 'history', hist, 'points_total', tot,
    'status', coalesce(d.status, 'open'), 'prog_day', pd, 'day_id', d.id, 'score', d.score, 'sheikh_note', coalesce(d.sheikh_note, ''), 'approved_at', d.approved_at,
    'suggested', case when d.id is null then 0 else public._fu_suggest(d.id) end,
    'editable', (p_day between public._fu_today() - 1 and public._fu_today()) and coalesce(d.status, 'open') <> 'approved');
end $$;

-- الدوال الداخلية لا يستدعيها أحد مباشرة (تُستدعى من دوال security definer فقط)
revoke all on function public._fu_state(bigint, date, boolean), public._fu_suggest(bigint), public._fu_case(text), public._fu_progday(bigint, date) from public, anon, authenticated;

-- 4) دوال المريض ---------------------------------------------------------------
-- حالة اليوم (الافتراضي اليوم). لا تُنشئ صفاً لأيام ماضية لم تبدأ.
create or replace function public.ruqya_fu_state(p_token text, p_day date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bigint := public._fu_case(p_token); d date := coalesce(p_day, public._fu_today());
begin
  if d > public._fu_today() or d < public._fu_today() - 60 then raise exception 'bad_day'; end if;
  return public._fu_state(b, d, false);
end $$;
revoke all on function public.ruqya_fu_state(text, date) from public;
grant execute on function public.ruqya_fu_state(text, date) to anon, authenticated;

-- تسجيل مرحلة: تم / لم تُنجَز / مؤجَّلة + ساعة الإنجاز (أو الساعة الجديدة للمؤجَّلة) + ملاحظة. يُسمح باليوم والأمس ما لم يُصادَق عليه.
create or replace function public.ruqya_fu_mark(p_token text, p_day date, p_stage text, p_status text, p_time time default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bigint := public._fu_case(p_token); d public.ruqya_fu_days; s public.ruqya_fu_stages; prev public.ruqya_fu_stages; ex public.ruqya_fu_logs;
begin
  perform public._rl_hit('ruqya_fu', 240, interval '10 minutes');
  if p_status not in ('done', 'missed', 'postponed') then raise exception 'bad_status'; end if;
  if p_day is null or p_day > public._fu_today() or p_day < public._fu_today() - 1 then raise exception 'day_locked'; end if;
  select * into s from public.ruqya_fu_stages where key = p_stage and active;
  if not found then raise exception 'bad_stage'; end if;
  if not public._fu_stage_on(s.from_day, s.every_days, public._fu_progday(b, p_day)) then raise exception 'stage_not_yet'; end if;
  if p_status = 'missed' then p_time := null; elsif p_time is null then raise exception 'time_required'; end if;
  if p_status = 'done' and p_day = public._fu_today() and extract(epoch from p_time) - extract(epoch from public._fu_now_time()) > 300 then raise exception 'future_time'; end if;
  insert into public.ruqya_fu_days (case_id, day) values (b, p_day) on conflict (case_id, day) do nothing;
  select * into d from public.ruqya_fu_days where case_id = b and day = p_day for update;
  if d.status = 'approved' then raise exception 'day_locked'; end if;
  select * into ex from public.ruqya_fu_logs where day_id = d.id and stage_key = s.key;
  if ex.id is null then                                                       -- السلسلة: لا تُسجَّل مرحلة قبل حسم التي تسبقها
    if s.unlock_after is not null then                                        -- بوابة خاصة (الاستماع للرقيات): يكفي تسجيل المرحلة التي تفتحها
      if not exists (select 1 from public.ruqya_fu_logs where day_id = d.id and stage_key = s.unlock_after) then raise exception 'previous_pending'; end if;
    elsif exists (select 1 from public.ruqya_fu_stages pr where pr.active and pr.pos < s.pos and public._fu_stage_on(pr.from_day, pr.every_days, public._fu_progday(b, p_day))
                    and not exists (select 1 from public.ruqya_fu_logs lg where lg.day_id = d.id and lg.stage_key = pr.key)) then raise exception 'previous_pending'; end if;
  end if;
  insert into public.ruqya_fu_logs (day_id, stage_key, status, at_time) values (d.id, s.key, p_status, p_time)
    on conflict (day_id, stage_key) do update set status = excluded.status, at_time = excluded.at_time, updated_at = now();
  return public._fu_state(b, p_day, false);
end $$;
revoke all on function public.ruqya_fu_mark(text, date, text, text, time) from public;
grant execute on function public.ruqya_fu_mark(text, date, text, text, time) to anon, authenticated;

-- تعليم مستحب (صدقة، صوم…) أو إزالته؛ لا يمرّ بسلسلة المراحل
create or replace function public.ruqya_fu_extra(p_token text, p_day date, p_key text, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bigint := public._fu_case(p_token); d public.ruqya_fu_days;
begin
  perform public._rl_hit('ruqya_fu', 240, interval '10 minutes');
  if p_day is null or p_day > public._fu_today() or p_day < public._fu_today() - 1 then raise exception 'day_locked'; end if;
  if not exists (select 1 from public.ruqya_fu_extras e where e.key = p_key and e.active and (e.weekdays is null or extract(isodow from p_day)::int = any (e.weekdays))) then raise exception 'bad_extra'; end if;
  insert into public.ruqya_fu_days (case_id, day) values (b, p_day) on conflict (case_id, day) do nothing;
  select * into d from public.ruqya_fu_days where case_id = b and day = p_day for update;
  if d.status = 'approved' then raise exception 'day_locked'; end if;
  update public.ruqya_fu_days set extras = case when coalesce(p_on, false) then (select array(select distinct x from unnest(extras || p_key) x)) else array_remove(extras, p_key) end where id = d.id;
  return public._fu_state(b, p_day, false);
end $$;
revoke all on function public.ruqya_fu_extra(text, date, text, boolean) from public;
grant execute on function public.ruqya_fu_extra(text, date, text, boolean) to anon, authenticated;


-- تعليق المريض تحت مرحلة (أي مرحلة متاحة؛ في اليوم المفتوح للتعديل فقط) + حذفه لصاحبه
create or replace function public.ruqya_fu_comment(p_token text, p_day date, p_stage text, p_body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bigint := public._fu_case(p_token); d public.ruqya_fu_days; s public.ruqya_fu_stages; t text := btrim(coalesce(p_body, ''));
begin
  perform public._rl_hit('ruqya_fu', 240, interval '10 minutes');
  if char_length(t) < 1 or char_length(t) > 1000 then raise exception 'bad_comment'; end if;
  if p_day is null or p_day > public._fu_today() or p_day < public._fu_today() - 1 then raise exception 'day_locked'; end if;
  select * into s from public.ruqya_fu_stages where key = p_stage and active; if not found then raise exception 'bad_stage'; end if;
  if not public._fu_stage_on(s.from_day, s.every_days, public._fu_progday(b, p_day)) then raise exception 'stage_not_yet'; end if;
  insert into public.ruqya_fu_days (case_id, day) values (b, p_day) on conflict (case_id, day) do nothing;
  select * into d from public.ruqya_fu_days where case_id = b and day = p_day for update;
  if d.status = 'approved' then raise exception 'day_locked'; end if;
  if not exists (select 1 from public.ruqya_fu_logs where day_id = d.id and stage_key = s.key) then raise exception 'log_required'; end if;   -- لا تعليق قبل تسجيل الحالة بأحد الأزرار (تمّت/مؤجّلة/غير منجزة)
  if (select count(*) from public.ruqya_fu_comments where day_id = d.id and stage_key = s.key) >= 40 then raise exception 'too_many'; end if;
  insert into public.ruqya_fu_comments (day_id, stage_key, author, body) values (d.id, s.key, 'patient', t);
  return public._fu_state(b, p_day, false);
end $$;
revoke all on function public.ruqya_fu_comment(text, date, text, text) from public;
grant execute on function public.ruqya_fu_comment(text, date, text, text) to anon, authenticated;

create or replace function public.ruqya_fu_comment_del(p_token text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bigint := public._fu_case(p_token); c public.ruqya_fu_comments; d public.ruqya_fu_days;
begin
  select * into c from public.ruqya_fu_comments where id = p_id and author = 'patient'; if not found then raise exception 'not_found'; end if;
  select * into d from public.ruqya_fu_days where id = c.day_id and case_id = b; if not found then raise exception 'not_found'; end if;
  if d.status = 'approved' or d.day > public._fu_today() or d.day < public._fu_today() - 1 then raise exception 'day_locked'; end if;
  delete from public.ruqya_fu_comments where id = c.id;
  return public._fu_state(b, d.day, false);
end $$;
revoke all on function public.ruqya_fu_comment_del(text, bigint) from public;
grant execute on function public.ruqya_fu_comment_del(text, bigint) to anon, authenticated;

-- إنهاء اليوم وطلب مصادقة الشيخ
create or replace function public.ruqya_fu_submit(p_token text, p_day date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bigint := public._fu_case(p_token); d public.ruqya_fu_days;
begin
  select * into d from public.ruqya_fu_days where case_id = b and day = p_day for update;
  if not found then raise exception 'not_found'; end if;
  if d.status = 'approved' or p_day > public._fu_today() or p_day < public._fu_today() - 1 then raise exception 'day_locked'; end if;
  update public.ruqya_fu_days set status = 'submitted', submitted_at = now() where id = d.id;
  return public._fu_state(b, p_day, false);
end $$;
revoke all on function public.ruqya_fu_submit(text, date) from public;
grant execute on function public.ruqya_fu_submit(text, date) to anon, authenticated;

-- 5) دوال الشيخ (is_admin) -------------------------------------------------------
-- مرضى يوم معيّن: من بدأ (مع العدّادات والدرجة المقترحة) ومن لديه حساب مربوط ولم يبدأ
create or replace function public.ruqya_fu_admin_list(p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare rows jsonb; silent jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('case_id', b.id, 'name', b.name, 'phone', b.phone, 'day_id', d.id, 'status', d.status, 'score', d.score,
      'suggested', public._fu_suggest(d.id),
      'done', (select count(*) from public.ruqya_fu_logs l where l.day_id = d.id and l.status = 'done'),
      'postponed', (select count(*) from public.ruqya_fu_logs l where l.day_id = d.id and l.status = 'postponed'),
      'missed', (select count(*) from public.ruqya_fu_logs l where l.day_id = d.id and l.status = 'missed'),
      'unanswered', (select count(*) from (select distinct on (c.stage_key) c.author from public.ruqya_fu_comments c where c.day_id = d.id order by c.stage_key, c.created_at desc, c.id desc) x where x.author = 'patient'))
      order by (d.status = 'submitted') desc, b.name), '[]'::jsonb)
    into rows from public.ruqya_fu_days d join public.ruqya_fu_cases b on b.id = d.case_id where d.day = p_day;
  select coalesce(jsonb_agg(jsonb_build_object('case_id', b.id, 'name', b.name, 'phone', b.phone, 'pack', b.pack) order by b.name), '[]'::jsonb)
    into silent from public.ruqya_fu_cases b where b.active and not exists (select 1 from public.ruqya_fu_days d where d.case_id = b.id and d.day = p_day);
  return jsonb_build_object('day', p_day, 'rows', rows, 'silent', silent, 'stages', (select count(*) from public.ruqya_fu_stages where active));
end $$;
revoke all on function public.ruqya_fu_admin_list(date) from public, anon;
grant execute on function public.ruqya_fu_admin_list(date) to authenticated;

create or replace function public.ruqya_fu_admin_day(p_case_id bigint, p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b public.ruqya_fu_cases; j jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into b from public.ruqya_fu_cases where id = p_case_id; if not found then raise exception 'not_found'; end if;
  j := public._fu_state(p_case_id, p_day, true);
  return j || jsonb_build_object('name', b.name, 'phone', b.phone, 'case_id', b.id, 'pack', b.pack, 'editable', false);
end $$;
revoke all on function public.ruqya_fu_admin_day(bigint, date) from public, anon;
grant execute on function public.ruqya_fu_admin_day(bigint, date) to authenticated;


-- ردّ الشيخ في سلسلة المرحلة (يعمل على أي يوم، حتى بعد المصادقة)
create or replace function public.ruqya_fu_admin_comment(p_case_id bigint, p_day date, p_stage text, p_body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.ruqya_fu_days; t text := btrim(coalesce(p_body, ''));
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if char_length(t) < 1 or char_length(t) > 1000 then raise exception 'bad_comment'; end if;
  select * into d from public.ruqya_fu_days where case_id = p_case_id and day = p_day; if not found then raise exception 'not_found'; end if;
  if not exists (select 1 from public.ruqya_fu_stages where key = p_stage and active) then raise exception 'bad_stage'; end if;
  insert into public.ruqya_fu_comments (day_id, stage_key, author, body) values (d.id, p_stage, 'sheikh', t);
  return public.ruqya_fu_admin_day(p_case_id, p_day);
end $$;
revoke all on function public.ruqya_fu_admin_comment(bigint, date, text, text) from public, anon;
grant execute on function public.ruqya_fu_admin_comment(bigint, date, text, text) to authenticated;

-- مصادقة نهاية اليوم + الدرجة (0..100، مقترحة تلقائياً ويعدّلها الشيخ)
create or replace function public.ruqya_fu_approve(p_day_id bigint, p_score int, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.ruqya_fu_days;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_score is null or p_score < 0 or p_score > 100 then raise exception 'bad_score'; end if;
  update public.ruqya_fu_days set status = 'approved', score = p_score, sheikh_note = left(coalesce(p_note, ''), 1000), approved_at = now() where id = p_day_id returning * into d;
  if not found then raise exception 'not_found'; end if;
  return public._fu_state(d.case_id, d.day, true);
end $$;
revoke all on function public.ruqya_fu_approve(bigint, int, text) from public, anon;
grant execute on function public.ruqya_fu_approve(bigint, int, text) to authenticated;

-- إعادة فتح يوم مصادَق عليه للتعديل (يعود «مُرسَلاً»)
create or replace function public.ruqya_fu_reopen(p_day_id bigint) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  update public.ruqya_fu_days set status = 'submitted', score = null, approved_at = null where id = p_day_id and status = 'approved';
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.ruqya_fu_reopen(bigint) from public, anon;
grant execute on function public.ruqya_fu_reopen(bigint) to authenticated;

-- مزامنة الحالات من طلبات الباقتين: قراءة orders فقط (لا كتابة عليها). تُنشئ حالة لكل طلب غير ملغى فيه pack4 أو pack13،
-- وتعطّل حالة الطلب الملغى (فيبطل رابطها). تُستدعى حين يفتح الشيخ خانة «المتابعة».
-- صفحات حذفها الشيخ من طلبات المتجر: لا تُعاد المزامنة إنشاءها (الحذف النهائي لا يُلغى بفتح خانة المتابعة)
create table if not exists public.ruqya_fu_dismissed (
  order_id text primary key,
  dismissed_at timestamptz not null default now()
);
alter table public.ruqya_fu_dismissed enable row level security;
revoke all on public.ruqya_fu_dismissed from anon, authenticated;

create or replace function public.ruqya_fu_sync() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n_new int; n_off int;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  with src as (
    select o.id, o.name, o.phone, o.created_at, o.status,
           case when bool_or(e ->> 'slug' = 'pack13') then 'pack13' else 'pack4' end as pack
    from public.orders o, lateral jsonb_array_elements(case when jsonb_typeof(o.items) = 'array' then o.items else '[]'::jsonb end) e
    where e ->> 'slug' in ('pack4', 'pack13') and o.id not in (select d.order_id from public.ruqya_fu_dismissed d)
      -- طلب استبدال (ينشئه المتجر لتعويض قطعة مرتجعة) ليس شراءً جديداً فلا صفحة متابعة له
      and not exists (select 1 from jsonb_object_keys(case when jsonb_typeof(o.extra) = 'object' then o.extra else '{}'::jsonb end) k where k like '%الطلب الأصلي%')
    group by o.id, o.name, o.phone, o.created_at, o.status
  ), ins as (
    insert into public.ruqya_fu_cases (order_id, name, phone, pack, order_at, active)
    select id, left(name, 120), left(phone, 20), pack, created_at, status <> 'annulee' from src
    on conflict (order_id) do nothing returning 1
  ) select count(*) into n_new from ins;
  update public.ruqya_fu_cases c set active = (o.status <> 'annulee') from public.orders o where o.id = c.order_id and c.active <> (o.status <> 'annulee');
  get diagnostics n_off = row_count;
  return jsonb_build_object('created', n_new, 'toggled', n_off);
end $$;
revoke all on function public.ruqya_fu_sync() from public, anon;
grant execute on function public.ruqya_fu_sync() to authenticated;

-- حذف صفحة متابعة (للشيخ فقط): يحذف الحالة وكل أيامها وملاحظاتها؛ وإن كانت من طلب متجر تُسجَّل كمحذوفة فلا تعود بالمزامنة
create or replace function public.ruqya_fu_delete_case(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_order text;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select order_id into v_order from public.ruqya_fu_cases where id = p_id;
  if v_order is null then raise exception 'not_found'; end if;
  delete from public.ruqya_fu_cases where id = p_id;
  if v_order not like 'manual-%' then
    insert into public.ruqya_fu_dismissed (order_id) values (v_order) on conflict do nothing;
  end if;
  return jsonb_build_object('deleted', true, 'id', p_id);
end $$;
revoke all on function public.ruqya_fu_delete_case(bigint) from public, anon;
grant execute on function public.ruqya_fu_delete_case(bigint) to authenticated;

-- قائمة كل الحالات للشيخ (آخر نشاط وعدد الأيام ونقاط كل حالة) + رابط المريض
create or replace function public.ruqya_fu_admin_cases() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'order_id', c.order_id, 'token', c.token, 'code', c.code, 'name', c.name, 'phone', c.phone, 'pack', c.pack,
      'order_at', c.order_at, 'active', c.active, 'manual', c.order_id like 'manual-%',
      'days', (select count(*) from public.ruqya_fu_days d where d.case_id = c.id),
      'last_day', (select max(d.day) from public.ruqya_fu_days d where d.case_id = c.id),
      'submitted', (select count(*) from public.ruqya_fu_days d where d.case_id = c.id and d.status = 'submitted'),
      'points', (select coalesce(sum(d.score), 0) from public.ruqya_fu_days d where d.case_id = c.id and d.status = 'approved'),
      'unanswered', (select count(*) from (select distinct on (x.day_id, x.stage_key) x.author from public.ruqya_fu_comments x join public.ruqya_fu_days dd on dd.id = x.day_id
          where dd.case_id = c.id order by x.day_id, x.stage_key, x.created_at desc, x.id desc) y where y.author = 'patient'))
      order by (select count(*) from public.ruqya_fu_days d where d.case_id = c.id and d.status = 'submitted') desc, c.order_at desc nulls last) from public.ruqya_fu_cases c), '[]'::jsonb);
end $$;
revoke all on function public.ruqya_fu_admin_cases() from public, anon;
grant execute on function public.ruqya_fu_admin_cases() to authenticated;

-- رقم الحالة من رمز الرابط (للشيخ حين يفتح رابط مريض فيتفاعل معه)
create or replace function public.ruqya_fu_case_id(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c public.ruqya_fu_cases;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into c from public.ruqya_fu_cases where token = p_token; if not found then raise exception 'not_found'; end if;
  return jsonb_build_object('case_id', c.id, 'name', c.name, 'phone', c.phone, 'pack', c.pack);
end $$;
revoke all on function public.ruqya_fu_case_id(text) from public, anon;
grant execute on function public.ruqya_fu_case_id(text) to authenticated;

-- إنشاء حالة يدوياً من الشيخ (بلا طلب): اسم المريض والباقة، ورمز الرابط يُولَّد تلقائياً. تظهر فوراً في «المتابعة» وتصلح للعرض.
-- order_id بصيغة manual-<عشوائي> فلا تمسّها مزامنة الطلبات (التي تقرأ orders فقط وتطابق order_id)
create or replace function public.ruqya_fu_create_case(p_name text, p_phone text default '', p_pack text default 'pack13') returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.ruqya_fu_cases; n text := btrim(coalesce(p_name, ''));
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if char_length(n) < 1 or char_length(n) > 120 then raise exception 'bad_name'; end if;
  if p_pack is null or p_pack not in ('pack4', 'pack13') then raise exception 'bad_pack'; end if;
  insert into public.ruqya_fu_cases (order_id, name, phone, pack, order_at)
    values ('manual-' || replace(gen_random_uuid()::text, '-', ''), n, left(btrim(coalesce(p_phone, '')), 20), p_pack, now()) returning * into c;
  return jsonb_build_object('id', c.id, 'token', c.token, 'code', c.code, 'name', c.name, 'phone', c.phone, 'pack', c.pack, 'manual', true);
end $$;
revoke all on function public.ruqya_fu_create_case(text, text, text) from public, anon;
grant execute on function public.ruqya_fu_create_case(text, text, text) to authenticated;

-- تعريف خفيف للمريض (اسمه والباقة) لتحيّته؛ بلا هاتف ولا طلب
create or replace function public.ruqya_fu_info(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c public.ruqya_fu_cases; b bigint := public._fu_case(p_token);
begin
  select * into c from public.ruqya_fu_cases where id = b;
  return jsonb_build_object('name', c.name, 'pack', c.pack);
end $$;
revoke all on function public.ruqya_fu_info(text) from public;
grant execute on function public.ruqya_fu_info(text) to anon, authenticated;

-- 6) برنامج الشيخ (كما أرسله صاحب المتجر؛ 13 مرحلة متسلسلة، كل مرحلة مربوطة بالتي قبلها) ----------------------
-- الأوزان متساوية مبدئياً (10 لكل مرحلة) وتُعدَّل بلا تغيير كود. روابط الرقية (videos) تُضاف لاحقاً: [{"id":"<11 حرفاً>","title":"…","optional":true}]
insert into public.ruqya_fu_stages (key, pos, title, grp, from_day, body, weight) values
  ('fajr',        1,  'صلاة الفجر في وقتها مع المداومة', 'الفجر', 1, 'صلاة الفجر في وقتها، والمداومة عليها.', 10),
  ('azkar_am',    2,  'أذكار الصباح', 'بعد الفجر', 1, '', 10),
  ('honey_am',    3,  'عسل الشفاء', 'بعد الفجر', 1, 'ملعقة متوسطة من عسل الشفاء، من كل سحر وداء. يمكن حلّها في فنجان ماء.', 10),
  ('herb',        4,  'العشبة الخضراء', 'بعد الفجر', 1, 'ملعقة متوسطة في كأس ماء من العشبة الخضراء على شكل تيزان، صباحاً قبل الأكل، يوماً بعد يوم (يوم نعم ويوم لا)، لإخراج السحر من الأمعاء.', 10),
  ('duha',        5,  'صلاة الضحى', 'بعد الفجر', 1, '', 10),
  ('azkar_pm',    6,  'أذكار المساء', 'بعد العصر', 1, '', 10),
  ('honey_pm',    7,  'عسل الشفاء', 'بعد العصر', 1, 'ملعقة متوسطة من عسل الشفاء، من كل سحر وداء.', 10),
  ('wash',        8,  'الاغتسال بمطهّرة الجسد', 'بعد العصر', 1, 'الاغتسال بمطهّرة الجسد من آثار السحر والحسد. يمكن استعمال ماء مرقيّ وتسخينه، ويمكن تركه يذهب في المجاري.', 10),
  ('oil',         9,  'الدهن بالزيت', 'بعد العصر', 1, 'دهن جميع الجسد بالزيت الحارقة للشياطين الماردة. يكون الدهن بعد العصر أو بعد المغرب أو بعد العشاء.', 10),
  ('baqara',      10, 'قراءة سورة البقرة', 'بعد العصر', 1, 'تُقرأ سورة البقرة بعد الدهن.', 10),
  ('ruqya_general', 11, 'الاستماع للرقية العامة', 'بعد العصر', 1, 'الاستماع للرقية العامة للسحر والمسّ والعين. ويُضاف على حسب الحالة: الاستماع لرقية تعطيل الزواج ولرقية الجن العاشق.', 10),
  ('ruqya_burn',  12, 'رقية الحرق', 'بعد العصر', 4, 'بعد ثلاثة أيام من الاستعمال: الاستماع لرقية الحرق، بعد الدهن بالزيت وقراءة سورة البقرة والرقية العامة.', 10),
  ('qiyam',       13, 'صلاة قيام الليل', 'قيام الليل', 1, 'إحدى عشرة ركعة، مع الدعاء في السجود.', 10),
  ('azkar_sleep', 14, 'أذكار النوم', 'قبل النوم', 1, '', 10),
  ('honey_sleep', 15, 'عسل الشفاء', 'قبل النوم', 1, 'ملعقة متوسطة من عسل الشفاء، من كل سحر وداء.', 10)
on conflict (key) do nothing;

-- الاستماع للرقيات (العامة والحرق) يُفتح بعد الدهن بالزيت ويبقى مفتوحاً، وتبقى في الترتيب بعد سورة البقرة
update public.ruqya_fu_stages set unlock_after = 'oil' where key in ('ruqya_general', 'ruqya_burn') and unlock_after is null;

-- روابط الرقية (تشغيل حقيقي من يوتيوب داخل الصفحة) وتعليمات رقية الحرق؛ لا تمسّ مرحلة عدّلها الشيخ (videos غير فارغة)
update public.ruqya_fu_stages set videos = '[{"id":"kzLA6mAeKyo","title":"الرقية العامة للمسّ والسحر والعين"},{"id":"CXNY6vOtsS0","title":"رقية الجن العاشق","optional":true},{"id":"iRDNMA7qNlA","title":"رقية تعطيل الزواج","optional":true}]'::jsonb
  where key = 'ruqya_general' and videos = '[]'::jsonb;
update public.ruqya_fu_stages set videos = '[{"id":"dCAG7XUxjUg","title":"رقية الحرق"}]'::jsonb,
  body = E'بعد ثلاثة أيام من استعمال المجموعة العلاجية: بعد الدهن بالزيت الحارقة وقراءة سورة البقرة أو جزء منها، تسمع الرقية العامة وبعدها تسمع رقية الحرق بالسماعات.\nوأنت تسمع رقية الحرق تتخيّل كل حيوان أو شخص رأيته في المنام وتحاول أن تحرقهم حتى يصبحوا رماداً.\nإذا لم تستطع تذكّر المنامات فتخيّل ثعباناً مكان الألم، مع استحضار النية أن هذا الثعبان هو الشيطان الذي في الجسد، وحاول أن تحرقه.\nركّز على كل ألم أو تنميل أو ثقل في الجسد، وتخيّل ثعباناً واحرقه.\nكرّر العملية كل يوم حتى تحرق كل شيء وتزول عنك جميع الأعراض.'
  where key = 'ruqya_burn' and videos = '[]'::jsonb;

-- طريقة استعمال باقتي «تشويه الجمال» و«الجن العاشق» (تُعرض تحت البرنامج) ثم الممنوعات ثم الدعاء
insert into public.ruqya_fu_guides (key, pos, kind, title, body) values
  ('hair_oil', 1, 'pack', 'زيت الشعر', E'1. اغسلي شعرك بلطف بماء دافئ وشامبو خفيف قبل وضع الزيت بيوم (أو اتركيه بدون غسيل إن كان دهنياً).\n2. دلّكي فروة رأسك بالخليط بأطراف أصابعك لمدة 5-10 دقائق لتنشيط الدورة الدموية.\n3. اتركي الخليط على الشعر لمدة 30 دقيقة إلى ساعة (يمكن تغطية الرأس بمنشفة دافئة لزيادة الامتصاص).\n4. اغسلي شعرك بشامبو خفيف لإزالة الزيوت الزائدة.\n5. كرّري العملية 2-3 مرات أسبوعياً للمداومة والحصول على أفضل نتيجة.'),
  ('musk', 2, 'pack', 'المسك', E'المسك الأسود: قبل النوم، تدهني به خلف الأذن والرقبة والصدر والعورات.\nالمسك الأبيض: يُستعمل في النهار.'),
  ('rose', 3, 'pack', 'ماء الورد', 'باستعمال قطنة تمسح الوجه جيداً قبل استعمال زيت تشويه الجمال.'),
  ('oil_tashweeh', 4, 'pack', 'زيت تشويه الجمال', 'يُستعمل في الليل بعد غسل الوجه ومسحه بالماء الوردي المرقي.'),
  ('cream', 5, 'pack', 'الكريمة', 'تُستعمل بعد زيت التشويه أو وحدها، استعمالاً يومياً، والزيت مرة كل ثلاثة أيام.'),
  ('spray', 6, 'pack', 'ماء الرش', 'يُرشّ به أركان البيت والعتبة بين العصر والمغرب سبعة أيام متتالية مع ذكر اسم الله. الأحسن أن لا يرشّ المريض بنفسه.'),
  ('wash_tizan', 7, 'pack', 'الاغتسال والتيزان', 'اقرئي في الماء سورة الفاتحة وآية الكرسي والمعوّذتين ثلاث أو سبع مرات مع النفث.'),
  ('f_music', 8, 'forbid', 'الاستماع للموسيقى', ''),
  ('f_sins', 9, 'forbid', 'الإصرار على المعاصي', ''),
  ('f_halls', 10, 'forbid', 'الذهاب إلى قاعات الحفلات', ''),
  ('f_tabarruj', 11, 'forbid', 'الإفراط في التبرّج والتعطّر وغيرها', ''),
  ('closing', 12, 'closing', 'شفى الله كل مريض ومريضة', ''),
  ('sihr_honey', 13, 'pack', 'عسل الشفاء من كل سحر وداء', 'ملعقة متوسطة بعد الفجر، وأخرى بعد العصر، وأخرى قبل النوم. يمكن حلّها في فنجان ماء.'),
  ('sihr_herb', 14, 'pack', 'العشبة الخضراء (التيزان)', 'ملعقة متوسطة في كأس ماء على شكل تيزان صباحاً قبل الأكل، يوماً بعد يوم (يوم نعم ويوم لا)، لإخراج السحر من الأمعاء.'),
  ('sihr_bath', 15, 'pack', 'مطهّرة الجسد', 'الاغتسال بها بعد العصر من آثار السحر والحسد. يمكن استعمال ماء مرقيّ وتسخينه، ويمكن تركه يذهب في المجاري.'),
  ('sihr_burn', 16, 'pack', 'الزيت الحارقة للشياطين', 'دهن جميع الجسد بها بعد العصر أو بعد المغرب أو بعد العشاء، ثم قراءة سورة البقرة بعد الدهن.'),
  ('jinn_kohl', 17, 'pack', 'كحل الإثمد الأصلي', ''),
  ('jinn_henna', 18, 'pack', 'حنّة الشفاء', '')
on conflict (key) do nothing;
-- العشبة الخضراء: يوماً بعد يوم، صباحاً قبل الأكل (معطيات صاحب المتجر). تُنفَّذ مرة واحدة فقط (every_days = 1 = لم تُعدَّل بعد) فلا تطمس تعديلاً لاحقاً للشيخ
update public.ruqya_fu_stages set every_days = 2,
  body = 'ملعقة متوسطة في كأس ماء من العشبة الخضراء على شكل تيزان، صباحاً قبل الأكل، يوماً بعد يوم (يوم نعم ويوم لا)، لإخراج السحر من الأمعاء.'
where key = 'herb' and every_days = 1;
update public.ruqya_fu_guides set body = 'ملعقة متوسطة في كأس ماء على شكل تيزان صباحاً قبل الأكل، يوماً بعد يوم (يوم نعم ويوم لا)، لإخراج السحر من الأمعاء.'
where key = 'sihr_herb' and body like '%بعد صلاة الفجر%';
-- توزيع افتراضي لباقات الإرشاد (يُعدَّل لاحقاً؛ لا يُكتب إلا حيث لم تُحدَّد الباقة)
update public.ruqya_fu_guides g set grp = m.grp
from (values ('sihr_honey', 'sihr'), ('sihr_herb', 'sihr'), ('sihr_bath', 'sihr'), ('sihr_burn', 'sihr'),
             ('wash_tizan', 'sihr'), ('musk', 'jinn'), ('jinn_kohl', 'jinn'), ('jinn_henna', 'jinn'), ('spray', 'other'),
             ('hair_oil', 'tashweeh'), ('rose', 'tashweeh'), ('oil_tashweeh', 'tashweeh'), ('cream', 'tashweeh')) as m(key, grp)
where g.key = m.key and g.grp is null;

-- المستحبات «للاستفادة أكثر من البرنامج»: قائمة اختيارية خارج السلسلة ولا تدخل في الدرجة المقترحة (يقدّر الشيخ أثرها عند المصادقة)
insert into public.ruqya_fu_extras (key, pos, title, body, weekdays) values
  ('fast',     1, 'الصوم يومي الاثنين والخميس', 'إذا استطعت.', array[1, 4]),
  ('sadaqa',   2, 'الصدقة بنية الشفاء', '', null),
  ('mazalim',  3, 'ردّ المظالم إلى أهلها', '', null),
  ('silat',    4, 'صلة الرحم وبرّ الوالدين', '', null),
  ('istighfar',5, 'كثرة الاستغفار', '', null),
  ('masjid',   6, 'الصلاة في المسجد', 'بالنسبة للرجال.', null),
  ('rawatib',  7, 'صلاة الرواتب', 'اثنتا عشرة ركعة في اليوم.', null)
on conflict (key) do nothing;

-- ═══ المتجر المصغّر في آخر صفحة المتابعة ═══
-- طلبات هذا المتجر «طلبات مبدئية» تُحفظ هنا فقط (لا تلمس جدول orders الخاص بالمتجر)؛ يؤكدها الشيخ هاتفياً.
-- المنتجات: نسخة مُدارة من منتجات الرقية (يحرّرها الشيخ من وضع التحرير)؛ السعر دج وصفر = لا يُباع منفرداً.
create table if not exists public.ruqya_fu_products (
  slug text primary key check (slug ~ '^[a-z0-9-]{1,60}$'),
  pos int not null default 0,
  title text not null check (char_length(title) between 1 and 120),
  descr text not null default '' check (char_length(descr) <= 400),
  price int not null default 0 check (price between 0 and 1000000),
  img text not null default '' check (char_length(img) <= 200 and img !~ '(^|/)\.\.(/|$)' and img !~ '^[a-z]+:' and img !~ '^//'),
  active boolean not null default true
);
alter table public.ruqya_fu_products enable row level security;
revoke all on public.ruqya_fu_products from anon, authenticated;
grant select, insert, update, delete on public.ruqya_fu_products to authenticated;
drop policy if exists "admin fu products" on public.ruqya_fu_products;
create policy "admin fu products" on public.ruqya_fu_products for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- قراءة عامة للعرض (قبل تسجيل الدخول): منتجات معروضة للبيع لا بيانات أشخاص
create or replace function public.ruqya_fu_shop() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', p.slug, 'title', p.title, 'descr', p.descr, 'price', p.price, 'img', p.img) order by p.pos, p.slug), '[]'::jsonb)
  from public.ruqya_fu_products p where p.active
$$;
revoke all on function public.ruqya_fu_shop() from public;
grant execute on function public.ruqya_fu_shop() to anon, authenticated;

create table if not exists public.ruqya_fu_orders (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 80),
  phone text not null check (phone ~ '^0[567][0-9]{8}$'),
  wilaya_id int not null check (wilaya_id between 1 and 99),
  wilaya text not null default '' check (char_length(wilaya) <= 80),
  commune text not null default '' check (char_length(commune) <= 80),
  dtype text not null default 'home' check (dtype in ('home', 'stop')),
  desk text not null default '' check (char_length(desk) <= 160),
  address text not null default '' check (char_length(address) <= 240),
  note text not null default '' check (char_length(note) <= 400),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  subtotal int not null check (subtotal >= 0),
  fee int not null default 0 check (fee between 0 and 5000),
  total int not null check (total >= 0),
  status text not null default 'new' check (status in ('new', 'contacted', 'done', 'cancelled'))
);
alter table public.ruqya_fu_orders enable row level security;
revoke all on public.ruqya_fu_orders from anon, authenticated;
grant select, update, delete on public.ruqya_fu_orders to authenticated;
drop policy if exists "admin fu orders" on public.ruqya_fu_orders;
create policy "admin fu orders" on public.ruqya_fu_orders for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- إرسال طلب: الأسعار تُعاد من الجدول (لا يُصدَّق سعر العميل)؛ رسم التوصيل تقديري من تعريفة الموقع ويُؤكَّد هاتفياً
-- p_order = {name, phone, wilaya_id, wilaya, commune, dtype, desk, address, note, fee, items:[{slug,qty}], hp}
-- تخفيض الكمية: 200 دج عن كل قطعة ابتداءً من الثانية (الأولى بلا تخفيض، ولا يتجاوز المجموع)؛ يُحسب خادمياً ولا يُقبل من العميل
alter table public.ruqya_fu_orders add column if not exists discount int not null default 0 check (discount >= 0);
create or replace function public.ruqya_fu_order(p_order jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_ph text := regexp_replace(coalesce(p_order->>'phone', ''), '[^0-9+]', '', 'g');
  v_name text := btrim(coalesce(p_order->>'name', ''));
  v_it jsonb := '[]'::jsonb; v_sub int := 0; v_fee int; v_wid int; v_id bigint; v_disc int := 0; v_units int := 0;
  r record; v_q int; v_n int := 0; v_seen text[] := '{}';
begin
  if coalesce(p_order->>'hp', '') <> '' then return jsonb_build_object('ok', true, 'id', 0); end if;   -- فخّ آلي: يتظاهر بالنجاح
  perform public._rl_hit('ruqya_fu_order', 6, interval '1 hour');
  v_ph := regexp_replace(v_ph, '^(\+213|00213)', '0');
  if v_ph !~ '^0[567][0-9]{8}$' then raise exception 'bad_phone'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'bad_name'; end if;
  begin v_wid := (p_order->>'wilaya_id')::int; exception when others then raise exception 'bad_wilaya'; end;
  if v_wid is null or v_wid < 1 or v_wid > 99 then raise exception 'bad_wilaya'; end if;
  if jsonb_typeof(p_order->'items') is distinct from 'array' or jsonb_array_length(p_order->'items') not between 1 and 30 then raise exception 'bad_items'; end if;
  for r in select x.value as e from jsonb_array_elements(p_order->'items') x loop
    begin v_q := (r.e->>'qty')::int; exception when others then raise exception 'bad_items'; end;
    if v_q is null or v_q < 1 or v_q > 20 then raise exception 'bad_items'; end if;
    if (r.e->>'slug') = any(v_seen) then raise exception 'bad_items'; end if;
    v_seen := v_seen || (r.e->>'slug');
    select * into strict r from public.ruqya_fu_products where slug = (r.e->>'slug') and active and price > 0;
    v_it := v_it || jsonb_build_array(jsonb_build_object('slug', r.slug, 'title', r.title, 'price', r.price, 'qty', v_q));
    v_sub := v_sub + r.price * v_q; v_units := v_units + v_q;
  end loop;
  v_disc := case when v_units >= 2 then least(200 * (v_units - 1), v_sub) else 0 end;
  begin v_fee := coalesce(nullif(p_order->>'fee', '')::int, 0); exception when others then raise exception 'bad_fee'; end;
  if v_fee < 0 or v_fee > 5000 then raise exception 'bad_fee'; end if;
  insert into public.ruqya_fu_orders (name, phone, wilaya_id, wilaya, commune, dtype, desk, address, note, items, subtotal, discount, fee, total)
  values (v_name, v_ph, v_wid, left(coalesce(p_order->>'wilaya', ''), 80), left(coalesce(p_order->>'commune', ''), 80),
    case when p_order->>'dtype' = 'stop' then 'stop' else 'home' end, left(coalesce(p_order->>'desk', ''), 160),
    left(coalesce(p_order->>'address', ''), 240), left(coalesce(p_order->>'note', ''), 400), v_it, v_sub, v_disc, v_fee, v_sub - v_disc + v_fee)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'subtotal', v_sub, 'discount', v_disc, 'fee', v_fee, 'total', v_sub - v_disc + v_fee);
exception when no_data_found or too_many_rows then raise exception 'bad_items';
end $$;
revoke all on function public.ruqya_fu_order(jsonb) from public;
grant execute on function public.ruqya_fu_order(jsonb) to anon, authenticated;

-- منتجات الرقية (من إعدادات صفحة الحجز): الصور في assets/img؛ ماء الورد يُباع ضمن الباقات (سعر 0 = غير قابل للطلب منفرداً)
insert into public.ruqya_fu_products (slug, pos, title, descr, price, img) values
  ('pack13', 1, 'الباقة الشاملة للرقية الشرعية 13', 'الباقة الكاملة: ثلاثة عشر دواءً مرقياً تجمع الباقة الرباعية وباقتي تشويه الجمال والجن العاشق.', 9000, 'assets/img/pack13/0.webp'),
  ('pack4', 2, 'الباقة الرباعية للرقية الشرعية 4x', 'عسل الشفاء والزيت الحارقة والعشبة الخضراء ومطهرة الجسد: أساس البرنامج العلاجي.', 3000, 'assets/img/pack4/main-1792944536402.webp'),
  ('tachouih-pack', 3, 'باقة تشويه الجمال', 'ماء الورد المقطّر وزيت تشويه الجمال وكريمة تشويه الجمال وزيت ضد تساقط الشعر.', 3000, 'assets/img/tachouih-pack/0.webp'),
  ('pack-djin-el-achiq', 4, 'باقة الجن العاشق', 'كحل الأثمد الأصفهاني والمسك الأسود والأبيض وحنة الشفاء.', 3000, 'assets/img/pack-djin-el-achiq/0.webp'),
  ('massage-oil', 5, 'الزيت الحارقة', 'زيت مرقي للدهن الخارجي يُستعمل بعد العصر أو المغرب أو العشاء.', 500, 'assets/img/massage-oil/0.webp'),
  ('tachouih-el-jamal', 6, 'زيت أليسوم ضد تشويه الجمال', 'مزيج من الزيوت الطبيعية والأساسية مقروء عليه برقية خاصة، يُستعمل ليلاً.', 900, 'assets/img/tachouih-el-jamal/0.webp'),
  ('creme-tachouih', 7, 'كريمة تشويه الجمال', 'كريمة بزيوت طبيعية مقروء عليها، للاستعمال اليومي بعد الزيت أو وحدها.', 1000, 'assets/img/creme-tachouih/0.webp'),
  ('anti-chute', 8, 'زيت ضد تساقط الشعر', 'زيت طبيعي للشعر بالأرغان والجوجوبا والخروع وحبة البركة مع فيتامين E.', 1000, 'assets/img/anti-chute/0.webp'),
  ('henna', 9, 'حنة الشفاء', 'حنة طبيعية للشعر واليدين والرجلين بأوراق الحنة والسدر والقرنفل.', 1000, 'assets/img/henna/0.webp'),
  ('ithmed', 10, 'كحل الأثمد الأصفهاني الأصلي', 'أثمد أصفهاني أصلي مطحون ناعماً ومنقّى يدوياً.', 1000, 'assets/img/ithmed/0.webp'),
  ('eczema', 11, 'مرهم أليسوم ضد الصدفية والإكزيما', 'مرهم طبيعي بزبدة الشيا والإكليل والخزامى وشجرة الشاي وفيتامين E.', 900, 'assets/img/eczema/0.webp'),
  ('hemorroides', 12, 'مرهم أليسوم ضد البواسير', 'مرهم طبيعي للبواسير الداخلية والخارجية بزيت الزيتون والثوم وشجرة الشاي والنعناع.', 1000, 'assets/img/hemorroides/0.webp'),
  ('tarkiz', 13, 'عسل التركيز وتنشيط الذاكرة', 'عسل طبيعي للأطفال يدعم التركيز وتنشيط الذاكرة.', 1500, 'assets/img/tarkiz/cover-1791065932434.webp'),
  ('rose-water', 14, 'ماء الورد المقطّر', 'ماء ورد مقطّر مرقي بحجم 150 مل في عبوة بخّاخ. يُباع ضمن باقة تشويه الجمال.', 0, 'assets/img/rose-water/0.webp'),
  ('misk-noir', 15, 'المسك الأسود والأبيض', 'مسك أسود وأبيض أصلي، عطر خارجي برائحة ثابتة يُستعمل ضمن الروتين الشرعي (باقة الجن العاشق).', 1600, 'assets/img/misk-noir/0.webp')
on conflict (slug) do nothing;

-- ═══ تتبّع طلب الباقة في أعلى صفحة المريض + فتح صفحة المتابعة تلقائياً عند تأكيد الطلب ═══
-- ruqya_fu_track: بالرمز الخاص للمريض فقط (لا رقم طلب ولا هاتف ولا عنوان في الرد). المراحل نفسها التي يعرضها track_order العام (0-4)
-- و«raw» آخر حالة سجّلتها شركة التوصيل (ship_raw يكتبها الـwebhook واللوحة). حالة يدوية (بلا طلب) ترجع found=false فلا يظهر الشريط.
alter table public.orders add column if not exists ship_raw text;
alter table public.orders add column if not exists ship_at timestamptz;
create or replace function public.ruqya_fu_track(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b bigint := public._fu_case(p_token); c public.ruqya_fu_cases; o record; m text[]; v_stage int; v_raw text; v_state text;
begin
  select * into c from public.ruqya_fu_cases where id = b;
  select status, created_at, wilaya, commune, dtype, note, ship_raw, ship_at into o from public.orders where id = c.order_id;
  if not found then return jsonb_build_object('found', false); end if;
  m := regexp_match(coalesce(o.note, ''), '🚚([a-z0-9_]+):');
  v_raw := coalesce(o.ship_raw, '');
  v_state := case o.status when 'annulee' then 'cancelled' when 'livree' then 'delivered' when 'echec' then 'returned' else 'active' end;
  v_stage := case o.status when 'nouvelle' then 0 when 'confirmee' then 1 when 'livree' then 4 else 2 end;
  if o.status = 'expediee' and lower(v_raw) ~ '(sorti en livraison|en livraison|en cours de livraison|pret pour livreur|out for delivery)' then v_stage := 3; end if;
  return jsonb_build_object('found', true, 'status', o.status, 'date', o.created_at, 'wilaya', coalesce(o.wilaya, ''), 'commune', coalesce(o.commune, ''), 'dtype', coalesce(o.dtype, ''),
    'stage', v_stage, 'state', v_state, 'raw', left(v_raw, 120), 'at', o.ship_at, 'co', coalesce(m[1], ''));
end $$;
revoke all on function public.ruqya_fu_track(text) from public;
grant execute on function public.ruqya_fu_track(text) to anon, authenticated;

-- زناد على orders: عند تأكيد طلب فيه الباقة الرباعية/الشاملة تُنشأ حالة المتابعة (نفس شروط ruqya_fu_sync: لا طلب استبدال، لا محذوفة)،
-- وعند الإلغاء تُعطَّل وعند التراجع عنه تُفعَّل. لا يُكسر أبداً تحديث الطلب: أي خطأ هنا يُبتلع.
create or replace function public._fu_order_case() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_pack text;
begin
  begin
    if new.status = 'annulee' then
      update public.ruqya_fu_cases set active = false where order_id = new.id and active;
    elsif new.status in ('confirmee', 'expediee', 'livree') then
      update public.ruqya_fu_cases set active = true where order_id = new.id and not active;
      if not exists (select 1 from public.ruqya_fu_cases where order_id = new.id)
         and not exists (select 1 from public.ruqya_fu_dismissed d where d.order_id = new.id)
         and not exists (select 1 from jsonb_object_keys(case when jsonb_typeof(new.extra) = 'object' then new.extra else '{}'::jsonb end) k where k like '%الطلب الأصلي%') then
        select case when bool_or(e ->> 'slug' = 'pack13') then 'pack13' else 'pack4' end into v_pack
          from jsonb_array_elements(case when jsonb_typeof(new.items) = 'array' then new.items else '[]'::jsonb end) e
          where e ->> 'slug' in ('pack4', 'pack13') having count(*) > 0;      -- بلا having يُرجع التجميع صفاً بقيمة pack4 حتى بلا باقة
        if v_pack is not null then
          insert into public.ruqya_fu_cases (order_id, name, phone, pack, order_at, active)
          values (new.id, left(new.name, 120), left(coalesce(new.phone, ''), 20), v_pack, new.created_at, true) on conflict (order_id) do nothing;
        end if;
      end if;
    end if;
  exception when others then
    null;
  end;
  return new;
end $$;
revoke all on function public._fu_order_case() from public, anon, authenticated;
drop trigger if exists fu_order_case on public.orders;
create trigger fu_order_case after insert or update of status on public.orders for each row execute function public._fu_order_case();
