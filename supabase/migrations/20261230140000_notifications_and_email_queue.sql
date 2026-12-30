-- Optional in-app alert preferences, role-aware announcements and transactional email queue.
-- Email queue delivery is independent of in-app alert preferences.

create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  in_app_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from anon;
grant select, insert, update on public.notification_preferences to authenticated;
drop policy if exists "users manage own notification preferences" on public.notification_preferences;
create policy "users manage own notification preferences"
  on public.notification_preferences for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table if not exists public.admin_announcements (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id),
  title text not null check (length(trim(title)) between 3 and 160),
  body text not null check (length(trim(body)) between 3 and 5000),
  audience text not null default 'all' check (audience in ('all','students','admins')),
  created_at timestamptz not null default now()
);
alter table public.admin_announcements enable row level security;
revoke all on public.admin_announcements from anon;
grant select, insert on public.admin_announcements to authenticated;
drop policy if exists "signed in users read announcements" on public.admin_announcements;
create policy "signed in users read announcements"
  on public.admin_announcements for select to authenticated using (true);
drop policy if exists "admins publish announcements" on public.admin_announcements;
create policy "admins publish announcements"
  on public.admin_announcements for insert to authenticated
  with check ((select auth.uid()) = author_id and public.is_projecthq_admin());

create table if not exists public.notification_email_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  recipient_email text not null,
  subject text not null,
  body text not null,
  status text not null default 'pending' check (status in ('pending','sent','failed')),
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table public.notification_email_queue enable row level security;
revoke all on public.notification_email_queue from anon, authenticated;
grant all on public.notification_email_queue to service_role;

create or replace function public.enqueue_notification_email()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare recipient text;
begin
  select u.email into recipient from auth.users u where u.id = new.user_id;
  if recipient is not null and length(trim(recipient)) > 0 then
    insert into public.notification_email_queue(user_id, recipient_email, subject, body)
    values (new.user_id, recipient, new.title, new.body);
  end if;
  return new;
end;
$$;
revoke all on function public.enqueue_notification_email() from public, anon, authenticated;
drop trigger if exists notifications_enqueue_email on public.notifications;
create trigger notifications_enqueue_email after insert on public.notifications
  for each row execute function public.enqueue_notification_email();

create or replace function public.notify_admins_of_new_request()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare admin_profile record;
begin
  for admin_profile in select p.id from public.profiles p where p.role in ('admin','staff')
  loop
    insert into public.notifications(user_id, request_id, title, body)
    values (admin_profile.id, new.id, 'New student request',
      'A new ' || replace(new.request_type, '_', ' ') || ' request was submitted: "' || new.topic || '".');
  end loop;
  return new;
end;
$$;
revoke all on function public.notify_admins_of_new_request() from public, anon, authenticated;
drop trigger if exists project_requests_notify_admins on public.project_requests;
create trigger project_requests_notify_admins after insert on public.project_requests
  for each row execute function public.notify_admins_of_new_request();

create or replace function public.notify_request_deadline_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.deadline is distinct from old.deadline and new.student_id is not null and new.deadline is not null then
    insert into public.notifications(user_id, request_id, title, body)
    values (new.student_id, new.id, 'Project deadline updated',
      'The deadline for "' || new.topic || '" is now ' || to_char(new.deadline, 'DD Mon YYYY') || '.');
  end if;
  return new;
end;
$$;
revoke all on function public.notify_request_deadline_change() from public, anon, authenticated;
drop trigger if exists project_requests_notify_deadline on public.project_requests;
create trigger project_requests_notify_deadline after update of deadline on public.project_requests
  for each row execute function public.notify_request_deadline_change();

create or replace function public.notify_request_comment()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare project_row record; recipient record;
begin
  select r.id, r.student_id, r.assigned_to, r.topic into project_row
  from public.project_requests r where r.id = new.request_id;
  if project_row.id is null or new.is_internal then return new; end if;

  if exists (select 1 from public.profiles p where p.id = new.author_id and p.role in ('admin','staff')) then
    if project_row.student_id is not null and project_row.student_id <> new.author_id then
      insert into public.notifications(user_id, request_id, title, body)
      values (project_row.student_id, new.request_id, 'New feedback on your project',
        'The ProjectHQ team added feedback to "' || project_row.topic || '".');
    end if;
  else
    for recipient in select p.id from public.profiles p where p.role in ('admin','staff') and p.id <> new.author_id
    loop
      insert into public.notifications(user_id, request_id, title, body)
      values (recipient.id, new.request_id, 'Student replied',
        'A student added a message to "' || project_row.topic || '".');
    end loop;
  end if;
  return new;
end;
$$;
revoke all on function public.notify_request_comment() from public, anon, authenticated;
drop trigger if exists request_comments_notify_recipients on public.request_comments;
create trigger request_comments_notify_recipients after insert on public.request_comments
  for each row execute function public.notify_request_comment();


create or replace function public.notify_milestone_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare project_row record;
begin
  if new.status is not distinct from old.status then return new; end if;
  select r.id, r.student_id, r.topic into project_row
  from public.project_requests r where r.id = new.request_id;
  if project_row.student_id is not null then
    insert into public.notifications(user_id, request_id, title, body)
    values (project_row.student_id, new.request_id, 'Project milestone updated',
      'The milestone "' || new.title || '" for "' || project_row.topic || '" is now ' || replace(new.status, '_', ' ') || '.');
  end if;
  return new;
end;
$$;
revoke all on function public.notify_milestone_update() from public, anon, authenticated;
drop trigger if exists request_milestones_notify_student on public.request_milestones;
create trigger request_milestones_notify_student after update of status on public.request_milestones
  for each row execute function public.notify_milestone_update();

create or replace function public.notify_announcement_audience()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare recipient record;
begin
  for recipient in
    select p.id from public.profiles p
    where new.audience = 'all'
       or (new.audience = 'students' and p.role = 'student')
       or (new.audience = 'admins' and p.role in ('admin','staff'))
  loop
    insert into public.notifications(user_id, title, body)
    values (recipient.id, 'ProjectHQ notice: ' || new.title, new.body);
  end loop;
  return new;
end;
$$;
revoke all on function public.notify_announcement_audience() from public, anon, authenticated;
drop trigger if exists admin_announcements_notify_audience on public.admin_announcements;
create trigger admin_announcements_notify_audience after insert on public.admin_announcements
  for each row execute function public.notify_announcement_audience();
