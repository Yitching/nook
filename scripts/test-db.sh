#!/usr/bin/env bash
# Runs the Supabase migrations and the database checks on a throwaway local
# Postgres (needs Postgres 15+ binaries: initdb, pg_ctl, psql).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

# initdb refuses to run as root; in containers, re-run as the postgres user.
if [ "$(id -u)" = 0 ] && id postgres >/dev/null 2>&1; then
  exec su postgres -s /bin/bash -c "PGBIN='${PGBIN:-}' '$ROOT/scripts/test-db.sh'"
fi
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
if [ -n "$PGBIN" ]; then PATH="$PGBIN:$PATH"; fi

TMP="$(mktemp -d)"
PORT="${PGPORT_TEST:-54329}"
cleanup() { pg_ctl -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT

initdb -D "$TMP/data" -U postgres --auth=trust >/dev/null
pg_ctl -D "$TMP/data" -o "-p $PORT -k $TMP -c listen_addresses=''" -l "$TMP/log" -w start >/dev/null

PSQL=(psql -X -q -v ON_ERROR_STOP=1 -h "$TMP" -p "$PORT" -U postgres -d postgres)
"${PSQL[@]}" -f "$ROOT/supabase/tests/auth_stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  "${PSQL[@]}" -f "$f"
done
"${PSQL[@]}" -f "$ROOT/supabase/tests/rls_test.sql" 2>&1 | sed -E "s/^psql:[^ ]+ (NOTICE|ERROR):  //"
