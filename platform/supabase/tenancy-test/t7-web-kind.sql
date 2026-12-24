-- المجموعة 7 (TASK 02): نوع الموقع «web» في portal_request_site. يُشغَّل بمراحل عبر GUC tt.phase: before | after | rolled.
-- يعمل على نسختي الدالة (portal-core الحية، وtenancy-core المرشحة) لأن الفحوص كلها على رموز الخطأ/الحمولة لا على الحدود.
do $t$ declare r jsonb; ph text := current_setting('tt.phase'); n bigint; v text; begin
  if ph = 'before' then
    perform tt.as('W5'); r := public.portal_request_site('Web Before', 'webbefore', 'web');
    perform tt.ok('K0', 'قبل التطبيق: النوع web يُرفض bad_kind (السلوك الحي الحالي)', r->>'error' = 'bad_kind', r::text);
    perform tt.as('W5'); r := public.portal_request_site('Phys Before', 'physbefore', 'physical');
    perform tt.ok('K0', 'قبل التطبيق: physical يعمل (مرجع المقارنة)', coalesce((r->>'ok')::boolean, false), r::text);
  elsif ph = 'after' then
    perform tt.as('W1'); r := public.portal_request_site('Web One', 'webone', 'web');
    perform tt.ok('K1', 'بعد التطبيق: web يُقبل وينشئ طلب موقع', coalesce((r->>'ok')::boolean, false) and r->>'site_id' is not null, r::text);
    v := tt.q(format($$select count(*) from public.saas_tickets where site_id = %L and kind = 'site_create' and payload->'new'->>'kind' = 'web'$$, r->>'site_id'));
    perform tt.ok('K1', 'حمولة التذكرة تحمل kind=web (لا شيء آخر يتغير في بنية الطلب)', v = '1', v);
    v := tt.q(format($$select count(*) from public.saas_sites where id = %L and status = 'requested' and name = 'Web One'$$, r->>'site_id'));
    perform tt.ok('K1', 'صف الموقع بحالة requested وباسمه (لا إنشاء ملفات ولا تفعيل تلقائي)', v = '1', v);
    perform tt.as('W2'); r := public.portal_request_site('Phys Two', 'phystwo', 'physical');
    perform tt.ok('K2', 'physical يعمل بعد التطبيق كما كان', coalesce((r->>'ok')::boolean, false), r::text);
    perform tt.as('W3'); r := public.portal_request_site('Dig Three', 'digthree', 'digital');
    perform tt.ok('K2', 'digital يعمل بعد التطبيق كما كان', coalesce((r->>'ok')::boolean, false), r::text);
    perform tt.as('W4'); r := public.portal_request_site('Ask Four', 'askfour', 'ask');
    perform tt.ok('K2', 'ask يعمل بعد التطبيق كما كان', coalesce((r->>'ok')::boolean, false), r::text);
    perform tt.as('W4'); r := public.portal_request_site('Bad Kind', 'badkindx', 'WEB');
    perform tt.ok('K3', 'WEB بأحرف كبيرة يُرفض bad_kind (المقارنة حساسة للحالة كبقية الأنواع)', r->>'error' = 'bad_kind', r::text);
    perform tt.as('W4'); r := public.portal_request_site('Bad Kind', 'badkindy', 'webshop');
    perform tt.ok('K3', 'نوع قريب (webshop) يُرفض bad_kind', r->>'error' = 'bad_kind', r::text);
    perform tt.as('W4'); r := public.portal_request_site('Bad Kind', 'badkindz', 'bad-kind');
    perform tt.ok('K3', 'نوع عشوائي يُرفض bad_kind', r->>'error' = 'bad_kind', r::text);
    perform tt.as('W4'); r := public.portal_request_site('Bad Kind', 'badkindw', '');
    perform tt.ok('K3', 'نوع فارغ يعود إلى ask (لا يتحول إلى web)', r->>'error' is distinct from 'bad_kind', r::text);
    perform tt.as('W1'); r := public.portal_workspace();
    v := (select x->>'kind' from jsonb_array_elements(r->'sites') x where x->>'name' = 'Web One');
    perform tt.ok('K6', 'مساحة التاجر: موقع web يُعرض بنوعه kind=web', v = 'web', r::text);
    perform tt.as('W2'); r := public.portal_workspace();
    v := (select x->>'kind' from jsonb_array_elements(r->'sites') x where x->>'name' = 'Phys Two');
    perform tt.ok('K6', 'مساحة التاجر: physical يُعرض كما كان', v = 'physical', r::text);
    perform tt.as('W4'); r := public.portal_workspace();
    perform tt.ok('K6', 'مساحة التاجر: نوع ask (غير مؤكد) لا يُرجَع ولا يظهر مفتاح kind', exists (select 1 from jsonb_array_elements(r->'sites') x where x->>'name' = 'Ask Four' and not (x ? 'kind')), r::text);
    perform tt.anon();
    begin perform public.portal_request_site('Anon Web', 'anonweb', 'web'); n := 0;
    exception when insufficient_privilege then n := 1; end;
    perform tt.ok('K4', 'الزائر المجهول (anon) لا يملك صلاحية تنفيذ الدالة أصلاً ⇒ لا يطلب موقع web (منح الدالة لم يتغيّر)', n = 1, n::text);
  elsif ph = 'rolled' then
    perform tt.as('W6'); r := public.portal_request_site('Web After Rollback', 'webrolled', 'web');
    perform tt.ok('K5', 'بعد التراجع: web يُرفض bad_kind من جديد', r->>'error' = 'bad_kind', r::text);
    v := tt.q($$select count(*) from public.saas_tickets where kind = 'site_create' and payload->'new'->>'kind' = 'web'$$);
    perform tt.ok('K5', 'بعد التراجع: تذكرة web المُنشأة سابقاً باقية (لا حذف بيانات)', v = '1', v);
    perform tt.as('W1'); r := public.portal_workspace();
    perform tt.ok('K5', 'بعد التراجع: مساحة التاجر لا تُظهر kind للموقع web (السلوك السابق) والموقع نفسه باقٍ', exists (select 1 from jsonb_array_elements(r->'sites') x where x->>'name' = 'Web One' and not (x ? 'kind')), r::text);
  end if;
end $t$;
