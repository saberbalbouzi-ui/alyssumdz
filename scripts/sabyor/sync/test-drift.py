#!/usr/bin/env python3
"""يختبر تصنيف shared-drift.py على مستودعات مؤقتة: synced / sabyor-only / PORT / CONFLICT / acknowledged / removed / sabyor-new."""
import json, pathlib, shutil, subprocess, sys, tempfile
HERE = pathlib.Path(__file__).resolve().parent; ok = bad = 0
def git(d, *a): return subprocess.run(["git", "-C", str(d), "-c", "user.name=t", "-c", "user.email=t@t", *a], capture_output=True, text=True, check=True).stdout.strip()
def blob(d, p): return git(d, "rev-parse", "HEAD:" + p)
with tempfile.TemporaryDirectory() as T:
    T = pathlib.Path(T); A = T / "a"; R = T / "r"; A.mkdir(); (R / "scripts/sabyor/sync").mkdir(parents=True)
    for d in (A, R): git(d, "init", "-q")
    names = ["same", "sab", "port", "conf", "ack", "gone"]
    for n in names: (A / n).write_text("0")
    git(A, "add", "-A"); git(A, "commit", "-qm", "m0"); m0 = {n: blob(A, n) for n in names}
    for n in names: (R / n).write_text("0")
    (R / "sab").write_text("S"); (R / "conf").write_text("S"); (R / "ack").write_text("AA"); (R / "new").write_text("N")
    (A / "port").write_text("A"); (A / "conf").write_text("A"); (A / "ack").write_text("A"); (A / "gone").unlink()
    git(A, "add", "-A"); git(A, "commit", "-qm", "now")
    sd = R / "scripts/sabyor/sync"; shutil.copy(HERE / "shared-drift.py", sd / "shared-drift.py")
    (sd / "shared-paths.txt").write_text("\n".join(names + ["new"])); (sd / "fork-baseline.json").write_text(json.dumps({"blobs": m0}))
    (sd / "acknowledged.json").write_text(json.dumps({"ack": blob(A, "ack")})); git(R, "add", "-A"); git(R, "commit", "-qm", "r")
    out = T / "o.json"; subprocess.run([sys.executable, str(sd / "shared-drift.py"), "--src", str(A), "--json", str(out)], capture_output=True, text=True)
    got = {k: sorted(v) for k, v in json.loads(out.read_text()).items()}
    want = {"synced": ["same"], "sabyor-only": ["ack", "sab"], "PORT": ["port"], "CONFLICT": ["conf"], "removed-in-alyssumdz": ["gone"], "sabyor-new": ["new"]}
    for k, v in want.items():
        g = got.get(k) == v; ok += g; bad += not g; print(("✓ " if g else "✗ ") + k + ("" if g else f"  ← توقّعتُ {v} وجدتُ {got.get(k)}"))
print(f"PASS={ok} FAIL={bad}"); sys.exit(1 if bad else 0)
