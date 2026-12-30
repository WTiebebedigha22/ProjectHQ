-- Shared, append-only administrator accountability records.
create table if not exists public.admin_accountability_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.project_requests(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null check (event_type in ('request_accepted','request_assigned','request_unassigned','request_status_changed','payment_verified','payment_rejected')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_accountability_events_created_idx
  on public.admin_accountability_events(created_at desc);
create index if not exists admin_accountability_events_request_idx
  on public.admin_accountability_events(request_id, created_at desc);
alter table public.admin_accountability_events enable row level security;
revoke all on public.admin_accountability_events from anon;
grant select on public.admin_accountability_events to authenticated;
drop policy if exists "admins read shared accountability events" on public.admin_accountability_events;
create policy "admins read shared accountability events"
  on public.admin_accountability_events for select to authenticated
  using (public.is_projecthq_admin());
revoke insert, update, delete on public.admin_accountability_events from anon, authenticated;
grant all on public.admin_accountability_events to service_role;

create or replace function public.prevent_accountability_event_mutation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'Accountability records are append-only and cannot be changed or deleted.';
end;
$$;
drop trigger if exists admin_accountability_events_immutable on public.admin_accountability_events;
create trigger admin_accountability_events_immutable
  before update or delete on public.admin_accountability_events
  for each row execute function public.prevent_accountability_event_mutation();

create or replace function public.log_admin_request_accountability()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.assigned_to is distinct from old.assigned_to then
    insert into public.admin_accountability_events(request_id, actor_id, event_type, details)
    values (
      new.id, auth.uid(),
      case when new.assigned_to is null then 'request_unassigned' else 'request_assigned' end,
      jsonb_build_object('previous_assignee', old.assigned_to, 'new_assignee', new.assigned_to)
    );
  end if;
  if new.status is distinct from old.status then
    insert into public.admin_accountability_events(request_id, actor_id, event_type, details)
    values (
      new.id, auth.uid(),
      case when old.status = 'submitted' and new.status in ('reviewed','in_progress') then 'request_accepted' else 'request_status_changed' end,
      jsonb_build_object('previous_status', old.status, 'new_status', new.status, 'accepted_by', auth.uid())
    );
  end if;
  return new;
end;
$$;
revoke all on function public.log_admin_request_accountability() from public, anon, authenticated;
drop trigger if exists project_requests_admin_accountability on public.project_requests;
create trigger project_requests_admin_accountability
  after update of assigned_to, status on public.project_requests
  for each row execute function public.log_admin_request_accountability();

-- This is the first payment-verification ledger in ProjectHQ. It records the
-- administrator's explicit verification decision and does not assume an
-- external payment gateway is already integrated.
create table if not exists public.payment_verifications (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.project_requests(id) on delete restrict,
  payment_reference text not null check (length(trim(payment_reference)) between 3 and 180),
  amount numeric(12,2) not null check (amount > 0),
  outcome text not null check (outcome in ('verified','rejected')),
  notes text,
  verified_by uuid not null references public.profiles(id),
  verified_at timestamptz not null default now()
);
create index if not exists payment_verifications_verified_at_idx
  on public.payment_verifications(verified_at desc);
create index if not exists payment_verifications_request_idx
  on public.payment_verifications(request_id, verified_at desc);
alter table public.payment_verifications enable row level security;
revoke all on public.payment_verifications from anon;
grant select, insert on public.payment_verifications to authenticated;
drop policy if exists "admins read all payment verification records" on public.payment_verifications;
create policy "admins read all payment verification records"
  on public.payment_verifications for select to authenticated
  using (public.is_projecthq_admin());
drop policy if exists "admins record payment verification" on public.payment_verifications;
create policy "admins record payment verification"
  on public.payment_verifications for insert to authenticated
  with check (verified_by = (select auth.uid()) and public.is_projecthq_admin());
revoke update, delete on public.payment_verifications from anon, authenticated;

create or replace function public.prevent_payment_verification_mutation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'Payment verification records are immutable. Record a new review instead.';
end;
$$;
drop trigger if exists payment_verifications_immutable on public.payment_verifications;
create trigger payment_verifications_immutable
  before update or delete on public.payment_verifications
  for each row execute function public.prevent_payment_verification_mutation();

create or replace function public.log_payment_verification_event()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.admin_accountability_events(request_id, actor_id, event_type, details, created_at)
  values (
    new.request_id, new.verified_by, 'payment_' || new.outcome,
    jsonb_build_object('payment_verification_id', new.id, 'payment_reference', new.payment_reference, 'amount', new.amount, 'outcome', new.outcome, 'notes', new.notes),
    new.verified_at
  );
  return new;
end;
$$;
revoke all on function public.log_payment_verification_event() from public, anon, authenticated;
drop trigger if exists payment_verifications_log_event on public.payment_verifications;
create trigger payment_verifications_log_event after insert on public.payment_verifications
  for each row execute function public.log_payment_verification_event();
