-- Sample data in the OLD shape (one sign-in owns its rows), loaded just
-- before the businesses migration so the data move can be checked.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@test.lb', '{"username":"Ali"}'),
  ('00000000-0000-0000-0000-00000000000b', 'shop@test.lb', '{}'),
  ('00000000-0000-0000-0000-00000000000c', 'staff@test.lb', '{}'),
  ('00000000-0000-0000-0000-00000000000d', 'viewer@test.lb', '{}'),
  ('00000000-0000-0000-0000-00000000000e', 'manager@test.lb', '{}');
update public.profiles set is_admin = true where id = '00000000-0000-0000-0000-00000000000a';
update public.profiles set use_roles = true, plan = 'business' where id = '00000000-0000-0000-0000-00000000000b';

insert into public.customers (id, user_id, code, name, phone, type) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', '00001', 'Rami', '+96170000000', 'customer');

create temp table s (id uuid, u text, d date, type text, cat text, usd numeric, recv numeric, cost numeric,
  pm text, cs text, dir text, ds text, st text, priv boolean, cust uuid, product text);
insert into s values
  ('20000000-0000-0000-0000-000000000001', 'a', '2026-08-01', 'income', 'Salary', 80, null, null, 'Cash', null, null, null, null, false, null, null),
  ('20000000-0000-0000-0000-000000000002', 'a', '2026-08-02', 'expense', 'Food', 54, null, null, null, null, null, null, null, false, null, null),
  ('20000000-0000-0000-0000-000000000003', 'a', '2026-08-03', 'expense', 'Hassan', 300, null, null, 'Whish', 'wage', null, null, null, false, null, null),
  ('20000000-0000-0000-0000-000000000004', 'a', '2026-08-04', 'sale', 'Products', 100, 40, 60, 'Cash', null, null, null, null, false, '10000000-0000-0000-0000-000000000001', 'Case'),
  ('20000000-0000-0000-0000-000000000005', 'a', '2026-07-05', 'profit', 'Goods resale', 50, 50, null, null, null, null, null, null, false, null, null),
  ('20000000-0000-0000-0000-000000000006', 'a', '2026-08-06', 'debt', 'Loan to friend', 200, 50, null, null, null, 'owed_to_me', null, 'active', false, null, null),
  ('20000000-0000-0000-0000-000000000007', 'a', '2026-08-07', 'debt', 'Borrowed', 120, 120, null, null, null, 'i_owe', 'partner', 'settled', false, null, null),
  ('20000000-0000-0000-0000-000000000008', 'a', '2026-08-08', 'investment', 'Equipment', 200, null, null, null, null, null, null, 'sold', false, null, null),
  ('20000000-0000-0000-0000-000000000009', 'a', '2026-08-20', 'sale', 'Equipment', -30, -30, null, null, null, null, null, null, false, null, null),
  ('20000000-0000-0000-0000-000000000010', 'a', '2026-08-09', 'expense', 'Secret', 10, null, null, null, null, null, null, null, true, null, null),
  ('20000000-0000-0000-0000-000000000011', 'b', '2026-08-10', 'investment', 'Stock for resale', 500, null, null, 'Cash', null, null, null, null, false, null, null),
  ('20000000-0000-0000-0000-000000000012', 'b', '2026-08-11', 'sale', 'Devices', 100, 100, 70, 'Card', null, null, null, null, false, null, 'Phone');

insert into public.entries (id, user_id, entry_date, type, category, currency, amount_raw, usd, lbp,
  received_usd, cost_usd, payment_method, cost_section, debt_direction, debt_section, status, private, customer_id, product)
select id, ('00000000-0000-0000-0000-00000000000' || u)::uuid, d, type, cat, 'USD', abs(usd), usd, usd * 89000,
  coalesce(recv, 0), cost, pm, cs, dir, ds, st, priv, cust, product from s;

-- The Equipment item was sold for 170 (a loss of 30), linked to its profit row.
update public.entries set sold_usd = 170, sold_date = '2026-08-20',
  linked_profit_entry_id = '20000000-0000-0000-0000-000000000009'
where id = '20000000-0000-0000-0000-000000000008';

insert into public.sale_payments (user_id, entry_id, payment_date, amount_raw, currency, usd, lbp, payment_method) values
  ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000004', '2026-08-04', 40, 'USD', 40, 3560000, 'Cash'),
  ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000006', '2026-08-15', 50, 'USD', 50, 4450000, 'Whish'),
  ('00000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-000000000009', '2026-08-20', 30, 'USD', -30, -2670000, null),
  ('00000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-000000000012', '2026-08-11', 100, 'USD', 100, 8900000, 'Card');

insert into public.inventory (user_id, product_name, quantity, unit_cost) values
  ('00000000-0000-0000-0000-00000000000b', 'Phone', 4, 70);
insert into public.goals (user_id, label, period, metric, target_usd) values
  ('00000000-0000-0000-0000-00000000000b', 'Weekly', 'weekly', 'income_plus_profit', 500);

-- Rules made by hand that let anyone read everything. The migration must remove them.
create policy "anyone reads entries" on public.entries for select using (true);
create policy "anyone reads profiles" on public.profiles for select using (true);
create policy "anyone writes profiles" on public.profiles for update using (true);
create policy "anyone reads customers" on public.customers for select using (true);
