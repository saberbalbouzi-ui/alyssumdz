-- ════════════════════════════════════════════════════════════════════
-- hardening-v02-saas-submit — معلَّق بقرار D19 (مصير saas_submit). **لا يُطبَّق افتراضياً ولا يدخل hardening-v02.sql.**
-- يُطبَّق بعد hardening-v02.sql (يعتمد على saas_sites.verified)، وبعد قرار المالك، وبعد اختبار Beta بحزم قائمة.
-- لم يُطبَّق على أي بيئة حيّة. اختباراته: docs/architecture/sdp-gateway/execution-evidence/path-b/ (t2-golden-saas-submit.sql + run-m0.sh).
--
-- ما يغيّره (مرتبةً بالخطر على التوافق، الأقل أولاً):
--  1) F3-أ  لا كتابة فوق بريد/هاتف عميل قائم: تعبئة الحقل الفارغ فقط (كانت: يكتب فوق دائماً).
--  2) F3-ب  payload.target_origin لا يربط التذكرة بموقع عميل آخر: يُقبل فقط إن كان الموقع الهدف لعميل المرسل نفسه؛
--           وإلا تبقى التذكرة على موقع المرسل وتُوسَم payload.target_unverified=true (لا يُرفض الطلب).
--  3) F3-ج  حدود المعدّل: «أصول جديدة» بسطل خاص (افتراضي 20/ساعة عالمياً) + سقف عام للمواقع الموثَّقة (1200/ساعة)
--           + سقف للمواقع غير الموثَّقة (120/ساعة) + لكل IP عبر _rl_hit عند توفر ترويسته. استنزاف المهاجم لا يمسّ تاجراً موثَّقاً.
--  4) D19   (مفتاح تهيئة، الافتراضي = السلوك الحالي): saas_settings['submit'].unknown_origin = 'active' (افتراضي، كما اليوم)
--           أو 'requested' (الموقع المنشأ تلقائياً من أصل مجهول يُنشأ بحالة «requested» والعميل 'lead' فلا يظهر «نشطاً»).
--           الأثر عند 'requested': أول تذكرة دعم من متجر لم يُسجَّل بعد تُنشئ موقعاً بانتظار موافقة المزوّد بدل «نشط» تلقائياً؛
--           قد يعرض المتجر حالة «بانتظار التفعيل» (saas_site_status.status='requested') حتى يوافق المزوّد — اختبره على Beta قبل التفعيل.
--  لا يغيّر: عقد الاستجابة {id,num,status}، أنواع التذاكر، الحدّ 12/ساعة لكل أصل، رسائل الأخطاء، سلوك site_create.
-- التراجع: أعد create or replace لتعريف saas_submit من platform/sql/schema.sql (السطور 169-230).
-- ════════════════════════════════════════════════════════════════════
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
  as_requested boolean := coalesce(cfg ->> 'unknown_origin', 'active') = 'requested';
  sid uuid; cid uuid; tid uuid; tnum bigint; pr text := 'normal'; nsub text; norg text; tsid uuid; sver boolean;
begin
  if octet_length(p::text) > 12000 then raise exception 'too_large' using errcode = '22023'; end if;
  if k not in ('site_create', 'site_delete', 'site_delete_cancel', 'domain_request', 'domain_link', 'domain_dns', 'support', 'billing', 'service_activation', 'other') then raise exception 'bad_kind' using errcode = '22023'; end if;
  if char_length(subj) not between 1 and 200 then raise exception 'bad_subject' using errcode = '22023'; end if;
  if char_length(bdy) > 6000 then bdy := left(bdy, 6000); end if;
  if org is null then raise exception 'bad_origin' using errcode = '22023'; end if;
  begin perform public._rl_hit('saas_submit', 60, interval '1 hour');                -- لكل IP (لا يُطبَّق بلا ترويسة IP، كبقية الدوال)
  exception when others then if sqlerrm = 'rate_limited' then raise exception 'rate_limited' using errcode = '53400'; end if; raise; end;
  if (select count(*) from public.saas_tickets where origin = org and created_at > now() - interval '1 hour') >= 12 then raise exception 'rate_limited' using errcode = '53400'; end if;

  select id, customer_id, verified into sid, cid, sver from public.saas_sites where origin = org;
  -- سقف عام لكل فئة (بدل السقف الواحد 120): الموثَّقة لا يزاحمها المجهول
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
  else
    update public.saas_sites set last_seen = now() where id = sid;
    if cid is not null then                                                           -- F3-أ: تعبئة الفارغ فقط
      update public.saas_customers set
        email = case when coalesce(email, '') = '' then coalesce(nullif(left(ct ->> 'email', 160), ''), email) else email end,
        phone = case when coalesce(phone, '') = '' then coalesce(nullif(left(coalesce(ct ->> 'phone', ct ->> 'wa'), 40), ''), phone) else phone end
      where id = cid;
    end if;
  end if;

  if k = 'site_create' and nw is not null then
    nsub := lower(left(coalesce(nw ->> 'sub', ''), 40)); if nsub = '' then nsub := null; end if;
    norg := public._saas_origin(nw ->> 'url');
    begin
      insert into public.saas_sites (customer_id, name, sub, origin, domain_mode, domain, domain_status, status)
      values (cid, left(coalesce(nullif(btrim(nw ->> 'name'), ''), nsub, 'موقع جديد'), 120), nsub, norg,
              case when nw ->> 'mode' in ('platform', 'own', 'request') then nw ->> 'mode' else 'platform' end,
              left(nw ->> 'domain', 120), case when nw ->> 'mode' in ('own', 'request') then 'requested' else 'none' end, 'requested')
      returning id into sid;
    exception when unique_violation then
      select id into sid from public.saas_sites where (sub = nsub or origin = norg) and status <> 'deleted' and customer_id is not distinct from cid limit 1;   -- F3-ب: لا ربط بموقع عميل آخر
      if sid is null then sid := (select id from public.saas_sites where origin = org); pl := pl || jsonb_build_object('target_unverified', true); end if;
    end;
  elsif nullif(pl ->> 'target_origin', '') is not null and public._saas_origin(pl ->> 'target_origin') is not null then
    select id into tsid from public.saas_sites where origin = public._saas_origin(pl ->> 'target_origin') and customer_id is not distinct from cid;   -- F3-ب
    if tsid is not null then sid := tsid;
    else pl := pl || jsonb_build_object('target_unverified', true); end if;            -- يبقى على موقع المرسل (sid) ويُوسَم
  end if;

  if k in ('site_delete') then pr := 'high'; elsif k = 'billing' then pr := 'high'; end if;
  insert into public.saas_tickets (kind, subject, body, payload, site_id, customer_id, origin, contact, priority)
  values (k, left(subj, 200), bdy, pl, sid, cid, org, ct, pr)
  returning id, num into tid, tnum;
  insert into public.saas_messages (ticket_id, author, body) values (tid, 'customer', case when bdy = '' then subj else bdy end);
  return jsonb_build_object('id', tid, 'num', tnum, 'status', 'new');
end $$;
