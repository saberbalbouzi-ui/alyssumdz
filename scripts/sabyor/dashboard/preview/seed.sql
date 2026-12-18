-- بيانات اختبار لبيئة المعاينة المحلية فقط (قاعدة مبنية من ملفات المستودع في مجلد مؤقت). لا تُشغَّل على الإنتاج أبداً.
-- كل الأسماء تحمل «(اختبار)» والنطاقات .test؛ تُحذف صفوف المالك (ALYSSUM) المزروعة من schema.sql لأن المعاينة لمنصة Sabyor وحدها.
delete from saas_outbox; delete from saas_tickets; delete from saas_sites; delete from saas_customers; delete from saas_admins;
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-4000-8000-0000000000a1', 'admin@sabyor.test', now());
insert into saas_admins (email, name, role) values ('admin@sabyor.test', 'مدير اختبار', 'owner');
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-4000-8000-0000000000b1', 'notadmin@sabyor.test', now());

insert into saas_customers (id, name, email, phone, plan, status, notes) values
 ('c0000000-0000-4000-8000-000000000001', 'بوتيك الأمل (اختبار)', 'amal@merchant.test', '0550000001', 'starter', 'active', 'تاجر ملابس'),
 ('c0000000-0000-4000-8000-000000000002', 'متجر النخيل (اختبار)', 'nakhil@merchant.test', '0550000002', 'pro', 'active', ''),
 ('c0000000-0000-4000-8000-000000000003', 'عالم الإلكترونيات (اختبار)', 'electro@merchant.test', '0550000003', 'free', 'lead', 'طلب موقعاً ولم يُفعَّل بعد'),
 ('c0000000-0000-4000-8000-000000000004', 'مكتبة الشروق (اختبار)', 'shorouk@merchant.test', '0550000004', 'business', 'suspended', 'اشتراك منتهٍ'),
 ('c0000000-0000-4000-8000-000000000005', 'تاجر جديد (اختبار)', 'newbie@merchant.test', null, 'free', 'active', 'سجّل ولم ينشئ موقعاً');

insert into saas_sites (id, customer_id, name, sub, origin, domain_mode, domain, domain_status, status, plan, api_mode, ai_text_left, ai_image_left, sub_ends_at, last_seen, activated_at) values
 ('50000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'بوتيك الأمل', 'boutique', 'https://boutique.sabyor.test', 'platform', null, 'none', 'active', 'starter', 'shared', 120, 30, now() + interval '40 days', now() - interval '1 day', now() - interval '60 days'),
 ('50000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'أحذية الأمل', 'amal-shoes', null, 'platform', null, 'none', 'requested', 'starter', 'shared', 0, 0, null, null, null),
 ('50000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000002', 'متجر النخيل', 'nakhil', 'https://nakhil.sabyor.test', 'own', 'nakhil-store.test', 'connected', 'active', 'pro', 'own', 900, 250, now() + interval '5 days', now() - interval '2 hours', now() - interval '200 days'),
 ('50000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000002', 'تمور النخيل', 'nakhil-dates', 'https://nakhil-dates.sabyor.test', 'platform', null, 'none', 'suspended', 'pro', 'off', 40, 10, now() + interval '90 days', now() - interval '20 days', now() - interval '120 days'),
 ('50000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000003', 'عالم الإلكترونيات', 'electro', null, 'platform', null, 'none', 'requested', 'free', 'shared', 0, 0, null, null, null),
 ('50000000-0000-4000-8000-000000000006', 'c0000000-0000-4000-8000-000000000004', 'مكتبة الشروق', 'shorouk', 'https://shorouk.sabyor.test', 'platform', null, 'none', 'suspended', 'business', 'shared', 15, 2, now() - interval '10 days', now() - interval '30 days', now() - interval '300 days');
update saas_sites set api_token = 'sbk_test_' || substr(md5(id::text), 1, 24) where api_token is null;

insert into saas_tickets (kind, status, priority, subject, body, site_id, customer_id) values
 ('billing', 'new', 'normal', 'طلب تجديد اشتراك المتجر', 'أريد تجديد اشتراكي لشهر إضافي.', '50000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000002'),
 ('billing', 'resolved', 'normal', 'استفسار عن الفاتورة', 'تمت المعالجة.', '50000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001'),
 ('site_create', 'open', 'normal', 'طلب إنشاء موقع: عالم الإلكترونيات', 'موقع متجر إلكترونيات.', '50000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000003');
insert into saas_outbox (site_id, customer_id, kind, channel, to_addr, subject, body, status, error, attempts, sent_at) values
 ('50000000-0000-4000-8000-000000000006', 'c0000000-0000-4000-8000-000000000004', 'warn', 'email', 'shorouk@merchant.test', 'تنبيه: اشتراك موقعك انتهى', 'نص اختبار', 'pending', null, 0, null),
 ('50000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000002', 'warn', 'email', 'nakhil@merchant.test', 'تنبيه خمول', 'نص اختبار', 'failed', 'smtp: connection refused (اختبار)', 2, null),
 ('50000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000001', 'welcome', 'email', 'amal@merchant.test', 'مرحباً بموقعك', 'نص اختبار', 'sent', null, 1, now() - interval '3 days');

-- طلبات خدمات تجريبية (للاختبار المحلي فقط)
insert into saas_service_orders (ref, customer_id, client_name, service_id, service_name, status, stage, assignee, due_at, created_at, updated_at) values
 ('SRV-0158', 'c0000000-0000-4000-8000-000000000001', 'بوتيك الأمل (اختبار)', 'website', 'تصميم المواقع وصفحات الهبوط', 'doing', 'doing', 'design', now() + interval '30 hours', now() - interval '2 days', now() - interval '1 day'),
 ('SRV-0157', 'c0000000-0000-4000-8000-000000000002', 'متجر النخيل (اختبار)', 'blog', 'استراتيجية المحتوى ومقالات SEO', 'review', 'review', 'content', now() + interval '8 hours', now() - interval '3 days', now() - interval '1 day'),
 ('SRV-0156', null, 'عميل بلا حساب', 'landing', 'صفحات الخدمات المهيأة لمحركات البحث', 'prep', 'prep', 'design', now() + interval '2 days', now() - interval '1 day', now() - interval '1 day'),
 ('SRV-0155', 'c0000000-0000-4000-8000-000000000001', 'بوتيك الأمل (اختبار)', 'ai', 'المساعدون الأذكياء والأتمتة', 'delivered', 'deliver', 'dev', null, now() - interval '9 days', now() - interval '6 days'),
 ('SRV-0154', 'c0000000-0000-4000-8000-000000000002', 'متجر النخيل (اختبار)', 'product', 'أوصاف المنتجات والتصنيفات', 'delivered', 'deliver', 'content', null, now() - interval '10 days', now() - interval '8 days'),
 ('SRV-0153', null, 'عميل بلا حساب', 'audit', 'التدقيق التقني وتحسين الأداء', 'doing', 'doing', 'dev', now() - interval '2 days', now() - interval '12 days', now() - interval '5 days'),
 ('SRV-0152', 'c0000000-0000-4000-8000-000000000002', 'متجر النخيل (اختبار)', 'ecommerce', 'تحسين تجربة المتجر ومسار التحويل', 'new', 'recv', '', now() + interval '5 days', now() - interval '3 hours', now() - interval '3 hours');
