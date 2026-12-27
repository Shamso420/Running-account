-- Checks run after both migrations on the practice database.
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', case when p = '' then '' else '00000000-0000-0000-0000-00000000000' || p end, false);
$$;
grant execute on function pg_temp.as_user(text) to authenticated;

-- 0. The older Admin PIN file, run again afterwards, left the new rule in place.
do $$
begin
  assert (select prosrc from pg_proc where proname = 'delete_my_account') like '%owns_shared_business%',
    'old Admin PIN file must not replace the new delete_my_account';
end $$;

-- 0b. No open rules left on the older tables, including hand-made ones.
do $$
begin
  assert not exists (
    select 1 from pg_policies where schemaname = 'public' and (qual = 'true' or with_check = 'true')
  ), 'an open rule is still there';
  assert (select count(*) from pg_policies where tablename = 'profiles') = 1, 'profiles has only the read-your-own rule';
  assert not exists (
    select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity
  ), 'every public table has row level security on';
end $$;

-- 1. Data move: each old account owns one business, every row moved.
do $$
begin
  assert (select count(*) from businesses) = 5, 'one business per account';
  assert (select count(*) from business_members where role = 'owner') = 5, 'each is owner';
  assert (select name from businesses b join business_members m on m.business_id = b.id
          where m.user_id = '00000000-0000-0000-0000-00000000000a') = 'Ali''s business', 'name from username';
  assert (select plan from businesses b join business_members m on m.business_id = b.id
          where m.user_id = '00000000-0000-0000-0000-00000000000b') = 'business', 'plan copied';
  assert (select count(*) from entries where business_id is null or branch_id is null) = 0, 'entries moved';
  assert (select count(*) from sale_payments where business_id is null) = 0, 'payments moved';
  assert (select count(*) from accounts) = 5 * 19, 'accounts seeded';
end $$;

-- 2. Double entry: totals and the owner's expected balances.
do $$
declare b uuid := (select business_id from business_members where user_id = '00000000-0000-0000-0000-00000000000a');
begin
  assert (select sum(debit) = sum(credit) from journal_lines), 'global debits = credits';
  assert not exists (select 1 from journal_lines group by journal_entry_id having sum(debit) <> sum(credit)), 'each entry balances';
  assert (select sum(debit - credit) from journal_lines l join accounts a on a.id = l.account_id where a.business_id = b and a.system_key = 'cash') = -124, 'cash -124';
  assert (select sum(debit - credit) from journal_lines l join accounts a on a.id = l.account_id where a.business_id = b and a.system_key = 'wallet') = -250, 'wallet -250';
  assert (select sum(debit - credit) from journal_lines l join accounts a on a.id = l.account_id where a.business_id = b and a.system_key = 'receivable') = 60, 'receivable 60';
  assert (select sum(credit - debit) from journal_lines l join accounts a on a.id = l.account_id where a.business_id = b and a.system_key = 'sales') = 150, 'sales 150';
  assert (select sum(debit - credit) from journal_lines l join accounts a on a.id = l.account_id where a.business_id = b and a.system_key = 'gain_on_sale') = 30, 'loss 30';
  assert (select sum(debit - credit) from journal_lines l join accounts a on a.id = l.account_id where a.business_id = b and a.system_key = 'loans_receivable') = 150, 'loan 150';
  assert coalesce((select sum(debit - credit) from journal_lines l join accounts a on a.id = l.account_id where a.business_id = b and a.system_key = 'partner_payable'), 0) = 0, 'partner settled';
  assert coalesce((select sum(debit - credit) from journal_lines l join accounts a on a.id = l.account_id where a.business_id = b and a.system_key = 'investments'), 0) = 0, 'item sold';
end $$;

-- 3. The database refuses an unbalanced journal entry.
do $$
declare
  b uuid := (select business_id from business_members where user_id = '00000000-0000-0000-0000-00000000000a');
  je uuid;
begin
  insert into journal_entries (business_id, entry_date, source_table, source_id, source_part)
  values (b, current_date, 'entries', gen_random_uuid(), 'test') returning id into je;
  insert into journal_lines (journal_entry_id, business_id, account_id, debit)
  values (je, b, (select id from accounts where business_id = b and system_key = 'cash'), 10);
  set constraints all immediate;
  raise exception 'should not get here';
exception when others then
  assert sqlerrm like '%does not balance%', 'unbalanced refused: ' || sqlerrm;
end $$;

-- 4. Staff, roles and branches, as the shop owner (b).
set role authenticated;
select pg_temp.as_user('c');
do $$ begin assert (select count(*) from profiles) = 1, 'staff reads only own profile'; end $$;
select pg_temp.as_user('b');
do $$
declare
  b uuid := (select business_id from business_members where user_id = auth.uid());
  main uuid := (select id from branches where business_id = b and is_main);
  hamra uuid;
begin
  insert into branches (business_id, name) values (b, 'Hamra') returning id into hamra;
  perform create_invite(b, 'staff@test.lb', 'staff', array[main]);
  perform create_invite(b, 'Viewer@Test.lb', 'viewer', null);
  perform create_invite(b, 'manager@test.lb', 'manager', null);
  insert into entries (business_id, branch_id, entry_date, type, category, currency, amount_raw, usd, lbp, received_usd)
  values (b, hamra, '2026-12-01', 'income', 'Hamra sale', 'USD', 25, 25, 2225000, 0);
  assert (select count(*) from business_invites) = 3, 'owner sees invites';
  assert (select count(*) from entries) = 3, 'owner sees own business only, not Ali''s';
end $$;

-- staff accepts by link code; wrong person cannot.
select pg_temp.as_user('d');
do $$
declare tok text;
begin
  set local role postgres;
  select token into tok from business_invites where email = 'staff@test.lb';
  set local role authenticated;
  begin
    perform accept_invite(tok);
    raise exception 'should not get here';
  exception when others then assert sqlerrm = 'invite_other_email', sqlerrm;
  end;
end $$;
select pg_temp.as_user('d');
do $$ begin
  assert (select count(*) from my_invites()) = 1, 'viewer sees own invite (email case ignored)';
  perform accept_invite(null, (select id from my_invites() limit 1));
end $$;
select pg_temp.as_user('e');
do $$ begin perform accept_invite(null, (select id from my_invites() limit 1)); end $$;
select pg_temp.as_user('c');
do $$ begin perform accept_invite(null, (select id from my_invites() limit 1)); end $$;

-- staff (c): limited to Main.
do $$
declare
  b uuid := (select business_id from business_members where user_id = auth.uid() and role = 'staff');
  owners_entry uuid := '20000000-0000-0000-0000-000000000012';
  mine uuid;
  n int;
begin
  assert (select count(*) from entries where business_id = b) = 2, 'staff sees Main only, not Hamra';
  assert (select count(*) from journal_lines) = 0, 'staff cannot read the ledger';
  insert into entries (business_id, entry_date, type, category, currency, amount_raw, usd, lbp, received_usd, cost_usd, product, payment_method)
  values (b, '2026-12-02', 'sale', 'Products', 'USD', 40, 40, 3560000, 0, 25, 'Cover', 'Cash') returning id into mine;
  assert (select branch_id from entries where id = mine) = (select id from branches where business_id = b and is_main), 'branch filled in';
  insert into sale_payments (entry_id, payment_date, amount_raw, currency, usd, lbp, payment_method)
  values (mine, '2026-12-02', 40, 'USD', 40, 3560000, 'Cash');
  update entries set received_usd = 40 where id = mine;
  delete from entries where id = owners_entry;
  get diagnostics n = row_count;
  assert n = 0, 'staff cannot delete the owner''s entry';
  begin
    insert into entries (business_id, entry_date, type, category, currency, amount_raw, usd, lbp, private)
    values (b, '2026-12-02', 'expense', 'x', 'USD', 1, 1, 89000, true);
    raise exception 'should not get here';
  exception when insufficient_privilege then null;
  end;
  begin
    perform update_member(b, auth.uid(), 'owner');
    raise exception 'should not get here';
  exception when others then assert sqlerrm = 'not_allowed', sqlerrm;
  end;
  begin
    insert into journal_lines (journal_entry_id, business_id, account_id, debit) values (gen_random_uuid(), b, gen_random_uuid(), 1);
    raise exception 'should not get here';
  exception when insufficient_privilege then null;
  end;
  begin
    update businesses set plan = 'business' where id = b;
    raise exception 'should not get here';
  exception when insufficient_privilege then null;
  end;
end $$;

-- viewer (d): reads only.
select pg_temp.as_user('d');
do $$
declare b uuid := (select business_id from business_members where user_id = auth.uid() and role = 'viewer');
begin
  assert (select count(*) from entries) = 4, 'viewer sees all branches';
  begin
    insert into entries (business_id, entry_date, type, category, currency, amount_raw, usd, lbp)
    values (b, '2026-12-03', 'income', 'x', 'USD', 1, 1, 89000);
    raise exception 'should not get here';
  exception when insufficient_privilege then null;
  end;
end $$;

-- manager (e): reads the ledger, balanced; limited powers over people.
select pg_temp.as_user('e');
do $$
declare
  b uuid := (select business_id from business_members where user_id = auth.uid() and role = 'manager');
  staff uuid := '00000000-0000-0000-0000-00000000000c';
  n int;
begin
  assert (select sum(debit) = sum(credit) and count(*) > 0 from trial_balance(b)), 'trial balance balances';
  assert (select sum(debit) from trial_balance(b)) > 0, 'manager reads trial balance';
  assert (select debit from trial_balance(b) where code = '1010') = 100, 'card sale went to bank';
  assert (select count(*) from list_members(b)) = 4, 'members listed';
  perform update_member(b, staff, 'viewer');
  perform update_member(b, staff, 'staff', array[(select id from branches where business_id = b and is_main)]);
  begin
    perform create_invite(b, 'x@test.lb', 'manager');
    raise exception 'should not get here';
  exception when others then assert sqlerrm = 'not_allowed', sqlerrm;
  end;
  begin
    perform delete_business(b, (select name from businesses where id = b));
    raise exception 'should not get here';
  exception when others then assert sqlerrm = 'not_allowed', sqlerrm;
  end;
  delete from entries where id = '20000000-0000-0000-0000-000000000011';
  get diagnostics n = row_count;
  assert n = 1, 'manager can delete';
  assert (select sum(debit) = sum(credit) from trial_balance(b)), 'still balanced after delete';
end $$;

-- owner (b): cannot leave as last owner, cannot delete account while others are in.
select pg_temp.as_user('b');
do $$
declare b uuid := (select business_id from business_members where user_id = auth.uid() and role = 'owner');
begin
  begin
    perform remove_member(b, auth.uid());
    raise exception 'should not get here';
  exception when others then assert sqlerrm = 'last_owner', sqlerrm;
  end;
  begin
    perform delete_my_account();
    raise exception 'should not get here';
  exception when others then assert sqlerrm = 'owns_shared_business', sqlerrm;
  end;
end $$;

-- old app still works: insert without business_id, old delete signature.
select pg_temp.as_user('a');
do $$
declare id1 uuid;
begin
  insert into entries (user_id, entry_date, type, category, currency, amount_raw, usd, lbp)
  values (auth.uid(), '2026-12-04', 'expense', 'Old app', 'USD', 5, 5, 445000) returning id into id1;
  assert (select business_id is not null and branch_id is not null from entries where id = id1), 'compat fill';
  assert (select count(*) from entries where private) = 1, 'owner sees own private entry';
end $$;

-- staff leaves by deleting their sign-in: their entries stay with the shop.
select pg_temp.as_user('c');
select delete_my_account(null);
reset role;
do $$
begin
  assert (select count(*) from entries where category = 'Products' and product = 'Cover' and user_id is null) = 1, 'staff entry kept';
  assert (select count(*) from business_members where user_id = '00000000-0000-0000-0000-00000000000c') = 0, 'staff membership gone';
  assert not exists (select 1 from journal_lines group by journal_entry_id having sum(debit) <> sum(credit)), 'still balanced';
end $$;

-- owner deletes the business; everything in it goes.
set role authenticated;
select pg_temp.as_user('b');
select delete_business((select business_id from business_members where user_id = auth.uid() and role = 'owner'), 'shop''s business');
reset role;
do $$
begin
  assert (select count(*) from entries where user_id = '00000000-0000-0000-0000-00000000000b') = 0, 'business data gone';
  assert (select count(*) from businesses) = 3, 'shop business and the staff member''s own empty business gone';
  assert (select sum(debit) = sum(credit) from journal_lines), 'balanced at the end';
end $$;
