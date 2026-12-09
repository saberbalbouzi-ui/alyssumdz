-- مطابقة زناد الحي (نصوص الدوال منسوخة من الحي؛ _saas_queue بديل يسجّل فقط)
alter table public.saas_tickets add constraint tk_status check (status in ('new','open','waiting','resolved','rejected'));
alter table public.saas_messages add constraint msg_author check (author in ('customer','admin','system'));
alter table public.saas_customers add constraint cu_status check (status in ('lead','active','suspended','churned'));
alter table public.saas_sites add constraint si_status check (status in ('requested','provisioning','active','suspended','deleting','deleted'));
alter table public.saas_sites add column if not exists closed_reason text, add column if not exists deletion_at2 timestamptz;
create table public.q_log (k text, site uuid, at timestamptz default now());
create function public._saas_queue(s saas_sites, k text, dd text, v jsonb) returns int language plpgsql security definer as $$ begin insert into public.q_log(k,site) values (k,s.id); return 1; end $$;
create function public._saas_site_notify() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare k text; v jsonb; begin
  if new.status is not distinct from old.status then return new; end if;
  v := '{}'::jsonb;
  k := case when new.status = 'suspended' then 'suspended' when new.status = 'active' and old.status = 'suspended' then 'reactivated' when new.status = 'deleting' then 'deleting' when new.status = 'deleted' then 'deleted' else null end;
  if k is not null then perform public._saas_queue(new, k, new.status || ':' || extract(epoch from now())::bigint, v); end if; return new; end $$;
create trigger saas_sites_notify after update of status on public.saas_sites for each row execute function public._saas_site_notify();
create function public._saas_ticket_au() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin if new.status is distinct from old.status then insert into public.saas_messages (ticket_id, author, body, internal) values (new.id,'system','الحالة: '||old.status||' ← '||new.status,false); end if; return new; end $$;
create trigger saas_tickets_au after update on public.saas_tickets for each row execute function public._saas_ticket_au();
