#!/usr/bin/env bash
# اختبار حزمة SABYOR WEB (kind=web) على خادمَي ويب حقيقيين: Apache (mod_php) وNginx (php-fpm)، بدل php -S فقط.
# يتحقق: التثبيت، حفظ رسالة النموذج، دخول المدير وقراءتها، حجب مسارات التجارة (403 commerce_disabled)،
# وحماية قاعدة البيانات: Apache يحجبها بـ.htaccess، وNginx يكشفها بلا قاعدة (موثَّق ومطلوب) ويحجبها معها.
# المتطلبات: root + nginx + php-fpm8.3 + apache2 + libapache2-mod-php8.3 (لا يُشغَّل في CI الافتراضي). الاستعمال: bash scripts/test-web-servers.sh
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; T="$(mktemp -d /tmp/web-srv-XXXX)"; W=/var/www/websrv-test; PASS=0; FAIL=0
for b in nginx apache2 php-fpm8.3; do command -v $b >/dev/null || { echo "تخطّي: $b غير مثبّت"; exit 0; }; done
[ "$(id -u)" = 0 ] || { echo "تخطّي: يلزم root"; exit 0; }
ok() { if [ "$2" = 1 ]; then PASS=$((PASS+1)); echo "✓ $1"; else FAIL=$((FAIL+1)); echo "✗ $1 [$3]"; fi; }
cleanup() { nginx -s stop -c "$T/nginx.conf" >/dev/null 2>&1; [ -f "$T/apache.pid" ] && kill "$(cat "$T/apache.pid")" 2>/dev/null; rm -rf "$W" "$T" "$ROOT/dist/_srv-test"; }
trap cleanup EXIT
cd "$ROOT"
OUT=$(python3 scripts/make-template.py --target php --out dist/_srv-test --name Mysite --wa 213000000000 --kind web 2>&1)
CODE=$(echo "$OUT" | grep -oE "[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}" | head -1); [ -n "$CODE" ] || { echo "تعذّر بناء الحزمة"; exit 2; }
rm -rf "$W"; mkdir -p "$W/nx" "$W/ap" "$W/nx2"; for d in nx ap nx2; do cp -r dist/_srv-test/. "$W/$d/"; done; chown -R www-data:www-data "$W"; chmod a+rx /var/www "$W"
mkdir -p /run/php; pgrep -x php-fpm8.3 >/dev/null || php-fpm8.3 -D; sleep 1
M=/usr/lib/apache2/modules
cat > "$T/nginx.conf" <<E
user www-data; pid $T/nginx.pid; error_log $T/nginx-err.log; worker_processes 1; events{}
http{ access_log off; include /etc/nginx/mime.types; client_max_body_size 20m;
 server{ listen 18091; root $W/nx; index index.html index.php;
   location ~ \.php\$ { include /etc/nginx/fastcgi.conf; fastcgi_pass unix:/run/php/php8.3-fpm.sock; } }
 server{ listen 18093; root $W/nx2; index index.html index.php;
   location ^~ /api/_data/ { deny all; return 404; }
   location ~ \.php\$ { include /etc/nginx/fastcgi.conf; fastcgi_pass unix:/run/php/php8.3-fpm.sock; } }
}
E
cat > "$T/apache.conf" <<E
ServerRoot "/etc/apache2"
PidFile $T/apache.pid
ErrorLog $T/apache-err.log
User www-data
Group www-data
Listen 18092
ServerName localhost
LoadModule mpm_prefork_module $M/mod_mpm_prefork.so
LoadModule authz_core_module $M/mod_authz_core.so
LoadModule dir_module $M/mod_dir.so
LoadModule mime_module $M/mod_mime.so
LoadModule php_module $M/libphp8.3.so
TypesConfig /etc/mime.types
DocumentRoot "$W/ap"
DirectoryIndex index.html index.php
<FilesMatch "\.php\$">
  SetHandler application/x-httpd-php
</FilesMatch>
<Directory "$W/ap">
  AllowOverride All
  Require all granted
</Directory>
E
nginx -c "$T/nginx.conf" 2>&1 | tail -1; (set +u; . /etc/apache2/envvars; apache2 -f "$T/apache.conf" 2>(. /etc/apache2/envvars; apache2 -f "$T/apache.conf" 2>&1 | tail -1)1 | tail -1); sleep 2
PW="Test-Pass-12345"; H='X-Requested-With: XMLHttpRequest'
for spec in "nginx:18091" "apache:18092" "nginx+rule:18093"; do
  N=${spec%%:*}; B=http://127.0.0.1:${spec##*:}
  I=$(curl -s -m 40 -X POST "$B/install.php" -d "code=$CODE&pw=$PW&pw2=$PW&name=Mysite&wa=213000000000")
  ok "$N: التثبيت ينجح" $(echo "$I" | grep -q "تم التثبيت" && echo 1 || echo 0) "install"
  case "$N" in apache) echo "$I" | grep -q "خطوة أمان" && ok "$N: لا تحذير أمان على Apache" 0 "warned" || ok "$N: لا تحذير أمان على Apache" 1 "";; *) ok "$N: صفحة التثبيت تحذّر وتعرض قاعدة Nginx" $(echo "$I" | grep -q "خطوة أمان" && echo 1 || echo 0) "no-warn";; esac
  ok "$N: حفظ رسالة النموذج (form_submit)" $(curl -s -m 20 -X POST "$B/api/index.php?r=form_submit" -H "$H" -H "Content-Type: application/json" -d "{\"subject\":\"$N\",\"page\":\"https://x.test/\",\"fields\":[[\"الاسم\",\"اختبار $N\"]]}" | grep -q '"ok":true' && echo 1 || echo 0) "submit"
  curl -s -m 15 -c "$T/ck-$N" -X POST "$B/api/index.php?r=login" -H "$H" -H "Content-Type: application/json" -d "{\"password\":\"$PW\"}" >/dev/null
  ok "$N: المدير يقرأ الرسالة المحفوظة" $(curl -s -m 15 -b "$T/ck-$N" "$B/api/index.php?r=form_messages" -H "$H" | grep -q "اختبار $N" && echo 1 || echo 0) "read"
  ok "$N: قراءة الرسائل بلا جلسة مرفوضة (401)" $([ "$(curl -s -m 15 -o /dev/null -w '%{http_code}' "$B/api/index.php?r=form_messages" -H "$H")" = 401 ] && echo 1 || echo 0) "anon"
  ok "$N: مسار الطلبات التجارية محجوب (403 commerce_disabled)" $(curl -s -m 15 -X POST "$B/api/index.php?r=order" -H "$H" -H "Content-Type: application/json" -d '{"order":{}}' | grep -q commerce_disabled && echo 1 || echo 0) "commerce"
  CODE_DB=$(curl -s -m 15 -o /dev/null -w '%{http_code}' "$B/api/_data/store.db")
  case "$N" in
    nginx) ok "$N بلا قاعدة حماية: قاعدة البيانات قابلة للتنزيل (200) — الخطر الموثَّق الذي يحذّر منه المثبّت" $([ "$CODE_DB" = 200 ] && echo 1 || echo 0) "$CODE_DB";;
    *) ok "$N: قاعدة البيانات محجوبة (403/404)" $([ "$CODE_DB" = 403 ] || [ "$CODE_DB" = 404 ] && echo 1 || echo 0) "$CODE_DB";;
  esac
done
echo; echo "$PASS نجح، $FAIL فشل"; [ "$FAIL" = 0 ]
