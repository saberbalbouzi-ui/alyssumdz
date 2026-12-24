/* مساحة عمل Product Scout: المحفوظات والسجل (عزل تجار، قائمة بيضاء، سقف) + استيراد/بحث AliExpress الرسمي بمحاكاة ردّ واجهته. ⚠ LOCAL ONLY (node:sqlite). */
import { makeEnv, Tally } from "./_harness.mjs";
import { sourcing, pidFromInput } from "../src/modules/sourcing.js";
import { scoutWs, cleanSaved } from "../src/modules/scout-ws.js";
const { ok, done } = Tally();

/* ── دوال نقية ── */
ok("رابط عنصر مباشر → المعرّف", pidFromInput("https://www.aliexpress.com/item/1005006123456789.html?spm=a").pid === "1005006123456789");
ok("رقم خام ≥8 خانات → المعرّف", pidFromInput("1005006123456789").pid === "1005006123456789" && !!pidFromInput("12345").error && pidFromInput("12345").pid === "");
ok("نطاق آخر يُرفض (لا يُستخرج رقم من موقع غير AliExpress)", pidFromInput("https://evil.com/item/1005006123456789.html").error === "not_aliexpress" && pidFromInput("https://aliexpress.com.evil.net/item/1005006123456789.html").error === "not_aliexpress");
ok("رابط مختصر يُسمّى صراحة", pidFromInput("https://a.aliexpress.com/_mAbCdE").error === "short_link" && pidFromInput("https://s.click.aliexpress.com/e/_x").error === "short_link");
ok("فارغ/بلا معرّف", pidFromInput("").error === "empty" && pidFromInput("https://www.aliexpress.com/category/100003109/women.html").error === "no_product_id");
const cs = cleanSaved({ pid: "100500abc9", img: "http://x/i.jpg", url: "https://ok.example/p", price: "12.5", verdict: "zzz", source: "evil", junk: "x", net: -50, margin: 33.333, currency: "XXX", w_src: "title" });
ok("تنقية: رقم المعرّف فقط، http يُسقط، قيم خارج القوائم تعود افتراضية، لا حقل غريب", cs.pid === "1005009" && cs.img === "" && cs.url === "https://ok.example/p" && cs.price === 12.5 && cs.verdict === "" && cs.source === "manual" && cs.currency === "USD" && !("junk" in cs) && cs.net === -50 && cs.margin === 33.3 && cs.w_src === "title", cs);

/* ── المسارات: عزل وصلاحيات ── */
const E = makeEnv([sourcing, scoutWs]); const { call, tenant, sql, sqlAll, app, fake } = E;
const A = await tenant("A"), B = await tenant("B"), R = await tenant("R", ["sourcing:read"]);
let [c, b] = await call("PUT", "/v1/scout/saved", { ref: "p1", title: "ساعة", data: { price: 10, junk: 1, sell: 5000 }, note: "<b>x</b>" }, A.key);
ok("حفظ منتج: 200 + created + ملاحظة منقّاة", c === 200 && b.created === true && !/[<>]/.test(b.item.note) && b.item.note.includes("x"), b);
[c, b] = await call("PUT", "/v1/scout/saved", { ref: "p1", title: "ساعة (محدَّثة)", data: { price: 11 } }, A.key);
ok("إعادة الحفظ بنفس المرجع تحدّث ولا تكرّر", c === 200 && b.created === false && sql("SELECT COUNT(*) n FROM sc_saved WHERE tenant_id=?", A.id).n === 1 && b.item.title.includes("محدَّثة"));
[c, b] = await call("GET", "/v1/scout/saved", null, B.key); ok("تاجر آخر لا يرى محفوظات A (عزل)", c === 200 && b.count === 0);
const idA = sql("SELECT id FROM sc_saved WHERE tenant_id=?", A.id).id;
[c, b] = await call("DELETE", "/v1/scout/saved/" + idA, null, B.key); ok("تاجر آخر لا يحذف محفوظ A (404) والصف باقٍ", c === 404 && sql("SELECT COUNT(*) n FROM sc_saved WHERE tenant_id=?", A.id).n === 1);
[c] = await call("PUT", "/v1/scout/saved", { ref: "z", title: "z" }, R.key); ok("مفتاح قراءة فقط لا يكتب (403)", c === 403);
[c, b] = await call("GET", "/v1/scout/saved", null, R.key); ok("مفتاح القراءة يقرأ فقط محفوظات مستأجره", c === 200 && b.count === 0);
[c] = await call("PUT", "/v1/scout/saved", { ref: "", title: "" }, A.key); ok("مرجع/اسم فارغان 400", c === 400);
[c] = await call("GET", "/v1/scout/saved", null, null); ok("بلا مفتاح 401", c === 401);
[c, b] = await call("PUT", "/v1/scout/saved", { ref: "t", title: "t", tenant_id: B.id }, A.key); ok("tenant_id من الجسم يُتجاهل (يُحفظ لصاحب المفتاح)", c === 200 && sql("SELECT tenant_id t FROM sc_saved WHERE ref='t'").t === A.id);
for (let i = 0; i < 197; i++) E.db.prepare("INSERT INTO sc_saved (tenant_id,ref,title,data,created_at,updated_at) VALUES (?,?,?,?,?,?)").run(A.id, "bulk" + i, "b", "{}", 1, 1);
[c, b] = await call("PUT", "/v1/scout/saved", { ref: "last", title: "l" }, A.key); ok("المنتج رقم 200 يُقبل", c === 200 && sql("SELECT COUNT(*) n FROM sc_saved WHERE tenant_id=?", A.id).n === 200);
[c, b] = await call("PUT", "/v1/scout/saved", { ref: "over", title: "o" }, A.key); ok("المنتج 201 مرفوض 409 saved_limit", c === 409 && b.error.code === "saved_limit");
[c] = await call("PUT", "/v1/scout/saved", { ref: "last", title: "تحديث لا زيادة" }, A.key); ok("تحديث موجود عند الحد مسموح", c === 200);
const test = await tenant("T", ["*"], "test"); [c, b] = await call("PUT", "/v1/scout/saved", { ref: "s", title: "s" }, test.key); ok("مفتاح تجريبي: sandbox بلا كتابة", c === 200 && b.sandbox === true && sql("SELECT COUNT(*) n FROM sc_saved WHERE tenant_id=?", test.id).n === 0);

/* ── السجل ── */
[c, b] = await call("POST", "/v1/scout/activity", { kind: "analyzed", ref: "p1", data: { verdict: "q", net: 1200, note: "<script>" } }, A.key); ok("تسجيل حدث", c === 200);
[c] = await call("POST", "/v1/scout/activity", { kind: "wallet_hack" }, A.key); ok("نوع غير مدعوم 400", c === 400);
await call("POST", "/v1/scout/activity", { kind: "compared", ref: "p1,p2" }, B.key);
[c, b] = await call("GET", "/v1/scout/activity", null, A.key); ok("سجل A يضم حدثه فقط، منقّى", c === 200 && b.events.length === 1 && b.events[0].kind === "analyzed" && !/[<>]/.test(JSON.stringify(b.events[0].data)), b);
for (let i = 0; i < 510; i++) E.db.prepare("INSERT INTO sc_activity (tenant_id,kind,ref,data,created_at) VALUES (?,?,?,?,?)").run(B.id, "searched", "r" + i, "{}", 100 + i);
await call("POST", "/v1/scout/activity", { kind: "exported" }, B.key); ok("السجل مقصوص عند 500 للتاجر (ولا يمسّ غيره)", sql("SELECT COUNT(*) n FROM sc_activity WHERE tenant_id=?", B.id).n === 500 && sql("SELECT COUNT(*) n FROM sc_activity WHERE tenant_id=?", A.id).n === 1);

/* ── استيراد/بحث AliExpress (محاكاة ردّ الواجهة الرسمية؛ الخادم لا يُجرَّب حياً) ── */
const wrap = (arr, m = "aliexpress_affiliate_productdetail_get_response") => ({ [m]: { resp_result: { resp_code: 200, resp_msg: "call succeeds", result: { products: { product: arr } } } } });
const prod = (o = {}) => ({ product_id: 1005006123456789, product_title: "Smart Watch Series 9 Men", target_sale_price: "20.00", target_original_price: "40.00", discount: "50%", evaluate_rate: "96%", lastest_volume: 800, product_main_image_url: "https://ae01.alicdn.com/kf/x.jpg", product_detail_url: "https://www.aliexpress.com/item/1005006123456789.html", first_level_category_name: "Electronics", ...o });
[c, b] = await call("POST", "/v1/sourcing/import", { url: "https://www.aliexpress.com/item/1005006123456789.html" }, A.key); ok("استيراد بلا مفاتيح خادم: 503 provider_not_configured", c === 503 && b.error.code === "provider_not_configured");
[c, b] = await call("POST", "/v1/sourcing/import", { url: "https://a.aliexpress.com/_mAbCdE" }, A.key); ok("استيراد رابط مختصر: 422 short_link (قبل أي نداء)", c === 422 && b.error.code === "short_link");
[c, b] = await call("POST", "/v1/sourcing/import", { url: "https://example.com/x" }, A.key); ok("استيراد من نطاق آخر: 422", c === 422);
Object.assign(app.ctx.config, { ALI_APP_KEY: "k", ALI_APP_SECRET: "s", ALI_TRACKING_ID: "trk" });
let seen = []; fake.handler = async (url) => { seen.push(url); const u = new URL(url); if (u.searchParams.get("method") === "aliexpress.affiliate.productdetail.get") return [200, wrap(u.searchParams.get("product_ids") === "1005006123456789" ? [prod()] : [])]; if (u.searchParams.get("method") === "aliexpress.affiliate.product.query") return [200, wrap([prod(), prod({ product_id: 1005009, product_title: "Ring" })], "aliexpress_affiliate_product_query_response")]; return [404, "{}"]; };
await call("PUT", "/v1/sourcing/config", { enabled: true, targetProfit: 5000, rateUSD: 250, shipDzd: 600 }, A.key);
[c, b] = await call("POST", "/v1/sourcing/import", { url: "https://www.aliexpress.com/item/1005006123456789.html" }, A.key);
ok("استيراد ناجح: العنصر مخزَّن ومقيَّم بإعدادات التاجر (تكلفة واصلة محسوبة)", c === 200 && b.item.pid === "1005006123456789" && b.item.price === 20 && b.item.landed > 5000 && b.item.w_g === 250 && sql("SELECT COUNT(*) n FROM sc_items WHERE pid='1005006123456789'").n === 1, b);
const call1 = new URL(seen[seen.length - 1]);
ok("النداء الصادر: الطريقة الرسمية ومعرّف المنتج والتتبع والتوقيع ووجهة الجزائر", call1.searchParams.get("method") === "aliexpress.affiliate.productdetail.get" && call1.searchParams.get("product_ids") === "1005006123456789" && call1.searchParams.get("tracking_id") === "trk" && !!call1.searchParams.get("sign") && call1.searchParams.get("country") === "DZ" && call1.origin === "https://api-sg.aliexpress.com");
[c, b] = await call("POST", "/v1/sourcing/import", { pid: "1005006123456789" }, B.key); ok("معرّف خام يعمل، وتاجر B يُقيَّم بإعداداته الافتراضية", c === 200 && b.item.pid === "1005006123456789");
ok("لا تكرار في الكاش العام وسجل الأسعار لم يتضاعف في الدقيقة نفسها", sql("SELECT COUNT(*) n FROM sc_items").n === 1 && JSON.parse(sql("SELECT hist h FROM sc_items").h).length === 1);
[c, b] = await call("POST", "/v1/sourcing/import", { pid: "9999999999" }, A.key); ok("منتج غير موجود: 404", c === 404);
fake.handler = async () => [500, "x"]; [c, b] = await call("POST", "/v1/sourcing/import", { pid: "1005006123456789" }, A.key); ok("عطل المزوّد: 502 صريح لا استثناء", c === 502 && b.error.code === "provider_error");
fake.handler = async () => [200, { error_response: { code: 29, msg: "Invalid signature" } }]; [c, b] = await call("POST", "/v1/sourcing/import", { pid: "1005006123456789" }, A.key); ok("خطأ توقيع من المزوّد: 502 بنصّه", c === 502 && /Invalid signature/.test(b.error.message));
fake.handler = async (url) => { const u = new URL(url); return [200, wrap([prod(), prod({ product_id: 1005009, product_title: "Ring" })], "aliexpress_affiliate_product_query_response")]; };
[c, b] = await call("POST", "/v1/sourcing/search", { q: "smart watch" }, A.key); ok("بحث: نتائج مقيَّمة ومخزَّنة", c === 200 && b.count === 2 && b.items.every((x) => typeof x.landed === "number") && sql("SELECT COUNT(*) n FROM sc_items").n === 2, b);
[c] = await call("POST", "/v1/sourcing/search", { q: "a" }, A.key); ok("بحث بكلمة قصيرة 400", c === 400);
[c] = await call("POST", "/v1/sourcing/search", { q: "watch" }, R.key); ok("مفتاح قراءة فقط لا يبحث/يستورد (403)", c === 403);
[c] = await call("POST", "/v1/sourcing/import", { pid: "1005006123456789" }, R.key); ok("… ولا يستورد", c === 403);
done();
