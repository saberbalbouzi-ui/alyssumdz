<?php
/* اختبار وحدة منطق حارس القاعدة (بلا خادم): تصنيف الاستجابة ودمج النتائج. يستخرج الدوال من api/index.php نفسه فيختبر الكود الفعلي لا نسخة منه. */
$src = file_get_contents(__DIR__ . '/../platform/php-edition/api/index.php'); $fails = 0; $n = 0;
foreach (['dataGuardEval', 'dataGuardMerge'] as $fn) { if (!preg_match('/^function ' . $fn . '\(.*?^}/ms', $src, $m)) { echo "✗ لم أجد $fn\n"; exit(1); } eval($m[0]); }
preg_match('/^const DATA_GUARD_RESUME_SECS = (\d+);/m', $src, $m); $resume = (int)($m[1] ?? 0);
function t(string $name, bool $ok): void { global $fails, $n; $n++; if (!$ok) $fails++; echo ($ok ? "✓ " : "✗ ") . $name . "\n"; }
$H = "SQLite format 3\0" . str_repeat("\0", 20);
t("200 + رأس SQLite = exposed", dataGuardEval(200, $H) === 'exposed');
t("206 + رأس SQLite = exposed", dataGuardEval(206, $H) === 'exposed');
t("200 بجسم HTML (صفحة خطأ مخصصة) = protected لا exposed", dataGuardEval(200, "<html>404</html>") === 'protected');
t("200 بجسم فارغ (index.html الفارغ) = protected", dataGuardEval(200, "") === 'protected');
foreach ([401, 403, 404, 405, 410] as $c) t("$c = protected", dataGuardEval($c, "") === 'protected');
foreach ([0, 301, 302, 429, 500, 502, 503, 504] as $c) t("$c = unknown (لا يُعدّ آمناً ولا يُغلق)", dataGuardEval($c, "") === 'unknown');
t("رأس SQLite مع 403 لا يعدّ exposed", dataGuardEval(403, $H) === 'protected');
t("الدمج: exposed + unknown ⟵ يبقى exposed (فشل الفحص لا يفتح الاستقبال)", dataGuardMerge(['state' => 'exposed'], 'unknown') === 'exposed');
t("الدمج: exposed + protected ⟵ protected (الإصلاح المُثبَت يفتح)", dataGuardMerge(['state' => 'exposed'], 'protected') === 'protected');
t("الدمج: exposed + exposed ⟵ exposed", dataGuardMerge(['state' => 'exposed'], 'exposed') === 'exposed');
t("الدمج: protected + unknown ⟵ unknown (تحذير لا إغلاق)", dataGuardMerge(['state' => 'protected'], 'unknown') === 'unknown');
t("الدمج: بلا سابق + unknown ⟵ unknown", dataGuardMerge(null, 'unknown') === 'unknown');
t("نافذة الاستئناف التلقائي ≤ 120 ثانية", $resume > 0 && $resume <= 120);
echo "\n" . ($n - $fails) . "/$n\n"; exit($fails ? 1 : 0);
