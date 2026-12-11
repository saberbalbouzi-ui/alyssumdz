#!/usr/bin/env bash
# نشر التجربة الحية (يُشغَّل فقط بعد «go» من صاحب المتجر): قاعدة D1 واحدة + Worker واحد + سرّ POC_TOKEN + هجرة + بذر.
# أمان: DRY_RUN=1 يطبع ما سيفعله دون أي استدعاء شبكي أو كتابة ملف أو توليد رمز.
# المصادقة: لا رمز في المستودع. wrangler يحتاج CLOUDFLARE_API_TOKEN غير فارغ: نضبطه على قيمة وهمية (proxy-injected) ويستبدل الوكيل الوسيط الترويسة.
#   خارج هذه البيئة اضبط CLOUDFLARE_API_TOKEN برمز حقيقي (D1:Edit + Workers Scripts:Edit) في بيئتك فقط، لا في أي ملف.
# المخرجات: الرمز يُحفظ خارج المستودع في $POC_STATE_DIR/token (افتراضي ~/.sabyor-poc/token، صلاحية 600) ولا يُطبع أبداً.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
readonly WORKER="sabyor-poc" DB="sabyor-poc-d1"
export CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-1dffae72b40ca6558da19b84eff8c864}" CLOUDFLARE_API_TOKEN="${CLOUDFLARE_API_TOKEN:-proxy-injected}" WRANGLER_SEND_METRICS=false CI=1
DRY_RUN="${DRY_RUN:-0}"; LOCATION="${D1_LOCATION:-weur}"; STATE_DIR="${POC_STATE_DIR:-$HOME/.sabyor-poc}"; SEED="${SEED:-import}"   # SEED=import|none
EXPECT_URL="https://$WORKER.${WORKERS_SUBDOMAIN:-saber-balbouzi}.workers.dev"
WR="${WRANGLER:-npx --no-install wrangler}"; [ -n "${D1POC_NODE_MODULES:-}" ] && WR="$D1POC_NODE_MODULES/.bin/wrangler"
GEN="$HERE/wrangler.generated.toml"
say() { echo "== $*"; }
run() { if [ "$DRY_RUN" = 1 ]; then echo "[dry-run] $*"; else "$@"; fi; }
[ "$DRY_RUN" = 1 ] && echo "### DRY_RUN=1: لا شيء يُنفَّذ (لا شبكة، لا كتابة، لا رمز) ###"
echo "حساب=$CLOUDFLARE_ACCOUNT_ID  worker=$WORKER  db=$DB  موقع=$LOCATION  الرابط المتوقع=$EXPECT_URL"

say "0) فحص محلي: الهجرات المضمَّنة محدَّثة"
node "$HERE/tools/build-migrations.mjs" --check

say "1) قاعدة D1: $DB (تُنشأ إن لم تكن موجودة)"
if [ "$DRY_RUN" = 1 ]; then echo "[dry-run] $WR d1 list --json  # فحص وجود $DB"; echo "[dry-run] $WR d1 create $DB --location $LOCATION   # إن لم تكن موجودة"; DB_ID="<uuid-from-d1-list>"
else
  idof() { $WR d1 list --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const a=JSON.parse(s.slice(s.search(/^\[/m)));const x=a.find(d=>d.name===process.argv[1]);process.stdout.write(x?x.uuid:"")})' "$DB"; }
  DB_ID="$(idof)"
  if [ -z "$DB_ID" ]; then $WR d1 create "$DB" --location "$LOCATION"; DB_ID="$(idof)"; else echo "القاعدة موجودة مسبقاً ← إعادة استعمال"; fi
  [ -n "$DB_ID" ] || { echo "تعذّر الحصول على معرّف القاعدة"; exit 1; }
fi

say "2) توليد wrangler.generated.toml (معرّف القاعدة الحقيقي؛ الملف في .gitignore)"
if [ "$DRY_RUN" = 1 ]; then echo "[dry-run] sed database_id=$DB_ID  wrangler.toml > wrangler.generated.toml"; else sed "s#^database_id = .*#database_id = \"$DB_ID\"#" "$HERE/wrangler.toml" > "$GEN"; fi

say "3) نشر الـWorker $WORKER على workers.dev (بلا POC_TOKEN يُغلق نفسه: كل المسارات 404)"
run $WR deploy --config "$GEN"

say "4) POC_TOKEN: يُولَّد عشوائياً (64 hex) ويُوضع كسرّ Worker ويُحفظ خارج المستودع"
TOKEN_FILE="$STATE_DIR/token"
if [ "$DRY_RUN" = 1 ]; then echo "[dry-run] openssl rand -hex 32 > $TOKEN_FILE (chmod 600) ; printf <token> | $WR secret put POC_TOKEN --config $GEN"; TOKEN="<token>"
else
  umask 077; mkdir -p "$STATE_DIR"; [ -s "$TOKEN_FILE" ] || openssl rand -hex 32 > "$TOKEN_FILE"; chmod 600 "$TOKEN_FILE"; TOKEN="$(tr -d '\n' < "$TOKEN_FILE")"
  printf %s "$TOKEN" | $WR secret put POC_TOKEN --config "$GEN"
fi
BASE="$EXPECT_URL"

say "5) انتظار جاهزية الـWorker (/ping)"
if [ "$DRY_RUN" = 1 ]; then echo "[dry-run] حتى 30 محاولة: curl -H 'Authorization: Bearer <token>' $BASE/ping"
else for i in $(seq 1 30); do [ "$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $TOKEN" "$BASE/ping")" = 200 ] && { echo "جاهز"; break; }; [ "$i" = 30 ] && { echo "لم يصبح جاهزاً (تحقق من الرابط الفعلي في ناتج deploy ثم أعد بـWORKERS_SUBDOMAIN=…)"; exit 1; }; sleep 3; done; fi

say "6) تطبيق المخطط: POST /admin/migrate (idempotent)"
if [ "$DRY_RUN" = 1 ]; then echo "[dry-run] curl -X POST -H 'Authorization: Bearer <token>' $BASE/admin/migrate"; else curl -sf -X POST -H "Authorization: Bearer $TOKEN" "$BASE/admin/migrate"; echo; fi

say "7) البذر: ~20 ألف صف اصطناعي عبر /admin/import (SEED=$SEED)"
if [ "$SEED" = none ]; then echo "تخطّي"; elif [ "$DRY_RUN" = 1 ]; then echo "[dry-run] BASE_URL=$BASE POC_TOKEN=<token> node $HERE/seed/import.mjs   # ≈404 طلباً، rows_written≈42.7 ألف"; else BASE_URL="$BASE" POC_TOKEN="$TOKEN" IMPORT_OUT="$HERE/results/live-import-$(date -u +%Y%m%dT%H%M%SZ).json" node "$HERE/seed/import.mjs"; fi

say "تم. للقياس من أي جهاز (Node 18+):"
echo "  BASE_URL=$BASE POC_TOKEN=\$(cat $TOKEN_FILE) node platform/d1-poc/live/measure.mjs"
echo "للتنظيف: bash platform/d1-poc/live/teardown.sh"
