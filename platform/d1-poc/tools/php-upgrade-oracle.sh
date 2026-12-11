#!/usr/bin/env bash
# يُرقّي قاعدة بمخطط «قديم» بمنطق PHP الحقيقي (db(): CREATE IF NOT EXISTS + ALTER TABLE ADD COLUMN المحروسة بـPRAGMA table_info).
# الاستعمال: php-upgrade-oracle.sh <قاعدة_قديمة.sqlite> <مجلد_موقع_جاهز(من make-php-store.sh)> <مخرجات.sqlite> <منفذ>
set -euo pipefail
OLD="$1"; TPL="$2"; OUT="$3"; PORT="$4"
W="$(mktemp -d)"; mkdir -p "$W/api/_data"
cp "$TPL/api/index.php" "$TPL/api/config.php" "$W/api/"; cp -r "$TPL/api/shipping" "$W/api/shipping"; rm -f "$W"/api/shipping/data/*.sqlite* 2>/dev/null || true
cp "$OLD" "$W/api/_data/store.db"
cd "$W"; NO_PROXY=127.0.0.1 php -S "127.0.0.1:$PORT" -t "$W" >"$W/server.log" 2>&1 &
SRV=$!; trap 'kill "$SRV" 2>/dev/null || true' EXIT   # pid الفعلي لخادم php (لا pid صدفة فرعية) ← يُوقَف بالـpid فقط
code=000
for i in $(seq 1 40); do   # ننتظر جاهزية الخادم (يتأخر تحت الحمل) ونتحقق أن مسار hit أعاد 200 فعلاً (أي أن db() نُفِّذ)
  code=$(curl -s --noproxy '*' -o /dev/null -w '%{http_code}' -X POST -H 'X-Requested-With: XMLHttpRequest' -d '{"page":"home","vid":"upg","isNew":true}' "http://127.0.0.1:$PORT/api/index.php?r=hit" || true)
  [ "$code" = "200" ] && break; sleep 0.5
done
kill "$SRV" 2>/dev/null || true; sleep 0.3
if [ "$code" != "200" ]; then echo "فشل: مسار hit أعاد $code" >&2; exit 1; fi
cp "$W/api/_data/store.db" "$OUT"; rm -rf "$W"; echo "ترقية PHP -> $OUT"
