/* إدارة حزم الدراسات (داخلي لـSABYOR فقط — owner_only): بناء الدراسات ومعاينتها ونشر الحزم وإدارة نسخها والمشترين.
   الاتصال مباشر بخادم المنصة عبر /admin/packs/* بتوكن الإدارة: يُدخَل في الجلسة ويبقى في ذاكرة الصفحة فقط (لا تخزين ولا رابط ولا سجل).
   لا يُنشر هذا الملف لزبائن المنصة. الصدق: القسم «غير متوفر» لا يُملأ، والربح بلا افتراضات مكتوبة يرفضه الخادم. */
(function () {
  "use strict";
  const C = window.PacksCore, root = document.getElementById("pa-root"), esc = C.esc, ST = localStorage;
  const S = { base: ST.getItem("sc_pk_base") || "", tok: "", ok: false, tab: "studies", studies: [], packs: [], ed: null, pk: null, msg: null, prev: null, buys: null, cands: null };
  const $ = id => document.getElementById(id);
  const say = (k, t) => { S.msg = { k, t }; };
  const lines = s => String(s || "").split(/\r?\n/).map(x => x.trim()).filter(Boolean);

  async function api(method, path, body) {
    try {
      const r = await fetch(S.base.replace(/\/+$/, "") + path, { method, headers: { "Content-Type": "application/json", Authorization: "Bearer " + S.tok }, body: body == null ? undefined : JSON.stringify(body) });
      const j = await r.json().catch(() => ({})); return { st: r.status, ok: r.status >= 200 && r.status < 300, j };
    } catch (e) { return { st: 0, ok: false, j: {} }; }
  }
  const errText = r => (r.st === 0 ? "تعذّر الاتصال بالخادم (تحقق من الرابط والشبكة)" : r.st === 401 || r.st === 403 ? "التوكن غير صالح" : (r.j && r.j.error && r.j.error.message) || ("خطأ " + r.st));

  /* ───── نماذج الإدخال ───── */
  const inp = (id, label, v, type, extra) => '<label class="sc-f">' + esc(label) + '<input id="' + id + '" type="' + (type || "text") + '" value="' + esc(v == null ? "" : v) + '" ' + (extra || "") + "></label>";
  const area = (id, label, v) => '<label class="sc-f" style="grid-column:1/-1">' + esc(label) + '<textarea id="' + id + '" rows="3">' + esc(v == null ? "" : v) + "</textarea></label>";
  const sel = (id, label, v, opts) => '<label class="sc-f">' + esc(label) + '<select id="' + id + '">' + opts.map(o => '<option value="' + esc(o[0]) + '"' + (o[0] === v ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("") + "</select></label>";
  const stSel = (k, v) => sel("f-st-" + k, "الحالة", v, [["unavailable", "غير متوفر"], ["estimated", "تقدير"], ["confirmed", "مؤكَّد"]]);
  const lvSel = (id, v) => sel(id, "المستوى", v, [["unknown", "—"], ["low", "منخفض"], ["medium", "متوسط"], ["high", "مرتفع"]]);
  const sec = (k, title, inner, ds) => '<div class="pk-sec"><b>' + esc(title) + '</b><div class="sc-grid" style="margin-top:6px">' + stSel(k, (ds || {})[k] || "unavailable") + inner + "</div></div>";

  function studyForm(s) {
    const ds = s.data_status || {}, b = s.buy || {}, sh = s.shipping || {}, mk = (s.market && s.market.compare) || [], pr = s.profit || {}, src = s.source || {}, sup = src.supplier || {}, rk = s.risks || {};
    return '<div class="sc-card pk-ed"><h2>' + (S.ed.id ? "تعديل دراسة #" + S.ed.id : "دراسة جديدة") + "</h2>" +
      (s.scout_ref ? '<div class="pk-banner">مشتقة من تقييم Product Scout (' + esc(s.scout_ref.decision) + '): كل الأرقام «تقدير» حتى تتحقق منها يدوياً وتجعلها «مؤكَّد».</div>' : "") +
      '<div class="sc-grid">' + inp("f-name", "اسم المنتج", s.name) + inp("f-cat", "الفئة", s.category) + inp("f-vat", "تاريخ آخر تحقق", C.dateOf(s.verified_at), "date") + "</div>" +
      area("f-sum", "ملخص", s.summary) + area("f-img", "صور (رابط https في كل سطر)", (s.images || []).join("\n")) +
      '<div class="pk-sec"><b>المصدر والمورّد</b><div class="sc-grid" style="margin-top:6px">' + inp("f-mk", "السوق/المصدر", src.market) + inp("f-su", "رابط المنتج", src.url) + inp("f-sn", "اسم المورّد", sup.name) + inp("f-sl", "رابط المورّد", sup.url) +
      '<label class="sc-chk"><input id="f-sv" type="checkbox"' + (sup.verified ? " checked" : "") + "> المورّد موثَّق فعلياً</label>" + inp("f-sva", "تاريخ توثيق المورّد", C.dateOf(sup.verified_at), "date") + inp("f-sno", "ملاحظة التوثيق", sup.note) + "</div></div>" +
      sec("buy", "سعر الشراء", inp("f-bp", "السعر", b.price, "number", 'step="0.01" min="0"') + sel("f-bc", "العملة", b.currency || "USD", [["USD", "USD"], ["EUR", "EUR"], ["AED", "AED"], ["DZD", "DZD"]]) + inp("f-ba", "تاريخ الحصول عليه", C.dateOf(b.at), "date"), ds) +
      sec("shipping", "الشحن", inp("f-sc", "تكلفة الشحن (دج)", sh.cost_dzd, "number", 'min="0"') + inp("f-sm", "الطريقة", sh.method), ds) +
      sec("landed", "التكلفة الواصلة", inp("f-ld", "دج", (s.landed || {}).dzd, "number", 'min="0"'), ds) +
      sec("market", "سوق الجزائر", area("f-mc", "مقارنة (سطر لكل مصدر: المصدر | السعر دج | الرابط | التاريخ yyyy-mm-dd)", mk.map(c => [c.source, c.price_dzd, c.url || "", C.dateOf(c.at)].join(" | ")).join("\n")), ds) +
      sec("sell", "سعر البيع المقترح", inp("f-sg", "دج", (s.sell || {}).suggested_dzd, "number", 'min="0"'), ds) +
      sec("profit", "الربح المتوقع", inp("f-pn", "الصافي (دج)", pr.net_dzd, "number") + inp("f-pm", "الهامش %", pr.margin_pct, "number", 'step="0.1"') + area("f-pa", "الافتراضات المكتوبة (سطر لكل افتراض — إلزامي)", (pr.assumptions || []).join("\n")), ds) +
      sec("demand", "الطلب (فقط إن وُجد مؤشر موثوق)", lvSel("f-dl", (s.demand || {}).level || "unknown") + inp("f-dn", "ملاحظة/مصدر المؤشر", (s.demand || {}).note), ds) +
      sec("competition", "المنافسة (فقط إن وُجد مؤشر موثوق)", lvSel("f-kl", (s.competition || {}).level || "unknown") + inp("f-kn", "ملاحظة/مصدر المؤشر", (s.competition || {}).note), ds) +
      '<div class="sc-grid">' + inp("f-au", "الجمهور المستهدف", s.audience) + inp("f-mi", "فكرة تسويقية أولية", s.marketing_idea) + inp("f-r1", "مخاطر التوريد", rk.supply) + inp("f-r2", "مخاطر الشحن", rk.shipping) + inp("f-r3", "مخاطر الجودة", rk.quality) + lvSel("f-cl", (s.confidence || {}).level || "unknown") + inp("f-cn", "ملاحظة الثقة", (s.confidence || {}).note) + "</div>" +
      '<div class="sc-row" style="margin-top:10px"><button class="sc-btn pri" data-a="s-save">حفظ (نسخة جديدة)</button><button class="sc-btn" data-a="s-close">إغلاق</button></div></div>';
  }
  function readStudy() {
    const v = id => ($(id) ? $(id).value : ""), n = id => C.num(v(id)), ds = {}; C.SECTIONS.forEach(k => (ds[k] = v("f-st-" + k) || "unavailable"));
    const compare = lines(v("f-mc")).map(l => { const p = l.split("|").map(x => x.trim()); return { source: p[0] || "", price_dzd: C.num(p[1]), url: p[2] || "", at: C.secOf(p[3]) }; });
    return { name: v("f-name"), category: v("f-cat"), summary: v("f-sum"), images: lines(v("f-img")), verified_at: C.secOf(v("f-vat")),
      source: { market: v("f-mk"), url: v("f-su"), supplier: { name: v("f-sn"), url: v("f-sl"), verified: $("f-sv").checked ? 1 : 0, verified_at: C.secOf(v("f-sva")), note: v("f-sno") } }, data_status: ds,
      buy: { price: n("f-bp"), currency: v("f-bc"), at: C.secOf(v("f-ba")) }, shipping: { cost_dzd: n("f-sc"), method: v("f-sm") }, landed: { dzd: n("f-ld") }, market: { compare }, sell: { suggested_dzd: n("f-sg") },
      profit: { net_dzd: n("f-pn"), margin_pct: n("f-pm"), assumptions: lines(v("f-pa")) }, demand: { level: v("f-dl"), note: v("f-dn") }, competition: { level: v("f-kl"), note: v("f-kn") },
      audience: v("f-au"), marketing_idea: v("f-mi"), risks: { supply: v("f-r1"), shipping: v("f-r2"), quality: v("f-r3") }, confidence: { level: v("f-cl"), note: v("f-cn") }, scout_ref: S.ed && S.ed.body ? S.ed.body.scout_ref || null : null };
  }

  /* ───── العروض ───── */
  function studiesView() {
    const rows = S.studies.map(s => '<div class="pk-li" data-s="' + (s.id | 0) + '"><b>' + esc(s.title) + '</b><span class="pk-chip">' + esc(s.status) + '</span><span class="pk-chip">v' + (s.version | 0) + '</span><span class="pk-fr ' + esc(s.freshness) + '">' + C.t(s.freshness) + "</span>" + ((s.missing || []).length ? '<span class="pk-bd estimated">ينقصها: ' + esc(s.missing.join("، ")) + "</span>" : "") +
      '<button class="sc-btn sm" data-a="s-edit" data-id="' + (s.id | 0) + '">تعديل</button>' + (s.status !== "ready" ? '<button class="sc-btn sm pri" data-a="s-st" data-id="' + (s.id | 0) + '" data-v="ready">جاهزة</button>' : '<button class="sc-btn sm" data-a="s-st" data-id="' + (s.id | 0) + '" data-v="draft">مسودة</button>') + '<button class="sc-btn sm red" data-a="s-st" data-id="' + (s.id | 0) + '" data-v="retired">سحب</button></div>').join("");
    return '<div class="sc-row"><button class="sc-btn pri" data-a="s-new">دراسة جديدة</button></div><div class="pk-list" style="margin-top:10px">' + (rows || '<div class="sc-empty">لا دراسات بعد</div>') + "</div>" + (S.ed && S.ed.kind === "study" ? studyForm(S.ed.body) : "");
  }
  function packForm() {
    const p = S.pk, ready = S.studies.filter(s => s.status === "ready"), on = new Set(p.items || []);
    return '<div class="sc-card pk-ed"><h2>' + (p.id ? "حزمة #" + p.id + " — " + esc(p.status) + " — v" + (p.version | 0) : "حزمة جديدة") + '</h2><div class="sc-grid">' + inp("p-title", "اسم الحزمة", p.title) + inp("p-cat", "الفئة", p.category) + inp("p-price", "السعر (دج)", p.price, "number", 'min="100"') + inp("p-until", "صالحة للبيع حتى (اختياري)", C.dateOf(p.valid_until), "date") + inp("p-rev", "آخر مراجعة", C.dateOf(p.reviewed_at), "date") + "</div>" +
      area("p-desc", "وصف المحتوى (يراه التاجر قبل الشراء)", p.description) + '<h3>الدراسات (الجاهزة فقط)</h3><div class="pk-list">' + (ready.map(s => '<label class="pk-li"><input type="checkbox" class="p-it" value="' + (s.id | 0) + '"' + (on.has(s.id) ? " checked" : "") + "> <b>" + esc(s.title) + '</b><span class="pk-fr ' + esc(s.freshness) + '">' + C.t(s.freshness) + "</span></label>").join("") || '<div class="sc-empty">لا دراسات جاهزة</div>') + "</div>" +
      '<div class="sc-row" style="margin-top:10px"><button class="sc-btn pri" data-a="p-save">حفظ المسودة</button><button class="sc-btn" data-a="p-prev" data-m="listing">معاينة قبل الشراء</button><button class="sc-btn" data-a="p-prev" data-m="content">معاينة بعد الشراء</button><button class="sc-btn" data-a="p-close">إغلاق</button></div>' +
      (p.id ? '<div class="pk-sec"><b>النشر</b><div class="sc-row" style="margin-top:6px"><input class="sc-in" id="p-note" placeholder="ملاحظة النسخة" style="flex:1;min-width:160px"><label class="sc-chk"><input id="p-free" type="checkbox"> ترقية مجانية للمشترين الحاليين</label><button class="sc-btn pri" data-a="p-pub">نشر نسخة جديدة</button>' +
        (p.status === "published" ? '<button class="sc-btn" data-a="p-mv" data-v="pause">إيقاف</button>' : "") + (p.status === "paused" ? '<button class="sc-btn" data-a="p-mv" data-v="resume">استئناف</button>' : "") + (p.status !== "retired" ? '<button class="sc-btn red" data-a="p-mv" data-v="retire">سحب</button>' : "") + '<button class="sc-btn" data-a="p-buys">المشترون</button></div></div>' : "") + "</div>";
  }
  function packsView() {
    const rows = S.packs.map(p => '<div class="pk-li"><b>' + esc(p.title) + '</b><span class="pk-chip">' + esc(p.status) + '</span><span class="pk-chip">v' + (p.version | 0) + '</span><span class="pk-chip">' + esc(C.money(p.price)) + '</span><span class="pk-chip">' + (p.items || []).length + ' دراسات</span><span class="pk-chip">بيع ' + (p.sold | 0) + '</span><button class="sc-btn sm" data-a="p-edit" data-id="' + (p.id | 0) + '">فتح</button></div>').join("");
    let prev = "";
    if (S.prev) prev = '<div class="sc-card"><h2>معاينة ' + (S.prev.content ? "بعد الشراء" : "قبل الشراء") + '</h2><div class="pk-banner">معاينة المسودة الحالية — لم تُنشر.</div><b>' + esc(S.prev.listing.title) + " — " + esc(C.money(S.prev.listing.price)) + "</b> · " + (S.prev.listing.count | 0) + " دراسات<p class=\"sc-note\">" + esc(S.prev.listing.description) + "</p>" + (S.prev.content ? S.prev.content.studies.map(s => C.studyHtml(s)).join("") : "<ul class=\"pk-cov\">" + C.coverage(S.prev.listing.outline).map(x => "<li>" + C.t("sec_" + x.section) + " (" + x.n + "/" + S.prev.listing.count + ")</li>").join("") + "</ul>") + "</div>";
    let buys = ""; if (S.buys) buys = '<div class="sc-card"><h2>المشترون</h2><div class="sc-scroll"><table class="sc-tbl"><tr><th>المتجر</th><th>النسخة</th><th>السعر</th><th>الحالة</th></tr>' + S.buys.purchases.map(u => "<tr><td>" + (u.tenant_id | 0) + "</td><td>" + (u.version | 0) + "</td><td>" + esc(C.money(u.price)) + "</td><td>" + esc(u.status) + "</td></tr>").join("") + '</table></div><h3>سجل الأذونات</h3><ul class="pk-as">' + S.buys.log.map(l => "<li>" + esc(l.event) + " — متجر " + (l.tenant_id | 0) + " — " + (l.from_version | 0) + " ← " + (l.to_version | 0) + (l.note ? " — " + esc(l.note) : "") + "</li>").join("") + "</ul></div>";
    return '<div class="sc-row"><button class="sc-btn pri" data-a="p-new">حزمة جديدة</button></div><div class="pk-list" style="margin-top:10px">' + (rows || '<div class="sc-empty">لا حزم بعد</div>') + "</div>" + (S.pk ? packForm() : "") + prev + buys;
  }
  function importView() {
    const E = window.ScoutEngine, ls = E.loadState(localStorage), prof = ls.profiles.find(p => p.id === ls.active) || ls.profiles[0];
    if (!S.cands) S.cands = ls.items.map(it => { try { const res = E.evaluate(it, prof, ls.settings, null); return { it, res, card: E.decisionCard(it, res, prof) }; } catch (e) { return null; } }).filter(Boolean);
    const rows = S.cands.map((c, i) => '<div class="pk-li"><b>' + esc(c.it.name) + '</b><span class="sc-st ' + (c.card.decision === "go" ? "q" : c.card.decision === "check" ? "n" : "r") + '">' + esc(c.card.decision === "go" ? "مؤهل" : c.card.decision === "check" ? "يحتاج تحققاً" : "غير مؤهل") + '</span><span class="pk-chip">ثقة ' + esc(c.card.confidence.level) + '</span><button class="sc-btn sm pri" data-a="imp" data-i="' + i + '">إنشاء دراسة من هذا المنتج</button></div>').join("");
    return '<p class="sc-note">منتجات ملف الشروط «' + esc(prof.name || "") + '» المحفوظة في Product Scout. الدراسة المنشأة مسودة: كل أرقامها «تقدير» حتى تتحقق منها.</p><div class="pk-list">' + (rows || '<div class="sc-empty">لا منتجات في Product Scout</div>') + "</div>";
  }
  function render() {
    if (!S.ok) { root.innerHTML = '<div class="sc-top"><h1>إدارة حزم الدراسات</h1></div><div class="sc-card"><p class="sc-note">أدخل رابط خادم المنصة وتوكن الإدارة. يبقى التوكن في ذاكرة هذه الصفحة فقط ولا يُخزَّن.</p><div class="sc-grid">' + inp("l-base", "رابط الخادم (https)", S.base, "url") + inp("l-tok", "توكن الإدارة", "", "password", 'autocomplete="off"') + '</div><div class="sc-row" style="margin-top:10px"><button class="sc-btn pri" data-a="login">دخول</button></div>' + (S.msg ? '<div class="pk-banner bad" style="margin-top:8px">' + esc(S.msg.t) + "</div>" : "") + "</div>"; return; }
    const m = S.msg ? '<div class="pk-banner ' + esc(S.msg.k) + '">' + esc(S.msg.t) + "</div>" : "";
    root.innerHTML = '<div class="sc-top"><h1>إدارة حزم الدراسات</h1><button class="sc-btn sm" data-a="logout">خروج</button></div>' + m + '<div class="sc-tabs">' + [["studies", "الدراسات"], ["packs", "الحزم"], ["import", "استيراد من Scout"]].map(t => '<button data-a="tab" data-t="' + t[0] + '" class="' + (S.tab === t[0] ? "on" : "") + '">' + t[1] + "</button>").join("") + "</div>" + (S.tab === "studies" ? studiesView() : S.tab === "packs" ? packsView() : importView());
  }

  /* ───── الأفعال ───── */
  async function reload() {
    const [a, b] = await Promise.all([api("GET", "/admin/packs/studies"), api("GET", "/admin/packs")]);
    if (!a.ok || !b.ok) { say("bad", errText(a.ok ? b : a)); if (a.st === 401 || a.st === 403) S.ok = false; return false; }
    S.studies = a.j.studies || []; S.packs = b.j.packs || []; return true;
  }
  const A = {
    async login() { S.base = ($("l-base").value || "").trim(); S.tok = ($("l-tok").value || "").trim(); if (!/^https:\/\/[^\s]+$/i.test(S.base) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?/i.test(S.base)) { say("bad", "رابط الخادم يجب أن يكون https"); return; } try { ST.setItem("sc_pk_base", S.base); } catch (e) { } S.ok = true; S.msg = null; if (!(await reload())) S.ok = false; },
    logout() { S.tok = ""; S.ok = false; S.msg = null; S.studies = []; S.packs = []; S.ed = S.pk = S.prev = S.buys = null; },
    tab(b) { S.tab = b.dataset.t; S.msg = null; S.prev = null; S.buys = null; },
    "s-new"() { S.ed = { kind: "study", id: 0, body: C.emptyStudy() }; },
    async "s-edit"(b) { const r = await api("GET", "/admin/packs/studies/" + (+b.dataset.id)); if (!r.ok) return say("bad", errText(r)); S.ed = { kind: "study", id: r.j.study.id, body: r.j.study.body }; },
    "s-close"() { S.ed = null; },
    async "s-save"() { const body = readStudy(), r = S.ed.id ? await api("PUT", "/admin/packs/studies/" + S.ed.id, body) : await api("POST", "/admin/packs/studies", body); if (!r.ok) { S.ed.body = body; return say("bad", errText(r)); } say("ok", "حُفظت الدراسة (نسخة " + (r.j.version | 0) + ")"); S.ed = null; await reload(); },
    async "s-st"(b) { const r = await api("POST", "/admin/packs/studies/" + (+b.dataset.id) + "/status", { status: b.dataset.v }); say(r.ok ? "ok" : "bad", r.ok ? "تم" : errText(r)); await reload(); },
    "p-new"() { S.pk = { id: 0, title: "", category: "", description: "", price: 3500, items: [], valid_until: 0, reviewed_at: 0, status: "draft", version: 0 }; S.prev = null; S.buys = null; },
    "p-edit"(b) { S.pk = JSON.parse(JSON.stringify(S.packs.find(p => p.id === +b.dataset.id))); S.prev = null; S.buys = null; },
    "p-close"() { S.pk = null; S.prev = null; S.buys = null; },
    readPack() { return { title: $("p-title").value, category: $("p-cat").value, description: $("p-desc").value, price: C.num($("p-price").value), valid_until: C.secOf($("p-until").value), reviewed_at: C.secOf($("p-rev").value), items: [].slice.call(document.querySelectorAll(".p-it:checked")).map(x => +x.value) }; },
    async "p-save"() { const body = A.readPack(), r = S.pk.id ? await api("PUT", "/admin/packs/" + S.pk.id, body) : await api("POST", "/admin/packs", body); if (!r.ok) { Object.assign(S.pk, body); return say("bad", errText(r)); } say("ok", "حُفظت المسودة"); const id = S.pk.id || r.j.id; await reload(); S.pk = JSON.parse(JSON.stringify(S.packs.find(p => p.id === id))); },
    async "p-prev"(b) { if (!S.pk.id) return say("bad", "احفظ المسودة أولاً"); const r = await api("GET", "/admin/packs/" + S.pk.id + "/preview?mode=" + b.dataset.m); if (!r.ok) return say("bad", errText(r)); S.prev = { listing: r.j.listing, content: r.j.content }; say("ok", "معاينة المسودة"); },
    async "p-pub"() { const r = await api("POST", "/admin/packs/" + S.pk.id + "/publish", { note: $("p-note").value, free_update: $("p-free").checked ? 1 : 0 }); if (!r.ok) return say("bad", errText(r)); say("ok", "نُشرت النسخة " + (r.j.version | 0) + (r.j.upgraded ? " وتمت ترقية " + r.j.upgraded + " مشترياً" : "")); const id = S.pk.id; await reload(); S.pk = JSON.parse(JSON.stringify(S.packs.find(p => p.id === id))); },
    async "p-mv"(b) { const r = await api("POST", "/admin/packs/" + S.pk.id + "/" + b.dataset.v, {}); if (!r.ok) return say("bad", errText(r)); say("ok", "تم"); const id = S.pk.id; await reload(); S.pk = JSON.parse(JSON.stringify(S.packs.find(p => p.id === id))); },
    async "p-buys"() { const r = await api("GET", "/admin/packs/" + S.pk.id + "/purchases"); if (!r.ok) return say("bad", errText(r)); S.buys = r.j; },
    imp(b) { const c = S.cands[+b.dataset.i]; S.ed = { kind: "study", id: 0, body: C.fromScout(c.it, c.res, c.card) }; S.tab = "studies"; say("ok", "مسودة من Product Scout — راجع كل رقم قبل الحفظ"); }
  };
  root.addEventListener("click", async e => { const b = e.target.closest("[data-a]"); if (!b || !A[b.dataset.a] || b.dataset.a === "readPack") return; await A[b.dataset.a](b); render(); });
  render();
  window.PacksAdmin = { _state: S };
})();
