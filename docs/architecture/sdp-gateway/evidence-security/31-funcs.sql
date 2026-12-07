\pset format unaligned
\pset tuples_only on
\pset fieldsep ' | '
\i /tmp/claude-0/-home-user-alyssumdz/a91d070d-656e-5a3b-a190-b97a117fe484/scratchpad/sec/26-lib.sql
create function pg_temp.short(r text) returns text language sql as $$
  select case
    when r like 'ERR[42501]:permission denied for function%' then 'DENY(priv)'
    when r like 'ERR[42501]:permission denied%' then 'DENY(priv)'
    when r like 'ERR%forbidden%' then 'DENY(forbidden)'
    when r like 'ERR%' then regexp_replace(left(r,48), '^ERR\[(\w+)\]:', '\1:')
    else regexp_replace(left(r,40), '^OK:', 'OK ') end $$;
create temp table fn (lbl text, q text);
insert into fn values
 ('is_admin()',            'select public.is_admin()'),
 ('is_saas_admin()',       'select public.is_saas_admin()'),
 ('has_perm(orders)',      $$select public.has_perm('orders')$$),
 ('staff_me()',            'select public.staff_me()'),
 ('hub_my_sites()',        'select public.hub_my_sites()'),
 ('admin_analytics()',     'select public.admin_analytics()'),
 ('admin_presence()',      'select public.admin_presence()'),
 ('audit_event()',         $$select public.audit_event('t','x','{}'::jsonb)$$),
 ('audit_stats(7)',        'select public.audit_stats(7)'),
 ('audit_perf(7)',         'select public.audit_perf(7)'),
 ('owner_inbox_import()',  $$select public.owner_inbox_import('x','{}'::jsonb)$$),
 ('owner_inbox_token_create()', $$select public.owner_inbox_token_create('t')$$),
 ('owner_inbox_token_revoke()', 'select public.owner_inbox_token_revoke(gen_random_uuid())'),
 ('pack_orders()',         'select public.pack_orders()'),
 ('pack_mark()',           $$select public.pack_mark('SEC-ORD-A', true)$$),
 ('ruqya_mark_noshow(9001)', 'select public.ruqya_mark_noshow(9001)'),
 ('ruqya_wa_verify(9001)', 'select public.ruqya_wa_verify(9001)'),
 ('ruqya_portal_invite2(9001)', 'select public.ruqya_portal_invite2(9001)'),
 ('ruqya_portal_unlink(9001)',  'select public.ruqya_portal_unlink(9001)'),
 ('ruqya_portal_invite(old)',   'select public.ruqya_portal_invite(9001)'),
 ('ruqya_portal_me()',     'select public.ruqya_portal_me()'),
 ('saas_stats(7)',         'select public.saas_stats(7)'),
 ('saas_stats2()',         'select public.saas_stats2()'),
 ('saas_ai_summary()',     'select public.saas_ai_summary()'),
 ('saas_deadlines()',      'select public.saas_deadlines()'),
 ('saas_fixes_admin()',    'select public.saas_fixes_admin()'),
 ('saas_calib_issues(7)',  'select public.saas_calib_issues(7)'),
 ('saas_lifecycle_run()',  'select public.saas_lifecycle_run()'),
 ('saas_rotate_token(siteA)', $$select public.saas_rotate_token('e0000000-0000-0000-0000-00000000000a')$$),
 ('saas_reply(ticketA)',   $$select public.saas_reply('f0000000-0000-0000-0000-00000000000a','x',false,null)$$),
 ('saas_ai_topup(siteA)',  $$select public.saas_ai_topup('e0000000-0000-0000-0000-00000000000a',1,1)$$),
 ('saas_ai_topup_video(siteA)', $$select public.saas_ai_topup_video('e0000000-0000-0000-0000-00000000000a',1)$$),
 ('saas_fix_set()',        $$select public.saas_fix_set('c','r','n','u','x')$$),
 ('saas_fix_del(1)',       'select public.saas_fix_del(1)'),
 ('experts_admin_status()', $$select public.experts_admin_status('{"id":"9a000000-0000-0000-0000-00000000000a","status":"approved"}'::jsonb)$$),
 ('experts_admin_reset_key()', $$select public.experts_admin_reset_key('{"id":"9a000000-0000-0000-0000-00000000000a"}'::jsonb)$$),
 ('experts_admin_verify()', $$select public.experts_admin_verify('{"id":"9a000000-0000-0000-0000-00000000000a","verified":true}'::jsonb)$$),
 ('ai_charge() [service_role]',      $$select public.ai_charge('x','y')$$),
 ('saas_ai_charge() [service_role]', $$select public.saas_ai_charge('x','y')$$),
 ('ai_topup() [service_role]',       $$select public.ai_topup('x',1,1,1)$$),
 ('_rl_hit() [internal]',  $$select public._rl_hit('k',1,'1 min')$$),
 ('_cust_from_token() [internal]', $$select public._cust_from_token('x')$$),
 ('_ex_site() [internal]', $$select public._ex_site('https://site-a.example')$$),
 ('editor._auth() [internal]', $$select editor._auth('x')$$);
\echo '=== T2: مصفوفة الدوال المحمية (نتيجة النداء لكل هوية). OK = نُفِّذت؛ DENY = رُفضت ==='
select format('%-30s', lbl)
 || ' | anon=' || pg_temp.short(pg_temp.call('anon', q))
 || ' | A=' || pg_temp.short(pg_temp.call('A', q))
 || ' | B=' || pg_temp.short(pg_temp.call('B', q))
 || ' | agent=' || pg_temp.short(pg_temp.call('agent', q))
 || ' | packer=' || pg_temp.short(pg_temp.call('packer', q))
 || ' | admin=' || pg_temp.short(pg_temp.call('admin', q))
 || ' | mfaadm@aal1=' || pg_temp.short(pg_temp.call('mfaadm1', q))
 || ' | mfaadm@aal2=' || pg_temp.short(pg_temp.call('mfaadm2', q))
 || ' | saas=' || pg_temp.short(pg_temp.call('saas', q))
 || ' | mfasaas@aal1=' || pg_temp.short(pg_temp.call('mfasaas1', q))
 || ' | A+email(owner)=' || pg_temp.short(pg_temp.call('spoofadm', q))
 || ' | A+email(provider)=' || pg_temp.short(pg_temp.call('spoofsaas', q))
from fn order by 1;
