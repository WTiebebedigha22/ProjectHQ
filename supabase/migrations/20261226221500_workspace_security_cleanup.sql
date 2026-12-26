-- Remove redundant indexes and avoid overlapping milestone SELECT policies.
drop index if exists public.request_comments_request_created_idx;
drop index if exists public.request_milestones_request_sort_idx;

drop policy if exists "admins manage milestones" on public.request_milestones;
drop policy if exists "admins insert milestones" on public.request_milestones;
drop policy if exists "admins update milestones" on public.request_milestones;
drop policy if exists "admins delete milestones" on public.request_milestones;

create policy "admins insert milestones" on public.request_milestones
for insert to authenticated with check (public.is_projecthq_admin());

create policy "admins update milestones" on public.request_milestones
for update to authenticated
using (public.is_projecthq_admin())
with check (public.is_projecthq_admin());

create policy "admins delete milestones" on public.request_milestones
for delete to authenticated using (public.is_projecthq_admin());

-- These functions are trigger-only. They do not need to be exposed as RPC endpoints.
revoke all on function public.handle_new_projecthq_user() from public, anon, authenticated;

-- RLS policies call this helper for authenticated authorization checks.
revoke all on function public.is_projecthq_admin() from public, anon;
grant execute on function public.is_projecthq_admin() to authenticated;
