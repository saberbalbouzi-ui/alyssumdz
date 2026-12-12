#!/usr/bin/env python3
"""بوابة REST محلية للمعاينة/الاختبار فقط — ليست PostgREST ولا GoTrue الحقيقيين.
تطبّق العقد الذي تحتاجه لوحة المدير العام: تحقق JWT (HS256 + exp + role)، ضبط الدور وclaims JSON كما يفعل PostgREST،
مرشّحات REST الأساسية (eq/in/ilike/or…)، rpc، وطلب رمز دخول بكلمة مرور لحسابات اختبار. تعمل على قاعدة PostgreSQL محلية فقط.
لا تُشغَّل أبداً أمام قاعدة حيّة. أخطاء الصلاحيات والـRLS تأتي من القاعدة نفسها (لا محاكاة لها هنا).
الاستعمال: SHIM_PORT=54321 SHIM_PG_SOCK=/tmp/dash-pg/.s.PGSQL.55601 SHIM_USERS=users.json python3 shim.py"""
import base64, hashlib, hmac, json, os, re, secrets, sys, time, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import pg8000.dbapi as pg

PORT = int(os.environ.get("SHIM_PORT", "54321"))
SOCK = os.environ["SHIM_PG_SOCK"]
DB = os.environ.get("SHIM_DB", "t")
_sec = os.environ.get("SHIM_JWT_SECRET", "")
if len(_sec) < 32: sys.exit("SHIM_JWT_SECRET مطلوب (32 حرفاً فأكثر): يولّده مشغّل المعاينة عشوائياً لكل تشغيل")
SECRET = _sec.encode()
USERS = json.load(open(os.environ["SHIM_USERS"], encoding="utf-8")) if os.environ.get("SHIM_USERS") else {}
for _k, _v in USERS.items(): _v.setdefault("email", _k)
ROLES = {"anon", "authenticated", "service_role"}
SESS = {}   # refresh_token -> user

def b64u(b): return base64.urlsafe_b64encode(b).rstrip(b"=").decode()
def b64d(s): return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))
def sign(claims):
    h = b64u(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode()); p = b64u(json.dumps(claims, separators=(",", ":")).encode())
    return f"{h}.{p}." + b64u(hmac.new(SECRET, f"{h}.{p}".encode(), hashlib.sha256).digest())
def verify(tok):
    """يعيد claims أو يرفع ValueError برسالة تشبه PostgREST."""
    try: h, p, s = tok.split(".")
    except ValueError: raise ValueError("JWSError CompactDecodeError")
    try: hd = json.loads(b64d(h))
    except Exception: raise ValueError("JWSError CompactDecodeError")
    if hd.get("alg") != "HS256": raise ValueError("None of the keys was able to decode the JWT")
    if not hmac.compare_digest(b64u(hmac.new(SECRET, f"{h}.{p}".encode(), hashlib.sha256).digest()), s): raise ValueError("JWSError JWSInvalidSignature")
    c = json.loads(b64d(p))
    if "exp" in c and time.time() >= float(c["exp"]): raise ValueError("JWT expired")
    return c

ANON_KEY = sign({"role": "anon", "iss": "shim", "iat": 1, "exp": 4102444800})
SERVICE_KEY = sign({"role": "service_role", "iss": "shim", "iat": 1, "exp": 4102444800})
def user_token(u, ttl=3600):
    now = int(time.time())
    return sign({"aud": "authenticated", "role": "authenticated", "sub": u["id"], "email": u["email"], "iat": now, "exp": now + ttl, "user_metadata": u.get("meta", {})})

_types = {}
def conn():
    return pg.connect(user="authenticator", unix_sock=SOCK, database=DB)
def coltypes(cur, table):
    if table not in _types:
        cur.execute("select a.attname, format_type(a.atttypid, a.atttypmod) from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace "
                    "where n.nspname='public' and c.relname=%s and c.relkind in ('r','v','p') and a.attnum>0 and not a.attisdropped", (table,))
        _types[table] = dict(cur.fetchall())
    return _types[table]
def qi(s): return '"' + s.replace('"', '""') + '"'

OPS = {"eq": "=", "neq": "<>", "gt": ">", "gte": ">=", "lt": "<", "lte": "<=", "like": "like", "ilike": "ilike"}
def cond(col, expr, ct, args):
    neg = False
    if expr.startswith("not."): neg, expr = True, expr[4:]
    op, _, val = expr.partition(".")
    t = ct[col]
    if op in OPS:
        v = val.replace("*", "%") if op in ("like", "ilike") else val
        args.append(v); s = f"{qi(col)} {OPS[op]} %s::{t if op not in ('like','ilike') else 'text'}" if op not in ("like", "ilike") else f"{qi(col)}::text {OPS[op]} %s"
    elif op == "in":
        items = [x.strip().strip('"') for x in val.strip("()").split(",") if x.strip() != ""]
        if not items: s = "false"
        else:
            s = f"{qi(col)} = any(%s::{t}[])"; args.append("{" + ",".join('"' + i.replace('"', '') + '"' for i in items) + "}")
    elif op == "is":
        s = f"{qi(col)} is {'null' if val == 'null' else 'true' if val == 'true' else 'false'}"
    else: raise ValueError("bad operator " + op)
    return f"not ({s})" if neg else s
def split_top(s):
    out, d, cur = [], 0, ""
    for ch in s:
        if ch == "(": d += 1
        if ch == ")": d -= 1
        if ch == "," and d == 0: out.append(cur); cur = ""
        else: cur += ch
    out.append(cur); return out
def where(ct, qs, args):
    parts = []
    for k, vals in qs.items():
        if k in ("select", "order", "limit", "offset", "on_conflict", "columns"): continue
        for v in vals:
            if k in ("or", "and"):
                sub = []
                for item in split_top(v.strip()[1:-1]):
                    c, _, e = item.partition(".")
                    if c not in ct: raise ValueError("unknown column " + c)
                    sub.append(cond(c, e, ct, args))
                parts.append("(" + (" or " if k == "or" else " and ").join(sub) + ")")
            else:
                if k not in ct: raise ValueError("unknown column " + k)
                parts.append(cond(k, v, ct, args))
    return (" where " + " and ".join(parts)) if parts else ""

class H(BaseHTTPRequestHandler):
    server_version = "shim"
    def log_message(self, *a): pass
    def _send(self, code, body=None, headers=None):
        b = b"" if body is None else (body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False, default=str).encode())
        self.send_response(code)
        for k, v in {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, prefer, range, x-client-info, accept-profile, content-profile",
                     "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS", "Access-Control-Expose-Headers": "content-range",
                     "Content-Type": "application/json; charset=utf-8", **(headers or {})}.items(): self.send_header(k, v)
        self.send_header("Content-Length", str(len(b))); self.end_headers()
        if self.command != "HEAD": self.wfile.write(b)
    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n) or b"null") if n else None
    def do_OPTIONS(self): self._send(204)
    def do_GET(self): self._route()
    def do_HEAD(self): self._route()
    def do_POST(self): self._route()
    def do_PATCH(self): self._route()
    def do_PUT(self): self._route()
    def do_DELETE(self): self._route()
    def _route(self):
        u = urllib.parse.urlsplit(self.path); qs = urllib.parse.parse_qs(u.query, keep_blank_values=True); p = u.path
        try:
            if p.startswith("/auth/v1/"): return self._auth(p[9:], qs)
            if p.startswith("/rest/v1/"): return self._rest(p[9:], qs)
            if p.startswith("/functions/v1/"): return self._send(404, {"message": "الدالة غير منشورة في بيئة المعاينة المحلية", "function": p[14:]})
            if p == "/__health": return self._send(200, {"ok": True})
            self._send(404, {"message": "not found"})
        except Exception as e:
            self._send(500, {"message": "shim error: " + repr(e)[:300]})
    # ── GoTrue (حسابات اختبار فقط) ──
    def _auth(self, p, qs):
        if p == "token":
            b = self._body() or {}; gt = (qs.get("grant_type") or [""])[0]
            if gt == "password":
                em = str(b.get("email", "")).lower(); u = USERS.get(em)
                if not u or not hmac.compare_digest(str(u["password"]), str(b.get("password", ""))): return self._send(400, {"error": "invalid_grant", "error_description": "Invalid login credentials", "msg": "Invalid login credentials"})
            elif gt == "refresh_token":
                u = SESS.get(b.get("refresh_token"))
                if not u: return self._send(400, {"error": "invalid_grant", "error_description": "Invalid Refresh Token", "msg": "Invalid Refresh Token"})
            else: return self._send(400, {"error": "unsupported_grant_type"})
            rt = secrets.token_hex(16); SESS[rt] = u
            return self._send(200, {"access_token": user_token(u), "token_type": "bearer", "expires_in": 3600, "expires_at": int(time.time()) + 3600, "refresh_token": rt,
                                    "user": {"id": u["id"], "email": u["email"], "role": "authenticated", "user_metadata": u.get("meta", {})}})
        if p == "logout": return self._send(204)
        if p == "settings": return self._send(200, {"external": {"google": False, "apple": False, "email": True}, "disable_signup": True})
        return self._send(404, {"msg": "not found"})
    # ── PostgREST (العقد فقط) ──
    def _claims(self):
        a = self.headers.get("Authorization", "")
        tok = a[7:] if a.lower().startswith("bearer ") else ""
        if not tok: return {"role": "anon"}
        c = verify(tok)
        r = c.get("role", "anon")
        if r not in ROLES: raise PermissionError("role " + str(r))
        return c
    def _rest(self, p, qs):
        try: claims = self._claims()
        except ValueError as e: return self._send(401, {"message": str(e), "code": "PGRST301"}, {"WWW-Authenticate": 'Bearer error="invalid_token"'})
        except PermissionError as e: return self._send(401, {"message": "invalid role", "code": "PGRST301"})
        role = claims.get("role", "anon"); prefer = self.headers.get("Prefer", "")
        c = conn(); cur = c.cursor()
        try:
            cur.execute("begin"); cur.execute(f"set local role {qi(role)}")
            cur.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps(claims),))
            if p.startswith("rpc/"): return self._rpc(cur, c, p[4:], qs)
            table = p
            if not re.fullmatch(r"[a-z_][a-z0-9_]*", table): return self._send(404, {"message": "bad name"})
            ct = coltypes(cur, table)
            if not ct: return self._send(404, {"code": "PGRST205", "message": f"Could not find the table 'public.{table}' in the schema cache"})
            m = self.command; args = []
            if m in ("GET", "HEAD"):
                sel = (qs.get("select") or ["*"])[0]; cols = "*" if sel in ("*", "") else ",".join(qi(x) for x in sel.split(","))
                for x in ([] if sel in ("*", "") else sel.split(",")):
                    if x not in ct: return self._send(400, {"code": "PGRST204", "message": f"Could not find the '{x}' column of '{table}' in the schema cache"})
                w = where(ct, qs, args); order = ""
                if qs.get("order"):
                    os_ = []
                    for it in qs["order"][0].split(","):
                        f = it.split("."); col = f[0]
                        if col not in ct: return self._send(400, {"message": "bad order"})
                        os_.append(qi(col) + (" desc" if "desc" in f[1:] else " asc") + (" nulls first" if "nullsfirst" in f else " nulls last" if "nullslast" in f else ""))
                    order = " order by " + ",".join(os_)
                lim = int((qs.get("limit") or ["0"])[0] or 0); off = int((qs.get("offset") or ["0"])[0] or 0)
                tail = (f" limit {lim}" if lim else "") + (f" offset {off}" if off else "")
                total = None
                if "count=exact" in prefer:
                    cur.execute(f"select count(*) from {qi(table)}{w}", args); total = cur.fetchone()[0]
                cur.execute(f"select coalesce(jsonb_agg(to_jsonb(q)), '[]'::jsonb) from (select {cols} from {qi(table)}{w}{order}{tail}) q", args)
                rows = cur.fetchone()[0]; cur.execute("commit")
                n = len(rows); rng = f"{off}-{off + n - 1}" if n else "*"
                hd = {"Content-Range": f"{rng}/{total if total is not None else '*'}"}
                if (qs.get("limit") == ["0"] or m == "HEAD") and False: pass
                if "application/vnd.pgrst.object+json" in self.headers.get("Accept", ""):
                    if len(rows) != 1: return self._send(406, {"code": "PGRST116", "message": "JSON object requested, multiple (or no) rows returned"})
                    return self._send(200, rows[0], hd)
                return self._send(200, rows if m == "GET" else None, hd)
            body = self._body()
            if m == "POST":
                items = body if isinstance(body, list) else [body]; out = []
                for it in items:
                    ks = [k for k in it if k in ct]
                    if len(ks) != len(it): return self._send(400, {"code": "PGRST204", "message": "unknown column"})
                    vals = [json.dumps(it[k]) if isinstance(it[k], (dict, list)) else it[k] for k in ks]
                    q = f"insert into {qi(table)} ({','.join(qi(k) for k in ks)}) values ({','.join('%s::' + ct[k] for k in ks)}) returning to_jsonb({qi(table)}.*)" if ks else f"insert into {qi(table)} default values returning to_jsonb({qi(table)}.*)"
                    if "resolution=merge-duplicates" in prefer and ks:        # upsert على المفتاح الأساسي (سلوك PostgREST الافتراضي)
                        cur.execute("select a.attname from pg_index i join pg_attribute a on a.attrelid=i.indrelid and a.attnum=any(i.indkey) where i.indrelid=%s::regclass and i.indisprimary", (f'public.{qi(table)}',))
                        pk = [r[0] for r in cur.fetchall()]; up = [k for k in ks if k not in pk]
                        if pk: q = q.replace(" returning ", f" on conflict ({','.join(qi(k) for k in pk)}) do " + (f"update set {','.join(qi(k) + '=excluded.' + qi(k) for k in up)}" if up else "nothing") + " returning ", 1)
                    cur.execute(q, vals); out.append(cur.fetchone()[0])
                cur.execute("commit")
                return self._send(201, out if "return=representation" in prefer else None)
            if m == "PATCH":
                ks = [k for k in body if k in ct]
                if len(ks) != len(body) or not ks: return self._send(400, {"code": "PGRST204", "message": "unknown column"})
                vals = [json.dumps(body[k]) if isinstance(body[k], (dict, list)) else body[k] for k in ks]
                w = where(ct, qs, args)
                if not w: return self._send(400, {"message": "PATCH requires a filter"})
                cur.execute(f"update {qi(table)} set {','.join(qi(k) + '=%s::' + ct[k] for k in ks)}{w} returning to_jsonb({qi(table)}.*)", vals + args)
                rows = [r[0] for r in cur.fetchall()]; cur.execute("commit")
                return self._send(200 if "return=representation" in prefer else 204, rows if "return=representation" in prefer else None)
            if m == "DELETE":
                w = where(ct, qs, args)
                if not w: return self._send(400, {"message": "DELETE requires a filter"})
                cur.execute(f"delete from {qi(table)}{w} returning to_jsonb({qi(table)}.*)", args)
                rows = [r[0] for r in cur.fetchall()]; cur.execute("commit")
                return self._send(200 if "return=representation" in prefer else 204, rows if "return=representation" in prefer else None)
            return self._send(405, {"message": "method"})
        except pg.DatabaseError as e:
            return self._dberr(e, role)
        except ValueError as e:
            return self._send(400, {"message": str(e)})
        finally:
            try: c.close()
            except Exception: pass
    def _dberr(self, e, role):
        d = e.args[0] if e.args and isinstance(e.args[0], dict) else {}
        code = d.get("C", ""); msg = d.get("M", str(e))
        st = 403 if code == "42501" and role != "anon" else 401 if code == "42501" else 409 if code.startswith("23") else 404 if code == "42883" else 400
        self._send(st, {"code": code, "message": msg, "details": d.get("D"), "hint": d.get("H")})
    def _rpc(self, cur, c, name, qs):
        if not re.fullmatch(r"[a-z_][a-z0-9_]*", name): return self._send(404, {"message": "bad name"})
        body = self._body() if self.command == "POST" else {k: v[0] for k, v in qs.items()}
        body = body or {}
        cur.execute("select p.oid, coalesce(p.proargnames, '{}'), p.proargtypes::oid[], p.pronargs, p.pronargdefaults, format_type(p.prorettype, null) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=%s", (name,))
        cands = cur.fetchall()
        if not cands: return self._send(404, {"code": "PGRST202", "message": f"Could not find the function public.{name} in the schema cache"})
        best = None
        for oid, names, types, nargs, ndef, ret in cands:
            names = list(names)[:nargs]
            if set(body) <= set(names) and (len(set(names) - set(body)) <= ndef): best = (oid, names, types, ret); break
        if not best: return self._send(404, {"code": "PGRST202", "message": f"Could not find the function public.{name}({', '.join(sorted(body))}) in the schema cache"})
        oid, names, types, ret = best
        cur.execute("select format_type(t, null) from unnest(%s::oid[]) with ordinality as x(t, i) order by i", (types,)); tn = [r[0] for r in cur.fetchall()]
        given = [(n, tn[i]) for i, n in enumerate(names) if n in body]
        vals = [json.dumps(body[n]) if isinstance(body[n], (dict, list)) else body[n] for n, _ in given]
        call = f"public.{qi(name)}(" + ",".join(f"{qi(n)} := %s::{t}" for n, t in given) + ")"
        if ret == "void":
            cur.execute(f"select {call}", vals); cur.execute("commit"); return self._send(204)
        cur.execute("select proretset from pg_proc where oid=%s", (oid,)); is_set = cur.fetchone()[0]
        if is_set:  # دالة تُرجع مجموعة صفوف: PostgREST يُرجع مصفوفة
            cur.execute(f"select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from {call} as r", vals); row = cur.fetchone(); cur.execute("commit")
            return self._send(200, row[0])
        cur.execute(f"select to_jsonb(r) from {call} as r" if ret not in ("json", "jsonb", "text", "boolean", "integer", "bigint", "uuid") else f"select to_jsonb({call})", vals)
        row = cur.fetchone(); cur.execute("commit")
        return self._send(200, row[0] if row else None)

if __name__ == "__main__":
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), H)
    print(f"shim on :{PORT}  anon={ANON_KEY}  service={SERVICE_KEY}", flush=True)
    srv.serve_forever()
