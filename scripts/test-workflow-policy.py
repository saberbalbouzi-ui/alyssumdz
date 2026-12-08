#!/usr/bin/env python3
"""سياسة workflows (تعمل على كل دفعة، بلا شبكة): لا نشر تلقائي، ولا أسرار نشر، وبلا أي أثر لـBeta (أُزيلت).
القواعد (تفشل CI إن خُرقت):
 W1  لا workflow يُشغّل أدوات النشر (platform/*/tools/deploy.mjs) ولا wrangler deploy ولا Cloudflare API ولا أسرار Cloudflare (CF_API_TOKEN/CLOUDFLARE_*): النشر يدوي فقط بموافقة صريحة.
 W3  أي workflow بصلاحية contents: write لا يُشغَّل على push/pull_request إلا بـ push إلى main فقط.
 W4  tests.yml (الذي يعمل على كل فرع) بلا contents: write ولا أي سرّ (secrets.*) فلا يستطيع نشراً ولا دفعاً.
 W5  لا workflow يدفع إلى فرع غير الافتراضي بصيغة git push origin HEAD:<فرع> غير main/${GITHUB_REF_NAME}.
 W9  لا workflow يستعمل بيئة/أسرار/موارد Beta (alyssumdz-beta، BETA_*، موارد -beta، beta-release): Beta أُزيلت ولا تعود عبر CI.
"""
import glob, os, re, sys, yaml
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ok_n = fail_n = 0
DEPLOY_RX = r"tools/deploy\.mjs|wrangler\s+(deploy|publish)|api\.cloudflare\.com|CF_API_TOKEN|CLOUDFLARE_|CF_ACCOUNT_ID|CF_ZONE_ID"
BETA_RX = r"alyssumdz-beta|\bBETA_[A-Z_]+|-platform-api-beta|-gateway-beta|alyssum-beta|--env\s+beta|beta-release|beta\.alyssumdz\.com|contact-alyssumbio"
def _on(y):
    on = y.get("on", y.get(True, {})) or {}
    if isinstance(on, str): on = {on: None}
    if isinstance(on, list): on = {k: None for k in on}
    return on
def violations(name, text):
    """مخالفات W1/W3/W5/W9 لنص workflow (دالة نقية قابلة للاختبار السلبي)."""
    v = []; y = yaml.safe_load(text) or {}; on = _on(y)
    if re.search(DEPLOY_RX, text): v.append("W1: نشر/أسرار Cloudflare: " + ",".join(re.findall(DEPLOY_RX, text)[:3]))
    if re.search(BETA_RX, text): v.append("W9: أثر لـBeta: " + ",".join(re.findall(BETA_RX, text)[:3]))
    perms = [y.get("permissions")] + [j.get("permissions") for j in (y.get("jobs") or {}).values()]
    writes = any(isinstance(p, dict) and p.get("contents") == "write" for p in perms) or any(p == "write-all" for p in perms)
    if writes:
        push = on.get("push"); branches = (push or {}).get("branches") if isinstance(push, dict) else None
        if not (((push is None) or (isinstance(push, dict) and branches == ["main"])) and "pull_request" not in on): v.append("W3: contents:write مع مشغّل غير main")
    for m in re.finditer(r"git\s+push([^\n;&|)]*)", text):
        toks = [t for t in m.group(1).split() if not t.startswith("-")]
        if len(toks) >= 2 and not re.search(r"(^|:)main$|GITHUB_REF_NAME", toks[1]): v.append("W5: دفع إلى فرع غير main/فرع التشغيل: " + m.group(0).strip())
    return v
def ok(m, c, x=""):
    global ok_n, fail_n
    if c: ok_n += 1; print("✓", m)
    else: fail_n += 1; print("✗", m, x)
files = sorted(glob.glob(os.path.join(ROOT, ".github/workflows/*.y*ml")))
ok("[W0] تم العثور على workflows للفحص", len(files) >= 5, files)
ok("[W9] لا ملف workflow باسم beta-*", not [f for f in files if os.path.basename(f).startswith("beta-")], files)
for f in files:
    name = os.path.basename(f); text = open(f, encoding="utf-8").read(); vs = violations(name, text)
    ok(f"[W1/W3/W5/W9] {name}: لا نشر/أسرار Cloudflare، لا Beta، دفع وكتابة مقيّدان", not vs, vs)
t = open(os.path.join(ROOT, ".github/workflows/tests.yml"), encoding="utf-8").read(); ty = yaml.safe_load(t)
tperms = [ty.get("permissions")] + [j.get("permissions") for j in ty["jobs"].values()]
ok("[W4] tests.yml: بلا contents:write", not any(isinstance(p, dict) and p.get("contents") == "write" for p in tperms) and "write-all" not in tperms)
ok("[W4] tests.yml: لا يستعمل أي سرّ (secrets.*) — لا يستطيع نشراً ولا وصولاً لخدمات حيّة", "secrets." not in t.replace("secrets.GITHUB_TOKEN", ""), re.findall(r"secrets\.[A-Z_]+", t))

# ── اختبارات سلبية: السياسة تلتقط المخالفات فعلاً (عيّنات اصطناعية، لا تُكتب في المستودع) ──
GOOD = "on:\n  push:\n    branches: ['**']\npermissions:\n  contents: read\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: node x.js\n"
def bad(text, rx): vs = violations("x.yml", text); ok(f"[NEG] {rx[:40]} يُلتقط", any(re.search(rx, x) for x in vs), vs)
ok("[NEG] عيّنة سليمة تمرّ", violations("x.yml", GOOD) == [], violations("x.yml", GOOD))
bad(GOOD.replace("node x.js", "npx wrangler deploy"), r"W1")
bad(GOOD.replace("node x.js", "node platform/api/tools/deploy.mjs --env production worker"), r"W1")
bad(GOOD.replace("node x.js", "echo $CF_API_TOKEN"), r"W1")
bad(GOOD.replace("node x.js", "echo ${{ secrets.BETA_X }}"), r"W9")
bad(GOOD.replace("jobs:\n  a:\n", "jobs:\n  a:\n    environment: alyssumdz-beta\n"), r"W9")
bad(GOOD.replace("node x.js", "node platform/release/beta-release.mjs verify"), r"W9")
bad(GOOD.replace("contents: read", "contents: write"), r"W3")
bad(GOOD.replace("node x.js", "git push origin HEAD:release"), r"W5")
ok("[NEG] git push إلى main مسموح", violations("x.yml", GOOD.replace("node x.js", "git push origin HEAD:main")) == [])
print(f"\nالنتيجة: {ok_n} ناجح، {fail_n} فاشل"); sys.exit(1 if fail_n else 0)
