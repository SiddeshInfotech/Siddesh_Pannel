-- Target: lmsschoolonline (ggpodpxzjichwjrwjnam), after the website enquiry lead migrations.
begin;

do $$
begin
  if to_regclass('public.contact_enquiries') is null
    or to_regclass('public.contact_enquiry_events') is null
    or to_regprocedure('public.panel_set_enquiry_stage(uuid,text,text)') is null then
    raise exception 'The LMS School website Leads schema is missing from this database.';
  end if;
end;
$$;

alter table public.contact_enquiries
  drop constraint contact_enquiries_status_check,
  add constraint contact_enquiries_status_check
    check (status in ('new', 'contacted', 'call', 'email', 'discussion', 'won', 'lost', 'closed'));

create or replace function public.panel_set_enquiry_stage(p_id uuid, p_status text, p_admin_email text)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  v_prev text;
begin
  if p_status is null or p_status not in ('new', 'contacted', 'call', 'email', 'discussion', 'won', 'lost', 'closed') then
    raise exception 'invalid_status';
  end if;
  select status into v_prev from public.contact_enquiries where id = p_id for update;
  if not found then return false; end if;
  if v_prev = p_status then return true; end if;
  update public.contact_enquiries
  set status = p_status, updated_at = now(), panel_updated_by = left(p_admin_email, 254)
  where id = p_id;
  insert into public.contact_enquiry_events (enquiry_id, kind, from_status, to_status, by_email)
  values (p_id, 'stage', v_prev, p_status, left(p_admin_email, 254));
  return true;
end;
$$;

notify pgrst, 'reload schema';
commit;
