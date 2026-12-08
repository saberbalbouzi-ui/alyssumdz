-- ════════════════════════════════════════════════════════════════════
-- hardening-v02 (M0 لبوابة SDP) — ترقية idempotent. لا تعيد تشغيل hardening-v01b.sql؛ هذا الملف ترقية جديدة مستقلة.
-- لم يُطبَّق على أي بيئة حيّة (التطبيق بإذن المالك: Beta أولاً، ثم الحي، مع حارس md5: platform/supabase/scripts/guard-fn-md5.sh).
-- المحتوى (كلّه create or replace / add if not exists، بلا حذف بيانات، بلا تغيير في صلاحيات الدوال القائمة):
--   F7  is_saas_admin() يشترط _aal_ok() كما is_admin()   (آمن لمن لا يملك MFA: _aal_ok تعيد true له)
--   F5  عدّاد فشل لا يُتراجَع مع الاستثناء (تسلسل PostgreSQL: nextval/setval لا يُتراجَعان) لمفتاح المحرر ومفتاح الخبير،
--       فتتصاعد التبطئة فعلاً دون تغيير عقد الاستجابة (ما زال 'forbidden' / 'bad_key' استثناءً كما يقرأه editor/cloud.js)؛
--       وruqya_portal_claim2: رابط غير صالح يُرجَع قيمة {ok:false,error:'invalid_link'} فيُحتسب في rate_hits (أصلحت ruqya-patient لتقرأها).
--   F4  expert_contact/review/report: موقع «مسجَّل» = موقع موثَّق (saas_sites.verified). الموقع الذي أنشأه saas_submit المجهول
--       لا يُوثَّق؛ ويُوثَّق تلقائياً كل موقع يُعدَّل/يُنشأ بجلسة مزوّد (is_saas_admin) أو service_role/postgres. الموجود اليوم يُوثَّق (توافق).
-- ملاحظة D19: saas_submit لا يُمَسّ هنا إطلاقاً (انظر hardening-v02-saas-submit.sql المعلَّق بالقرار).
-- ملاحظة الانجراف: ملفات التعريف الأساسية (platform/sql/schema.sql، supabase/ruqya.sql، editor.sql، experts.sql) لم تُعدَّل؛
--   التثبيت الجديد = الملفات الأساسية ثم هذا الملف (ويجب أن يأتي بعد roles.sql لأن is_saas_admin تستدعي _aal_ok).
-- ════════════════════════════════════════════════════════════════════

-- ═══ F7: المزوّد يخضع لشرط MFA مثل المالك ═══
create or replace function public.is_saas_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.saas_admins where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))) and public._aal_ok();
$$;

-- ═══ F5: عدّاد فشل غير تعاملي (nextval/setval لا يُتراجَعان مع الاستثناء، بخلاف INSERT) ═══
-- نافذة «متدحرجة مقطّعة» (tumbling): رقم النافذة في تسلسل، والعدّ في تسلسل آخر؛ تصفير عند تبدّل النافذة. عالمي لكل نوع (لا IP).
create sequence if not exists editor.nt_editor_win;  create sequence if not exists editor.nt_editor_cnt;
create sequence if not exists editor.nt_expert_win;  create sequence if not exists editor.nt_expert_cnt;
create or replace function editor._nt_fail(p_kind text, p_win_secs int default 600) returns int
language plpgsql security definer set search_path = editor, public as $$
declare b bigint := floor(extract(epoch from clock_timestamp()) / greatest(p_win_secs, 1))::bigint; cur bigint; n bigint;
begin
  if p_kind not in ('editor', 'expert') then raise exception 'bad_kind'; end if;
  execute format('select last_value from editor.%I', 'nt_' || p_kind || '_win') into cur;
  if cur is distinct from b then
    perform setval(format('editor.%I', 'nt_' || p_kind || '_win')::regclass, b);
    perform setval(format('editor.%I', 'nt_' || p_kind || '_cnt')::regclass, 1, false);
  end if;
  execute format('select nextval(%L::regclass)', format('editor.%I', 'nt_' || p_kind || '_cnt')) into n;
  return (n - 1)::int;                                  -- عدد الإخفاقات السابقة في النافذة الحالية
end $$;
revoke all on function editor._nt_fail(text, int) from public, anon, authenticated;

create or replace function editor._auth(k text) returns void language plpgsql security definer set search_path = editor, public, extensions as $$
declare h text; n int;
begin
  select key_hash into h from editor.keys where id = 1;
  if h is null or k is null or encode(digest(k, 'sha256'), 'hex') <> h then
    n := editor._nt_fail('editor', 600);                -- يبقى بعد التراجع (تسلسل) ⇒ التبطئة تتصاعد فعلاً حتى 2ث
    perform pg_sleep(least(0.3 + n * 0.05, 2)); raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;

create or replace function public._ex_auth(eid uuid, k text) returns public.experts_profiles language plpgsql security definer set search_path = public as $$
declare e public.experts_profiles; n int;
begin
  select * into e from public.experts_profiles where id = eid and key_hash = public._ex_hash(k);
  if e.id is null then n := editor._nt_fail('expert', 600); perform pg_sleep(least(0.4 + n * 0.05, 2)); raise exception 'bad_key' using errcode = '42501'; end if; return e;
end $$;

-- رابط التأكيد غير الصالح: يُرجَع قيمة (لا استثناء) كي لا يُتراجَع إدراج rate_hits الذي سبقه. عقد النجاح وbad_pin كما هو.
create or replace function public.ruqya_portal_claim2(p_token text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_uid uuid := auth.uid(); v_l public.ruqya_portal_links; v_old bigint; v_prov text;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  perform public._rl_hit('ruqya_claim', 10, interval '10 minutes');
  select * into v_l from public.ruqya_portal_links where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') for update;
  if not found or v_l.used_at is not null or v_l.expires_at < now() or v_l.attempts >= 5 or v_l.pin_hash is null then return jsonb_build_object('ok', false, 'error', 'invalid_link'); end if;
  if v_l.pin_hash is distinct from encode(digest(coalesce(p_token, '') || ':' || regexp_replace(coalesce(p_pin, ''), '[^0-9]', '', 'g'), 'sha256'), 'hex') then
    update public.ruqya_portal_links set attempts = attempts + 1, expires_at = case when attempts + 1 >= 5 then now() else expires_at end where id = v_l.id;
    return jsonb_build_object('ok', false, 'error', 'bad_pin', 'left', greatest(0, 5 - (v_l.attempts + 1)));
  end if;
  select booking_id into v_old from public.ruqya_portal_accounts where user_id = v_uid;
  if v_old is not null and v_old <> v_l.booking_id then raise exception 'account_already_linked'; end if;
  select coalesce(raw_app_meta_data ->> 'provider', '') into v_prov from auth.users where id = v_uid;
  insert into public.ruqya_portal_accounts (user_id, booking_id, provider) values (v_uid, v_l.booking_id, v_prov) on conflict (user_id) do nothing;
  update public.ruqya_portal_links set used_at = now(), used_by = v_uid where id = v_l.id;
  return jsonb_build_object('ok', true);
end $$;

-- ═══ F4: الموقع «المسجَّل» للخبراء = موقع موثَّق ═══
-- التوثيق: عمود saas_sites.verified. الموجود قبل هذه الترقية يُوثَّق دفعة واحدة (حفاظاً على عمل المتاجر الحالية) — راجع بعدها
-- المواقع المشبوهة بـ platform/supabase/scripts/review-unverified-sites.sql (قراءة فقط). الجديد المنشأ بـsaas_submit المجهول: غير موثَّق.
alter table public.saas_sites add column if not exists verified boolean;
update public.saas_sites set verified = true where verified is null;            -- أول تطبيق فقط (لا يمسّ ما وُثِّق/أُلغي توثيقه لاحقاً)
alter table public.saas_sites alter column verified set default false;
alter table public.saas_sites alter column verified set not null;

create or replace function public._saas_site_verify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_saas_admin() or coalesce(auth.jwt() ->> 'role', '') = 'service_role' or session_user in ('postgres', 'supabase_admin') then new.verified := true;
  elsif tg_op = 'UPDATE' then new.verified := old.verified;        -- لا يستطيع غير المزوّد تغيير التوثيق (يشمل saas_submit: لا يوثّق)
  end if;
  return new;
end $$;
revoke all on function public._saas_site_verify() from public, anon, authenticated;
drop trigger if exists saas_sites_verify on public.saas_sites;
create trigger saas_sites_verify before insert or update on public.saas_sites for each row execute function public._saas_site_verify();

create or replace function public._ex_site(o text) returns uuid language sql stable security definer set search_path = public as $$
  select id from public.saas_sites where origin = public._saas_origin(o) and verified and status in ('active', 'provisioning', 'requested') limit 1
$$;
