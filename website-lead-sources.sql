-- Target: lmsschoolonline (ggpodpxzjichwjrwjnam), the LMS School website's Supabase project.
-- Requires the website's 20261126000000 and 20261126010000 enquiry lead migrations.
begin;

do $$
begin
  if to_regclass('public.contact_enquiries') is null
    or to_regprocedure('public.panel_contact_enquiries(text,integer,integer)') is null
    or to_regprocedure('public.panel_enquiry_timeline(uuid)') is null then
    raise exception 'The LMS School website Leads schema is missing from this database.'
      using hint = 'Run this migration on the lmsschoolonline project (ggpodpxzjichwjrwjnam) after the website enquiry lead migrations.';
  end if;
end;
$$;

alter table public.contact_enquiries
  add column if not exists source text not null default 'website' check (source in ('website', 'generated')),
  add column if not exists panel_created_by text check (char_length(panel_created_by) <= 254);

create or replace function public.panel_contact_enquiries_with_source(p_status text, p_limit integer, p_offset integer)
returns table (
  id uuid, ref_no bigint, name text, email text, phone text, best_time text, role text, city text,
  product text, student_count text, class_range text, timeline text, message text, status text,
  created_at timestamptz, updated_at timestamptz, panel_updated_by text, total bigint, source text
)
language sql stable security definer
set search_path = ''
as $$
  select page.*, enquiry.source
  from public.panel_contact_enquiries(p_status, p_limit, p_offset) page
  join public.contact_enquiries enquiry on enquiry.id = page.id
  order by page.created_at desc, page.id desc;
$$;

revoke all on function public.panel_contact_enquiries_with_source(text, integer, integer) from public, anon, authenticated;
grant execute on function public.panel_contact_enquiries_with_source(text, integer, integer) to service_role;

create or replace function public.panel_create_enquiry(
  p_id uuid, p_name text, p_email text, p_phone text, p_city text, p_role text,
  p_best_time text, p_timeline text, p_message text, p_product text, p_student_count text,
  p_class_range text, p_admin_email text
)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  if coalesce(char_length(p_admin_email), 0) not between 3 and 254 then
    raise exception 'invalid_lead_creator';
  end if;

  insert into public.contact_enquiries (
    id, name, email, phone_e164, city, role, best_time, timeline, message, product,
    student_count, class_range, status, source, panel_created_by
  ) values (
    p_id, p_name, p_email, p_phone, p_city, p_role, p_best_time, p_timeline, coalesce(p_message, ''),
    p_product, p_student_count, p_class_range, 'new', 'generated', p_admin_email
  ) on conflict (id) do nothing;

  if found then return true; end if;
  return exists (
    select 1 from public.contact_enquiries
    where id = p_id and source = 'generated' and panel_created_by = p_admin_email
  );
end;
$$;

revoke all on function public.panel_create_enquiry(uuid, text, text, text, text, text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.panel_create_enquiry(uuid, text, text, text, text, text, text, text, text, text, text, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
