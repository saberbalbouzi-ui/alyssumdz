#!/usr/bin/env bash
# يبني «متجر PHP» نظيفاً من الحزمة الحقيقية (قراءة فقط من platform/php-edition) داخل مجلد مؤقت، ويشغّل خادم php المدمج، ويُقلِع القاعدة بالمسار الحقيقي.
# الاستعمال: make-php-store.sh <مجلد_الموقع> <منفذ>   ← يكتب pid الخادم في <مجلد_الموقع>/server.pid
set -euo pipefail
SITE="$1"; PORT="${2:-8765}"
HERE="$(cd "$(dirname "$0")/../../.." && pwd)"; PKG="$HERE/platform/php-edition"
rm -rf "$SITE"; mkdir -p "$SITE/api/shipping"
cp "$PKG/api/index.php" "$SITE/api/index.php"
cp -r "$PKG/shipping/src" "$SITE/api/shipping/src"
cp "$PKG/shipping/integration.php" "$PKG/shipping/schema.sqlite.sql" "$SITE/api/shipping/"
mkdir -p "$SITE/api/shipping/data" "$SITE/assets/js" "$SITE/assets/data"
cp "$PKG/shipping/data/status-dict.json" "$PKG/shipping/data/geo.json" "$SITE/api/shipping/data/"
php -r 'file_put_contents($argv[1]."/api/config.php", "<?php return ".var_export(["admin_hash"=>password_hash("TestPass12345", PASSWORD_DEFAULT),"max_upload_mb"=>8], true).";");' "$SITE"
echo '{"version":"0.0.0-d1poc"}' > "$SITE/version.json"
cd "$SITE"; PHP_CLI_SERVER_WORKERS=8 NO_PROXY=127.0.0.1,localhost php -S "127.0.0.1:$PORT" -t "$SITE" >"$SITE/server.log" 2>&1 &
echo $! > "$SITE/server.pid"   # pid php الفعلي (والعمال أبناؤه: kill $(cat server.pid) يكفي)
sleep 1
# إقلاع القاعدة عبر مسار الزائر الحقيقي (hit) — يشغّل db(): CREATE TABLE IF NOT EXISTS + ALTER TABLE ADD COLUMN
curl -s -X POST -H 'X-Requested-With: XMLHttpRequest' -d '{"page":"home","vid":"boot","isNew":true}' "http://127.0.0.1:$PORT/api/index.php?r=hit"; echo
ls -la "$SITE/api/_data"
