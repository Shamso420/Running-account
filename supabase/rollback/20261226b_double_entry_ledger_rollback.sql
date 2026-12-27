-- Undoes 20261226b_double_entry_ledger.sql: removes the accounts and the
-- journal. The records that screens show (entries, payments) are not
-- touched, so nothing a shop typed in is lost.
-- Run this first if you also want to undo the businesses migration.

begin;

drop trigger if exists entries_post on public.entries;
drop trigger if exists sale_payments_post on public.sale_payments;
drop trigger if exists businesses_seed_accounts on public.businesses;

drop function if exists public.trial_balance(uuid, uuid, date);
drop table if exists public.journal_lines;
drop table if exists public.journal_entries;
drop table if exists public.accounts;

drop function if exists public.entries_post_trigger();
drop function if exists public.payments_post_trigger();
drop function if exists public.post_entry(uuid);
drop function if exists public.post_payment(uuid);
drop function if exists public._post_pair(uuid, uuid, date, text, text, uuid, text, uuid, uuid, numeric);
drop function if exists public._money_account(uuid, text);
drop function if exists public._acct(uuid, text);
drop function if exists public.seed_accounts_for_new_business();
drop function if exists public.seed_accounts(uuid);
drop function if exists public.check_journal_balanced();

commit;
