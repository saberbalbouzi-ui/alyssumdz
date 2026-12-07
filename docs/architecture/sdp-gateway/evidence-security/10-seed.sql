-- بيانات اختبار اصطناعية (لا بيانات حقيقية). تُشغَّل بدور postgres على قاعدة /tmp المحلية.
\set ON_ERROR_STOP on
-- مستخدمون في auth.users (كلهم مؤكَّدو البريد)
insert into auth.users (id, email, email_confirmed_at) values
 ('a0000000-0000-0000-0000-00000000000a', 'a@user.test', now()),
 ('b0000000-0000-0000-0000-00000000000b', 'b@user.test', now()),
 ('ad000000-0000-0000-0000-000000000001', 'owner@test.local', now()),
 ('ad000000-0000-0000-0000-000000000002', 'mfaowner@test.local', now()),
 ('5a000000-0000-0000-0000-000000000001', 'provider@test.local', now()),
 ('5a000000-0000-0000-0000-000000000002', 'mfaprovider@test.local', now()),
 ('57000000-0000-0000-0000-000000000001', 'agent@test.local', now()),
 ('57000000-0000-0000-0000-000000000002', 'packer@test.local', now());
insert into public.admins (email) values ('owner@test.local'), ('mfaowner@test.local');
insert into public.saas_admins (email, name, role) values ('provider@test.local', 'P', 'owner'), ('mfaprovider@test.local', 'P2', 'owner');
insert into public.staff (email, name, role, perms) values
 ('agent@test.local', 'agent', 'agent', array['orders','orders.write','callcenter']),
 ('packer@test.local', 'packer', 'warehouse', array['pack']);
-- MFA موثَّق لمالك ومزوّد (لاختبار الفرق بين is_admin وis_saas_admin عند aal1)
insert into auth.mfa_factors (user_id, status) values ('ad000000-0000-0000-0000-000000000002', 'verified'), ('5a000000-0000-0000-0000-000000000002', 'verified');

-- زبائن المتجر وطلباتهم (رمز الجلسة 48 حرفاً)
insert into public.customers (id, phone, name, pass_hash) values
 ('c0000000-0000-0000-0000-00000000000a', '0551110001', 'CUST-A', 'x'), ('c0000000-0000-0000-0000-00000000000b', '0551110002', 'CUST-B', 'x');
insert into public.customer_sessions (token_hash, customer_id) values
 (encode(extensions.digest(repeat('a',48),'sha256'),'hex'), 'c0000000-0000-0000-0000-00000000000a'),
 (encode(extensions.digest(repeat('b',48),'sha256'),'hex'), 'c0000000-0000-0000-0000-00000000000b');
insert into public.orders (id, name, phone, customer_id, note) values
 ('SEC-ORD-A', 'CUST-A', '0551110001', 'c0000000-0000-0000-0000-00000000000a', '🚚yalidine:TRACKA0001'),
 ('SEC-ORD-B', 'CUST-B', '0551110002', 'c0000000-0000-0000-0000-00000000000b', '');
update public.orders set status='confirmee' where id='SEC-ORD-A';
insert into public.admin_kv (key, value) values ('costs', '{"secret":"COST-SECRET"}'), ('ruqya', '{"pcap":5,"cap":1}'), ('welcome', '{"enabled":true,"register":{"type":"percent","value":10,"days":14}}');
insert into public.promo_codes (code, phone, type, value, expires_at) values ('PROMO-A', '0551110001', 'percent', 10, now() + interval '5 days');

-- مواقع المنصة: موقع A وموقع B (مالكان مختلفان)
insert into public.saas_customers (id, name, email, phone) values
 ('d0000000-0000-0000-0000-00000000000a', 'MERCHANT-A', 'a@user.test', '0661000001'), ('d0000000-0000-0000-0000-00000000000b', 'MERCHANT-B', 'b@user.test', '0661000002');
insert into public.saas_sites (id, customer_id, name, origin, status, sub) values
 ('e0000000-0000-0000-0000-00000000000a', 'd0000000-0000-0000-0000-00000000000a', 'SITE-A', 'https://site-a.example', 'active', 'site-a'),
 ('e0000000-0000-0000-0000-00000000000b', 'd0000000-0000-0000-0000-00000000000b', 'SITE-B', 'https://site-b.example', 'active', 'site-b');
insert into public.saas_tickets (id, kind, subject, body, site_id, customer_id, origin, contact) values
 ('f0000000-0000-0000-0000-00000000000a', 'support', 'TICKET-A', 'secret body A', 'e0000000-0000-0000-0000-00000000000a', 'd0000000-0000-0000-0000-00000000000a', 'https://site-a.example', '{"email":"a@user.test"}'),
 ('f0000000-0000-0000-0000-00000000000b', 'support', 'TICKET-B', 'secret body B', 'e0000000-0000-0000-0000-00000000000b', 'd0000000-0000-0000-0000-00000000000b', 'https://site-b.example', '{"email":"b@user.test"}');
insert into public.saas_messages (ticket_id, author, body, internal) values
 ('f0000000-0000-0000-0000-00000000000a', 'customer', 'msg A', false), ('f0000000-0000-0000-0000-00000000000a', 'admin', 'INTERNAL-A', true),
 ('f0000000-0000-0000-0000-00000000000b', 'customer', 'msg B', false);

-- Hub: موقع لكل من A وB
insert into public.hub_sites (id, name, backend, gh_owner, gh_repo) values ('site-a', 'A', 'github', 'ownera', 'repoa'), ('site-b', 'B', 'github', 'ownerb', 'repob');
insert into public.hub_members (site_id, email, role) values ('site-a', 'a@user.test', 'owner'), ('site-b', 'b@user.test', 'owner');
insert into public.hub_secrets (site_id, gh_token_enc) values ('site-a', 'iv.cipher-A'), ('site-b', 'iv.cipher-B');

-- خبراء (مفتاح الإدارة للخبير X معروف للاختبار)
insert into public.experts_profiles (id, key_hash, display_name, headline, category_id, whatsapp, status)
 select '9a000000-0000-0000-0000-00000000000a', public._ex_hash('EXPERT-KEY-A'), 'Expert A', 'headline A', id, '213555000001', 'approved' from public.expert_categories where slug = 'media_buyers';

-- الرقية: حجزان ومريضان (حسابا Auth A وB) بزيارات مشارَكة
insert into public.ruqya_bookings (id, day, slot, name, phone, kind, persons, sessions, session_price, total, status) overriding system value values
 (9001, current_date + 30, '09:00', 'PATIENT-A', '0551230001', 'single', 1, 1, 1500, 1500, 'pending'),
 (9002, current_date + 30, '10:00', 'PATIENT-B', '0551230002', 'single', 1, 1, 1500, 1500, 'pending');
insert into public.ruqya_visits (booking_id, day, slot, progress, note, shared) values
 (9001, current_date - 5, '09:00', 'better', 'NOTE-A-SHARED', true), (9001, current_date - 4, '09:00', 'same', 'NOTE-A-PRIVATE', false),
 (9002, current_date - 5, '10:00', 'worse', 'NOTE-B-SHARED', true);
select setval(pg_get_serial_sequence('public.ruqya_bookings','id'), 9100);

-- المحرر: مفتاح وهمي
select editor.set_key('EDITOR-KEY-0123456789');
-- صندوق المالك
insert into public.owner_inbox (company, phone, language, body) values ('CoX', '213550000001', 'en', 'OWNER-PRIVATE-MESSAGE');
