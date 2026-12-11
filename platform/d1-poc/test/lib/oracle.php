<?php
declare(strict_types=1);
/* «الحَكَم»: ينفّذ خطوات SQL (JSON) على ملف SQLite عبر PDO الأصلي — أي نفس محرك حزمة PHP الإنتاجية — ويطبع النتائج JSON.
   الاستعمال: php oracle.php <db.sqlite> <steps.json>        (قراءة/كتابة على الملف الممرَّر فقط) */
$pdo = new PDO('sqlite:' . $argv[1], null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$pdo->exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
$steps = json_decode((string)file_get_contents($argv[2]), true); $out = [];
foreach ($steps as $s) {
    try {
        $st = $pdo->prepare($s['sql']); $st->execute($s['params'] ?? []);
        $isSel = (bool)preg_match('/^\s*(SELECT|PRAGMA|WITH)/i', $s['sql']);
        $out[] = ['ok' => true, 'rows' => $isSel ? $st->fetchAll() : [], 'changes' => $isSel ? 0 : $st->rowCount(), 'last' => preg_match('/^\s*INSERT/i', $s['sql']) ? (int)$pdo->lastInsertId() : 0];
    } catch (PDOException $e) { $m = $e->getMessage(); $out[] = ['ok' => false, 'unique' => str_contains($m, 'UNIQUE'), 'fk' => str_contains($m, 'FOREIGN KEY'), 'err' => substr($m, 0, 140)]; }
}
echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
