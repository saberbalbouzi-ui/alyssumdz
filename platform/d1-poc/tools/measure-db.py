#!/usr/bin/env python3
"""يقيس قاعدة SQLite: الجداول والأعمدة والفهارس والعلاقات والصفوف وحجم كل جدول/فهرس (dbstat) وحجم الملف.
الاستعمال: measure-db.py <db> [<db2> ...]   ← JSON على stdout"""
import sqlite3, sys, json, os

def measure(path):
    c = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    q = lambda s, *a: c.execute(s, a).fetchall()
    out = {"file": os.path.basename(path), "file_bytes": os.path.getsize(path), "page_size": q("PRAGMA page_size")[0][0], "page_count": q("PRAGMA page_count")[0][0], "freelist": q("PRAGMA freelist_count")[0][0], "tables": {}, "indexes": []}
    try:
        sizes = {n: (b, p) for n, b, p in q("SELECT name, SUM(pgsize), COUNT(*) FROM dbstat GROUP BY name")}
    except sqlite3.Error:
        sizes = {}
    for (name, sql) in q("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"):
        cols = q(f'PRAGMA table_info("{name}")'); fks = q(f'PRAGMA foreign_key_list("{name}")'); rows = q(f'SELECT COUNT(*) FROM "{name}"')[0][0]
        idx = [(r[1], r[2]) for r in q(f'PRAGMA index_list("{name}")')]
        out["tables"][name] = {"rows": rows, "columns": len(cols), "foreign_keys": len(fks), "indexes": len(idx), "bytes_table": sizes.get(name, (None,))[0],
                               "bytes_indexes": sum((sizes.get(i, (0,))[0] or 0) for i, _ in idx), "autoinc": bool(sql and "AUTOINCREMENT" in sql.upper()), "fks": [f"{f[3]}->{f[2]}.{f[4]}" for f in fks]}
    for (n, t, sql) in q("SELECT name, tbl_name, sql FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%'"):
        out["indexes"].append({"name": n, "table": t, "partial": bool(sql and " WHERE " in sql.upper()), "unique": bool(sql and "UNIQUE" in sql.upper())})
    out["totals"] = {"tables": len(out["tables"]), "columns": sum(t["columns"] for t in out["tables"].values()), "rows": sum(t["rows"] for t in out["tables"].values()),
                     "explicit_indexes": len(out["indexes"]), "foreign_keys": sum(t["foreign_keys"] for t in out["tables"].values())}
    return out

if __name__ == "__main__":
    json.dump([measure(p) for p in sys.argv[1:]], sys.stdout, ensure_ascii=False, indent=1)
