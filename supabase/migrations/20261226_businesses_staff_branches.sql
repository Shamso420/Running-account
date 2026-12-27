-- Businesses, staff and branches.
--
-- Before this, every record belonged to one sign-in (user_id = auth.uid()).
-- After this, every record belongs to a business. People join a business as
-- members with a role, and a business can have several branches.
--
--   owner    everything, including deleting the business and naming owners
--   manager  everything except deleting the business or changing owners
--   staff    adds and edits records; deletes only the records they entered
--   viewer   reads only
--
-- A member can be limited to some branches (branch_ids). Empty means all.
-- Records keep user_id as "who entered it".
--
-- Every existing account gets its own business with a "Main" branch, becomes
-- its owner, and all its rows move into that business. Nothing is deleted.
--
-- Safe order: run this, check it, then merge the app. The old app keeps
-- working in between, because a trigger fills in the business and branch
-- when the old app saves without them.
--
-- Run once in the Supabase SQL editor. It runs as one transaction: if any
-- step fails, nothing changes. "Success. No rows returned" means it worked.
-- To undo: supabase/rollback/20261226_businesses_staff_branches_rollback.sql

begin;

-- The site admin check from 20261020_core_tables_rls.sql, made again here
-- in case that file was never run. Same body, so running it twice is harmless.
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false);
$$;

-- ---------------------------------------------------------------------------
-- 1. New tables
-- ---------------------------------------------------------------------------

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  plan text not null default 'free',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  is_main boolean not null default false,
  created_at timestamptz not null default now(),
  unique (business_id, name)
);
create unique index if not exists branches_one_main_per_business
  on public.branches (business_id) where is_main;

create table if not exists public.business_members (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'staff', 'viewer')),
  branch_ids uuid[],
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index if not exists business_members_user_idx on public.business_members (user_id);

create table if not exists public.business_invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  email text not null check (position('@' in email) > 1),
  role text not null check (role in ('manager', 'staff', 'viewer')),
  branch_ids uuid[],
  token text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '14 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null
);
create index if not exists business_invites_business_idx on public.business_invites (business_id);
create index if not exists business_invites_email_idx on public.business_invites (lower(email));

-- ---------------------------------------------------------------------------
-- 2. Membership helpers used by every rule below. SECURITY DEFINER so they
--    can read business_members without going through its own rules.
-- ---------------------------------------------------------------------------

create or replace function public.my_business_role(p_business_id uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select role from public.business_members
  where business_id = p_business_id and user_id = auth.uid();
$$;

create or replace function public.is_business_member(p_business_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.business_members
    where business_id = p_business_id and user_id = auth.uid()
  );
$$;

create or replace function public.has_business_role(p_business_id uuid, p_roles text[])
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(public.my_business_role(p_business_id) = any (p_roles), false);
$$;

create or replace function public.is_business_manager(p_business_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.has_business_role(p_business_id, array['owner', 'manager']);
$$;

-- True when the signed-in person may see this branch of this business.
-- A record with no branch is business-wide and visible to every member.
create or replace function public.can_see_branch(p_business_id uuid, p_branch_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id
      and m.user_id = auth.uid()
      and (m.role in ('owner', 'manager')
           or m.branch_ids is null
           or cardinality(m.branch_ids) = 0
           or p_branch_id is null
           or p_branch_id = any (m.branch_ids))
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. business_id / branch_id on every business record
-- ---------------------------------------------------------------------------

alter table public.entries
  add column if not exists business_id uuid references public.businesses(id) on delete cascade,
  add column if not exists branch_id uuid references public.branches(id),
  add column if not exists private boolean not null default false;
alter table public.customers
  add column if not exists business_id uuid references public.businesses(id) on delete cascade;
alter table public.goals
  add column if not exists business_id uuid references public.businesses(id) on delete cascade;
alter table public.inventory
  add column if not exists business_id uuid references public.businesses(id) on delete cascade,
  add column if not exists branch_id uuid references public.branches(id);
alter table public.sale_payments
  add column if not exists business_id uuid references public.businesses(id) on delete cascade,
  add column if not exists branch_id uuid references public.branches(id);

create index if not exists entries_business_idx on public.entries (business_id, entry_date);
create index if not exists customers_business_idx on public.customers (business_id);
create index if not exists goals_business_idx on public.goals (business_id);
create index if not exists inventory_business_idx on public.inventory (business_id);
create index if not exists sale_payments_business_idx on public.sale_payments (business_id);

-- user_id now means "who entered it". If that person's sign-in is deleted,
-- the record stays with the business instead of being deleted with them.
do $$
declare
  t text;
  c record;
begin
  foreach t in array array['entries', 'customers', 'goals', 'inventory', 'sale_payments'] loop
    for c in
      select con.conname
      from pg_constraint con
      join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
      where con.conrelid = ('public.' || t)::regclass
        and con.contype = 'f'
        and con.confrelid = 'auth.users'::regclass
        and att.attname = 'user_id'
    loop
      execute format('alter table public.%I drop constraint %I', t, c.conname);
    end loop;
    execute format('alter table public.%I alter column user_id drop not null', t);
    execute format('alter table public.%I alter column user_id set default auth.uid()', t);
    execute format(
      'alter table public.%I add constraint %I foreign key (user_id) references auth.users(id) on delete set null',
      t, t || '_user_id_fkey');
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Move existing data: one business per existing account
-- ---------------------------------------------------------------------------

do $$
declare
  u record;
  b uuid;
  br uuid;
  t text;
  left_over bigint;
begin
  for u in
    select au.id, au.email, au.raw_user_meta_data, coalesce(p.plan, 'free') as plan
    from auth.users au
    left join public.profiles p on p.id = au.id
    order by au.created_at
  loop
    -- Re-running this file is safe: an account that already owns a business is skipped.
    if exists (select 1 from public.business_members where user_id = u.id and role = 'owner') then
      continue;
    end if;

    insert into public.businesses (name, plan, created_by)
    values (
      left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'username'), ''),
                    nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
                    'My') || '''s business', 80),
      u.plan, u.id)
    returning id into b;

    insert into public.branches (business_id, name, is_main) values (b, 'Main', true) returning id into br;
    insert into public.business_members (business_id, user_id, role) values (b, u.id, 'owner');

    update public.entries set business_id = b, branch_id = br where user_id = u.id and business_id is null;
    update public.customers set business_id = b where user_id = u.id and business_id is null;
    update public.goals set business_id = b where user_id = u.id and business_id is null;
    update public.inventory set business_id = b, branch_id = br where user_id = u.id and business_id is null;
  end loop;

  -- Payments follow the sale or debt they belong to.
  update public.sale_payments sp
  set business_id = e.business_id, branch_id = e.branch_id
  from public.entries e
  where e.id = sp.entry_id and sp.business_id is null;

  -- Every row must now have a business. If not, stop and change nothing.
  foreach t in array array['entries', 'customers', 'goals', 'inventory', 'sale_payments'] loop
    execute format('select count(*) from public.%I where business_id is null', t) into left_over;
    if left_over > 0 then
      raise exception '% rows in % have no owner account, so they could not be moved. Nothing was changed.', left_over, t;
    end if;
  end loop;
end $$;

alter table public.entries alter column business_id set not null;
alter table public.customers alter column business_id set not null;
alter table public.goals alter column business_id set not null;
alter table public.inventory alter column business_id set not null;
alter table public.sale_payments alter column business_id set not null;

-- Customer codes are now counted per business. Skipped (with a notice) if
-- the existing data already repeats a code inside one business.
do $$
begin
  create unique index if not exists customers_business_code_uq on public.customers (business_id, code);
exception when unique_violation then
  raise notice 'Customer codes repeat inside a business; the unique code rule was not added.';
end $$;

-- ---------------------------------------------------------------------------
-- 5. Fill in business and branch when a save leaves them out (the old app,
--    or a save with no branch picked), and stop records moving between
--    businesses or pointing at another business's branch.
-- ---------------------------------------------------------------------------

create or replace function public.default_business_for_me()
returns uuid
language sql stable security definer set search_path = public
as $$
  select m.business_id from public.business_members m
  where m.user_id = auth.uid()
  order by (m.role = 'owner') desc, m.created_at
  limit 1;
$$;

create or replace function public.default_branch_for_me(p_business_id uuid)
returns uuid
language sql stable security definer set search_path = public
as $$
  select br.id from public.branches br
  join public.business_members m on m.business_id = br.business_id and m.user_id = auth.uid()
  where br.business_id = p_business_id
    and (m.role in ('owner', 'manager') or m.branch_ids is null or cardinality(m.branch_ids) = 0
         or br.id = any (m.branch_ids))
  order by br.is_main desc, br.created_at
  limit 1;
$$;

create or replace function public.fill_record_business()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  has_branch boolean := tg_table_name in ('entries', 'inventory', 'sale_payments');
  v_branch uuid;
begin
  if tg_op = 'UPDATE' then
    if new.business_id is distinct from old.business_id then
      raise exception 'A record cannot be moved to another business.';
    end if;
  else
    if new.user_id is null then
      new.user_id := auth.uid();
    end if;
    if tg_table_name = 'sale_payments' and new.business_id is null then
      select e.business_id, e.branch_id into new.business_id, new.branch_id
      from public.entries e where e.id = new.entry_id;
    end if;
    if new.business_id is null then
      new.business_id := public.default_business_for_me();
    end if;
  end if;

  if has_branch then
    v_branch := (to_jsonb(new) ->> 'branch_id')::uuid;
    if v_branch is null and tg_op = 'INSERT' and new.business_id is not null then
      v_branch := public.default_branch_for_me(new.business_id);
      new := jsonb_populate_record(new, jsonb_build_object('branch_id', v_branch));
    end if;
    if v_branch is not null and not exists (
      select 1 from public.branches where id = v_branch and business_id = new.business_id
    ) then
      raise exception 'That branch belongs to another business.';
    end if;
  end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['entries', 'customers', 'goals', 'inventory', 'sale_payments'] loop
    execute format('drop trigger if exists fill_record_business on public.%I', t);
    execute format(
      'create trigger fill_record_business before insert or update on public.%I
         for each row execute function public.fill_record_business()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Row level security on business records. Old per-user rules are removed.
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
  pol record;
begin
  foreach t in array array['entries', 'customers', 'goals', 'inventory', 'sale_payments'] loop
    execute format('alter table public.%I enable row level security', t);
    for pol in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', pol.policyname, t);
    end loop;
  end loop;
end $$;

-- entries: private entries are seen only by owners and managers.
create policy entries_select on public.entries for select using (
  public.is_admin()
  or (public.can_see_branch(business_id, branch_id)
      and (not private or public.is_business_manager(business_id)))
);
create policy entries_insert on public.entries for insert with check (
  user_id = auth.uid()
  and public.has_business_role(business_id, array['owner', 'manager', 'staff'])
  and public.can_see_branch(business_id, branch_id)
  and (not private or public.is_business_manager(business_id))
);
create policy entries_update on public.entries for update
using (
  public.has_business_role(business_id, array['owner', 'manager', 'staff'])
  and public.can_see_branch(business_id, branch_id)
  and (not private or public.is_business_manager(business_id))
)
with check (
  public.has_business_role(business_id, array['owner', 'manager', 'staff'])
  and public.can_see_branch(business_id, branch_id)
  and (not private or public.is_business_manager(business_id))
);
create policy entries_delete on public.entries for delete using (
  public.is_business_manager(business_id)
  or (public.has_business_role(business_id, array['staff'])
      and user_id = auth.uid()
      and public.can_see_branch(business_id, branch_id)
      and not private)
);

-- inventory: same as entries, without private.
create policy inventory_select on public.inventory for select using (
  public.can_see_branch(business_id, branch_id)
);
create policy inventory_insert on public.inventory for insert with check (
  user_id = auth.uid()
  and public.has_business_role(business_id, array['owner', 'manager', 'staff'])
  and public.can_see_branch(business_id, branch_id)
);
create policy inventory_update on public.inventory for update
using (public.has_business_role(business_id, array['owner', 'manager', 'staff']) and public.can_see_branch(business_id, branch_id))
with check (public.has_business_role(business_id, array['owner', 'manager', 'staff']) and public.can_see_branch(business_id, branch_id));
create policy inventory_delete on public.inventory for delete using (
  public.is_business_manager(business_id)
  or (public.has_business_role(business_id, array['staff']) and user_id = auth.uid()
      and public.can_see_branch(business_id, branch_id))
);

-- sale_payments: only on sales and debts the person can see.
create policy sale_payments_select on public.sale_payments for select using (
  public.can_see_branch(business_id, branch_id)
  and exists (select 1 from public.entries e where e.id = entry_id)
);
create policy sale_payments_insert on public.sale_payments for insert with check (
  user_id = auth.uid()
  and public.has_business_role(business_id, array['owner', 'manager', 'staff'])
  and public.can_see_branch(business_id, branch_id)
  and exists (select 1 from public.entries e where e.id = entry_id and e.business_id = sale_payments.business_id)
);
create policy sale_payments_update on public.sale_payments for update
using (public.has_business_role(business_id, array['owner', 'manager', 'staff']) and public.can_see_branch(business_id, branch_id))
with check (public.has_business_role(business_id, array['owner', 'manager', 'staff']) and public.can_see_branch(business_id, branch_id));
create policy sale_payments_delete on public.sale_payments for delete using (
  public.is_business_manager(business_id)
  or (public.has_business_role(business_id, array['staff']) and user_id = auth.uid())
);

-- customers: shared by all branches.
create policy customers_select on public.customers for select using (public.is_business_member(business_id));
create policy customers_insert on public.customers for insert with check (
  public.has_business_role(business_id, array['owner', 'manager', 'staff'])
);
create policy customers_update on public.customers for update
using (public.has_business_role(business_id, array['owner', 'manager', 'staff']))
with check (public.has_business_role(business_id, array['owner', 'manager', 'staff']));
create policy customers_delete on public.customers for delete using (public.is_business_manager(business_id));

-- goals: everyone reads, owners and managers set them.
create policy goals_select on public.goals for select using (public.is_business_member(business_id));
create policy goals_insert on public.goals for insert with check (public.is_business_manager(business_id));
create policy goals_update on public.goals for update
using (public.is_business_manager(business_id)) with check (public.is_business_manager(business_id));
create policy goals_delete on public.goals for delete using (public.is_business_manager(business_id));

-- ---------------------------------------------------------------------------
-- 6b. The other older tables. Every rule on them is removed, including any
--     made by hand in the Supabase editor, and only these come back:
--     profiles: you read your own (the site admin reads all), no direct writes;
--     approved_devices: your own rows only;
--     role_pins: no direct access at all (only check_role_pin reads it).
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
  pol record;
begin
  foreach t in array array['profiles', 'approved_devices', 'role_pins'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('alter table public.%I enable row level security', t);
    for pol in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', pol.policyname, t);
    end loop;
  end loop;

  create policy profiles_select on public.profiles for select using (auth.uid() = id or public.is_admin());

  if to_regclass('public.approved_devices') is not null then
    create policy approved_devices_select on public.approved_devices for select using (auth.uid() = user_id);
    create policy approved_devices_insert on public.approved_devices for insert with check (auth.uid() = user_id);
    create policy approved_devices_update on public.approved_devices for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
    create policy approved_devices_delete on public.approved_devices for delete using (auth.uid() = user_id);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 7. Rules on the new tables. Changes to members and invites go only
--    through the functions in part 8, which check roles.
-- ---------------------------------------------------------------------------

alter table public.businesses enable row level security;
alter table public.branches enable row level security;
alter table public.business_members enable row level security;
alter table public.business_invites enable row level security;

revoke all on public.businesses, public.branches, public.business_members, public.business_invites from anon, authenticated;
grant select on public.businesses to authenticated;
grant update (name) on public.businesses to authenticated;
grant select, insert, delete on public.branches to authenticated;
grant update (name) on public.branches to authenticated;
grant select on public.business_members to authenticated;
grant select, delete on public.business_invites to authenticated;

drop policy if exists businesses_select on public.businesses;
create policy businesses_select on public.businesses for select using (public.is_business_member(id) or public.is_admin());
drop policy if exists businesses_update on public.businesses;
create policy businesses_update on public.businesses for update
using (public.has_business_role(id, array['owner'])) with check (public.has_business_role(id, array['owner']));

drop policy if exists branches_select on public.branches;
create policy branches_select on public.branches for select using (public.is_business_member(business_id) or public.is_admin());
drop policy if exists branches_insert on public.branches;
create policy branches_insert on public.branches for insert with check (public.is_business_manager(business_id) and not is_main);
drop policy if exists branches_update on public.branches;
create policy branches_update on public.branches for update
using (public.is_business_manager(business_id)) with check (public.is_business_manager(business_id));
-- A branch that still has records cannot be deleted (the database refuses).
drop policy if exists branches_delete on public.branches;
create policy branches_delete on public.branches for delete using (public.is_business_manager(business_id) and not is_main);

drop policy if exists business_members_select on public.business_members;
create policy business_members_select on public.business_members for select
using (public.is_business_member(business_id) or public.is_admin());

drop policy if exists business_invites_select on public.business_invites;
create policy business_invites_select on public.business_invites for select using (public.is_business_manager(business_id));
drop policy if exists business_invites_delete on public.business_invites;
create policy business_invites_delete on public.business_invites for delete using (public.is_business_manager(business_id));

-- ---------------------------------------------------------------------------
-- 8. Functions the app calls
-- ---------------------------------------------------------------------------

create or replace function public.my_email()
returns text
language sql stable security definer set search_path = public
as $$ select lower(email) from auth.users where id = auth.uid(); $$;

-- Start a new business. The caller becomes its owner and gets a Main branch.
create or replace function public.create_business(p_name text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare b uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if p_name is null or length(trim(p_name)) = 0 then raise exception 'business_name_required'; end if;
  if (select count(*) from public.business_members where user_id = auth.uid() and role = 'owner') >= 10 then
    raise exception 'too_many_businesses';
  end if;
  insert into public.businesses (name, created_by) values (trim(p_name), auth.uid()) returning id into b;
  insert into public.branches (business_id, name, is_main) values (b, 'Main', true);
  insert into public.business_members (business_id, user_id, role) values (b, auth.uid(), 'owner');
  return b;
end;
$$;

create or replace function public._check_branch_ids(p_business_id uuid, p_branch_ids uuid[])
returns uuid[]
language plpgsql stable security definer set search_path = public
as $$
begin
  if p_branch_ids is null or cardinality(p_branch_ids) = 0 then return null; end if;
  if exists (
    select 1 from unnest(p_branch_ids) as x(id)
    where not exists (select 1 from public.branches br where br.id = x.id and br.business_id = p_business_id)
  ) then
    raise exception 'unknown_branch';
  end if;
  return p_branch_ids;
end;
$$;

-- Invite someone by email. Returns the code for the join link.
-- Owners can invite managers, staff and viewers. Managers can invite staff and viewers.
create or replace function public.create_invite(p_business_id uuid, p_email text, p_role text, p_branch_ids uuid[] default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  my_role text := public.my_business_role(p_business_id);
  v_email text := lower(trim(p_email));
  v_token text;
begin
  if my_role is null or my_role not in ('owner', 'manager') then raise exception 'not_allowed'; end if;
  if p_role not in ('manager', 'staff', 'viewer') then raise exception 'bad_role'; end if;
  if p_role = 'manager' and my_role <> 'owner' then raise exception 'not_allowed'; end if;
  if v_email is null or position('@' in v_email) < 2 then raise exception 'bad_email'; end if;
  if exists (
    select 1 from public.business_members m join auth.users au on au.id = m.user_id
    where m.business_id = p_business_id and lower(au.email) = v_email
  ) then
    raise exception 'already_member';
  end if;

  delete from public.business_invites
  where business_id = p_business_id and lower(email) = v_email and accepted_at is null;

  insert into public.business_invites (business_id, email, role, branch_ids, invited_by)
  values (p_business_id, v_email, p_role,
          case when p_role = 'manager' then null else public._check_branch_ids(p_business_id, p_branch_ids) end,
          auth.uid())
  returning token into v_token;
  return v_token;
end;
$$;

-- What a join link is for, so the join page can explain it.
create or replace function public.invite_info(p_token text)
returns table (business_name text, role text, email text, expired boolean, accepted boolean)
language sql stable security definer set search_path = public
as $$
  select b.name, i.role, i.email, i.expires_at < now(), i.accepted_at is not null
  from public.business_invites i join public.businesses b on b.id = i.business_id
  where i.token = p_token and auth.uid() is not null;
$$;

-- Open invites sent to the signed-in person's email.
create or replace function public.my_invites()
returns table (id uuid, business_name text, role text, invited_by_email text, expires_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select i.id, b.name, i.role, au.email, i.expires_at
  from public.business_invites i
  join public.businesses b on b.id = i.business_id
  left join auth.users au on au.id = i.invited_by
  where lower(i.email) = public.my_email()
    and i.accepted_at is null and i.expires_at > now()
  order by i.created_at desc;
$$;

-- Accept an invite, by the link's code or by its id. Only the invited email can accept.
create or replace function public.accept_invite(p_token text default null, p_invite_id uuid default null)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare inv public.business_invites%rowtype;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into inv from public.business_invites
  where (p_token is not null and token = p_token) or (p_invite_id is not null and id = p_invite_id)
  limit 1
  for update;
  if not found then raise exception 'invite_not_found'; end if;
  if inv.accepted_at is not null then raise exception 'invite_used'; end if;
  if inv.expires_at < now() then raise exception 'invite_expired'; end if;
  if lower(inv.email) is distinct from public.my_email() then raise exception 'invite_other_email'; end if;

  insert into public.business_members (business_id, user_id, role, branch_ids)
  values (inv.business_id, auth.uid(), inv.role, inv.branch_ids)
  on conflict (business_id, user_id) do nothing;

  update public.business_invites set accepted_at = now(), accepted_by = auth.uid() where id = inv.id;
  return inv.business_id;
end;
$$;

-- Members of a business with their emails (any member can see the list).
create or replace function public.list_members(p_business_id uuid)
returns table (user_id uuid, email text, role text, branch_ids uuid[], joined_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select m.user_id, au.email, m.role, m.branch_ids, m.created_at
  from public.business_members m left join auth.users au on au.id = m.user_id
  where m.business_id = p_business_id and public.is_business_member(p_business_id)
  order by case m.role when 'owner' then 0 when 'manager' then 1 when 'staff' then 2 else 3 end, m.created_at;
$$;

-- Change someone's role or branches.
-- Owners can change anyone, as long as the business keeps at least one owner.
-- Managers can change staff and viewers, and only to staff or viewer.
create or replace function public.update_member(p_business_id uuid, p_user_id uuid, p_role text, p_branch_ids uuid[] default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  my_role text := public.my_business_role(p_business_id);
  their_role text;
begin
  select role into their_role from public.business_members where business_id = p_business_id and user_id = p_user_id;
  if their_role is null then raise exception 'not_a_member'; end if;
  if p_role not in ('owner', 'manager', 'staff', 'viewer') then raise exception 'bad_role'; end if;
  if my_role = 'owner' then
    null;
  elsif my_role = 'manager' then
    if their_role not in ('staff', 'viewer') or p_role not in ('staff', 'viewer') then raise exception 'not_allowed'; end if;
  else
    raise exception 'not_allowed';
  end if;
  if their_role = 'owner' and p_role <> 'owner' and (
    select count(*) from public.business_members where business_id = p_business_id and role = 'owner'
  ) <= 1 then
    raise exception 'last_owner';
  end if;
  update public.business_members
  set role = p_role,
      branch_ids = case when p_role in ('owner', 'manager') then null else public._check_branch_ids(p_business_id, p_branch_ids) end
  where business_id = p_business_id and user_id = p_user_id;
end;
$$;

-- Remove someone, or leave yourself. The last owner cannot leave.
create or replace function public.remove_member(p_business_id uuid, p_user_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  my_role text := public.my_business_role(p_business_id);
  their_role text;
begin
  select role into their_role from public.business_members where business_id = p_business_id and user_id = p_user_id;
  if their_role is null then raise exception 'not_a_member'; end if;
  if p_user_id <> auth.uid() then
    if my_role = 'owner' then
      null;
    elsif my_role = 'manager' and their_role in ('staff', 'viewer') then
      null;
    else
      raise exception 'not_allowed';
    end if;
  end if;
  if their_role = 'owner' and (
    select count(*) from public.business_members where business_id = p_business_id and role = 'owner'
  ) <= 1 then
    raise exception 'last_owner';
  end if;
  delete from public.business_members where business_id = p_business_id and user_id = p_user_id;
end;
$$;

-- Delete a whole business and everything in it. Owners only, and the
-- business name must be typed to confirm.
create or replace function public.delete_business(p_business_id uuid, p_confirm_name text)
returns void
language plpgsql security definer set search_path = public
as $$
declare v_name text;
begin
  if not public.has_business_role(p_business_id, array['owner']) then raise exception 'not_allowed'; end if;
  select name into v_name from public.businesses where id = p_business_id;
  if lower(trim(coalesce(p_confirm_name, ''))) <> lower(trim(v_name)) then raise exception 'name_mismatch'; end if;
  delete from public.businesses where id = p_business_id;
end;
$$;

-- Site admin: set a business's plan (replaces admin_set_plan for businesses).
create or replace function public.admin_set_business_plan(p_business_id uuid, p_plan text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  if p_plan not in ('free', 'business') then raise exception 'bad_plan'; end if;
  update public.businesses set plan = p_plan where id = p_business_id;
end;
$$;

-- Delete my sign-in. Businesses I alone own are deleted with all their data,
-- but only if nobody else is in them; otherwise I must hand over or delete
-- that business first. My memberships elsewhere end, and records I entered
-- there stay with those businesses. The p_admin_pin argument is kept only so
-- the old app keeps working until the new one is live; it is ignored.
drop function if exists public.delete_my_account();
drop function if exists public.delete_my_account(text);
create or replace function public.delete_my_account(p_admin_pin text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  m record;
  t text;
begin
  if uid is null then raise exception 'Not signed in'; end if;

  for m in
    select business_id from public.business_members mm
    where mm.user_id = uid and mm.role = 'owner'
      and not exists (
        select 1 from public.business_members o
        where o.business_id = mm.business_id and o.role = 'owner' and o.user_id <> uid)
  loop
    if exists (select 1 from public.business_members o where o.business_id = m.business_id and o.user_id <> uid) then
      raise exception 'owns_shared_business';
    end if;
  end loop;

  delete from public.businesses b
  where exists (select 1 from public.business_members mm where mm.business_id = b.id and mm.user_id = uid and mm.role = 'owner')
    and not exists (select 1 from public.business_members o where o.business_id = b.id and o.user_id <> uid);

  foreach t in array array['approved_devices', 'role_pins'] loop
    if to_regclass('public.' || t) is not null then
      execute format('delete from public.%I where user_id = $1', t) using uid;
    end if;
  end loop;

  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'my_business_role(uuid)', 'is_business_member(uuid)', 'has_business_role(uuid, text[])',
    'is_business_manager(uuid)', 'can_see_branch(uuid, uuid)', 'default_business_for_me()',
    'default_branch_for_me(uuid)', 'my_email()', 'create_business(text)', 'create_invite(uuid, text, text, uuid[])',
    'invite_info(text)', 'my_invites()', 'accept_invite(text, uuid)', 'list_members(uuid)',
    'update_member(uuid, uuid, text, uuid[])', 'remove_member(uuid, uuid)', 'delete_business(uuid, text)',
    'admin_set_business_plan(uuid, text)', 'delete_my_account(text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke all on function public._check_branch_ids(uuid, uuid[]) from public, anon, authenticated;
  revoke all on function public.fill_record_business() from public, anon, authenticated;
end $$;


-- Last check: list any table in the public schema that still has row level
-- security off, so it can be looked at. This only prints a notice.
do $$
declare r record;
begin
  for r in
    select c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity
  loop
    raise notice 'Row level security is OFF on table %', r.relname;
  end loop;
end $$;

commit;
