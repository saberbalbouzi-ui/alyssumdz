/* أرصدة LAURA: 1 رصيد = 0.01 USD (سعر بيع). تصنيف العملية، تسعير النموذج الفعلي، وعمليات الرصيد الذرّية. بلا أسرار. */
export const CREDIT_USD = 0.01;
export const PACKAGES = [{ credits: 500, usd: 5 }, { credits: 1200, usd: 10 }, { credits: 3000, usd: 25 }, { credits: 7000, usd: 50 }];
export const COSTS = { simple: 1, medium: 2, compound: 3, deep: 5 };
/** أسعار المزوّد لكل مليون رمز [إدخال، إخراج] بالدولار (Groq الفعلي). نموذج غير معروف ← تكلفة null (لا هامش نهائي). */
export const PRICES = { "openai/gpt-oss-120b": [0.33, 0.71], "openai/gpt-oss-20b": [0.17, 0.36], "qwen/qwen3.8-27b": [0.8, 4.0] };
/** تكلفة مجموعة استدعاءات نموذج: null إن جُهل سعر أي منها. الاحتياطي يُحتسب بتكلفته الفعلية لكنه لا يغيّر الأرصدة. */
export function llmCostUsd(calls) { let t = 0; for (const c of calls) { const p = PRICES[c.model]; if (!p || c.in == null || c.out == null) return null; t += (c.in * p[0] + c.out * p[1]) / 1e6; } return Math.round(t * 1e8) / 1e8; }
/** تصنيف العملية: بسيط (≤1 أداة) · متوسط (2 أو مقارنة) · مركّب (3–4) · عميق (≥5 أو 4 جولات). الأدوات الوصفية (request_tools) لا تُحتسب. */
export function classify(steps, rounds) {
  const n = steps.filter((s) => s.name !== "request_tools").length, names = new Set(steps.map((s) => s.name)); let c = n >= 5 || rounds >= 4 ? "deep" : n >= 3 ? "compound" : n === 2 || names.has("sales_compare") ? "medium" : "simple";
  return { op_class: c, credits: COSTS[c], tool_calls: n };
}
export const getBalance = async (db, tid) => (await db.one("SELECT balance FROM lr_credits WHERE tenant_id=?", tid))?.balance ?? 0;
/** منح رصيد (إداري): idempotent بـ ref ولا يتكرر. */
export async function grant(db, tid, credits, ref, actor, note, now) {
  if (!Number.isSafeInteger(credits) || credits <= 0 || credits > 1_000_000) return { error: "invalid_credits" };
  const dup = await db.one("SELECT 1 AS x FROM lr_credit_log WHERE tenant_id=? AND req_id=? AND kind='grant'", tid, ref); if (dup) return { duplicate: true, balance: await getBalance(db, tid) };
  await db.run("INSERT OR IGNORE INTO lr_credits (tenant_id,balance,updated_at) VALUES (?,0,?)", tid, now); await db.run("UPDATE lr_credits SET balance=balance+?, updated_at=? WHERE tenant_id=?", credits, now, tid);
  const bal = await getBalance(db, tid); try { await db.run("INSERT INTO lr_credit_log (tenant_id,req_id,kind,actor,credits,balance_after,status,note,created_at) VALUES (?,?,?,?,?,?,?,?,?)", tid, ref, "grant", actor, credits, bal, "ok", String(note ?? "").slice(0, 200), now); } catch { /* سباق نفس ref */ }
  return { balance: bal };
}
/** يخصم مرة واحدة لكل (متجر، req_id). لا ينزل تحت الصفر: إن نقص الرصيد يخصم المتاح ويسجّل partial. */
export async function charge(db, tid, rec, now) {
  const dup = await db.one("SELECT credits,balance_after FROM lr_credit_log WHERE tenant_id=? AND req_id=? AND kind='charge'", tid, rec.req_id); if (dup) return { duplicate: true, charged: 0, balance: await getBalance(db, tid) };
  let ins; try { ins = await db.run("INSERT INTO lr_credit_log (tenant_id,req_id,kind,actor,op_class,credits,credits_due,balance_after,model,fell_back,in_tokens,out_tokens,tool_calls,cost_usd,status,reply,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", tid, rec.req_id, "charge", rec.actor, rec.op_class, 0, rec.credits, 0, rec.model, rec.fell_back ? 1 : 0, rec.in_tokens, rec.out_tokens, rec.tool_calls, rec.cost_usd, "pending", rec.reply, now); } catch { return { duplicate: true, charged: 0, balance: await getBalance(db, tid) }; }
  const row = await db.one("SELECT id FROM lr_credit_log WHERE tenant_id=? AND req_id=? AND kind='charge'", tid, rec.req_id), bal0 = await getBalance(db, tid), take = Math.min(rec.credits, bal0);
  const u = take > 0 ? await db.run("UPDATE lr_credits SET balance=balance-?, updated_at=? WHERE tenant_id=? AND balance>=?", take, now, tid, take) : { changes: 0 }, took = u.changes ? take : 0, bal = await getBalance(db, tid);
  await db.run("UPDATE lr_credit_log SET credits=?, balance_after=?, status=? WHERE id=?", took, bal, took === rec.credits ? "ok" : "partial", row.id); return { charged: took, due: rec.credits, balance: bal, partial: took < rec.credits };
}
export const replayOf = async (db, tid, reqId) => { const r = await db.one("SELECT reply,op_class,credits,balance_after FROM lr_credit_log WHERE tenant_id=? AND req_id=? AND kind='charge'", tid, reqId); if (!r?.reply) return null; try { return { saved: JSON.parse(r.reply), op_class: r.op_class, credits: r.credits }; } catch { return null; } };
