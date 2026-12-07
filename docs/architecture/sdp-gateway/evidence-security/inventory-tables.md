| `public.admin_kv` | authenticated SIU- | RLS: `is_admin()` (aal2 إن وُجد MFA) + `has_perm()` للموظفين بحسب الصلاحية | سليم — مُختبَر T1/T1b: A/B/anon = 0 صفوف؛ agent يقرأ orders فقط؛ مالك MFA@aal1 = 0 |
| `public.agent_questions` | authenticated S-U- | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `public.audit_log` | authenticated S--- | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `public.customers` | authenticated S--- | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `public.expert_categories` | authenticated SIUD | RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**) | سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة |
| `public.expert_contacts` | authenticated SIUD | RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**) | سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة |
| `public.expert_reports` | authenticated SIUD | RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**) | سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة |
| `public.expert_reviews` | authenticated SIUD | RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**) | سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة |
| `public.experts_profiles` | authenticated SIUD | RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**) | سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة |
| `public.orders` | authenticated SI-D | RLS: `is_admin()` (aal2 إن وُجد MFA) + `has_perm()` للموظفين بحسب الصلاحية | سليم — مُختبَر T1/T1b: A/B/anon = 0 صفوف؛ agent يقرأ orders فقط؛ مالك MFA@aal1 = 0 |
| `public.owner_inbox` | authenticated SIUD | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `public.owner_inbox_log` | authenticated S--- | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `public.owner_inbox_tokens` | authenticated S--- | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `public.presence` | authenticated S--- | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `public.promo_codes` | authenticated SIUD | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `public.ruqya_blocks` | authenticated SIUD | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `public.ruqya_bookings` | authenticated SIUD | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `public.ruqya_portal_accounts` | authenticated S--- | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `public.ruqya_portal_links` | authenticated S--- | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `public.ruqya_visits` | authenticated SIUD | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `public.ruqya_warnings` | authenticated SIUD | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `public.saas_ai_usage` | authenticated S--- | RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**) | سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة |
| `public.saas_carrier_fixes` | authenticated SIUD | RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**) | سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة |
| `public.saas_customers` | authenticated SIUD | RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**) | سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة |
| `public.saas_messages` | authenticated SIUD | RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**) | سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة |
| `public.saas_outbox` | authenticated SIUD | RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**) | سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة |
| `public.saas_plans` | authenticated SIUD | RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**) | سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة |
| `public.saas_settings` | authenticated SIUD | RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**) | سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة |
| `public.saas_sites` | authenticated SIUD | RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**) | سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة |
| `public.saas_tickets` | authenticated SIUD | RLS: `is_saas_admin()` فقط (بريد JWT ∈ saas_admins، **بلا aal**) | سليم لـA/B/anon/موظف/مالك المتجر (T1: 0 صفوف/ممنوع)؛ **F7**: لا MFA لمدير المنصة |
| `public.visits` | authenticated S--- | RLS: `is_admin()` (جدول admins + aal2 عند MFA) | سليم — مُختبَر T1/T1b: A/B/anon/موظف/مزوّد = 0 صفوف أو ممنوع؛ **F8**: يعتمد على مطالبة البريد |
| `storage.objects` | anon SIUD · authenticated SIUD | RLS: سياسة إدخال واحدة editor_upload (bucket=editor + منحة 10 دقائق من editor.can_upload). لا سياسة قراءة/تعديل/حذف ⇒ ممنوعة | سليم — مُختبَر: anon وA يُرفضان في tenants/editor بلا منحة (S7) |
