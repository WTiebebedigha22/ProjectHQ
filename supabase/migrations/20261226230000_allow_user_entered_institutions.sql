create or replace function public.resolve_or_create_institution(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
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

  insert into public.institutions (name, slug, is_active)
  values (cleaned_name, institution_slug, true)
  on conflict (slug) do update
    set is_active = true
  returning id into resolved_id;

  return resolved_id;
end;
$$;

revoke all on function public.resolve_or_create_institution(text) from public;
grant execute on function public.resolve_or_create_institution(text) to anon, authenticated;
