#!/usr/bin/env bash
# يحذف التجربة الحية: الـWorker sabyor-poc وقاعدة sabyor-poc-d1 فقط (بالاسم الصريح). يرفض العمل إن اختلف أي اسم.
# لا يلمس alyssum-platform-api / alyssum-shipping-gateway ولا أي Worker آخر. DRY_RUN=1 يطبع دون أي استدعاء.
# الاستعمال: bash teardown.sh [--worker sabyor-poc] [--db sabyor-poc-d1]   (المعطيات اختيارية ويجب أن تطابق الأسماء المقفلة حرفياً)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; readonly WORKER="sabyor-poc" DB="sabyor-poc-d1"
W_ARG="$WORKER"; D_ARG="$DB"
while [ $# -gt 0 ]; do case "$1" in --worker) W_ARG="${2:-}"; shift 2;; --db) D_ARG="${2:-}"; shift 2;; *) echo "معطى غير معروف: $1"; exit 2;; esac; done
[ "$W_ARG" = "$WORKER" ] && [ "$D_ARG" = "$DB" ] && [ "${WORKER_NAME:-$WORKER}" = "$WORKER" ] && [ "${DB_NAME:-$DB}" = "$DB" ] || { echo "رُفض: الأسماء المسموحة حرفياً هي worker=$WORKER و db=$DB فقط"; exit 3; }
export CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-1dffae72b40ca6558da19b84eff8c864}" CLOUDFLARE_API_TOKEN="${CLOUDFLARE_API_TOKEN:-proxy-injected}" WRANGLER_SEND_METRICS=false CI=1
DRY_RUN="${DRY_RUN:-0}"; STATE_DIR="${POC_STATE_DIR:-$HOME/.sabyor-poc}"
WR="${WRANGLER:-npx --no-install wrangler}"; [ -n "${D1POC_NODE_MODULES:-}" ] && WR="$D1POC_NODE_MODULES/.bin/wrangler"
run() { if [ "$DRY_RUN" = 1 ]; then echo "[dry-run] $*"; else "$@"; fi; }
[ "$DRY_RUN" = 1 ] && echo "### DRY_RUN=1: لا شيء يُنفَّذ ###"
echo "حساب=$CLOUDFLARE_ACCOUNT_ID  سيُحذف: worker=$WORKER ثم db=$DB"
echo "== 1) حذف الـWorker $WORKER (أولاً كي لا تُكتب بيانات أثناء الحذف)"
run $WR delete --name "$WORKER" --force
echo "== 2) حذف قاعدة $DB"
# --config يشير إلى الملف المولَّد (فيه المعرّف الحقيقي): بدونه يقرأ wrangler معرّف wrangler.toml الوهمي ويفشل (ظهر في أول تشغيل حي 2026-12-13).
run $WR d1 delete "$DB" -y --config "$HERE/wrangler.generated.toml"
echo "== 3) تنظيف الملفات المحلية المولَّدة"
if [ "$DRY_RUN" = 1 ]; then echo "[dry-run] rm -f $HERE/wrangler.generated.toml $STATE_DIR/token"; else rm -f "$HERE/wrangler.generated.toml" "$STATE_DIR/token"; fi
echo "تم."
