#!/usr/bin/env bash
# المسار A (الرسمي): sqlite3 .dump -> export-sqlite-to-d1.py --data-only -> wrangler d1 execute --local --file. محلي فقط (لا --remote).
# الاستعمال: route-a.sh <مجلد_موقع/api/_data الأب> <مجلد_عمل>   ويلزم D1POC_NODE_MODULES
set -euo pipefail
SITE="$1"; W="$2"; HERE="$(cd "$(dirname "$0")/.." && pwd)"; WR="$D1POC_NODE_MODULES/.bin/wrangler"
export WRANGLER_SEND_METRICS=false CI=1
rm -rf "$W"; mkdir -p "$W/imp"
t0=$(date +%s)
python3 "$HERE/tools/export-sqlite-to-d1.py" "$SITE/api/_data/store.db" "$W/exp-store" --data-only
python3 "$HERE/tools/export-sqlite-to-d1.py" "$SITE/api/_data/shipping.sqlite" "$W/exp-ship" --data-only
cd "$W/imp"
cat > wrangler.toml <<'T'
name = "poc"
main = "x.js"
compatibility_date = "2026-01-01"
[[d1_databases]]
binding = "DB"
database_name = "poc"
database_id = "00000000-0000-0000-0000-000000000000"
T
echo "export default {}" > x.js
cat "$HERE"/migrations/*.sql > all-migrations.sql
"$WR" d1 execute DB --local --config wrangler.toml --persist-to state --file all-migrations.sql 2>&1 | tail -2
t1=$(date +%s); "$WR" d1 execute DB --local --config wrangler.toml --persist-to state --file "$W/exp-store/data.sql" 2>&1 | grep -E "commands executed|ERROR|error" ; t2=$(date +%s)
"$WR" d1 execute DB --local --config wrangler.toml --persist-to state --file "$W/exp-ship/data.sql" 2>&1 | grep -E "commands executed|ERROR|error"; t3=$(date +%s)
echo "ROUTE_A_SECONDS store=$((t2-t1)) ship=$((t3-t2)) total=$((t3-t0))"
