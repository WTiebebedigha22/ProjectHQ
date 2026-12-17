-- Guest request support. This migration is intentionally idempotent.
alter table public.project_requests
  alter column student_id drop not null;

alter table public.project_requests
  add column if not exists guest_name text,
  add column if not exists guest_phone text,
  add column if not exists guest_email text,
  add column if not exists request_code text default (
    'PHQ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
  ),
  add column if not exists department_name text;

create or replace function public.submit_guest_project_request(
  p_guest_name text,
  p_guest_phone text,
  p_guest_email text,
  p_institution_id uuid,
  p_department_id uuid,
  p_department_name text,
  p_request_type text,
  p_topic text,
  p_support_scope text,
  p_chapters integer[],
  p_implementation_required boolean,
  p_powerpoint_required boolean,
  p_formatting_review_required boolean,
  p_deadline date,
  p_instructions text,
  p_quoted_amount integer
)
returns table(id uuid, request_code text)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_id uuid;
  v_code text;
begin
  if length(trim(coalesce(p_guest_name,''))) not between 2 and 120 then
    raise exception 'Please provide your full name.';
  end if;
  if length(regexp_replace(coalesce(p_guest_phone,''),'[^0-9]','','g')) not between 10 and 15 then
    raise exception 'Please provide a valid WhatsApp number.';
  end if;
  if p_guest_email is not null and length(trim(p_guest_email)) > 254 then
    raise exception 'Email address is too long.';
  end if;
  if p_request_type not in ('seminar','project') or p_support_scope not in ('chapter','full_project') then
    raise exception 'Invalid request type or scope.';
  end if;
  if length(trim(coalesce(p_topic,''))) not between 5 and 240 then
    raise exception 'Topic must be between 5 and 240 characters.';
  end if;
  if coalesce(p_quoted_amount,0) < 0 or p_quoted_amount > 10000000 then
    raise exception 'Invalid quote.';
  end if;
  if coalesce(array_length(p_chapters,1),0) > 5 then
    raise exception 'Invalid chapter selection.';
  end if;
  if not exists (
    select 1 from public.institutions i
    where i.id=p_institution_id and i.is_active
  ) then
    raise exception 'Please select a valid institution.';
  end if;
  if p_department_id is not null and not exists (
    select 1 from public.departments d
    where d.id=p_department_id
      and d.institution_id=p_institution_id
      and d.is_active
  ) then
    raise exception 'Please select a valid department.';
  end if;

  insert into public.project_requests(
    student_id,institution_id,department_id,department_name,
    request_type,topic,support_scope,chapters,
    implementation_required,powerpoint_required,formatting_review_required,
    deadline,instructions,quoted_amount,guest_name,guest_phone,guest_email
  )
  values(
    null,p_institution_id,p_department_id,
    nullif(trim(coalesce(p_department_name,'')),''),
    p_request_type,trim(p_topic),p_support_scope,
    coalesce(p_chapters,'{}'::integer[]),
    coalesce(p_implementation_required,false),
    coalesce(p_powerpoint_required,false),
    coalesce(p_formatting_review_required,false),
    p_deadline,nullif(trim(coalesce(p_instructions,'')),''),
    p_quoted_amount,trim(p_guest_name),
    regexp_replace(p_guest_phone,'[^0-9+]','','g'),
    nullif(trim(coalesce(p_guest_email,'')),'')
  )
  returning project_requests.id,project_requests.request_code
  into v_id,v_code;

  insert into public.request_activity(request_id,actor_id,action,details)
  values(
    v_id,null,'guest_request_submitted',
    jsonb_build_object('source','guest','request_code',v_code)
  );

  return query select v_id,v_code;
end;
$function$;

revoke all on function public.submit_guest_project_request(
  text,text,text,uuid,uuid,text,text,text,text,integer[],
  boolean,boolean,boolean,date,text,integer
) from public;

grant execute on function public.submit_guest_project_request(
  text,text,text,uuid,uuid,text,text,text,text,integer[],
  boolean,boolean,boolean,date,text,integer
) to anon, authenticated;
