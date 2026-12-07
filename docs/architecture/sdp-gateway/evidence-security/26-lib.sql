-- مكتبة الاختبار: تُشغَّل بجلسة authenticator (session_user = authenticator كما في PostgREST). كل اختبار داخل معاملة فرعية تُتراجَع.
create temp table ids (id text primary key, rl text, claims jsonb);
insert into ids values
 ('anon',      'anon',          '{"role":"anon"}'),
 ('A',         'authenticated', '{"sub":"a0000000-0000-0000-0000-00000000000a","email":"a@user.test","role":"authenticated","aal":"aal1"}'),
 ('B',         'authenticated', '{"sub":"b0000000-0000-0000-0000-00000000000b","email":"b@user.test","role":"authenticated","aal":"aal1"}'),
 ('admin',     'authenticated', '{"sub":"ad000000-0000-0000-0000-000000000001","email":"owner@test.local","role":"authenticated","aal":"aal1"}'),
 ('mfaadm1',   'authenticated', '{"sub":"ad000000-0000-0000-0000-000000000002","email":"mfaowner@test.local","role":"authenticated","aal":"aal1"}'),
 ('mfaadm2',   'authenticated', '{"sub":"ad000000-0000-0000-0000-000000000002","email":"mfaowner@test.local","role":"authenticated","aal":"aal2"}'),
 ('saas',      'authenticated', '{"sub":"5a000000-0000-0000-0000-000000000001","email":"provider@test.local","role":"authenticated","aal":"aal1"}'),
 ('mfasaas1',  'authenticated', '{"sub":"5a000000-0000-0000-0000-000000000002","email":"mfaprovider@test.local","role":"authenticated","aal":"aal1"}'),
 ('agent',     'authenticated', '{"sub":"57000000-0000-0000-0000-000000000001","email":"agent@test.local","role":"authenticated","aal":"aal1"}'),
 ('packer',    'authenticated', '{"sub":"57000000-0000-0000-0000-000000000002","email":"packer@test.local","role":"authenticated","aal":"aal1"}'),
 -- انتحال: مستخدم عادي (sub=A) يحمل بريد المالك في الـJWT: يحاكي ما لو أصدر GoTrue توكناً ببريد مالك لم يُسجَّل بعد (autoconfirm)
 ('spoofadm',  'authenticated', '{"sub":"a0000000-0000-0000-0000-00000000000a","email":"owner@test.local","role":"authenticated","aal":"aal1"}'),
 ('spoofsaas', 'authenticated', '{"sub":"a0000000-0000-0000-0000-00000000000a","email":"provider@test.local","role":"authenticated","aal":"aal1"}'),
 ('spoofhub',  'authenticated', '{"sub":"a0000000-0000-0000-0000-00000000000a","email":"B@User.Test","role":"authenticated","aal":"aal1"}');

create function pg_temp.become(who text) returns void language plpgsql as $f$
declare r record;
begin
  reset role;
  if who = 'self' then return; end if;
  select * into r from ids where id = who;
  if not found then raise exception 'unknown identity %', who; end if;
  execute format('set local role %I', r.rl);
  perform set_config('request.jwt.claims', r.claims::text, true);
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.9"}', true);
end $f$;

-- نفّذ دالة/استعلاماً كهوية معيّنة داخل معاملة فرعية تُتراجَع؛ يعيد OK:<ناتج> أو ERR:<رسالة>
create function pg_temp.call(who text, q text) returns text language plpgsql as $f$
declare res text; out text;
begin
  begin
    perform pg_temp.become(who);
    execute 'select coalesce(string_agg(x::text, '' ; ''),'''') from ('||q||') t(x)' into res;
    out := 'OK:' || left(res, 160);
    reset role;
    raise exception 'RB' using errcode = 'P0099';
  exception
    when sqlstate 'P0099' then null;
    when others then out := 'ERR[' || sqlstate || ']:' || left(sqlerrm, 90);
  end;
  reset role;
  return out;
end $f$;

-- سيناريو متعدّد الخطوات: "I:هوية" / "Q:استعلام" (يُسجَّل ناتجه) / "X:أمر" / "P:استعلام" (قراءة عليا للتحقق) / "V:اسم=استعلام" (يحفظ القيمة ويُستبدل {اسم} لاحقاً) / "H:json" (ترويسات الطلب)
create function pg_temp.scen(steps text[]) returns text language plpgsql as $f$
declare s text; q text; res text := ''; o text; vars jsonb := '{}'::jsonb; k text; nm text; cur text := 'self';
begin
  begin
    foreach s in array steps loop
      for k in select jsonb_object_keys(vars) loop s := replace(s, '{' || k || '}', vars ->> k); end loop;
      if s like 'I:%' then cur := substr(s,3); perform pg_temp.become(cur); res := res || '  [' || substr(s,3) || ']' || E'\n';
      elsif s like 'H:%' then perform set_config('request.headers', substr(s,3), true); res := res || '  (headers=' || substr(s,3) || ')' || E'\n';
      elsif s like 'P:%' then reset role; o := sectest.peek(substr(s,3)); res := res || '    {peek} ' || substr(s,3,80) || ' => ' || left(o,220) || E'\n'; perform pg_temp.become(cur);
      else
        q := substr(s,3);
        if s like 'V:%' then nm := split_part(q,'=',1); q := substr(q, length(nm)+2); end if;
        begin
          if s like 'D:%' then execute q; o := 'OK'; res := res || '    ' || left(q,80) || ' => OK' || E'\n'; else
          execute 'select coalesce(string_agg(x::text, '' ; ''),'''') from ('||q||') t(x)' into o; end if;
          if s like 'V:%' then vars := vars || jsonb_build_object(nm, o);
          elsif s like 'Q:%' then res := res || '    ' || left(q,80) || ' => ' || left(o,220) || E'\n'; end if;
        exception when others then
          res := res || '    ' || left(q,80) || ' => ERR[' || sqlstate || ']:' || left(sqlerrm,90) || E'\n';
        end;
      end if;
    end loop;
    reset role;
    raise exception 'RB' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  reset role;
  return res;
end $f$;

-- ضرب متكرر بهوية وترويسات معيّنة (يُستعمل داخل scen فقط: التراجع يتمّ في نهايتها). كل محاولة في معاملة فرعية كما يفعل PostgREST بكل طلب
create function pg_temp.hammer(who text, hdr text, n int, q text) returns text language plpgsql as $f$
declare i int; ok int := 0; errs jsonb := '{}'::jsonb; m text;
begin
  perform pg_temp.become(who);
  perform set_config('request.headers', hdr, true);
  for i in 1..n loop
    begin execute q; ok := ok + 1;
    exception when others then m := sqlstate || ':' || left(sqlerrm, 30); errs := jsonb_set(errs, array[m], to_jsonb(coalesce((errs ->> m)::int, 0) + 1)); end;
  end loop;
  reset role;
  return 'ok=' || ok || ' errors=' || errs::text;
end $f$;

create function pg_temp.insrow(t regclass, who text) returns text language plpgsql as $f$
declare r text;
begin
  begin
    perform pg_temp.become(who);
    begin execute format('insert into %s default values', t); r := 'INSERTED';
    exception when sqlstate '42501' then r := case when sqlerrm like '%row-level security%' then 'RLS-BLOCK' else 'PRIV-DENY' end;
              when others then r := 'RLS-PASS(' || sqlstate || ')'; end;
    raise exception 'RB' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  reset role;
  return r;
end $f$;

create function pg_temp.tabrow(t regclass, col text, who text) returns text language plpgsql as $f$
declare s text := '?'; u text := '?'; d text := '?'; n bigint;
begin
  begin
    perform pg_temp.become(who);
    begin execute format('select count(*) from %s', t) into n; s := n::text; exception when others then s := 'x'; end;
    begin execute format('with q as (update %s set %I = %I returning 1) select count(*) from q', t, col, col) into n; u := n::text; exception when others then u := 'e'; end;
    begin execute format('with q as (delete from %s returning 1) select count(*) from q', t) into n; d := n::text; exception when others then d := 'e'; end;
    reset role;
    raise exception 'RB' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  reset role;
  return s || '/' || u || '/' || d;
end $f$;
