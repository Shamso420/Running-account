-- Practice copy of the live database's shape, for testing migrations on a
-- plain local Postgres (not Supabase). It recreates what Supabase provides
-- (auth schema, roles, auth.uid()) and the tables that were first made by
-- hand in the Supabase SQL editor, as far as the app's code shows them.
-- Never run this on the live project.

do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

do $$ begin create role authenticator login noinherit; exception when duplicate_object then null; end $$;
grant anon, authenticated to authenticator;

create schema auth;
grant usage on schema auth to anon, authenticated;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  )::uuid
$$;
grant execute on function auth.uid() to anon, authenticated;

create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text,
  is_admin boolean not null default false,
  plan text default 'free',
  use_roles boolean not null default false,
  created_at timestamptz not null default now()
);
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into public.profiles (id, email) values (new.id, new.email); return new; end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  code text not null, name text not null, phone text,
  created_at timestamptz not null default now()
);

create table public.entries (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  entry_date date not null,
  type text not null check (type in ('income', 'expense', 'investment', 'profit')),
  category text not null, where_text text, notes text,
  currency text not null check (currency in ('LBP', 'USD')),
  amount_raw numeric not null check (amount_raw > 0),
  usd numeric not null, lbp numeric not null,
  status text, debt_direction text, received_usd numeric, customer_id uuid references public.customers(id) on delete set null,
  private boolean default false,
  sold_amount_raw numeric, sold_currency text, sold_usd numeric, sold_lbp numeric, sold_date date,
  linked_profit_entry_id uuid,
  created_at timestamptz not null default now()
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  label text, period text, metric text, target_usd numeric,
  created_at timestamptz not null default now()
);

create table public.role_pins (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null, pin_hash text not null, primary key (user_id, role)
);
create function public.check_role_pin(p_pin text) returns text language sql security definer set search_path = public as $$
  select role from public.role_pins where user_id = auth.uid() and pin_hash = p_pin limit 1; $$;
