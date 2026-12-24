import { HttpError, ok } from "../core.js";
import { hmacHex, randHex } from "../util.js";

/**
 * ماسح المنتجات المربحة: (1) يجلب يومياً من AliExpress Affiliate API منتجات عليها تخفيض وتقييم عالٍ، (2) يبحث عن اسم كل منتج في سوق
 * الجزائر (Ouedkniss) ويحسب متوسط أرخص 3 أسعار، (3) يقارن السعرين بعد الشحن والبطاقة ويعرض لكل مستأجر ما يتجاوز ربحه المستهدف.
 *
 * البنية: جدولا sc_items وsc_market عامّان (كاش مشترك بلا بيانات مستأجر)، وإعدادات المستأجر وتنبيهاته في sc_cfg وsc_alerts.
 * الدوال النقية (sign/parse/evaluate/…) مصدَّرة للاختبار؛ الشبكة عبر ctx.fetchFn فقط، وأسرار AliExpress من ctx.config (لا تُخزَّن في القاعدة).
 * ملاحظات صدق: واجهة AliExpress لا تُرجع الوزن (يُقدَّر من العنوان والفئة ويُوسَم «تقديري»)، وتقييم النجوم يُشتق من evaluate_rate
 * (نسبة التقييمات الإيجابية ÷ 20)؛ ومحوّل Ouedkniss مبني على الواجهة العامة للموقع ولم يُجرَّب حياً — أي فشل يُسجَّل حالةً ولا يُعاد بالإلحاح
 * ولا يُتحايل على أي حجب (لا ترويسات مزيّفة)، والواجهة تعود للإدخال اليدوي.
 */
export const ALI_GW = "https://api-sg.aliexpress.com/sync";
export const OK_GQL = "https://api.ouedkniss.com/graphql";
const DAY = 86400, MAX_KW = 8, HIST_MAX = 14, MARKET_TTL = 3 * DAY, MARKET_RETRY = 12 * 3600;

/* ───────── الإعدادات الافتراضية والتنقية ───────── */
export const DEFAULT_CFG = Object.freeze({
  enabled: false, alerts: true, targetProfit: 10000, minDiscount: 25, minRating: 4.7, minSales: 50, maxWeight: 600,
  minPriceUsd: 2, maxPriceUsd: 180, rateUSD: 255, cardFeePct: 1, shipDzd: 0, bufferDzd: 500, keywords: [],
});
const clampN = (v, d, lo, hi) => { const n = +v; return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
export function cleanCfg(b = {}, base = DEFAULT_CFG) {
  const c = { ...DEFAULT_CFG, ...base };
  if ("enabled" in b) c.enabled = !!b.enabled; if ("alerts" in b) c.alerts = !!b.alerts;
  const num = (k, lo, hi) => { if (k in b) c[k] = clampN(b[k], c[k], lo, hi); };
  num("targetProfit", 500, 1_000_000); num("minDiscount", 0, 90); num("minRating", 3, 5); num("minSales", 0, 1_000_000); num("maxWeight", 50, 30_000);
  num("minPriceUsd", 0, 100_000); num("maxPriceUsd", 1, 100_000); num("rateUSD", 50, 1000); num("cardFeePct", 0, 10); num("shipDzd", 0, 50_000); num("bufferDzd", 0, 50_000);
  if (c.maxPriceUsd < c.minPriceUsd) c.maxPriceUsd = c.minPriceUsd;
  if ("keywords" in b) c.keywords = [...new Set((Array.isArray(b.keywords) ? b.keywords : String(b.keywords ?? "").split(/[,،\n]/)).map((k) => String(k).replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 40)).filter(Boolean))].slice(0, MAX_KW);
  return c;
}

/* ───────── توقيع واجهة AliExpress (sha256): HMAC لسلسلة المفاتيح المرتَّبة key+value ───────── */
export async function aliSign(params, secret) {
  const s = Object.keys(params).filter((k) => k !== "sign" && params[k] != null && params[k] !== "").sort().map((k) => k + params[k]).join("");
  return (await hmacHex(secret, s)).toUpperCase();
}
export async function aliRequest(cfg, method, biz, nowMs) {
  const p = { app_key: cfg.ALI_APP_KEY, timestamp: String(nowMs), sign_method: "sha256", method, ...biz };
  p.sign = await aliSign(p, cfg.ALI_APP_SECRET);
  return ALI_GW + "?" + new URLSearchParams(p).toString();
}

/* ───────── تحليل ردّ AliExpress (يتسامح مع اختلاف الغلاف) ───────── */
const toNum = (v) => { const n = parseFloat(String(v ?? "").replace(/[^\d.\-]/g, "")); return Number.isFinite(n) ? n : 0; };
export function parseAffiliate(json) {
  if (!json || typeof json !== "object") return { error: "bad_response", items: [] };
  const top = json.error_response || (json.code && json.message && !Object.keys(json).some((k) => /_response$/.test(k)) ? json : null);
  if (top) return { error: String(top.sub_msg || top.msg || top.message || top.code || "api_error").slice(0, 120), items: [] };
  const rk = Object.keys(json).find((k) => /_response$/.test(k)), root = rk ? json[rk] : json, res = root.resp_result ?? root;
  const code = res.resp_code ?? root.resp_code; if (code != null && +code !== 200) return { error: String(res.resp_msg || "resp_" + code).slice(0, 120), items: [] };
  let list = res.result?.products?.product ?? res.result?.products ?? res.products?.product ?? res.products ?? [];
  if (!Array.isArray(list)) list = list && typeof list === "object" ? [list] : [];
  const items = [];
  for (const p of list) {
    const pid = String(p.product_id ?? "").replace(/\D/g, ""); if (!pid) continue;
    const price = toNum(p.target_sale_price ?? p.target_app_sale_price ?? p.sale_price), orig = toNum(p.target_original_price ?? p.original_price);
    if (!(price > 0)) continue;
    const dc = p.discount != null ? toNum(p.discount) : (orig > price ? Math.round((1 - price / orig) * 100) : 0);
    const er = toNum(p.evaluate_rate);
    items.push({
      pid, title: String(p.product_title ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 240),
      img: safeUrl(p.product_main_image_url), url: safeUrl(p.product_detail_url) || `https://www.aliexpress.com/item/${pid}.html`, promo: safeUrl(p.promotion_link),
      cat: String(p.second_level_category_name || p.first_level_category_name || "").slice(0, 80), price, orig: orig > price ? orig : 0, discount: Math.max(0, Math.min(95, dc)),
      rating: er > 0 ? Math.round(Math.min(100, er) / 20 * 100) / 100 : 0, volume: Math.max(0, Math.round(toNum(p.lastest_volume))),
    });
  }
  return { error: null, items };
}
const safeUrl = (u) => { try { const x = new URL(String(u ?? "").replace(/^\/\//, "https://")); return x.protocol === "https:" ? x.toString().slice(0, 500) : ""; } catch { return ""; } };

/* ───────── تقدير الوزن (الواجهة لا توفّره): كلمات العنوان أولاً ثم الفئة؛ المجهول يُوسَم ولا يُحجب ───────── */
const W_KW = [   /* الأثقل أولاً: «Ring Light Tripod» ثقيل رغم كلمة ring */
  [/\b(tripod|chair|table|monitor|tv|vacuum|scooter|bike|bicycle|treadmill|printer|oven|fridge|washer|mattress|suitcase|luggage|stroller|generator|cabinet)s?\b/i, 6000],
  [/\b(shirt|t-shirt|tshirt|hoodie|jacket|dress|pant|jean|short|sweater|shoe|sneaker|slipper|bag|backpack|handbag|speaker|camera|webcam|projector|drone|toy|doll|lamp|light|fan|kettle|blender|trimmer|shaver|massager|hair dryer|iron)s?\b/i, 650],
  [/\b(cable|adapter|otg|usb[- ]?c?|earphone|earbud|headphone|tws|airpod|watch strap|band|phone case|case|cover|screen protector|film|holder|mount|charger|lighter|mouse|keyboard|power bank|bluetooth|smart ?watch|watch|sunglass|glasses|wallet|belt|cap|hat|glove|sock|scarf|mask|led strip)s?\b/i, 250],
  [/\b(ring|earring|necklace|pendant|bracelet|anklet|brooch|hairpin|sticker|patch|keychain|lanyard|sim|stylus|nail|eyelash|lipstick|mascara|tweezer)s?\b/i, 40],
];
const W_CAT = [[/jewel|accessor|beauty|hair|nail/i, 120], [/phone|electronic|computer|office|security/i, 300], [/cloth|apparel|shoe|bag|luggage/i, 500], [/home|garden|furniture|tool|sport|auto|lighting|appliance/i, 1500]];
export function estimateWeight(title, cat = "") {
  for (const [re, g] of W_KW) if (re.test(title)) return { g, src: "title" };
  for (const [re, g] of W_CAT) if (re.test(cat)) return { g, src: "cat" };
  return { g: 0, src: "unknown" };
}

/* ───────── هل التخفيض حقيقي؟ نقارن بسجلّ أسعار هذا المنتج الذي رصدناه نحن (لا بسعر «قبل» المعلن وحده) ───────── */
export function discountTruth(hist, price) {
  const prior = (Array.isArray(hist) ? hist : []).slice(0, -1).map((h) => +h[1]).filter((x) => x > 0).sort((a, b) => a - b);
  if (prior.length < 3) return "unknown";
  const med = prior[Math.floor(prior.length / 2)];
  return price <= med * 0.92 ? "confirmed" : "steady";
}

/* ───────── كلمات البحث في Ouedkniss من عنوان إنجليزي طويل ───────── */
const STOP = new Set("new hot sale best top 2023 2024 2025 2026 for with and the of in on to by free shipping original brand official quality high portable mini wireless men women man woman kids girls boys unisex fashion style cheap lot pcs pc set piece pieces pack bundle".split(" "));
export function buildQuery(title) {
  const toks = String(title ?? "").toLowerCase().replace(/[^a-z0-9؀-ۿ\s-]/g, " ").split(/\s+/).filter((t) => t && !STOP.has(t));
  const out = []; for (const t of toks) { if (t.length < 2 && !(/^\d$/.test(t) && out.length)) continue; if (!out.includes(t)) out.push(t); if (out.length >= 4) break; }
  return out.join(" ");
}
export const qkeyOf = (q) => String(q ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9؀-ۿ]+/g, " ").trim().slice(0, 80);

/* ───────── أسعار السوق: متوسط أرخص 3 بعد استبعاد الشاذ (ملحقات/قطع أرخص بكثير من الوسيط) ───────── */
export function trimPrices(prices) {
  const p = prices.filter((x) => x > 0).sort((a, b) => a - b); if (!p.length) return { status: "none", avg3: 0, n: 0, min: 0, samples: [] };
  const med = p[Math.floor(p.length / 2)], kept = p.filter((x) => x >= med * 0.3), low = kept.slice(0, 3);
  const avg3 = Math.round(low.reduce((a, b) => a + b, 0) / low.length);
  return { status: low.length >= 3 ? "ok" : "few", avg3, n: kept.length, min: kept[0], samples: low };
}
export function ouedknissRequest(q) {
  const query = "query SearchQuery($q:String,$filter:SearchFilterInput!){search(q:$q,filter:$filter){announcements{data{id title price priceUnit}}}}";
  return { query, variables: { q, filter: { count: 40, page: 1, orderByField: { field: "SCORE" }, orderByDirection: "DESC" } } };
}
export function parseOuedkniss(json) {
  const data = json?.data?.search?.announcements?.data; if (!Array.isArray(data)) return null;
  const out = []; for (const a of data) { const u = String(a?.priceUnit ?? "DA").toUpperCase(); const pr = toNum(a?.price); if (pr > 0 && (u === "DA" || u === "")) out.push(pr); }
  return out;
}

/* ───────── التقييم لمستأجر: مرشّحات + ربح ───────── */
export function evaluate(item, mkt, cfg) {
  const w = item.w_g > 0 ? item.w_g : 0, truth = discountTruth(item.hist, item.price);
  const f = {
    discount: item.discount >= cfg.minDiscount, rating: item.rating >= cfg.minRating, sales: item.volume >= cfg.minSales,
    weight: w === 0 ? null : w <= cfg.maxWeight, price: item.price >= cfg.minPriceUsd && item.price <= cfg.maxPriceUsd,
  };
  const base = item.price * cfg.rateUSD, card = base * cfg.cardFeePct / 100, landed = Math.round(base + card + cfg.shipDzd + cfg.bufferDzd);
  const have = mkt && (mkt.status === "ok" || mkt.status === "few") && mkt.avg3 > 0, profit = have ? Math.round(mkt.avg3 - landed) : null;
  const pass = f.discount && f.rating && f.sales && f.price && f.weight !== false;
  return { filters: f, truth, landed, market: have ? { avg3: mkt.avg3, n: mkt.n, min: mkt.min, status: mkt.status } : (mkt ? { status: mkt.status } : null), profit, roi: have && landed > 0 ? Math.round(profit / landed * 100) : null, pass, hit: pass && profit != null && profit >= cfg.targetProfit };
}

/* ───────── الوحدة ───────── */

const cfgOf = async (db, tid) => { const r = await db.one("SELECT cfg FROM sc_cfg WHERE tenant_id=?", tid); let o = {}; try { o = JSON.parse(r?.cfg || "{}"); } catch { /* افتراضي */ } return cleanCfg(o); };
const pubItem = (r) => ({ pid: r.pid, title: r.title, img: r.img, url: r.url, cat: r.cat, price: r.price, orig: r.orig, discount: r.discount, rating: r.rating, volume: r.volume, w_g: r.w_g, w_src: r.w_src, qkey: r.qkey, q: r.q, first_seen: r.first_seen, last_seen: r.last_seen });
const histOf = (r) => { try { const h = JSON.parse(r.hist || "[]"); return Array.isArray(h) ? h : []; } catch { return []; } };
const configured = (ctx) => !!(ctx.config.ALI_APP_KEY && ctx.config.ALI_APP_SECRET);
const dayOf = (ctx) => new Date(ctx.nowS() * 1000).toISOString().slice(0, 10);

async function fetchJson(ctx, url, init, ms = 20000) {
  let r; try { r = await ctx.fetchFn(url, { ...init, signal: AbortSignal.timeout(ms) }); } catch (e) { return { status: 0, json: null, err: String(e?.message || e).slice(0, 80) }; }
  let j = null; try { j = await r.json(); } catch { /* غير JSON */ }
  return { status: r.status, json: j, err: null };
}

/* ───────── استيراد منتج بالرابط/المعرّف + بحث بكلمات (واجهة AliExpress الرسمية فقط؛ لا كشط صفحات) ───────── */
export function pidFromInput(input) {
  const s = String(input ?? "").trim().slice(0, 600); if (!s) return { pid: "", error: "empty" };
  if (/^\d{8,20}$/.test(s)) return { pid: s, error: null };
  let u; try { u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s); } catch { return { pid: "", error: "bad_url" }; }
  const h = u.hostname.toLowerCase();
  if (!/(^|\.)aliexpress\.(com|us|ru)$/.test(h)) return { pid: "", error: "not_aliexpress" };
  const m = u.pathname.match(/\/(?:item|i)\/(\d{8,20})(?:\.html)?/) || u.search.match(/[?&](?:productIds?|item_id|itemId)=(\d{8,20})/);
  if (m) return { pid: m[1], error: null };
  return { pid: "", error: /^(a|s\.click|click)\.aliexpress\.(com|us|ru)$/.test(h) ? "short_link" : "no_product_id" };
}
/** يخزّن/يحدّث منتجاً في الكاش العام ويعيد صفّه (نفس منطق scanAli للحقول، بلا عتبات استبعاد: التاجر طلبه صراحةً) */
async function storeItem(ctx, it) {
  const db = ctx.db, now = ctx.nowS(), ex = await db.one("SELECT pid, hist, w_g, w_src, q, qkey FROM sc_items WHERE pid=?", it.pid), w = estimateWeight(it.title, it.cat), q = buildQuery(it.title);
  if (ex) {
    const h = histOf(ex); if (!h.length || h[h.length - 1][0] < now - 20 * 3600) h.push([now, it.price]); while (h.length > HIST_MAX) h.shift();
    await db.run("UPDATE sc_items SET title=?,img=?,url=?,cat=?,price=?,orig=?,discount=?,rating=?,volume=?,hist=?,last_seen=? WHERE pid=?", it.title, it.img, it.url, it.cat, it.price, it.orig, it.discount, it.rating, it.volume, JSON.stringify(h), now, it.pid);
  } else {
    await db.run("INSERT INTO sc_items (pid,title,img,url,cat,price,orig,discount,rating,volume,w_g,w_src,hist,q,qkey,first_seen,last_seen) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", it.pid, it.title, it.img, it.url, it.cat, it.price, it.orig, it.discount, it.rating, it.volume, w.g, w.src, JSON.stringify([[now, it.price]]), q, qkeyOf(q), now, now);
  }
  return db.one("SELECT i.*, m.avg3 m_avg3, m.n m_n, m.min m_min, m.status m_status, m.checked_at m_at FROM sc_items i LEFT JOIN sc_market m ON m.qkey=i.qkey WHERE i.pid=?", it.pid);
}
const withEval = (x, c) => { const mk = x.m_status ? { avg3: x.m_avg3, n: x.m_n, min: x.m_min, status: x.m_status } : null; return { ...pubItem(x), ...evaluate({ ...x, hist: histOf(x) }, mk, c), market_at: x.m_at ?? null }; };

/** يجلب القائمة العامة ويحدّث sc_items؛ لا يخزّن إلا ما يتجاوز عتبة واسعة (تُشدَّد عند العرض لكل مستأجر) */
export async function scanAli(ctx, keywords) {
  const db = ctx.db, now = ctx.nowS(); let added = 0, seen = 0, calls = 0, error = null;
  const kws = keywords.length ? keywords : [""];
  for (const kw of kws.slice(0, MAX_KW)) {
    for (let page = 1; page <= 2; page++) {
      const biz = { target_currency: "USD", target_language: "EN", ship_to_country: "DZ", page_no: String(page), page_size: "50", sort: "LAST_VOLUME_DESC", ...(kw ? { keywords: kw } : {}), ...(ctx.config.ALI_TRACKING_ID ? { tracking_id: ctx.config.ALI_TRACKING_ID } : {}) };
      const url = await aliRequest(ctx.config, "aliexpress.affiliate.hotproduct.query", biz, ctx.clock());
      calls++; const r = await fetchJson(ctx, url, { method: "GET" });
      if (r.status === 0 || r.status >= 500 || !r.json) { error = r.err || "http_" + r.status; break; }
      const p = parseAffiliate(r.json); if (p.error) { error = p.error; break; }
      for (const it of p.items) {
        seen++; if (it.discount < 10 || it.rating < 4.4) continue;
        const ex = await db.one("SELECT pid, hist FROM sc_items WHERE pid=?", it.pid), w = estimateWeight(it.title, it.cat), q = buildQuery(it.title);
        if (ex) {
          const h = histOf(ex); if (!h.length || h[h.length - 1][0] < now - 20 * 3600) h.push([now, it.price]);
          await db.run("UPDATE sc_items SET title=?,img=?,url=?,cat=?,price=?,orig=?,discount=?,rating=?,volume=?,w_g=?,w_src=?,hist=?,last_seen=? WHERE pid=?", it.title, it.img, it.url, it.cat, it.price, it.orig, it.discount, it.rating, it.volume, w.g, w.src, JSON.stringify(h.slice(-HIST_MAX)), now, it.pid);
        } else {
          await db.run("INSERT INTO sc_items (pid,title,img,url,cat,price,orig,discount,rating,volume,w_g,w_src,hist,q,qkey,first_seen,last_seen) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", it.pid, it.title, it.img, it.url, it.cat, it.price, it.orig, it.discount, it.rating, it.volume, w.g, w.src, JSON.stringify([[now, it.price]]), q, qkeyOf(q), now, now); added++;
        }
      }
      if (p.items.length < 50) break;
    }
    if (error) break;
  }
  await db.run("DELETE FROM sc_items WHERE last_seen < ?", now - 21 * DAY);
  return { added, seen, calls, error };
}

/** فحص سعر السوق لاستعلام واحد وتخزينه (حالات: ok/few/none/blocked/error)؛ لا إعادة محاولة ولا تحايل على الحجب */
export async function checkMarket(ctx, q) {
  const key = qkeyOf(q), now = ctx.nowS(); if (!key) return { status: "none", avg3: 0, n: 0, min: 0, samples: [] };
  const r = await fetchJson(ctx, OK_GQL, { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "AlyssumSourcing/1.0 (+https://alyssumdz.com)" }, body: JSON.stringify(ouedknissRequest(q)) });
  let out;
  if (r.status === 403 || r.status === 429) out = { status: "blocked", avg3: 0, n: 0, min: 0, samples: [] };
  else if (r.status !== 200 || !r.json) out = { status: "error", avg3: 0, n: 0, min: 0, samples: [] };
  else { const prices = parseOuedkniss(r.json); out = prices ? trimPrices(prices) : { status: "error", avg3: 0, n: 0, min: 0, samples: [] }; }
  await ctx.db.run("INSERT INTO sc_market (qkey,q,avg3,n,min,samples,status,checked_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(qkey) DO UPDATE SET q=excluded.q,avg3=excluded.avg3,n=excluded.n,min=excluded.min,samples=excluded.samples,status=excluded.status,checked_at=excluded.checked_at", key, String(q).slice(0, 80), out.avg3, out.n, out.min, JSON.stringify(out.samples), out.status, now);
  return out;
}

/** ينشئ تنبيهاً (مرة واحدة لكل منتج) عند تجاوز الربح المستهدف لمستأجر مفعّل التنبيهات */
async function raiseAlerts(ctx, pid) {
  const db = ctx.db, it = await db.one("SELECT * FROM sc_items WHERE pid=?", pid); if (!it) return 0;
  const mk = await db.one("SELECT * FROM sc_market WHERE qkey=?", it.qkey); if (!mk) return 0;
  let n = 0;
  for (const row of await db.all("SELECT tenant_id, cfg FROM sc_cfg")) {
    let c; try { c = cleanCfg(JSON.parse(row.cfg || "{}")); } catch { continue; } if (!c.enabled || !c.alerts) continue;
    const ev = evaluate({ ...it, hist: histOf(it) }, mk, c); if (!ev.hit) continue;
    const x = await db.run("INSERT OR IGNORE INTO sc_alerts (tenant_id,pid,profit,created_at,seen) VALUES (?,?,?,?,0)", row.tenant_id, pid, ev.profit, ctx.nowS());
    if (x.changes) { n++; try { await ctx.emit(row.tenant_id, "sourcing.opportunity", { pid, title: it.title, profit: ev.profit, url: it.url }, `sc:${pid}`); } catch { /* الحدث اختياري */ } }
  }
  return n;
}

export const sourcing = {
  id: "sourcing",
  async routes(r, ctx) {
    const db = ctx.db;
    /* ───────── استهلاك Product Scout من الرصيد المركزي (استحقاقات SABYOR Verify/Apps) ─────────
     * لا محفظة ولا نظام اشتراك هنا: الخصم عبر ctx.entitlements فقط، ويُفعَّل بالإعداد SCOUT_ENFORCE=1 (مُعطَّل افتراضياً فلا يتأثر المستأجرون الحاليون).
     * اشتراك Scout فعّال يُعفي من الخصم. كل عملية فاشلة تُعيد الرصيد بمرجع فريد. */
    const COST = { scan: () => +ctx.config?.SCOUT_COST_SCAN || 5, check: () => +ctx.config?.SCOUT_COST_CHECK || 1 };
    const enforced = () => String(ctx.config?.SCOUT_ENFORCE ?? "") === "1" && !!ctx.entitlements;
    async function spend(req, kind) {
      if (!enforced() || req.mode !== "live") return null; const tid = req.tenant.id, cost = COST[kind]();
      if (await ctx.entitlements.active(tid, "subscription", { scoutOnly: true })) return null;
      if (!(await ctx.entitlements.consume(tid, "scout_credits", cost))) throw new HttpError(402, "credits_required", "رصيد Product Scout غير كافٍ؛ اشترِ رصيداً أو باقة من SABYOR Apps", { cost, balance: await ctx.entitlements.balance(tid) });
      return { tid, cost, ref: `${kind}-${tid}-${randHex(8)}` };
    }
    const giveBack = (sp) => (sp ? ctx.entitlements.refund(sp.tid, sp.cost, sp.ref) : null);
    r.get("/v1/sourcing/credits", { scope: "sourcing:read", summary: "رصيد Product Scout المركزي وتكلفة العمليات وهل الخصم مفعّل" }, async (req) => ok({ enforced: enforced(), balance: ctx.entitlements ? await ctx.entitlements.balance(req.tenant.id) : 0, unlimited: ctx.entitlements ? await ctx.entitlements.active(req.tenant.id, "subscription", { scoutOnly: true }) : false, cost: { scan: COST.scan(), check: COST.check() } }));
    r.get("/v1/sourcing/status", { scope: "sourcing:read", summary: "حالة الخدمة: هل مفاتيح AliExpress مضبوطة، آخر جلب، عدد المنتجات وما ينتظر فحص السوق" }, async (req) => {
      const c = await cfgOf(db, req.tenant.id), run = await db.one("SELECT * FROM sc_runs ORDER BY at DESC LIMIT 1");
      const n = (await db.one("SELECT COUNT(*) n FROM sc_items")).n, pend = (await db.one("SELECT COUNT(*) n FROM sc_items i LEFT JOIN sc_market m ON m.qkey=i.qkey WHERE m.qkey IS NULL")).n;
      const un = (await db.one("SELECT COUNT(*) n FROM sc_alerts WHERE tenant_id=? AND seen=0", req.tenant.id)).n;
      return ok({ configured: configured(ctx), enabled: c.enabled, last_scan: run ? { day: run.day, ok: !!run.ok, added: run.n, error: run.err, at: run.at } : null, items: n, pending_checks: pend, unseen_alerts: un });
    });
    r.get("/v1/sourcing/config", { scope: "sourcing:read", summary: "إعدادات الماسح لهذا المتجر (العتبات، الأسعار، الكلمات)" }, async (req) => ok({ config: await cfgOf(db, req.tenant.id) }));
    r.put("/v1/sourcing/config", { scope: "sourcing:write", limit: { key: "sccfg", max: 30, win: 60 }, summary: "حفظ الإعدادات (تُنقَّى وتُقصّ إلى حدود آمنة)" }, async (req) => {
      const c = cleanCfg(req.json() ?? {}, await cfgOf(db, req.tenant.id)); if (req.mode !== "live") return ok({ ok: true, sandbox: true, config: c });
      await db.run("INSERT INTO sc_cfg (tenant_id,cfg,updated_at) VALUES (?,?,?) ON CONFLICT(tenant_id) DO UPDATE SET cfg=excluded.cfg, updated_at=excluded.updated_at", req.tenant.id, JSON.stringify(c), ctx.nowS());
      return ok({ ok: true, config: c });
    });
    r.get("/v1/sourcing/feed", { scope: "sourcing:read", summary: "المنتجات مقيَّمة بإعدادات هذا المتجر مرتّبة بالربح؛ all=1 لإظهار ما لم يبلغ الهدف أيضاً، limit≤100" }, async (req) => {
      const c = await cfgOf(db, req.tenant.id), all = String(req.query.all ?? "") === "1", lim = Math.min(100, Math.max(1, +req.query.limit || 40));
      const rows = await db.all("SELECT i.*, m.avg3 m_avg3, m.n m_n, m.min m_min, m.status m_status, m.checked_at m_at FROM sc_items i LEFT JOIN sc_market m ON m.qkey=i.qkey ORDER BY i.last_seen DESC LIMIT 600"), out = [];
      for (const x of rows) {
        const mk = x.m_status ? { avg3: x.m_avg3, n: x.m_n, min: x.m_min, status: x.m_status } : null, ev = evaluate({ ...x, hist: histOf(x) }, mk, c);
        if (!all && !ev.hit) continue; out.push({ ...pubItem(x), ...ev, market_at: x.m_at ?? null });
      }
      out.sort((a, b) => (b.profit ?? -1e12) - (a.profit ?? -1e12)); return ok({ items: out.slice(0, lim), total: out.length, config: c });
    });
    r.post("/v1/sourcing/scan", { scope: "sourcing:write", limit: { key: "scscan", max: 3, win: 3600 }, summary: "جلب فوري من AliExpress (يتطلب مفاتيح مضبوطة في الخادم)" }, async (req) => {
      if (!configured(ctx)) throw new HttpError(503, "provider_not_configured", "جلب AliExpress غير مفعّل بعد على الخادم");
      if (req.mode !== "live") return ok({ ok: true, sandbox: true });
      const sp = await spend(req, "scan"); let res; try { const c = await cfgOf(db, req.tenant.id); res = await scanAli(ctx, c.keywords); } catch (e) { await giveBack(sp); throw e; }
      if (res.error) await giveBack(sp);      // لا خصم على جلب فاشل
      await db.run("INSERT OR REPLACE INTO sc_runs (day,ok,n,err,at,tries) VALUES (?,?,?,?,?,COALESCE((SELECT tries FROM sc_runs WHERE day=?),0))", dayOf(ctx), res.error ? 0 : 1, res.added, res.error, ctx.nowS(), dayOf(ctx));
      return ok({ ok: !res.error, ...res });
    });
    r.post("/v1/sourcing/check", { scope: "sourcing:write", limit: { key: "sccheck", max: 20, win: 3600 }, summary: "فحص سعر السوق لكلمات بحث {q, pid?}؛ مع pid تُحفظ الكلمات لذلك المنتج" }, async (req) => {
      const b = req.json() ?? {}, q = String(b.q ?? "").replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
      if (q.length < 2) throw new HttpError(400, "validation_error", "كلمات البحث قصيرة");
      if (req.mode !== "live") return ok({ ok: true, sandbox: true });
      const sp = await spend(req, "check"); let m; try { m = await checkMarket(ctx, q); } catch (e) { await giveBack(sp); throw e; } let alerts = 0;
      if (b.pid) { const it = await db.one("SELECT pid FROM sc_items WHERE pid=?", String(b.pid).replace(/\D/g, "")); if (it) { await db.run("UPDATE sc_items SET q=?, qkey=? WHERE pid=?", q, qkeyOf(q), it.pid); alerts = await raiseAlerts(ctx, it.pid); } }
      return ok({ ok: true, market: m, alerts });
    });
    r.post("/v1/sourcing/import", { scope: "sourcing:write", limit: { key: "scimp", max: 60, win: 3600 }, summary: "استيراد منتج AliExpress برابطه أو معرّفه {url} عبر واجهة Affiliate الرسمية؛ يُخزَّن في الكاش ويُقيَّم بإعدادات هذا التاجر" }, async (req) => {
      const b = req.json() ?? {}, p = pidFromInput(b.url ?? b.pid);
      if (p.error === "short_link") throw new HttpError(422, "short_link", "رابط مختصر: افتح المنتج وانسخ الرابط الكامل من شريط العنوان");
      if (p.error) throw new HttpError(422, "bad_input", p.error);
      if (!configured(ctx)) throw new HttpError(503, "provider_not_configured", "استيراد AliExpress غير مفعّل بعد على الخادم");
      if (req.mode !== "live") return ok({ ok: true, sandbox: true });
      const url = await aliRequest(ctx.config, "aliexpress.affiliate.productdetail.get", { target_currency: "USD", target_language: "EN", country: "DZ", product_ids: p.pid, ...(ctx.config.ALI_TRACKING_ID ? { tracking_id: ctx.config.ALI_TRACKING_ID } : {}) }, ctx.clock());
      const x = await fetchJson(ctx, url, { method: "GET" });
      if (x.status === 0 || x.status >= 500 || !x.json) throw new HttpError(502, "provider_error", "تعذّر الاتصال بـAliExpress الآن، أعد المحاولة");
      const pr = parseAffiliate(x.json); if (pr.error) throw new HttpError(502, "provider_error", "ردّ AliExpress: " + pr.error);
      const it = pr.items.find((i) => i.pid === p.pid) ?? pr.items[0]; if (!it) throw new HttpError(404, "not_found", "لم يُعثر على المنتج (قد لا يكون ضمن برنامج Affiliate أو الرابط غير صحيح)");
      const row = await storeItem(ctx, it); return ok({ ok: true, item: withEval(row, await cfgOf(db, req.tenant.id)) });
    });
    r.post("/v1/sourcing/search", { scope: "sourcing:write", limit: { key: "scsrch", max: 30, win: 3600 }, summary: "بحث منتجات AliExpress بكلمات {q} (≤20 نتيجة) وتخزينها في الكاش وتقييمها بإعدادات التاجر" }, async (req) => {
      const q = String(req.json()?.q ?? "").replace(/[^\p{L}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
      if (q.length < 2) throw new HttpError(400, "validation_error", "كلمات البحث قصيرة");
      if (!configured(ctx)) throw new HttpError(503, "provider_not_configured", "بحث AliExpress غير مفعّل بعد على الخادم");
      if (req.mode !== "live") return ok({ ok: true, sandbox: true, items: [] });
      const url = await aliRequest(ctx.config, "aliexpress.affiliate.product.query", { target_currency: "USD", target_language: "EN", ship_to_country: "DZ", page_no: "1", page_size: "20", sort: "LAST_VOLUME_DESC", keywords: q, ...(ctx.config.ALI_TRACKING_ID ? { tracking_id: ctx.config.ALI_TRACKING_ID } : {}) }, ctx.clock());
      const x = await fetchJson(ctx, url, { method: "GET" });
      if (x.status === 0 || x.status >= 500 || !x.json) throw new HttpError(502, "provider_error", "تعذّر الاتصال بـAliExpress الآن، أعد المحاولة");
      const pr = parseAffiliate(x.json); if (pr.error) throw new HttpError(502, "provider_error", "ردّ AliExpress: " + pr.error);
      const c = await cfgOf(db, req.tenant.id), out = []; for (const it of pr.items.slice(0, 20)) out.push(withEval(await storeItem(ctx, it), c));
      return ok({ ok: true, items: out, count: out.length });
    });
    r.get("/v1/sourcing/alerts", { scope: "sourcing:read", summary: "تنبيهات الفرص (الأحدث أولاً) مع بيانات المنتج" }, async (req) => {
      const rows = await db.all("SELECT a.id,a.pid,a.profit,a.created_at,a.seen,i.title,i.img,i.url,i.price FROM sc_alerts a LEFT JOIN sc_items i ON i.pid=a.pid WHERE a.tenant_id=? ORDER BY a.created_at DESC, a.id DESC LIMIT 100", req.tenant.id);
      return ok({ alerts: rows, unseen: rows.filter((x) => !x.seen).length });
    });
    r.post("/v1/sourcing/alerts/seen", { scope: "sourcing:write", summary: "تعليم التنبيهات كمقروءة {ids?:[...]} وبلا ids كلها" }, async (req) => {
      if (req.mode !== "live") return ok({ ok: true, sandbox: true });
      const ids = Array.isArray(req.json()?.ids) ? req.json().ids.map((x) => +x).filter((x) => x > 0).slice(0, 100) : null;
      if (ids?.length) for (const id of ids) await db.run("UPDATE sc_alerts SET seen=1 WHERE id=? AND tenant_id=?", id, req.tenant.id); else if (!ids) await db.run("UPDATE sc_alerts SET seen=1 WHERE tenant_id=?", req.tenant.id);
      return ok({ ok: true });
    });
  },
  /** cron: جلب يومي واحد (بعد 02:00 UTC، حتى 3 محاولات) ثم فحص سوق واحد لكل نبضة — وتيرة مهذّبة (≤60 في الساعة) */
  async cron(ctx) {
    if (!configured(ctx)) return { skipped: "not_configured" };
    const db = ctx.db, tenants = [];
    for (const row of await db.all("SELECT cfg FROM sc_cfg")) { try { const c = cleanCfg(JSON.parse(row.cfg || "{}")); if (c.enabled) tenants.push(c); } catch { /* تجاهل */ } }
    if (!tenants.length) return { skipped: "no_tenants" };
    const day = dayOf(ctx), run = await db.one("SELECT * FROM sc_runs WHERE day=?", day), hour = new Date(ctx.nowS() * 1000).getUTCHours();
    if ((!run || (!run.ok && run.tries < 3 && ctx.nowS() - run.at > 3600)) && hour >= 2) {
      const kws = [...new Set(tenants.flatMap((c) => c.keywords))].slice(0, MAX_KW), res = await scanAli(ctx, kws);
      await db.run("INSERT OR REPLACE INTO sc_runs (day,ok,n,err,at,tries) VALUES (?,?,?,?,?,?)", day, res.error ? 0 : 1, res.added, res.error, ctx.nowS(), (run?.tries ?? 0) + 1);
      return { scanned: true, ...res };
    }
    const it = await db.one("SELECT i.pid, i.q, i.qkey FROM sc_items i LEFT JOIN sc_market m ON m.qkey=i.qkey WHERE i.qkey<>'' AND i.discount>=? AND i.rating>=? AND (m.qkey IS NULL OR (m.status='ok' AND m.checked_at<?) OR (m.status IN ('few','none') AND m.checked_at<?) OR (m.status IN ('blocked','error') AND m.checked_at<?)) ORDER BY m.qkey IS NULL DESC, i.volume DESC LIMIT 1",
      Math.min(...tenants.map((c) => c.minDiscount)), Math.min(...tenants.map((c) => c.minRating)), ctx.nowS() - MARKET_TTL, ctx.nowS() - MARKET_TTL, ctx.nowS() - MARKET_RETRY);
    if (!it) return { idle: true };
    const m = await checkMarket(ctx, it.q), a = await raiseAlerts(ctx, it.pid);
    return { checked: it.pid, status: m.status, alerts: a };
  },
};
