-- Lets a signed-in person delete their own account and everything in it,
-- from the "Delete account" option in the app's menu.
-- Run this once in the Supabase SQL editor for this project. Until it is
-- run, the app shows a message asking people to contact you instead.
--
-- It only ever touches the account that calls it (auth.uid()), so one
-- person can never delete someone else's data.

create or replace function delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;

  delete from sale_payments where user_id = uid;
  delete from inventory where user_id = uid;
  delete from approved_devices where user_id = uid;
  delete from goals where user_id = uid;
  delete from entries where user_id = uid;
  delete from customers where user_id = uid;
  delete from profiles where id = uid;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function delete_my_account() from public, anon;
grant execute on function delete_my_account() to authenticated;
