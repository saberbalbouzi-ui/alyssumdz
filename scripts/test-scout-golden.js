/* لقطة ذهبية لحسابات «ماسح المنتجات المربحة» الحالية (calc/cmp/parcel/csvOf/adText/cardPct): تثبّت أن أي تطوير لاحق
   لا يغيّر رقماً واحداً. التوليد: node scripts/test-scout-golden.js --write (مرة واحدة على النسخة المعتمدة فقط). */
const fs = require("fs"), path = require("path");
const T = require("../assets/js/admin-sourcing.js")._t;
const FIX = path.join(__dirname, "fixtures", "scout-golden.json");
const G = { target: 10000, goal: 100000, EUR: 278.5, USD: 255, AED: 63.5 };
/* DEF_C غير مُصدَّرة من _t (الملف مجمَّد)؛ نسخة طبق الأصل من الافتراضيات */
const DEF_C = () => ({ sell: 0, buffer: 500, card: "redotpay", customFee: 3, frPrice: 0, frFee: 0, frShip: "porsay", frCustom: 0, dzCur: "USD", dzPrice: 0, dzShip: 0 });
const cases = { calc: [], cmp: [], parcel: [], ad: [], csv: null, card: [] };
const mkts = Object.keys(T.MARKETS), cards = Object.keys(T.CARDS);
for (const market of mkts) for (const ship of T.MARKETS[market].ship.map(s => s.id)) for (const card of ["redotpay", "paypal_auto", "wise_paysera", "payoneer", "custom"])
  for (const buy of [0, 12.5, 84, 163, 389, 900]) for (const weight of [0, 185, 550, 900, 1500]) for (const sell of [0, 41000, 82000]) {
    const f = Object.assign(T.DEF_F(), { market, shipId: ship, card, buy, weight, sell, customShip: 1200, customFee: 3.5, realDisc: buy > 100 ? "yes" : "no", wholesaler: ["high", "medium", "low"][weight % 3], customs: ["safe", "caution", "risky"][(buy | 0) % 3], storeType: ["official", "choice", "normal"][(weight / 5 | 0) % 3], feedback: 90 + (buy % 10), rating: 4.2 + (weight % 8) / 10, sales: weight % 700, photo: weight > 500 });
    const r = T.calc(f, G); cases.calc.push({ f, r });
  }
for (const sell of [41000, 82000]) for (const frShip of ["porsay", "carrier", "custom"]) for (const dzCur of ["USD", "EUR", "AED"]) for (const frPrice of [50, 300, 1200]) for (const dzPrice of [40, 250, 800]) {
  const c = Object.assign(DEF_C(), { sell, frShip, frCustom: 2000, frPrice, frFee: 4, dzCur, dzPrice, dzShip: 6, card: "paypal_auto" }); cases.cmp.push({ c, r: T.cmp(c, G) });
}
for (const split of ["weight", "units"]) for (const box of [0, 7500, 15000]) {
  const items = [{ name: "a", qty: 2, weight: 200, buy: 30000, sell: 52000 }, { name: "b", qty: 1, weight: 550, buy: 12000, sell: 31000 }, { name: "c", qty: 3, weight: 90, buy: 5000, sell: 12000 }];
  cases.parcel.push({ box, split, r: T.parcel(items, box, split, 10000) });
}
for (const lang of ["ar", "fr"]) cases.ad.push({ lang, r: T.adText(lang, "ميكروفون", "RØDE", 41000) });
cases.csv = T.csvOf([{ name: "x", marketName: "فرنسا", cardLabel: "RedotPay", buy: 84, sym: "€", landed: 31000.4, sell: 41000, profit: 9999.6, passed: 6 }]);
for (const id of cards) for (const cur of ["USD", "EUR", "AED"]) cases.card.push({ id, cur, pct: T.cardPct(id, cur, 3.3) });
const sha = x => require("crypto").createHash("sha256").update(JSON.stringify(x)).digest("hex");
const snap = { counts: { calc: cases.calc.length, cmp: cases.cmp.length, parcel: cases.parcel.length, card: cases.card.length }, sha: {}, sample: cases.calc.filter((_, i) => i % 400 === 0).map(x => ({ market: x.f.market, ship: x.f.shipId, buy: x.f.buy, landed: x.r.landed, profit: x.r.profit, verdict: x.r.verdict })) };
for (const k of Object.keys(cases)) snap.sha[k] = sha(cases[k]);
const out = JSON.stringify(snap, null, 1);
if (process.argv.includes("--write")) { fs.writeFileSync(FIX, out); console.log("كُتبت اللقطة:", FIX, out.length + " بايت •", cases.calc.length, "حالة calc"); process.exit(0); }
const gold = JSON.parse(fs.readFileSync(FIX, "utf8"));
let bad = 0; const ok = (c, m) => { console.log((c ? "✓ " : "✗ ") + m); if (!c) bad++; };
for (const k of Object.keys(cases)) ok(gold.sha[k] === snap.sha[k], "مخرجات " + k + " مطابقة حرفياً للقطة المعتمدة" + (gold.counts[k] ? " (" + gold.counts[k] + " حالة)" : ""));
ok(JSON.stringify(gold.sample) === JSON.stringify(snap.sample), "عيّنة الأرقام المقروءة (التكلفة/الربح/الحكم) مطابقة");
console.log(bad ? "FAILED" : "ALL OK"); process.exit(bad ? 1 : 0);
