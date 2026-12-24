#!/usr/bin/env bash
# يختبر inventory/legacy-sites-kind-{inventory,checks}.sql على PostgreSQL 16 محلي مؤقت (socket فقط، بلا شبكة، **بلا أي قاعدة حية**) ببيانات اصطناعية.
# سيناريوهان: S1 = مخطط الحي اليوم (portal-core)، S2 = tenancy-core المرشحة (عمود lifecycle_managed). رمز الخروج 0 فقط إن نجح كل شيء.
set -u
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); SQLDIR=$(cd "$HERE/.." && pwd)
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}; D=${PGDIR:-/tmp/legacyinv-pg}; PORT=${PGPORT:-55548}
OUT="$HERE/out-legacy-inventory"; rm -rf "$OUT"; mkdir -p "$OUT"
stoppg() { [ -d "$D/data" ] && runuser -u postgres -- "$PGBIN/pg_ctl" -D "$D/data" -m immediate stop >/dev/null 2>&1; rm -rf "$D"; }
trap stoppg EXIT
startpg() { stoppg; mkdir -p "$D"; chown postgres:postgres "$D"; chmod 700 "$D"
  runuser -u postgres -- "$PGBIN/initdb" -D "$D/data" -A trust -U postgres >/dev/null || exit 9
  runuser -u postgres -- "$PGBIN/pg_ctl" -D "$D/data" -o "-p $PORT -k $D -c listen_addresses='' -c fsync=off" -l "$D/log" -w start >/dev/null || exit 9; }
ps_() { "$PGBIN/psql" -h "$D" -p "$PORT" -X -q -U postgres -d "$1" -At -v ON_ERROR_STOP=1 "${@:2}"; }
RC=0
for S in s1 s2; do
  startpg; "$PGBIN/psql" -h "$D" -p "$PORT" -X -q -U postgres -c "create database $S" || exit 9
  for f in "$HERE/base-live.sql" "$HERE/fidelity.sql" "$SQLDIR/portal-core.sql"; do ps_ $S -f "$f" > "$OUT/$S-$(basename "$f").log" 2>&1 || { echo "SETUP FAIL $S $f"; tail -4 "$OUT/$S-$(basename "$f").log"; exit 9; }; done
  [ $S = s2 ] && { ps_ $S -f "$SQLDIR/tenancy-core.sql" > "$OUT/$S-tenancy-core.log" 2>&1 || { echo "TENANCY-CORE FAIL"; tail -4 "$OUT/$S-tenancy-core.log"; exit 9; }; }
  ps_ $S -f "$HERE/t8-inventory-fixtures.sql" > "$OUT/$S-fixtures.log" 2>&1 || { echo "FIXTURES FAIL $S"; tail -6 "$OUT/$S-fixtures.log"; exit 9; }
  [ $S = s2 ] && ps_ $S -c "update public.saas_sites set lifecycle_managed = true where id = 'f0000000-0000-0000-0000-000000000002'"
  python3 -I "$HERE/check-legacy-inventory.py" --schema $S --sock "$D" --port "$PORT" --psql "$PGBIN/psql" --db $S --root "$SQLDIR/../.." 2>&1 | tee "$OUT/$S-check.txt"; [ ${PIPESTATUS[0]} = 0 ] || RC=1
done
echo "=== RC=$RC ==="; exit $RC
