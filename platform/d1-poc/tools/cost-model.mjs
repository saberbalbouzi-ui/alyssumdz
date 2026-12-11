/* نموذج تكلفة تقديري: Cloudflare Workers + D1 (+ R2 + Custom Hostnames) لـ100 و1000 متجر.
   كل سعر/حدّ مأخوذ من صفحات Cloudflare الرسمية (مقروءة في 2026-12-11، الروابط في التقرير §9). كل «افتراضات الحمل» أدناه افتراضات مسمّاة لا حقائق،
   ومدخلات rows_read/rows_written تأتي من قياس D1 المحلي (test/rows-metering.test.mjs) إن مُرِّر D1POC_METER_OUT.
   الاستعمال: node tools/cost-model.mjs [meter.json]   ← يطبع JSON + جدول Markdown */
import fs from "node:fs";
const PRICE = { // الرسمي 2026-12-11
  workers: { base: 5, reqIncluded: 10e6, reqPerM: 0.30, cpuIncludedMs: 30e6, cpuPerMms: 0.02 },
  d1: { readsIncluded: 25e9, readsPerM: 0.001, writesIncluded: 50e6, writesPerM: 1.0, storageIncludedGB: 5, storagePerGB: 0.75, dbsIncluded: 100000, perExtraDb: 0.10 },
  r2: { freeGB: 10, perGB: 0.0185, classAfree: 1e6, classAperM: 4.5, classBfree: 10e6, classBperM: 0.36 },
  saas: { includedHostnames: 100, perExtra: 0.10 },
};
const LIMITS = { dbMaxGB: 10, perDbQpsAt1ms: 1000, bindingsPerWorker: 5000 };
const meter = process.argv[2] && fs.existsSync(process.argv[2]) ? Object.fromEntries(JSON.parse(fs.readFileSync(process.argv[2], "utf8")).map((o) => [o.op, o])) : null;
const m = (prefix, k, dflt) => { if (!meter) return dflt; const o = Object.values(meter).find((x) => x.op.startsWith(prefix)); return o ? o[k] : dflt; };
/* حجم الصف (بايت) من القياس الفعلي (§7): visits 64.2MB/1.5M صف، orders 33.1MB/50k صف (الجدول+فهارسه، results/measure-small-and-large.json)؛ الباقي (سجلات/زبائن/…) ≈ 2.2MB للمتجر النموذجي */
const B = { visit: 64221184 / 1500041, order: 33124352 / 50000, other: 2.2e6, assetsSmallGB: 0.3, assetsMedGB: 2 };
const SC = {
  small: { orders: 400, hits: 25000, beat: 25000, adminList: 100, analytics: 60, retentionMonths: 6, assetsGB: B.assetsSmallGB, imgMiss: 0.2 },
  medium: { orders: 4000, hits: 400000, beat: 400000, adminList: 2000, analytics: 1500, retentionMonths: 6, assetsGB: B.assetsMedGB, imgMiss: 0.2 },
};
const CPU_MS = 5;   // افتراض: وسطي ms CPU لكل طلب API (مجال عدم اليقين ×0.4–×3)
function perStore(s, opt = false) {
  const visitsTbl = s.hits * s.retentionMonths, ordersTbl = s.orders * s.retentionMonths;
  const dbBytes = visitsTbl * B.visit + ordersTbl * B.order + B.other;
  const rr = { hit: m("hit:", "rows_read", 0), hitW: m("hit:", "rows_written", 2), beatW: m("presence", "rows_written", 2), ordW: m("طلب جديد", "rows_written", 5), ordR: m("طلب: عدّ حسب الهاتف", "rows_read", 5) + m("طلب: عدّ حسب IP", "rows_read", 5), listR: Math.min(2000, ordersTbl) };
  /* تحميل لوحة التحليلات = 6 استعلامات (863-868) */ const analyticsR = opt ? 3000 /* جدول تجميع يومي مُحدَّث عند الكتابة: ~90 يوماً × بضع صفحات */ : visitsTbl * 5.7 /* مقيس على القاعدة النموذجية: 863 (1.0×) + 866 (2.0×) + 868 لـ30 يوماً (1.7×) + 864 (1.0× مفترض) */;   // 863 + 866 تمسح كل الزيارات (الاستعلامان الأغلى) ← نقدّر مسحتين كاملتين لكل تحميل
  const reads = s.adminList * rr.listR + s.analytics * analyticsR + s.orders * (rr.ordR + 4) + s.hits * rr.hit;
  const writes = s.hits * rr.hitW + (opt ? 0 /* presence خارج D1 (KV/DO) */ : s.beat * rr.beatW) + s.orders * (rr.ordW + 6 /*promo+audit+extra*/) + s.adminList * 0.1 * 4;
  const requests = s.hits + s.beat + s.orders * 6 + s.adminList + s.analytics;
  return { dbBytes, reads, writes, requests, assetsGB: s.assetsGB, rr };
}
function fleet(n, s, model, opt) {
  const p = perStore(s, opt), tot = { reads: p.reads * n, writes: p.writes * n, requests: p.requests * n, storageGB: p.dbBytes * n / 1e9, assetsGB: p.assetsGB * n };
  const w = PRICE.workers, d = PRICE.d1, r = PRICE.r2, sa = PRICE.saas;
  const workers = w.base + Math.max(0, tot.requests - w.reqIncluded) / 1e6 * w.reqPerM + Math.max(0, tot.requests * CPU_MS - w.cpuIncludedMs) / 1e6 * w.cpuPerMms;
  const d1 = Math.max(0, tot.reads - d.readsIncluded) / 1e6 * d.readsPerM + Math.max(0, tot.writes - d.writesIncluded) / 1e6 * d.writesPerM + Math.max(0, tot.storageGB - d.storageIncludedGB) * d.storagePerGB + (model === "per-store" ? Math.max(0, n - d.dbsIncluded) * d.perExtraDb : 0);
  const classB = tot.requests * 0.1 * 2 * s.imgMiss;   // افتراض: 10% من الطلبات صفحات، صورتان لكل صفحة، نسبة الإخفاق في الكاش 20%
  const r2 = Math.max(0, tot.assetsGB - r.freeGB) * r.perGB + Math.max(0, classB - r.classBfree) / 1e6 * r.classBperM;
  const saas = Math.max(0, n - sa.includedHostnames) * sa.perExtra;
  const dbSizeGB = model === "shared" ? tot.storageGB : tot.storageGB / n;
  const qps = tot.requests * 3 / (30 * 24 * 3600) * 10;   // 3 استعلامات/طلب، ذروة = 10× الوسطي (افتراضان)
  const feasible = { dbSizeOk: dbSizeGB <= LIMITS.dbMaxGB, qpsOk: model === "shared" ? qps <= LIMITS.perDbQpsAt1ms : (qps / n) <= LIMITS.perDbQpsAt1ms, bindingsOk: model === "per-store" ? n <= LIMITS.bindingsPerWorker : true };
  return { n, model, queries: opt ? "optimized" : "as-is", usd_month: { workers, d1, r2, saas, total: workers + d1 + r2 + saas }, usage: { requests_M: tot.requests / 1e6, rows_read_M: tot.reads / 1e6, rows_written_M: tot.writes / 1e6, storage_GB: tot.storageGB, db_size_GB_each: dbSizeGB, peak_qps_per_db: model === "shared" ? qps : qps / n }, feasible };
}
const rows = []; for (const [sn, s] of Object.entries(SC)) for (const n of [100, 1000]) for (const model of ["per-store", "shared"]) for (const opt of [false, true]) rows.push({ scenario: sn, ...fleet(n, s, model, opt) });
const per = Object.fromEntries(Object.entries(SC).map(([k, s]) => [k, [false, true].map((o) => (({ dbBytes, reads, writes, requests }) => ({ db_MB: +(dbBytes / 1e6).toFixed(1), rows_read_M: +(reads / 1e6).toFixed(2), rows_written_M: +(writes / 1e6).toFixed(2), requests_k: +(requests / 1e3).toFixed(0) }))(perStore(s, o)))]));
console.log(JSON.stringify({ metered: !!meter, assumptions: SC, cpu_ms_per_request: CPU_MS, per_store_month: per, fleets: rows }, null, 1));
console.log("\n| سيناريو | متاجر | العزل | الاستعلامات | Workers$ | D1$ | R2$ | Cloudflare-for-SaaS$ | المجموع$/شهر | حجم القاعدة (GB) | ذروة qps/قاعدة | ضمن الحدود؟ |\n|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const r of rows) console.log(`| ${r.scenario} | ${r.n} | ${r.model} | ${r.queries} | ${r.usd_month.workers.toFixed(2)} | ${r.usd_month.d1.toFixed(2)} | ${r.usd_month.r2.toFixed(2)} | ${r.usd_month.saas.toFixed(2)} | ${r.usd_month.total.toFixed(2)} | ${r.usage.db_size_GB_each.toFixed(2)} | ${r.usage.peak_qps_per_db.toFixed(1)} | ${Object.values(r.feasible).every(Boolean) ? "نعم" : "لا (" + Object.entries(r.feasible).filter(([, v]) => !v).map(([k]) => k).join(",") + ")"} |`);
