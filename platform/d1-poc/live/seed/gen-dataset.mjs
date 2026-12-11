/* مولّد بيانات اصطناعية 100% (حتمي بالبذرة) على أشكال صفوف متجر الحزمة (انظر ../../seed/seed-store.php): نحو 20 ألف صف عند SCALE=1.
   لا بيانات حقيقية: الأسماء تركيبات شائعة عامة، الهواتف بالبادئة 0500 (بادئة غير مخصَّصة لأي مشغّل جزائري) فلا يمكن أن تطابق رقماً حقيقياً،
   وهاشات كلمات المرور نصوص اصطناعية لا تصلح لتسجيل الدخول. الاستعمال: node seed/gen-dataset.mjs [--summary] [--ndjson ملف]  (SCALE, SEED, NOW من البيئة) */
const SCALE = Number(process.env.SCALE || 1), SEED = Number(process.env.SEED || 20261211), DAY = 86400;
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const FN = ["محمد", "أحمد", "ليلى", "أمينة", "سلمى", "ريم", "كريم", "نور الدين", "سعاد", "هشام", "وفاء", "يوسف", "إيمان", "طارق", "خديجة", "عبد الرحمن", "فاطمة الزهراء", "مريم", "إسماعيل", "زينب"];
const LN = ["بن عمر", "بوزيد", "قاسمي", "فلاح", "مرابط", "حداد", "بلقاسم", "عمراني", "شريف", "زروقي", "سعدي", "بن علي", "بوعلام", "مداني", "ختال", "لعمارة"];
const WIL = ["الجزائر", "وهران", "قسنطينة", "سطيف", "عنابة", "تيزي وزو", "تلمسان", "بجاية", "باتنة", "البليدة", "ورقلة", "بسكرة", "مستغانم", "الشلف", "غرداية"];
const COM = ["باب الزوار", "بئر الجير", "الخروب", "العلمة", "البوني", "عزازقة", "مغنية", "أقبو", "عين التوتة", "بوفاريك", "حاسي مسعود", "الحراش", "سيدي بلعباس", "القبة", "براقي"];
const KINDS = ["عسل السدر", "زيت الزيتون", "قطرات التركيز", "كريم الوجه", "شاي أعشاب", "عطر الورد"];
const PAGES = ["home", "product", "cart", "checkout", "shop", "contact"], STAT = ["nouvelle", "confirmee", "expediee", "livree", "annulee", "retour"];

export function buildDataset({ scale = SCALE, seed = SEED, now = Number(process.env.NOW) || Math.floor(Date.now() / 1000) } = {}) {
  const R = mulberry32(seed), ri = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = (a) => a[Math.floor(R() * a.length)], n = (x) => Math.max(1, Math.round(x * scale));
  const nm = () => `${pick(FN)} ${pick(LN)}`, phone = (i) => "0500" + String(100000 + ((i * 7919) % 899999)).padStart(6, "0");
  const T = []; const add = (table, cols, rows) => T.push({ table, cols, rows });
  /* منتجات: مخزون كافٍ (≥80) لاختبارات POST /order */
  const nProd = n(200), products = Array.from({ length: nProd }, (_, i) => ({ id: "p-" + String(i + 1).padStart(3, "0"), name: `منتج رقم ${i + 1} — ${KINDS[i % 6]} 🍯`, price: ri(8, 120) * 50, stock: ri(80, 400) }));
  add("products", ["id", "name", "price", "stock", "active", "updated"], products.map((p) => [p.id, p.name, p.price, p.stock, 1, now - ri(0, 30) * DAY]));
  /* زبائن + جلسات + محاولات فاشلة */
  const nCust = n(400); add("customers", ["id", "phone", "name", "wilaya", "commune", "pass_hash", "created_at"], Array.from({ length: nCust }, (_, i) => [i + 1, phone(i), nm(), pick(WIL), pick(COM), "synthetic-not-a-hash", now - ri(1, 120) * DAY]));
  add("customer_sessions", ["token_hash", "customer_id", "created_at"], Array.from({ length: n(100) }, (_, i) => ["synthetic-tok-" + i, (i % nCust) + 1, now - ri(0, 20) * DAY]));
  add("customer_fails", ["rowid", "phone", "at"], Array.from({ length: n(50) }, (_, i) => [i + 1, phone(i * 3), now - ri(0, 5) * DAY]));
  /* طلبات (572) + audit (211) */
  const nOrd = n(500), orders = [], audit = []; let aid = 1;
  for (let i = 0; i < nOrd; i++) {
    const k = ri(1, 3), lines = Array.from({ length: k }, () => { const p = pick(products); return { id: p.id, n: p.name, q: ri(1, 3), p: p.price }; }), sub = lines.reduce((a, l) => a + l.p * l.q, 0), fee = ri(4, 12) * 100, at = now - Math.floor(((nOrd - i) / nOrd) * 90 * DAY) - ri(0, 3000), st = R() < 0.25 ? "nouvelle" : pick(STAT), id = "SEED-" + String(i + 1).padStart(5, "0"), dt = R() < 0.6 ? "home" : "stop", ci = (i * 13) % nCust;
    orders.push([id, at, nm(), phone(ci), pick(WIL), pick(COM), dt, dt === "stop" ? "مكتب " + ri(1, 99) : "", lines.map((l) => `${l.n} ×${l.q}`).join("، "), JSON.stringify(lines), sub, fee, sub + fee, "", 0, JSON.stringify({ src: pick(["fb", "web", "tt"]), address: "حي " + ri(1, 400) + " مسكن", note: "ملاحظة \"مقتبسة\" و'مفردة'" }), st, st === "nouvelle" ? "" : "📞1", R() < 0.3 ? ci + 1 : null, "iph" + (i % 40)]);
    audit.push([aid++, at, "poc", "system", "order.create", id, JSON.stringify({ total: sub + fee })]);
  }
  add("orders", ["id", "created_at", "name", "phone", "wilaya", "commune", "dtype", "desk", "items_text", "items", "subtotal", "fee", "total", "coupon", "discount", "extra", "status", "note", "customer_id", "ip_hash"], orders);
  const extraAudit = n(1000); for (let i = 0; i < extraAudit; i++) audit.push([aid++, now - ri(0, 60) * DAY, pick(["poc", "owner"]), "system", pick(["order.status", "product.edit", "login"]), orders[i % nOrd][0], JSON.stringify({ i })]);
  add("audit_log", ["id", "at", "actor", "role", "action", "ref", "detail"], audit);
  /* رموز خصم، أسئلة، حضور، سجل webhook، موظفون */
  add("promo_codes", ["code", "phone", "type", "value", "min_order", "expires", "used_order", "used_at", "created", "kind", "product"], Array.from({ length: n(60) }, (_, i) => [`SEED${String(i + 1).padStart(3, "0")}`, phone(i), i % 2 ? "pct" : "fixed", i % 2 ? ri(5, 20) : ri(2, 10) * 100, 0, now + ri(1, 60) * DAY, null, null, now - ri(0, 20) * DAY, i % 5 === 0 ? "gift" : null, i % 5 === 0 ? products[i % nProd].id : null]));
  add("questions", ["id", "question", "norm", "count", "pages", "lang", "status", "last_at"], Array.from({ length: n(60) }, (_, i) => [i + 1, `سؤال رقم ${i + 1}؟ كم سعر ${KINDS[i % 6]}`, `سؤال رقم ${i + 1} كم سعر ${KINDS[i % 6]}`, ri(1, 9), '["/"]', "ar", i % 4 ? "new" : "done", now - ri(0, 30) * DAY]));
  add("presence", ["vid", "page", "seen_at"], Array.from({ length: n(40) }, (_, i) => ["v" + i, pick(PAGES), now - ri(0, 600)]));
  add("webhook_log", ["id", "ts", "tracking", "raw", "result", "payload"], Array.from({ length: n(100) }, (_, i) => [i + 1, now - ri(0, 30) * DAY, "TRK" + (100000 + i), "in_transit", "ok", JSON.stringify({ tracking: "TRK" + (100000 + i), status: "in_transit" })]));
  add("staff", ["user", "name", "role", "perms", "pass_hash", "active", "created_at"], [["poc-owner", "مالك تجريبي", "owner", "[]", "synthetic-not-a-hash", 1, now], ["poc-agent1", "موظف تجريبي ١", "agent", '["orders"]', "synthetic-not-a-hash", 1, now], ["poc-agent2", "موظف تجريبي ٢", "agent", '["orders"]', "synthetic-not-a-hash", 0, now]]);
  /* admin_kv: stocklog ≈210KB (متغير مربوط كبير) + إعدادات صغيرة */
  const logN = Math.max(20, Math.round(1500 * scale)), stocklog = JSON.stringify(Array.from({ length: logN }, (_, i) => ({ k: i, n: "سجل مخزون عربي طويل " + i + " " + "ن".repeat(6), d: "ملاحظة 🍯 \"x\" 'y' \\ \n سطر " + "ص".repeat(2), p: products[i % nProd].id, q: ri(-5, 50) })));
  add("admin_kv", ["k", "v", "updated"], [["stocklog", stocklog, now], ["stockcfg", JSON.stringify(Object.fromEntries(products.slice(0, 50).map((p) => [p.id, p.stock]))), now], ["costs", JSON.stringify({ p1: 1200 }), now], ["ruqya", JSON.stringify({ pcap: 5 }), now], ["site", JSON.stringify({ name: "Sabyor POC", synthetic: true }), now]]);
  /* زيارات (485) */
  const nVis = n(16000); add("visits", ["id", "page", "vid", "is_new", "created_at"], Array.from({ length: nVis }, (_, i) => [i + 1, pick(PAGES), "v" + ri(1, 4000), R() < 0.35 ? 1 : 0, now - ri(0, 60 * DAY)]));
  /* شحن (مخطط shipping): user_carriers → carrier_profiles → shipments → shipment_events */
  const iso = (t) => new Date(t * 1000).toISOString().slice(0, 19).replace("T", " "), nSh = n(300), carriers = ["yalidine", "zr", "ecotrack"];
  add("user_carriers", ["id", "public_id", "user_id", "carrier_code", "credentials_enc", "key_id", "base_url", "webhook_token_hash", "is_active", "created_at", "updated_at"], carriers.map((c, i) => [i + 1, "pub-" + c, 1, c, "synthetic-enc", "k1", null, "synthetic-hash", 1, iso(now), iso(now)]));
  add("carrier_profiles", ["connection_id", "profile_json", "updated_at"], carriers.map((c, i) => [i + 1, '{"synthetic":true}', iso(now)]));
  add("shipments", ["id", "connection_id", "user_id", "order_ref", "carrier_code", "tracking", "status", "raw_status", "cod_amount", "last_event_at", "created_at"], Array.from({ length: nSh }, (_, i) => [i + 1, (i % 3) + 1, 1, orders[i % nOrd][0], carriers[i % 3], "TRK" + (200000 + i), pick(["pending", "in_transit", "delivered"]), "raw", ri(10, 80) * 100, iso(now - ri(0, 10) * DAY), iso(now - ri(10, 60) * DAY)]));
  add("shipment_events", ["id", "shipment_id", "raw_status", "status", "event_hash", "created_at"], Array.from({ length: n(600) }, (_, i) => [i + 1, (i % nSh) + 1, "raw" + (i % 4), pick(["pending", "in_transit", "delivered"]), "h" + i, iso(now - ri(0, 30) * DAY)]));
  return { now, scale, tables: T, total: T.reduce((a, t) => a + t.rows.length, 0), productIds: products.map((p) => p.id) };
}
/** [sql, params] لكل صف؛ INSERT OR IGNORE ليكون إعادة المحاولة بعد انقطاع شبكة آمنة (idempotent) */
export function toStatements(t) { const sql = `INSERT OR IGNORE INTO ${t.table} (${t.cols.join(", ")}) VALUES (${t.cols.map(() => "?").join(",")})`; return t.rows.map((r) => [sql, r]); }

if (import.meta.url === `file://${process.argv[1]}`) {
  const ds = buildDataset(); const a = process.argv;
  if (a.includes("--ndjson")) { const fs = await import("node:fs"); fs.writeFileSync(a[a.indexOf("--ndjson") + 1], ds.tables.flatMap((t) => toStatements(t).map((s) => JSON.stringify(s))).join("\n") + "\n"); }
  console.log(`scale=${ds.scale} total_rows=${ds.total}`); for (const t of ds.tables) console.log(`  ${t.table.padEnd(18)} ${String(t.rows.length).padStart(6)}${t.table === "admin_kv" ? "   (stocklog " + Math.round(t.rows[0][1].length / 1024) + "KB؛ " + Buffer.byteLength(t.rows[0][1]) + " بايت)" : ""}`);
}
