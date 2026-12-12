#!/usr/bin/env bash
# نشر حزمة sabyor.com على Cloudflare Pages من جهازك (يدوي بإذنك؛ لا يعمل في CI بسياسة W1). يلزم: Node 20+، ومتغيّرا البيئة:
#   CLOUDFLARE_API_TOKEN   رمز بصلاحية Account ← Cloudflare Pages ← Edit فقط
#   CLOUDFLARE_ACCOUNT_ID  1dffae72b40ca6558da19b84eff8c864
# الاستعمال من جذر المستودع:  bash scripts/sabyor/deploy/deploy.sh        (يبني ويفحص ثم يسأل قبل النشر)
set -euo pipefail
cd "$(dirname "$0")/../../.."
: "${CLOUDFLARE_API_TOKEN:?اضبط CLOUDFLARE_API_TOKEN}"; : "${CLOUDFLARE_ACCOUNT_ID:?اضبط CLOUDFLARE_ACCOUNT_ID}"
python3 scripts/sabyor/build.py --check
python3 scripts/sabyor/deploy/make-package.py
python3 scripts/sabyor/deploy/verify-package.py
echo
read -r -p "ستُنشر الحزمة على https://sabyor.com (production) وتستبدل الصفحة الحالية. اكتب deploy للمتابعة: " ans
[ "$ans" = "deploy" ] || { echo "أُلغي النشر."; exit 1; }
npx --yes wrangler@4.173.1 pages deploy dist/sabyor-pages/site --project-name sabyor --branch main --commit-dirty=true
sleep 20
code() { curl -s -o /dev/null -w '%{http_code}' --max-time 25 "$1"; }
[ "$(code https://sabyor.com/)" = 200 ] && [ "$(code https://sabyor.com/ar/)" = 200 ] && [ "$(code https://sabyor.com/robots.txt)" = 200 ] || { echo "فشل فحص ما بعد النشر (الرئيسية أو /ar/ أو robots)"; exit 1; }
loc=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 25 https://www.sabyor.com/ar/)
[ "$loc" = "301 https://sabyor.com/ar/" ] || { echo "www لا يحوّل كما يجب: $loc"; exit 1; }
curl -s --max-time 25 https://sabyor.com/ | grep -q canonical || { echo "الرئيسية ليست الموقع الكامل (صفحة مؤقتة؟)"; exit 1; }
echo "تم النشر والفحص: sabyor.com يعمل."
