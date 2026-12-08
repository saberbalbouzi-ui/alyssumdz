-- D19: اختبار توافق «السلوك الحالي» لـsaas_submit (golden) + قياس M0-1. يطبع أسطر G|<id>|<ناتج مطبَّع> قابلة للمقارنة بـdiff بين قواعد (base / after / after+saas-submit).
-- كل شيء داخل معاملة تُتراجَع. الهويات: anon كما في المتجر (المفتاح العام).
\pset format unaligned
\pset tuples_only on
\i :LIB
create function pg_temp.sub(p jsonb, hdr text default '{}') returns text language plpgsql as $f$
declare r jsonb;
begin
  reset role; perform pg_temp.become('anon'); perform set_config('request.headers', hdr, true);
  begin r := public.saas_submit(p); reset role; return 'OK:' || coalesce(r ->> 'status', '?');
  exception when others then reset role; return 'ERR[' || sqlstate || ']:' || sqlerrm; end;
end $f$;
create function pg_temp.snap(label text) returns text language plpgsql as $f$
declare o text := '';
begin
  reset role;
  o := o || 'G|' || label || '|customers|' || sectest.peek($q$select c.name || '/' || coalesce(c.email,'-') || '/' || coalesce(c.phone,'-') || '/' || c.status from public.saas_customers c order by c.name$q$) || E'\n';
  o := o || 'G|' || label || '|sites|' || sectest.peek($q$select s.name || '/' || coalesce(s.origin,'-') || '/' || s.status || '/' || coalesce(s.sub,'-') || '/' || s.domain_mode || '/' || coalesce(c.name,'-') from public.saas_sites s left join public.saas_customers c on c.id = s.customer_id order by s.name, s.origin$q$) || E'\n';
  o := o || 'G|' || label || '|tickets|' || sectest.peek($q$select t.kind || '/' || t.priority || '/' || coalesce(s.name,'-') || '/' || coalesce(c.name,'-') || '/' || t.origin || '/tu=' || coalesce(t.payload ->> 'target_unverified','-') from public.saas_tickets t left join public.saas_sites s on s.id = t.site_id left join public.saas_customers c on c.id = t.customer_id where t.subject like 'g%' order by t.subject$q$) || E'\n';
  return o;
end $f$;
create function pg_temp.golden() returns text language plpgsql as $f$
declare o text := ''; i int; ok int; ph text; e text; before_c text; after_c text; chg int := 0; combos text[][];
begin
  begin
    o := o || pg_temp.snap('00-initial');
    o := o || 'G|g01-ping-existing|' || pg_temp.sub('{"kind":"support","subject":"g01","origin":"https://site-a.example"}') || E'\n';
    o := o || 'G|g02-contact-overwrite-existing|' || pg_temp.sub('{"kind":"support","subject":"g02","origin":"https://site-a.example","contact":{"email":"attacker@evil.test","phone":"0699999999"}}') || E'\n';
    o := o || 'G|g04-first-store-no-contact|' || pg_temp.sub('{"kind":"support","subject":"g04","origin":"https://new-store.example","site":{"name":"NewStore"}}') || E'\n';
    o := o || 'G|g05-fill-empty-contact|' || pg_temp.sub('{"kind":"support","subject":"g05","origin":"https://new-store.example","contact":{"email":"owner@new-store.example","phone":"0661222333"}}') || E'\n';
    o := o || 'G|g06-second-contact-differs|' || pg_temp.sub('{"kind":"support","subject":"g06","origin":"https://new-store.example","contact":{"email":"other@x.test","phone":"0770000000"}}') || E'\n';
    o := o || 'G|g07-site_create|' || pg_temp.sub('{"kind":"site_create","subject":"g07","origin":"https://site-a.example","payload":{"new":{"name":"A2","sub":"a-two","url":"https://a-two.example","mode":"platform"}}}') || E'\n';
    o := o || 'G|g08-site_create-dup-sub|' || pg_temp.sub('{"kind":"site_create","subject":"g08","origin":"https://site-a.example","payload":{"new":{"name":"A2x","sub":"a-two","url":"https://a-two-x.example","mode":"own","domain":"a2.example"}}}') || E'\n';
    o := o || 'G|g09-site_delete-own-other-site|' || pg_temp.sub('{"kind":"site_delete","subject":"g09","origin":"https://site-a.example","payload":{"target_origin":"https://a-two.example"}}') || E'\n';
    o := o || 'G|g10-site_delete-foreign-target|' || pg_temp.sub('{"kind":"site_delete","subject":"g10","origin":"https://attacker-origin.example","payload":{"target_origin":"https://site-b.example"}}') || E'\n';
    o := o || 'G|g11-domain_link-self|' || pg_temp.sub('{"kind":"domain_link","subject":"g11","origin":"https://site-b.example","payload":{"domain":"b.example","target_origin":"https://site-b.example"}}') || E'\n';
    o := o || 'G|g12-billing|' || pg_temp.sub('{"kind":"billing","subject":"g12","origin":"https://site-b.example"}') || E'\n';
    o := o || 'G|g13a-bad_kind|' || pg_temp.sub('{"kind":"zzz","subject":"g13","origin":"https://site-b.example"}') || E'\n';
    o := o || 'G|g13b-bad_origin|' || pg_temp.sub('{"kind":"support","subject":"g13","origin":"ftp://x"}') || E'\n';
    o := o || 'G|g13c-bad_subject|' || pg_temp.sub('{"kind":"support","subject":"","origin":"https://site-b.example"}') || E'\n';
    o := o || 'G|g13d-too_large|' || pg_temp.sub(jsonb_build_object('kind','support','subject','g13','origin','https://site-b.example','body', repeat('x', 13000))) || E'\n';
    o := o || 'G|g13e-per-origin-limit-12|' || pg_temp.hammer('anon','{}',14,$q$select public.saas_submit('{"kind":"support","subject":"g14","origin":"https://limit-origin.example"}'::jsonb)$q$) || E'\n';
    o := o || pg_temp.snap('99-final');
    -- ── M0-1: 20 تركيبة contact على عميلين قائمين: كم صفاً تغيّر بريده/هاتفه؟ ──
    before_c := sectest.peek($q$select string_agg(name || '=' || coalesce(email,'') || '/' || coalesce(phone,''), ';' order by name) from public.saas_customers where name in ('MERCHANT-A','MERCHANT-B')$q$);
    combos := array[['e1@evil.test','0600000001'],['e2@evil.test',''],['','0600000003'],['e4@evil.test',null],[null,'0600000005'],['  ',' '],['x',''],[repeat('e',200)||'@x.test','0600000008'],['e9@evil.test','0600000009'],['A@USER.TEST','0600000010'],
                    ['e11@evil.test','0600000011'],['e12@evil.test','0600000012'],['','' ],['e14@evil.test','0600000014'],['e15@evil.test','0600000015'],['e16@evil.test','0600000016'],['e17@evil.test','0600000017'],['e18@evil.test','0600000018'],['e19@evil.test','0600000019'],['e20@evil.test','0600000020']];
    for i in 1..20 loop
      e := pg_temp.sub(jsonb_build_object('kind','support','subject','m1-'||i,'origin', case when i % 2 = 0 then 'https://site-a.example' else 'https://site-b.example' end, 'contact', jsonb_strip_nulls(jsonb_build_object('email', combos[i][1], 'phone', combos[i][2]))));
    end loop;
    after_c := sectest.peek($q$select string_agg(name || '=' || coalesce(email,'') || '/' || coalesce(phone,''), ';' order by name) from public.saas_customers where name in ('MERCHANT-A','MERCHANT-B')$q$);
    o := o || 'G|M0-1-contact-overwrite-20-combos-changed|' || case when before_c = after_c then 0 else 1 end || '|' || after_c || E'\n';
    raise exception 'RB' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  reset role;
  return o;
end $f$;
select pg_temp.golden();
-- الاستنزاف في معاملة مستقلة (حالة نظيفة: لا تذاكر سابقة لـA/B) كي لا يختلط بحد الأصل 12/ساعة
create function pg_temp.flood() returns text language plpgsql as $f$
declare o text := ''; ok int;
begin
  begin
    -- ── M0-1: استنزاف 130 أصلاً عشوائياً ثم تاجر حقيقي (موقع B الموثَّق) ──
    o := o || 'G|M0-1-flood130|' || regexp_replace(pg_temp.hammer('anon','{}',130,$q$select public.saas_submit(jsonb_build_object('kind','support','subject','flood','origin','https://f'||floor(random()*1e12)::bigint||'.example'))$q$), '\d+', '#', 'g') || E'\n';
    ok := sectest.peek($q$select count(*) from public.saas_sites where name like 'https://f%'$q$)::int;
    o := o || 'INFO|M0-1-active-sites-from-unknown-origins|' || sectest.peek($q$select count(*) from public.saas_sites where name like 'https://f%' and status='active'$q$) || E'\n';
    o := o || 'INFO|M0-1-unknown-origin-sites-created|' || ok || E'\n';
    o := o || 'G|M0-1-real-merchant-B-after-flood|' || pg_temp.sub('{"kind":"support","subject":"real B","origin":"https://site-b.example"}') || E'\n';
    o := o || 'G|M0-1-real-merchant-A-after-flood|' || pg_temp.sub('{"kind":"support","subject":"real A","origin":"https://site-a.example"}') || E'\n';
    raise exception 'RB' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  reset role;
  return o;
end $f$;
select pg_temp.flood();
