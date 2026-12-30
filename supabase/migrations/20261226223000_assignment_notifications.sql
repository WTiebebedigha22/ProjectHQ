-- Notify the assigned staff member and audit assignment changes.
create or replace function public.log_project_assignment_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.assigned_to is distinct from new.assigned_to then
    insert into public.request_activity(request_id, actor_id, action, details)
    values (new.id, auth.uid(), 'staff_assignment_changed',
      jsonb_build_object('previous_assignee', old.assigned_to, 'new_assignee', new.assigned_to));

    if new.assigned_to is not null then
      insert into public.notifications(user_id, request_id, title, body)
      values (new.assigned_to, new.id, 'Project assigned to you',
        'You have been assigned to "' || new.topic || '".');
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.log_project_assignment_change() from public, anon, authenticated;
drop trigger if exists project_requests_log_assignment on public.project_requests;
create trigger project_requests_log_assignment
after update of assigned_to on public.project_requests
for each row execute function public.log_project_assignment_change();
