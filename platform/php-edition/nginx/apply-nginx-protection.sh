#!/usr/bin/env bash
# تطبيق حماية Nginx تلقائياً ثم فحصها فعلياً.
#   sudo bash nginx/apply-nginx-protection.sh --site /var/www/mysite --host mysite.com [--conf /etc/nginx/sites-enabled/mysite.conf] [--url http://127.0.0.1] [--check]
# ما يفعله: ينسخ sabyor-protect.conf إلى conf.d/snippets، يضيف include داخل كتلة server المطابقة للنطاق (نسخة احتياطية أولاً)،
# يختبر nginx -t ثم يعيد التحميل، ثم يطلب /api/_data/store.db ويؤكد 403/404. يتراجع تلقائياً إن فشل الاختبار. آمن لإعادة التشغيل.
set -u
SITE=""; HOST=""; CONF=""; URL=""; CHECK=0
while [ $# -gt 0 ]; do case "$1" in --site) SITE="$2"; shift 2;; --host) HOST="$2"; shift 2;; --conf) CONF="$2"; shift 2;; --url) URL="$2"; shift 2;; --check) CHECK=1; shift;; *) echo "وسيط غير معروف: $1"; exit 2;; esac; done
[ -n "$HOST" ] || { echo "مطلوب --host (نطاق الموقع)"; exit 2; }
HERE="$(cd "$(dirname "$0")" && pwd)"; SNIP_DST="${SABYOR_SNIPPET:-/etc/nginx/snippets/sabyor-protect.conf}"; NGX="${SABYOR_NGINX_ARGS:-}"   # للاختبار: SABYOR_NGINX_ARGS="-c /path/nginx.conf"
[ -n "$URL" ] || URL="http://127.0.0.1"
probe() {   # يطبع: exposed|protected|unknown
  local out code hdr
  out="$(curl -s -m 6 -H "Host: $HOST" -H "Range: bytes=0-15" -o /tmp/.sabyor-probe.$$ -w '%{http_code}' "$URL/api/_data/store.db" 2>/dev/null)"; code="$out"
  if { [ "$code" = 200 ] || [ "$code" = 206 ]; } && head -c 15 /tmp/.sabyor-probe.$$ 2>/dev/null | grep -q "SQLite format 3"; then echo exposed
  elif [ "$code" = 000 ] || [ -z "$code" ]; then echo unknown
  else echo protected; fi
  rm -f /tmp/.sabyor-probe.$$
}
if [ "$CHECK" = 1 ]; then R="$(probe)"; echo "الحالة: $R"; [ "$R" = protected ] && exit 0 || exit 1; fi
command -v nginx >/dev/null || { echo "nginx غير مثبّت على هذا الجهاز"; exit 3; }
[ -n "$CONF" ] || CONF="$(grep -rlE "server_name[^;]*[[:space:]]${HOST//./\\.}([[:space:];])" /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null | head -1)"
[ -n "$CONF" ] && [ -f "$CONF" ] || { echo "تعذّر إيجاد ملف إعداد الموقع لـ$HOST؛ مرّر --conf"; exit 3; }
mkdir -p "$(dirname "$SNIP_DST")" && cp "$HERE/sabyor-protect.conf" "$SNIP_DST"
if grep -q "sabyor-protect.conf" "$CONF"; then echo "الحماية مضافة سابقاً في $CONF"
else
  cp "$CONF" "$CONF.sabyor-bak"
  python3 - "$CONF" "$HOST" "$SNIP_DST" <<'PY' || { cp "$CONF.sabyor-bak" "$CONF"; echo "فشل تعديل الإعداد؛ استُرجعت النسخة"; exit 4; }
import re,sys
p,host,snip=sys.argv[1],sys.argv[2],sys.argv[3]; s=open(p,encoding="utf-8").read(); inc="    include "+snip+";      # SABYOR: حماية قاعدة البيانات\n"
done=False
for m in re.finditer(r'server\s*\{',s):
    st=m.end(); d=1; j=st
    while j<len(s) and d: d+= (s[j]=='{') - (s[j]=='}'); j+=1
    blk=s[st:j-1]
    if re.search(r'server_name[^;]*\b'+re.escape(host)+r'\b',blk) and 'sabyor-protect.conf' not in blk and not done:
        s=s[:st]+"\n"+inc+s[st:]; done=True; break
if not done: sys.exit(1)
open(p,"w",encoding="utf-8").write(s)
PY
fi
if nginx $NGX -t >/dev/null 2>&1; then nginx $NGX -s reload 2>/dev/null || systemctl reload nginx 2>/dev/null; echo "أُعيد تحميل Nginx"
else [ -f "$CONF.sabyor-bak" ] && cp "$CONF.sabyor-bak" "$CONF"; nginx $NGX -t 2>&1 | tail -3; echo "فشل اختبار الإعداد؛ استُرجعت النسخة"; exit 4; fi
sleep 1; R="$(probe)"; echo "الفحص الفعلي لـ/api/_data/store.db: $R"
[ "$R" = protected ] && { echo "✔ الموقع محميّ"; exit 0; } || { echo "✘ الحماية غير مثبتة — لا تستقبل بيانات حقيقية"; exit 1; }
