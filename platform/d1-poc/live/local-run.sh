#!/usr/bin/env bash
# تجربة محلية كاملة بلا أي اتصال بـCloudflare: wrangler dev --local (workerd + D1 محلي) ← هجرة ← بذر 20 ألف صف ← measure.mjs ← حفظ النتائج.
# المتطلبات: D1POC_NODE_MODULES=<مسار node_modules الذي ثُبِّت فيه wrangler> (انظر ../README.md). يوقف ما بدأه بالـpid فقط.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; : "${D1POC_NODE_MODULES:?اضبط D1POC_NODE_MODULES}"
PORT="${PORT:-8787}"; W="$(mktemp -d)"; TOKEN="local-$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')"; STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
export WRANGLER_SEND_METRICS=false CI=1 CLOUDFLARE_API_TOKEN=local-dummy BASE_URL="http://localhost:$PORT" POC_TOKEN="$TOKEN"
node "$HERE/tools/build-migrations.mjs" --check
( cd "$W" && exec "$D1POC_NODE_MODULES/.bin/wrangler" dev --local --config "$HERE/wrangler.toml" --port "$PORT" --persist-to "$W/state" --var "POC_TOKEN:$TOKEN" ) >"$W/dev.log" 2>&1 &
PID=$!; trap 'kill "$PID" 2>/dev/null || true; sleep 1; rm -rf "$W"' EXIT      # pid wrangler نفسه (exec) ← يُوقَف بالـpid فقط
for i in $(seq 1 60); do curl -s -o /dev/null -H "Authorization: Bearer $TOKEN" "$BASE_URL/ping" && break; sleep 1; done
curl -s -X POST -H "Authorization: Bearer $TOKEN" "$BASE_URL/admin/migrate"; echo
OUT="$HERE/results"; mkdir -p "$OUT"
{ echo "== local $STAMP (wrangler dev --local، workerd + D1 محلي؛ لا اتصال بـCloudflare) =="; echo "== بذر =="; IMPORT_OUT="$OUT/local-import-$STAMP.json" node "$HERE/seed/import.mjs"
  echo; echo "== فحوص وظيفية =="; node "$HERE/selftest.mjs"
  echo; echo "== قياس =="; LABEL=local-measure OUT_DIR="$OUT" node "$HERE/measure.mjs"; } 2>&1 | tee "$OUT/local-run-$STAMP.txt"
