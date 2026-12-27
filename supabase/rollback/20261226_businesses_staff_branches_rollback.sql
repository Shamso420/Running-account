-- Undoes 20261226_businesses_staff_branches.sql and goes back to one sign-in
-- owning its rows. Run 20261226b_double_entry_ledger_rollback.sql first.
--
-- Every record goes back to the business's first owner, including records
-- staff entered, so the owner keeps seeing everything. Staff lose access.
-- Branches, members and invites are deleted. If one sign-in owned several
-- businesses, their records are merged into that one sign-in.
-- Put the old app back live (Vercel: promote the previous deployment)
-- before or right after running this.

begin;

do $$
declare
  t text;
  pol record;
  c record;
begin
  if to_regclass('public.journal_lines') is not null then
    raise exception 'Run 20261226b_double_entry_ledger_rollback.sql first.';
  end if;

  foreach t in array array['entries', 'customers', 'goals', 'inventory', 'sale_payments'] loop
    execute format('drop trigger if exists fill_record_business on public.%I', t);
    for pol in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', pol.policyname, t);
    end loop;
  end loop;

  foreach t in array array['entries', 'customers', 'goals', 'inventory', 'sale_payments'] loop

    -- Hand every row back to the business's first owner.
    execute format($f$
      update public.%I r set user_id = o.user_id
      from (
        select distinct on (business_id) business_id, user_id
        from public.business_members where role = 'owner'
        order by business_id, created_at
      ) o
      where o.business_id = r.business_id and r.user_id is distinct from o.user_id
    $f$, t);
    execute format('delete from public.%I where user_id is null', t);

    for c in
      select con.conname from pg_constraint con
      join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
      where con.conrelid = ('public.' || t)::regclass and con.contype = 'f'
        and con.confrelid = 'auth.users'::regclass and att.attname = 'user_id'
    loop
      execute format('alter table public.%I drop constraint %I', t, c.conname);
    end loop;
    execute format('alter table public.%I alter column user_id drop default', t);
    execute format('alter table public.%I alter column user_id set not null', t);
    execute format('alter table public.%I add constraint %I foreign key (user_id) references auth.users(id) on delete cascade',
      t, t || '_user_id_fkey');

    execute format('alter table public.%I drop column if exists branch_id', t);
    execute format('alter table public.%I drop column if exists business_id', t);
  end loop;
end $$;

-- The per-sign-in rules from before.
create policy entries_select on public.entries for select using (auth.uid() = user_id or public.is_admin());
create policy entries_insert on public.entries for insert with check (auth.uid() = user_id);
create policy entries_update on public.entries for update using (auth.uid() = user_id);
create policy entries_delete on public.entries for delete using (auth.uid() = user_id);
create policy customers_select on public.customers for select using (auth.uid() = user_id);
create policy customers_insert on public.customers for insert with check (auth.uid() = user_id);
create policy customers_update on public.customers for update using (auth.uid() = user_id);
create policy customers_delete on public.customers for delete using (auth.uid() = user_id);
create policy goals_select on public.goals for select using (auth.uid() = user_id);
create policy goals_insert on public.goals for insert with check (auth.uid() = user_id);
create policy goals_update on public.goals for update using (auth.uid() = user_id);
create policy goals_delete on public.goals for delete using (auth.uid() = user_id);
create policy inventory_select_own on public.inventory for select using (auth.uid() = user_id);
create policy inventory_insert_own on public.inventory for insert with check (auth.uid() = user_id);
create policy inventory_update_own on public.inventory for update using (auth.uid() = user_id);
create policy inventory_delete_own on public.inventory for delete using (auth.uid() = user_id);
create policy sale_payments_select_own on public.sale_payments for select using (auth.uid() = user_id);
create policy sale_payments_insert_own on public.sale_payments for insert with check (auth.uid() = user_id);
create policy sale_payments_update_own on public.sale_payments for update using (auth.uid() = user_id);
create policy sale_payments_delete_own on public.sale_payments for delete using (auth.uid() = user_id);

drop function if exists public.create_business(text);
drop function if exists public.create_invite(uuid, text, text, uuid[]);
drop function if exists public.invite_info(text);
drop function if exists public.my_invites();
drop function if exists public.accept_invite(text, uuid);
drop function if exists public.list_members(uuid);
drop function if exists public.update_member(uuid, uuid, text, uuid[]);
drop function if exists public.remove_member(uuid, uuid);
drop function if exists public.delete_business(uuid, text);
drop function if exists public.admin_set_business_plan(uuid, text);
drop function if exists public.fill_record_business();
drop function if exists public._check_branch_ids(uuid, uuid[]);
drop function if exists public.default_branch_for_me(uuid);
drop function if exists public.default_business_for_me();
drop function if exists public.my_email();

drop table if exists public.business_invites;
drop table if exists public.business_members;
drop table if exists public.branches;
drop table if exists public.businesses;

drop function if exists public.can_see_branch(uuid, uuid);
drop function if exists public.is_business_manager(uuid);
drop function if exists public.has_business_role(uuid, text[]);
drop function if exists public.is_business_member(uuid);
drop function if exists public.my_business_role(uuid);

-- delete_my_account as it was in 20261225b (Admin PIN checked on shared logins).
drop function if exists public.delete_my_account(text);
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
$$;
revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;

commit;
