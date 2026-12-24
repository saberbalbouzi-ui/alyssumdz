import { HttpError } from "../lib/http.js";
import { CATEGORIES, pickDecoys } from "./catalog.js";
import { randHex, randInt, shuffle } from "../lib/util.js";

export const QUESTION = "ما هي السلعة أو الخدمة التي تدفع مقابلها الآن؟";
/** يُنشئ محاولة سؤال مموّه: الصحيح (buyer_label من البائع) + 3 مموّهة من فئات أخرى. معرّفات الخيارات عشوائية لكل محاولة. */
export async function currentChallenge(ctx, order, maxAttempts) {
  const open = await ctx.db.one("SELECT * FROM vf_challenges WHERE order_id=? AND answered_id IS NULL ORDER BY attempt DESC LIMIT 1", order.id);
  if (open) return publicChallenge(open, maxAttempts);
  const attempt = order.challenge_attempts + 1; if (attempt > maxAttempts) throw new HttpError(403, "challenge_exhausted", "استُنفدت محاولات المطابقة");
  const decoys = pickDecoys(order.category, order.buyer_label, 3, randInt); if (decoys.length < 3) throw new HttpError(500, "challenge_unavailable", "تعذر تكوين السؤال");
  const correct = { id: randHex(6), label: order.buyer_label }, opts = shuffle([correct, ...decoys.map((label) => ({ id: randHex(6), label }))]);
  try { await ctx.db.run("INSERT INTO vf_challenges (order_id,attempt,options,correct_id,created_at) VALUES (?,?,?,?,?)", order.id, attempt, JSON.stringify(opts), correct.id, ctx.now()); }
  catch (e) { if (/UNIQUE/i.test(String(e?.message))) return currentChallenge(ctx, order, maxAttempts); throw e; }
  return publicChallenge(await ctx.db.one("SELECT * FROM vf_challenges WHERE order_id=? AND attempt=?", order.id, attempt), maxAttempts);
}
const publicChallenge = (row, max) => ({ question: QUESTION, options: JSON.parse(row.options).map(({ id, label }) => ({ id, label })), attempt: row.attempt, max_attempts: max });
/** يسجّل إجابة المشتري. الإجابة الصحيحة لا تظهر أبداً للمشتري قبل الإجابة (تُخزَّن في الخادم فقط). */
export async function answerChallenge(ctx, order, optionId) {
  const row = await ctx.db.one("SELECT * FROM vf_challenges WHERE order_id=? AND answered_id IS NULL ORDER BY attempt DESC LIMIT 1", order.id);
  if (!row) throw new HttpError(409, "no_open_challenge", "اطلب السؤال أولاً");
  const valid = JSON.parse(row.options).some((o) => o.id === optionId); if (!valid) throw new HttpError(400, "validation_error", "خيار غير معروف");
  const correct = optionId === row.correct_id ? 1 : 0;
  const c = await ctx.db.run("UPDATE vf_challenges SET answered_id=?, correct=?, answered_at=? WHERE id=? AND answered_id IS NULL", optionId, correct, ctx.now(), row.id);
  if (!c.changes) throw new HttpError(409, "already_answered", "أُجيب هذا السؤال");
  return { correct: !!correct, attempt: row.attempt };
}
export { CATEGORIES };
