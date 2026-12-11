#!/usr/bin/env bash
# يشغّل كل اختبارات d1-poc ويحفظ المخرجات في <مجلد_نتائج>. يلزم D1POC_NODE_MODULES و D1POC_PHP_SITE (و D1POC_PHP_URL لسباق PHP الحقيقي).
set -u
OUT="${1:?مجلد النتائج}"; mkdir -p "$OUT"; cd "$(dirname "$0")"
run() { n="$1"; shift; echo "== $n"; ( time "$@" ) >"$OUT/$n.txt" 2>&1; grep -E "^\[.*\] pass=" "$OUT/$n.txt" || tail -3 "$OUT/$n.txt"; }
run probe-d1-features        node test/probe-d1-features.mjs
run schema-parity            node test/schema-parity.test.mjs
run scenarios                node test/scenarios.test.mjs
run concurrency              node test/concurrency.test.mjs
run schema-upgrade           node test/schema-upgrade.test.mjs
D1POC_METER_OUT="$OUT/meter.json" run rows-metering node test/rows-metering.test.mjs
run migration-roundtrip      node test/migration-roundtrip.test.mjs
node tools/cost-model.mjs "$OUT/meter.json" >"$OUT/cost-model.txt" 2>&1 && echo "== cost-model ok"
