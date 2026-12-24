/* منع إعادة الاستعمال متعدد المستويات: SHA-256 (بايتات)، بصمة إدراكية للصورة كاملة وأرباعها، بصمة المحتوى (حسابٌ+مرجع+مبلغ)، ومرجع العملية وحده.
 * البصمة الإدراكية وحدها لا ترفض (وصولان مختلفان من النموذج نفسه قد يتقاربان): الرفض يلزمه تطابق محتوى، وإلا إشارة مراجعة. */
import { pHash, hamming, hashBands, boxResize } from "./image.js";

export const NEAR = 6, NEAR_STRICT = 3;
export function imageHashes(img) {
  const { w, h, gray } = img, out = { whole: "w:" + pHash(gray, w, h) }, hw = w >> 1, hh = h >> 1;
  const sub = (x0, y0, ww, hh2) => { const g = new Float32Array(ww * hh2); for (let y = 0; y < hh2; y++) for (let x = 0; x < ww; x++) g[y * ww + x] = gray[(y0 + y) * w + x0 + x]; return pHash(g, ww, hh2); };
  out.q = [sub(0, 0, hw, hh), sub(hw, 0, w - hw, hh), sub(0, hh, hw, h - hh), sub(hw, hh, w - hw, h - hh)].map((v, i) => `q${i}:${v}`);
  return out;
}
/** يبحث عن بصمات قريبة مسجّلة سابقاً (طلب آخر). يعيد [{ order_id, merchant_id, kind, dist }] */
export async function findNear(ctx, hashes, orderId) {
  const found = [];
  for (const tagged of [hashes.whole, ...hashes.q]) { const [kind, hex] = tagged.split(":"), bands = hashBands(hex); const seen = new Set();
    for (let b = 0; b < 8; b++) { const rows = await ctx.db.all("SELECT phash, order_id, merchant_id FROM vf_ccp_phash_band WHERE band=? AND val=? AND order_id<>? LIMIT 50", b, bands[b], orderId).catch(() => []); for (const r of rows) { const key = r.phash + "|" + r.order_id; if (seen.has(key)) continue; seen.add(key); const [k2, hex2] = String(r.phash).split(":"); if (k2 !== kind) continue; const d = hamming(hex, hex2); if (d <= NEAR) found.push({ order_id: r.order_id, merchant_id: r.merchant_id, kind, dist: d }); } } }
  return found;
}
export function registerStmts(guardedFn, hashes, orderId, merchantId, now) {
  const rows = []; for (const tagged of [hashes.whole, ...hashes.q]) { const hex = tagged.split(":")[1], bands = hashBands(hex); bands.forEach((val, band) => rows.push(guardedFn("INSERT INTO vf_ccp_phash_band (band,val,phash,order_id,merchant_id,created_at) SELECT ?,?,?,?,?,? WHERE {GUARD}", band, val, tagged, orderId, merchantId, now))); }
  return rows;
}
export { boxResize };
