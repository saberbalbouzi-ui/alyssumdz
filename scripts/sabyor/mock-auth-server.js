#!/usr/bin/env node
/* ══ محاكاة (MOCK) — ليست الخدمة الحقيقية ══
   تحاكي عقد خدمة الحساب (GoTrue REST) ودوال البوابة portal_* بقدر ما تحتاجه صفحات الحساب في Sabyor، لاختبار الواجهة في متصفح حقيقي بلا أي اتصال بالإنتاج.
   - لا تُثبت سلوك GoTrue الحقيقي (الرسائل، حدود المعدّل، قوالب البريد، PKCE) ولا سلوك PostgreSQL: هذان يُختبران في path-m2m4/ (SQL محلي) وعلى الحي لاحقاً بيد المالك.
   - رمز التأكيد المحاكى ثابت لكل مستخدم ويُقرأ من /__mock/otp?email= (في الواقع يصل بالبريد).
   - تحكّم الاختبار: GET /__mock/set?google=1 · /__mock/activate?email= · /__mock/provision?email= · /__mock/reject?email= · /__mock/reply?email= · /__mock/reset */
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");

function start(opts) {
  const apiPort = opts.apiPort, webPort = opts.webPort, root = opts.root;
  const S = { signups: [], users: {}, tokens: {}, refresh: {}, sites: [], tickets: [], settings: { google: false, apple: false }, staffFail: false, log: [] };
  const uid = () => crypto.randomUUID();
  const reset = () => { S.signups = []; S.opens = []; S.users = {}; S.tokens = {}; S.refresh = {}; S.sites = []; S.tickets = []; S.settings = { google: false, apple: false }; S.staffFail = false; S.wsFail = false; S.log = []; };
  const json = (res, code, obj, extra) => { res.writeHead(code, Object.assign({ "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, *", "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS" }, extra || {})); res.end(obj == null ? "" : JSON.stringify(obj)); };
  const issue = (u) => {
    const at = "mock." + u.id + "." + crypto.randomBytes(6).toString("hex"), rt = "rt." + crypto.randomBytes(8).toString("hex");
    S.tokens[at] = u.id; S.refresh[rt] = u.id;
    return { access_token: at, refresh_token: rt, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: u.id, email: u.email } };
  };
  const byEmail = (e) => Object.values(S.users).find((u) => u.email === String(e || "").toLowerCase());
  const authUser = (req) => { const m = /^Bearer (.+)$/.exec(req.headers["authorization"] || ""); return m && S.tokens[m[1]] ? S.users[S.tokens[m[1]]] : null; };
  const RESERVED = ["admin", "www", "api", "app", "mail", "support", "store"];
  const stageOf = (s) => {
    if (s.status === "requested") return s.ticket === "open" ? "received" : s.ticket === "waiting" ? "waiting" : "review";
    if (s.status === "provisioning") return "provisioning";
    if (s.status === "active") return /^https:\/\/[a-z0-9.-]+(:[0-9]+)?$/i.test(s.origin || "") ? "ready" : "provisioning";
    if (s.status === "suspended") return "suspended";
    if (s.status === "deleting") return "deleting";
    if (s.status === "deleted") return s.ticket === "rejected" ? "rejected" : "cancelled";
    return "review";
  };

  function rpc(name, u, a) {
    const err = (e) => ({ ok: false, error: e });
    if (!u) return err("not_signed_in");
    if (!u.confirmed) return err("email_not_confirmed");
    if (name === "staff_me") return /^admin@/.test(u.email) ? { role: "owner", owner: true, email: u.email, perms: ["*"], mfa: false, aal: "aal1" } : { role: null };   // محاكاة: «admin@…» = مدير
    const mine = S.sites.filter((s) => s.owner === u.id);
    if (name === "portal_my_sites") return { ok: true, sites: mine.slice().reverse().map((s) => { const st = stageOf(s); const o = { id: s.id, name: s.name, stage: st, domain_mode: s.mode, created_at: s.created_at }; if (s.sub) o.sub = s.sub; if (s.domain) o.domain = s.domain; if (st === "ready") o.origin = s.origin; return o; }) };
    if (name === "portal_request_site") {
      const nm = String(a.p_name || "").trim(), md = a.p_mode || "platform", kd = a.p_kind || "ask"; let sb = (a.p_sub || "").trim().toLowerCase(), dm = (a.p_domain || "").trim().toLowerCase();
      if (nm.length < 2 || nm.length > 120) return err("bad_name");
      if (!["physical", "digital", "ask", "web"].includes(kd)) return err("bad_kind");   /* web: بعد تطبيق web-kind.sql */
      if (!["platform", "own", "request"].includes(md)) return err("bad_mode");
      if (md === "platform" || sb) { if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(sb) || sb.includes("--")) return err("bad_sub"); if (RESERVED.includes(sb)) return err("sub_reserved"); } else sb = "";
      if (md !== "platform") { if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(dm)) return err("bad_domain"); } else dm = "";
      if (sb && S.sites.some((s) => s.sub === sb && s.status !== "deleted")) return err("sub_taken");
      if (mine.filter((s) => ["requested", "provisioning"].includes(s.status)).length >= 3) return err("too_many_open");
      const s = { id: uid(), owner: u.id, name: nm, sub: sb || null, domain: dm || null, mode: md, kind: kd, dstatus: md === "platform" ? "none" : "requested", status: "requested", ticket: "new", origin: null, created_at: new Date().toISOString() };
      S.sites.push(s); S.tickets.push({ id: uid(), owner: u.id, site: s.id, num: S.tickets.length + 1, kind: "site_create", subject: "طلب موقع: " + nm, status: "new", created_at: s.created_at, messages: [{ author: "customer", body: nm, created_at: s.created_at }] });
      return { ok: true, site_id: s.id, ticket_num: S.tickets.length, stage: "review" };
    }
    if (name === "portal_workspace") {   /* محاكاة portal.sql §8: لا origin في القائمة؛ reason لمرحلة waiting فقط؛ kind=ask لا يُرجَع */
      const sites = mine.filter((s) => stageOf(s) !== "cancelled").slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).map((s) => {
        const st = stageOf(s), o = { id: s.id, name: s.name, stage: st, domain_mode: s.mode, domain_status: s.dstatus || "none", created_at: s.created_at };
        if (s.kind === "physical" || s.kind === "digital" || s.kind === "web") o.kind = s.kind;   /* web: يطابق web-kind.sql (غير مطبَّق حياً) */
        const dm = s.domain || (st === "ready" ? new URL(s.origin).hostname : null); if (dm) o.domain = dm;
        if (st === "waiting") { const t = S.tickets.find((x) => x.site === s.id); const m = t && t.messages.filter((x) => x.author === "admin").pop(); if (m) o.reason = m.body; }
        return o;
      });
      return { ok: true, sites, waiting: S.tickets.filter((t) => t.owner === u.id && t.status === "waiting").length };
    }
    if (name === "portal_site_open") {
      S.opens = (S.opens || []).concat([String(a.p_site)]);
      const s = mine.find((x) => x.id === a.p_site); if (!s) return err("not_found");
      const st = stageOf(s); if (st === "suspended") return err("suspended"); if (st !== "ready") return err("not_ready");
      return { ok: true, origin: s.origin };
    }
    if (name === "portal_cancel_request") { const s = mine.find((x) => x.id === a.p_site && x.status === "requested"); if (!s) return err("not_found"); s.status = "deleted"; s.ticket = "resolved"; return { ok: true }; }
    if (name === "portal_my_tickets") return { ok: true, tickets: S.tickets.filter((t) => t.owner === u.id).slice().reverse().map((t) => ({ id: t.id, num: t.num, kind: t.kind, subject: t.subject, status: t.status, site_id: t.site, created_at: t.created_at, updated_at: t.created_at, messages: t.messages })) };
    if (name === "portal_open_ticket") {
      const k = a.p_kind, sj = String(a.p_subject || "").trim(), bd = String(a.p_body || "").trim();
      if (!["support", "billing"].includes(k)) return err("bad_kind"); if (sj.length < 2 || sj.length > 200) return err("bad_subject"); if (bd.length > 6000) return err("too_long");
      const t = { id: uid(), owner: u.id, site: null, num: S.tickets.length + 1, kind: k, subject: sj, status: "new", created_at: new Date().toISOString(), messages: [{ author: "customer", body: bd || sj, created_at: new Date().toISOString() }] };
      S.tickets.push(t); return { ok: true, id: t.id, num: t.num };
    }
    if (name === "portal_ticket_reply") { const t = S.tickets.find((x) => x.id === a.p_ticket && x.owner === u.id); if (!t) return err("not_found"); const bd = String(a.p_body || "").trim(); if (!bd || bd.length > 2000) return err("bad_body"); t.messages.push({ author: "customer", body: bd, created_at: new Date().toISOString() }); return { ok: true }; }
    return err("generic");
  }

  const readBody = (req) => new Promise((r) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { try { r(b ? JSON.parse(b) : {}); } catch (e) { r({}); } }); });

  const api = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://x"), p = url.pathname;
    if (req.method === "OPTIONS") return json(res, 204, null);
    S.log.push(req.method + " " + p);
    if (p === "/__mock/reset") { reset(); return json(res, 200, { ok: true }); }
    if (p === "/__mock/set") { if (url.searchParams.has("stafffail")) S.staffFail = url.searchParams.get("stafffail") === "1"; if (url.searchParams.has("wsfail")) S.wsFail = url.searchParams.get("wsfail") === "1"; for (const k of ["google", "apple"]) if (url.searchParams.has(k)) S.settings[k] = url.searchParams.get(k) === "1"; return json(res, 200, S.settings); }
    if (p === "/__mock/seed") {   /* ينشئ مستخدماً مؤكَّداً (إن لم يوجد) ومتاجره مباشرةً: ?email=..&data=[{name,status,ticket,origin,domain,mode,dstatus,kind,created_at,reason,pw}] */
      const em = String(url.searchParams.get("email") || "").toLowerCase(); let u = byEmail(em);
      if (!u) { u = { id: uid(), email: em, password: "Passw0rd!x", confirmed: true, otp: "246810" }; S.users[u.id] = u; }
      let arr = []; try { arr = JSON.parse(url.searchParams.get("data") || "[]"); } catch (e) { arr = []; }
      arr.forEach((d, i) => {
        const s = { id: uid(), owner: u.id, name: d.name || "Store " + i, sub: null, domain: d.domain || null, mode: d.mode || "platform", kind: d.kind || "ask", dstatus: d.dstatus || "none", status: d.status || "requested", ticket: d.ticket || "new", origin: d.origin || null, created_at: d.created_at || new Date(Date.now() - i * 60000).toISOString() };
        S.sites.push(s);
        const t = { id: uid(), owner: u.id, site: s.id, num: S.tickets.length + 1, kind: "site_create", subject: "طلب موقع: " + s.name, status: s.ticket === "waiting" ? "waiting" : s.ticket === "open" ? "open" : "new", created_at: s.created_at, messages: [{ author: "customer", body: s.name, created_at: s.created_at }] };
        if (d.reason) t.messages.push({ author: "admin", body: d.reason, created_at: s.created_at });
        S.tickets.push(t);
      });
      return json(res, 200, { ok: true, ids: S.sites.filter((x) => x.owner === u.id).map((x) => x.id) });
    }
    if (p === "/__mock/setstatus") { const s = S.sites.find((x) => x.id === url.searchParams.get("id")); if (!s) return json(res, 404, { ok: false }); for (const k of ["status", "ticket", "origin"]) if (url.searchParams.has(k)) s[k] = url.searchParams.get(k); return json(res, 200, { ok: true, stage: stageOf(s) }); }
    if (p === "/__mock/opens") return json(res, 200, S.opens || []);
    if (p === "/__mock/otp") { const u = byEmail(url.searchParams.get("email")); return json(res, 200, { code: u ? u.otp : null }); }
    if (p === "/__mock/log") return json(res, 200, S.log);
    if (p === "/__mock/signups") return json(res, 200, S.signups);
    if (/^\/__mock\/(activate|provision|reject|reply)$/.test(p)) {
      const u = byEmail(url.searchParams.get("email")); if (!u) return json(res, 404, { ok: false });
      const act = p.split("/").pop(); const s = S.sites.filter((x) => x.owner === u.id).pop(); if (!s) return json(res, 404, { ok: false });
      if (act === "activate") { s.status = "active"; s.origin = url.searchParams.get("origin") || "https://demo-shop.example"; }
      if (act === "provision") s.status = "provisioning";
      if (act === "reject") { s.status = "deleted"; s.ticket = "rejected"; }
      if (act === "reply") { const t = S.tickets.find((x) => x.site === s.id); t.status = "waiting"; s.ticket = "waiting"; t.messages.push({ author: "admin", body: url.searchParams.get("body") || "Please send more details.", created_at: new Date().toISOString() }); }
      return json(res, 200, { ok: true, stage: stageOf(s) });
    }
    /* ── GoTrue ── */
    if (p === "/auth/v1/settings") return json(res, 200, { external: { email: true, google: S.settings.google, apple: S.settings.apple }, disable_signup: false });
    if (p === "/auth/v1/signup" && req.method === "POST") {
      const b = await readBody(req), em = String(b.email || "").toLowerCase();
      S.signups.push({ url: req.url, body: b });   // لفحص ما يرسله المتصفح (بما فيه data) في الاختبارات
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return json(res, 400, { error_code: "email_address_invalid", msg: "invalid" });
      if (String(b.password || "").length < 8) return json(res, 422, { error_code: "weak_password", msg: "weak" });
      let u = byEmail(em);
      if (!u) { u = { id: uid(), email: em, password: b.password, confirmed: false, otp: "123456" }; S.users[u.id] = u; }
      /* مستخدم موجود: ردّ شكلي مطابق (لا كشف) */
      return json(res, 200, { id: u.id, email: em, identities: u.confirmed ? [] : [{}], confirmation_sent_at: new Date().toISOString() });
    }
    if (p === "/auth/v1/resend" && req.method === "POST") { const b = await readBody(req), u = byEmail(b.email); if (u && !u.confirmed) u.otp = "654321"; if (req.headers["x-mock-limit"]) return json(res, 429, { error_code: "over_email_send_rate_limit" }); return json(res, 200, {}); }
    if (p === "/auth/v1/otp" && req.method === "POST") {   /* دخول برمز: create_user=false ⇒ لا ينشئ حساباً (الخدمة الحقيقية ترفض بـotp_disabled فنُظهر ردّاً محايداً في الواجهة) */
      const b = await readBody(req), u = byEmail(b.email);
      if (req.headers["x-mock-limit"]) return json(res, 429, { error_code: "over_email_send_rate_limit" });
      if (!u) return b.create_user === false ? json(res, 422, { error_code: "otp_disabled", msg: "Signups not allowed for otp" }) : json(res, 200, {});
      if (u.confirmed) u.otp = "246810";
      return json(res, 200, {});
    }
    if (p === "/auth/v1/verify" && req.method === "POST") {
      const b = await readBody(req), u = byEmail(b.email);
      if (!u || !["signup", "email"].includes(b.type) || (b.type === "email" && !u.confirmed) || String(b.token) !== u.otp) return json(res, 403, { error_code: "otp_expired", msg: "Token has expired or is invalid" });
      u.confirmed = true; return json(res, 200, issue(u));
    }
    if (p === "/auth/v1/token" && req.method === "POST") {
      const b = await readBody(req), gt = url.searchParams.get("grant_type");
      if (gt === "password") { const u = byEmail(b.email); if (!u || u.password !== b.password) return json(res, 400, { error_code: "invalid_credentials", msg: "Invalid login credentials" }); if (!u.confirmed) return json(res, 400, { error_code: "email_not_confirmed", msg: "Email not confirmed" }); return json(res, 200, issue(u)); }
      if (gt === "refresh_token") { const id = S.refresh[b.refresh_token]; if (!id) return json(res, 400, { error_code: "invalid_grant" }); delete S.refresh[b.refresh_token]; return json(res, 200, issue(S.users[id])); }
    }
    if (p === "/auth/v1/user") { const u = authUser(req); if (!u) return json(res, 401, { error_code: "bad_jwt" }); if (req.method === "PUT") { const b = await readBody(req); if (String(b.password || "").length < 8) return json(res, 422, { error_code: "weak_password" }); u.password = b.password; } return json(res, 200, { id: u.id, email: u.email }); }
    if (p === "/auth/v1/recover" && req.method === "POST") return json(res, 200, {});
    if (p === "/auth/v1/logout") return json(res, 204, null);
    if (p === "/auth/v1/authorize") {
      if (!S.settings[url.searchParams.get("provider")]) { res.writeHead(400); return res.end("provider disabled"); }
      let u = byEmail("social@test.local"); if (!u) { u = { id: uid(), email: "social@test.local", password: "x", confirmed: true, otp: "" }; S.users[u.id] = u; }
      const t = issue(u); res.writeHead(302, { Location: url.searchParams.get("redirect_to") + "#access_token=" + t.access_token + "&refresh_token=" + t.refresh_token + "&expires_in=3600&token_type=bearer" }); return res.end();
    }
    /* ── PostgREST rpc ── */
    const m = /^\/rest\/v1\/rpc\/((?:portal_[a-z_]+)|staff_me)$/.exec(p);
    if (m && req.method === "POST") { const u = authUser(req); if (!u) return json(res, 401, { code: "PGRST301", message: "JWT" }); if (m[1] === "staff_me" && S.staffFail) return json(res, 500, { code: "XX000", message: "boom" }); if (m[1] === "portal_workspace" && S.wsFail) return json(res, 404, { code: "PGRST202", message: "Could not find the function" }); const b = await readBody(req); return json(res, 200, rpc(m[1], u, b)); }
    /* ── وسيط المنصة (محاكاة): يُمرَّر لمعالج يوفّره الاختبار (opts.proxy)؛ بلا معالج ⇒ 404 كما لو لم تُنشر الدالة ── */
    if ((p === "/functions/v1/sabyor-apps-proxy" || p === "/functions/v1/platform-proxy") && opts.proxy) return opts.proxy(req, res, { authUser, readBody, json, S });
    json(res, 404, { error: "not_found" });
  });

  const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".png": "image/png", ".txt": "text/plain" };
  const web = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
    if (/^\/__ext\//.test(p)) { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return res.end("<!doctype html><title>external</title><p>external page stub</p>"); }   // وجهة رابط الفتح/الدفع في اختبار بطاقة التطبيق
    const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("404"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  });
  return new Promise((ok) => api.listen(apiPort, "127.0.0.1", () => web.listen(webPort, "127.0.0.1", () => ok({ state: S, close: () => { api.close(); web.close(); } }))));
}
module.exports = { start };
if (require.main === module) {
  const a = process.argv.slice(2), root = path.resolve(a[0] || "."), apiPort = +(a[1] || 8794), webPort = +(a[2] || 8793);
  start({ root, apiPort, webPort }).then(() => console.log("محاكاة: web " + webPort + " · api " + apiPort + " · " + root));
}
