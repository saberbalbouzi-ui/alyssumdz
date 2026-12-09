-- ════════════════════════════════════════════════════════════════════
-- portal.sql — بوابة SDP: حساب التاجر ← «مواقعي» ← طلب موقع ← فتح لوحة موقعه (M2–M4 من docs/architecture/SDP-GATEWAY-FINAL-DELIVERY.md)
-- ترقية idempotent (create or replace / add if not exists)، بلا حذف بيانات. **لم تُطبَّق على أي بيئة حيّة** — التطبيق بإذن المالك؛
-- مشروع alyssumdz هو المنصة نفسها (لا بيئة Beta). الدليل: docs/architecture/sdp-gateway/M2-M4-EXECUTION.md.
--
-- المتطلبات (بهذا الترتيب): platform/sql/schema.sql ثم hardening-v01b.sql ثم **hardening-v02.sql** (يضيف saas_sites.verified وis_saas_admin بـaal).
-- هذا الملف **يحلّ مكان** hardening-v02-saas-submit.sql المعلَّق (D19 حُسم: الموقع المنشأ تلقائياً من أصل مجهول = «requested» لا «active»)؛
-- لا تُطبِّق الملفين معاً بترتيب معاكس: portal.sql آخراً.
--
-- ما يفعله:
--  1) saas_customers.owner_uid  ← مالك الحساب (مسار الملكية الوحيد، لا ربط تلقائي بالبريد: F8)؛ saas_tickets.opened_by ← من فتح التذكرة موثَّقاً.
--  2) دوال البوابة للمستخدم المسجَّل (SECURITY DEFINER، authenticated فقط، بريد مؤكَّد، حدود لكل uid، قيمة مرجَعة لا استثناء: F5):
--       portal_request_site · portal_my_sites · portal_cancel_request · portal_my_tickets · portal_open_ticket · portal_ticket_reply
--     وللمزوّد: saas_admin_link_owner (ربط عميل قائم بمستخدم Auth يدوياً).
--     + «مساحة عملي»: portal_workspace · portal_site_open (القسم 8 أدناه؛ لا origin في القائمة، والأصل يخرج من portal_site_open بعد تحقق الملكية)
--     portal_my_sites لا تُرجع origin إلا حين status='active' وorigin https؛ ولا تُرجع api_token/notes/dns/services/ai_*/cf_*/host/source/plan.
--  3) saas_submit (المجهول) مُحصَّن: لا ينشئ موقعاً «active» من أصل مجهول؛ لا يكتب فوق بيانات عميل؛ لا ينشئ مواقع فرعية من أصل غير موثَّق أو
--     لعميل له owner_uid؛ لا يربط التذكرة بموقع عميل آخر؛ سقوف معدّل بفئات؛ يبقى عقد الاستجابة {id,num,status} وأنواع التذاكر كما هي.
-- لا جداول جديدة. RLS كما هي (مغلقة إلا is_saas_admin): المستخدم العادي لا يقرأ ولا يكتب أي جدول saas_* مباشرة.
-- التراجع: راجع نهاية الملف (قسم ROLLBACK).
-- ════════════════════════════════════════════════════════════════════

-- 1) الملكية
alter table public.saas_customers add column if not exists owner_uid uuid;
alter table public.saas_tickets add column if not exists opened_by uuid;
do $$ begin
  begin alter table public.saas_customers add constraint saas_customers_owner_uid_key unique (owner_uid); exception when duplicate_object or duplicate_table then null; end;
  begin alter table public.saas_customers add constraint saas_customers_owner_uid_fkey foreign key (owner_uid) references auth.users (id) on delete set null; exception when duplicate_object then null; end;
  begin alter table public.saas_tickets add constraint saas_tickets_opened_by_fkey foreign key (opened_by) references auth.users (id) on delete set null; exception when duplicate_object then null; end;
end $$;
create index if not exists saas_tickets_opened_by_idx on public.saas_tickets (opened_by, created_at desc) where opened_by is not null;

-- 2) مساعدات داخلية (لا تُستدعى من الواجهة)
-- مستخدم موثَّق ببريد مؤكَّد وغير محظور؛ وإلا null
create or replace function public._portal_uid() returns uuid
language sql stable security definer set search_path = public as $$
  select u.id from auth.users u
   where u.id = auth.uid() and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until < now());
$$;
revoke all on function public._portal_uid() from public, anon, authenticated;

-- المسار الوحيد للملكية: عميل owner_uid = auth.uid() (يُنشأ عند الطلب فقط)
create or replace function public._portal_customer(p_create boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); c uuid; em text;
begin
  if u is null then return null; end if;
  select id into c from public.saas_customers where owner_uid = u;
  if c is null and p_create then
    select email into em from auth.users where id = u;
    insert into public.saas_customers (name, email, status, owner_uid)
    values (left(coalesce(nullif(split_part(coalesce(em, ''), '@', 1), ''), 'customer'), 120), left(em, 160), 'lead', u)
    on conflict (owner_uid) do nothing returning id into c;
    if c is null then select id into c from public.saas_customers where owner_uid = u; end if;
  end if;
  return c;
end $$;
revoke all on function public._portal_customer(boolean) from public, anon, authenticated;

-- المرحلة المعروضة للتاجر مشتقّة من (حالة الموقع، حالة آخر تذكرة site_create) — لا قيم status جديدة
create or replace function public._portal_stage(p_site_status text, p_ticket_status text, p_origin text) returns text
language sql immutable as $$
  select case p_site_status
    when 'requested' then case p_ticket_status when 'open' then 'received' when 'waiting' then 'waiting' else 'review' end
    when 'provisioning' then 'provisioning'
    when 'active' then case when coalesce(p_origin, '') ~* '^https://[a-z0-9.-]+(:[0-9]+)?$' then 'ready' else 'provisioning' end
    when 'suspended' then 'suspended'
    when 'deleting' then 'deleting'
    when 'deleted' then case when p_ticket_status = 'rejected' then 'rejected' else 'cancelled' end
    else 'review' end
$$;
revoke all on function public._portal_stage(text, text, text) from public, anon, authenticated;

-- 3) طلب موقع جديد
create or replace function public.portal_request_site(p_name text, p_sub text default null, p_kind text default 'ask', p_mode text default 'platform', p_domain text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  u uuid; cid uuid; sid uuid; tid uuid; tnum bigint; em text;
  nm text := btrim(coalesce(p_name, ''));
  sb text := lower(btrim(coalesce(p_sub, '')));
  kd text := coalesce(nullif(btrim(p_kind), ''), 'ask');
  md text := coalesce(nullif(btrim(p_mode), ''), 'platform');
  dm text := lower(btrim(coalesce(p_domain, '')));
  reserved text[] := array['www', 'admin', 'api', 'app', 'mail', 'saas', 'platform', 'support', 'help', 'static', 'cdn', 'ftp', 'smtp', 'imap', 'pop', 'ns1', 'ns2', 'alyssum', 'alyssumdz', 'sdp', 'store', 'shop', 'hub', 'login', 'account', 'auth', 'service', 'status', 'dev', 'test', 'staging', 'blog', 'docs'];
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  u := public._portal_uid();
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  if char_length(nm) not between 2 and 120 then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
  if kd not in ('physical', 'digital', 'ask') then return jsonb_build_object('ok', false, 'error', 'bad_kind'); end if;
  if md not in ('platform', 'own', 'request') then return jsonb_build_object('ok', false, 'error', 'bad_mode'); end if;
  if md = 'platform' or sb <> '' then
    if sb !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' or sb like '%--%' then return jsonb_build_object('ok', false, 'error', 'bad_sub'); end if;
    if sb = any (reserved) then return jsonb_build_object('ok', false, 'error', 'sub_reserved'); end if;
  else sb := null; end if;
  if md in ('own', 'request') then
    if char_length(dm) > 120 or dm !~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$' then return jsonb_build_object('ok', false, 'error', 'bad_domain'); end if;
  else dm := ''; end if;
  if sb is not null and exists (select 1 from public.saas_sites where (lower(sub) = sb or lower(host) = sb) and status <> 'deleted') then
    return jsonb_build_object('ok', false, 'error', 'sub_taken');
  end if;

  cid := public._portal_customer(true);
  -- حدود لكل uid (سطل مستقل عن سقف saas_submit العالمي): ≤3 مفتوحة، 3/ساعة، 5/يوم — تُعاد قيمة لا استثناء
  if (select count(*) from public.saas_sites where customer_id = cid and status in ('requested', 'provisioning')) >= 3 then return jsonb_build_object('ok', false, 'error', 'too_many_open'); end if;
  if (select count(*) from public.saas_tickets where opened_by = u and kind = 'site_create' and created_at > now() - interval '1 hour') >= 3 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if (select count(*) from public.saas_tickets where opened_by = u and kind = 'site_create' and created_at > now() - interval '1 day') >= 5 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;

  begin
    insert into public.saas_sites (customer_id, name, sub, domain_mode, domain, domain_status, status)
    values (cid, nm, sb, md, nullif(dm, ''), case when md in ('own', 'request') then 'requested' else 'none' end, 'requested')
    returning id into sid;
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'sub_taken');
  end;
  select email into em from auth.users where id = u;
  insert into public.saas_tickets (kind, subject, body, payload, site_id, customer_id, origin, contact, priority, opened_by)
  values ('site_create', left('طلب موقع جديد: ' || nm, 200), '',
          jsonb_build_object('new', jsonb_strip_nulls(jsonb_build_object('name', nm, 'sub', sb, 'mode', md, 'domain', nullif(dm, ''), 'kind', kd, 'source', 'portal'))),
          sid, cid, null, jsonb_build_object('email', em), 'normal', u)
  returning id, num into tid, tnum;
  insert into public.saas_messages (ticket_id, author, body) values (tid, 'customer', left('طلب موقع جديد: ' || nm, 200));
  return jsonb_build_object('ok', true, 'site_id', sid, 'ticket_num', tnum, 'stage', 'review');
end $$;

-- 4) «مواقعي»
create or replace function public.portal_my_sites() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := public._portal_uid(); r jsonb;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  select coalesce(jsonb_agg(q.x order by q.created desc), '[]'::jsonb) into r from (
    select s.created_at as created,
           jsonb_strip_nulls(jsonb_build_object(
             'id', s.id, 'name', s.name, 'sub', s.sub,
             'stage', public._portal_stage(s.status, tk.status, s.origin),
             'origin', case when s.status = 'active' and public._portal_stage(s.status, tk.status, s.origin) = 'ready' then s.origin end,
             'domain_mode', s.domain_mode, 'domain', s.domain, 'domain_status', s.domain_status,
             'created_at', s.created_at, 'activated_at', s.activated_at)) as x
      from public.saas_sites s
      join public.saas_customers c on c.id = s.customer_id
      left join lateral (select t.status from public.saas_tickets t where t.site_id = s.id and t.kind = 'site_create' order by t.created_at desc limit 1) tk on true
     where c.owner_uid = u
     order by s.created_at desc limit 50) q;
  return jsonb_build_object('ok', true, 'sites', r);
end $$;

-- إلغاء طلب لم يبدأ تجهيزه (requested فقط)
create or replace function public.portal_cancel_request(p_site uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); n int;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  update public.saas_sites s set status = 'deleted'
   where s.id = p_site and s.status = 'requested'
     and exists (select 1 from public.saas_customers c where c.id = s.customer_id and c.owner_uid = u);
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  update public.saas_tickets set status = 'resolved' where site_id = p_site and kind = 'site_create' and status in ('new', 'open', 'waiting');
  return jsonb_build_object('ok', true);
end $$;

-- 5) الدعم: تذاكري (المفتوحة بحسابي فقط: opened_by) + فتح تذكرة + رد
create or replace function public.portal_my_tickets() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := public._portal_uid(); r jsonb;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  select coalesce(jsonb_agg(q.x order by q.created desc), '[]'::jsonb) into r from (
    select t.created_at as created,
           jsonb_build_object('id', t.id, 'num', t.num, 'kind', t.kind, 'subject', t.subject, 'status', t.status, 'site_id', t.site_id,
                              'created_at', t.created_at, 'updated_at', t.updated_at,
                              'messages', coalesce((select jsonb_agg(jsonb_build_object('author', m.author, 'body', m.body, 'created_at', m.created_at) order by m.created_at)
                                                      from (select * from public.saas_messages mm where mm.ticket_id = t.id and not mm.internal and mm.author <> 'system' order by mm.created_at desc limit 20) m), '[]'::jsonb)) as x
      from public.saas_tickets t where t.opened_by = u order by t.created_at desc limit 50) q;
  return jsonb_build_object('ok', true, 'tickets', r);
end $$;

create or replace function public.portal_open_ticket(p_kind text, p_subject text, p_body text default '', p_site uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); cid uuid; sid uuid; tid uuid; tnum bigint; em text;
  k text := coalesce(nullif(btrim(p_kind), ''), 'support'); sj text := btrim(coalesce(p_subject, '')); bd text := btrim(coalesce(p_body, ''));
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  if k not in ('support', 'billing') then return jsonb_build_object('ok', false, 'error', 'bad_kind'); end if;
  if char_length(sj) not between 2 and 200 then return jsonb_build_object('ok', false, 'error', 'bad_subject'); end if;
  if char_length(bd) > 6000 then return jsonb_build_object('ok', false, 'error', 'too_long'); end if;
  if (select count(*) from public.saas_tickets where opened_by = u and created_at > now() - interval '1 hour') >= 8 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if (select count(*) from public.saas_tickets where opened_by = u and created_at > now() - interval '1 day') >= 25 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if p_site is not null then                                                  -- التحقق من الملكية قبل إنشاء أي سجل عميل
    select s.id into sid from public.saas_sites s where s.id = p_site and s.customer_id = public._portal_customer(false);
    if sid is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  end if;
  cid := public._portal_customer(true);
  select email into em from auth.users where id = u;
  insert into public.saas_tickets (kind, subject, body, payload, site_id, customer_id, origin, contact, priority, opened_by)
  values (k, sj, bd, jsonb_build_object('source', 'portal'), sid, cid, null, jsonb_build_object('email', em), case when k = 'billing' then 'high' else 'normal' end, u)
  returning id, num into tid, tnum;
  insert into public.saas_messages (ticket_id, author, body) values (tid, 'customer', case when bd = '' then sj else bd end);
  return jsonb_build_object('ok', true, 'id', tid, 'num', tnum);
end $$;

create or replace function public.portal_ticket_reply(p_ticket uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := public._portal_uid(); bd text := btrim(coalesce(p_body, '')); t public.saas_tickets;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  if char_length(bd) not between 1 and 2000 then return jsonb_build_object('ok', false, 'error', 'bad_body'); end if;
  select * into t from public.saas_tickets where id = p_ticket and opened_by = u;
  if t.id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if (select count(*) from public.saas_messages m join public.saas_tickets x on x.id = m.ticket_id where x.opened_by = u and m.author = 'customer' and m.created_at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  insert into public.saas_messages (ticket_id, author, body) values (t.id, 'customer', bd);
  update public.saas_tickets set last_customer_at = now(), admin_read = false,
         status = case when status in ('waiting', 'resolved') then 'open' else status end
   where id = t.id;
  return jsonb_build_object('ok', true);
end $$;

-- 6) للمزوّد فقط: ربط عميل قائم (مثل أليسوم) بمستخدم Auth — لا ربط تلقائي بالبريد
create or replace function public.saas_admin_link_owner(p_customer uuid, p_uid uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cur uuid;
begin
  if not public.is_saas_admin() then raise exception 'unauthorized' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users where id = p_uid and email_confirmed_at is not null) then return jsonb_build_object('ok', false, 'error', 'user_not_confirmed'); end if;
  select owner_uid into cur from public.saas_customers where id = p_customer;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if cur is not null and cur <> p_uid then return jsonb_build_object('ok', false, 'error', 'already_linked'); end if;
  begin update public.saas_customers set owner_uid = p_uid where id = p_customer;
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'user_has_customer'); end;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.portal_request_site(text, text, text, text, text), public.portal_my_sites(), public.portal_cancel_request(uuid),
  public.portal_my_tickets(), public.portal_open_ticket(text, text, text, uuid), public.portal_ticket_reply(uuid, text), public.saas_admin_link_owner(uuid, uuid) from public, anon;
grant execute on function public.portal_request_site(text, text, text, text, text), public.portal_my_sites(), public.portal_cancel_request(uuid),
  public.portal_my_tickets(), public.portal_open_ticket(text, text, text, uuid), public.portal_ticket_reply(uuid, text), public.saas_admin_link_owner(uuid, uuid) to authenticated;

-- 7) saas_submit المجهول — مُحصَّن (يحلّ مكان hardening-v02-saas-submit.sql؛ الفروق عنه موسومة «D19» و«M3»)
create or replace function public.saas_submit(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  k text := coalesce(p ->> 'kind', 'support');
  subj text := btrim(coalesce(p ->> 'subject', ''));
  bdy text := btrim(coalesce(p ->> 'body', ''));
  org text := public._saas_origin(p ->> 'origin');
  ct jsonb := case when jsonb_typeof(p -> 'contact') = 'object' then p -> 'contact' else '{}'::jsonb end;
  st jsonb := case when jsonb_typeof(p -> 'site') = 'object' then p -> 'site' else '{}'::jsonb end;
  pl jsonb := case when jsonb_typeof(p -> 'payload') = 'object' then p -> 'payload' else '{}'::jsonb end;
  nw jsonb := case when jsonb_typeof(pl -> 'new') = 'object' then pl -> 'new' else null end;
  cfg jsonb := coalesce((select value from public.saas_settings where key = 'submit'), '{}'::jsonb);
  newcap int := greatest(coalesce((cfg ->> 'new_origin_per_hour')::int, 20), 1);
  as_requested boolean := coalesce(cfg ->> 'unknown_origin', 'requested') = 'requested';           -- D19: الافتراضي صار «requested» (كان active)
  sid uuid; cid uuid; tid uuid; tnum bigint; pr text := 'normal'; nsub text; norg text; tsid uuid; sver boolean; owned boolean := false;
begin
  if octet_length(p::text) > 12000 then raise exception 'too_large' using errcode = '22023'; end if;
  if k not in ('site_create', 'site_delete', 'site_delete_cancel', 'domain_request', 'domain_link', 'domain_dns', 'support', 'billing', 'service_activation', 'other') then raise exception 'bad_kind' using errcode = '22023'; end if;
  if char_length(subj) not between 1 and 200 then raise exception 'bad_subject' using errcode = '22023'; end if;
  if char_length(bdy) > 6000 then bdy := left(bdy, 6000); end if;
  if org is null then raise exception 'bad_origin' using errcode = '22023'; end if;
  begin perform public._rl_hit('saas_submit', 60, interval '1 hour');
  exception when others then if sqlerrm = 'rate_limited' then raise exception 'rate_limited' using errcode = '53400'; end if; raise; end;
  if (select count(*) from public.saas_tickets where origin = org and created_at > now() - interval '1 hour') >= 12 then raise exception 'rate_limited' using errcode = '53400'; end if;

  select id, customer_id, verified into sid, cid, sver from public.saas_sites where origin = org;
  if coalesce(sver, false) then
    if (select count(*) from public.saas_tickets t join public.saas_sites s on s.id = t.site_id where s.verified and t.created_at > now() - interval '1 hour') >= 1200 then raise exception 'rate_limited' using errcode = '53400'; end if;
  else
    if (select count(*) from public.saas_tickets t left join public.saas_sites s on s.id = t.site_id where not coalesce(s.verified, false) and t.created_at > now() - interval '1 hour') >= 120 then raise exception 'rate_limited' using errcode = '53400'; end if;
  end if;

  if sid is null then
    if (select count(*) from public.saas_sites where not verified and created_at > now() - interval '1 hour') >= newcap then raise exception 'rate_limited' using errcode = '53400'; end if;
    insert into public.saas_customers (name, email, phone, status)
    values (left(coalesce(nullif(btrim(ct ->> 'name'), ''), nullif(btrim(st ->> 'name'), ''), org), 120), left(ct ->> 'email', 160), left(coalesce(ct ->> 'phone', ct ->> 'wa'), 40), case when as_requested then 'lead' else 'active' end)
    returning id into cid;
    insert into public.saas_sites (customer_id, name, origin, domain, domain_mode, status)
    values (cid, left(coalesce(nullif(btrim(st ->> 'name'), ''), org), 120), org, left(regexp_replace(org, '^https?://', ''), 120), 'own', case when as_requested then 'requested' else 'active' end)
    returning id into sid;
    sver := false;
  else
    update public.saas_sites set last_seen = now() where id = sid;
    if cid is not null then
      owned := exists (select 1 from public.saas_customers where id = cid and owner_uid is not null);
      if not owned then                                                                -- M3: عميل البوابة (owner_uid) لا يُعدَّل من مجهول؛ وبعده تعبئة الفارغ فقط (F3-أ)
        update public.saas_customers set
          email = case when coalesce(email, '') = '' then coalesce(nullif(left(ct ->> 'email', 160), ''), email) else email end,
          phone = case when coalesce(phone, '') = '' then coalesce(nullif(left(coalesce(ct ->> 'phone', ct ->> 'wa'), 40), ''), phone) else phone end
        where id = cid;
      end if;
    end if;
  end if;

  if k = 'site_create' and nw is not null then
    if not coalesce(sver, false) or owned then                                         -- M3: لا مواقع فرعية من أصل غير موثَّق أو لعميل تديره البوابة (الطلب عبر portal_request_site)
      pl := pl || jsonb_build_object('new_blocked', case when owned then 'owner_managed' else 'unverified_origin' end);
    else
      nsub := lower(left(coalesce(nw ->> 'sub', ''), 40)); if nsub = '' then nsub := null; end if;
      norg := public._saas_origin(nw ->> 'url');
      begin
        insert into public.saas_sites (customer_id, name, sub, origin, domain_mode, domain, domain_status, status)
        values (cid, left(coalesce(nullif(btrim(nw ->> 'name'), ''), nsub, 'موقع جديد'), 120), nsub, norg,
                case when nw ->> 'mode' in ('platform', 'own', 'request') then nw ->> 'mode' else 'platform' end,
                left(nw ->> 'domain', 120), case when nw ->> 'mode' in ('own', 'request') then 'requested' else 'none' end, 'requested')
        returning id into sid;
      exception when unique_violation then
        select id into sid from public.saas_sites where (sub = nsub or origin = norg) and status <> 'deleted' and customer_id is not distinct from cid limit 1;
        if sid is null then sid := (select id from public.saas_sites where origin = org); pl := pl || jsonb_build_object('target_unverified', true); end if;
      end;
    end if;
  elsif nullif(pl ->> 'target_origin', '') is not null and public._saas_origin(pl ->> 'target_origin') is not null then
    select id into tsid from public.saas_sites where origin = public._saas_origin(pl ->> 'target_origin') and customer_id is not distinct from cid;
    if tsid is not null then sid := tsid;
    else pl := pl || jsonb_build_object('target_unverified', true); end if;
  end if;

  if k in ('site_delete') then pr := 'high'; elsif k = 'billing' then pr := 'high'; end if;
  insert into public.saas_tickets (kind, subject, body, payload, site_id, customer_id, origin, contact, priority)   -- opened_by يبقى null: التذكرة مجهولة
  values (k, left(subj, 200), bdy, pl, sid, cid, org, ct, pr)
  returning id, num into tid, tnum;
  insert into public.saas_messages (ticket_id, author, body) values (tid, 'customer', case when bdy = '' then subj else bdy end);
  return jsonb_build_object('id', tid, 'num', tnum, 'status', 'new');
end $$;

-- 8) «مساحة عملي» (My Workspace): قائمة متاجر الحساب بحالتها الفعلية + فتح لوحة متجر بعد تحقق الخادم من الملكية. لا جداول جديدة ولا تغيير لما سبق.
--    portal_workspace: لا تُرجع origin أبداً (الأصل لا يخرج إلا من portal_site_open عند الضغط)، ولا api_token/notes/dns/plan/host/source/ai_*/cf_*.
--       حقل reason لا يظهر إلا لمرحلة «waiting» وهو آخر رسالة ظاهرة للتاجر من الفريق (ليست داخلية ولا نظامية) — نفس ما يراه في «حسابي».
--       kind (physical|digital) من حمولة آخر تذكرة site_create (ما اختاره التاجر وقت الطلب)؛ قيمة «ask» لا تُرجَع. waiting = عدد تذاكر التاجر التي تنتظر ردّه (للجرس).
--    portal_site_open: الملكية من auth.uid() ← saas_customers.owner_uid؛ موقع غيري أو غير موجود ⇒ not_found بلا فرق (لا كشف وجود)؛ مرحلة غير «ready» ⇒ suspended/not_ready.
create or replace function public.portal_workspace() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := public._portal_uid(); r jsonb; n int;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  select coalesce(jsonb_agg(q.x order by q.created desc), '[]'::jsonb) into r from (
    select s.created_at as created,
           jsonb_strip_nulls(jsonb_build_object(
             'id', s.id, 'name', s.name, 'stage', st.stage,
             'kind', case when tk.skind in ('physical', 'digital') then tk.skind end,
             'domain_mode', s.domain_mode,
             'domain', coalesce(nullif(s.domain, ''), case when st.stage = 'ready' then substring(s.origin from '^https://([^/:]+)') end),
             'domain_status', s.domain_status,
             'created_at', s.created_at, 'activated_at', s.activated_at,
             'reason', case when st.stage = 'waiting' then msg.body end)) as x
      from public.saas_sites s
      join public.saas_customers c on c.id = s.customer_id
      left join lateral (select t.id, t.status, t.payload -> 'new' ->> 'kind' as skind
                           from public.saas_tickets t where t.site_id = s.id and t.kind = 'site_create' order by t.created_at desc limit 1) tk on true
      cross join lateral (select public._portal_stage(s.status, tk.status, s.origin) as stage) st
      left join lateral (select left(m.body, 400) as body from public.saas_messages m
                          where m.ticket_id = tk.id and not m.internal and m.author not in ('customer', 'system') order by m.created_at desc limit 1) msg on true
     where c.owner_uid = u and st.stage <> 'cancelled'
     order by s.created_at desc limit 50) q;
  select count(*) into n from public.saas_tickets t where t.opened_by = u and t.status = 'waiting';
  return jsonb_build_object('ok', true, 'sites', r, 'waiting', n);
end $$;

create or replace function public.portal_site_open(p_site uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u uuid := public._portal_uid(); r record; st text;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  if u is null then return jsonb_build_object('ok', false, 'error', 'email_not_confirmed'); end if;
  select s.status as sstatus, s.origin as sorigin, tk.status as tstatus into r
    from public.saas_sites s
    join public.saas_customers c on c.id = s.customer_id and c.owner_uid = u
    left join lateral (select t.status from public.saas_tickets t where t.site_id = s.id and t.kind = 'site_create' order by t.created_at desc limit 1) tk on true
   where s.id = p_site;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  st := public._portal_stage(r.sstatus, r.tstatus, r.sorigin);
  if st = 'suspended' then return jsonb_build_object('ok', false, 'error', 'suspended'); end if;
  if st <> 'ready' then return jsonb_build_object('ok', false, 'error', 'not_ready'); end if;
  return jsonb_build_object('ok', true, 'origin', r.sorigin);
end $$;
revoke all on function public.portal_workspace(), public.portal_site_open(uuid) from public, anon;
grant execute on function public.portal_workspace(), public.portal_site_open(uuid) to authenticated;

-- ════════════════════════════════════════════════════════════════════
-- ROLLBACK (يدوي، عند الحاجة فقط): احذف دوال البوابة، وأعد saas_submit من hardening-v02-saas-submit.sql أو platform/sql/schema.sql (169-230)،
-- ثم (اختياري) احذف العمودين: لا يحتاجان حذفاً لأن لا شيء يقرؤهما غير دوال البوابة.
--   drop function if exists public.portal_request_site(text,text,text,text,text), public.portal_my_sites(), public.portal_cancel_request(uuid),
--     public.portal_my_tickets(), public.portal_open_ticket(text,text,text,uuid), public.portal_ticket_reply(uuid,text), public.portal_workspace(), public.portal_site_open(uuid),
--     public.saas_admin_link_owner(uuid,uuid), public._portal_stage(text,text,text), public._portal_customer(boolean), public._portal_uid();
-- ════════════════════════════════════════════════════════════════════
