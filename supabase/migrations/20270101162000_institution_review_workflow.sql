-- Admin-only institution review endpoint. The table remains unavailable for
-- direct client writes; all state transitions are checked in this function.
create or replace function public.review_projecthq_institution(
  p_institution_id uuid,
  p_decision text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not public.is_projecthq_admin() then
    raise exception 'You are not authorised to review institutions.';
  end if;
  if p_decision not in ('approved','rejected') then
    raise exception 'Choose approve or reject.';
  end if;
  update public.institutions
     set review_status = p_decision,
         is_active = (p_decision = 'approved')
   where id = p_institution_id
     and review_status = 'pending';
  if not found then
    raise exception 'This institution is no longer awaiting review.';
  end if;
end;
$function$;
revoke all on function public.review_projecthq_institution(uuid,text) from public, anon;
grant execute on function public.review_projecthq_institution(uuid,text) to authenticated;
