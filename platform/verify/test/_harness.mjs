/* أدوات الاختبار: D1 فوق node:sqlite، ساعة قابلة للتحكم، DNS وهمي، موقّع DKIM حقيقي (RSA عبر WebCrypto)، وبناء رسائل BaridiMob تجريبية.
   كل ما هنا للاختبار فقط ولا يُستورد من src/. */
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createCtx } from "../src/core/ctx.js";
import { b64u, enc, randHex } from "../src/lib/util.js";
import { createApp } from "../src/api/app.js";

export const T0 = Date.parse("2026-12-20T10:00:00Z");
export function Tally(name = "") {
  const t = { total: 0, fails: 0 };
  t.ok = (n, c, x) => { t.total++; if (!c) { t.fails++; console.log("✗ " + n + (x === undefined ? "" : " " + (typeof x === "string" ? x : JSON.stringify(x)).slice(0, 500))); } };
  t.eq = (n, a, b) => t.ok(n, JSON.stringify(a) === JSON.stringify(b), { got: a, want: b });
  t.done = () => { console.log(t.fails ? `✗ ${name} ${t.fails} من ${t.total} فشل` : `✓ ${name} ${t.total} فحصاً ناجحاً`); process.exit(t.fails ? 1 : 0); }; return t;
}
export function makeD1() {
  const db = new DatabaseSync(":memory:"); db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  const nz = (a) => a.map((v) => (v === undefined ? null : v));
  const runOne = (sql, a) => { const r = db.prepare(sql).run(...nz(a)); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: Number(r.changes) } }; };
  const d1 = { prepare: (sql) => ({ bind: (...a) => ({ __sql: sql, __a: a, first: async () => db.prepare(sql).get(...nz(a)) ?? null, all: async () => ({ results: db.prepare(sql).all(...nz(a)) }), run: async () => runOne(sql, a) }) }),
    batch: async (stmts) => { db.exec("BEGIN"); try { const out = stmts.map((s) => runOne(s.__sql, s.__a)); db.exec("COMMIT"); return out; } catch (e) { db.exec("ROLLBACK"); throw e; } } };
  return { d1, raw: db, q: (sql, ...a) => db.prepare(sql).get(...nz(a)), qa: (sql, ...a) => db.prepare(sql).all(...nz(a)) };
}
export const ENV = { ENVIRONMENT: "test", DEPLOYMENT: "standalone", PUBLIC_URL: "https://verify.test", MAIL_DOMAIN: "mail.verify.test", HASH_KEY: "h".repeat(40), SEAL_KEY: "s".repeat(40), SSO_SECRET: "sso-secret-0123456789abcdef0123456789", BOOTSTRAP_TOKEN: "bootstrap-token-0123456789", TURNSTILE_SECRET: "", GOOGLE_CLIENT_ID: "" };

export async function makeEnv({ env = {}, trustedDomains = ["baridimob.test"], dnsMap = {}, live = false } = {}) {
  const dbx = makeD1(), clock = { t: T0 }, fetchLog = [];
  const fake = { handler: null, calls: fetchLog };
  const fetchFn = async (url, init = {}) => { fetchLog.push({ url, init }); const r = fake.handler ? await fake.handler(url, init) : [200, "{}"]; return { status: r[0], headers: { get: () => null }, text: async () => (typeof r[1] === "string" ? r[1] : JSON.stringify(r[1])), json: async () => (typeof r[1] === "string" ? JSON.parse(r[1]) : r[1]) }; };
  const dns = async (name) => dnsMap[name.toLowerCase()] ?? [];
  const store = new Map(), otpSent = [];
  const ctx = createCtx({ d1: dbx.d1, env: { ...ENV, ...env }, clock: () => clock.t, fetchFn, dns, store: { put: async (k, v) => store.set(k, v), get: async (k) => store.get(k) ?? null, delete: async (k) => store.delete(k) }, otp: { send: async (phone, code) => { otpSent.push({ phone, code }); return true; } } });
  await ctx.setSetting("sys:trusted_sender_domains", trustedDomains);
  await ctx.setSetting("sys:ccp_live_required", !!live);   // الاختبارات القديمة تستعمل رفع الصورة الواحدة؛ اختبارات الإثبات الحي تمرّر live:true
  const app = createApp(ctx);
  async function call(method, path, body = null, { cookie = "", csrf = "", headers = {}, query = {}, ip = "9.9.9.9", rawBody = null } = {}) {
    const h = { ...(cookie ? { cookie } : {}), ...(csrf ? { "x-csrf": csrf } : {}), ...headers };
    const bytes = rawBody ?? (body === null ? new Uint8Array(0) : enc.encode(typeof body === "string" ? body : JSON.stringify(body)));
    const r = await app.handle({ method, path, query, headers: { ...(rawBody || body === null ? {} : { "content-type": "application/json" }), ...h }, body: bytes, ip });
    let j = {}; try { j = JSON.parse(r.body) ?? {}; } catch { /* غير JSON */ }
    return [r.status, j, r.headers, r];
  }
  return { ctx, app, call, ...dbx, clock, fake, store, otpSent, dnsMap, advance: (s) => { clock.t += s * 1000; }, setTrusted: (d) => ctx.setSetting("sys:trusted_sender_domains", d) };
}

/* ───────── مفاتيح DKIM وتوقيع حقيقي ───────── */
export async function makeDkimKey(domain, selector = "s1") {
  const kp = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const spki = new Uint8Array(await crypto.subtle.exportKey("spki", kp.publicKey)), p = btoa(String.fromCharCode(...spki));
  return { domain, selector, privateKey: kp.privateKey, txt: `v=DKIM1; k=rsa; p=${p}`, dnsName: `${selector}._domainkey.${domain}` };
}
const relaxLine = (name, value) => name.toLowerCase() + ":" + value.replace(/\s+/g, " ").trim() + "\r\n";
const canonBody = (b) => { let x = b.replace(/\r?\n/g, "\r\n").split("\r\n").map((l) => l.replace(/[ \t]+$/, "").replace(/[ \t]+/g, " ")).join("\r\n").replace(/(\r\n)+$/, ""); return x ? x + "\r\n" : ""; };
/** يبني رسالة موقّعة. headers: كائن اسم→قيمة (بالترتيب)، body نص. opts.signed: أسماء الرؤوس الموقّعة، opts.tamperBody بعد التوقيع. */
export async function buildSigned({ headers, body, key, signed = ["from", "to", "subject", "date", "message-id"], tamperBody = null, extraSigHeaders = "" }) {
  const hs = Object.entries(headers), bh = b64u(await crypto.subtle.digest("SHA-256", enc.encode(canonBody(body))));
  const sigTags = `v=1; a=rsa-sha256; c=relaxed/relaxed; d=${key.domain}; s=${key.selector}; h=${signed.join(":")}; bh=${bh.replace(/-/g, "+").replace(/_/g, "/")}${"=".repeat((4 - (bh.length % 4)) % 4)}; b=`;
  const lines = signed.map((n) => { const e = hs.find(([k]) => k.toLowerCase() === n); return e ? relaxLine(n, e[1]) : ""; }).join("");
  const data = lines + relaxLine("dkim-signature", sigTags).replace(/\r\n$/, "");
  const sig = b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key.privateKey, enc.encode(data))), b64 = sig.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (sig.length % 4)) % 4);
  const head = [`DKIM-Signature: ${sigTags}${b64}`, ...hs.map(([k, v]) => `${k}: ${v}`), extraSigHeaders].filter(Boolean).join("\r\n");
  return enc.encode(head + "\r\n\r\n" + (tamperBody ?? body));
}
export function plainMail({ headers, body }) { return enc.encode(Object.entries(headers).map(([k, v]) => `${k}: ${v}`).join("\r\n") + "\r\n\r\n" + body); }

/** نص رسالة BaridiMob تجريبية (تنسيقات متعددة) */
export function baridiBody({ txid = "BM20261220001", amountText = "1 500,00 DA", rip = "00799999001234567890", dateText = "20/12/2026 10:05:30", format = "text" } = {}) {
  if (format === "html") return `<html><body><table><tr><td>Identifiant de la transaction</td><td>${txid}</td></tr><tr><td>Montant</td><td>${amountText}</td></tr><tr><td>Compte bénéficiaire</td><td>${rip}</td></tr><tr><td>Date</td><td>${dateText}</td></tr></table></body></html>`;
  if (format === "ar") return `إشعار تحويل\nرقم العملية: ${txid}\nالمبلغ: ${amountText}\nحساب المستفيد: ${rip}\nتاريخ العملية: ${dateText}\n`;
  return `Notification de virement BaridiMob\n\nIdentifiant de la transaction : ${txid}\nMontant : ${amountText}\nCompte bénéficiaire : ${rip}\nDate : ${dateText}\n`;
}
export const mailHeaders = ({ from = "BaridiMob <noreply@baridimob.test>", to = "x@y", subject = "Confirmation de virement", date = new Date(T0 + 5 * 60000).toUTCString(), ct = "text/plain; charset=utf-8", id = `<${randHex(6)}@baridimob.test>` } = {}) => ({ From: from, To: to, Subject: subject, Date: date, "Message-ID": id, "MIME-Version": "1.0", "Content-Type": ct });

/* ───────── بذور بيانات ───────── */
export async function seedMerchant(env, { name = "متجر الاختبار", ripAcc = "00799999001234567890", ccp = true, plan = null, settings = {} } = {}) {
  const now = env.ctx.now();
  if (plan) await env.ctx.db.run("INSERT OR IGNORE INTO vf_plans (id,name,monthly_price_minor,ops_limit,ccp_allowed,sms_layer_allowed,created_at) VALUES (?,?,?,?,?,?,?)", plan.id, plan.id, 0, plan.ops_limit ?? 0, plan.ccp_allowed ?? 1, plan.sms ?? 0, now);
  const m = await env.ctx.db.run("INSERT INTO vf_merchants (name,status,mode,plan_id,settings,created_at) VALUES (?,?,?,?,?,?)", name, "active", "standalone", plan?.id ?? null, JSON.stringify(settings), now);
  if (ripAcc) await env.ctx.db.run("INSERT INTO vf_accounts (merchant_id,type,label,rip,holder_name,is_default,created_at) VALUES (?,?,?,?,?,?,?)", m.id, "rip", "الرئيسي", ripAcc, "محمد التاجر", 1, now);
  if (ccp) await env.ctx.db.run("INSERT INTO vf_accounts (merchant_id,type,label,ccp_number,ccp_key,holder_name,is_default,created_at) VALUES (?,?,?,?,?,?,?,?)", m.id, "ccp", "CCP", "0012345678", "45", "محمد التاجر", 1, now);
  return await env.ctx.db.one("SELECT * FROM vf_merchants WHERE id=?", m.id);
}

/* ───────── مساعدات مسارات كاملة (تمرّ عبر الـAPI الحقيقي) ───────── */
import { createOrder } from "../src/core/orders.js";
export async function newOrder(env, merchant, over = {}) {
  const res = await createOrder(env.ctx, merchant, { title: "جلسة اختبار", buyer_label: "هاتف ذكي", category: "electronics", amount_dzd: "1500.00", ...over });
  return { id: res.order.id, token: res.pay_token, order: res.order, mailTo: null };
}
let phoneN = 0;
/** يقود المشتري حتى كشف بيانات الدفع. يعيد pay (بيانات الدفع). */
export async function driveBuyer(env, token, { method = "baridimob", phone = null, until = "pay", wrongFirst = false, device_fp = null, name = null, nameLatin = "Karim Benali" } = {}) {
  phone ??= "05" + String(51000000 + ++phoneN * 7).padStart(8, "0");
  let [s, j] = await env.call("POST", `/v1/pay/${token}/identity`, { phone, device_fp });
  if (s !== 200) return { error: j.error, status: s };
  if (j.otp_required) { const code = env.otpSent.at(-1).code; [s, j] = await env.call("POST", `/v1/pay/${token}/otp/verify`, { code }); if (s !== 200) return { error: j.error, status: s }; }
  if (until === "identity") return { ok: true };
  const answer = async (correct) => {
    const [, ch] = await env.call("GET", `/v1/pay/${token}/challenge`); const row = env.q("SELECT * FROM vf_challenges WHERE order_id=(SELECT id FROM vf_orders WHERE pay_token_hash=?) AND answered_id IS NULL ORDER BY attempt DESC LIMIT 1", await env.ctx.h("pay", token));
    const pick = correct ? row.correct_id : ch.options.find((o) => o.id !== row.correct_id).id; return env.call("POST", `/v1/pay/${token}/challenge`, { option_id: pick });
  };
  if (wrongFirst) { const [, r1] = await answer(false); if (!r1.retry) return { rejected: r1 }; }
  const [, m] = await answer(true); if (!m.matched) return { error: m };
  if (until === "matched") return { ok: true };
  [s, j] = await env.call("POST", `/v1/pay/${token}/method`, method === "ccp" ? { method, ...(name ? { buyer_name: name } : {}), ...(nameLatin ? { buyer_name_latin: nameLatin } : {}) } : { method }); return s === 200 ? { pay: j } : { error: j.error, status: s };
}
/** رسالة تحويل موقّعة DKIM من مصدر موثوق، موجّهة إلى عنوان الإثبات */
export async function trustedMail(env, key, { to, txid = "BM" + randHex(5).toUpperCase(), amountText = "1 500,00 DA", rip = "00799999001234567890", dateText = null, format = "text", sentAt = null, from = "BaridiMob <noreply@" + key.domain + ">", tamperBody = null, signed } = {}) {
  const when = new Date((sentAt ?? env.clock.t) - 60_000), pad = (n) => String(n).padStart(2, "0"), local = new Date(when.getTime() + 3600_000);
  dateText ??= `${pad(local.getUTCDate())}/${pad(local.getUTCMonth() + 1)}/${local.getUTCFullYear()} ${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:${pad(local.getUTCSeconds())}`;
  const body = baridiBody({ txid, amountText, rip, dateText, format });
  return buildSigned({ headers: mailHeaders({ from, to, date: new Date(sentAt ?? env.clock.t).toUTCString(), ct: format === "html" ? "text/html; charset=utf-8" : "text/plain; charset=utf-8" }), body, key, tamperBody, signed });
}
export const mailAddr = (env, o) => `pay-${o.mail_token}@${env.ctx.cfg.MAIL_DOMAIN}`;
