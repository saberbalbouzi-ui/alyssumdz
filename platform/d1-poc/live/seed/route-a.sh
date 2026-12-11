#!/usr/bin/env bash
# المسار الرسمي A (بديل الاستيراد عبر /admin/import): sqlite3 .dump ← تنظيف (BEGIN/COMMIT/PRAGMA/_cf_KV/DDL) ← wrangler d1 execute --file.
# يُجرَّب على قاعدة جزئية صغيرة (SCALE افتراضي 0.05 ≈ ألف صف). الهدف الافتراضي محلي (--local) ولا يلمس Cloudflare.
#   TARGET=local  (افتراضي): قاعدة محلية مؤقتة بـ--persist-to.
#   TARGET=remote: يتطلب REMOTE=1 صراحةً وwrangler.generated.toml (من deploy.sh)؛ مع DRY_RUN=1 يطبع الأوامر فقط.
# ما يُستورد بالمسار B (متغير مربوط) لا A: أي INSERT > 90KB أو عميق (يُعزَل في oversize.jsonl) — مثل admin_kv.stocklog في الحجم الكامل.
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"; D1P="$HERE/.."; : "${D1POC_NODE_MODULES:?اضبط D1POC_NODE_MODULES}"
export SCALE="${SCALE:-0.05}" WRANGLER_SEND_METRICS=false CI=1; TARGET="${TARGET:-local}"; DRY_RUN="${DRY_RUN:-0}"
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT; WR="$D1POC_NODE_MODULES/.bin/wrangler"
run() { if [ "$DRY_RUN" = 1 ]; then echo "[dry-run] $*"; else "$@"; fi; }
node "$HERE/seed/make-sqlite.mjs" "$W/src.db"
python3 "$D1P/tools/export-sqlite-to-d1.py" "$W/src.db" "$W/exp" --data-only
# تنظيف إضافي: _cf_KV (يظهر في تفريغ قواعد wrangler المحلية/الحية) وأي BEGIN/COMMIT متبقٍّ
grep -vE '^(BEGIN TRANSACTION|COMMIT)|_cf_KV' "$W/exp/data.sql" > "$W/data.clean.sql"
cat "$D1P"/migrations/*.sql "$HERE"/migrations/*.sql > "$W/schema.sql"
echo "عبارات البيانات: $(wc -l < "$W/data.clean.sql")؛ oversize: $(wc -l < "$W/exp/oversize.jsonl") (تُستورد بالمسار B)"
if [ "$TARGET" = remote ]; then
  [ "${REMOTE:-0}" = 1 ] || { echo "الهدف remote يتطلب REMOTE=1 صراحةً"; exit 2; }
  CFG="$HERE/wrangler.generated.toml"; [ "$DRY_RUN" = 1 ] || [ -f "$CFG" ] || { echo "شغّل deploy.sh أولاً (wrangler.generated.toml مفقود)"; exit 2; }
  run "$WR" d1 execute sabyor-poc-d1 --remote --config "$CFG" --file "$W/schema.sql" -y
  run "$WR" d1 execute sabyor-poc-d1 --remote --config "$CFG" --file "$W/data.clean.sql" -y
  exit 0
fi
cd "$W"; cp "$HERE/wrangler.toml" "$W/w.toml"; sed -i 's#^main = .*#main = "x.js"#' w.toml; echo "export default {}" > x.js
t0=$(date +%s)
"$WR" d1 execute DB --local --config w.toml --persist-to state --file schema.sql 2>&1 | grep -E "commands executed|ERROR|error" || true
"$WR" d1 execute DB --local --config w.toml --persist-to state --file data.clean.sql 2>&1 | grep -E "commands executed|ERROR|error" || true
echo "ROUTE_A_SECONDS=$(( $(date +%s) - t0 ))"
"$WR" d1 execute DB --local --config w.toml --persist-to state --json --command "SELECT (SELECT COUNT(*) FROM orders) AS orders, (SELECT COUNT(*) FROM visits) AS visits, (SELECT COUNT(*) FROM products) AS products, (SELECT COUNT(*) FROM customers) AS customers, (SELECT COUNT(*) FROM admin_kv) AS admin_kv, (SELECT COUNT(*) FROM shipment_events) AS shipment_events" 2>/dev/null | python3 -c "import sys,json; d=json.load(sys.stdin); print('COUNTS', json.dumps(d[0]['results'][0]))"
