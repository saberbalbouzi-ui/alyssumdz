<?php
/* واجهة الاستضافة (PHP) للوحة التحكم — بديل GitHub: تقرأ/تكتب ملفات الموقع نفسها بعد تسجيل دخول المدير.
   المرحلة 1: الدخول + الملفات. (الطلبات والإحصاءات تأتي في المرحلة التالية.) */
declare(strict_types=1);

const ROOT_REL = '..';                        // مجلد الموقع = أب مجلد api
$root = realpath(__DIR__ . '/' . ROOT_REL);
$dataDir = __DIR__ . '/_data';
$cfgFile = __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function out(int $code, array $body): never { http_response_code($code); echo json_encode($body, JSON_UNESCAPED_UNICODE); exit; }

if (!is_file($cfgFile)) out(503, ['error' => 'not_installed']);
$cfg = require $cfgFile;                      // ['admin_hash' => ..., 'max_upload_mb' => 8]

/* TASK02 — فصل التجارة خادمياً: موقع ويب (config.php: 'commerce' => false) يرفض كل مسارات التجارة لأي مستدعٍ، حتى المدير ومباشرةً بلا واجهة.
   غياب المفتاح (كل المواقع المثبَّتة سابقاً) = التجارة مفعّلة كما كانت. لا تُحذف جداول؛ التفعيل لاحقاً بتبديل المفتاح فقط. */
const COMMERCE_ROUTES = ['order', 'form_token', 'track', 'webhook', 'orders', 'pack_orders', 'pack_mark', 'order_update', 'order_delete',
    'promo_check', 'promo_create', 'customer_register', 'customer_login', 'customer_me', 'customer_update', 'customer_logout', 'customer_link_order',
    'customer_claim_gift', 'customer_my_gifts', 'courier'];      // + كل ship_* (وحدة شركات التوصيل) بالبادئة أدناه
if (($cfg['commerce'] ?? true) === false && (in_array($_GET['r'] ?? '', COMMERCE_ROUTES, true) || str_starts_with((string)($_GET['r'] ?? ''), 'ship_'))) out(403, ['error' => 'commerce_disabled']);

$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_name('store_admin');
session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
session_start();

$route = $_GET['r'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$isAdmin = !empty($_SESSION['admin']);
$staffRow = null; $staffPerms = [];          // موظف مسجَّل الدخول (يُحمَّل من الجلسة أدناه بعد تعريف الدوال)

/* الكتابة والدخول تتطلب ترويسة مخصصة (تمنع الطلبات العابرة للمواقع CSRF) */
if ($method !== 'GET' && $route !== 'webhook' && $route !== 'ship_webhook' && ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'XMLHttpRequest') out(403, ['error' => 'bad_request']);   // webhook ياليدين خادم-لخادم: يُصادَق عليه بالسر لا بالترويسة

function body(): array {
    $max = 12 * 1024 * 1024;
    $raw = file_get_contents('php://input', false, null, 0, $max + 1);
    if ($raw === false || strlen($raw) > $max) out(413, ['error' => 'too_large']);
    $j = json_decode($raw, true);
    return is_array($j) ? $j : [];
}

/* ── قاعدة البيانات (SQLite داخل api/_data) ── */
function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    global $dataDir;
    ensureData($dataDir);
    $pdo = new PDO('sqlite:' . $dataDir . '/store.db', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    $pdo->exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
    $pdo->exec("
      CREATE TABLE IF NOT EXISTS visits (id INTEGER PRIMARY KEY, page TEXT NOT NULL, vid TEXT, is_new INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS visits_created ON visits(created_at);
      CREATE TABLE IF NOT EXISTS presence (vid TEXT PRIMARY KEY, page TEXT NOT NULL, seen_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS questions (id INTEGER PRIMARY KEY, question TEXT NOT NULL, norm TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1, pages TEXT NOT NULL DEFAULT '[]', lang TEXT, status TEXT NOT NULL DEFAULT 'new', last_at INTEGER NOT NULL);
      CREATE UNIQUE INDEX IF NOT EXISTS questions_open ON questions(norm) WHERE status = 'new';
      CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, wilaya TEXT, commune TEXT, dtype TEXT, desk TEXT,
        items_text TEXT NOT NULL DEFAULT '', items TEXT NOT NULL DEFAULT '[]', subtotal REAL NOT NULL DEFAULT 0, fee REAL NOT NULL DEFAULT 0, total REAL NOT NULL DEFAULT 0,
        coupon TEXT, discount REAL NOT NULL DEFAULT 0, extra TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'nouvelle', note TEXT NOT NULL DEFAULT '');
      CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at);
      CREATE INDEX IF NOT EXISTS orders_phone ON orders(phone, created_at);
      CREATE TABLE IF NOT EXISTS customers (id INTEGER PRIMARY KEY, phone TEXT NOT NULL UNIQUE, name TEXT NOT NULL, wilaya TEXT, commune TEXT, pass_hash TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS customer_sessions (token_hash TEXT PRIMARY KEY, customer_id INTEGER NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS customer_fails (phone TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS customer_fails_k ON customer_fails(phone, at);
      CREATE TABLE IF NOT EXISTS admin_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS webhook_log (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, tracking TEXT, raw TEXT, result TEXT, payload TEXT);
      CREATE TABLE IF NOT EXISTS promo_codes (code TEXT PRIMARY KEY, phone TEXT NOT NULL, type TEXT NOT NULL, value REAL NOT NULL DEFAULT 0, min_order REAL NOT NULL DEFAULT 0, expires INTEGER NOT NULL, used_order TEXT, used_at INTEGER, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS staff (user TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', role TEXT NOT NULL, perms TEXT NOT NULL DEFAULT '[]', pass_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, totp TEXT, tstep INTEGER NOT NULL DEFAULT 0, rec TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, last_login INTEGER);
      CREATE TABLE IF NOT EXISTS audit_log (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, actor TEXT NOT NULL, role TEXT NOT NULL DEFAULT '', action TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '{}');
      CREATE INDEX IF NOT EXISTS audit_at ON audit_log(at);
      CREATE TABLE IF NOT EXISTS form_messages (id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL, page TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL DEFAULT '', fields TEXT NOT NULL DEFAULT '[]', ip_hash TEXT NOT NULL DEFAULT '', is_read INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS form_messages_at ON form_messages(created_at);
      CREATE TABLE IF NOT EXISTS rl (k TEXT NOT NULL, t INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS rl_k ON rl(k, t);
    ");
    $ocols = array_column($pdo->query('PRAGMA table_info(orders)')->fetchAll(), 'name');
    if (!in_array('customer_id', $ocols, true)) $pdo->exec('ALTER TABLE orders ADD COLUMN customer_id INTEGER');   // ربط الطلب بحساب زبون
    $pcols = array_column($pdo->query('PRAGMA table_info(promo_codes)')->fetchAll(), 'name');
    if (!in_array('kind', $pcols, true)) { $pdo->exec('ALTER TABLE promo_codes ADD COLUMN kind TEXT'); $pdo->exec('ALTER TABLE promo_codes ADD COLUMN product TEXT'); $pdo->exec('CREATE UNIQUE INDEX IF NOT EXISTS promo_kind_uq ON promo_codes(phone, kind) WHERE kind IS NOT NULL'); }   // هدايا الترحيب الشخصية
    if (!in_array('ip_hash', $ocols, true)) { $pdo->exec('ALTER TABLE orders ADD COLUMN ip_hash TEXT'); $pdo->exec('CREATE INDEX IF NOT EXISTS orders_ip ON orders(ip_hash, created_at)'); }   // بصمة IP مجزّأة
    if (!in_array('ship_raw', $ocols, true)) { $pdo->exec('ALTER TABLE orders ADD COLUMN ship_raw TEXT'); $pdo->exec('ALTER TABLE orders ADD COLUMN ship_at INTEGER'); }   // آخر حالة من شركة التوصيل لصفحة تتبّع الزبون
    return $pdo;
}
/* ── حسابات الزبائن: هاتف + كلمة سر؛ رمز جلسة عشوائي لا يُخزَّن منه إلا الـ sha256 ── */
function custPhone(string $x): string {
    $d = preg_replace('/\D/', '', $x);
    if (str_starts_with($d, '00213')) return '0' . substr($d, 5);
    if (str_starts_with($d, '213') && strlen($d) >= 12) return '0' . substr($d, 3);
    if (strlen($d) === 9 && in_array($d[0], ['5', '6', '7'], true)) return '0' . $d;
    return $d;
}
function custFromToken(string $t): ?int {
    if (!preg_match('/^[0-9a-f]{48}$/', $t)) return null;
    $st = db()->prepare('SELECT customer_id FROM customer_sessions WHERE token_hash = ? AND created_at > ?'); $st->execute([hash('sha256', $t), time() - 180 * 86400]);
    $v = $st->fetchColumn(); return $v === false ? null : (int)$v;
}
function custNewSession(int $cid): string {
    $t = bin2hex(random_bytes(24)); $d = db();
    $d->prepare('INSERT INTO customer_sessions (token_hash, customer_id, created_at) VALUES (?,?,?)')->execute([hash('sha256', $t), $cid, time()]);
    $d->prepare('DELETE FROM customer_sessions WHERE customer_id = ? AND created_at < ?')->execute([$cid, time() - 180 * 86400]);
    return $t;
}
function custProfile(int $cid): array {
    $st = db()->prepare('SELECT name, phone, wilaya, commune FROM customers WHERE id = ?'); $st->execute([$cid]); $r = $st->fetch() ?: [];
    return ['name' => $r['name'] ?? '', 'phone' => $r['phone'] ?? '', 'wilaya' => $r['wilaya'] ?? '', 'commune' => $r['commune'] ?? ''];
}
/* تحويل حالة ياليدين إلى حالتنا (نفس منطق admin.html): livree | echec | expediee | confirmee | null */
function ydMap(string $raw): ?string {
    $t = trim(strtr(mb_strtolower($raw), ['é' => 'e', 'è' => 'e', 'ê' => 'e', 'à' => 'a', 'â' => 'a', 'î' => 'i', 'ï' => 'i', 'ô' => 'o', 'ù' => 'u', 'û' => 'u', 'ç' => 'c']));
    if ($t === '') return null;
    if (preg_match('/^livre/', $t)) return 'livree';
    if (preg_match('/tentative.*(echou|echec)/', $t)) return null;
    if (preg_match('/echec livraison|^retour|retourne|echange.*(echou|echec)/', $t)) return 'echec';
    if (preg_match('/pas encore|pret a expedier|preparation|a verifier/', $t)) return 'confirmee';
    if (preg_match('/expedie|transfert|centre|localisation|vers wilaya|recu a wilaya|sorti en livraison|en attente du client|pret pour livreur|ramasse|en livraison/', $t)) return 'expediee';
    return null;
}
/* مرحلة رجوع الطرد (تطابق retPhase في yalidine-webhook وAdminWh.returnPhase): received = سُلِّم للبائع، ready = جاهز للسحب، transit = في طريق العودة */
function ydRetPhase(string $raw): string {
    $t = preg_replace('/\s+/', ' ', trim(strtr(mb_strtolower($raw), ['é' => 'e', 'è' => 'e', 'ê' => 'e', 'à' => 'a', 'â' => 'a', 'î' => 'i', 'ï' => 'i', 'ô' => 'o', 'ù' => 'u', 'û' => 'u', 'ç' => 'c'])));
    if ($t === '') return '';
    if (preg_match('/retourne\w*\s+(au|chez)\s+(le\s+)?(vendeur|expediteur|marchand|fournisseur)|retour\s+(recu|termine|livre|remis)|returned\s+to\s+(the\s+)?(sender|seller|vendor|merchant)/', $t)) return 'received';
    if (preg_match('/retour\s+a\s+retirer|retour.*(disponible|en attente de retrait|a recuperer)|return.*(ready|available)/', $t)) return 'ready';
    if (preg_match('/retour|retourn|return|echec livraison|echange.*(echou|echec)/', $t)) return 'transit';
    return '';
}
/* وسم 🔁مرحلة في ملاحظة الطلب (لا يتراجع): تقرؤه اللوحة لتعيد الطرد إلى المخزون حين يصل فعلاً */
function ydNoteWithPhase(string $note, string $ph): ?string {
    $rk = ['' => 0, 'transit' => 1, 'ready' => 2, 'received' => 3]; $cur = preg_match('/🔁(transit|ready|received)/u', $note, $m) ? $m[1] : '';
    if ($ph === '' || $rk[$ph] <= $rk[$cur]) return null;
    return trim(preg_replace('/\s+/u', ' ', trim(preg_replace('/🔁\w+\s*/u', '', $note))) . ' 🔁' . $ph);
}
/* ── حماية الطلبات (إعداداتها في admin_kv: guard / guard_secret) ── */
function kvSet(string $k, $v): void { db()->prepare('INSERT INTO admin_kv (k, v, updated) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated = excluded.updated')->execute([$k, json_encode($v, JSON_UNESCAPED_UNICODE), time()]); }
function kvGet(string $k) { $st = db()->prepare('SELECT v FROM admin_kv WHERE k = ?'); $st->execute([$k]); $v = $st->fetchColumn(); return $v === false ? null : json_decode((string)$v, true); }
function guardSecret(): string {
    $s = kvGet('guard_secret'); if (is_string($s) && $s !== '') return $s;
    $s = bin2hex(random_bytes(24)); db()->prepare('INSERT OR IGNORE INTO admin_kv (k, v, updated) VALUES (?,?,?)')->execute(['guard_secret', json_encode($s), time()]);
    $s2 = kvGet('guard_secret'); return is_string($s2) ? $s2 : $s;
}
function guardSig(string $t): string { return hash_hmac('sha256', $t, guardSecret()); }
function ipHash(): string { return substr(hash_hmac('sha256', clientIp(), guardSecret()), 0, 24); }
/* حدّ معدّل بسيط لكل مفتاح (IP+نوع العملية) */
function rateLimit(string $key, int $max, int $win): void {
    $d = db(); $now = time();
    $st = $d->prepare('SELECT COUNT(*) FROM rl WHERE k = ? AND t > ?'); $st->execute([$key, $now - $win]);
    if ((int)$st->fetchColumn() >= $max) out(429, ['error' => 'rate_limited']);
    $d->prepare('INSERT INTO rl (k, t) VALUES (?, ?)')->execute([$key, $now]);
    if (random_int(1, 200) === 1) {                                  // تنظيف دوري
        $d->prepare('DELETE FROM rl WHERE t < ?')->execute([$now - 7200]);
        $d->prepare('DELETE FROM presence WHERE seen_at < ?')->execute([$now - 86400]);
        $d->prepare('DELETE FROM visits WHERE created_at < ?')->execute([$now - 400 * 86400]);
    }
}
function clientIp(): string { return preg_replace('/[^0-9a-f:.]/i', '', $_SERVER['REMOTE_ADDR'] ?? 'x'); }
function cut(mixed $v, int $n): string { return mb_substr(trim((string)$v), 0, $n); }
function iso(int $t): string { return gmdate('Y-m-d\\TH:i:s\\Z', $t); }
/* ── حارس قاعدة البيانات: فحص فعلي بأن api/_data/store.db غير قابل للتنزيل عبر الويب ──
   Apache/LiteSpeed/IIS تحجبه ملفات .htaccess/web.config التي يكتبها النظام؛ Nginx لا يقرؤها فيلزم قاعدة في إعداد الخادم (nginx/sabyor-protect.conf + apply-nginx-protection.sh).
   النتيجة: 'exposed' (حمّلنا ملف SQLite فعلاً) | 'protected' (رُفض أو لم يُرجَع ملف قاعدة) | 'unknown' (تعذّر الفحص: لا يُعدّ آمناً). تُخزَّن في admin_kv.data_guard؛
   وعند 'exposed' يرفض form_submit حفظ رسائل جديدة (إغلاق آمن) حتى يُثبَت الإصلاح. لا يمسّ مسار الطلبات القائمة. */
function dataGuardEval(int $status, string $body): string {
    if (($status === 200 || $status === 206) && strncmp($body, "SQLite format 3\0", 16) === 0) return 'exposed';
    if (in_array($status, [200, 206, 401, 403, 404, 405, 410], true)) return 'protected';
    return 'unknown';
}
function dataGuardFetch(string $url, string $hostHdr = ''): array {
    $hdr = ['Range: bytes=0-15', 'Cache-Control: no-cache', 'Accept: */*'];
    if ($hostHdr !== '') $hdr[] = 'Host: ' . $hostHdr;
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => $hdr, CURLOPT_TIMEOUT => 3, CURLOPT_CONNECTTIMEOUT => 1, CURLOPT_FOLLOWLOCATION => false, CURLOPT_USERAGENT => 'data-guard/1', CURLOPT_RANGE => '0-15']);
        $body = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE); curl_close($ch);
        return [$code, is_string($body) ? $body : ''];
    }
    $ctx = stream_context_create(['http' => ['method' => 'GET', 'header' => implode("\r\n", $hdr), 'timeout' => 3, 'ignore_errors' => true, 'follow_location' => 0, 'user_agent' => 'data-guard/1']]);
    $body = @file_get_contents($url, false, $ctx, 0, 16); $code = 0;
    foreach (($http_response_header ?? []) as $h) if (preg_match('#^HTTP/\S+\s+(\d{3})#', $h, $m)) $code = (int)$m[1];
    return [$code, is_string($body) ? $body : ''];
}
function dataGuardProbe(): string {
    global $https;
    db();                                   // يضمن وجود store.db قبل الفحص
    $host = strtolower((string)($_SERVER['HTTP_HOST'] ?? '')); if (!preg_match('/^[a-z0-9.\-]+(:[0-9]{1,5})?$/', $host)) return 'unknown';
    $base = rtrim(str_replace('\\', '/', dirname(dirname((string)($_SERVER['SCRIPT_NAME'] ?? '/api/index.php')))), '/'); if ($base === '.' || $base === '/') $base = '';
    $path = $base . '/api/_data/store.db';
    [$c, $b] = dataGuardFetch(($https ? 'https' : 'http') . '://' . $host . $path);
    $r = dataGuardEval($c, $b);
    if ($r === 'unknown') {                  // العودة للحلقة المحلية (مضيف لا يصل لنفسه عبر اسمه العام)
        $port = !$https ? (int)($_SERVER['SERVER_PORT'] ?? 80) : 80; [$c2, $b2] = dataGuardFetch('http://127.0.0.1:' . $port . $path, $host);
        $r2 = dataGuardEval($c2, $b2); if ($r2 !== 'unknown') $r = $r2;
    }
    return $r;
}
function dataGuardServer(): string {
    $s = strtolower((string)($_SERVER['SERVER_SOFTWARE'] ?? ''));
    return str_contains($s, 'litespeed') ? 'litespeed' : (str_contains($s, 'apache') ? 'apache' : (str_contains($s, 'nginx') ? 'nginx' : (str_contains($s, 'microsoft-iis') ? 'iis' : 'other')));
}
/* دمج نتيجة فحص جديدة مع السابقة: «exposed» لا يُخفَّض إلى «unknown» (فشل الفحص لا يُثبت الإصلاح) — يُخفَّض إلى «protected» فقط بفحص ناجح فعلاً. */
function dataGuardMerge($prev, string $new): string {
    return (is_array($prev) && ($prev['state'] ?? '') === 'exposed' && $new === 'unknown') ? 'exposed' : $new;
}
function dataGuardCheck(bool $force = false, int $ttl = 3600): array {
    $c = kvGet('data_guard');
    if (!$force && is_array($c) && isset($c['state'], $c['at']) && time() - (int)$c['at'] < $ttl) return $c;
    $n = ['state' => dataGuardMerge($c, dataGuardProbe()), 'at' => time(), 'by' => 'server']; kvSet('data_guard', $n); return $n;
}
const DATA_GUARD_RESUME_SECS = 120;      // أقصى تأخير لاستئناف استقبال الرسائل تلقائياً بعد إصلاح الخادم (بلا تدخل المدير)
const DATA_GUARD_RULE = "location ^~ /api/_data/ { deny all; return 404; }\nlocation ^~ /api/shipping/data/ { deny all; return 404; }\nlocation ~* ^/api/(.*/)?(config\\.php|update-config\\.php|update-key\\.pem)$ { deny all; return 404; }\nlocation ~* ^/api/.*\\.(db|sqlite|sqlite3|db-wal|db-shm|json|bak|key|pem|lock|log)$ { deny all; return 404; }";
/* إشعار بريدي عند وصول رسالة نموذج (v: form_notify في admin_kv = {on, email}). يستعمل mail() المتاح في الاستضافات العادية، ولا يُفشل الإرسال إن تعذّر البريد. الحدّ: 20 بريداً/ساعة للموقع كله. */
function mailHeaderSafe(string $v): string { return trim(preg_replace('/[\r\n]+/', ' ', $v)); }
function notifyMailSend(string $to, string $subject, string $body): bool {
    $to = mailHeaderSafe($to); if (!filter_var($to, FILTER_VALIDATE_EMAIL)) return false;
    $host = preg_replace('/[^a-z0-9.\-]/', '', strtolower(explode(':', (string)($_SERVER['HTTP_HOST'] ?? 'localhost'))[0])) ?: 'localhost';
    $hdr = "MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\nFrom: noreply@" . $host . "\r\nX-Auto-Response-Suppress: All";
    return @mail($to, '=?UTF-8?B?' . base64_encode(mailHeaderSafe($subject)) . '?=', $body, $hdr);
}
function notifyFormMessage(string $subject, string $page, array $rows): void {
    $c = kvGet('form_notify'); if (!is_array($c) || empty($c['on']) || !filter_var($c['email'] ?? '', FILTER_VALIDATE_EMAIL)) return;
    $d = db(); $st = $d->prepare("SELECT COUNT(*) FROM rl WHERE k = 'fmail' AND t > ?"); $st->execute([time() - 3600]);
    if ((int)$st->fetchColumn() >= 20) return;
    $d->prepare("INSERT INTO rl (k, t) VALUES ('fmail', ?)")->execute([time()]);
    $lines = []; $tot = 0;
    foreach ($rows as $r) { $v = mb_substr((string)$r['v'], 0, 500); $tot += mb_strlen($v); if ($tot > 4000) break; $lines[] = $r['l'] . ': ' . $v; }
    $fr = ($c['lang'] ?? '') === 'fr'; $sj = $subject !== '' ? ' — ' . mb_substr($subject, 0, 80) : '';
    if ($fr) notifyMailSend($c['email'], 'Nouveau message depuis votre site' . $sj, "Vous avez reçu un nouveau message depuis le formulaire de contact :\n\n" . implode("\n", $lines) . "\n\nPage : " . mb_substr($page, 0, 300) . "\n\nRetrouvez-le dans votre tableau de bord, section « Messages ».");
    else notifyMailSend($c['email'], 'رسالة جديدة من موقعك' . $sj, "وصلتك رسالة جديدة من نموذج الاتصال:\n\n" . implode("\n", $lines) . "\n\nالصفحة: " . mb_substr($page, 0, 300) . "\n\nتجدها في لوحة التحكم، قسم «الرسائل».");
}
function normQ(string $q): string { $q = mb_strtolower($q); $q = preg_replace('/[^a-z0-9\x{0621}-\x{064A}\x{066E}-\x{06D3}\x{0660}-\x{0669}]+/u', ' ', $q); return trim((string)$q); }

/* ══════════ الأدوار والمصادقة الثنائية (TOTP) وسجلّ النشاط (v1.89.155) ══════════
   المالك = كلمة مرور المدير؛ الموظف = حساب في جدول staff بصلاحيات نصية (تُفرض في المسارات أدناه).
   TOTP حسب RFC 6238 (HMAC-SHA1، 6 أرقام، 30 ثانية، نافذة ±1) مع منع إعادة استعمال الرمز، ورموز طوارئ تُخزَّن مجزّأة. */
const STAFF_PERMS = ['orders', 'orders.write', 'orders.edit', 'orders.create', 'orders.delete', 'callcenter', 'analytics', 'customers', 'finance', 'ship', 'products', 'marketing', 'site', 'pack'];
const STAFF_ROLES = ['manager', 'agent', 'support', 'accountant', 'warehouse'];
const STAFF_PRESETS = [
    'manager' => ['orders', 'orders.write', 'orders.edit', 'orders.create', 'orders.delete', 'callcenter', 'analytics', 'customers'],
    'agent' => ['orders', 'orders.write', 'callcenter'],
    'support' => ['orders', 'orders.write', 'orders.edit', 'callcenter', 'customers'],
    'accountant' => ['orders', 'analytics', 'finance', 'customers'],
    'warehouse' => ['pack'],
];
function b32enc(string $bin): string {
    $a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; $bits = ''; $o = '';
    foreach (str_split($bin) as $c) $bits .= str_pad(decbin(ord($c)), 8, '0', STR_PAD_LEFT);
    foreach (str_split($bits, 5) as $ch) $o .= $a[bindec(str_pad($ch, 5, '0'))];
    return $o;
}
function b32dec(string $s): string {
    $a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; $s = strtoupper(preg_replace('/[^A-Za-z2-7]/', '', $s)); $bits = ''; $o = '';
    foreach (str_split($s) as $c) $bits .= str_pad(decbin(strpos($a, $c)), 5, '0', STR_PAD_LEFT);
    foreach (str_split($bits, 8) as $b) if (strlen($b) === 8) $o .= chr(bindec($b));
    return $o;
}
function totp_code(string $secretB32, int $step, int $digits = 6): string {
    $h = hash_hmac('sha1', pack('N*', 0, $step), b32dec($secretB32), true); $o = ord($h[19]) & 15;
    $v = ((ord($h[$o]) & 0x7f) << 24) | (ord($h[$o + 1]) << 16) | (ord($h[$o + 2]) << 8) | ord($h[$o + 3]);
    return str_pad((string)($v % (10 ** $digits)), $digits, '0', STR_PAD_LEFT);
}
/** الخطوة المطابقة للرمز (أو null). نافذة ±1 خطوة لتفاوت الساعة. */
function totp_match(string $secretB32, string $code, ?int $now = null, int $window = 1): ?int {
    $code = preg_replace('/\s+/', '', $code); if (!preg_match('/^\d{6}$/', $code)) return null;
    $cur = intdiv($now ?? time(), 30);
    for ($d = -$window; $d <= $window; $d++) if (hash_equals(totp_code($secretB32, $cur + $d), $code)) return $cur + $d;
    return null;
}
function rec_codes(): array { $o = []; for ($i = 0; $i < 8; $i++) { $r = strtolower(b32enc(random_bytes(6))); $o[] = substr($r, 0, 5) . '-' . substr($r, 5, 5); } return $o; }
function rec_norm(string $c): string { return strtolower(preg_replace('/[^a-z0-9]/i', '', $c)); }
function rec_hash(string $c): string { return hash('sha256', rec_norm($c)); }
/** يتحقق من رمز التطبيق أو رمز طوارئ لحساب. $acct: ['secret','tstep','rec'] ← يعيد null أو حساباً محدَّثاً (خطوة جديدة / رمز طوارئ مستهلك) */
function mfa_check(array $acct, string $code): ?array {
    $st = totp_match((string)$acct['secret'], $code);
    if ($st !== null && $st > (int)($acct['tstep'] ?? 0)) { $acct['tstep'] = $st; return $acct; }
    if ($st === null && preg_match('/^[a-z0-9]{5}-?[a-z0-9]{5}$/i', trim($code))) {
        $h = rec_hash($code); $rec = (array)($acct['rec'] ?? []); $i = array_search($h, $rec, true);
        if ($i !== false) { array_splice($rec, (int)$i, 1); $acct['rec'] = $rec; return $acct; }
    }
    return null;
}
function ownerMfa(): ?array { $v = kvGet('owner_mfa'); return is_array($v) && !empty($v['secret']) ? $v : null; }
function staffGet(string $u): ?array { $st = db()->prepare('SELECT * FROM staff WHERE user = ?'); $st->execute([$u]); $r = $st->fetch(); return $r ?: null; }
function actorName(): string { global $isAdmin; return $isAdmin ? 'owner' : (string)($_SESSION['staff'] ?? ''); }
function actorRole(): string { global $isAdmin, $staffRow; return $isAdmin ? 'owner' : (string)($staffRow['role'] ?? ''); }
function auditAs(string $actor, string $role, string $action, string $ref = '', array $detail = []): void {
    try { db()->prepare('INSERT INTO audit_log (at, actor, role, action, ref, detail) VALUES (?,?,?,?,?,?)')->execute([time(), $actor, $role, $action, mb_substr($ref, 0, 80), json_encode($detail ?: new stdClass, JSON_UNESCAPED_UNICODE)]); } catch (Throwable $e) {}
}
function audit(string $action, string $ref = '', array $detail = []): void { auditAs(actorName(), actorRole(), $action, $ref, $detail); }
function can(string $p): bool { global $isAdmin, $staffPerms; return $isAdmin || in_array($p, $staffPerms, true); }
function needPerm(string $p): void { global $staffRow; if (!can($p)) out($staffRow ? 403 : 401, ['error' => $staffRow ? 'forbidden' : 'unauthorized']); }
function needOwner(): void { global $isAdmin, $staffRow; if (!$isAdmin) out($staffRow ? 403 : 401, ['error' => $staffRow ? 'forbidden' : 'unauthorized']); }
function callMarks(string $n): string { return (preg_match('/📞\d+/u', $n, $m) ? $m[0] : '') . (str_contains($n, '⏰') ? '⏰' : '') . (str_contains($n, '📵') ? '📵' : '') . (str_contains($n, '📅') ? '📅' : '') . (str_contains($n, '🏠') ? '🏠' : ''); }
function cleanStaffPerms($p, string $role): array {
    $arr = is_array($p) ? array_values(array_filter(array_map('strval', $p), fn($x) => in_array($x, STAFF_PERMS, true))) : (STAFF_PRESETS[$role] ?? []);
    if (array_intersect($arr, ['orders.write', 'orders.edit', 'orders.create', 'orders.delete', 'callcenter'])) $arr[] = 'orders';
    return array_values(array_unique($arr));
}
if (!$isAdmin && !empty($_SESSION['staff'])) {                       // تحميل الموظف (يُعطَّل الحساب الموقوف فوراً)
    $staffRow = staffGet((string)$_SESSION['staff']);
    if (!$staffRow || !(int)$staffRow['active']) { unset($_SESSION['staff']); $staffRow = null; }
    else $staffPerms = json_decode((string)$staffRow['perms'], true) ?: [];
}

/* قائمة بيضاء لمسارات الكتابة — لا شيء خارجها */
function allowedPath(string $p): bool {
    if ($p === '' || strlen($p) > 200 || strpbrk($p, "\0\\") !== false || str_contains($p, '..') || $p[0] === '/') return false;
    if (in_array($p, ['assets/js/data.js', 'assets/js/wilayas.js', 'index.html', 'shop.html', 'account.html', 'cart.html'], true)) return true;      // shop/account تُولَّدان من الرئيسية المحفوظة (admin-shoppages.js) بعد تثبيت قالب
    if (preg_match('#^assets/data/[a-z0-9_-]+\.json$#i', $p)) return true;
    if (preg_match('#^p/[a-z0-9][a-z0-9-]{0,80}/index(\.[a-z0-9]+)?\.html$#', $p)) return true;
    if (preg_match('#^lp/[a-z0-9][a-z0-9-]{0,60}(/[a-z]{2,3})?/index\.html$#', $p)) return true;            // صفحات الهبوط (منشئ الصفحات)
    if (preg_match('#^assets/pages/([a-z0-9][a-z0-9-]{0,60}|index)\.json$#', $p)) return true;
    if (preg_match('#^assets/pages/_conv/(home|p-[a-z0-9][a-z0-9-]{0,80}|st-[a-z0-9][a-z0-9-]{0,60}(_[a-z]{2,3})?)(\.orig\.html|\.json)$#', $p)) return true;      // نسخة الأصل ومصدر التحرير للصفحات المحوَّلة في المطوّر (الرئيسية/المنتج): بدونها يفشل «حفظ مباشر» بعد تثبيت قالب على الرئيسية
    if (preg_match('#^assets/img/[a-z0-9_-]+(/[a-z0-9_ ()-]+)*/[a-zA-Z0-9_ ()-]+\.(webp|png|jpe?g|gif)$#', $p)) return true;
    return false;
}
/* حماية مجلد القاعدة على أكثر من خادم (لجنة الخبراء v1.89.133): Apache (.htaccess) + IIS (web.config) + ملف index فارغ؛ على Nginx يلزم منع المسار /api/_data/ في إعداد الخادم (انظر HANDOVER.md) */
function ensureData(string $d): void {
    if (!is_dir($d)) @mkdir($d, 0750, true);
    if (!is_file("$d/.htaccess")) @file_put_contents("$d/.htaccess", "Require all denied\n<IfModule !mod_authz_core.c>\nOrder allow,deny\nDeny from all\n</IfModule>\n");
    if (!is_file("$d/web.config")) @file_put_contents("$d/web.config", "<?xml version=\"1.0\"?><configuration><system.webServer><authorization><deny users=\"*\" /></authorization></system.webServer></configuration>\n");
    if (!is_file("$d/index.html")) @file_put_contents("$d/index.html", "");
}

/* ══════════ التحديث عن بُعد من قناة موقَّعة (GitHub) ══════════
   الأمان: لا يُقبل إلا بيان (manifest) موقَّع بمفتاح البائع الخاص (ECDSA P-256)، وحزمة يطابق sha256 فيه،
   ولا يُكتب إلا ملفات القائمة البيضاء أدناه، وبنسخة احتياطية قبل الاستبدال. */
const UPD_PLACEHOLDER_NAME = 'اسم متجرك';
const UPD_PLACEHOLDER_WA = '213000000000';
function updAllowed(string $p): bool {
    if ($p === '' || strlen($p) > 120 || str_contains($p, '..') || $p[0] === '/' || strpbrk($p, "\\\0") !== false) return false;
    if (in_array($p, ['admin.html', 'order-embed.html', 'api/index.php', 'p/_template/index.html', 'manifest-admin.webmanifest'], true)) return true;
    /* ملفات اللوحة المشتركة فقط (مرآة shared-files.json): أنواع محددة داخل مجلدات الأصول؛ ما سواها (بيانات الموقع، الإعدادات، api/_data، .github) مرفوض */
    if (preg_match('#^assets/js/(vendor/[A-Za-z0-9._-]+\.(js|txt)|[A-Za-z0-9._-]+\.js)$#', $p)) return true;
    if (preg_match('#^assets/css/[A-Za-z0-9._-]+\.css$#', $p)) return true;
    if (preg_match('#^assets/(img|fonts)/[A-Za-z0-9._/-]+\.(webp|jpe?g|png|svg|woff2?|txt|md)$#', $p)) return true;
    if (preg_match('#^assets/pages/templates/[A-Za-z0-9._/-]+\.(json|css|jpe?g|webp)$#', $p)) return true;
    if (preg_match('#^assets/tools/[A-Za-z0-9._-]+\.html$#', $p)) return true;
    return in_array($p, ['assets/downloads/product-grabber.zip', 'assets/data/ctl-help.json', 'assets/data/speed-recipes.json', 'assets/data/admin-help.json', 'assets/data/admin-help.fr.json', 'assets/data/i18n-fr.json', 'assets/data/site-i18n-fr.json', 'assets/data/voice-lexicon.json', 'assets/data/stickers.json', 'assets/data/tool-titles.json', 'assets/data/tools-catalog.json'], true);
}
function updConfig(): ?array {
    $f = __DIR__ . '/update-config.php'; $k = __DIR__ . '/update-key.pem';
    if (!is_file($f) || !is_file($k)) return null;
    $c = require $f;
    if (!is_array($c) || empty($c['channel'])) return null;
    $c['key'] = (string)file_get_contents($k);
    return $c;
}
function updSecureUrl(string $u): bool {
    $h = parse_url($u, PHP_URL_HOST); $sc = parse_url($u, PHP_URL_SCHEME);
    if (!$h) return false;
    return $sc === 'https' || (in_array($h, ['127.0.0.1', 'localhost'], true) && $sc === 'http');   // http محلي للاختبار فقط
}
function updHttpGet(string $url, int $maxBytes = 25 * 1048576): string {
    if (!updSecureUrl($url)) throw new RuntimeException('insecure_url');
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 3, CURLOPT_TIMEOUT => 40, CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_MAXFILESIZE => $maxBytes, CURLOPT_USERAGENT => 'store-updater', CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS | CURLPROTO_HTTP, CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS]);
        $b = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE); curl_close($ch);
        if ($b === false || $code !== 200) throw new RuntimeException('download_failed');
    } else {
        $b = @file_get_contents($url, false, stream_context_create(['http' => ['timeout' => 40, 'user_agent' => 'store-updater', 'follow_location' => 1], 'ssl' => ['verify_peer' => true, 'verify_peer_name' => true]]));
        if ($b === false) throw new RuntimeException('download_failed');
    }
    if (strlen($b) > $maxBytes) throw new RuntimeException('too_large');
    return $b;
}
function updRawToDer(string $raw): ?string {        // WebCrypto يُعطي r||s (64 بايت)؛ OpenSSL يريد DER
    if (strlen($raw) !== 64) return null;
    $int = function (string $x): string { $x = ltrim($x, "\0"); if ($x === '') $x = "\0"; if (ord($x[0]) & 0x80) $x = "\0" . $x; return "\x02" . chr(strlen($x)) . $x; };
    $body = $int(substr($raw, 0, 32)) . $int(substr($raw, 32));
    return "\x30" . chr(strlen($body)) . $body;
}
/** يجلب latest.json، يتحقق من التوقيع، ويُرجع البيان (manifest) كمصفوفة */
function updFetchManifest(array $c): array {
    $j = json_decode(updHttpGet(rtrim($c['channel'], '/') . '/latest.json', 1048576), true);
    if (!is_array($j) || !isset($j['manifest'], $j['sig']) || !is_string($j['manifest']) || !is_string($j['sig'])) throw new RuntimeException('bad_latest');
    $der = updRawToDer((string)base64_decode($j['sig'], true));
    $pub = openssl_pkey_get_public($c['key']);
    if (!$der || !$pub || openssl_verify($j['manifest'], $der, $pub, OPENSSL_ALGO_SHA256) !== 1) throw new RuntimeException('bad_signature');
    $m = json_decode($j['manifest'], true);
    if (!is_array($m) || !preg_match('/^\d+\.\d+\.\d+$/', (string)($m['version'] ?? '')) || !preg_match('/^[a-f0-9]{64}$/', (string)($m['sha256'] ?? ''))
        || !preg_match('#^[0-9.]+/update\.zip$#', (string)($m['url'] ?? '')) || (int)($m['size'] ?? 0) < 100) throw new RuntimeException('bad_manifest');
    return $m;
}
function updCurrentVersion(string $root): string { $v = json_decode((string)@file_get_contents("$root/version.json"), true)['version'] ?? '0.0.0'; return preg_match('/^\d+\.\d+\.\d+$/', (string)$v) ? $v : '0.0.0'; }
function updSiteIdentity(string $root): array {
    $cfg = (string)@file_get_contents("$root/assets/js/config.js");
    $name = preg_match('/name:\s*("(?:[^"\\\\]|\\\\.)*")/u', $cfg, $m) ? json_decode($m[1]) : null;
    $wa = preg_match('/waNumber:\s*"(\d{6,15})"/', $cfg, $m2) ? $m2[1] : null;
    return [$name, $wa];
}
function updSyntaxOk(string $php): bool { try { token_get_all($php, TOKEN_PARSE); return true; } catch (ParseError $e) { return false; } }
function updReplaceFile(string $full, string $data): void {
    @mkdir(dirname($full), 0755, true);
    $tmp = $full . '.upd' . bin2hex(random_bytes(3));
    if (file_put_contents($tmp, $data, LOCK_EX) === false || !rename($tmp, $full)) { @unlink($tmp); throw new RuntimeException('write_failed'); }
}

function isImagePath(string $p): bool { return (bool)preg_match('#\.(webp|png|jpe?g|gif)$#i', $p); }

switch ($route) {
    case 'login':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        ensureData($dataDir);
        $ip = preg_replace('/[^0-9a-f:.]/i', '', $_SERVER['REMOTE_ADDR'] ?? 'x');
        $f = "$dataDir/rl_" . md5($ip) . '.json';
        $st = is_file($f) ? (json_decode((string)file_get_contents($f), true) ?: []) : [];
        $st = array_values(array_filter($st, fn($t) => $t > time() - 600));
        if (count($st) >= 5) out(429, ['error' => 'too_many_attempts']);
        $lb = body(); $pw = (string)($lb['password'] ?? ''); $luser = strtolower(cut($lb['user'] ?? '', 40)); $lcode = trim((string)($lb['code'] ?? ''));
        $failLogin = function () use (&$st, $f): never { $st[] = time(); file_put_contents($f, json_encode($st)); usleep(400000); out(401, ['error' => 'invalid_credentials']); };
        $srow = null; $acct = null;
        if ($luser === '') {                                           // المالك: كلمة مرور المدير فقط
            if (!password_verify($pw, (string)$cfg['admin_hash'])) $failLogin();
            $om = ownerMfa(); if ($om) $acct = ['secret' => $om['secret'], 'tstep' => (int)($om['tstep'] ?? 0), 'rec' => $om['rec'] ?? []];
        } else {                                                       // موظف: اسم مستخدم + كلمة مرور
            $srow = preg_match('/^[a-z0-9._@-]{3,64}$/', $luser) ? staffGet($luser) : null;
            $hash = $srow ? (string)$srow['pass_hash'] : (string)$cfg['admin_hash'];                // مقارنة وهمية لتساوي الزمن
            if (!password_verify($pw, $hash) || !$srow || !(int)$srow['active']) $failLogin();
            if ($srow['totp']) $acct = ['secret' => $srow['totp'], 'tstep' => (int)$srow['tstep'], 'rec' => json_decode((string)$srow['rec'], true) ?: []];
        }
        if ($acct) {
            if ($lcode === '') out(401, ['error' => 'otp_required']);               // كلمة المرور صحيحة؛ يلزم الرمز (لا يُحتسب فشلاً)
            $upd = mfa_check($acct, $lcode);
            if (!$upd) { $st[] = time(); file_put_contents($f, json_encode($st)); usleep(400000); auditAs($luser === '' ? 'owner' : $luser, $luser === '' ? 'owner' : (string)$srow['role'], 'mfa.verify_fail'); out(401, ['error' => 'otp_required']); }
            if ($luser === '') kvSet('owner_mfa', ['secret' => $upd['secret'], 'tstep' => $upd['tstep'], 'rec' => $upd['rec']]);
            else db()->prepare('UPDATE staff SET tstep = ?, rec = ? WHERE user = ?')->execute([$upd['tstep'], json_encode(array_values($upd['rec'])), $luser]);
        }
        @unlink($f);
        session_regenerate_id(true);
        if ($luser === '') { $_SESSION['admin'] = true; unset($_SESSION['staff']); $isAdmin = true; }
        else { $_SESSION['staff'] = $luser; unset($_SESSION['admin']); $staffRow = $srow; $staffPerms = json_decode((string)$srow['perms'], true) ?: []; db()->prepare('UPDATE staff SET last_login = ? WHERE user = ?')->execute([time(), $luser]); }
        audit('login');
        out(200, ['ok' => true]);

    case 'logout':
        if ($isAdmin || $staffRow) audit('logout');
        $_SESSION = []; session_destroy();
        out(200, ['ok' => true]);

    case 'me':
        if ($isAdmin) out(200, ['admin' => true, 'role' => 'owner', 'perms' => ['*'], 'mfa' => ownerMfa() !== null]);
        if ($staffRow) out(200, ['admin' => false, 'role' => $staffRow['role'], 'perms' => $staffPerms, 'name' => $staffRow['name'], 'user' => $staffRow['user'], 'mfa' => !empty($staffRow['totp'])]);
        out(200, ['admin' => false]);

    /* المصادقة الثنائية لصاحب الجلسة (مالك أو موظف): status | setup | enable {code} | disable {code} */
    case 'mfa':
        if (!$isAdmin && !$staffRow) out(401, ['error' => 'unauthorized']);
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $mb = body(); $ma = (string)($mb['action'] ?? '');
        $cur = $isAdmin ? ownerMfa() : ($staffRow['totp'] ? ['secret' => $staffRow['totp'], 'tstep' => (int)$staffRow['tstep'], 'rec' => json_decode((string)$staffRow['rec'], true) ?: []] : null);
        if ($ma === 'status') out(200, ['ok' => true, 'enabled' => $cur !== null, 'recovery_left' => $cur ? count($cur['rec'] ?? []) : 0]);
        if ($ma === 'setup') {
            if ($cur) out(409, ['error' => 'already_enabled']);
            $secret = b32enc(random_bytes(20)); $_SESSION['mfa_pending'] = $secret;
            $label = rawurlencode('Alyssum:' . ($isAdmin ? 'owner' : $staffRow['user']));
            out(200, ['ok' => true, 'secret' => $secret, 'uri' => 'otpauth://totp/' . $label . '?secret=' . $secret . '&issuer=Alyssum&algorithm=SHA1&digits=6&period=30']);
        }
        if ($ma === 'enable') {
            $secret = (string)($_SESSION['mfa_pending'] ?? ''); if ($secret === '') out(400, ['error' => 'no_setup']);
            rateLimit('mfa' . clientIp(), 10, 600);
            $stp = totp_match($secret, (string)($mb['code'] ?? '')); if ($stp === null) out(422, ['error' => 'bad_code']);
            $codes = rec_codes(); $hashes = array_map('rec_hash', $codes);
            if ($isAdmin) kvSet('owner_mfa', ['secret' => $secret, 'tstep' => $stp, 'rec' => $hashes]);
            else db()->prepare('UPDATE staff SET totp = ?, tstep = ?, rec = ? WHERE user = ?')->execute([$secret, $stp, json_encode($hashes), $staffRow['user']]);
            unset($_SESSION['mfa_pending']); audit('mfa.enroll');
            out(200, ['ok' => true, 'recovery' => $codes]);
        }
        if ($ma === 'disable') {
            if (!$cur) out(200, ['ok' => true]);
            rateLimit('mfa' . clientIp(), 10, 600);
            if (!mfa_check($cur, (string)($mb['code'] ?? ''))) out(422, ['error' => 'bad_code']);
            if ($isAdmin) db()->prepare('DELETE FROM admin_kv WHERE k = ?')->execute(['owner_mfa']);
            else db()->prepare("UPDATE staff SET totp = NULL, tstep = 0, rec = '[]' WHERE user = ?")->execute([$staffRow['user']]);
            audit('mfa.disable'); out(200, ['ok' => true]);
        }
        out(400, ['error' => 'unknown_action']);

    /* فريق العمل (للمالك): list | create | update | password | reset_mfa | delete | audit | stats(days) — والموظف يرى إحصاءه فقط */
    case 'team':
        if (!$isAdmin && !$staffRow) out(401, ['error' => 'unauthorized']);
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $tb = body(); $ta = (string)($tb['action'] ?? '');
        if ($ta === 'stats') {
            $days = max(1, min(90, (int)($tb['days'] ?? 7)));
            $st = db()->prepare("SELECT actor, role, action, detail, at FROM audit_log WHERE at > ? AND action IN ('order.status','order.call','order.edit','order.create','order.delete','login')" . ($isAdmin ? '' : ' AND actor = ?') . ' ORDER BY at DESC LIMIT 20000');
            $st->execute($isAdmin ? [time() - $days * 86400] : [time() - $days * 86400, actorName()]);
            $agg = [];
            foreach ($st->fetchAll() as $r) { $to = (string)((json_decode($r['detail'], true) ?: [])['to'] ?? ''); $keepTo = in_array($r['action'], ['order.status', 'order.call'], true); $k = $r['actor'] . '|' . $r['action'] . '|' . ($keepTo ? $to : ''); if (!isset($agg[$k])) $agg[$k] = ['actor' => $r['actor'], 'role' => $r['role'], 'action' => $r['action'], 'to_status' => $keepTo ? $to : '', 'n' => 0, 'last_at' => iso((int)$r['at'])]; $agg[$k]['n']++; }
            out(200, ['ok' => true, 'rows' => array_values($agg)]);
        }
        if ($ta === 'perf') {
            /* أداء الاتصال: زمن أول استجابة لكل طلب (ينسب لصاحب أول نتيجة اتصال/حالة)، حصيلة اليوم، أسباب الإلغاء، والهدف اليومي */
            $days = max(1, min(90, (int)($tb['days'] ?? 7))); $since = time() - $days * 86400; $me = actorName();
            $g = db()->prepare("SELECT v FROM admin_kv WHERE k = 'callgoal'"); $g->execute(); $gv = $g->fetchColumn(); $goal = $gv === false ? new stdClass : (json_decode((string)$gv, true) ?: new stdClass);
            $first = []; $st = db()->prepare("SELECT actor, ref, at FROM audit_log WHERE action IN ('order.call','order.status') AND at > ? AND role <> '' ORDER BY at ASC LIMIT 50000"); $st->execute([$since]);
            foreach ($st->fetchAll() as $r) if (!isset($first[$r['ref']])) $first[$r['ref']] = [$r['actor'], (int)$r['at']];
            $per = [];
            if ($first) {
                $co = db()->prepare('SELECT created_at FROM orders WHERE id = ?');
                foreach ($first as $ref => [$act, $at]) {
                    if (!$isAdmin && $act !== $me) continue;
                    $co->execute([$ref]); $ca = $co->fetchColumn(); if ($ca === false) continue; $m = ($at - (int)$ca) / 60; if ($m < 0 || $m >= 10080) continue;
                    $per[$act][] = $m;
                }
            }
            $rows = [];
            foreach ($per as $act => $ms) { sort($ms); $n = count($ms); $med = $n % 2 ? $ms[intdiv($n, 2)] : ($ms[$n / 2 - 1] + $ms[$n / 2]) / 2; $rows[] = ['actor' => $act, 'orders' => $n, 'avg_min' => round(array_sum($ms) / $n, 1), 'med_min' => round($med, 1), 'fast_pct' => (int)round(100 * count(array_filter($ms, fn($x) => $x <= 15)) / $n)]; }
            $t0 = (new DateTime('today', new DateTimeZone('Africa/Algiers')))->getTimestamp(); $today = []; $reasons = [];
            $st = db()->prepare("SELECT actor, detail, at FROM audit_log WHERE action = 'order.status' AND at > ?" . ($isAdmin ? '' : ' AND actor = ?')); $st->execute($isAdmin ? [min($since, $t0)] : [min($since, $t0), $me]);
            foreach ($st->fetchAll() as $r) {
                $d = json_decode($r['detail'], true) ?: []; $to = (string)($d['to'] ?? '');
                if ((int)$r['at'] >= $t0) { if (!isset($today[$r['actor']])) $today[$r['actor']] = ['actor' => $r['actor'], 'conf' => 0, 'canc' => 0]; if ($to === 'confirmee') $today[$r['actor']]['conf']++; elseif ($to === 'annulee') $today[$r['actor']]['canc']++; }
                if ((int)$r['at'] > $since && $to === 'annulee' && !empty($d['reason'])) { $k = $r['actor'] . '|' . $d['reason']; if (!isset($reasons[$k])) $reasons[$k] = ['actor' => $r['actor'], 'reason' => (string)$d['reason'], 'n' => 0]; $reasons[$k]['n']++; }
            }
            out(200, ['ok' => true, 'goal' => $goal, 'rows' => $rows, 'today' => array_values($today), 'reasons' => array_values($reasons)]);
        }
        needOwner();
        $tu = strtolower(cut($tb['email'] ?? ($tb['user'] ?? ''), 64));
        if ($ta === 'list') {
            $rows = db()->query('SELECT user, name, role, perms, active, totp, created_at, last_login FROM staff ORDER BY created_at')->fetchAll();
            out(200, ['ok' => true, 'presets' => STAFF_PRESETS, 'perms' => STAFF_PERMS, 'staff' => array_map(fn($r) => ['email' => $r['user'], 'name' => $r['name'], 'role' => $r['role'], 'perms' => json_decode($r['perms'], true) ?: [], 'active' => (bool)$r['active'], 'mfa' => !empty($r['totp']), 'user' => true, 'last_sign_in' => $r['last_login'] ? iso((int)$r['last_login']) : null], $rows)]);
        }
        if ($ta === 'audit') {
            $rows = db()->query('SELECT at, actor, role, action, ref, detail FROM audit_log ORDER BY id DESC LIMIT 80')->fetchAll();
            out(200, ['ok' => true, 'rows' => array_map(fn($r) => ['at' => iso((int)$r['at']), 'actor' => $r['actor'], 'role' => $r['role'], 'action' => $r['action'], 'ref' => $r['ref'], 'detail' => json_decode($r['detail'], true) ?: new stdClass], $rows)]);
        }
        if (!preg_match('/^[a-z0-9._@-]{3,64}$/', $tu) || $tu === 'owner') out(422, ['error' => 'invalid_email', 'detail' => 'اسم مستخدم غير صالح']);
        if ($ta === 'create') {
            $role = (string)($tb['role'] ?? 'agent'); if (!in_array($role, STAFF_ROLES, true)) out(422, ['error' => 'invalid_role']);
            $pw = (string)($tb['password'] ?? ''); if (mb_strlen($pw) < 10) out(422, ['error' => 'weak_password', 'detail' => '10 أحرف على الأقل']);
            if (staffGet($tu)) out(409, ['error' => 'exists', 'detail' => 'الحساب موجود']);
            $perms = cleanStaffPerms($tb['perms'] ?? null, $role);
            db()->prepare('INSERT INTO staff (user, name, role, perms, pass_hash, created_at) VALUES (?,?,?,?,?,?)')->execute([$tu, cut($tb['name'] ?? '', 80), $role, json_encode($perms), password_hash($pw, PASSWORD_DEFAULT), time()]);
            audit('staff.create', $tu, ['role' => $role, 'perms' => $perms]); out(200, ['ok' => true]);
        }
        $row = staffGet($tu); if (!$row) out(404, ['error' => 'not_found']);
        if ($ta === 'update') {
            $set = []; $args = [];
            if (isset($tb['role'])) { if (!in_array($tb['role'], STAFF_ROLES, true)) out(422, ['error' => 'invalid_role']); $set[] = 'role = ?'; $args[] = $tb['role']; }
            if (isset($tb['name'])) { $set[] = 'name = ?'; $args[] = cut($tb['name'], 80); }
            if (isset($tb['perms']) || isset($tb['role'])) { $set[] = 'perms = ?'; $args[] = json_encode(cleanStaffPerms($tb['perms'] ?? null, (string)($tb['role'] ?? $row['role']))); }
            if (isset($tb['active'])) { $set[] = 'active = ?'; $args[] = $tb['active'] ? 1 : 0; }
            if ($set) { $args[] = $tu; db()->prepare('UPDATE staff SET ' . implode(', ', $set) . ' WHERE user = ?')->execute($args); }
            audit(isset($tb['active']) && !$tb['active'] ? 'staff.disable' : 'staff.update', $tu); out(200, ['ok' => true]);
        }
        if ($ta === 'password') { $pw = (string)($tb['password'] ?? ''); if (mb_strlen($pw) < 10) out(422, ['error' => 'weak_password', 'detail' => '10 أحرف على الأقل']); db()->prepare('UPDATE staff SET pass_hash = ? WHERE user = ?')->execute([password_hash($pw, PASSWORD_DEFAULT), $tu]); audit('staff.password', $tu); out(200, ['ok' => true]); }
        if ($ta === 'reset_mfa') { db()->prepare("UPDATE staff SET totp = NULL, tstep = 0, rec = '[]' WHERE user = ?")->execute([$tu]); audit('staff.reset_mfa', $tu); out(200, ['ok' => true]); }
        if ($ta === 'delete') { db()->prepare('DELETE FROM staff WHERE user = ?')->execute([$tu]); audit('staff.delete', $tu); out(200, ['ok' => true]); }
        out(400, ['error' => 'unknown_action']);

    /* ── عمليات الزوار (بلا تسجيل دخول) ── */
    case 'hit':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        rateLimit('hit' . clientIp(), 300, 3600);
        $b = body(); $page = cut($b['page'] ?? '', 60);
        if ($page === '') out(200, ['ok' => true]);
        db()->prepare('INSERT INTO visits (page, vid, is_new, created_at) VALUES (?, ?, ?, ?)')->execute([$page, cut($b['vid'] ?? '', 40), !empty($b['isNew']) ? 1 : 0, time()]);
        out(200, ['ok' => true]);

    case 'ping':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        rateLimit('ping' . clientIp(), 600, 3600);
        $b = body(); $vid = cut($b['vid'] ?? '', 40); $page = cut($b['page'] ?? '', 60);
        if ($vid !== '' && $page !== '') db()->prepare('INSERT INTO presence (vid, page, seen_at) VALUES (?, ?, ?) ON CONFLICT(vid) DO UPDATE SET page = excluded.page, seen_at = excluded.seen_at')->execute([$vid, $page, time()]);
        out(200, ['ok' => true]);

    case 'question':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        rateLimit('q' . clientIp(), 40, 3600);
        $b = body(); $q = cut($b['q'] ?? '', 300);
        if (mb_strlen($q) < 3) out(200, ['ok' => true]);
        $n = normQ($q); $page = cut($b['page'] ?? '', 60); $lang = cut($b['lang'] ?? 'ar', 5);
        $d = db(); $st = $d->prepare("SELECT id, pages FROM questions WHERE norm = ? AND status = 'new'"); $st->execute([$n]); $row = $st->fetch();
        if ($row) {
            $pages = json_decode($row['pages'], true) ?: [];
            if ($page !== '' && !in_array($page, $pages, true)) $pages[] = $page;
            $d->prepare('UPDATE questions SET count = count + 1, pages = ?, last_at = ? WHERE id = ?')->execute([json_encode(array_slice($pages, 0, 20)), time(), $row['id']]);
        } else {
            $d->prepare('INSERT INTO questions (question, norm, pages, lang, last_at) VALUES (?, ?, ?, ?, ?)')->execute([$q, $n, json_encode($page !== '' ? [$page] : []), $lang, time()]);
        }
        out(200, ['ok' => true]);

    /* رسائل نماذج الاتصال (منشئ الصفحات، وجهة «رسائل الموقع»): استقبال عام محدود المعدل والحجم، وقراءة/إدارة للمدير فقط. ليست مساراً تجارياً: تعمل في مواقع web أيضاً (لا طلبات ولا عملاء ولا شحن). */
    case 'form_submit':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $b = body();
        if (cut($b['hp'] ?? '', 50) !== '') out(200, ['ok' => true]);                           // فخ الروبوتات: نردّ نجاحاً صامتاً دون حفظ
        $ip = clientIp(); rateLimit('fm' . $ip, 8, 600); rateLimit('fmd' . $ip, 40, 86400);
        $dg = kvGet('data_guard');                                                              // قاعدة البيانات قابلة للتنزيل علناً (مؤكَّد بفحص فعلي) ⟵ لا نجمع بيانات زوار جديدة
        if (!is_array($dg) || !isset($dg['at']) || time() - (int)$dg['at'] > (($dg['state'] ?? '') === 'protected' ? 86400 : 3600)) { $dg = dataGuardCheck(true); }      // موقع قائم لم يُفحص قط يُفحص عند أول رسالة ثم مرة يومياً (ساعة إن كانت غير محميّة/غير معروفة)
        if (is_array($dg) && ($dg['state'] ?? '') === 'exposed') {
            if (time() - (int)($dg['at'] ?? 0) > DATA_GUARD_RESUME_SECS) { $dg['at'] = time(); kvSet('data_guard', $dg); $dg = dataGuardCheck(true); }      // «حجز» الدور أولاً: لا يُطلق عدة زوار فحوصاً متزامنة      // يُعاد الفحص كل دقيقتين كحد أقصى فيعود الاستقبال تلقائياً بعد الإصلاح
            if (($dg['state'] ?? '') === 'exposed') out(503, ['error' => 'storage_unprotected']);
        }
        $raw = $b['fields'] ?? []; $rows = []; $total = 0;
        if (is_array($raw)) foreach ($raw as $k => $v) {
            if (count($rows) >= 30) break;
            if (is_array($v) && array_is_list($v) && count($v) >= 2) { $l = $v[0]; $val = $v[1]; } elseif (is_array($v) && isset($v['l'])) { $l = $v['l']; $val = $v['v'] ?? ''; } elseif (!is_array($v)) { $l = $k; $val = $v; } else continue;
            $l = cut(is_scalar($l) ? $l : '', 120); $val = cut(is_scalar($val) ? $val : '', 3000);
            if ($l === '' && $val === '') continue;
            $total += strlen($l) + strlen($val); if ($total > 20000) break;
            $rows[] = ['l' => $l, 'v' => $val];
        }
        if (!array_filter($rows, fn($r) => $r['v'] !== '')) out(422, ['error' => 'empty']);
        $d = db();
        $d->prepare('INSERT INTO form_messages (created_at, page, subject, fields, ip_hash) VALUES (?, ?, ?, ?, ?)')->execute([time(), cut($b['page'] ?? '', 300), cut($b['subject'] ?? '', 200), json_encode($rows, JSON_UNESCAPED_UNICODE), substr(hash('sha256', $ip), 0, 16)]);
        $d->exec('DELETE FROM form_messages WHERE id <= (SELECT id FROM form_messages ORDER BY id DESC LIMIT 1 OFFSET 5000)');
        try { notifyFormMessage(cut($b['subject'] ?? '', 200), cut($b['page'] ?? '', 300), $rows); } catch (Throwable $e) { }   // البريد إضافة: لا يُفشل حفظ الرسالة      // سقف 5000 رسالة: لا يملأ زائر القرص
        out(200, ['ok' => true]);

    case 'form_messages':
        if (!$isAdmin) out(401, ['error' => 'unauthorized']);
        $rows = db()->query('SELECT id, created_at, page, subject, fields, is_read FROM form_messages ORDER BY id DESC LIMIT 300')->fetchAll();
        $unread = (int)db()->query('SELECT COUNT(*) FROM form_messages WHERE is_read = 0')->fetchColumn();
        out(200, ['ok' => true, 'unread' => $unread, 'messages' => array_map(fn($r) => ['id' => (int)$r['id'], 'at' => iso((int)$r['created_at']), 'page' => $r['page'], 'subject' => $r['subject'], 'fields' => json_decode($r['fields'], true) ?: [], 'read' => (int)$r['is_read'] === 1], $rows)]);

    case 'security_status':
        if (!$isAdmin) out(401, ['error' => 'unauthorized']);
        $g = dataGuardCheck(!empty($_GET['fresh']));
        out(200, ['ok' => true, 'state' => $g['state'], 'at' => (int)$g['at'], 'by' => (string)($g['by'] ?? 'server'), 'server' => dataGuardServer(), 'blocking' => $g['state'] === 'exposed', 'rule' => DATA_GUARD_RULE]);

    case 'security_report':      // نتيجة فحص المتصفح (المسار الحقيقي للزائر عبر أي وسيط): تُحفظ فتُغلق/تُفتح بوابة الرسائل
        if (!$isAdmin) out(401, ['error' => 'unauthorized']);
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $st = cut(body()['state'] ?? '', 12); if (!in_array($st, ['exposed', 'protected'], true)) out(422, ['error' => 'bad_state']);
        kvSet('data_guard', ['state' => $st, 'at' => time(), 'by' => 'browser']); out(200, ['ok' => true, 'state' => $st]);

    case 'form_notify':
        if (!$isAdmin) out(401, ['error' => 'unauthorized']);
        $c = kvGet('form_notify'); out(200, ['ok' => true, 'on' => !empty($c['on']), 'email' => is_array($c) ? (string)($c['email'] ?? '') : '']);

    case 'form_notify_set':
        if (!$isAdmin) out(401, ['error' => 'unauthorized']);
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $b = body(); $em = mailHeaderSafe(cut($b['email'] ?? '', 120)); $on = !empty($b['on']);
        if ($on && !filter_var($em, FILTER_VALIDATE_EMAIL)) out(422, ['error' => 'bad_email']);
        if ($em !== '' && !filter_var($em, FILTER_VALIDATE_EMAIL)) out(422, ['error' => 'bad_email']);
        kvSet('form_notify', ['on' => $on, 'email' => $em, 'lang' => cut($b['lang'] ?? '', 2) === 'fr' ? 'fr' : 'ar']); out(200, ['ok' => true]);

    case 'form_notify_test':
        if (!$isAdmin) out(401, ['error' => 'unauthorized']);
        if ($method !== 'POST') out(405, ['error' => 'method']);
        rateLimit('fmt', 5, 600);
        $c = kvGet('form_notify'); $em = is_array($c) ? (string)($c['email'] ?? '') : '';
        if (!filter_var($em, FILTER_VALIDATE_EMAIL)) out(422, ['error' => 'bad_email']);
        $fr = ($c['lang'] ?? '') === 'fr';
        out(200, ['ok' => true, 'sent' => $fr ? notifyMailSend($em, 'Message de test depuis votre site', "Ceci est un message de test : les notifications des messages du formulaire fonctionnent sur cette adresse.") : notifyMailSend($em, 'رسالة تجريبية من موقعك', "هذه رسالة تجريبية: إشعارات رسائل النموذج تعمل على هذا البريد.")]);

    case 'form_message_update':
        if (!$isAdmin) out(401, ['error' => 'unauthorized']);
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $b = body(); $d = db(); $id = (int)($b['id'] ?? 0);
        if (!empty($b['all_read'])) { $d->exec('UPDATE form_messages SET is_read = 1'); out(200, ['ok' => true]); }
        if ($id <= 0) out(400, ['error' => 'bad_id']);
        if (!empty($b['delete'])) $d->prepare('DELETE FROM form_messages WHERE id = ?')->execute([$id]);
        else $d->prepare('UPDATE form_messages SET is_read = ? WHERE id = ?')->execute([!empty($b['read']) ? 1 : 0, $id]);
        out(200, ['ok' => true]);

    case 'order':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $o = body()['order'] ?? [];
        $manual = can('orders.create') && !empty($o['manual']);          // طلب يدوي من لوحة المدير: بلا حمايات الزوار
        $ip = clientIp(); if (!$manual) rateLimit('ord' . $ip, 20, 3600);
        $name = cut($o['name'] ?? '', 120); $phone = preg_replace('/[^0-9+]/', '', (string)($o['phone'] ?? ''));
        $items = is_array($o['items'] ?? null) ? array_slice($o['items'], 0, 50) : [];
        $total = is_numeric($o['total'] ?? null) ? (float)$o['total'] : -1;
        if (mb_strlen($name) < 2) out(422, ['error' => 'invalid_name']);
        if (strlen($phone) < 6 || strlen($phone) > 20) out(422, ['error' => 'invalid_phone']);
        if (count($items) < 1) out(422, ['error' => 'invalid_items']);
        if ($total < 0 || $total > 10000000) out(422, ['error' => 'invalid_total']);
        $d = db();
        /* حماية الطلبات: روبوتات وتكرار حسب IP — تُفعَّل من لوحة الإدارة ← نموذج الطلب */
        $g = kvGet('guard') ?: []; $iph = ipHash();
        /* رقم جزائري صحيح فقط (جوال 10 أرقام 05/06/07 أو ثابت 9 أرقام 02/03/04) إلا إن عُطِّل phoneDz — يسري على كل الطلبات */
        { $pnx = custPhone($phone); if (($g['phoneDz'] ?? true) && !preg_match('/^0[567]\d{8}$/', $pnx) && !preg_match('/^0[2-4]\d{7}$/', $pnx)) out(422, ['error' => 'invalid_phone']); }
        /* قائمة الحظر (لوحة الإدارة ← المرتجعات): هاتف محظور، اسم كامل محظور، أو IP مرتبط بهاتف محظور (إن فُعّل) */
        if (!$manual && ($bl = kvGet('blocklist'))) {
            $bp = array_map('strval', (array)($bl['phones'] ?? [])); $bn = array_map('strval', (array)($bl['names'] ?? []));
            if (in_array(custPhone($phone), $bp, true)) out(403, ['error' => 'blocked']);
            if ($bn && in_array(mb_strtolower(trim((string)preg_replace('/\s+/u', ' ', $name))), $bn, true)) out(403, ['error' => 'blocked']);
            if (!empty($bl['ip']) && $bp) { $c = $d->prepare('SELECT phone FROM orders WHERE ip_hash = ? LIMIT 200'); $c->execute([$iph]); foreach ($c->fetchAll(PDO::FETCH_COLUMN) as $pp) if (in_array(custPhone((string)$pp), $bp, true)) out(403, ['error' => 'blocked']); }
        }
        if (!$manual && !empty($g['antibot'])) {
            if (trim((string)($o['hp'] ?? '')) !== '') out(422, ['error' => 'bot']);
            $tk = explode('.', (string)($o['ftok'] ?? '')); $age = time() - (int)($tk[0] ?? 0);
            if (count($tk) !== 2 || !hash_equals(guardSig($tk[0]), $tk[1]) || $age < 3 || $age > 7200) out(422, ['error' => 'bot']);
            $pn = custPhone($phone);
            if (!preg_match(($g['phoneDz'] ?? true) ? '/^0[567]\d{8}$/' : '/^0[1-9]\d{7,8}$/', $pn) || preg_match('/^0?(\d)\1{7,}$/', $pn) || !preg_match('/\pL/u', $name)) out(422, ['error' => 'invalid_phone']);
            $c = $d->prepare('SELECT COUNT(*) FROM orders WHERE ip_hash = ? AND created_at > ?'); $c->execute([$iph, time() - 3600]);
            if ((int)$c->fetchColumn() >= 8) out(429, ['error' => 'rate_limited']);
        }
        if (!$manual && !empty($g['dup'])) {
            $slugs = array_values(array_filter(array_map(fn($i) => is_array($i) ? cut($i['slug'] ?? '', 80) : '', $items)));
            if ($slugs) {
                $hrs = max(1, (int)($g['hours'] ?? 24));
                $c = $d->prepare("SELECT items FROM orders WHERE ip_hash = ? AND status <> 'annulee' AND created_at > ?"); $c->execute([$iph, time() - $hrs * 3600]);
                foreach ($c->fetchAll() as $r) foreach ((json_decode((string)$r['items'], true) ?: []) as $it) if (in_array($it['slug'] ?? '', $slugs, true)) out(409, ['error' => 'duplicate_order']);
            }
        }
        $st = $d->prepare('SELECT COUNT(*) FROM orders WHERE phone = ? AND created_at > ?'); $st->execute([$phone, time() - 600]);
        if (!$manual && (int)$st->fetchColumn() >= 5) out(429, ['error' => 'rate_limited']);
        $lines = []; $clean = [];
        foreach ($items as $i) {
            if (!is_array($i)) continue;
            $qty = max(1, (int)($i['qty'] ?? 1)); $price = (float)($i['price'] ?? 0); $title = cut($i['title'] ?? '', 160);
            $lines[] = "$title ×$qty = " . round($price * $qty) . ' DA';
            $clean[] = ['slug' => cut($i['slug'] ?? '', 80), 'title' => $title, 'qty' => $qty, 'price' => $price];
        }
        $id = ($manual ? 'M' : 'S') . date('ymd') . '-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 5));
        $cust = custFromToken((string)($o['ctoken'] ?? ''));
        /* كود تخفيض شخصي: يُستهلك مرة واحدة ولصاحب الهاتف؛ إن لم يصلح لا يُرفض الطلب بل يُعلَّم ليراه المدير */
        $promo = strtoupper(trim((string)($o['promo'] ?? '')));
        if ($promo !== '') {
            $u = $d->prepare('UPDATE promo_codes SET used_order = ?, used_at = ? WHERE code = ? AND used_order IS NULL AND expires > ? AND phone = ?');
            $u->execute([$id, time(), $promo, time(), custPhone($phone)]);
            if ($u->rowCount() < 1) { $ex = is_array($o['extra'] ?? null) ? $o['extra'] : []; $ex['promo_invalid'] = $promo; $o['extra'] = $ex; }
        }
        $extra = is_array($o['extra'] ?? null) ? json_encode($o['extra'], JSON_UNESCAPED_UNICODE) : '{}';
        if (strlen($extra) > 4000) $extra = '{}';
        $d->prepare('INSERT INTO orders (id, created_at, name, phone, wilaya, commune, dtype, desk, items_text, items, subtotal, fee, total, coupon, discount, extra, customer_id, ip_hash) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
          ->execute([$id, time(), $name, $phone, cut($o['wilaya'] ?? '', 80), cut($o['commune'] ?? '', 120), cut($o['dtype'] ?? '', 10), cut($o['desk'] ?? '', 160),
            implode("\n", $lines), json_encode($clean, JSON_UNESCAPED_UNICODE), (float)($o['subtotal'] ?? 0), (float)($o['fee'] ?? 0), $total, cut($o['coupon'] ?? '', 40), (float)($o['discount'] ?? 0), $extra, $cust, $iph]);
        if ($manual && trim((string)($o['note'] ?? '')) !== '') $d->prepare('UPDATE orders SET note = ? WHERE id = ?')->execute([cut($o['note'], 500), $id]);
        if ($manual) audit('order.create', $id, ['source' => 'manual']);
        out(200, ['ok' => true, 'id' => $id]);

    /* ── حسابات الزبائن («حسابي») ── */
    case 'customer_register':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        rateLimit('creg' . clientIp(), 10, 3600);
        $b = body(); $phone = custPhone((string)($b['phone'] ?? '')); $name = cut($b['name'] ?? '', 120); $pw = (string)($b['password'] ?? '');
        if (mb_strlen($name) < 2) out(422, ['error' => 'invalid_name']);
        if (!preg_match('/^0\d{8,9}$/', $phone)) out(422, ['error' => 'invalid_phone']);
        if (strlen($pw) < 6 || strlen($pw) > 72) out(422, ['error' => 'invalid_password']);
        $d = db(); $st = $d->prepare('SELECT 1 FROM customers WHERE phone = ?'); $st->execute([$phone]);
        if ($st->fetchColumn()) out(409, ['error' => 'phone_taken']);
        $d->prepare('INSERT INTO customers (phone, name, wilaya, commune, pass_hash, created_at) VALUES (?,?,?,?,?,?)')
          ->execute([$phone, $name, cut($b['wilaya'] ?? '', 80), cut($b['commune'] ?? '', 120), password_hash($pw, PASSWORD_DEFAULT), time()]);
        $cid = (int)$d->lastInsertId();
        out(200, ['ok' => true, 'token' => custNewSession($cid), 'profile' => custProfile($cid)]);

    case 'customer_login':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $b = body(); $phone = custPhone((string)($b['phone'] ?? '')); $d = db();
        $d->prepare('DELETE FROM customer_fails WHERE at < ?')->execute([time() - 86400]);
        $st = $d->prepare('SELECT COUNT(*) FROM customer_fails WHERE phone = ? AND at > ?'); $st->execute([$phone, time() - 600]);
        if ((int)$st->fetchColumn() >= 5) out(429, ['error' => 'too_many_attempts']);
        $st = $d->prepare('SELECT id, pass_hash FROM customers WHERE phone = ?'); $st->execute([$phone]); $c = $st->fetch();
        if (!$c || !password_verify((string)($b['password'] ?? ''), $c['pass_hash'])) {
            $d->prepare('INSERT INTO customer_fails (phone, at) VALUES (?,?)')->execute([$phone, time()]);
            usleep(300000); out(401, ['error' => 'invalid_credentials']);
        }
        out(200, ['ok' => true, 'token' => custNewSession((int)$c['id']), 'profile' => custProfile((int)$c['id'])]);

    case 'customer_me':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $cid = custFromToken((string)(body()['token'] ?? '')); if (!$cid) out(401, ['error' => 'unauthorized']);
        $st = db()->prepare('SELECT id, created_at, items_text, total, status, note FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 50'); $st->execute([$cid]);
        out(200, ['ok' => true, 'profile' => custProfile($cid), 'orders' => array_map(fn($r) => [
            'id' => $r['id'], 'date' => iso((int)$r['created_at']), 'items' => $r['items_text'], 'total' => (float)$r['total'], 'status' => $r['status'],
            'tracking' => preg_match('/🚚[a-z0-9_]+:([A-Za-z0-9._-]+)/u', (string)$r['note'], $m) ? $m[1] : ''], $st->fetchAll())]);

    case 'customer_update':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $b = body(); $cid = custFromToken((string)($b['token'] ?? '')); if (!$cid) out(401, ['error' => 'unauthorized']);
        $name = cut($b['name'] ?? '', 120); if (mb_strlen($name) < 2) out(422, ['error' => 'invalid_name']);
        $d = db(); $np = (string)($b['new_password'] ?? '');
        if ($np !== '') {
            if (strlen($np) < 6 || strlen($np) > 72) out(422, ['error' => 'invalid_password']);
            $st = $d->prepare('SELECT pass_hash FROM customers WHERE id = ?'); $st->execute([$cid]);
            if (!password_verify((string)($b['old_password'] ?? ''), (string)$st->fetchColumn())) out(401, ['error' => 'invalid_credentials']);
            $d->prepare('UPDATE customers SET pass_hash = ? WHERE id = ?')->execute([password_hash($np, PASSWORD_DEFAULT), $cid]);
        }
        $d->prepare('UPDATE customers SET name = ?, wilaya = ?, commune = ? WHERE id = ?')->execute([$name, cut($b['wilaya'] ?? '', 80), cut($b['commune'] ?? '', 120), $cid]);
        out(200, ['ok' => true, 'profile' => custProfile($cid)]);

    case 'customer_logout':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        db()->prepare('DELETE FROM customer_sessions WHERE token_hash = ?')->execute([hash('sha256', (string)(body()['token'] ?? ''))]);
        out(200, ['ok' => true]);

    /* ربط طلب سابق بالحساب: رقم الطلب أو رقم التتبع + نفس هاتف الحساب */
    case 'customer_link_order':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        rateLimit('clink' . clientIp(), 30, 3600);
        $b = body(); $cid = custFromToken((string)($b['token'] ?? '')); if (!$cid) out(401, ['error' => 'unauthorized']);
        $ph = custProfile($cid)['phone']; $d = db(); $k = trim((string)($b['order_id'] ?? ''));
        if (!preg_match('/^[A-Za-z0-9._-]{4,40}$/', $k)) out(200, ['ok' => true, 'linked' => false]);
        $st = $d->prepare('SELECT id, phone, note, customer_id FROM orders WHERE (customer_id IS NULL OR customer_id = ?) AND (id = ? OR note LIKE ?) LIMIT 5'); $st->execute([$cid, strtoupper($k), '%' . $k . '%']);
        foreach ($st->fetchAll() as $o) {
            $tr = preg_match('/🚚[a-z0-9_]+:([A-Za-z0-9._-]+)/u', (string)$o['note'], $m) ? $m[1] : '';
            if (($o['id'] === strtoupper($k) || $tr === $k) && custPhone((string)$o['phone']) === $ph) {
                $d->prepare('UPDATE orders SET customer_id = ? WHERE id = ?')->execute([$cid, $o['id']]);
                out(200, ['ok' => true, 'linked' => true]);
            }
        }
        out(200, ['ok' => true, 'linked' => false]);

    /* فحص كود تخفيض شخصي قبل تطبيقه: يخص هذا الهاتف، غير مستعمل، وصالح */
    case 'promo_check':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        rateLimit('pchk' . clientIp(), 40, 600);
        $b = body(); $code = strtoupper(trim((string)($b['code'] ?? ''))); $ph = custPhone((string)($b['phone'] ?? ''));
        $st = db()->prepare('SELECT * FROM promo_codes WHERE code = ? AND phone = ?'); $st->execute([$code, $ph]); $c = $st->fetch();
        if (!$c) out(200, ['ok' => false, 'error' => 'invalid']);
        if ($c['used_order'] !== null) out(200, ['ok' => false, 'error' => 'used']);
        if ((int)$c['expires'] <= time()) out(200, ['ok' => false, 'error' => 'expired']);
        out(200, ['ok' => true, 'type' => $c['type'], 'value' => (float)$c['value'], 'minOrder' => (float)$c['min_order'], 'expiresAt' => iso((int)$c['expires']), 'product' => (string)($c['product'] ?? '')]);

    /* هدايا الترحيب الشخصية: كود واحد لكل زبون ونوع (reg عند التسجيل، install عند أول فتح للتطبيق المثبّت)، إعداداتها من admin_kv('welcome') */
    case 'customer_claim_gift':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $b = body(); $cid = custFromToken((string)($b['token'] ?? '')); if (!$cid) out(401, ['error' => 'unauthorized']);
        $k = (string)($b['kind'] ?? ''); if (!in_array($k, ['reg', 'install'], true)) out(422, ['error' => 'invalid_kind']);
        $w = kvGet('welcome'); $gg = is_array($w) ? ($w[$k === 'reg' ? 'register' : 'install'] ?? null) : null;
        if (!is_array($w) || (($w['enabled'] ?? true) === false) || !is_array($gg) || (($gg['enabled'] ?? true) === false)) out(200, ['ok' => false, 'error' => 'disabled']);
        $ph = custProfile($cid)['phone']; $d = db();
        $st = $d->prepare('SELECT * FROM promo_codes WHERE phone = ? AND kind = ?'); $st->execute([$ph, $k]); $c = $st->fetch();
        if (!$c) {
            $code = ($k === 'reg' ? 'WEL-' : 'APP-') . strtoupper(substr(bin2hex(random_bytes(4)), 0, 6));
            $d->prepare('INSERT OR IGNORE INTO promo_codes (code, phone, type, value, min_order, expires, created, kind, product) VALUES (?,?,?,?,?,?,?,?,?)')
              ->execute([$code, $ph, in_array(($gg['type'] ?? ''), ['percent', 'fixed', 'freeship', 'gift'], true) ? $gg['type'] : 'percent', (float)($gg['value'] ?? 0), (float)($gg['minOrder'] ?? 0), time() + max(1, (int)($gg['days'] ?? 14)) * 86400, time(), $k, ($gg['product'] ?? '') ?: null]);
            $st->execute([$ph, $k]); $c = $st->fetch();
        }
        out(200, ['ok' => true, 'code' => $c['code'], 'type' => $c['type'], 'value' => (float)$c['value'], 'minOrder' => (float)$c['min_order'], 'product' => (string)($c['product'] ?? ''), 'expiresAt' => iso((int)$c['expires']), 'used' => $c['used_order'] !== null]);

    case 'customer_my_gifts':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $cid = custFromToken((string)(body()['token'] ?? '')); if (!$cid) out(401, ['error' => 'unauthorized']);
        $st = db()->prepare('SELECT * FROM promo_codes WHERE phone = ? AND kind IS NOT NULL'); $st->execute([custProfile($cid)['phone']]); $res = [];
        foreach ($st->fetchAll() as $c) $res[$c['kind']] = ['code' => $c['code'], 'type' => $c['type'], 'value' => (float)$c['value'], 'minOrder' => (float)$c['min_order'], 'product' => (string)($c['product'] ?? ''), 'expiresAt' => iso((int)$c['expires']), 'used' => $c['used_order'] !== null];
        out(200, ['ok' => true, 'gifts' => $res ?: new stdClass]);

    /* المدير ينشئ كوداً شخصياً لهاتف */
    case 'promo_create':
        if (!$isAdmin) out(401, ['error' => 'unauthorized']);
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $b = body(); $ph = custPhone((string)($b['phone'] ?? '')); $type = (string)($b['type'] ?? 'percent');
        if (!preg_match('/^0\d{8,9}$/', $ph) || !in_array($type, ['percent', 'fixed', 'freeship'], true)) out(422, ['error' => 'invalid']);
        $code = 'BACK-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 6));
        db()->prepare('INSERT INTO promo_codes (code, phone, type, value, min_order, expires, created) VALUES (?,?,?,?,?,?,?)')
          ->execute([$code, $ph, $type, (float)($b['value'] ?? 0), (float)($b['min_order'] ?? 0), time() + max(1, (int)($b['days'] ?? 14)) * 86400, time()]);
        out(200, ['ok' => true, 'code' => $code]);

    /* رمز نموذج موقَّع: يطلبه الموقع عند فتح الصفحة، ولا يُقبل الطلب (عند تفعيل الحماية) إلا برمز عمره بين 3 ثوانٍ وساعتين */
    case 'form_token':
        $t = (string)time(); out(200, ['token' => $t . '.' . guardSig($t)]);

    /* تتبّع عام برقم التتبع: الحالة والوجهة فقط (لا اسم ولا هاتف ولا عنوان) */
    case 'track':
        if ($method !== 'POST') out(405, ['error' => 'method']);
        rateLimit('trk' . clientIp(), 40, 60);
        $t = trim((string)(body()['tracking'] ?? ''));
        if (!preg_match('/^[A-Za-z0-9._-]{4,40}$/', $t)) out(200, ['found' => false]);
        $st = db()->prepare('SELECT status, created_at, wilaya, commune, dtype, note, ship_raw, ship_at FROM orders WHERE note LIKE ? LIMIT 5'); $st->execute(['%' . $t . '%']);
        foreach ($st->fetchAll() as $o) {
            if (preg_match('/🚚([a-z0-9_]+):([A-Za-z0-9._-]+)/u', (string)$o['note'], $m) && $m[2] === $t) {
                $raw = (string)($o['ship_raw'] ?? ''); $stt = $o['status'];      // مرحلة 0-4 وحالة الطلب وآخر حالة من الشركة (تطابق دالة track_order في Supabase)
                $stage = $stt === 'nouvelle' ? 0 : ($stt === 'confirmee' ? 1 : ($stt === 'livree' ? 4 : 2));
                if ($stt === 'expediee' && preg_match('/(sorti en livraison|en livraison|en cours de livraison|pret pour livreur|out for delivery)/i', $raw)) $stage = 3;
                out(200, ['found' => true, 'status' => $stt, 'date' => iso((int)$o['created_at']), 'wilaya' => $o['wilaya'] ?? '', 'commune' => $o['commune'] ?? '', 'dtype' => $o['dtype'] ?? '',
                    'stage' => $stage, 'state' => ['annulee' => 'cancelled', 'livree' => 'delivered', 'echec' => 'returned'][$stt] ?? 'active', 'ret' => preg_match('/🔁(transit|ready|received)/u', (string)$o['note'], $mm) ? $mm[1] : '',
                    'raw' => mb_substr($raw, 0, 120), 'at' => $o['ship_at'] ? iso((int)$o['ship_at']) : null, 'co' => $m[1]]);
            }
        }
        out(200, ['found' => false]);

    /* Webhook ياليدين: يحدّث حالة الطلب لحظياً. السر في الرابط (?s=) وهو محفوظ في admin_kv؛ ويُقبل أيضاً توقيع HMAC في ترويسة إن أرسلته الشركة */
    case 'webhook':
        if ($method === 'GET') {                                                      // التحقق CRC من ياليدين: نُرجع crc_token كما هو (2xx خلال 10 ثوانٍ) — يجب أن يبقى دائماً وإلا عُطّل الـ webhook
            if (isset($_GET['subscribe'], $_GET['crc_token'])) { http_response_code(200); header('Content-Type: text/plain; charset=utf-8'); echo (string)$_GET['crc_token']; exit; }
            out(200, ['ok' => true, 'webhook' => 'ready']);
        }
        if ($method !== 'POST') out(405, ['error' => 'method']);
        rateLimit('wh' . clientIp(), 600, 60);
        $d = db(); $st = $d->prepare("SELECT v FROM admin_kv WHERE k = 'webhook_secret'"); $st->execute(); $sec = json_decode((string)$st->fetchColumn(), true);
        $raw = (string)file_get_contents('php://input', false, null, 0, 1048576);
        $given = (string)($_GET['s'] ?? ''); $okAuth = is_string($sec) && $sec !== '' && hash_equals($sec, $given);
        if (!$okAuth && is_string($sec) && $sec !== '') {
            foreach (['HTTP_X_YALIDINE_SIGNATURE', 'HTTP_X_SIGNATURE', 'HTTP_X_HUB_SIGNATURE_256'] as $h) {
                $sig = (string)($_SERVER[$h] ?? ''); $sig = preg_replace('/^sha256=/i', '', $sig);
                if ($sig !== '' && hash_equals(hash_hmac('sha256', $raw, $sec), strtolower($sig))) { $okAuth = true; break; }
            }
        }
        if (!$okAuth) out(401, ['error' => 'unauthorized']);
        $j = json_decode($raw, true); if (!is_array($j)) out(400, ['error' => 'bad_json']);
        $evt = (string)($j['type'] ?? $j['event'] ?? $j['event_type'] ?? '');
        if ($evt !== '' && !in_array($evt, ['parcel_status_updated', 'parcel_payment_updated', 'parcel_edited'], true)) out(200, ['ok' => true, 'ignored' => $evt]);   // parcel_created / parcel_deleted لا تغيّر الحالة
        $items = isset($j['data']) && is_array($j['data']) ? (array_is_list($j['data']) ? $j['data'] : [$j['data']]) : (array_is_list($j) ? $j : [$j]);
        $rank = ['nouvelle' => 0, 'confirmee' => 1, 'expediee' => 2, 'livree' => 3]; $upd = 0; $res = [];
        foreach ($items as $it) {
            if (!is_array($it)) continue;
            $trk = (string)($it['tracking'] ?? $it['tracking_number'] ?? ($it['parcel']['tracking'] ?? ''));
            $rawSt = (string)($it['last_status'] ?? $it['status'] ?? $it['event_status'] ?? ($it['parcel']['last_status'] ?? $j['last_status'] ?? $j['status'] ?? ''));
            $oid = (string)($it['order_id'] ?? '');
            $row = null;
            if ($trk !== '' && preg_match('/^[A-Za-z0-9._-]{4,40}$/', $trk)) {
                $q = $d->prepare('SELECT id, status, note FROM orders WHERE note LIKE ? LIMIT 5'); $q->execute(['%' . $trk . '%']);
                foreach ($q->fetchAll() as $r) if (preg_match('/🚚[a-z0-9_]+:([A-Za-z0-9._-]+)/u', (string)$r['note'], $m) && $m[1] === $trk) { $row = $r; break; }
            }
            if (!$row && $oid !== '') { $q = $d->prepare('SELECT id, status, note FROM orders WHERE id = ?'); $q->execute([$oid]); $row = $q->fetch() ?: null; }
            if ($row && trim($rawSt) !== '' && $row['status'] !== 'annulee') $d->prepare('UPDATE orders SET ship_raw = ?, ship_at = ? WHERE id = ?')->execute([mb_substr(trim($rawSt), 0, 120), time(), $row['id']]);   // آخر حالة لتتبّع الزبون
            $new = ydMap($rawSt); $result = 'ignored';
            if ($row && $new) {
                $cur = $row['status'];
                $allowed = in_array($cur, ['livree', 'annulee'], true) ? false : (($new === 'echec') ? true : (($rank[$new] ?? 0) > ($rank[$cur] ?? 0)));
                $nn = (!in_array($cur, ['livree', 'annulee'], true) && $new === 'echec') ? ydNoteWithPhase((string)$row['note'], ydRetPhase($rawSt)) : null;
                if ($nn !== null) $d->prepare('UPDATE orders SET note = ? WHERE id = ?')->execute([$nn, $row['id']]);
                if ($allowed && $cur !== $new) { $d->prepare('UPDATE orders SET status = ? WHERE id = ?')->execute([$new, $row['id']]); $upd++; $result = "{$cur}→{$new}"; } else $result = $nn !== null ? 'phase_noted' : 'no_change';
                if ($nn !== null && $result === 'phase_noted') $upd++;
            } elseif (!$row) $result = 'order_not_found';
            $d->prepare('INSERT INTO webhook_log (ts, tracking, raw, result, payload) VALUES (?,?,?,?,?)')->execute([time(), $trk, $rawSt, $result, substr($raw, 0, 4000)]);
            $res[] = $result;
        }
        $d->exec('DELETE FROM webhook_log WHERE id NOT IN (SELECT id FROM webhook_log ORDER BY id DESC LIMIT 100)');
        out(200, ['ok' => true, 'updated' => $upd]);

    /* تخزين خاص بالمدير (أسعار التكلفة، إعدادات الأرباح، سجل المخزون) — لا يصل إليه الزوار */
    case 'kv':
        /* الموظف بصلاحية «المالية» يقرأ مفاتيح المالية فقط (GET)؛ الكتابة وبقية المفاتيح للمالك */
        $finKeys = ['costs', 'finset', 'stockcfg', 'stocklog', 'ydfees', 'ydactual', 'stmts', 'stmtmap', 'adcfg', 'costcalc', 'costmats', 'recipes', 'offercosts'];
        if (!$isAdmin && !($method === 'GET' && can('finance') && in_array((string)($_GET['k'] ?? ''), $finKeys, true))) needOwner();
        if ($method === 'GET') {
            $k = (string)($_GET['k'] ?? ''); if (!preg_match('/^[a-z0-9_]{1,40}$/', $k)) out(400, ['error' => 'bad_key']);
            $st = db()->prepare('SELECT v FROM admin_kv WHERE k = ?'); $st->execute([$k]); $v = $st->fetchColumn();
            out(200, ['ok' => true, 'v' => $v === false ? null : json_decode((string)$v, true)]);
        }
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $b = body(); $k = (string)($b['k'] ?? ''); if (!preg_match('/^[a-z0-9_]{1,40}$/', $k)) out(400, ['error' => 'bad_key']);
        $j = json_encode($b['v'] ?? null, JSON_UNESCAPED_UNICODE); if (strlen($j) > 300000) out(413, ['error' => 'too_large']);
        db()->prepare('INSERT INTO admin_kv (k, v, updated) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated = excluded.updated')->execute([$k, $j, time()]);
        out(200, ['ok' => true]);

    /* ── قراءات وتعديلات المدير ── */
    case 'orders':
        needPerm('orders');
        $rows = db()->query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 2000')->fetchAll();
        out(200, ['ok' => true, 'orders' => array_map(fn($r) => [
            'id' => $r['id'], 'date' => iso((int)$r['created_at']), 'name' => $r['name'], 'phone' => $r['phone'], 'wilaya' => $r['wilaya'], 'commune' => $r['commune'],
            'dtype' => $r['dtype'], 'desk' => $r['desk'], 'items' => $r['items_text'], 'subtotal' => (float)$r['subtotal'], 'fee' => (float)$r['fee'], 'total' => (float)$r['total'],
            'coupon' => $r['coupon'], 'discount' => (float)$r['discount'], 'extra' => json_decode($r['extra'], true) ?: new stdClass, 'status' => $r['status'], 'note' => $r['note']], $rows)]);

    /* أمين المخزن (v1.89.239): قائمة تجهيز بلا هاتف ولا أسعار ولا مالية — الطلبات المؤكَّدة/المرسَلة فقط، وعلامة 🧰 في الملاحظة تعني «جُهِّز» */
    case 'pack_orders':
        needPerm('pack');
        $rows = db()->query("SELECT id, created_at, name, wilaya, commune, dtype, desk, items_text, status, note FROM orders WHERE status = 'confirmee' AND note NOT LIKE '%🗑%' AND note LIKE '%🚚%' AND created_at > " . (time() - 30 * 86400) . " AND (note NOT LIKE '%🧰%' OR note LIKE '%🧰@" . gmdate('Y-m-d') . "%') ORDER BY created_at DESC LIMIT 300")->fetchAll();
        out(200, ['ok' => true, 'orders' => array_map(function ($r) {
            $ship = preg_match('/🚚(\S+)/u', (string)$r['note'], $m) ? $m[1] : ''; $co = ''; $trk = $ship; if (strpos($ship, ':') !== false) [$co, $trk] = explode(':', $ship, 2);
            return ['id' => $r['id'], 'date' => iso((int)$r['created_at']), 'name' => $r['name'], 'wilaya' => $r['wilaya'], 'commune' => $r['commune'], 'dtype' => $r['dtype'], 'desk' => $r['desk'],
                'items' => $r['items_text'], 'status' => $r['status'], 'company' => $co, 'tracking' => $trk, 'packed' => (strpos((string)$r['note'], '🧰') !== false)];
        }, $rows)]);

    case 'pack_mark':
        needPerm('pack');
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $b = body(); $id = (string)($b['id'] ?? ''); $undo = !empty($b['undo']);
        $os = db()->prepare("SELECT note FROM orders WHERE id = ? AND status IN ('confirmee','expediee')"); $os->execute([$id]); $note = $os->fetchColumn();
        if ($note === false) out(404, ['error' => 'not_found']);
        $note = (string)$note; $clean = trim(preg_replace('/🧰\S*\s*/u', '', $note));
        $new = $undo ? $clean : trim($clean . ' 🧰@' . gmdate('Y-m-d'));
        if ($new !== $note) { db()->prepare('UPDATE orders SET note = ? WHERE id = ?')->execute([cut($new, 500), $id]); if (!$undo) audit('order.packed', $id); }
        out(200, ['ok' => true, 'packed' => !$undo]);

    case 'order_update':
        needPerm('orders.write');
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $b = body(); $id = (string)($b['id'] ?? ''); $set = []; $args = [];
        $editKeys = array_values(array_filter(['name', 'wilaya', 'commune', 'desk', 'dtype', 'phone', 'items_text', 'items', 'fee', 'total', 'subtotal', 'discount'], fn($k) => isset($b[$k])));
        if ($editKeys && !can('orders.edit')) out(403, ['error' => 'forbidden']);                       // الموظف بلا «تعديل بيانات الطلب» يغيّر الحالة والملاحظة فقط
        $oldRow = null; if ($id !== '') { $os = db()->prepare('SELECT status, note FROM orders WHERE id = ?'); $os->execute([$id]); $oldRow = $os->fetch() ?: null; }
        if (isset($b['status'])) { if (!in_array($b['status'], ['nouvelle', 'confirmee', 'expediee', 'livree', 'annulee', 'echec'], true)) out(422, ['error' => 'invalid_status']); $set[] = 'status = ?'; $args[] = $b['status']; }
        if (isset($b['note'])) { $set[] = 'note = ?'; $args[] = cut($b['note'], 500); }
        if (isset($b['ship_raw'])) { $set[] = 'ship_raw = ?'; $args[] = cut((string)$b['ship_raw'], 120); $set[] = 'ship_at = ?'; $args[] = time(); }
        /* تعديل بيانات الطلب بعد التأكيد (v1.89.79): الاسم/الولاية/البلدية/طريقة التوصيل/المكتب/الرسم/الإجمالي */
        foreach (['name', 'wilaya', 'commune', 'desk'] as $f) { if (isset($b[$f])) { $set[] = "$f = ?"; $args[] = cut((string)$b[$f], 120); } }
        if (isset($b['dtype'])) { if (!in_array($b['dtype'], ['home', 'stop'], true)) out(422, ['error' => 'invalid_dtype']); $set[] = 'dtype = ?'; $args[] = $b['dtype']; }
        if (isset($b['phone'])) { $ph = preg_replace('/[^0-9+]/', '', (string)$b['phone']); if (strlen($ph) < 6 || strlen($ph) > 20) out(422, ['error' => 'invalid_phone']); $set[] = 'phone = ?'; $args[] = $ph; }
        if (isset($b['items_text'])) { $set[] = 'items_text = ?'; $args[] = cut((string)$b['items_text'], 4000); }
        if (isset($b['items']) && is_array($b['items'])) { $set[] = 'items = ?'; $args[] = json_encode(array_slice($b['items'], 0, 50), JSON_UNESCAPED_UNICODE); }
        foreach (['fee', 'total', 'subtotal', 'discount'] as $f) { if (isset($b[$f])) { $v = (float)$b[$f]; if ($v < 0 || $v > 10000000) out(422, ['error' => 'invalid_amount']); $set[] = "$f = ?"; $args[] = $v; } }
        if (!$set || $id === '') out(422, ['error' => 'nothing_to_update']);
        $args[] = $id;
        db()->prepare('UPDATE orders SET ' . implode(', ', $set) . ' WHERE id = ?')->execute($args);
        if ($oldRow) {
            if (isset($b['status']) && $b['status'] !== $oldRow['status']) audit('order.status', $id, ['from' => $oldRow['status'], 'to' => $b['status']] + ($b['status'] === 'annulee' && preg_match('/❌سبب:(\S+)/u', (string)$oldRow['note'] . ' ' . (string)($b['note'] ?? ''), $rm) ? ['reason' => $rm[1]] : []));
            if (isset($b['note']) && callMarks(cut($b['note'], 500)) !== callMarks((string)$oldRow['note'])) audit('order.call', $id, ['from' => callMarks((string)$oldRow['note']), 'to' => callMarks(cut($b['note'], 500))]);
            if ($editKeys) audit('order.edit', $id);
        }
        out(200, ['ok' => true]);

    case 'order_delete':
        needPerm('orders.delete');
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $b = body(); $id = (string)($b['id'] ?? '');
        if ($id === '') out(422, ['error' => 'nothing_to_delete']);
        db()->prepare('DELETE FROM orders WHERE id = ?')->execute([$id]);
        audit('order.delete', $id);
        out(200, ['ok' => true]);

    case 'presence':
        needPerm('analytics');
        $st = db()->prepare('SELECT page, COUNT(*) c FROM presence WHERE seen_at > ? GROUP BY page'); $st->execute([time() - 75]);
        $by = []; $now = 0; foreach ($st->fetchAll() as $r) { $by[$r['page']] = (int)$r['c']; $now += (int)$r['c']; }
        out(200, ['ok' => true, 'now' => $now, 'byPage' => $by ?: new stdClass]);

    case 'analytics':
        needPerm('analytics');
        $d = db(); $day0 = strtotime('today');
        $map = function (string $sql, array $a = []) use ($d) { $st = $d->prepare($sql); $st->execute($a); $o = []; foreach ($st->fetchAll() as $r) $o[$r['k']] = (int)$r['c']; return $o ?: new stdClass; };
        out(200, ['ok' => true,
            'total' => (int)$d->query('SELECT COUNT(*) FROM visits')->fetchColumn(),
            'unique' => (int)$d->query('SELECT COUNT(*) FROM visits WHERE is_new = 1')->fetchColumn(),
            'today' => (int)$d->query('SELECT COUNT(*) FROM visits WHERE created_at >= ' . $day0)->fetchColumn(),
            'pages' => $map('SELECT page k, COUNT(*) c FROM visits GROUP BY page'),
            'todayPages' => $map('SELECT page k, COUNT(*) c FROM visits WHERE created_at >= ? GROUP BY page', [$day0]),
            'days' => $map("SELECT strftime('%Y-%m-%d', created_at, 'unixepoch') k, COUNT(*) c FROM visits WHERE created_at > ? GROUP BY 1", [time() - 30 * 86400])]);

    case 'questions':
        if (!$isAdmin) out(401, ['error' => 'unauthorized']);
        $rows = db()->query("SELECT * FROM questions WHERE status = 'new' ORDER BY count DESC, last_at DESC LIMIT 500")->fetchAll();
        out(200, ['ok' => true, 'questions' => array_map(fn($r) => ['id' => (int)$r['id'], 'q' => $r['question'], 'count' => (int)$r['count'], 'pages' => json_decode($r['pages'], true) ?: [], 'lang' => $r['lang'], 'last' => iso((int)$r['last_at'])], $rows)]);

    case 'question_resolve':
        if (!$isAdmin) out(401, ['error' => 'unauthorized']);
        if ($method !== 'POST') out(405, ['error' => 'method']);
        db()->prepare("UPDATE questions SET status = 'done' WHERE id = ?")->execute([(int)(body()['id'] ?? 0)]);
        out(200, ['ok' => true]);

    case 'update_check':
        if (!$isAdmin) out(401, ['error' => 'unauthorized']);
        $c = updConfig();
        $cur = updCurrentVersion($root);
        if (!$c) out(200, ['ok' => true, 'enabled' => false, 'current' => $cur]);
        try { $m = updFetchManifest($c); }
        catch (Throwable $e) { out(200, ['ok' => true, 'enabled' => true, 'current' => $cur, 'error' => $e->getMessage()]); }
        ensureData($dataDir);
        $hasBackup = (glob("$dataDir/backups/code-*.zip") ?: []) !== [];
        out(200, ['ok' => true, 'enabled' => true, 'current' => $cur, 'latest' => $m['version'], 'available' => version_compare($m['version'], $cur, '>'),
                  'notes' => cut($m['notes'] ?? '', 2000), 'released' => cut($m['released'] ?? '', 40), 'canRollback' => $hasBackup]);

    case 'update_apply':
        if (!$isAdmin) out(401, ['error' => 'unauthorized']);
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $c = updConfig(); if (!$c) out(400, ['error' => 'updates_disabled']);
        if (!class_exists('ZipArchive')) out(500, ['error' => 'zip_missing']);
        ensureData($dataDir);
        $lock = fopen("$dataDir/update.lock", 'c'); if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) out(409, ['error' => 'busy']);
        try {
            $cur = updCurrentVersion($root);
            $m = updFetchManifest($c);                                            // التوقيع يُتحقق منه من جديد؛ لا نثق بشيء من المتصفح
            if (!version_compare($m['version'], $cur, '>')) throw new RuntimeException('not_newer');
            $zipData = updHttpGet(rtrim($c['channel'], '/') . '/' . $m['url']);
            if (strlen($zipData) !== (int)$m['size'] || !hash_equals($m['sha256'], hash('sha256', $zipData))) throw new RuntimeException('hash_mismatch');
            $tmpZip = "$dataDir/incoming.zip"; file_put_contents($tmpZip, $zipData, LOCK_EX);
            $z = new ZipArchive(); if ($z->open($tmpZip) !== true) throw new RuntimeException('bad_zip');
            $files = [];
            for ($i = 0; $i < $z->numFiles; $i++) {
                $n = $z->getNameIndex($i);
                if (str_ends_with($n, '/')) continue;
                if ($n === 'version.json') continue;                              // يُكتب من البيان الموقَّع لا من الحزمة
                if (!updAllowed($n)) throw new RuntimeException('forbidden_path');
                $d = $z->getFromIndex($i); if ($d === false || strlen($d) > 3 * 1048576) throw new RuntimeException('bad_entry');
                $files[$n] = $d;
            }
            $z->close(); @unlink($tmpZip);
            if (!$files) throw new RuntimeException('empty_update');
            [$name, $wa] = updSiteIdentity($root);
            if (!$name || !$wa || !preg_match('/^[\p{L}\p{N} .&-]+$/u', (string)$name)) throw new RuntimeException('identity_unreadable');
            foreach ($files as $n => $d) {                                         // أعد اسم المتجر ورقم واتساب الحقيقيين مكان القيم الافتراضية
                if (preg_match('/\.(html|js)$/', $n)) $files[$n] = str_replace([UPD_PLACEHOLDER_NAME, UPD_PLACEHOLDER_WA], [$name, $wa], $d);
                if (str_ends_with($n, '.php') && !updSyntaxOk($files[$n])) throw new RuntimeException('php_syntax');
            }
            /* نسخة احتياطية للملفات التي ستُستبدل */
            $bk = new ZipArchive(); $bkPath = "$dataDir/backups/code-" . date('Ymd-His') . '-v' . $cur . '.zip'; @mkdir(dirname($bkPath), 0750, true);
            if ($bk->open($bkPath, ZipArchive::CREATE) !== true) throw new RuntimeException('backup_failed');
            foreach (array_keys($files) as $n) if (is_file("$root/$n")) $bk->addFile("$root/$n", $n);
            $bk->addFromString('meta.json', json_encode(['version' => $cur])); $bk->close();
            $olds = glob("$dataDir/backups/code-*.zip") ?: []; sort($olds); foreach (array_slice($olds, 0, max(0, count($olds) - 3)) as $o) @unlink($o);
            /* الكتابة: api/index.php أخيراً حتى لا ينقطع التحديث لو فشل شيء قبله */
            $last = $files['api/index.php'] ?? null; unset($files['api/index.php']);
            foreach ($files as $n => $d) updReplaceFile("$root/$n", $d);
            if ($last !== null) updReplaceFile("$root/api/index.php", $last);
            updReplaceFile("$root/version.json", json_encode(['version' => $m['version']]) . "\n");
            @unlink("$dataDir/update-cache.json");
            flock($lock, LOCK_UN);
            out(200, ['ok' => true, 'version' => $m['version'], 'files' => count($files) + ($last !== null ? 1 : 0)]);
        } catch (Throwable $e) {
            @unlink("$dataDir/incoming.zip"); flock($lock, LOCK_UN);
            out(422, ['error' => $e->getMessage()]);
        }

    case 'update_rollback':
        if (!$isAdmin) out(401, ['error' => 'unauthorized']);
        if ($method !== 'POST') out(405, ['error' => 'method']);
        if (!class_exists('ZipArchive')) out(500, ['error' => 'zip_missing']);
        $baks = glob("$dataDir/backups/code-*.zip") ?: []; sort($baks);
        if (!$baks) out(404, ['error' => 'no_backup']);
        $path = end($baks); $z = new ZipArchive();
        if ($z->open($path) !== true) out(500, ['error' => 'bad_backup']);
        $meta = json_decode((string)$z->getFromName('meta.json'), true); $ver = $meta['version'] ?? null;
        if (!$ver || !preg_match('/^\d+\.\d+\.\d+$/', (string)$ver)) out(500, ['error' => 'bad_backup']);
        $files = [];
        for ($i = 0; $i < $z->numFiles; $i++) { $n = $z->getNameIndex($i); if ($n === 'meta.json') continue; if (!updAllowed($n)) out(500, ['error' => 'forbidden_path']); $files[$n] = (string)$z->getFromIndex($i); }
        $z->close();
        $last = $files['api/index.php'] ?? null; unset($files['api/index.php']);
        foreach ($files as $n => $d) updReplaceFile("$root/$n", $d);
        if ($last !== null) updReplaceFile("$root/api/index.php", $last);
        updReplaceFile("$root/version.json", json_encode(['version' => $ver]) . "\n");
        @rename($path, $path . '.used');
        out(200, ['ok' => true, 'version' => $ver]);

    /* وحدة تجميع شركات التوصيل (shipping/): تفعيل الشركات بمفاتيح التاجر (مشفّرة) وإرسال/تتبع/إلغاء الطرود. للمدير فقط عدا webhook الموحَّد (يُصادَق عليه بالسرّ في الرابط) */
    case 'ship_carriers': case 'ship_connect': case 'ship_disconnect': case 'ship_send': case 'ship_track': case 'ship_cancel': case 'ship_label': case 'ship_ping': case 'ship_unknown': case 'ship_calibrate': case 'ship_fixes': case 'ship_webhook':
        $shipLib = is_file(__DIR__ . '/shipping/integration.php') ? __DIR__ . '/shipping/integration.php' : (is_file(__DIR__ . '/../shipping/integration.php') ? __DIR__ . '/../shipping/integration.php' : '');
        if ($shipLib === '') out(501, ['error' => 'ship_not_installed']);
        if ($route === 'ship_webhook') {
            rateLimit('shwh' . clientIp(), 600, 60);
            if ($method === 'GET' && isset($_GET['subscribe'], $_GET['crc_token'])) { http_response_code(200); header('Content-Type: text/plain; charset=utf-8'); echo (string)$_GET['crc_token']; exit; }   // تحقق CRC من الشركة
        } else {
            needPerm('ship');
            rateLimit('sh' . clientIp(), 120, 60);
        }
        require_once $shipLib;
        [$shCode, $shBody] = shipx_route($route, $method, $method === 'POST' ? body() : [], $dataDir, db());
        out($shCode, $shBody);

    /* وسيط شركات التوصيل (إرسال الطرود وتتبع الحالات) — للمدير فقط. يمنع الوصول إلى عناوين داخلية (SSRF). */
    case 'courier':
        if (!$isAdmin) out(401, ['error' => 'unauthorized']);
        if ($method !== 'POST') out(405, ['error' => 'method']);
        $b = body(); $url = (string)($b['url'] ?? ''); $m = strtoupper((string)($b['method'] ?? 'GET'));
        if (!in_array($m, ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], true)) out(400, ['error' => 'method']);
        $pu = parse_url($url); $host = (string)($pu['host'] ?? ''); $sc = (string)($pu['scheme'] ?? '');
        $localOk = !empty($cfg['allow_local_courier']) && in_array($host, ['127.0.0.1', 'localhost'], true) && $sc === 'http';
        if ($host === '' || ($sc !== 'https' && !$localOk)) out(400, ['error' => 'insecure_url']);
        $ip = filter_var($host, FILTER_VALIDATE_IP) ? $host : gethostbyname($host);
        if (!filter_var($ip, FILTER_VALIDATE_IP)) out(400, ['error' => 'dns_failed']);
        if (!$localOk && !filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) out(400, ['error' => 'private_address']);
        $hdr = [];
        foreach ((array)($b['headers'] ?? []) as $k => $v) { if (is_string($k) && preg_match('/^[A-Za-z0-9-]{1,40}$/', $k) && !preg_match("/[\r\n]/", (string)$v)) $hdr[] = "$k: $v"; }
        if (!function_exists('curl_init')) out(500, ['error' => 'curl_missing']);
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => false, CURLOPT_TIMEOUT => 25, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_MAXFILESIZE => !empty($b['binary']) ? 8388608 : 2097152,
            CURLOPT_USERAGENT => 'store-courier', CURLOPT_CUSTOMREQUEST => $m, CURLOPT_HTTPHEADER => $hdr, CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2]);
        if ($m !== 'GET' && isset($b['body'])) curl_setopt($ch, CURLOPT_POSTFIELDS, (string)$b['body']);
        $resp = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE); curl_close($ch);
        if ($resp === false) out(502, ['error' => 'upstream_failed']);
        if (!empty($b['binary'])) out(200, ['ok' => true, 'status' => $code, 'b64' => base64_encode((string)$resp)]);      // ملفات ثنائية (PDF بوردرو)
        out(200, ['ok' => true, 'status' => $code, 'body' => substr((string)$resp, 0, 200000)]);

    case 'file':
        /* قراءة ملفين فقط للموظف: المدفوعات (صلاحية المالية) وملاحظات العملاء (صلاحية العملاء)؛ بقية الملفات والكتابة للمالك */
        if (!$isAdmin) {
            $fp = (string)($_GET['path'] ?? '');
            $okRead = $method === 'GET' && (($fp === 'assets/data/payments.json' && can('finance')) || ($fp === 'assets/data/customers.json' && can('customers')));
            if (!$okRead) needOwner();
        }
        if ($method === 'GET') {
            $p = (string)($_GET['path'] ?? '');
            if (!allowedPath($p)) out(400, ['error' => 'path_not_allowed']);
            $full = "$root/$p";
            if (!is_file($full)) out(404, ['error' => 'not_found']);
            $c = (string)file_get_contents($full);
            out(200, ['sha' => sha1($c), 'content' => base64_encode($c)]);
        }
        if ($method === 'PUT') {
            $b = body();
            $p = (string)($b['path'] ?? '');
            if (!allowedPath($p)) out(400, ['error' => 'path_not_allowed']);
            $data = base64_decode((string)($b['content'] ?? ''), true);
            if ($data === false) out(400, ['error' => 'bad_content']);
            if (isImagePath($p)) {
                if (strlen($data) > ((int)($cfg['max_upload_mb'] ?? 8)) * 1048576) out(413, ['error' => 'too_large']);
                $mime = (new finfo(FILEINFO_MIME_TYPE))->buffer($data);
                if (!in_array($mime, ['image/webp', 'image/png', 'image/jpeg', 'image/gif'], true)) out(415, ['error' => 'not_an_image']);
            }
            $full = "$root/$p";
            $exists = is_file($full);
            if ($exists) {
                $cur = (string)file_get_contents($full);
                if (!empty($b['sha']) && !hash_equals(sha1($cur), (string)$b['sha'])) out(409, ['error' => 'conflict']);
                /* نسخة احتياطية قبل الاستبدال (آخر 10 لكل ملف) */
                $bd = "$dataDir/backups/" . md5($p);
                ensureData($dataDir); @mkdir($bd, 0750, true);
                file_put_contents("$bd/" . date('Ymd-His') . '.bak', $cur);
                $olds = glob("$bd/*.bak") ?: []; sort($olds);
                foreach (array_slice($olds, 0, max(0, count($olds) - 10)) as $o) @unlink($o);
            } elseif (!empty($b['sha'])) {
                out(409, ['error' => 'conflict']);
            }
            @mkdir(dirname($full), 0755, true);
            $tmp = $full . '.tmp' . bin2hex(random_bytes(4));
            if (file_put_contents($tmp, $data, LOCK_EX) === false || !rename($tmp, $full)) { @unlink($tmp); out(500, ['error' => 'write_failed']); }
            out(200, ['content' => ['path' => $p, 'sha' => sha1($data)]]);
        }
        out(405, ['error' => 'method']);

    default:
        out(404, ['error' => 'unknown_route']);
}
