\set ON_ERROR_STOP 1
-- staff joins the shop and enters a row, then everything is rolled back.
insert into business_members (business_id, user_id, role)
select business_id, '00000000-0000-0000-0000-00000000000c', 'staff' from business_members
where user_id = '00000000-0000-0000-0000-00000000000b';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
insert into entries (business_id, entry_date, type, category, currency, amount_raw, usd, lbp)
select business_id, '2026-12-05', 'income', 'staff row', 'USD', 9, 9, 801000 from business_members
where user_id = '00000000-0000-0000-0000-00000000000c' and role = 'staff';
reset role;
\i rollback/20261226b_double_entry_ledger_rollback.sql
\i rollback/20261226_businesses_staff_branches_rollback.sql
do $$
begin
  assert (select count(*) from entries where user_id = '00000000-0000-0000-0000-00000000000b') = 3, 'owner has own rows + staff row';
  assert (select count(*) from entries) = 13, 'no rows lost';
  assert to_regclass('public.businesses') is null, 'tables gone';
  assert (select count(*) from pg_policies where tablename = 'entries') = 4, 'old rules back';
end $$;
