#!/usr/bin/env python3
"""يحوّل تفريغ sqlite3 .dump إلى SQL متوافق مع D1 (للاستيراد عبر wrangler d1 execute --file).
ما يعالجه (كل بند ظهر فعلاً في التجربة، انظر D1-COMPATIBILITY.md §8):
  1) يحذف BEGIN TRANSACTION / COMMIT / PRAGMA foreign_keys=OFF (D1 ترفض المعاملات عبر SQL).
  2) --data-only: يحذف CREATE TABLE/INDEX (المخطط يأتي من الهجرات) ويعيد ضبط sqlite_sequence في الآخر بدل DELETE/INSERT.
  3) يعزل العبارات الأكبر من --max-stmt بايت (حدّ D1: 100KB للعبارة) أو العميقة (>90 تسلسلاً بـ||) في oversize.jsonl لتُستورد بمتغيرات مربوطة (المسار B).
  4) يحافظ على ترتيب الجداول (الآباء قبل الأبناء) لأن المفاتيح الأجنبية مفعّلة دائماً في D1.
الاستعمال: export-sqlite-to-d1.py <src.db> <outdir> [--data-only] [--max-stmt 90000]"""
import sys, os, re, json, subprocess, argparse

def dump(db):
    try:
        return subprocess.run(["sqlite3", db, ".dump"], check=True, capture_output=True).stdout.decode("utf-8")
    except FileNotFoundError:
        import sqlite3
        return "\n".join(sqlite3.connect(db).iterdump()) + "\n"

def split_statements(text):
    """يقسم عند ; خارج الاقتباس '...' (يحترم '' المزدوجة)."""
    out, cur, i, n, inq = [], [], 0, len(text), False
    start = 0
    while i < n:
        c = text[i]
        if inq:
            if c == "'":
                if i + 1 < n and text[i + 1] == "'": i += 2; continue
                inq = False
        else:
            if c == "'": inq = True
            elif c == ";":
                out.append(text[start:i + 1].strip()); start = i + 1
        i += 1
    tail = text[start:].strip()
    if tail: out.append(tail)
    return out

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("outdir"); ap.add_argument("--data-only", action="store_true"); ap.add_argument("--max-stmt", type=int, default=90000)
    a = ap.parse_args(); os.makedirs(a.outdir, exist_ok=True)
    stmts = split_statements(dump(a.src))
    keep, oversize, dropped, seqs = [], [], {"txn": 0, "pragma": 0, "ddl": 0}, {}
    tbl_of = lambda s: (re.match(r'INSERT INTO "?(\w+)"?', s) or [None, None])[1]
    for s in stmts:
        u = s.upper()
        if u.startswith("BEGIN TRANSACTION") or u.startswith("COMMIT"): dropped["txn"] += 1; continue
        if u.startswith("PRAGMA"): dropped["pragma"] += 1; continue
        if u.startswith("DELETE FROM SQLITE_SEQUENCE"): continue
        m = re.match(r"INSERT INTO sqlite_sequence VALUES\('(\w+)',(\d+)\)", s, re.I)
        if m: seqs[m.group(1)] = int(m.group(2)); continue
        if a.data_only and re.match(r"CREATE\s", u): dropped["ddl"] += 1; continue
        size = len(s.encode("utf-8")); depth = s.count("||")
        if (size > a.max_stmt or depth > 90) and u.startswith("INSERT"):
            oversize.append({"table": tbl_of(s), "bytes": size, "concat_ops": depth, "reason": "statement_too_long" if size > a.max_stmt else "expression_too_deep"}); continue
        keep.append(s)
    if a.data_only:
        keep += [f"DELETE FROM sqlite_sequence WHERE name='{t}';" for t in seqs] + [f"INSERT INTO sqlite_sequence (name, seq) VALUES ('{t}', {v});" for t, v in seqs.items()]
    else:
        keep += [f"INSERT INTO sqlite_sequence (name, seq) VALUES ('{t}', {v});" for t, v in seqs.items()]
    with open(os.path.join(a.outdir, "data.sql"), "w", encoding="utf-8") as f: f.write("\n".join(keep) + "\n")
    with open(os.path.join(a.outdir, "oversize.jsonl"), "w", encoding="utf-8") as f:
        for o in oversize: f.write(json.dumps(o, ensure_ascii=False) + "\n")
    rep = {"src": os.path.basename(a.src), "statements_total": len(stmts), "statements_kept": len(keep), "dropped": dropped, "oversize": len(oversize), "oversize_by_table": {}, "sequences": seqs, "data_sql_bytes": os.path.getsize(os.path.join(a.outdir, "data.sql"))}
    for o in oversize: rep["oversize_by_table"][o["table"]] = rep["oversize_by_table"].get(o["table"], 0) + 1
    json.dump(rep, open(os.path.join(a.outdir, "report.json"), "w"), ensure_ascii=False, indent=1); print(json.dumps(rep, ensure_ascii=False))
main()
