/* إحصائيات الإرسال اليومية أسفل «الطلبات المسجلة»: التاريخ، عدد المرسَل، السعر الإجمالي، التوصيل، الربح. NODE_PATH=/opt/node-tools/node_modules node scripts/test-shipdaily.js */
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 420, height: 900 } }); let bad = 0; const t = (n, c, x) => { console.log((c ? "✓ " : "✗ ") + n + (c ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
  const errs = []; p.on("pageerror", e => errs.push(String(e).slice(0, 160)));
  await p.route(/fonts\.|supabase\.co|generativelanguage/, r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }));
  await p.addInitScript(() => { try { localStorage.setItem("alyssum_admin_on", "1"); localStorage.setItem("au_dismiss", "99"); localStorage.removeItem("alyssum_lang"); } catch (e) { } });
  await p.goto("http://localhost:8765/admin.html", { waitUntil: "commit" }); await p.waitForTimeout(7000);
  const R = await p.evaluate(async () => {
    const W = ms => new Promise(r => setTimeout(r, ms)); document.querySelectorAll("#login,#login-box,.login").forEach(e => e.remove()); document.getElementById("app").classList.remove("hidden"); window.toast = () => { }; const A = Admin, o = {};
    A.products = [{ slug: "honey", title: "عسل", price: 2000, active: true }]; A.fin = A.fin || {}; A.fin.costs = { honey: 700 };
    const d1 = new Date(); d1.setHours(11, 0, 0, 0); const d0 = new Date(d1.getTime() - 864e5), mk = (i, ms) => ({ id: "S" + i, date: new Date(ms).toISOString(), name: "ز" + i, phone: "05501230" + i + "0", wilaya: "Alger", commune: "x", dtype: "home", items: "عسل ×2 = 4000 DA", subtotal: 3800, fee: 200, total: 4000, status: "expediee", note: "🚚yalidine:yal-" + i, extra: {} });
    A.orders = [mk(1, d1.getTime()), mk(2, d1.getTime()), mk(3, d0.getTime())]; const reg = {}; A.orders.forEach((x, i) => { reg["yal-" + (i + 1)] = { id: x.id, at: Date.parse(x.date), co: "yalidine" }; }); localStorage.setItem("alyssum_yd_sent", JSON.stringify(reg));
    document.querySelectorAll("[id^=tab-]").forEach(e => e.classList.add("hidden")); A.tab("shipped"); await W(2500); document.getElementById("tab-shipped").classList.remove("hidden"); try { AdminShippedSoft.draw(); } catch (e) { o.err = String(e); } await W(800);
    const h = document.getElementById("ship-daily"); o.has = !!h; o.visible = !!h && h.getBoundingClientRect().height > 40 && getComputedStyle(h).display !== "none"; o.noAdv = !document.querySelector(".sh-advb"); o.sohft = document.getElementById("tab-shipped").classList.contains("sh-soft-on"); const tb = document.querySelector("#sh-soft .sh-tbc"); o.below = !!tb && !!h && (h.getBoundingClientRect().top >= tb.getBoundingClientRect().bottom - 2); o.after = true;
    const rows = h ? [...h.querySelectorAll("tbody tr")].map(tr => [...tr.cells].map(c => c.innerText.replace(/\s+/g, " ").trim())) : []; o.rows = rows;
    const R = AdminShipDaily.compute(); o.calc = R && R.rows.map(r => [r.n, r.total, r.del, r.profit]); const hs = (typeof AdminHome !== "undefined" && AdminHome.todayStats) ? AdminHome.todayStats() : null, td = AdminShipDaily.compute().rows[0]; o.homeSame = !!td && h && td.n === 2 && td.total === 8000 && td.del === 400 && td.net === 7600 && td.profit === 7600 && (!hs || (hs.n === td.n && hs.total === td.total && hs.del === td.del && hs.net === td.net)) && /7\s?600/.test(rows[1][4].replace(/\u202f|\u00a0/g, " "));
    return o; });
  t("البطاقة ظاهرة أسفل جدول «الطلبات المسجلة» وزر «أدوات الشركة والتنبيهات» محذوف", R.has && R.visible && R.noAdv && R.below, R);
  t("يومان: اليوم 2 طلب (8000 إجمالي، 400 توصيل، ربح 7600 = الصافي نفسه بلا تكرار) وأمس 1", JSON.stringify(R.calc) === JSON.stringify([[2, 8000, 400, 7600], [1, 4000, 200, 3800]]), R.calc);
  t("مصدر واحد مع الرئيسية: صفّ اليوم (عدد، إجمالي، توصيل، صافي، ربح) هو نفسه ما تعرضه «إحصائيات اليوم»", R.homeSame, [R.rows, R.homeSame]);
  t("صفّ المجموع ثم صفّ لكل يوم بالتاريخ", R.rows.length === 3 && R.rows[0].length === 5 && /المجموع/.test(R.rows[0][0]) && /2/.test(R.rows[1][1]), R.rows);
  t("بلا أخطاء JS", errs.length === 0, errs);
  await b.close(); process.exit(bad ? 1 : 0);
})();
