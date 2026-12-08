-- t4: بذور اصطناعية لاختبار فحص F8 (تُشغَّل على نسخة مؤقتة f8db — لا على base/after)
insert into public.admins(email) values ('f8-noacct@test.local') on conflict do nothing;
insert into public.staff(email,name,role,active) values ('f8-unconf@test.local','x','agent',true) on conflict do nothing;
insert into public.staff(email,name,role,active) values ('f8-inactive@test.local','x','agent',false) on conflict do nothing;
insert into auth.users(id,email,email_confirmed_at) values ('f8000000-0000-0000-0000-000000000001','f8-unconf@test.local',null) on conflict do nothing;
insert into auth.users(id,email,email_confirmed_at) values ('f8000000-0000-0000-0000-000000000002','f8-ok@test.local',now()) on conflict do nothing;
insert into public.saas_admins(email) values ('F8-OK@test.local') on conflict do nothing;
