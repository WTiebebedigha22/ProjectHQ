-- Extend the existing ProjectHQ request workspace. Reuse the original tables,
-- policies and private projecthq-files bucket rather than creating parallel stores.

alter table public.request_milestones
  drop constraint if exists request_milestones_status_check;
alter table public.request_milestones
  add constraint request_milestones_status_check
  check (status in ('pending','in_progress','submitted','revision','approved','completed','blocked'));

create index if not exists request_milestones_request_sort_idx
  on public.request_milestones(request_id, sort_order);
create index if not exists request_comments_request_created_idx
  on public.request_comments(request_id, created_at);
create index if not exists request_files_request_created_idx
  on public.request_files(request_id, created_at);
create index if not exists notifications_user_created_idx
  on public.notifications(user_id, created_at desc);

-- Automatically create a plan for every new request. Chapter requests get
-- milestones only for the selected chapters; full-project requests get five phases.
create or replace function public.seed_request_milestones()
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
      if not exists (
        select 1 from public.request_milestones m
        where m.request_id = new.id and m.sort_order = v_chapter
      ) then
        insert into public.request_milestones(request_id, title, description, sort_order)
        values (new.id, 'Chapter ' || v_chapter,
          'Guidance, review and feedback for chapter ' || v_chapter || '.', v_chapter);
      end if;
    end loop;
  else
    insert into public.request_milestones(request_id, title, description, sort_order)
    select new.id, phase.title, phase.description, phase.sort_order
    from (values
      ('Topic and proposal', 'Refine the topic, objectives and proposal.', 1),
      ('Research and methodology', 'Plan the literature review and research method.', 2),
      ('Implementation and analysis', 'Complete technical work or data analysis.', 3),
      ('Draft review', 'Review the complete draft and apply feedback.', 4),
      ('Final preparation', 'Formatting, presentation and submission readiness.', 5)
    ) as phase(title, description, sort_order)
    where not exists (
      select 1 from public.request_milestones m
      where m.request_id = new.id and m.sort_order = phase.sort_order
    );
  end if;
  return new;
end;
$$;
revoke all on function public.seed_request_milestones() from public, anon, authenticated;
drop trigger if exists project_requests_seed_milestones on public.project_requests;
create trigger project_requests_seed_milestones
after insert on public.project_requests
for each row execute function public.seed_request_milestones();

-- Keep request progress synchronized with the existing milestone table.
create or replace function public.sync_request_progress()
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
  if tg_op = 'DELETE' then
    v_request_id := old.request_id;
  else
    v_request_id := new.request_id;
  end if;

  select count(*), count(*) filter (where status in ('approved','completed'))
    into v_total, v_done
    from public.request_milestones where request_id = v_request_id;

  update public.project_requests
    set progress = case when v_total = 0 then 0
      else round((v_done::numeric / v_total) * 100)::integer end
    where id = v_request_id and status <> 'completed';

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.sync_request_progress() from public, anon, authenticated;
drop trigger if exists request_milestones_sync_progress on public.request_milestones;
create trigger request_milestones_sync_progress
after insert or update or delete on public.request_milestones
for each row execute function public.sync_request_progress();

-- Audit every status change and notify the registered student.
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
      insert into public.notifications(user_id, request_id, title, body)
      values (new.student_id, new.id, 'Project status updated',
        'Your project "' || new.topic || '" is now ' || replace(new.status, '_', ' ') || '.');
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.log_project_status_change() from public, anon, authenticated;
drop trigger if exists project_requests_log_status on public.project_requests;
create trigger project_requests_log_status
after update of status on public.project_requests
for each row execute function public.log_project_status_change();
