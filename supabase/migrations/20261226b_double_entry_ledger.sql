-- Double-entry ledger: every amount is posted as debits and credits that are
-- equal, so total debits always equal total credits.
--
-- Shop owners keep using the same simple screens (income, expense, sale,
-- debt, payment). The database turns each of those into a balanced journal
-- entry on its own, using a chart of accounts per business:
--
--   Income             Dr cash/bank/wallet      Cr Other income
--   Expense            Dr Wages / Running costs / General expenses   Cr cash
--   Sale               Dr Customers owe us      Cr Sales
--                      Dr Cost of goods sold    Cr Stock for resale   (when a cost is given)
--   Payment on a sale  Dr cash/bank/wallet      Cr Customers owe us
--   Bought (investment) Dr Stock or Equipment   Cr cash
--   Bought item sold   Dr cash (its cost back)  Cr Stock or Equipment, and the
--                      linked profit entry posts the gain (or loss)
--   Debt owed to us    Dr Loans given (or Partners owe us)   Cr cash
--   Debt we owe        Dr cash                  Cr Loans we owe (or We owe partners)
--   Payment on a debt  clears the loan against cash
--   Debt marked settled without a payment row: the rest is cleared against cash
--
-- Amounts are in USD, using the USD figure already saved on each record.
-- When a record changes or is deleted, its journal entries are rebuilt, so
-- the ledger always matches what the screens show.
-- A check inside the database refuses any journal entry whose debits and
-- credits differ, and this file stops (changing nothing) if anything
-- existing fails to balance.
--
-- Needs 20261226_businesses_staff_branches.sql first.
-- Run once in the Supabase SQL editor. One transaction: all or nothing.
-- To undo: supabase/rollback/20261226b_double_entry_ledger_rollback.sql

begin;

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  code text not null,
  name text not null,
  type text not null check (type in ('asset', 'liability', 'equity', 'income', 'expense')),
  system_key text,
  created_at timestamptz not null default now(),
  unique (business_id, code),
  unique (business_id, system_key)
);

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  branch_id uuid references public.branches(id),
  entry_date date not null,
  memo text,
  source_table text not null check (source_table in ('entries', 'sale_payments')),
  source_id uuid not null,
  source_part text not null default 'main',
  created_at timestamptz not null default now(),
  unique (source_table, source_id, source_part)
);
create index if not exists journal_entries_business_idx on public.journal_entries (business_id, entry_date);

create table if not exists public.journal_lines (
  id bigint generated always as identity primary key,
  journal_entry_id uuid not null references public.journal_entries(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  account_id uuid not null references public.accounts(id),
  debit numeric(20, 6) not null default 0 check (debit >= 0),
  credit numeric(20, 6) not null default 0 check (credit >= 0),
  check ((debit = 0) <> (credit = 0))
);
create index if not exists journal_lines_entry_idx on public.journal_lines (journal_entry_id);
create index if not exists journal_lines_account_idx on public.journal_lines (account_id);

-- ---------------------------------------------------------------------------
-- 2. The balance rule: each journal entry's debits must equal its credits.
--    Checked at the end of each transaction, so the lines of one entry can
--    be written one by one.
-- ---------------------------------------------------------------------------

create or replace function public.check_journal_balanced()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  je uuid := coalesce(new.journal_entry_id, old.journal_entry_id);
  diff numeric;
  bad_lines int;
begin
  if not exists (select 1 from public.journal_entries where id = je) then
    return null;
  end if;
  select coalesce(sum(debit), 0) - coalesce(sum(credit), 0) into diff
  from public.journal_lines where journal_entry_id = je;
  if diff <> 0 then
    raise exception 'Journal entry % does not balance: debits minus credits = %', je, diff;
  end if;
  select count(*) into bad_lines
  from public.journal_lines l
  join public.journal_entries j on j.id = l.journal_entry_id
  join public.accounts a on a.id = l.account_id
  where l.journal_entry_id = je and (l.business_id <> j.business_id or a.business_id <> j.business_id);
  if bad_lines > 0 then
    raise exception 'Journal entry % uses an account from another business', je;
  end if;
  return null;
end;
$$;

drop trigger if exists journal_lines_balanced on public.journal_lines;
create constraint trigger journal_lines_balanced
  after insert or update or delete on public.journal_lines
  deferrable initially deferred
  for each row execute function public.check_journal_balanced();

-- ---------------------------------------------------------------------------
-- 3. Chart of accounts, created for every business
-- ---------------------------------------------------------------------------

create or replace function public.seed_accounts(p_business_id uuid)
returns void
language sql security definer set search_path = public
as $$
  insert into public.accounts (business_id, code, name, type, system_key)
  select p_business_id, v.code, v.name, v.type, v.key
  from (values
    ('cash',               '1000', 'Cash on hand',                     'asset'),
    ('bank',               '1010', 'Bank and card',                    'asset'),
    ('wallet',             '1020', 'Whish and e-wallets',              'asset'),
    ('crypto',             '1030', 'Crypto wallet',                    'asset'),
    ('receivable',         '1100', 'Customers owe us',                 'asset'),
    ('loans_receivable',   '1110', 'Loans and advances given',         'asset'),
    ('partner_receivable', '1120', 'Partners owe us',                  'asset'),
    ('inventory',          '1200', 'Stock for resale',                 'asset'),
    ('investments',        '1300', 'Equipment and other items bought', 'asset'),
    ('loans_payable',      '2100', 'Loans we owe',                     'liability'),
    ('partner_payable',    '2120', 'We owe partners',                  'liability'),
    ('owner_equity',       '3000', 'Owner''s equity',                  'equity'),
    ('sales',              '4000', 'Sales',                            'income'),
    ('other_income',       '4100', 'Other income',                     'income'),
    ('gain_on_sale',       '4200', 'Gain or loss on items sold',       'income'),
    ('cogs',               '5000', 'Cost of goods sold',               'expense'),
    ('wages',              '5100', 'Wages',                            'expense'),
    ('running_costs',      '5200', 'Running costs',                    'expense'),
    ('general_expense',    '5300', 'General expenses',                 'expense')
  ) as v(key, code, name, type)
  on conflict do nothing;
$$;

create or replace function public.seed_accounts_for_new_business()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform public.seed_accounts(new.id);
  return null;
end;
$$;

drop trigger if exists businesses_seed_accounts on public.businesses;
create trigger businesses_seed_accounts after insert on public.businesses
  for each row execute function public.seed_accounts_for_new_business();

do $$
declare r record;
begin
  for r in select id from public.businesses loop
    perform public.seed_accounts(r.id);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Posting
-- ---------------------------------------------------------------------------

create or replace function public._acct(p_business_id uuid, p_key text)
returns uuid
language sql stable security definer set search_path = public
as $$ select id from public.accounts where business_id = p_business_id and system_key = p_key; $$;

create or replace function public._money_account(p_business_id uuid, p_method text)
returns uuid
language sql stable security definer set search_path = public
as $$
  select public._acct(p_business_id, case lower(coalesce(p_method, 'cash'))
    when 'bank transfer' then 'bank'
    when 'card' then 'bank'
    when 'whish' then 'wallet'
    when 'crypto' then 'crypto'
    else 'cash' end);
$$;

-- Writes one balanced journal entry: p_amount is debited to p_debit and
-- credited to p_credit. A negative amount swaps the sides (used for losses).
create or replace function public._post_pair(
  p_business_id uuid, p_branch_id uuid, p_date date, p_memo text,
  p_source_table text, p_source_id uuid, p_part text,
  p_debit uuid, p_credit uuid, p_amount numeric)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  je uuid;
  amt numeric := round(coalesce(p_amount, 0), 6);
begin
  if amt = 0 or p_debit is null or p_credit is null then return; end if;
  insert into public.journal_entries (business_id, branch_id, entry_date, memo, source_table, source_id, source_part)
  values (p_business_id, p_branch_id, p_date, p_memo, p_source_table, p_source_id, p_part)
  returning id into je;
  if amt > 0 then
    insert into public.journal_lines (journal_entry_id, business_id, account_id, debit) values (je, p_business_id, p_debit, amt);
    insert into public.journal_lines (journal_entry_id, business_id, account_id, credit) values (je, p_business_id, p_credit, amt);
  else
    insert into public.journal_lines (journal_entry_id, business_id, account_id, debit) values (je, p_business_id, p_credit, -amt);
    insert into public.journal_lines (journal_entry_id, business_id, account_id, credit) values (je, p_business_id, p_debit, -amt);
  end if;
end;
$$;

-- Rebuilds the journal entries for one record of the entries table.
create or replace function public.post_entry(p_entry_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  e public.entries%rowtype;
  b uuid;
  memo text;
  paid numeric;
  unrecorded numeric;
  is_gain boolean;
  asset_key text;
  money uuid;
begin
  delete from public.journal_entries where source_table = 'entries' and source_id = p_entry_id;
  select * into e from public.entries where id = p_entry_id;
  if not found then return; end if;

  b := e.business_id;
  memo := concat_ws(' · ', initcap(e.type), nullif(e.category, ''), nullif(e.product, ''), nullif(e.where_text, ''));
  money := public._money_account(b, e.payment_method);
  select coalesce(sum(usd), 0) into paid from public.sale_payments where entry_id = e.id;
  unrecorded := coalesce(e.received_usd, 0) - paid;

  if e.type = 'income' then
    perform public._post_pair(b, e.branch_id, e.entry_date, memo, 'entries', e.id, 'main',
      money, public._acct(b, 'other_income'), e.usd);

  elsif e.type = 'expense' then
    perform public._post_pair(b, e.branch_id, e.entry_date, memo, 'entries', e.id, 'main',
      public._acct(b, case e.cost_section when 'wage' then 'wages' when 'cost' then 'running_costs' else 'general_expense' end),
      money, e.usd);

  elsif e.type in ('sale', 'profit') then
    is_gain := exists (select 1 from public.entries x where x.linked_profit_entry_id = e.id);
    perform public._post_pair(b, e.branch_id, e.entry_date, memo, 'entries', e.id, 'main',
      public._acct(b, 'receivable'), public._acct(b, case when is_gain then 'gain_on_sale' else 'sales' end), e.usd);
    if not is_gain and coalesce(e.cost_usd, 0) <> 0 then
      perform public._post_pair(b, e.branch_id, e.entry_date, memo || ' · cost', 'entries', e.id, 'cost',
        public._acct(b, 'cogs'), public._acct(b, 'inventory'), e.cost_usd);
    end if;
    -- Money marked as received but with no payment row (older records).
    if abs(unrecorded) > 0.000001 then
      perform public._post_pair(b, e.branch_id, e.entry_date, memo || ' · received', 'entries', e.id, 'received',
        money, public._acct(b, 'receivable'), unrecorded);
    end if;

  elsif e.type = 'investment' then
    asset_key := case when lower(coalesce(e.category, '')) like 'stock%' then 'inventory' else 'investments' end;
    perform public._post_pair(b, e.branch_id, e.entry_date, memo, 'entries', e.id, 'main',
      public._acct(b, asset_key), money, e.usd);
    if e.status = 'sold' then
      if e.linked_profit_entry_id is not null then
        -- The item's cost comes back as cash; its linked profit entry posts the gain or loss.
        perform public._post_pair(b, e.branch_id, coalesce(e.sold_date, e.entry_date), memo || ' · sold', 'entries', e.id, 'sold',
          public._acct(b, 'cash'), public._acct(b, asset_key), e.usd);
      elsif e.sold_usd is not null then
        perform public._post_pair(b, e.branch_id, coalesce(e.sold_date, e.entry_date), memo || ' · sold', 'entries', e.id, 'sold',
          public._acct(b, 'cash'), public._acct(b, asset_key), e.usd);
        perform public._post_pair(b, e.branch_id, coalesce(e.sold_date, e.entry_date), memo || ' · gain', 'entries', e.id, 'gain',
          public._acct(b, 'cash'), public._acct(b, 'gain_on_sale'), e.sold_usd - e.usd);
      end if;
    end if;

  elsif e.type = 'debt' then
    if coalesce(e.debt_direction, 'owed_to_me') = 'i_owe' then
      perform public._post_pair(b, e.branch_id, e.entry_date, memo, 'entries', e.id, 'main',
        money, public._acct(b, case when e.debt_section = 'partner' then 'partner_payable' else 'loans_payable' end), e.usd);
      if abs(unrecorded) > 0.000001 then
        perform public._post_pair(b, e.branch_id, e.entry_date, memo || ' · settled', 'entries', e.id, 'received',
          public._acct(b, case when e.debt_section = 'partner' then 'partner_payable' else 'loans_payable' end), money, unrecorded);
      end if;
    else
      perform public._post_pair(b, e.branch_id, e.entry_date, memo, 'entries', e.id, 'main',
        public._acct(b, case when e.debt_section = 'partner' then 'partner_receivable' else 'loans_receivable' end), money, e.usd);
      if abs(unrecorded) > 0.000001 then
        perform public._post_pair(b, e.branch_id, e.entry_date, memo || ' · settled', 'entries', e.id, 'received',
          money, public._acct(b, case when e.debt_section = 'partner' then 'partner_receivable' else 'loans_receivable' end), unrecorded);
      end if;
    end if;
  end if;
end;
$$;

-- Rebuilds the journal entry for one payment.
create or replace function public.post_payment(p_payment_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  p public.sale_payments%rowtype;
  e public.entries%rowtype;
  b uuid;
  money uuid;
  memo text;
  owed uuid;
begin
  delete from public.journal_entries where source_table = 'sale_payments' and source_id = p_payment_id;
  select * into p from public.sale_payments where id = p_payment_id;
  if not found then return; end if;
  select * into e from public.entries where id = p.entry_id;
  if not found then return; end if;

  b := p.business_id;
  money := public._money_account(b, p.payment_method);
  memo := concat_ws(' · ', 'Payment', nullif(e.category, ''), nullif(e.product, ''), nullif(e.where_text, ''));

  if e.type = 'debt' and coalesce(e.debt_direction, 'owed_to_me') = 'i_owe' then
    owed := public._acct(b, case when e.debt_section = 'partner' then 'partner_payable' else 'loans_payable' end);
    perform public._post_pair(b, p.branch_id, p.payment_date, memo, 'sale_payments', p.id, 'main', owed, money, p.usd);
  else
    owed := public._acct(b, case
      when e.type = 'debt' and e.debt_section = 'partner' then 'partner_receivable'
      when e.type = 'debt' then 'loans_receivable'
      else 'receivable' end);
    perform public._post_pair(b, p.branch_id, p.payment_date, memo, 'sale_payments', p.id, 'main', money, owed, p.usd);
  end if;
end;
$$;

create or replace function public.entries_post_trigger()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.post_entry(old.id);
    if old.linked_profit_entry_id is not null then perform public.post_entry(old.linked_profit_entry_id); end if;
    return null;
  end if;
  perform public.post_entry(new.id);
  -- A bought item's linked profit entry posts as a gain, so rebuild it too.
  if new.linked_profit_entry_id is not null then perform public.post_entry(new.linked_profit_entry_id); end if;
  if tg_op = 'UPDATE' and old.linked_profit_entry_id is not null
     and old.linked_profit_entry_id is distinct from new.linked_profit_entry_id then
    perform public.post_entry(old.linked_profit_entry_id);
  end if;
  return null;
end;
$$;

create or replace function public.payments_post_trigger()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.post_payment(old.id);
    perform public.post_entry(old.entry_id);
    return null;
  end if;
  perform public.post_payment(new.id);
  perform public.post_entry(new.entry_id);
  if tg_op = 'UPDATE' and old.entry_id is distinct from new.entry_id then
    perform public.post_entry(old.entry_id);
  end if;
  return null;
end;
$$;

drop trigger if exists entries_post on public.entries;
create trigger entries_post after insert or update or delete on public.entries
  for each row execute function public.entries_post_trigger();

drop trigger if exists sale_payments_post on public.sale_payments;
create trigger sale_payments_post after insert or update or delete on public.sale_payments
  for each row execute function public.payments_post_trigger();

-- ---------------------------------------------------------------------------
-- 5. Post everything that already exists, then prove it balances
-- ---------------------------------------------------------------------------

do $$
declare
  r record;
  total_dr numeric;
  total_cr numeric;
  bad int;
begin
  for r in select id from public.entries loop
    perform public.post_entry(r.id);
  end loop;
  for r in select id from public.sale_payments loop
    perform public.post_payment(r.id);
  end loop;

  set constraints public.journal_lines_balanced immediate;

  select count(*) into bad from (
    select journal_entry_id from public.journal_lines
    group by journal_entry_id having sum(debit) <> sum(credit)
  ) x;
  select coalesce(sum(debit), 0), coalesce(sum(credit), 0) into total_dr, total_cr from public.journal_lines;
  if bad > 0 or total_dr <> total_cr then
    raise exception 'Ledger does not balance (% unbalanced entries, debits %, credits %). Nothing was changed.', bad, total_dr, total_cr;
  end if;
  raise notice 'Ledger posted: total debits % = total credits %', total_dr, total_cr;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Reading the ledger. Owners and managers only. Nobody writes journal
--    rows directly; only the posting above does.
-- ---------------------------------------------------------------------------

alter table public.accounts enable row level security;
alter table public.journal_entries enable row level security;
alter table public.journal_lines enable row level security;

revoke all on public.accounts, public.journal_entries, public.journal_lines from anon, authenticated;
grant select on public.accounts, public.journal_entries, public.journal_lines to authenticated;
grant update (name) on public.accounts to authenticated;

drop policy if exists accounts_select on public.accounts;
create policy accounts_select on public.accounts for select using (public.is_business_member(business_id));
drop policy if exists accounts_update on public.accounts;
create policy accounts_update on public.accounts for update
using (public.is_business_manager(business_id)) with check (public.is_business_manager(business_id));

drop policy if exists journal_entries_select on public.journal_entries;
create policy journal_entries_select on public.journal_entries for select using (
  public.is_business_manager(business_id) or public.is_admin()
);
drop policy if exists journal_lines_select on public.journal_lines;
create policy journal_lines_select on public.journal_lines for select using (
  public.is_business_manager(business_id) or public.is_admin()
);

-- Trial balance: each account's balance on the debit or credit side, up to
-- a date, for the whole business or one branch.
create or replace function public.trial_balance(p_business_id uuid, p_branch_id uuid default null, p_to date default null)
returns table (account_id uuid, code text, name text, type text, debit numeric, credit numeric)
language sql stable security invoker set search_path = public
as $$
  select a.id, a.code, a.name, a.type,
         greatest(coalesce(sum(l.debit - l.credit), 0), 0) as debit,
         greatest(coalesce(sum(l.credit - l.debit), 0), 0) as credit
  from public.accounts a
  left join public.journal_lines l on l.account_id = a.id
    and exists (
      select 1 from public.journal_entries j
      where j.id = l.journal_entry_id
        and (p_branch_id is null or j.branch_id = p_branch_id)
        and (p_to is null or j.entry_date <= p_to)
    )
  where a.business_id = p_business_id
  group by a.id, a.code, a.name, a.type
  order by a.code;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'check_journal_balanced()', 'seed_accounts(uuid)', 'seed_accounts_for_new_business()', '_acct(uuid, text)',
    '_money_account(uuid, text)', '_post_pair(uuid, uuid, date, text, text, uuid, text, uuid, uuid, numeric)',
    'post_entry(uuid)', 'post_payment(uuid)', 'entries_post_trigger()', 'payments_post_trigger()'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  revoke all on function public.trial_balance(uuid, uuid, date) from public, anon;
  grant execute on function public.trial_balance(uuid, uuid, date) to authenticated;
end $$;

commit;
