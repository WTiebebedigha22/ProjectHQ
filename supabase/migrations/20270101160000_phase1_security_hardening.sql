-- Phase 1 security hardening: database-backed administrators, guest abuse controls,
-- server-verified quotes, and moderated institution onboarding.

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users(id) on delete set null
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from public, anon, authenticated;

-- Preserve the two currently provisioned administrators by stable auth user IDs,
-- not by exposing email addresses in committed SQL.
insert into public.platform_admins(user_id)
select p.id
from public.profiles p
where p.id in (
  '63975e31-ce81-4f2f-aa01-12a4713be6a1'::uuid,
  '4dcd4511-6596-474b-b075-af69c292886a'::uuid
)
on conflict (user_id) do nothing;

create or replace function public.is_projecthq_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    exists (
      select 1 from public.platform_admins a
      where a.user_id = (select auth.uid())
    )
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'staff'
    );
$function$;
revoke all on function public.is_projecthq_admin() from public, anon;
grant execute on function public.is_projecthq_admin() to authenticated;

-- Retire the email-matching trigger. The historical migration remains in Git history;
-- removing its values from the current source tree is a separate repository-history task.
drop trigger if exists promote_allowlisted_projecthq_admin on auth.users;
drop function if exists public.promote_allowlisted_projecthq_admin();

-- Institution records supplied by guests start inactive and require admin approval.
alter table public.institutions
  add column if not exists review_status text not null default 'approved';
alter table public.institutions
  drop constraint if exists institutions_review_status_check;
alter table public.institutions
  add constraint institutions_review_status_check
  check (review_status in ('pending','approved','rejected'));
update public.institutions
set review_status = case when is_active then 'approved' else 'pending' end
where review_status is distinct from case when is_active then 'approved' else 'pending' end;

create or replace function public.resolve_or_create_institution(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  cleaned_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  institution_slug text;
  resolved_id uuid;
begin
  if length(cleaned_name) < 3 or length(cleaned_name) > 180 then
    raise exception 'Enter an institution name between 3 and 180 characters.';
  end if;
  institution_slug := trim(both '-' from regexp_replace(lower(cleaned_name), '[^a-z0-9]+', '-', 'g'));
  if institution_slug = '' then
    raise exception 'Enter a valid institution name.';
  end if;

  select i.id into resolved_id
  from public.institutions i
  where i.slug = institution_slug and i.review_status = 'approved' and i.is_active
  limit 1;

  if resolved_id is not null then
    return resolved_id;
  end if;

  insert into public.institutions(name, slug, is_active, review_status)
  values (cleaned_name, institution_slug, false, 'pending')
  on conflict (slug) do update
    set name = excluded.name,
        is_active = false,
        review_status = 'pending'
  returning id into resolved_id;

  return resolved_id;
end;
$function$;
revoke all on function public.resolve_or_create_institution(text) from public;
grant execute on function public.resolve_or_create_institution(text) to anon, authenticated;

-- Store only non-reversible fingerprints for guest throttling; no raw contact data here.
create table if not exists public.guest_request_attempts (
  id bigint generated always as identity primary key,
  phone_fingerprint text not null,
  email_fingerprint text,
  created_at timestamptz not null default now()
);
create index if not exists guest_request_attempts_phone_created_idx
  on public.guest_request_attempts(phone_fingerprint, created_at desc);
create index if not exists guest_request_attempts_email_created_idx
  on public.guest_request_attempts(email_fingerprint, created_at desc)
  where email_fingerprint is not null;
alter table public.guest_request_attempts enable row level security;
revoke all on public.guest_request_attempts from public, anon, authenticated;

drop function if exists public.submit_guest_project_request(
  text,text,text,uuid,uuid,text,text,text,text,integer[],
  boolean,boolean,boolean,date,text,integer
);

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
  p_quoted_amount integer,
  p_website text default null
)
returns table(id uuid, request_code text)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_id uuid;
  v_code text;
  v_phone text := regexp_replace(coalesce(p_guest_phone,''),'[^0-9]','','g');
  v_email text := lower(trim(coalesce(p_guest_email,'')));
  v_phone_fp text;
  v_email_fp text;
  v_expected_amount integer;
  v_chapter_count integer := coalesce(array_length(p_chapters,1),0);
begin
  -- Honeypot: silently reject automated form submissions.
  if nullif(trim(coalesce(p_website,'')), '') is not null then
    raise exception 'Unable to submit this request. Please try again.';
  end if;
  if length(trim(coalesce(p_guest_name,''))) not between 2 and 120 then
    raise exception 'Please provide your full name.';
  end if;
  if length(v_phone) not between 10 and 15 then
    raise exception 'Please provide a valid WhatsApp number.';
  end if;
  if p_guest_email is not null and length(v_email) > 254 then
    raise exception 'Email address is too long.';
  end if;
  if v_email <> '' and v_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then
    raise exception 'Please provide a valid email address.';
  end if;
  if p_request_type not in ('seminar','project') or p_support_scope not in ('chapter','full_project') then
    raise exception 'Invalid request type or scope.';
  end if;
  if length(trim(coalesce(p_topic,''))) not between 5 and 240 then
    raise exception 'Topic must be between 5 and 240 characters.';
  end if;
  if v_chapter_count > 5 or (p_support_scope = 'chapter' and v_chapter_count = 0) then
    raise exception 'Select between one and five chapters.';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_chapters, '{}'::integer[])) c
    where c < 1 or c > 5
  ) or v_chapter_count <> (
    select count(distinct c) from unnest(coalesce(p_chapters, '{}'::integer[])) c
  ) then
    raise exception 'Invalid chapter selection.';
  end if;

  v_expected_amount :=
    (case when p_support_scope = 'full_project' then 125000 else v_chapter_count * 25000 end)
    + case when coalesce(p_implementation_required,false) then 50000 else 0 end
    + case when coalesce(p_powerpoint_required,false) then 15000 else 0 end
    + case when coalesce(p_formatting_review_required,false) then 8000 else 0 end;
  if p_quoted_amount is distinct from v_expected_amount then
    raise exception 'The quote has changed. Refresh the estimate and submit again.';
  end if;

  if not exists (
    select 1 from public.institutions i
    where i.id = p_institution_id
      and (i.is_active or i.review_status = 'pending')
      and i.review_status <> 'rejected'
  ) then
    raise exception 'Please enter a valid institution.';
  end if;
  if p_department_id is not null and not exists (
    select 1 from public.departments d
    where d.id = p_department_id
      and d.institution_id = p_institution_id
      and d.is_active
  ) then
    raise exception 'Please select a valid department.';
  end if;

  v_phone_fp := md5(v_phone);
  v_email_fp := case when v_email = '' then null else md5(v_email) end;
  if (select count(*) from public.guest_request_attempts a
      where a.phone_fingerprint = v_phone_fp
        and a.created_at > now() - interval '15 minutes') >= 3
     or (v_email_fp is not null and
         (select count(*) from public.guest_request_attempts a
          where a.email_fingerprint = v_email_fp
            and a.created_at > now() - interval '15 minutes') >= 3) then
    raise exception 'Too many requests from these contact details. Please try again later.';
  end if;

  insert into public.guest_request_attempts(phone_fingerprint, email_fingerprint)
  values (v_phone_fp, v_email_fp);
  delete from public.guest_request_attempts
  where created_at < now() - interval '30 days';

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
    v_expected_amount,trim(p_guest_name),
    regexp_replace(p_guest_phone,'[^0-9+]','','g'),
    nullif(trim(coalesce(p_guest_email,'')),'')
  )
  returning project_requests.id,project_requests.request_code
  into v_id,v_code;

  insert into public.request_activity(request_id,actor_id,action,details)
  values(v_id,null,'guest_request_submitted',
    jsonb_build_object('source','guest','request_code',v_code));

  return query select v_id,v_code;
end;
$function$;

revoke all on function public.submit_guest_project_request(
  text,text,text,uuid,uuid,text,text,text,text,integer[],
  boolean,boolean,boolean,date,text,integer,text
) from public;
grant execute on function public.submit_guest_project_request(
  text,text,text,uuid,uuid,text,text,text,text,integer[],
  boolean,boolean,boolean,date,text,integer,text
) to anon, authenticated;


-- Enforce pricing for authenticated and guest submissions at the database boundary.
create or replace function public.validate_project_request_quote()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_chapter_count integer := coalesce(array_length(new.chapters, 1), 0);
  v_expected integer;
begin
  if new.support_scope not in ('chapter','full_project') then
    raise exception 'Invalid support scope.';
  end if;
  if new.support_scope = 'chapter' then
    if v_chapter_count < 1 or v_chapter_count > 5
       or exists (select 1 from unnest(coalesce(new.chapters, '{}'::integer[])) c where c < 1 or c > 5)
       or v_chapter_count <> (select count(distinct c) from unnest(coalesce(new.chapters, '{}'::integer[])) c) then
      raise exception 'Select between one and five unique chapters.';
    end if;
  end if;
  v_expected :=
    (case when new.support_scope = 'full_project' then 125000 else v_chapter_count * 25000 end)
    + case when coalesce(new.implementation_required,false) then 50000 else 0 end
    + case when coalesce(new.powerpoint_required,false) then 15000 else 0 end
    + case when coalesce(new.formatting_review_required,false) then 8000 else 0 end;
  if new.quoted_amount is distinct from v_expected then
    raise exception 'The quote does not match the current ProjectHQ pricing.';
  end if;
  return new;
end;
$function$;
revoke all on function public.validate_project_request_quote() from public, anon, authenticated;
drop trigger if exists project_requests_validate_quote on public.project_requests;
create trigger project_requests_validate_quote
before insert or update of support_scope, chapters, implementation_required,
  powerpoint_required, formatting_review_required, quoted_amount
on public.project_requests
for each row execute function public.validate_project_request_quote();
