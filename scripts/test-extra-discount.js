/* اختبار دالة «تخفيض المنتجات الإضافية» (AutoDisc.extra_fixed + AutoDisc.extraLines) كما هي في app.js — بلا متصفح */
const fs = require("fs"), vm = require("vm");
const src = fs.readFileSync(__dirname + "/../assets/js/app.js", "utf8");
const a = src.indexOf("const AutoDisc = {"), b = src.indexOf("AutoDisc.load();");
if (a < 0 || b < 0) { console.log("✗ لم أجد AutoDisc في app.js"); process.exit(1); }
const ctx = { Date, Math, Number, String, Array, Set, document: { dispatchEvent(){} }, Event: function(){}, fetch: ()=>Promise.resolve({ ok:true, json: ()=>[] }), console };
vm.createContext(ctx);
vm.runInContext(src.slice(a, b).replace("const AutoDisc", "var AutoDisc") + ";this.AutoDisc = AutoDisc;", ctx);
const AD = ctx.AutoDisc; let ok = 0, bad = 0;
const t = (n, c) => { c ? ok++ : (bad++, console.log("✗", n)); if (c) console.log("✓", n); };
const R = { id: "x", kind: "extra_fixed", value: 200, stack: true, active: true, name: "تخفيض المنتجات الإضافية" };
const L = (...a) => a.map(([slug, qty, price, up]) => ({ slug, qty, price, up }));
const d = (lines, rules = [R], coupon = 0) => AD.compute(lines, rules, { discount: coupon });

t("منتج واحد: بلا خصم", d(L(["a", 1, 1500])).discount === 0);
t("منتجان: خصم 200 على الثاني فقط", d(L(["a", 1, 1500], ["b", 1, 1000])).discount === 200);
t("ثلاثة منتجات: 400", d(L(["a", 1, 1500], ["b", 1, 1000], ["c", 1, 900])).discount === 400);
t("نفس المنتج بكمية 3: ليس منتجاً إضافياً", d(L(["a", 3, 1500])).discount === 0);
t("نفس المنتج في بندين: لا خصم", d(L(["a", 1, 1500], ["a", 2, 1400])).discount === 0);
t("الخصم لا يتجاوز سعر البند (سعر 150 → 150)", d(L(["a", 1, 1500], ["b", 1, 150])).discount === 150);
t("بند Order Bump (up) لا يُحتسب منتجاً إضافياً", d(L(["a", 1, 1500], ["b", 1, 500, "r1"])).discount === 0);
t("قاعدة معطّلة: لا خصم", d(L(["a", 1, 1500], ["b", 1, 1000]), [{ ...R, active: false }]).discount === 0);
t("بلا قواعد: لا خصم", d(L(["a", 1, 1500], ["b", 1, 1000]), []).discount === 0);
t("autoDiscount = 200 والرسالة اسم القاعدة", (r => r.autoDiscount === 200 && r.message === R.name)(d(L(["a", 1, 1500], ["b", 1, 1000]))));
t("stack:true يجمع كوبون 300 مع خصم 200 = 500", d(L(["a", 1, 1500], ["b", 1, 1000]), [R], 300).discount === 500);
t("stack:false وكوبون أكبر: الكوبون وحده", d(L(["a", 1, 1500], ["b", 1, 1000]), [{ ...R, stack: false }], 300).discount === 300);
t("min=5000 لم يتحقق (المجموع 2500): لا خصم", d(L(["a", 1, 1500], ["b", 1, 1000]), [{ ...R, min: 5000 }]).discount === 0);
t("value مخصّصة 300", d(L(["a", 1, 1500], ["b", 1, 1000]), [{ ...R, value: 300 }]).discount === 300);
t("extraLines تُرجع المنتجات بعد الأول فقط", JSON.stringify(AD.extraLines(L(["a", 1, 1500], ["b", 1, 1000], ["c", 1, 90]), R)) === JSON.stringify([{ slug: "b", discount: 200 }, { slug: "c", discount: 90 }]));
const P = { ...R, mode: "percent", value: 20 };
t("نسبة 20%: منتجان (1500 و1000) → 200 من الثاني", d(L(["a", 1, 1500], ["b", 1, 1000]), [P]).discount === 200);
t("نسبة 20%: ثلاثة منتجات → 20% من الثاني والثالث", d(L(["a", 1, 1500], ["b", 1, 1000], ["c", 1, 900]), [P]).discount === 380);
t("نسبة 20% بكمية 2 للثاني: من إجمالي البند", d(L(["a", 1, 1500], ["b", 2, 1000]), [P]).discount === 400);
t("نسبة 150% تُقصّ إلى 100% (لا تتجاوز البند)", d(L(["a", 1, 1500], ["b", 1, 1000]), [{ ...P, value: 150 }]).discount === 1000);
t("نسبة: منتج واحد بلا خصم", d(L(["a", 1, 1500]), [P]).discount === 0);
t("نسبة معطّلة: لا خصم", d(L(["a", 1, 1500], ["b", 1, 1000]), [{ ...P, active: false }]).discount === 0);
t("mode=fixed صراحة كالافتراضي", d(L(["a", 1, 1500], ["b", 1, 1000]), [{ ...R, mode: "fixed" }]).discount === 200);
console.log(`PASS=${ok} FAIL=${bad}`); process.exit(bad ? 1 : 0);
