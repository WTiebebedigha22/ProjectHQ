-- Promote the two explicitly trusted ProjectHQ accounts after email verification.
-- The allowlist is enforced in the database, never from client-submitted metadata.

create or replace function public.promote_allowlisted_projecthq_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.email_confirmed_at is not null
     and lower(trim(coalesce(new.email, ''))) in (
       'wtiebebedigha1@gmail.com',
       'odiaseella1@gmail.com'
     ) then
    update public.profiles
       set role = 'admin'
     where id = new.id;
  end if;

  return new;
end;
$function$;

revoke all on function public.promote_allowlisted_projecthq_admin()
  from public, anon, authenticated;

drop trigger if exists promote_allowlisted_projecthq_admin on auth.users;
create trigger promote_allowlisted_projecthq_admin
after insert or update on auth.users
for each row
execute function public.promote_allowlisted_projecthq_admin();

-- Also promote these accounts if they were already verified before this migration.
update public.profiles as p
   set role = 'admin'
  from auth.users as u
 where p.id = u.id
   and u.email_confirmed_at is not null
   and lower(trim(coalesce(u.email, ''))) in (
     'wtiebebedigha1@gmail.com',
     'odiaseella1@gmail.com'
   );
