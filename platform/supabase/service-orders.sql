-- service-orders.sql — جدول طلبات خدمات SABYOR (صفحة «تنفيذ الخدمات» في لوحة المدير العام).
-- **غير مُطبَّق على أي قاعدة حيّة**: يُختبر محلياً فقط (PostgreSQL 16) ويلزم موافقة صريحة قبل أي تطبيق على Supabase الحي.
-- قابل لإعادة التشغيل (idempotent). جدول واحد جديد؛ لا يمسّ أي جدول أو دالة قائمة ولا بيانات ALYSSUM.
-- الصلاحية: المديرون فقط (is_saas_admin) قراءةً وكتابةً؛ لا وصول لـanon. إنشاء الطلبات من بوابة العميل مرحلة لاحقة (لا سياسة إدراج للعملاء هنا).
-- stage = معرّف مرحلة من سير العمل المحفوظ في إعداد fulfilment (لا قيد عليه هنا لأن المراحل قابلة للتخصيص)؛ status مشتقة منه في اللوحة.

create table if not exists public.saas_service_orders (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique check (ref ~ '^SRV-[0-9]{4,8}$'),
  customer_id uuid references public.saas_customers (id) on delete set null,
  client_name text not null default '' check (char_length(client_name) <= 160),
  service_id text not null check (char_length(service_id) between 1 and 60),
  service_name text not null default '' check (char_length(service_name) <= 160),
  status text not null default 'new' check (status in ('new', 'prep', 'doing', 'review', 'delivered', 'cancelled')),
  stage text not null default 'recv' check (char_length(stage) between 1 and 40),
  assignee text not null default '' check (char_length(assignee) <= 80),
  due_at timestamptz,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists saas_service_orders_created_idx on public.saas_service_orders (created_at desc);
create index if not exists saas_service_orders_status_idx on public.saas_service_orders (status, created_at desc);
alter table public.saas_service_orders enable row level security;
revoke all on public.saas_service_orders from anon, authenticated;
grant select, insert, update, delete on public.saas_service_orders to authenticated;
drop policy if exists "saas admin all" on public.saas_service_orders;
create policy "saas admin all" on public.saas_service_orders for all to authenticated using (public.is_saas_admin()) with check (public.is_saas_admin());
