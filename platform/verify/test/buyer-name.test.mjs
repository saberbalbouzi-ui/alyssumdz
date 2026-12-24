/* اسم صاحب الطلب: شرط كشف بيانات CCP (منع إيداع الطرف الثالث) — الرموز name_required / name_invalid / name_mismatch */
import { Tally, makeEnv, seedMerchant, newOrder, driveBuyer } from "./_harness.mjs";
import { createApiKey } from "../src/api/auth.js";
const t = Tally("buyer-name"), env = await makeEnv(), m = await seedMerchant(env), st = (id) => env.q("SELECT * FROM vf_orders WHERE id=?", id);
const matched = async (over = {}) => { const o = await newOrder(env, m, over); const r = await driveBuyer(env, o.token, { until: "matched" }); if (!r.ok) throw new Error(JSON.stringify(r)); return o; };
const method = (o, body) => env.call("POST", `/v1/pay/${o.token}/method`, body);

// 1) لا اسم أصلاً → name_required، ولا تُكشف البيانات
{ const o = await matched(); const [s, j] = await method(o, { method: "ccp" }); t.ok("no name at all → 400 name_required", s === 400 && j.error?.code === "name_required", j); t.eq("details not revealed, state unchanged", st(o.id).state, "DEAL_MATCHED"); t.eq("nothing stored", st(o.id).buyer_name, null); }
// 2) اسم غير صالح
for (const [why, name] of [["one word", "Karim"], ["digits", "Karim 123 Benali"], ["symbols", "Karim@ Benali"], ["mixed scripts", "كريم Benali"], ["too short", "A B"]]) { const o = await matched(); const [s, j] = await method(o, { method: "ccp", buyer_name: name }); t.ok(`invalid (${why}) → 400 name_invalid`, s === 400 && j.error?.code === "name_invalid", [s, j]); }
// 3) مُعلَن لاتيني: يُسجَّل المصدر declared ويُعاد الإملاء المتوقع
{ const o = await matched(); const [s, j] = await method(o, { method: "ccp", buyer_name: "Karim Benali" }); const r = st(o.id);
  t.ok("declared Latin name → ok, src=declared, latin copy stored", s === 200 && r.buyer_name === "Karim Benali" && r.buyer_name_src === "declared" && r.buyer_name_latin === "Karim Benali" && j.donor_name_expected === "Karim Benali", [s, j, r]);
  const [s2, j2] = await method(o, { method: "ccp", buyer_name: "Someone Else" }); t.ok("idempotent repeat: same details, name NOT overwritten", s2 === 200 && j2.ccp_number === j.ccp_number && st(o.id).buyer_name === "Karim Benali", [s2, j2]); }
// 4) مُعلَن عربي: يحتاج إملاءً لاتينياً متسقاً
{ const o = await matched(); let [s, j] = await method(o, { method: "ccp", buyer_name: "سليم حمدي" }); t.ok("declared Arabic without Latin → name_required (field buyer_name_latin)", s === 400 && j.error?.code === "name_required", j);
  [s, j] = await method(o, { method: "ccp", buyer_name: "سليم حمدي", buyer_name_latin: "Karim Benali" }); t.ok("Latin spelling of another person → name_mismatch", s === 400 && j.error?.code === "name_mismatch", j);
  [s, j] = await method(o, { method: "ccp", buyer_name: "سليم حمدي", buyer_name_latin: "سليم حمدي" }); t.ok("Latin field not Latin → name_invalid", s === 400 && j.error?.code === "name_invalid", j);
  t.eq("still unrevealed after refusals", st(o.id).state, "DEAL_MATCHED");
  [s, j] = await method(o, { method: "ccp", buyer_name: "سليم حمدي", buyer_name_latin: "Salim Hamdi" }); t.ok("consistent Arabic + Latin → ok", s === 200 && j.donor_name_expected === "Salim Hamdi" && st(o.id).buyer_name === "سليم حمدي" && st(o.id).buyer_name_latin === "Salim Hamdi", [s, j]); }
// 5) اسم من التاجر (عربي): لا يُستبدل بما يُعلنه الزبون، والإملاء اللاتيني يُفحص باتساقه معه
{ const o = await matched({ buyer_name: "محمد الأمين بلحاج" }); t.eq("merchant name stored with src=merchant", [st(o.id).buyer_name, st(o.id).buyer_name_src], ["محمد الأمين بلحاج", "merchant"]);
  let [s, j] = await method(o, { method: "ccp" }); t.ok("merchant Arabic name, no Latin → name_required", s === 400 && j.error?.code === "name_required", j);
  [s, j] = await method(o, { method: "ccp", buyer_name: "Karim Benali", buyer_name_latin: "Karim Benali" }); t.ok("buyer cannot swap the merchant-registered name (Latin of someone else → mismatch)", s === 400 && j.error?.code === "name_mismatch", j);
  [s, j] = await method(o, { method: "ccp", buyer_name_latin: "Mohamed El Amine Belhadj" }); t.ok("consistent Latin spelling accepted; name stays the merchant's", s === 200 && st(o.id).buyer_name === "محمد الأمين بلحاج" && st(o.id).buyer_name_src === "merchant" && st(o.id).buyer_name_latin === "Mohamed El Amine Belhadj", [s, j, st(o.id)]); }
{ const o = await matched({ buyer_name: "Amine Belhadj" }); const [s, j] = await method(o, { method: "ccp" }); t.ok("merchant Latin name → no extra input needed", s === 200 && j.donor_name_expected === "Amine Belhadj", [s, j]); }
{ const [, ] = [0]; let threw = false; try { await newOrder(env, m, { buyer_name: "x" }); } catch (e) { threw = e.status === 400 || /buyer_name/.test(String(e.message)); } t.ok("merchant-supplied invalid buyer_name rejected at creation", threw); }
// 6) BaridiMob لا يتأثر
{ const o = await matched(); const [s, j] = await method(o, { method: "baridimob" }); t.ok("baridimob needs no name", s === 200 && j.rip && st(o.id).buyer_name == null, [s, j]); }
// 7) الخصوصية: الاسم يظهر في جلسة المشتري نفسه وللتاجر فقط
{ const o = await matched({ buyer_name: "Amine Belhadj" }); const o2 = await matched({ buyer_name: "Other Person" });
  const [, mine] = await env.call("GET", `/v1/pay/${o.token}`); t.ok("buyer's own session exposes own name only", mine.buyer_name === "Amine Belhadj" && !JSON.stringify(mine).includes("Other Person"), mine);
  const [s404, bad] = await env.call("GET", `/v1/pay/${o.token}x`); t.ok("bad token leaks nothing", s404 >= 400 && !JSON.stringify(bad).includes("Belhadj"), bad);
  const ak = (await createApiKey(env.ctx, m.id, "k")).key; const [s1, j1] = await env.call("GET", `/v1/merchant/payments/${o.id}`, null, { headers: { authorization: "Bearer " + ak } }); t.ok("merchant detail shows name + source", s1 === 200 && j1.buyer_name === "Amine Belhadj" && j1.buyer_name_src === "merchant", j1);
  const [s0] = await env.call("GET", `/v1/merchant/payments/${o.id}`); t.ok("unauthenticated merchant detail refused", s0 === 401 || s0 === 403, s0); }
// الدفع من صاحب الحساب المستفيد نفسه مرفوض قبل كشف البيانات
{ await env.ctx.db.run("UPDATE vf_accounts SET holder_name=? WHERE merchant_id=? AND type='ccp'", "Salah Belmazi", m.id);
  const o = await matched(); for (const [why, nm] of [["same name", "Salah Belmazi"], ["near spelling", "Saleh Balmazi"]]) { const [s, j] = await method(o, { method: "ccp", buyer_name: nm }); t.ok(`buyer == account holder (${why}) → 400 self_payment, nothing stored`, s === 400 && j.error?.code === "self_payment" && st(o.id).buyer_name === null && st(o.id).state === "DEAL_MATCHED", j); }
  const [s3] = await method(o, { method: "ccp", buyer_name: "Karim Benali" }); t.ok("a different person still proceeds", s3 === 200); }
t.done();
