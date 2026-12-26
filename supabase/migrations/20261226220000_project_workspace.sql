-- ProjectHQ student, staff and admin workspace.
-- Adds auditable milestones, threaded feedback, private document metadata and notifications.

create table if not exists public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.project_requests(id) on delete cascade,
  title text not null,
  description text,
  sequence integer not null default 0,
  status text not null default 'pending'
    check (status in ('pending','in_progress','submitted','revision','approved','completed','blocked')),
  due_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, sequence)
);

create index if not exists project_milestones_request_idx
  on public.project_milestones(request_id, sequence);

create table if not exists public.project_comments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.project_requests(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index if not exists project_comments_request_idx
  on public.project_comments(request_id, created_at);

create table if not exists public.project_documents (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.project_requests(id) on delete cascade,
  uploaded_by uuid not null references auth.users(id) on delete cascade,
  file_name text not null,
  storage_path text not null unique,
  content_type text,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 20971520),
  created_at timestamptz not null default now()
);
create index if not exists project_documents_request_idx
  on public.project_documents(request_id, created_at);

create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid references public.project_requests(id) on delete cascade,
  title text not null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists user_notifications_user_idx
  on public.user_notifications(user_id, created_at desc);

alter table public.project_milestones enable row level security;
alter table public.project_comments enable row level security;
alter table public.project_documents enable row level security;
alter table public.user_notifications enable row level security;

-- Students can only see milestones belonging to their own requests.
drop policy if exists "milestones_read_own_or_staff" on public.project_milestones;
create policy "milestones_read_own_or_staff" on public.project_milestones
for select to authenticated
using (
  exists (select 1 from public.project_requests r
    where r.id = request_id and r.student_id = (select auth.uid()))
  or exists (select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role in ('admin','staff'))
);

drop policy if exists "milestones_manage_staff" on public.project_milestones;
create policy "milestones_manage_staff" on public.project_milestones
for all to authenticated
using (exists (select 1 from public.profiles p
  where p.id = (select auth.uid()) and p.role in ('admin','staff')))
with check (exists (select 1 from public.profiles p
  where p.id = (select auth.uid()) and p.role in ('admin','staff')));

drop policy if exists "comments_read_own_or_staff" on public.project_comments;
create policy "comments_read_own_or_staff" on public.project_comments
for select to authenticated
using (
  exists (select 1 from public.project_requests r
    where r.id = request_id and r.student_id = (select auth.uid()))
  or exists (select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role in ('admin','staff'))
);

drop policy if exists "comments_add_own_or_staff" on public.project_comments;
create policy "comments_add_own_or_staff" on public.project_comments
for insert to authenticated
with check (
  author_id = (select auth.uid()) and (
    exists (select 1 from public.project_requests r
      where r.id = request_id and r.student_id = (select auth.uid()))
    or exists (select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role in ('admin','staff'))
  )
);

drop policy if exists "documents_read_own_or_staff" on public.project_documents;
create policy "documents_read_own_or_staff" on public.project_documents
for select to authenticated
using (
  exists (select 1 from public.project_requests r
    where r.id = request_id and r.student_id = (select auth.uid()))
  or exists (select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role in ('admin','staff'))
);

drop policy if exists "documents_add_own_or_staff" on public.project_documents;
create policy "documents_add_own_or_staff" on public.project_documents
for insert to authenticated
with check (
  uploaded_by = (select auth.uid()) and (
    exists (select 1 from public.project_requests r
      where r.id = request_id and r.student_id = (select auth.uid()))
    or exists (select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role in ('admin','staff'))
  )
);

drop policy if exists "notifications_read_own" on public.user_notifications;
create policy "notifications_read_own" on public.user_notifications
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "notifications_update_own" on public.user_notifications;
create policy "notifications_update_own" on public.user_notifications
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "notifications_add_staff" on public.user_notifications;
create policy "notifications_add_staff" on public.user_notifications
for insert to authenticated
with check (exists (select 1 from public.profiles p
  where p.id = (select auth.uid()) and p.role in ('admin','staff')));

-- Seed a usable milestone plan whenever a registered or guest request is created.
create or replace function public.seed_project_milestones()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_chapter integer;
begin
  if new.support_scope = 'chapter' and coalesce(array_length(new.chapters, 1), 0) > 0 then
    foreach v_chapter in array new.chapters loop
      insert into public.project_milestones(request_id, title, description, sequence)
      values (new.id, 'Chapter ' || v_chapter, 'Guidance, review and feedback for chapter ' || v_chapter || '.', v_chapter)
      on conflict (request_id, sequence) do nothing;
    end loop;
  else
    insert into public.project_milestones(request_id, title, description, sequence)
    values
      (new.id, 'Topic and proposal', 'Refine the topic, objectives and proposal.', 1),
      (new.id, 'Research and methodology', 'Plan the literature review and research method.', 2),
      (new.id, 'Implementation and analysis', 'Complete technical work or data analysis.', 3),
      (new.id, 'Draft review', 'Review the complete draft and apply feedback.', 4),
      (new.id, 'Final preparation', 'Formatting, presentation and submission readiness.', 5)
    on conflict (request_id, sequence) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.seed_project_milestones() from public, anon, authenticated;

drop trigger if exists project_requests_seed_milestones on public.project_requests;
create trigger project_requests_seed_milestones
after insert on public.project_requests
for each row execute function public.seed_project_milestones();

-- Keep a server-side audit trail for status changes.
create or replace function public.log_project_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is distinct from new.status then
    insert into public.request_activity(request_id, actor_id, action, details)
    values (new.id, auth.uid(), 'status_changed',
      jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return new;
end;
$$;

revoke all on function public.log_project_status_change() from public, anon, authenticated;

drop trigger if exists project_requests_log_status on public.project_requests;
create trigger project_requests_log_status
after update of status on public.project_requests
for each row execute function public.log_project_status_change();

-- Private bucket: object paths are prefixed by the request UUID.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('project-documents', 'project-documents', false, 20971520,
  array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'image/png','image/jpeg','text/plain'])
on conflict (id) do update set public = false, file_size_limit = 20971520;

drop policy if exists "project_docs_read_own_or_staff" on storage.objects;
create policy "project_docs_read_own_or_staff" on storage.objects
for select to authenticated
using (bucket_id = 'project-documents' and (
  exists (select 1 from public.project_requests r
    where r.id::text = split_part(name, '/', 1) and r.student_id = (select auth.uid()))
  or exists (select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role in ('admin','staff'))
));

drop policy if exists "project_docs_upload_own_or_staff" on storage.objects;
create policy "project_docs_upload_own_or_staff" on storage.objects
for insert to authenticated
with check (bucket_id = 'project-documents' and (
  exists (select 1 from public.project_requests r
    where r.id::text = split_part(name, '/', 1) and r.student_id = (select auth.uid()))
  or exists (select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role in ('admin','staff'))
));

drop policy if exists "project_docs_delete_staff" on storage.objects;
create policy "project_docs_delete_staff" on storage.objects
for delete to authenticated
using (bucket_id = 'project-documents' and exists (
  select 1 from public.profiles p
  where p.id = (select auth.uid()) and p.role in ('admin','staff')
));


-- Keep the overall progress percentage in sync with milestone completion.
create or replace function public.sync_project_progress()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request_id uuid;
  v_total integer;
  v_done integer;
begin
  if tg_op = 'DELETE' then v_request_id := old.request_id; else v_request_id := new.request_id; end if;
  select count(*), count(*) filter (where status in ('approved','completed'))
    into v_total, v_done
    from public.project_milestones where request_id = v_request_id;
  update public.project_requests
    set progress = case when v_total = 0 then 0 else round((v_done::numeric / v_total) * 100)::integer end
    where id = v_request_id and status <> 'completed';
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.sync_project_progress() from public, anon, authenticated;
drop trigger if exists project_milestones_sync_progress on public.project_milestones;
create trigger project_milestones_sync_progress
after insert or update or delete on public.project_milestones
for each row execute function public.sync_project_progress();

-- Notify the registered student when the team changes the project status.
create or replace function public.log_project_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status is distinct from new.status then
    insert into public.request_activity(request_id, actor_id, action, details)
    values (new.id, auth.uid(), 'status_changed',
      jsonb_build_object('from', old.status, 'to', new.status));
    if new.student_id is not null then
      insert into public.user_notifications(user_id, request_id, title, message)
      values (new.student_id, new.id, 'Project status updated',
        'Your project "' || new.topic || '" is now ' || replace(new.status, '_', ' ') || '.');
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.log_project_status_change() from public, anon, authenticated;


-- Do not allow a signed-in user to grant themselves staff/admin privileges.
-- Trusted administrative provisioning (service-role operations) can still set roles.
create or replace function public.prevent_self_role_escalation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.role := 'student';
  elsif auth.uid() is not null and new.role is distinct from old.role then
    raise exception 'Only trusted administrative provisioning can change account roles.';
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_self_role_escalation() from public, anon, authenticated;
drop trigger if exists profiles_prevent_role_escalation on public.profiles;
create trigger profiles_prevent_role_escalation
before insert or update of role on public.profiles
for each row execute function public.prevent_self_role_escalation();


-- Explicit Data API privileges; RLS remains the row-level boundary.
grant select, insert, update, delete on public.project_milestones to authenticated;
grant select, insert on public.project_comments to authenticated;
grant select, insert on public.project_documents to authenticated;
grant select, insert, update on public.user_notifications to authenticated;
