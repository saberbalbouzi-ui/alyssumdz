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
 server{ listen 18091; server_name nx.test; root $W/nx; index index.html index.php;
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
nginx -c "$T/nginx.conf" 2>&1 | tail -1; (set +u; . /etc/apache2/envvars; apache2 -f "$T/apache.conf" 2>&1 | tail -1); sleep 2
PW="Test-Pass-12345"; H='X-Requested-With: XMLHttpRequest'
# ملاحظة: لا شيء هنا يعدّل نجاح/فشل بحسب البيئة؛ كل فحص سلبي يثبت أن store.db لا يُنزَّل (أو أنه يُنزَّل فعلاً فيُغلق الموقع).
for spec in "nginx:18091" "apache:18092" "nginx+rule:18093"; do
  N=${spec%%:*}; B=http://127.0.0.1:${spec##*:}
  I=$(curl -s -m 40 -X POST "$B/install.php" -d "code=$CODE&pw=$PW&pw2=$PW&name=Mysite&wa=213000000000")
  ok "$N: التثبيت ينجح" $(echo "$I" | grep -q "تم التثبيت" && echo 1 || echo 0) "install"
  case "$N" in
    nginx) ok "$N بلا قاعدة: صفحة التثبيت تعلن الكشف الفعلي وتعرض أمر المعالجة" $(echo "$I" | grep -q "قابلة للتنزيل" && echo "$I" | grep -q "apply-nginx-protection.sh" && echo 1 || echo 0) "no-warn";;
    *) ok "$N: صفحة التثبيت تؤكد «محميّة» فعلياً ولا تحذير" $(echo "$I" | grep -q "تم التحقق فعلياً" && ! echo "$I" | grep -q "قابلة للتنزيل" && echo 1 || echo 0) "prot-msg";;
  esac
  curl -s -m 15 -c "$T/ck-$N" -X POST "$B/api/index.php?r=login" -H "$H" -H "Content-Type: application/json" -d "{\"password\":\"$PW\"}" >/dev/null
  CODE_DB=$(curl -s -m 15 -o "$T/db-$N.bin" -w '%{http_code}' "$B/api/_data/store.db")
  GS=$(curl -s -m 25 -b "$T/ck-$N" "$B/api/index.php?r=security_status&fresh=1" -H "$H")
  FS() { curl -s -m 20 -o /dev/null -w '%{http_code}' -X POST "$B/api/index.php?r=form_submit" -H "$H" -H "Content-Type: application/json" -d "{\"subject\":\"$N\",\"page\":\"https://x.test/\",\"fields\":[[\"الاسم\",\"اختبار $N\"]]}"; }
  case "$N" in
    nginx)
      ok "$N بلا قاعدة: store.db يُنزَّل فعلاً (200 وبرأس SQLite) — الخطر الموثَّق" $([ "$CODE_DB" = 200 ] && head -c 15 "$T/db-$N.bin" | grep -q "SQLite format 3" && echo 1 || echo 0) "$CODE_DB"
      ok "$N: security_status = exposed ويحجب" $(echo "$GS" | grep -q '"state":"exposed"' && echo "$GS" | grep -q '"blocking":true' && echo 1 || echo 0) "$GS"
      ok "$N: form_submit يُغلق بأمان (503 storage_unprotected) ولا يحفظ" $([ "$(FS)" = 503 ] && echo 1 || echo 0) "fs"
      # التطبيق التلقائي ثم الفحص الفعلي
      SABYOR_SNIPPET="$T/sabyor-protect.conf" SABYOR_NGINX_ARGS="-c $T/nginx.conf" bash "$W/nx/nginx/apply-nginx-protection.sh" --site "$W/nx" --host nx.test --conf "$T/nginx.conf" --url http://127.0.0.1:18091 > "$T/apply.log" 2>&1; RC=$?
      ok "$N: apply-nginx-protection.sh ينجح ويثبت الحماية بالفحص الفعلي" $([ $RC = 0 ] && grep -q "الموقع محميّ" "$T/apply.log" && echo 1 || echo 0) "rc=$RC $(tail -2 "$T/apply.log" | tr '\n' ' ')"
      SABYOR_SNIPPET="$T/sabyor-protect.conf" SABYOR_NGINX_ARGS="-c $T/nginx.conf" bash "$W/nx/nginx/apply-nginx-protection.sh" --site "$W/nx" --host nx.test --conf "$T/nginx.conf" --url http://127.0.0.1:18091 > "$T/apply2.log" 2>&1
      ok "$N: التطبيق الثاني idempotent (لا include مكرر)" $([ "$(grep -c 'sabyor-protect.conf' "$T/nginx.conf")" = 1 ] && echo 1 || echo 0) "dup"
      CODE_DB=$(curl -s -m 15 -o /dev/null -w '%{http_code}' "$B/api/_data/store.db"); ok "$N بعد التطبيق: store.db محجوب (403/404)" $([ "$CODE_DB" = 403 ] || [ "$CODE_DB" = 404 ] && echo 1 || echo 0) "$CODE_DB"
      # استئناف تلقائي بلا تدخل المدير: ما زالت الحالة المخزَّنة exposed لكن عمرها تجاوز النافذة ⟵ أول form_submit يعيد الفحص ويفتح
      BD() { runuser -u www-data -- php -r '$d=new PDO("sqlite:'"$W"'/nx/api/_data/store.db"); $v=json_decode($d->query("SELECT v FROM admin_kv WHERE k=\"data_guard\"")->fetchColumn(),true); echo $v["state"]; $v["at"]=time()-400; $d->prepare("UPDATE admin_kv SET v=? WHERE k=\"data_guard\"")->execute([json_encode($v)]);'; }
      ST0=$(BD); ok "$N: قبل الاستئناف الحالة المخزَّنة ما زالت exposed (لم يفحصها المدير)" $([ "$ST0" = exposed ] && echo 1 || echo 0) "$ST0"
      ok "$N: الاستقبال يُستأنف تلقائياً بعد إصلاح الخادم بلا تدخل المدير (≤ نافذة الاستئناف)" $([ "$(FS)" = 200 ] && echo 1 || echo 0) "auto-resume"
      # تقرير متصفح بـexposed ثم إصلاح مُثبَت بفحص الخادم: لا يفتح الاستقبال قبل انقضاء النافذة، ويفتح بعدها
      curl -s -m 15 -b "$T/ck-$N" -X POST "$B/api/index.php?r=security_report" -H "$H" -H "Content-Type: application/json" -d '{"state":"exposed"}' >/dev/null
      ok "$N: تقرير المتصفح exposed يُغلق form_submit فوراً (503)" $([ "$(FS)" = 503 ] && echo 1 || echo 0) "report-block"
      BD >/dev/null; ok "$N: بعد انقضاء النافذة وفحص الخادم الناجح (protected) يعود الاستقبال" $([ "$(FS)" = 200 ] && echo 1 || echo 0) "report-resume"
      GS=$(curl -s -m 25 -b "$T/ck-$N" "$B/api/index.php?r=security_status&fresh=1" -H "$H")
      ok "$N بعد التطبيق: security_status = protected ولا حجب" $(echo "$GS" | grep -q '"state":"protected"' && echo "$GS" | grep -q '"blocking":false' && echo 1 || echo 0) "$GS"
      ok "$N بعد التطبيق: form_submit يعمل ثانية (200)" $([ "$(FS)" = 200 ] && echo 1 || echo 0) "fs2"
      # مسارات حساسة أخرى (سلبية)
      for u in "api/config.php.bak" "api/_data/.htaccess" "api/shipping/data/geo.json" "api/_data/store.db-wal"; do c=$(curl -s -m 10 -o /dev/null -w '%{http_code}' "$B/$u"); ok "$N بعد التطبيق: /$u غير متاح (403/404)" $([ "$c" = 403 ] || [ "$c" = 404 ] && echo 1 || echo 0) "$c"; done;;
    *)
      ok "$N: store.db غير قابل للتنزيل (403/404)" $([ "$CODE_DB" = 403 ] || [ "$CODE_DB" = 404 ] && echo 1 || echo 0) "$CODE_DB"
      ok "$N: لا يتسرّب رأس SQLite في الجسم" $(! head -c 15 "$T/db-$N.bin" | grep -q "SQLite format 3" && echo 1 || echo 0) "leak"
      ok "$N: security_status = protected" $(echo "$GS" | grep -q '"state":"protected"' && echo 1 || echo 0) "$GS"
      ok "$N: form_submit يعمل (200)" $([ "$(FS)" = 200 ] && echo 1 || echo 0) "fs"
      ok "$N: المدير يقرأ الرسالة المحفوظة" $(curl -s -m 15 -b "$T/ck-$N" "$B/api/index.php?r=form_messages" -H "$H" | grep -q "اختبار $N" && echo 1 || echo 0) "read"
      ok "$N: قراءة الرسائل بلا جلسة مرفوضة (401)" $([ "$(curl -s -m 15 -o /dev/null -w '%{http_code}' "$B/api/index.php?r=form_messages" -H "$H")" = 401 ] && echo 1 || echo 0) "anon"
      ok "$N: security_status بلا جلسة مرفوض (401)" $([ "$(curl -s -m 15 -o /dev/null -w '%{http_code}' "$B/api/index.php?r=security_status" -H "$H")" = 401 ] && echo 1 || echo 0) "anon2"
      ok "$N: مسار الطلبات التجارية محجوب (403 commerce_disabled)" $(curl -s -m 15 -X POST "$B/api/index.php?r=order" -H "$H" -H "Content-Type: application/json" -d '{"order":{}}' | grep -q commerce_disabled && echo 1 || echo 0) "commerce";;
  esac
done
echo; echo "$PASS نجح، $FAIL فشل"; [ "$FAIL" = 0 ]
