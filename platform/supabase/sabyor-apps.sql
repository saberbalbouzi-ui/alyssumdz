-- ربط مستخدم SABYOR بمفتاح كل تطبيق من SABYOR Apps (لـ sabyor-apps-proxy). ملف للمراجعة فقط: لا يُطبَّق على أي مشروع دون إذن مستقل صريح من المالك.
-- المفتاح مشفَّر (AES-GCM) عند الوسيط بسرّ مستقل SABYOR_APPS_KEY_SECRET؛ الجدولان مغلقان على الجميع إلا service_role (RLS مفعّلة بلا سياسات).
-- المستأجر نفسه لمستخدم Product Scout (scout_tenants): لا مستأجران لمستخدم واحد، والرصيد المركزي واحد.
create table if not exists public.sabyor_app_keys (
  user_id uuid not null,
  app text not null check (app in ('verify')),
  tenant_id bigint not null,
  key_enc text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, app),
  unique (tenant_id, app)
);
alter table public.sabyor_app_keys enable row level security;
revoke all on public.sabyor_app_keys from anon, authenticated;

-- تدقيق الطلبات الأمنية (سطر لكل طلب). بلا رموز ولا مفاتيح ولا بريد. path للمسارات المسموحة فقط ('-' للمرفوض).
create table if not exists public.sabyor_app_audit (
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id uuid,
  app text,
  method text,
  path text,
  status int,
  outcome text check (outcome in ('ok','denied','rate_limited','auth_failed','provision_failed','upstream_failed','bad_request'))
);
create index if not exists sabyor_app_audit_user_at on public.sabyor_app_audit (user_id, at desc);
alter table public.sabyor_app_audit enable row level security;
revoke all on public.sabyor_app_audit from anon, authenticated;

-- ترتيب النشر: عند أول استعمال لمستخدم جديد تسجّل الدالة مستأجره في scout_tenants بـ key_enc = '' (لا مفتاح Scout بعد). تم تعديل scout-proxy (core.js + index.ts)
-- ليصدر مفتاح Scout على المستأجر القائم عند رؤية key_enc فارغاً؛ **انشر scout-proxy المحدَّث قبل sabyor-apps-proxy**.
