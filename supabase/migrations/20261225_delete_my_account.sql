-- Lets a signed-in person delete their own account and everything in it,
-- from the "Delete account" option in the app's menu.
-- Run this once in the Supabase SQL editor. "Success. No rows returned"
-- means it worked. It only ever touches the account that calls it.
-- Tables that don't exist in this project are skipped.

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  t text;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;

  foreach t in array array['sale_payments', 'inventory', 'approved_devices', 'goals', 'entries', 'customers'] loop
    if to_regclass('public.' || t) is not null then
      execute format('delete from public.%I where user_id = $1', t) using uid;
    end if;
  end loop;

  if to_regclass('public.profiles') is not null then
    delete from public.profiles where id = uid;
  end if;

  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
