-- ربط مستخدم SABYOR بمستأجر المنصة (لـ scout-proxy). طُبِّق على المشروع الحيّ بإذن المالك الصريح (2026-12-21).
-- المفتاح مشفَّر (AES-GCM) عند الوسيط؛ الجدول مغلق على الجميع إلا service_role (RLS مفعّلة بلا سياسات).
create table if not exists public.scout_tenants (
  user_id uuid primary key,
  tenant_id bigint not null unique,
  key_enc text not null,
  created_at timestamptz not null default now()
);
alter table public.scout_tenants enable row level security;
revoke all on public.scout_tenants from anon, authenticated;
