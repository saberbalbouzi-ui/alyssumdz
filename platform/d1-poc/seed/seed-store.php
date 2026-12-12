<?php
declare(strict_types=1);
/* يبذر متجر PHP اختبارياً ببيانات اصطناعية 100% بحجم متجر نموذجي (لا بيانات حقيقية، لا أسرار).
   الاستعمال:  php seed-store.php <مجلد_الموقع> <typical|large|small> [منفذ_الخادم]
   - الخطوة 1: عبر واجهة HTTP الحقيقية (index.php) ← طلبات عامة ويدوية، تسجيل زبائن، أكواد تخفيض، أسئلة، زيارات، موظف (تثبت أن الصفوف تُنتَج بالمسار الحقيقي).
   - الخطوة 2: بذر كمّي مباشر بـPDO بنفس أشكال الصفوف (JSON العربي والوسوم 🚚/📞/🧰) داخل معاملة واحدة للسرعة.
   - الخطوة 3: ملفات الموقع التي تحمل «المنتجات» (assets/js/data.js) تُولَّد لقياس حجمها (المنتجات ليست في SQLite). */
mt_srand(20261211);
[$_, $site, $profile] = array_pad($argv, 3, null); $port = (int)($argv[3] ?? 8765);
if (!$site || !is_dir("$site/api/_data")) { fwrite(STDERR, "مجلد الموقع غير صالح\n"); exit(2); }
$P = ['small' => ['prod' => 50, 'orders' => 500, 'cust' => 150, 'visits' => 20000, 'promo' => 40, 'audit' => 2000, 'q' => 40],
      'typical' => ['prod' => 200, 'orders' => 5000, 'cust' => 1500, 'visits' => 150000, 'promo' => 300, 'audit' => 20000, 'q' => 200],
      'large' => ['prod' => 1000, 'orders' => 50000, 'cust' => 15000, 'visits' => 1500000, 'promo' => 3000, 'audit' => 200000, 'q' => 1000]][$profile ?? 'typical'] ?? null;
if (!$P) { fwrite(STDERR, "profile: small|typical|large\n"); exit(2); }

/* ── 1) عبر HTTP الحقيقي ── */
$B = "http://127.0.0.1:$port/api/index.php"; $jar = sys_get_temp_dir() . '/seedjar_' . getmypid();
function call(string $url, string $route, ?array $body, string $jar, string $method = 'POST'): array {
    $ch = curl_init("$url?r=$route"); curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_COOKIEJAR => $jar, CURLOPT_COOKIEFILE => $jar, CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => ['X-Requested-With: XMLHttpRequest', 'Content-Type: application/json'], CURLOPT_TIMEOUT => 20]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE));
    $r = curl_exec($ch); $c = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE); curl_close($ch); return [$c, json_decode((string)$r, true) ?? ['raw' => $r]];
}
[$c, $j] = call($B, 'login', ['password' => 'TestPass12345'], $jar); if ($c !== 200) { fwrite(STDERR, "login فشل $c\n"); exit(3); }
$httpOk = 0; $httpFail = 0;
$wil = ['الجزائر', 'وهران', 'قسنطينة', 'سطيف', 'عنابة', 'تيزي وزو', 'تلمسان', 'بجاية', 'باتنة', 'البليدة', 'ورقلة', 'بسكرة', 'مستغانم', 'الشلف', 'غرداية'];
$com = ['باب الزوار', 'بئر الجير', 'الخروب', 'العلمة', 'البوني', 'عزازقة', 'مغنية', 'أقبو', 'عين التوتة', 'بوفاريك', 'حاسي مسعود', 'الحراش', 'سيدي بلعباس', 'القبة', 'براقي'];
$fn = ['محمد', 'أحمد', 'ليلى', 'أمينة', 'سلمى', 'ريم', 'كريم', 'نور الدين', 'سعاد', 'هشام', 'وفاء', 'يوسف', 'إيمان', 'طارق', 'خديجة', 'عبد الرحمن', 'فاطمة الزهراء', 'مريم', 'إسماعيل', 'زينب'];
$ln = ['بن عمر', 'بوزيد', 'قاسمي', 'فلاح', 'مرابط', 'حداد', 'بلقاسم', 'عمراني', 'شريف', 'زروقي', 'سعدي', 'بن علي', 'بوعلام', 'مداني', 'ختال', 'لعمارة'];
$ph = fn() => '0' . ['5', '6', '7'][mt_rand(0, 2)] . str_pad((string)mt_rand(0, 99999999), 8, '0', STR_PAD_LEFT);
$nm = fn() => $fn[mt_rand(0, count($fn) - 1)] . ' ' . $ln[mt_rand(0, count($ln) - 1)];
$prods = [];
for ($i = 1; $i <= $P['prod']; $i++) $prods[] = ['slug' => 'prod-' . $i, 'title' => 'منتج رقم ' . $i . ' — ' . ['عسل السدر', 'زيت الزيتون', 'قطرات التركيز', 'كريم الوجه', 'شاي أعشاب', 'عطر الورد'][$i % 6], 'price' => (float)(round(mt_rand(8, 120) * 50)), 'stock' => mt_rand(0, 300)];

/* طلبات عامة (حدّ 20/ساعة لكل IP) ثم يدوية عبر المدير */
for ($i = 0; $i < 60; $i++) {
    $pr = $prods[mt_rand(0, count($prods) - 1)]; $q = mt_rand(1, 3); $sub = $pr['price'] * $q; $fee = (float)(mt_rand(4, 12) * 100);
    $o = ['name' => $nm(), 'phone' => $ph(), 'wilaya' => $wil[mt_rand(0, 14)], 'commune' => $com[mt_rand(0, 14)], 'dtype' => ['home', 'stop'][mt_rand(0, 1)], 'items' => [['slug' => $pr['slug'], 'title' => $pr['title'], 'qty' => $q, 'price' => $pr['price']]], 'subtotal' => $sub, 'fee' => $fee, 'total' => $sub + $fee, 'extra' => ['address' => 'حي ' . mt_rand(1, 400) . ' مسكن', 'src' => 'fb']];
    if ($i >= 19) $o['manual'] = true;
    [$c] = call($B, 'order', ['order' => $o], $jar); $c === 200 ? $httpOk++ : $httpFail++;
}
for ($i = 0; $i < 25; $i++) { [$c] = call($B, 'customer_register', ['phone' => $ph(), 'name' => $nm(), 'password' => 'secret' . $i, 'wilaya' => $wil[mt_rand(0, 14)]], $jar); $c === 200 ? $httpOk++ : $httpFail++; }
[$c, $j] = call($B, 'kv', ['k' => 'welcome', 'v' => ['enabled' => true, 'register' => ['type' => 'percent', 'value' => 10, 'minOrder' => 0, 'days' => 14]]], $jar); $c === 200 ? $httpOk++ : $httpFail++;
for ($i = 0; $i < 15; $i++) { [$c] = call($B, 'promo_create', ['phone' => $ph(), 'type' => 'percent', 'value' => 10, 'days' => 30], $jar); $c === 200 ? $httpOk++ : $httpFail++; }
for ($i = 0; $i < 20; $i++) { [$c] = call($B, 'question', ['q' => 'هل المنتج رقم ' . ($i % 7) . ' متوفر بالجزائر العاصمة؟', 'page' => 'p/prod-' . $i, 'lang' => 'ar'], $jar); $c === 200 ? $httpOk++ : $httpFail++; }
for ($i = 0; $i < 40; $i++) { [$c] = call($B, 'hit', ['page' => ['home', 'shop', 'p/prod-1'][$i % 3], 'vid' => 'v' . ($i % 9), 'isNew' => $i % 4 === 0], $jar); $c === 200 ? $httpOk++ : $httpFail++; }
[$c] = call($B, 'team', ['action' => 'create', 'user' => 'agent1', 'name' => 'وكيل 1', 'role' => 'agent', 'password' => 'agentpass12345'], $jar); $c === 200 ? $httpOk++ : $httpFail++;
[$c] = call($B, 'team', ['action' => 'create', 'user' => 'wh1', 'name' => 'مخزن', 'role' => 'warehouse', 'password' => 'warehouse12345'], $jar); $c === 200 ? $httpOk++ : $httpFail++;
echo "HTTP seed: ok=$httpOk fail=$httpFail\n";

/* ── 2) البذر الكمّي ── */
$db = new PDO('sqlite:' . "$site/api/_data/store.db", null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$db->exec('PRAGMA busy_timeout=8000; PRAGMA foreign_keys=ON');
$existing = (int)$db->query('SELECT COUNT(*) FROM orders')->fetchColumn(); $now = time();
$db->beginTransaction();
$st = ['nouvelle' => 18, 'confirmee' => 15, 'expediee' => 12, 'livree' => 40, 'annulee' => 10, 'echec' => 5]; $pool = []; foreach ($st as $k => $w) for ($i = 0; $i < $w; $i++) $pool[] = $k;
$ins = $db->prepare('INSERT INTO orders (id, created_at, name, phone, wilaya, commune, dtype, desk, items_text, items, subtotal, fee, total, coupon, discount, extra, status, note, customer_id, ip_hash, ship_raw, ship_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
$nOrders = $P['orders'] - $existing; $ids = [];
for ($i = 0; $i < $nOrders; $i++) {
    $nl = mt_rand(1, 3); $items = []; $lines = []; $sub = 0.0;
    for ($k = 0; $k < $nl; $k++) { $pr = $prods[mt_rand(0, count($prods) - 1)]; $q = mt_rand(1, 3); $sub += $pr['price'] * $q; $items[] = ['slug' => $pr['slug'], 'title' => $pr['title'], 'qty' => $q, 'price' => $pr['price']]; $lines[] = $pr['title'] . ' ×' . $q . ' = ' . round($pr['price'] * $q) . ' DA'; }
    $fee = (float)(mt_rand(4, 12) * 100); $disc = mt_rand(0, 9) === 0 ? 200.0 : 0.0; $stt = $pool[mt_rand(0, count($pool) - 1)]; $ts = $now - mt_rand(0, 400 * 86400);
    $note = ''; $raw = null; $sat = null;
    if (in_array($stt, ['confirmee', 'expediee', 'livree'], true)) { $trk = 'yal-' . strtoupper(bin2hex(random_bytes(4))); $note = ($stt !== 'confirmee' || mt_rand(0, 1) ? '📞' . mt_rand(1, 3) . ' ' : '') . "🚚yalidine:$trk" . ($stt === 'confirmee' && mt_rand(0, 1) ? ' 🧰@' . gmdate('Y-m-d', $ts) : ''); if ($stt !== 'confirmee') { $raw = ['Expédié', 'En livraison', 'Livré'][mt_rand(0, 2)]; $sat = $ts + 3600; } }
    if ($stt === 'annulee') $note = '❌سبب:' . ['لارد', 'مكرر', 'غالي'][mt_rand(0, 2)];
    $id = 'S' . gmdate('ymd', $ts) . '-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 5)); if (isset($ids[$id])) { $id .= $i; } $ids[$id] = 1;
    $ins->execute([$id, $ts, $nm(), $ph(), $wil[mt_rand(0, 14)], $com[mt_rand(0, 14)], ['home', 'stop'][mt_rand(0, 1)], '', implode("\n", $lines), json_encode($items, JSON_UNESCAPED_UNICODE), $sub, $fee, $sub + $fee - $disc, $disc > 0 ? 'PROMO10' : null, $disc, json_encode(['address' => 'حي ' . mt_rand(1, 400), 'src' => ['fb', 'tt', 'ig'][mt_rand(0, 2)]], JSON_UNESCAPED_UNICODE), $stt, $note, mt_rand(0, 3) === 0 ? mt_rand(1, $P['cust']) : null, substr(hash('sha256', (string)mt_rand(1, 3000)), 0, 24), $raw, $sat]);
}
$c = $db->prepare('INSERT OR IGNORE INTO customers (phone, name, wilaya, commune, pass_hash, created_at) VALUES (?,?,?,?,?,?)'); $hash = password_hash('seedpass', PASSWORD_DEFAULT, ['cost' => 4]);
$ncu = (int)$db->query('SELECT COUNT(*) FROM customers')->fetchColumn(); for ($i = 0; $ncu + $i < $P['cust'] && $i < $P['cust'] * 2; $i++) { $c->execute([$ph(), $nm(), $wil[mt_rand(0, 14)], $com[mt_rand(0, 14)], $hash, $now - mt_rand(0, 300 * 86400)]); if ($c->rowCount() === 0) { continue; } }
$cs = $db->prepare('INSERT OR IGNORE INTO customer_sessions (token_hash, customer_id, created_at) VALUES (?,?,?)'); for ($i = 0; $i < (int)($P['cust'] * 0.6); $i++) $cs->execute([hash('sha256', 'tok' . $i), mt_rand(1, $P['cust']), $now - mt_rand(0, 170 * 86400)]);
$cf = $db->prepare('INSERT INTO customer_fails (phone, at) VALUES (?,?)'); for ($i = 0; $i < 60; $i++) $cf->execute([$ph(), $now - mt_rand(0, 86000)]);
$pc = $db->prepare('INSERT OR IGNORE INTO promo_codes (code, phone, type, value, min_order, expires, used_order, used_at, created, kind, product) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
for ($i = 0; $i < $P['promo']; $i++) { $used = mt_rand(0, 3) === 0; $pc->execute(['BACK-' . strtoupper(bin2hex(random_bytes(3))), $ph(), ['percent', 'fixed', 'freeship'][mt_rand(0, 2)], mt_rand(5, 20), 0, $now + mt_rand(-10, 30) * 86400, $used ? 'S-USED-' . $i : null, $used ? $now - 86400 : null, $now - 5 * 86400, null, null]); }
$v = $db->prepare('INSERT INTO visits (page, vid, is_new, created_at) VALUES (?,?,?,?)'); $pg = ['home', 'shop', 'cart', 'p/prod-1', 'p/prod-2', 'p/prod-3', 'lp/offer-1'];
for ($i = 0; $i < $P['visits']; $i++) $v->execute([$pg[mt_rand(0, 6)], 'v' . mt_rand(1, 40000), mt_rand(0, 4) === 0 ? 1 : 0, $now - mt_rand(0, 395 * 86400)]);
$a = $db->prepare('INSERT INTO audit_log (at, actor, role, action, ref, detail) VALUES (?,?,?,?,?,?)'); $acts = ['order.status', 'order.call', 'order.edit', 'login', 'order.packed'];
for ($i = 0; $i < $P['audit']; $i++) { $ac = $acts[mt_rand(0, 4)]; $a->execute([$now - mt_rand(0, 200 * 86400), ['owner', 'agent1', 'wh1'][mt_rand(0, 2)], 'owner', $ac, 'S' . mt_rand(100000, 999999) . '-AB', json_encode($ac === 'order.status' ? ['from' => 'nouvelle', 'to' => 'confirmee'] : new stdClass, JSON_UNESCAPED_UNICODE)]); }
$q = $db->prepare('INSERT OR IGNORE INTO questions (question, norm, count, pages, lang, last_at) VALUES (?,?,?,?,?,?)'); for ($i = 0; $i < $P['q']; $i++) $q->execute(["هل المنتج {$i} يشحن إلى ولاية رقم {$i}؟", "هل المنتج {$i} يشحن الى ولاية رقم {$i}", mt_rand(1, 9), '["p/prod-1"]', 'ar', $now - mt_rand(0, 90 * 86400)]);
$w = $db->prepare('INSERT INTO webhook_log (ts, tracking, raw, result, payload) VALUES (?,?,?,?,?)'); for ($i = 0; $i < 100; $i++) $w->execute([$now - $i * 600, 'yal-' . $i, 'En livraison', 'no_change', json_encode(['type' => 'parcel_status_updated', 'data' => [['tracking' => 'yal-' . $i, 'last_status' => 'En livraison']]])]);
/* صفوف «خطرة» للتصدير/الاستيراد (تظهر في الواقع): حمولة webhook منسَّقة بـ150+ سطراً (حدّ عمق التعبير 100 في .dump)، ملاحظة بها اقتباسات/CRLF/إيموجي/تشكيل، نص عربي طويل */
$pretty = json_encode(['type' => 'parcel_status_updated', 'data' => array_map(fn($i) => ['tracking' => "yal-P$i", 'last_status' => 'En livraison', 'note' => "سطر $i"], range(1, 60))], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
$w->execute([$now, 'yal-PRETTY', 'En livraison', 'no_change', $pretty]);
$db->prepare('INSERT INTO orders (id, created_at, name, phone, items_text, items, subtotal, fee, total, note, extra) VALUES (?,?,?,?,?,?,?,?,?,?,?)')->execute(['HAZARD-1', $now, "عبد الله \"بن\" عمر 'x'", '0550123456', "منتج ×2 = 3200 DA\nمنتج آخر ×1 = 1500 DA\r\nثالث", '[{"slug":"a","title":"عَسَلُ السِّدْرِ ✨","qty":1,"price":3200.5}]', 3200.5, 400, 3600.5, "📞2 🚚yalidine:yal-H1 'quote' \"dq\" back\\slash 100% _under ؟ \r\n tab\t end", '{"address":"حي 5 \\ \"x\"","k":"\u00e9"}']);
$rl = $db->prepare('INSERT INTO rl (k, t) VALUES (?,?)'); for ($i = 0; $i < 400; $i++) $rl->execute(['hit' . mt_rand(1, 30), $now - mt_rand(0, 7000)]);
$pr = $db->prepare('INSERT INTO presence (vid, page, seen_at) VALUES (?,?,?) ON CONFLICT(vid) DO UPDATE SET page=excluded.page, seen_at=excluded.seen_at'); for ($i = 0; $i < 30; $i++) $pr->execute(['pv' . $i, 'home', $now - mt_rand(0, 70)]);
/* admin_kv: مفاتيح لوحة التحكم (JSON أكبر): سجلّ المخزون وأسعار التكلفة */
$kv = $db->prepare('INSERT INTO admin_kv (k, v, updated) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, updated=excluded.updated');
$costs = []; foreach ($prods as $p) $costs[$p['slug']] = ['cost' => $p['price'] * 0.55, 'pack' => 30]; $kv->execute(['costs', json_encode($costs, JSON_UNESCAPED_UNICODE), $now]);
$slog = []; for ($i = 0; $i < min(3000, $P['orders']); $i++) $slog[] = ['t' => $now - $i * 3600, 'slug' => $prods[$i % count($prods)]['slug'], 'd' => -mt_rand(1, 3), 'ref' => 'S-' . $i, 'why' => 'order']; $kv->execute(['stocklog', json_encode($slog, JSON_UNESCAPED_UNICODE), $now]);
$kv->execute(['stockcfg', json_encode(['since' => '2026-01-01T00:00:00.000Z'], JSON_UNESCAPED_UNICODE), $now]);
$kv->execute(['guard', json_encode(['antibot' => true, 'dup' => true, 'hours' => 24, 'phoneDz' => true]), $now]);
$kv->execute(['blocklist', json_encode(['phones' => ['0550000000'], 'names' => [], 'ip' => true]), $now]);
$kv->execute(['callgoal', json_encode(['daily' => 40]), $now]); $kv->execute(['webhook_secret', json_encode('SEEDSECRET'), $now]);
$db->commit();
$db->exec('PRAGMA wal_checkpoint(TRUNCATE)');

/* ── 3) shipping.sqlite (قاعدة ثانية): اتصالان مشفَّران عبر CredentialVault الحقيقي + شحنات وأحداث ── */
require_once "$site/api/shipping/src/autoload.php";
$kf = "$site/api/_data/ship.key"; putenv('APP_ENCRYPTION_KEY=' . trim((string)file_get_contents($kf)));
$vault = \Alyssum\Shipping\CredentialVault::fromEnv();
$sd = new PDO('sqlite:' . "$site/api/_data/shipping.sqlite", null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]); $sd->exec('PRAGMA foreign_keys = ON');
$sd->beginTransaction(); $g = gmdate('Y-m-d H:i:s');
foreach (['yalidine', 'zrexpress'] as $cc) { $sd->prepare('INSERT OR IGNORE INTO user_carriers (public_id,user_id,carrier_code,credentials_enc,key_id,base_url,webhook_token_hash,is_active,created_at,updated_at) VALUES (?,?,?,?,?,?,?,1,?,?)')->execute([bin2hex(random_bytes(12)), 1, $cc, $vault->encrypt(['apiId' => 'TEST', 'apiToken' => 'SYNTHETIC-' . $cc], "user:1|carrier:$cc"), 'k1', null, hash('sha256', 'x' . $cc), $g, $g]); }
$cids = array_column($sd->query('SELECT id FROM user_carriers')->fetchAll(), 'id'); $shn = (int)min(3000, $P['orders'] * 0.5);
$si = $sd->prepare('INSERT OR IGNORE INTO shipments (connection_id,user_id,order_ref,carrier_code,tracking,status,raw_status,cod_amount,last_event_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)');
$ei = $sd->prepare('INSERT OR IGNORE INTO shipment_events (shipment_id,raw_status,status,event_hash,created_at) VALUES (?,?,?,?,?)');
for ($i = 0; $i < $shn; $i++) { $si->execute([$cids[$i % 2], 1, 'S-REF-' . $i, $i % 2 ? 'zrexpress' : 'yalidine', 'trk-' . $i, ['pending', 'shipped', 'delivered', 'returned'][$i % 4], 'Expédié', mt_rand(20, 200) * 100, $g, $g]); $sid = (int)$sd->lastInsertId(); for ($k = 0; $k < 3; $k++) $ei->execute([$sid, 'raw' . $k, 'shipped', sha1("$i|$k"), $g]); }
/* ملف معايرة: حجم واقعي (بلديات مطابقة ≈ 1541 بلدية في كتالوجنا) */
$geo = json_decode((string)file_get_contents("$site/api/shipping/data/geo.json"), true); $prof = ['v' => 1, 'communes' => [], 'statuses' => [], 'warnings' => [], 'notes' => [], 'phase' => 'done', 'done' => true];
foreach ($geo as $k => $vv) { if (is_array($vv)) { foreach (array_slice($vv, 0, 80, true) as $ck => $cv) { $prof['communes']["$k:$ck"] = is_scalar($cv) ? $cv : json_encode($cv, JSON_UNESCAPED_UNICODE); } } }
$cp = $sd->prepare('INSERT OR REPLACE INTO carrier_profiles (connection_id, profile_json, updated_at) VALUES (?,?,?)'); foreach ($cids as $cid) $cp->execute([$cid, json_encode($prof, JSON_UNESCAPED_UNICODE), $g]);
$sd->commit(); $sd->exec('PRAGMA wal_checkpoint(TRUNCATE)');

/* ── 4) ملف data.js (المنتجات) لقياس حجمه ── */
$pj = array_map(fn($p) => ['slug' => $p['slug'], 'title' => $p['title'], 'price' => $p['price'], 'old' => round($p['price'] * 1.3), 'images' => ['assets/img/' . $p['slug'] . '/1.webp'], 'desc' => str_repeat('وصف المنتج بالتفصيل. ', 12), 'cat' => 'general', 'active' => true, 'stock' => $p['stock'], 'offers' => [['qty' => 1, 'price' => $p['price']]]], $prods);
@mkdir("$site/assets/js", 0755, true); file_put_contents("$site/assets/js/data.js", 'var CATEGORIES = [];' . "\nvar PRODUCTS = " . json_encode($pj, JSON_UNESCAPED_UNICODE) . ";\n");
@unlink($jar); echo "seeded profile=" . ($profile ?? 'typical') . " orders=" . (int)$db->query('SELECT COUNT(*) FROM orders')->fetchColumn() . "\n";
