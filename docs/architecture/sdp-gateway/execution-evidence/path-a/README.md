# أدلة المسار A (M1.P0) — إعادة هيكلة build.py

- `baseline-head.txt`: commit خط الأساس. `baseline-default.sha256` (113 ملفاً) و`baseline-custom-base.sha256` (SDP_BASE=https://example.test/x) = sha256 لمخرجات build.py القديم؛ `after-default.sha256` بعد الهيكلة (مطابقة).
- `verify-byte-identity.log`: diff -r، قوائم sha، --check (0 ثم 1 عند العبث)، الحتمية.
- `test-js-with-axe.log`: test.js الكامل مع axe (157 PASS / 0 FAIL).
إعادة التحقق: انظر `docs/architecture/SDP-GATEWAY-EXECUTION-RESULT.md`.
