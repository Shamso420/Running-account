#!/bin/sh
# Builds a fresh practice database and runs every migration plus the checks.
# Usage: sh supabase/tests/run_tests.sh   (needs a local Postgres, PGHOST/PGPORT set)
set -e
cd "$(dirname "$0")/.."
DB=ra_test
dropdb --if-exists $DB && createdb $DB
P="psql -X -q -v ON_ERROR_STOP=1 -d $DB"
$P -c 'create extension if not exists pgcrypto'
$P -f tests/supabase_stub.sql
for f in migrations/2026*.sql; do
  case "$f" in *merge_360cell*) continue;; esac
  if [ "$f" = "migrations/20261226_businesses_staff_branches.sql" ]; then
    $P -f tests/seed_before.sql
  fi
  echo "-- $f"
  $P -f "$f"
done
# Running the older Admin PIN file again must not bring back its old rule.
$P -f migrations/20261225b_delete_my_account_admin_check.sql > /dev/null
$P -f tests/checks.sql > /dev/null
echo "ALL CHECKS PASSED"

# Second run: migrate, add a staff entry, then roll both back and check the
# owner still has every row under the old per-sign-in rules.
dropdb --if-exists $DB && createdb $DB
$P -c 'create extension if not exists pgcrypto'
$P -f tests/supabase_stub.sql
for f in migrations/2026*.sql; do
  case "$f" in *merge_360cell*) continue;; esac
  [ "$f" = "migrations/20261226_businesses_staff_branches.sql" ] && $P -f tests/seed_before.sql
  $P -f "$f" > /dev/null
done
$P -f tests/rollback_checks.sql > /dev/null
echo "ROLLBACK CHECKS PASSED"
