-- فحص F8 (قراءة فقط): كل بريد مميّز يجب أن يقابله صف في auth.users، وإلا استطاع غريب تسجيله بالبريد نفسه فيرث الدور
-- (الأدوار تُطابَق بمطالبة البريد في JWT لا بـuid). النتيجة المقبولة: 0 صف. شغّله بصلاحية postgres/service_role على Beta ثم الحي.
-- لكل صف مُرجَع: سجّل الحساب مسبقاً بالبريد نفسه (وأكّده) أو أزل الصف المميّز، قبل فتح التسجيل العام للحسابات الجديدة (M2).
with priv as (
  select 'admins'      as src, lower(email) as email from public.admins
  union all select 'saas_admins', lower(email) from public.saas_admins
  union all select 'staff',       lower(email) from public.staff where coalesce(active, true)
  union all select 'hub_members', lower(email) from public.hub_members
)
select p.src, p.email,
       case when u.id is null then 'بلا حساب — قابل للتسجيل بهذا البريد'
            when u.email_confirmed_at is null then 'حساب غير مؤكَّد — قابل للاستيلاء قبل التأكيد' end as problem
from priv p left join auth.users u on lower(u.email) = p.email
where u.id is null or u.email_confirmed_at is null
order by p.src, p.email;
