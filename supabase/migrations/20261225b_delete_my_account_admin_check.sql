-- Replaces delete_my_account() with a version that checks the role in the
-- database, not only in the app. On an account with shared-login roles
-- turned on, the caller must give the Admin PIN, checked with the same
-- check_role_pin() function the app uses at sign-in. Accounts without roles
-- work as before.
-- Run this once in the Supabase SQL editor. "Success. No rows returned"
-- means it worked.
--
-- Safe to run at any time: once 20261226_businesses_staff_branches.sql has
-- been run, this file changes nothing, because that file's version of
-- delete_my_account() replaces this one.

do $outer$
begin
  if to_regclass('public.business_members') is not null then
    raise notice 'Skipped: the businesses migration already replaced delete_my_account().';
    return;
  end if;

  execute 'drop function if exists public.delete_my_account()';

  execute $fn$
create or replace function public.delete_my_account(p_admin_pin text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  shared boolean := false;
  pin_role text;
  t text;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;

  select coalesce(use_roles, false) into shared from public.profiles where id = uid;

  if coalesce(shared, false) then
    if p_admin_pin is null or length(trim(p_admin_pin)) = 0 then
      raise exception 'admin_pin_required';
    end if;
    select public.check_role_pin(trim(p_admin_pin))::text into pin_role;
    if pin_role is distinct from 'admin' then
      raise exception 'admin_pin_wrong';
    end if;
  end if;

  foreach t in array array['sale_payments', 'inventory', 'approved_devices', 'goals', 'entries', 'customers'] loop
    if to_regclass('public.' || t) is not null then
      execute format('delete from public.%I where user_id = $1', t) using uid;
    end if;
  end loop;

  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
end;
$$
  $fn$;

  execute 'revoke all on function public.delete_my_account(text) from public, anon';
  execute 'grant execute on function public.delete_my_account(text) to authenticated';
end
$outer$;
