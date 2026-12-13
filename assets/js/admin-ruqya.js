/* مواعيد الرقية الشرعية: يقرأ حجوزات صفحة /ruqya-booking/ من الجدول ruqya_bookings (للمدير فقط)، ويؤكّدها أو يلغيها أو يعلّمها «تمت»،
   مع زر واتساب للتواصل وإعداد عدد الحجوزات المسموحة في الساعة الواحدة (admin_kv 'ruqya' = {cap}). الأسعار تُحسب في الخادم. */
const AdminRuqya = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = n => Math.round(Number(n) || 0).toLocaleString("fr-DZ") + " دج";
  const KIND = { single: "فردية", couple: "زوج وزوجة", kids: "أبناء", family: "عائلة (كبار)" };
  const ST = { pending: "بانتظار التأكيد", confirmed: "مؤكَّد", done: "تمت", cancelled: "ملغى", noshow: "غاب بلا إخطار", unverified: "بانتظار تأكيد الواتساب" };
  const WMAX = 3;      /* بعد 3 إنذارات يُحظر الرقم من حجز المواعيد (يفرضه الخادم أيضاً) */
  const S = { rows: [], filter: "up", cap: 1, max: 15, err: "", busy: false, q: "", found: null, msg: "", pat: null, visits: [], perr: "", accts: [], link: "", wa: "", warn: [], cfg: {}, blocks: [], view: "" };
  async function call(path, opt) {
    const t = await API.sb.token(); if (!t) throw new Error("انتهت الجلسة، أعد تسجيل الدخول");
    const r = await fetch(API.sb.url("/rest/v1/" + path), Object.assign({ headers: Object.assign(API.sb.headers(t), { Prefer: "return=representation" }) }, opt || {}));
    const j = await r.json().catch(() => null); if (!r.ok) throw new Error((j && (j.message || j.hint)) || ("تعذّر الاتصال (" + r.status + ")")); return j;
  }
  async function load() {
    S.err = "";
    try {
      /* الأحدث أولاً ثم يُعكس: كان الجلب بترتيب تصاعدي بحدّ 500 فيعيد أقدم السجلات ولا تصل الحجوزات الجديدة بعد أن كثر المستورد؛ الأقدم تجده بالبحث */
      { const all = (await call("ruqya_bookings?select=*&order=day.desc,slot.desc&limit=800")).reverse(); S.uv = all.filter(r => r.status === "unverified"); S.rows = all.filter(r => r.status !== "unverified"); }      /* غير المؤكَّدة (واتساب لم يُثبَت) لا تدخل المواعيد ولا العدّ */
      try { S.blocks = await call("ruqya_blocks?select=phone,reason&limit=5000"); } catch (_) { S.blocks = []; }
      try { S.warn = await call("ruqya_warnings?select=id,phone,day,note,created_at&order=id.desc&limit=5000"); } catch (_) { S.warn = []; }
      const k = await call("admin_kv?select=value&key=eq.ruqya"); S.cfg = (k && k[0] && k[0].value) || {}; S.cap = Math.max(1, Number(S.cfg.cap) || 1); S.max = Math.max(1, Number(k && k[0] && k[0].value && k[0].value.maxday) || 15); S.pcap = Math.max(1, Number(S.cfg.pcap) || 5);
    } catch (e) { S.err = e.message; }
  }
  const today = () => new Date(Date.now() + 36e5).toISOString().slice(0, 10);
  function dayName(d) { try { return new Date(d + "T12:00:00").toLocaleDateString("ar-DZ", { weekday: "long", day: "numeric", month: "long" }); } catch (_) { return d; } }
  const wOf = ph => S.warn.filter(w => w.phone === ph), wBadge = ph => { const n = wOf(ph).length; if (isBlocked(ph)) return ' <span style="display:inline-block;background:#e5484d;color:#fff;border-radius:999px;padding:0 8px;font-size:.75rem;font-weight:800">محظور</span>'; return n ? ' <span style="display:inline-block;background:' + (n >= WMAX ? "#e5484d" : "#f59e0b") + ';color:#fff;border-radius:999px;padding:0 8px;font-size:.75rem;font-weight:800">' + (n >= WMAX ? "محظور" : "⚠️ إنذار " + n) + "</span>" : ""; };
  /* حفظ إعدادات المواعيد (admin_kv 'ruqya'): تُدمج مع الموجود فلا يضيع شيء (الأسعار، العطل، التعطيل، المنتجات، السقوف) */
  async function saveCfg(patch) {
    const v = Object.assign({}, S.cfg, patch);
    await call("admin_kv?on_conflict=key", { method: "POST", headers: Object.assign(API.sb.headers(await API.sb.token()), { Prefer: "resolution=merge-duplicates,return=representation" }), body: JSON.stringify({ key: "ruqya", value: v }) });
    S.cfg = v;
  }
  /* كل المنتجات (حتى غير المفعّلة في المتجر مثل ماء الورد): منتجات المركز لها سعر مستقل عن المتجر */
  S.catalog = () => (typeof Admin !== "undefined" && Admin.products) ? Admin.products.filter(p => p && p.slug) : [];
  /* نص آمن للتخزين: يُقطع بالأحرف الكاملة (لا نصف رمز تعبيري) ويُنزع أي نصف زوج بديل فيرفضه الخادم */
  const cut = (v, n) => Array.from(String(v == null ? "" : v).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, m => m.length === 2 ? m : "")).slice(0, n).join("");
  const note = (t, ok) => { try { if (typeof toast === "function") toast((ok ? "✅ " : "❌ ") + t); } catch (_) { } };
  const isBlocked = ph => S.blocks.some(x => x.phone === ph);
  const DEFP = { single: 1500, couple: 2000, kid: 500, family: 2000, pack: 3000 };
  function nextSaturdays(n) { const out = [], d = new Date(Date.now() + 36e5); d.setUTCHours(12, 0, 0, 0); while (out.length < n) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() === 6) out.push(d.toISOString().slice(0, 10)); } return out; }
  function cfgHtml() {
    const c = S.cfg || {}, pr = Object.assign({}, DEFP, c.prices || {}), closed = c.closed || [], sel = new Map((c.products || []).map(x => [x.slug, x]));
    const inp = (id, l, v) => '<div><label style="font-weight:700">' + l + '</label><input type="number" min="0" id="' + id + '" value="' + v + '"></div>';
    const prow = p => { const o = sel.get(p.slug); const img = p.cover || (p.images && p.images[0]) || ""; return '<div data-pp="' + esc(p.slug) + '" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-bottom:1px solid #ffffff22;padding:6px 0"><label style="display:flex;gap:6px;align-items:center;min-width:160px;font-weight:700"><input type="checkbox" data-pon' + (o ? " checked" : "") + '>' + (img ? '<img src="/' + esc(img) + '" alt="" style="width:36px;height:36px;object-fit:cover;border-radius:8px">' : "") + esc(p.title) + (p.active === false ? ' <small class="hint">(غير مفعّل في المتجر)</small>' : '') + '</label><input data-pdesc placeholder="وصف قصير" value="' + esc(o ? o.desc : cut(p.desc, 90)) + '" style="flex:1;min-width:160px"><input data-pprice type="number" min="0" value="' + (o ? o.price : p.price) + '" style="width:100px" title="السعر في المركز (دج)"></div>'; };
    return '<div id="rq-cfg" class="card" style="padding:16px"><button class="btn gray" data-rq="cfgback">← رجوع</button> <button class="btn gray" data-rq="ptpage">صفحة المرضى (دخول مباشر)</button><h2 style="margin:12px 0 4px">إعدادات المواعيد</h2>' + (S.err ? '<div class="warn" style="margin:8px 0">' + esc(S.err) + '</div>' : "") +
      '<h3 style="margin:14px 0 6px">⛔ تعطيل المواعيد</h3><label style="display:flex;gap:8px;align-items:center;font-weight:700"><input type="checkbox" id="cf-off"' + (c.disabled ? " checked" : "") + '> إيقاف الحجز مؤقتاً (لا يستقبل الحجوزات)</label><textarea id="cf-msg" rows="2" style="width:100%;margin-top:6px" placeholder="رسالة تظهر للزائر (اختياري)">' + esc(c.msg || "") + '</textarea>' +
      '<h3 style="margin:14px 0 6px">📍 العنوان وأرقام الهاتف (تظهر للمريض في صفحة تأكيد الموعد)</h3><div class="hint">يراها المريض بعد الحجز مع تفاصيل موعده؛ والتأكيد النهائي يبقى من طرفكم على واتساب.</div><label style="display:block;margin-top:6px;font-weight:700">عنوان المركز</label><textarea id="cf-addr" rows="2" style="width:100%" maxlength="300">' + esc(c.address || "") + '</textarea><label style="display:block;margin-top:6px;font-weight:700">أرقام الهاتف (رقم في كل سطر)</label><textarea id="cf-phones" rows="2" style="width:100%;direction:ltr" maxlength="200" placeholder="0541 13 81 89">' + esc(c.phones || "") + '</textarea><label style="display:block;margin-top:6px;font-weight:700">رابط الموقع على الخريطة (اختياري)</label><input id="cf-map" type="url" dir="ltr" style="width:100%" maxlength="300" placeholder="https://maps.google.com/…" value="' + esc(c.map || "") + '">' +
      '<h3 style="margin:14px 0 6px">💰 الأسعار (دج)</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px">' + inp("cf-single", "جلسة فردية", pr.single) + inp("cf-couple", "زوج وزوجة", pr.couple) + inp("cf-kid", "طفل (للفرد)", pr.kid) + inp("cf-family", "جماعية للعائلة", pr.family) + inp("cf-pack", "الباقة العلاجية", pr.pack) + '</div>' +
      '<h3 style="margin:14px 0 6px">🏖️ العطل (أيام سبت مغلقة)</h3><div style="display:flex;gap:8px;flex-wrap:wrap">' + nextSaturdays(16).map(d => '<label style="display:flex;gap:6px;align-items:center;border:1px solid #ffffff44;border-radius:10px;padding:6px 10px"><input type="checkbox" data-closed="' + d + '"' + (closed.includes(d) ? " checked" : "") + '>' + esc(dayName(d)) + '</label>').join("") + '</div>' +
      '<h3 style="margin:14px 0 6px">🛍️ منتجات تجدونها في المركز</h3><div class="hint">اختر من منتجات أليسوم ما يُعرض في صفحة الحجز: صورته ووصفه القصير وسعره في المركز وزر «احجز الآن» (يُضاف سعره إلى المجموع).</div>' + S.catalog().map(prow).join("") +
      '<div style="margin-top:14px"><button class="btn" data-rq="cfgsave">حفظ كل الإعدادات</button></div></div>';
  }
  /* ── بحث في كل السجل (الاسم أو الهاتف) من الخادم، لا في آخر 500 فقط ── */
  let qT = 0;
  async function search() {
    const q = S.q.trim().replace(/[,()*%\\]/g, " ").replace(/\s+/g, " ").trim();
    if (q.length < 2) { S.found = null; draw(); return; }
    const dg = q.replace(/\D/g, ""), conds = ["name.ilike.*" + q + "*"]; if (dg.length >= 3) conds.push("phone.ilike.*" + dg.replace(/^(00213|213)/, "0") + "*");
    try { S.found = await call("ruqya_bookings?select=*&or=" + encodeURIComponent("(" + conds.join(",") + ")") + "&order=day.desc,slot.desc&limit=300"); S.err = ""; } catch (e) { S.err = e.message; S.found = []; }
    draw(); const i = $("rq-q"); if (i) { i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (_) { } }
  }
  /* ── استيراد عملاء من تقويم Google (.ics أو .zip فيه ملف ics): الاسم من عنوان الموعد والهاتف من الموقع/الوصف؛ كل (هاتف + اسم) سجلّ واحد «مسجَّل» بآخر موعد ── */
  const phoneNorm = v => { let d = String(v || "").replace(/\D/g, ""); if (/^00213/.test(d)) d = "0" + d.slice(5); else if (/^213/.test(d) && d.length >= 12) d = "0" + d.slice(3); else if (d.length === 9 && /^[567]/.test(d)) d = "0" + d; return d; };
  const phoneOk = d => /^0[567]\d{8}$/.test(d) || /^0[2-4]\d{7}$/.test(d);
  async function unzipIcs(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder(); let e = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error("الملف ليس zip صالحاً");
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
    for (let k = 0; k < n; k++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true), name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + el + cl;
      if (!/\.ics$/i.test(name)) continue;
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), raw = u8.subarray(start, start + csize);
      if (method === 0) return dec.decode(raw);
      const ds = new DecompressionStream("deflate-raw"), w = ds.writable.getWriter(); w.write(raw); w.close(); return dec.decode(await new Response(ds.readable).arrayBuffer());
    }
    throw new Error("لا يوجد ملف .ics داخل الـ zip");
  }
  function parseIcs(text) {
    const unesc = v => v.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\"), P = new Map(); let bad = 0, none = 0;
    String(text).replace(/\r?\n[ \t]/g, "").split("BEGIN:VEVENT").slice(1).forEach(blk => {
      const d = {}; blk.split("END:VEVENT")[0].split(/\r?\n/).forEach(l => { const i = l.indexOf(":"); if (i > 0) d[l.slice(0, i).split(";")[0]] = unesc(l.slice(i + 1)); });
      let name = String(d.SUMMARY || "").replace(/\s+/g, " ").trim().replace(/(?:\s*(?:رقية|رقيه))?\s*\d{1,2}\s*$/, "").trim().replace(/\s*(?:رقية|رقيه)\s*$/, "").trim(); if (name.length < 2 || !d.DTSTART) return;
      const src = (d.LOCATION || "") + " " + String(d.DESCRIPTION || "").split("http")[0] + " " + (d.SUMMARY || ""), raw = (src.match(/\+?\d[\d\s.\-]{7,16}\d/g) || []).map(x => phoneNorm(x)), ok = raw.filter(phoneOk);
      if (!ok.length) { raw.length ? bad++ : none++; return; }
      const ds = d.DTSTART; let dt; if (/^\d{8}$/.test(ds)) dt = new Date(ds.slice(0, 4) + "-" + ds.slice(4, 6) + "-" + ds.slice(6, 8) + "T10:00:00+01:00"); else { const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)/.exec(ds); if (!m) return; dt = new Date(m[1] + "-" + m[2] + "-" + m[3] + "T" + m[4] + ":" + m[5] + ":" + m[6] + (m[7] ? "Z" : "+01:00")); }
      if (isNaN(dt)) return; const loc = dt.toLocaleString("sv-SE", { timeZone: "Africa/Algiers" }), key = ok[0];      /* مريض واحد لكل هاتف (يُدمج اختلاف كتابة الاسم) */
      const r = P.get(key) || { n: 0, last: "", name, phone: ok[0], v: [] }; r.n++; if (loc > r.last) { r.last = loc; r.name = name; } const note = String(d.DESCRIPTION || "").replace(/https?:\/\/\S+/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 3900); const vd = loc.slice(0, 10), vs = loc.slice(11, 16); if (!r.v.some(x => x.day === vd && x.slot === vs)) r.v.push({ day: vd, slot: vs, note }); P.set(key, r);
    });
    return { people: [...P.values()], bad, none };
  }
  async function importIcs(file) {
    S.busy = true; S.msg = "⏳ جارٍ قراءة الملف…"; draw();
    try {
      const buf = await file.arrayBuffer(), text = /\.zip$/i.test(file.name) || new Uint8Array(buf, 0, 2)[0] === 0x50 ? await unzipIcs(buf) : new TextDecoder().decode(buf), R = parseIcs(text);
      if (!R.people.length) throw new Error("لم أجد مواعيد بأسماء وأرقام هاتف صالحة في الملف");
      const have = new Set(); for (let off = 0; ; off += 1000) { const part = await call("ruqya_bookings?select=phone,name&order=id.asc&limit=1000&offset=" + off); part.forEach(x => have.add(x.phone)); if (part.length < 1000) break; }
      const t = today(), rows = R.people.filter(x => !have.has(x.phone)).map(x => { const day = x.last.slice(0, 10); return { day, slot: x.last.slice(11, 16), slots: 1, registered: true, first_time: false, name: x.name.slice(0, 120), phone: x.phone, kind: "single", persons: 1, sessions: Math.min(Math.max(x.n, 1), 8), session_price: 0, pack_price: 0, total: 0, terms: true, status: day >= t ? "confirmed" : "done", note: "مستورد من تقويم Google · " + x.n + " موعداً مسجّلاً" }; });
      let done = 0; for (let i = 0; i < rows.length; i += 200) { await call("ruqya_bookings", { method: "POST", headers: Object.assign(API.sb.headers(await API.sb.token()), { Prefer: "return=minimal" }), body: JSON.stringify(rows.slice(i, i + 200)) }); done += Math.min(200, rows.length - i); S.msg = "⏳ أُضيف " + done + " من " + rows.length + "…"; draw(); }
      S.msg = "✅ أُضيف " + rows.length + " عميل مسجَّل" + (R.people.length - rows.length ? " (وتخطّيتُ " + (R.people.length - rows.length) + " موجودين مسبقاً)" : "") + ". مواعيد بلا رقم هاتف: " + R.none + "، وبرقم غير صحيح (لم تُضَف): " + R.bad + ".";
      /* زيارات كل مريض (موعد التقويم = زيارة، ووصفه = ملاحظات المتابعة) */
      const idOf = new Map(); for (let off = 0; ; off += 1000) { const part = await call("ruqya_bookings?select=id,phone,name&order=id.asc&limit=1000&offset=" + off); part.forEach(x => { if (!idOf.has(x.phone)) idOf.set(x.phone, x.id); }); if (part.length < 1000) break; }
      const haveV = new Set(); for (let off = 0; ; off += 1000) { const part = await call("ruqya_visits?select=booking_id,day,slot&order=id.asc&limit=1000&offset=" + off); part.forEach(x => haveV.add(x.booking_id + "|" + x.day + "|" + (x.slot || ""))); if (part.length < 1000) break; }
      const vrows = []; R.people.forEach(x => { const id = idOf.get(x.phone); if (!id) return; x.v.sort((a, b) => (a.day + a.slot).localeCompare(b.day + b.slot)).forEach((v, i) => { if (!haveV.has(id + "|" + v.day + "|" + v.slot)) vrows.push({ booking_id: id, day: v.day, slot: v.slot, progress: i === 0 ? "new" : "", note: v.note, followup: "" }); }); });
      let vd = 0; for (let i = 0; i < vrows.length; i += 300) { await call("ruqya_visits", { method: "POST", headers: Object.assign(API.sb.headers(await API.sb.token()), { Prefer: "return=minimal" }), body: JSON.stringify(vrows.slice(i, i + 300)) }); vd += Math.min(300, vrows.length - i); S.msg = "⏳ أُضيفت " + vd + " من " + vrows.length + " زيارة…"; draw(); }
      S.msg += " · " + vrows.length + " زيارة مع ملاحظاتها.";
      await load();
    } catch (e) { S.msg = "❌ " + e.message; }
    S.busy = false; draw();
  }
  /* ── صفحة المريض: الاسم والمنطقة والزيارات (تاريخ، تطور الحالة، المتابعة) ── */
  const PROG = { "": "—", new: "زيارة أولى", better: "تحسّن", same: "مستقرة", worse: "تراجع", done: "انتهت الحالة" };
  const PCOL = { new: "#60a5fa", better: "#86efac", same: "#fde047", worse: "#fca5a5", done: "#c4b5fd" };
  /* دخول مباشر لصفحة المرضى (وضع المدير): يُنقل رمز الوصول فقط (بلا رمز التجديد كي لا تُبطَل جلسة اللوحة)؛ id = فتح ملف مريض بعينه */
  function openPt(id) {
    try { const ss = API.sb.session && API.sb.session(); if (ss && ss.access_token) localStorage.setItem("alyssum_pt_session", JSON.stringify({ access_token: ss.access_token, refresh_token: "", expires_at: ss.expires_at || (Date.now() + 36e5) })); } catch (_) { }
    window.open("/ruqya-patient/" + (id ? "?p=" + encodeURIComponent(id) : ""), "_blank", "noopener");
  }
  const pids = () => (S.pbk && S.pbk.length ? S.pbk : [S.pat]).map(x => encodeURIComponent(x.id)).join(",");
  async function openPatient(id) {
    const r = (S.found || []).concat(S.rows).find(x => String(x.id) === String(id)); if (!r) return;
    S.pat = r; S.visits = []; S.perr = ""; S.accts = []; S.link = ""; S.wa = ""; S.pbk = [r]; draw();
    /* ملف واحد لكل مريض (برقم الهاتف): تُجمع كل مواعيده وزياراته مهما تعدّد حجزه */
    try { S.pbk = await call("ruqya_bookings?select=id,day,slot,slots,sessions,kind,status,created_at&phone=eq." + encodeURIComponent(r.phone) + "&order=day.desc,slot.desc&limit=200"); if (!S.pbk.some(x => String(x.id) === String(r.id))) S.pbk.push(r); } catch (e) { S.pbk = [r]; }
    try { S.visits = await call("ruqya_visits?select=*&booking_id=in.(" + pids() + ")&order=day.desc,slot.desc&limit=500"); S.accts = await call("ruqya_portal_accounts?select=user_id,provider,linked_at&booking_id=in.(" + pids() + ")"); } catch (e) { S.perr = e.message; } draw();
  }
  function patientHtml() {
    const r = S.pat, vs = S.visits, first = vs.length ? vs[vs.length - 1].day : r.day, last = vs.length ? vs[0].day : r.day;
    const wa = "https://wa.me/213" + String(r.whatsapp || r.phone).replace(/^0/, "");
    const opts = k => Object.keys(PROG).map(x => '<option value="' + x + '"' + (x === k ? " selected" : "") + ">" + PROG[x] + "</option>").join("");
    const card = v => '<div class="card" style="padding:12px;margin:10px 0;border-inline-start:4px solid ' + (PCOL[v.progress] || "#ffffff44") + '" data-vid="' + v.id + '"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><b>' + esc(dayName(v.day)) + (v.slot ? " · " + esc(v.slot) : "") + '</b><span style="flex:1"></span><select data-vf="progress">' + opts(v.progress) + '</select></div>' +
      '<label style="display:block;margin-top:8px;font-weight:700">تطور الحالة / ملاحظات الزيارة</label><textarea data-vf="note" rows="3" style="width:100%">' + esc(v.note) + '</textarea>' +
      '<label style="display:block;margin-top:8px;font-weight:700">المتابعة (التوصيات والموعد القادم)</label><textarea data-vf="followup" rows="2" style="width:100%">' + esc(v.followup) + '</textarea>' +
      '<label style="display:flex;gap:8px;align-items:center;margin-top:8px;font-weight:700"><input type="checkbox" data-vf="shared"' + (v.shared ? " checked" : "") + '> إظهار هذه الزيارة للمريض في بوابته</label>' +
      '<div style="display:flex;gap:8px;margin-top:8px"><button class="btn" data-rq="vsave" data-id="' + v.id + '">حفظ</button><button class="btn warn" data-rq="vdel" data-id="' + v.id + '">حذف الزيارة</button></div></div>';
    return '<div class="card" style="padding:16px"><button class="btn gray" data-rq="pback">← رجوع للمواعيد</button> <button class="btn" data-rq="mannew" data-id="' + r.id + '">حجز موعد آخر لهذا المريض</button> <button class="btn gray" data-rq="ptfile" data-id="' + r.id + '">فتح ملفه في صفحة المرضى</button>' +
      '<h2 style="margin:12px 0 4px">ملف المريض</h2>' + (S.perr ? '<div class="warn" style="margin:8px 0">' + esc(S.perr) + '</div>' : "") + (S.msg ? '<div class="hint">' + esc(S.msg) + '</div>' : "") +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:10px 0"><div><label style="font-weight:700">الاسم</label><input id="rq-pn" value="' + esc(r.name) + '"></div><div><label style="font-weight:700">المنطقة</label><input id="rq-pr" value="' + esc(r.commune || "") + '" placeholder="البلدية / الولاية"></div><div><label style="font-weight:700">الهاتف</label><div dir="ltr" style="padding:8px 0"><b>' + esc(r.phone) + '</b> · <a target="_blank" rel="noopener" href="' + wa + '">واتساب' + (r.whatsapp && r.whatsapp !== r.phone ? ' ' + esc(r.whatsapp) : '') + '</a></div></div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="btn" data-rq="psave">حفظ بيانات المريض</button><span class="hint">أول زيارة: ' + esc(first) + ' · آخر زيارة: ' + esc(last) + ' · عدد الزيارات: ' + vs.length + '</span></div>' +
      '<h3 style="margin:18px 0 6px">📅 مواعيد المريض (' + (S.pbk || []).length + ')</h3><div class="card" style="padding:10px">' + ((S.pbk || []).map(b => '<div style="display:flex;gap:10px;flex-wrap:wrap;padding:5px 0;border-bottom:1px dashed #ffffff22"><b>' + esc(dayName(b.day)) + (b.slot ? " · " + esc(b.slot) : "") + '</b><span>' + (b.sessions || 1) + ' جلسة</span><span class="hint">' + esc(ST[b.status] || b.status || "") + '</span><span style="flex:1"></span>' + (b.status === "pending" || b.status === "confirmed" ? '<button class="btn warn" data-rq="st" data-id="' + b.id + '" data-v="cancelled" style="min-height:34px;padding:4px 12px;font-size:.86rem">إلغاء الموعد</button>' : "") + '</div>').join("") || '<div class="hint">لا مواعيد.</div>') + '</div>' +
      (function () {
        const n = S.accts.length, shared = vs.filter(x => x.shared).length;
        return '<h3 style="margin:18px 0 6px">🔐 بوابة المريض</h3><div class="card" style="padding:12px"><div class="hint">' + (n ? "✅ المريض مربوط بحساب (" + n + ") — يطّلع على الزيارات المشارَكة فقط (" + shared + " من " + vs.length + ")." : "المريض لم يربط حسابه بعد. أرسل له رابط التأكيد على واتساب: يفتحه، يسجّل الدخول بـ Google أو Apple أو البريد، فيُربط حسابه بملفه.") + '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn" data-rq="pinv">📲 إرسال رابط التأكيد بواتساب</button><button class="btn gray" data-rq="pshare">إظهار كل الزيارات للمريض</button>' + (n ? '<button class="btn warn" data-rq="punl">فصل الحساب</button>' : "") + '</div>' +
          (S.link ? '<div class="hint" style="margin-top:8px">الرابط (صالح 14 يوماً، يُستعمل مرة واحدة): <input readonly dir="ltr" value="' + esc(S.link) + '" style="width:100%" onclick="this.select()"> <a class="btn" target="_blank" rel="noopener" href="' + esc(S.wa) + '" style="display:inline-block;margin-top:6px">فتح واتساب لإرسال الرابط</a></div><div class="hint" style="margin-top:8px">رمز التحقق (يُرسَل في رسالة منفصلة، 5 محاولات خاطئة تُبطل الرابط): <b dir="ltr" style="font-size:1.2rem;letter-spacing:.2em">' + esc(S.pin || "") + '</b> <a class="btn" target="_blank" rel="noopener" href="' + esc(S.wa2 || "") + '" style="display:inline-block;margin-top:6px">إرسال الرمز في رسالة منفصلة</a></div>' : "") + '</div>';
      })() +
      (function () {
        const W = wOf(S.pat.phone), ban = W.length >= WMAX;
        return '<div style="margin:14px 0 0">' + (isBlocked(S.pat.phone) ? '<span class="warn" style="padding:6px 10px">🚫 هذا الرقم محظور من الحجز</span> <button class="btn gray" data-rq="unblock" data-ph="' + esc(S.pat.phone) + '">رفع الحظر</button>' : '<button class="btn warn" data-rq="block" data-ph="' + esc(S.pat.phone) + '">🚫 حظر الرقم من الحجز</button>') + '</div><h3 style="margin:18px 0 6px">⚠️ الإنذارات (' + W.length + ' / ' + WMAX + ')</h3><div class="card" style="padding:12px">' + (ban ? '<div class="warn" style="margin-bottom:8px">🚫 محظور من حجز المواعيد (3 إنذارات).</div>' : '') +
          '<div class="hint">الغياب دون إخطار قبل 24 ساعة يُسجَّل إنذاراً (زر «غاب بلا إخطار» في المواعيد). بعد ' + WMAX + ' إنذارات يُحظر الرقم من الحجز.</div>' +
          W.map(w => '<div style="display:flex;gap:8px;align-items:center;margin-top:6px"><span>' + esc(w.day ? dayName(w.day) : String(w.created_at).slice(0, 10)) + ' — ' + esc(w.note || "") + '</span><span style="flex:1"></span><button class="btn gray" data-rq="wdel" data-id="' + w.id + '">حذف</button></div>').join("") +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><input type="date" id="rq-wd" value="' + today() + '"><input id="rq-wn" placeholder="ملاحظة (اختياري)" style="flex:1;min-width:160px"><button class="btn" data-rq="wadd">＋ إنذار يدوي</button>' + (W.length ? '<button class="btn warn" data-rq="wclr">تصفير الإنذارات ورفع الحظر</button>' : "") + '</div></div>';
      })() +
      '<h3 style="margin:18px 0 6px">＋ زيارة جديدة</h3><div class="card" style="padding:12px"><div style="display:flex;gap:8px;flex-wrap:wrap"><input type="date" id="rq-vd" value="' + today() + '"><input type="time" id="rq-vt" value="10:00"><select id="rq-vp">' + opts("") + '</select></div>' +
      '<textarea id="rq-vn" rows="3" style="width:100%;margin-top:8px" placeholder="تطور الحالة في هذه الزيارة…"></textarea><textarea id="rq-vf" rows="2" style="width:100%;margin-top:8px" placeholder="المتابعة: التوصيات والموعد القادم…"></textarea><label style="display:flex;gap:8px;align-items:center;margin-top:8px;font-weight:700"><input type="checkbox" id="rq-vs" checked> إظهارها للمريض في بوابته</label><button class="btn" data-rq="vadd" style="margin-top:8px">إضافة الزيارة</button></div>' +
      '<h3 style="margin:18px 0 6px">سجل الزيارات (' + vs.length + ')</h3>' + (vs.length ? vs.map(card).join("") : '<div class="hint">لا زيارات مسجّلة بعد.</div>') + '</div>';
  }
  /* حجز موعد يدوي من الإدارة: لمريض جديد أو مسجَّل (يُعرف بالهاتف)، بلا قيود صفحة الزوار (مع تحذير إن امتلأت الفترة) */
  const SLOTS = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30"];
  const normPh = v => { let d = String(v || "").replace(/[^0-9]/g, ""); if (/^00213/.test(d)) d = "0" + d.slice(5); else if (/^213/.test(d) && d.length >= 12) d = "0" + d.slice(3); else if (d.length === 9 && /^[567]/.test(d)) d = "0" + d; return d; };
  function manHtml() {
    const sats = nextSaturdays(12), D = S.man || {};
    return '<div class="card" style="padding:16px"><button class="btn gray" data-rq="manback">← رجوع</button><h2 style="margin:12px 0 4px">حجز موعد يدوي</h2>' + (S.err ? '<div class="warn" style="margin:8px 0">' + esc(S.err) + '</div>' : "") +
      '<div class="hint">يُسجَّل الحجز مؤكَّداً مباشرة باسم المريض ورقمه، ويظهر في الجدول وفي ملفه، ويُحتسب في سقف الفترة.</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:12px 0">' +
      '<div><label style="font-weight:700">رقم الهاتف</label><input id="mn-phone" type="tel" dir="ltr" inputmode="tel" placeholder="05XXXXXXXX" value="' + esc(D.phone || "") + '"></div>' +
      '<div><label style="font-weight:700">الاسم الكامل</label><input id="mn-name" value="' + esc(D.name || "") + '"></div>' +
      '<div><label style="font-weight:700">البلدية / الولاية (اختياري)</label><input id="mn-com" value="' + esc(D.commune || "") + '"></div></div>' +
      '<div id="mn-known" class="hint" style="margin:-4px 0 8px">' + esc(D.known || "") + '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:12px 0">' +
      '<div><label style="font-weight:700">اليوم</label><input type="date" id="mn-day" value="' + esc(D.day || sats[0] || "") + '"></div>' +
      '<div><label style="font-weight:700">الساعة</label><select id="mn-slot">' + SLOTS.map(t => '<option' + (t === D.slot ? " selected" : "") + '>' + t + '</option>').join("") + '</select></div>' +
      '<div><label style="font-weight:700">نوع الجلسة</label><select id="mn-kind">' + Object.keys(KIND).map(k => '<option value="' + k + '"' + (k === (D.kind || "single") ? " selected" : "") + '>' + esc(KIND[k]) + '</option>').join("") + '</select></div>' +
      '<div><label style="font-weight:700">عدد الأفراد (للأبناء/العائلة)</label><input type="number" id="mn-per" min="1" max="10" value="' + (D.per || 1) + '"></div>' +
      '<div><label style="font-weight:700">عدد الجلسات</label><input type="number" id="mn-n" min="1" max="8" value="' + (D.n || 1) + '"></div>' +
      '<div><label style="font-weight:700">الحالة</label><select id="mn-st"><option value="confirmed">مؤكَّد</option><option value="pending">بانتظار التأكيد</option></select></div></div>' +
      '<div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-rq="mansave">حفظ الحجز</button></div></div>';
  }
  function manKeep() { const g = id => ($(id) || {}).value || ""; S.man = { phone: g("mn-phone"), name: g("mn-name"), commune: g("mn-com"), day: g("mn-day"), slot: g("mn-slot"), kind: g("mn-kind"), per: g("mn-per"), n: g("mn-n") }; }
  /* المتابعة: صفحة برابط خاص لكل طلب باقة الأدوية الأربعة أو الباقة الكاملة. تُنشأ بمزامنة قراءة فقط من الطلبات عند فتح الخانة،
     ولا حساب للمريض: رابطه الخاص هو بابه. الشيخ يفتح كل صفحة وحدها ويرد ويصادق من الصفحة نفسها (وضع الشيخ بجلسة اللوحة). */
  const FU_PACK = { pack4: "باقة الأدوية الأربعة", pack13: "الباقة الكاملة" };
  const fuUrl = t => location.origin + "/ruqya-followup/?c=" + encodeURIComponent(t);
  /* إعدادات نصوص صفحات المتابعة (تسري على كل المرضى): تُحفظ في ruqya_fu_texts؛ قائمة المفاتيح مطابقة لـTX في ruqya-followup/index.html ويحرسها test-ruqya-fu-admin.js */
  const FU_TX = [["page_title","عنوان الصفحة","متابعة الحالة"],["page_sub","وصف تحت العنوان","برنامجك العلاجي اليومي من صلاة الفجر إلى قيام الليل، مرحلة بعد مرحلة."],["login_hint","عبارة صندوق الدخول","سجّل الدخول لمتابعة برنامجك"],["az_title","عنوان قسم الأذكار","الأذكار والأدعية"],["unlinked_title","عنوان «الرابط غير صالح»","الرابط غير صالح"],["unlinked_body","شرح «الرابط غير صالح»","هذا الرابط غير صحيح أو لم يعد فعّالاً. اطلب من العيادة رابط متابعتك الخاص عبر واتساب."],["btn_done","زر «تمّت»","تمّت"],["btn_post","زر «مؤجّلة»","مؤجّلة"],["btn_miss","زر «لم أنجزها»","لم أنجزها"],["cm_new","زر التعليق (لا تعليقات)","اترك تعليقاً"],["cm_ph","نص خانة التعليق","اكتب تعليقاً أو سؤالاً للشيخ"],["extras_title","عنوان المستحبات","للاستفادة أكثر من البرنامج (يُستحب)"],["extras_sub","شرح المستحبات","اختيارية، ولا تدخل في الدرجة."],["packs_title","عنوان طريقة استعمال الباقات","طريقة استعمال باقتي «تشويه الجمال» و«الجن العاشق»"],["forbid_title","عنوان الممنوعات","يُمنع"],["submit","زر إنهاء اليوم","إنهاء اليوم وإرساله إلى الشيخ"],["resubmit","زر إعادة الإرسال","إعادة إرسال اليوم إلى الشيخ"],["submitted_msg","رسالة «أُرسل إلى الشيخ»","أُرسل هذا اليوم إلى الشيخ وبانتظار المصادقة."],["approved_title","عبارة مصادقة الشيخ","صادق الشيخ على هذا اليوم"],["hist_title","عنوان الأيام السابقة","الأيام السابقة"],["shop_title","عنوان المتجر","متجر الرقية الشرعية"],["shop_sub","وصف المتجر","منتجات مرقية بإشراف الشيخ. أضف ما تريد إلى السلة وأكمل طلبك دون مغادرة الصفحة، أو اطلب عبر واتساب."],["shop_note","ملاحظة أسفل المتجر","رسم التوصيل تقديري بحسب ولايتك وبلديتك، ويؤكّد الشيخ أو فريقه الطلب هاتفياً قبل الشحن."],["shop_ck_title","عنوان نافذة إتمام الطلب","إتمام الطلب"],["shop_ok","رسالة نجاح الطلب","تم استلام طلبك. سنتصل بك هاتفياً لتأكيده وتحديد رسم التوصيل النهائي."],["shop_wa","رقم واتساب الطلبات (أرقام مع رمز الدولة، مثل 213541138189)؛ فارغ = رقم المتجر",""],["day_today","زر «اليوم»","اليوم"],["day_yesterday","زر «أمس»","أمس"],["prog_day","رقم اليوم من البرنامج ({n} = الرقم)","اليوم {n} من برنامجك"],["progress","شريط التقدم ({a} المنجَز، {b} الكل)","أنجزتَ {a} من {b} مراحل"],["kpi_logged","عنوان «سُجّلت»","سُجّلت"],["kpi_points","عنوان «مجموع النقاط»","مجموع النقاط"],["kpi_score","عنوان «درجة اليوم»","درجة اليوم"],["readonly_msg","رسالة «للاطلاع فقط»","هذا اليوم للاطلاع فقط."],["resubmit_hint","تتمة رسالة الإرسال (للتعديل)","يمكنك التعديل وإعادة الإرسال."],["time_window","عبارة «الوقت المناسب»","الوقت المناسب"],["opens_from","مرحلة لم تُفتح بعد ({n} = رقم اليوم)","تُفتح هذه المرحلة من اليوم {n} من برنامجك."],["locked_msg","مرحلة مقفلة","تُفتح بعد حسم المرحلة السابقة."],["btn_update","زر «تحديث الحالة»","تحديث الحالة"],["vid_default","اسم زر الرقية (بلا عنوان)","استمع"],["vid_opt","وسم الرقية الاختيارية","(حسب الحالة)"],["hour_done","عبارة ساعة الإنجاز","الساعة التي أنجزتها فيها"],["hour_post","عبارة ساعة التأجيل","الساعة التي ستنجزها فيها"],["btn_save","زر «حفظ»","حفظ"],["btn_cancel","زر «إلغاء»","إلغاء"],["cm_title","عنوان التعليقات","التعليقات"],["cm_none","عبارة «لا تعليقات»","لا تعليقات بعد."],["cm_send","زر «إرسال» التعليق","إرسال"],["hist_score","«الدرجة» في الأيام السابقة","الدرجة"],["hist_wait","«بانتظار المصادقة»","بانتظار المصادقة"],["hist_draft","«غير مرسَل»","غير مرسَل"]];
  async function fuTxLoad() { try { const j = await call("rpc/ruqya_fu_texts", { method: "POST", body: "{}" }); S.fuTx = j && typeof j === "object" ? j : {}; } catch (_) { S.fuTx = S.fuTx || {}; } }
  async function fuRest(path, method, body) {
    const t = await API.sb.token(); if (!t) throw new Error("انتهت الجلسة، أعد تسجيل الدخول");
    const r = await fetch(API.sb.url("/rest/v1/" + path), { method, headers: Object.assign(API.sb.headers(t), { Prefer: method === "POST" ? "resolution=merge-duplicates,return=minimal" : "return=minimal" }), body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) { const j = await r.json().catch(() => null); throw new Error((j && (j.message || j.hint)) || ("تعذّر الاتصال (" + r.status + ")")); }
  }
  /* ====== محرّر صفحة المريض: نسخة مماثلة لما يراه المريض، كل نصوصها وعناوينها قابلة للتعديل، وأقسامها وعناصرها قابلة لإعادة الترتيب ======
     النصوص العامة → ruqya_fu_texts (+ مفتاح sec_order لترتيب الأقسام)؛ المراحل/المستحبات/الإرشادات → جداولها ruqya_fu_stages/extras/guides (عناوين ونصوص وترتيب فقط؛ الفيديو والأوزان من «تحرير الصفحة» في وضع الشيخ). */
  const FU_L = {}; FU_TX.forEach(x => { FU_L[x[0]] = x; });
  const FU_SEC = ["head", "day", "stages", "extras", "submit", "guides", "history", "shop"];
  const FU_SECN = { head: "رأس الصفحة: العنوان والوصف", day: "بطاقة اليوم والتقدّم", stages: "مراحل البرنامج", extras: "المستحبات", submit: "زر إنهاء اليوم", guides: "طريقة الاستعمال والممنوعات", history: "الأيام السابقة", shop: "المتجر" };
  const FU_TBL = { stages: ["ruqya_fu_stages", "key,pos,grp,title,body", 120, 4000], extras: ["ruqya_fu_extras", "key,pos,title,body", 120, 1000], guides: ["ruqya_fu_guides", "key,pos,kind,title,body", 120, 2000] };
  const fuDefOrd = () => FU_SEC.slice();
  function fuOrdOf(tx) { const o = String((tx || {}).sec_order || "").split(",").map(x => x.trim()).filter((x, i, a) => FU_SEC.indexOf(x) > -1 && a.indexOf(x) === i); FU_SEC.forEach(x => { if (o.indexOf(x) < 0) o.push(x); }); return o; }
  async function fuGet(path) {
    const t = await API.sb.token(); if (!t) throw new Error("انتهت الجلسة، أعد تسجيل الدخول");
    const r = await fetch(API.sb.url("/rest/v1/" + path), { headers: API.sb.headers(t) }), j = await r.json().catch(() => null);
    if (!r.ok) throw new Error((j && (j.message || j.hint)) || ("تعذّر الاتصال (" + r.status + ")")); return j;
  }
  /* نسخة العمل: tx = النص الفعلي لكل مفتاح (المعدَّل أو الافتراضي)، ord = ترتيب الأقسام، rows = صفوف الجداول (مع نسخة أصلية للمقارنة) */
  function fuEdInit(rows) {
    const ov = S.fuTx || {}, tx = {}; FU_TX.forEach(x => { tx[x[0]] = (typeof ov[x[0]] === "string" && ov[x[0]].trim() !== "") ? ov[x[0]] : x[2]; });
    const E = { tx, ord: fuOrdOf(ov), rows: {}, orig: {} };
    Object.keys(FU_TBL).forEach(t => { const l = (rows && rows[t]) || (S.fuEd && S.fuEd.rows[t]) || []; E.rows[t] = l.map(r => Object.assign({}, r)); E.orig[t] = l.map(r => Object.assign({}, r)); });
    S.fuEd = E;
  }
  async function fuEdLoad() {
    const rows = {};
    try { for (const t of Object.keys(FU_TBL)) rows[t] = await fuGet(FU_TBL[t][0] + "?select=" + FU_TBL[t][1] + "&order=pos.asc"); S.fuEdErr = ""; }
    catch (e) { S.fuEdErr = e.message; }
    fuEdInit(rows);
  }
  /* قراءة ما كُتب في الخانات إلى نسخة العمل قبل أي إعادة رسم (فلا يضيع ما لم يُحفظ) */
  function fuEdRead() {
    const E = S.fuEd; if (!E || !$("fu-ed")) return;
    document.querySelectorAll("#fu-ed [data-futx]").forEach(el => { E.tx[el.getAttribute("data-futx")] = el.value; });
    document.querySelectorAll("#fu-ed [data-fudb]").forEach(el => { const p = el.getAttribute("data-fudb").split("|"), r = (E.rows[p[0]] || []).find(x => x.key === p[1]); if (r) r[p[2]] = el.value; });
  }
  const fuTa = (k, rows) => { const x = FU_L[k]; return '<label class="fe-f"><small>' + esc(x[1]) + '</small><textarea data-futx="' + esc(k) + '" rows="' + (rows || (x[2].length > 60 ? 3 : 1)) + '" maxlength="2000" placeholder="' + esc(x[2]) + '">' + esc(S.fuEd.tx[k]) + '</textarea></label>'; };
  const fuGrid = ks => '<div class="fe-g">' + ks.map(k => fuTa(k)).join("") + '</div>';
  const fuMv = (kind, id, sec) => '<span class="fe-mv"><button type="button" data-rq="' + kind + '" data-s="' + esc(id) + '" data-d="-1" aria-label="أعلى">▲</button><button type="button" data-rq="' + kind + '" data-s="' + esc(id) + '" data-d="1" aria-label="أسفل">▼</button></span>';
  function fuItems(t, filter, fields) {
    const l = S.fuEd.rows[t].filter(filter || (() => true));
    return l.map(r => '<div class="fe-it"><div class="fe-ith">' + fuMv("fuit", t + "|" + r.key) + (r.grp !== undefined && fields.indexOf("grp") > -1 ? '<input data-fudb="' + t + "|" + esc(r.key) + '|grp" value="' + esc(r.grp) + '" maxlength="60" placeholder="الفترة (مثل: بعد الفجر)" class="fe-grp">' : "") + '</div>' +
      fields.filter(f => f !== "grp").map(f => f === "title" ? '<input data-fudb="' + t + "|" + esc(r.key) + '|title" value="' + esc(r.title) + '" maxlength="120" class="fe-tt">' : '<textarea data-fudb="' + t + "|" + esc(r.key) + '|body" rows="2" maxlength="' + FU_TBL[t][3] + '" placeholder="الوصف">' + esc(r.body || "") + '</textarea>').join("") + '</div>').join("") || '<div class="hint">لا عناصر.</div>';
  }
  function fuSecBody(sec) {
    if (sec === "head") return fuGrid(["page_title", "page_sub"]);
    if (sec === "day") return fuGrid(["day_today", "day_yesterday", "prog_day", "progress", "kpi_logged", "kpi_points", "kpi_score", "readonly_msg", "submitted_msg", "resubmit_hint", "approved_title"]);
    if (sec === "stages") return '<h4 class="fe-h4">المراحل (العنوان والوصف والفترة وترتيبها)</h4>' + fuItems("stages", null, ["grp", "title", "body"]) + '<h4 class="fe-h4">نصوص داخل كل مرحلة</h4>' + fuGrid(["time_window", "opens_from", "locked_msg", "btn_done", "btn_post", "btn_miss", "btn_update", "hour_done", "hour_post", "btn_save", "btn_cancel", "vid_default", "vid_opt", "cm_new", "cm_ph", "cm_title", "cm_none", "cm_send"]);
    if (sec === "extras") return fuGrid(["extras_title", "extras_sub"]) + fuItems("extras", null, ["title", "body"]);
    if (sec === "submit") return fuGrid(["submit", "resubmit"]);
    if (sec === "guides") return fuTa("packs_title") + fuItems("guides", r => r.kind === "pack", ["title", "body"]) + fuTa("forbid_title") + fuItems("guides", r => r.kind === "forbid", ["title"]) + '<h4 class="fe-h4">عبارة الختام</h4>' + fuItems("guides", r => r.kind === "closing", ["title"]);
    if (sec === "history") return fuGrid(["hist_title", "hist_score", "hist_wait", "hist_draft"]);
    if (sec === "shop") return fuGrid(["shop_title", "shop_sub", "shop_note", "shop_ck_title", "shop_ok", "shop_wa"]);
    return "";
  }
  function fuSetHtml() {
    if (!S.fuEd) fuEdInit(null);
    const E = S.fuEd, css = '<style>#fu-ed .fe-sec{border:1.5px dashed rgba(127,127,127,.55);border-radius:14px;padding:10px 12px;margin:10px 0}#fu-ed .fe-sh{display:flex;align-items:center;gap:8px;margin-bottom:6px}#fu-ed .fe-sh b{flex:1}#fu-ed .fe-mv{display:inline-flex;gap:4px}#fu-ed .fe-mv button{border:1px solid rgba(127,127,127,.6);background:transparent;color:inherit;border-radius:8px;width:30px;height:28px;cursor:pointer;font:inherit;line-height:1;padding:0}#fu-ed .fe-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px}#fu-ed .fe-f{display:block}#fu-ed .fe-f small{display:block;opacity:.7;font-size:.74rem;margin-bottom:2px}#fu-ed textarea,#fu-ed input{width:100%;box-sizing:border-box}#fu-ed .fe-it{border:1px solid rgba(127,127,127,.35);border-radius:10px;padding:8px;margin:8px 0}#fu-ed .fe-ith{display:flex;gap:8px;align-items:center;margin-bottom:6px}#fu-ed .fe-grp{flex:1}#fu-ed .fe-tt{font-weight:800;margin-bottom:6px}#fu-ed .fe-h4{margin:12px 0 4px;font-size:.9rem;opacity:.85}#fu-ed .fe-fix{opacity:.9}</style>';
    return css + '<details class="card" style="padding:12px 14px;margin:0 0 12px"' + (S.fuSetOpen ? " open" : "") + ' id="fu-set"><summary style="cursor:pointer;font-weight:800">✏️ محرّر صفحة المريض <span class="hint" style="font-weight:600">(النصوص والعناوين والترتيب، تسري على صفحات كل المرضى)</span></summary>' +
      '<div class="hint" style="margin:8px 0">هذه نسخة مماثلة لصفحة المريض: عدّل أي نص أو عنوان مباشرة، وغيّر ترتيب الأقسام والعناصر بالسهمين ▲ ▼، ثم «حفظ». الخانة الفارغة تعيد النص الافتراضي. الفيديوهات والأوزان وإضافة مراحل جديدة من «تحرير الصفحة» في وضع الشيخ.</div>' +
      (S.fuEdErr ? '<div class="warn" style="margin:6px 0">' + esc(S.fuEdErr) + '</div>' : "") +
      '<div id="fu-ed">' + E.ord.map(sec => '<div class="fe-sec" data-sec="' + sec + '"><div class="fe-sh"><b>' + esc(FU_SECN[sec]) + '</b>' + fuMv("fusec", sec) + '</div>' + fuSecBody(sec) + '</div>').join("") +
      '<div class="fe-sec fe-fix"><div class="fe-sh"><b>أقسام ثابتة (لا تتحرك)</b></div><div class="hint" style="margin:0 0 6px">قسم الأذكار يبقى أعلى الصفحة دائماً، والحالات الخاصة تظهر عند الحاجة.</div>' + fuGrid(["az_title", "login_hint", "unlinked_title", "unlinked_body"]) + '</div></div>' +
      '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-rq="futxsave">حفظ</button><button class="btn gray" data-rq="futxreset">استعادة النصوص والترتيب الافتراضية</button></div>' + (S.fuSetMsg ? '<div class="hint" style="margin-top:8px">' + esc(S.fuSetMsg) + '</div>' : "") + '</details>';
  }
  function fuMove(arr, i, d) { const j = i + d; if (j < 0 || j >= arr.length) return false; const x = arr[i]; arr[i] = arr[j]; arr[j] = x; return true; }
  function fuMoveSec(sec, d) { fuEdRead(); const o = S.fuEd.ord; fuMove(o, o.indexOf(sec), d); draw(); }
  function fuMoveItem(id, d) {
    fuEdRead(); const p = id.split("|"), t = p[0], k = p[1], all = S.fuEd.rows[t], me = all.find(r => r.key === k); if (!me) return;
    // الحركة داخل مجموعة العنصر نفسه (مثل: الباقات وحدها، الممنوعات وحدها)، وتبقى بقية العناصر في أماكنها
    const grp = all.filter(r => r.kind === me.kind), gi = grp.indexOf(me), j = gi + d; if (j < 0 || j >= grp.length) return;
    const other = grp[j], ia = all.indexOf(me), ib = all.indexOf(other); all[ia] = other; all[ib] = me; draw();
  }
  async function fuEdSave(reset) {
    S.fuSetMsg = ""; S.fuSetOpen = true;
    try {
      if (!reset) fuEdRead(); const E = S.fuEd, up = [], del = [];
      FU_TX.forEach(x => { const v = reset ? "" : String(E.tx[x[0]] == null ? "" : E.tx[x[0]]).trim(); if (v === "" || v === x[2]) del.push(x[0]); else up.push({ key: x[0], value: v.slice(0, 2000) }); });
      const ord = reset ? fuDefOrd() : E.ord; if (ord.join(",") === fuDefOrd().join(",")) del.push("sec_order"); else up.push({ key: "sec_order", value: ord.join(",") });
      // تحقق أطوال الجداول قبل أي كتابة
      if (!reset) Object.keys(FU_TBL).forEach(t => E.rows[t].forEach(r => { if (String(r.title || "").trim().length < (t === "guides" ? 1 : 2) || String(r.title).length > FU_TBL[t][2]) throw new Error("عنوان فارغ أو أطول من " + FU_TBL[t][2] + " حرفاً"); if (String(r.body || "").length > FU_TBL[t][3]) throw new Error("نص أطول من " + FU_TBL[t][3] + " حرفاً"); }));
      if (up.length) await fuRest("ruqya_fu_texts?on_conflict=key", "POST", up);
      if (del.length) await fuRest("ruqya_fu_texts?key=in.(" + del.map(encodeURIComponent).join(",") + ")", "DELETE");
      if (!reset) {
        for (const t of Object.keys(FU_TBL)) {
          const cur = E.rows[t], org = E.orig[t];
          // 1) تعديل النصوص لما تغيّر فقط
          for (const r of cur) { const o = org.find(x => x.key === r.key); if (!o) continue; const ch = {}; ["grp", "title", "body"].forEach(f => { if (r[f] !== undefined && r[f] !== o[f]) ch[f] = String(r[f]).trim(); }); if (Object.keys(ch).length) await fuRest(FU_TBL[t][0] + "?key=eq." + encodeURIComponent(r.key), "PATCH", ch); }
          // 2) إعادة الترتيب: كل مجموعة تحتفظ بمجموعة مواضعها الأصلية وتوزّعها بالترتيب الجديد (مرحلتان لتفادي تعارض pos الفريد)
          const kinds = t === "guides" ? ["pack", "forbid", "closing"] : [null], moves = [];
          kinds.forEach(kd => { const a = org.filter(r => kd == null || r.kind === kd), b = cur.filter(r => kd == null || r.kind === kd), pos = a.map(r => r.pos).sort((x, y) => x - y); b.forEach((r, i) => { const o = org.find(x => x.key === r.key); if (o && o.pos !== pos[i]) moves.push({ key: r.key, pos: pos[i] }); }); });
          if (moves.length) {
            const mx = Math.max.apply(null, org.map(r => r.pos)); if (mx > 90 - moves.length) throw new Error("مواضع العناصر مرتفعة، تعذّر تغيير الترتيب هنا");
            for (let i = 0; i < moves.length; i++) await fuRest(FU_TBL[t][0] + "?key=eq." + encodeURIComponent(moves[i].key), "PATCH", { pos: 90 + i });
            for (const m of moves) await fuRest(FU_TBL[t][0] + "?key=eq." + encodeURIComponent(m.key), "PATCH", { pos: m.pos });
          }
        }
      }
      await fuTxLoad(); await fuEdLoad(); S.fuSetMsg = reset ? "✅ استُعيدت النصوص والترتيب الافتراضية في كل الصفحات." : "✅ حُفظ، وتسري الآن على كل صفحات المرضى.";
    } catch (e) { S.fuSetMsg = "❌ " + e.message; }
    draw();
  }
  document.addEventListener("toggle", e => { if (e.target && e.target.id === "fu-set") S.fuSetOpen = e.target.open; }, true);
  async function fuLoad() {
    S.fuErr = "";
    try { await call("rpc/ruqya_fu_sync", { method: "POST", body: "{}" }); S.fu = await call("rpc/ruqya_fu_admin_cases", { method: "POST", body: "{}" }); }
    catch (e) { S.fuErr = e.message; S.fu = S.fu || []; }
    await fuTxLoad(); await fuEdLoad();
  }
  /* إنشاء صفحة متابعة يدوياً: اسم المريض (+ هاتف اختياري) والباقة، ثم «حفظ ونشر» فتصبح قابلة للعرض برابطها فوراً */
  function fuFormHtml() {
    if (!S.fuForm) return '<div style="margin:0 0 12px"><button class="btn" data-rq="funew">＋ صفحة متابعة جديدة</button></div>';
    return '<div class="card" style="padding:14px;margin:0 0 12px"><h3 style="margin:0 0 8px">صفحة متابعة جديدة</h3>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">' +
      '<div><label style="font-weight:700">اسم المريض</label><input id="fu-name" maxlength="120" placeholder="الاسم الكامل"></div>' +
      '<div><label style="font-weight:700">الهاتف (اختياري)</label><input id="fu-phone" type="tel" dir="ltr" inputmode="tel" maxlength="20" placeholder="05XXXXXXXX"></div>' +
      '<div><label style="font-weight:700">الباقة</label><select id="fu-pack"><option value="pack13">الباقة الكاملة</option><option value="pack4">باقة الأدوية الأربعة</option></select></div></div>' +
      '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-rq="fusave">حفظ ونشر</button><button class="btn gray" data-rq="fucancel">إلغاء</button></div></div>';
  }
  async function fuCreate() {
    const g = id => ($(id) || {}).value || "", name = g("fu-name").trim();
    if (!name) { S.fuErr = "اكتب اسم المريض أولاً."; draw(); return; }
    try {
      const r = await call("rpc/ruqya_fu_create_case", { method: "POST", body: JSON.stringify({ p_name: name, p_phone: g("fu-phone").trim(), p_pack: g("fu-pack") || "pack13" }) });
      S.fuForm = false; S.fuNewTok = r && r.token; S.fuErr = ""; await fuLoad(); draw();
    } catch (e) { S.fuErr = e.message === "bad_name" ? "الاسم غير صالح." : e.message; draw(); }
  }
  function fuHtml() {
    const L = S.fu || [];
    let h = fuFormHtml() + '<div class="hint" style="margin:0 0 10px">لكل طلب «باقة الأدوية الأربعة» أو «الباقة الكاملة» صفحة متابعة تُنشأ تلقائياً باسم صاحب الطلب، ولها رابط خاص: انسخه وأرسله إليه بالطريقة التي تفضّلها (مسنجر أو غيره) فيتفاعل دون تسجيل. افتح كل صفحة وحدها لتردّ على ملاحظاته وتصادق على يومه.</div>';
    if (S.fuErr) h += '<div class="warn" style="margin:8px 0">' + esc(S.fuErr) + '</div>';
    if (!L.length) return h + '<div class="hint">لا توجد صفحات متابعة بعد. تظهر هنا عند وصول طلب يحوي إحدى الباقتين.</div>';
    L.forEach(c => {
      const url = fuUrl(c.token);
      h += '<div class="rq-card' + (c.active ? "" : " rq-s-cancelled") + '"><div class="rq-top"><b>' + esc(c.name) + '</b><span class="rq-st">' + esc(FU_PACK[c.pack] || c.pack) + (c.manual ? " · يدوية" : "") + (c.active ? "" : (c.manual ? " · موقوفة" : " · الطلب ملغى")) + '</span></div>' +
        (S.fuNewTok === c.token ? '<div class="hint" style="margin:6px 0;color:var(--g-mint,#2e7d32)">تم إنشاء الصفحة ونشرها: انسخ الرابط وأرسله للمريض.</div>' : '') +
        '<div class="rq-info"><div class="rq-r"><span>الهاتف</span><b><bdi dir="ltr">' + esc(c.phone || "—") + '</bdi></b></div>' +
        '<div class="rq-r"><span>أيام مسجّلة</span><b>' + esc(c.days) + '</b></div><div class="rq-r"><span>نقاط معتمدة</span><b>' + esc(c.points) + '</b></div>' +
        (Number(c.submitted) ? '<div class="rq-r"><span>بانتظار المصادقة</span><b>' + esc(c.submitted) + '</b></div>' : '') + (Number(c.unanswered) ? '<div class="rq-r"><span>ملاحظات بلا جواب</span><b>' + esc(c.unanswered) + '</b></div>' : '') + '</div>' +
        '<div class="rq-acts rq-fuacts"><a class="btn" target="_blank" rel="noopener" href="' + esc(url) + '">فتح الصفحة</a><button class="btn gray" data-rq="fucopy" data-t="' + esc(c.token) + '">نسخ الرابط</button>' +
          (c.manual ? '<button class="btn gray" data-rq="fuoff" data-id="' + esc(c.id) + '" data-v="' + (c.active ? "0" : "1") + '">' + (c.active ? "إيقاف الرابط" : "تفعيل الرابط") + '</button>' : "") + '</div></div>';
    });
    return h;
  }
  /* صفحة «المتابعة» مستقلة بمستوى «مواعيد الرقية» (تبويب rqfu): عرض الشاشة عمودان — صفحات المرضى | إعدادات الصفحات (عمود واحد على الهاتف) */
  function drawFu() {
    const host = $("rqfu-content"); if (!host) return; fuEdRead();
    host.innerHTML = '<style>#rqfu-g{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;align-items:start}#rqfu-side{order:-1}#rqfu-side #fu-set summary{cursor:pointer;font-weight:800}@media(min-width:900px){#rqfu-g{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)}#rqfu-side{order:0;position:sticky;top:12px;max-height:calc(100vh - 24px);overflow:auto}#rqfu-side #fu-set summary{pointer-events:none;cursor:default}}#rqfu-side #fu-set textarea{width:100%}</style>' +
      '<div class="card" style="padding:16px;margin:0 0 12px"><h2 style="margin:0 0 6px">متابعة المرضى</h2><div class="hint">صفحة متابعة خاصة بكل مريض (برابط خاص)، وإعدادات نصوصها بجانبها تسري على الجميع.</div></div>' +
      '<div id="rqfu-g"><div id="rqfu-main">' + fuHtml() + '</div><aside id="rqfu-side">' + fuSetHtml() + '</aside></div>';
    const d = $("fu-set"); if (d) d.open = window.innerWidth >= 900 || !!S.fuSetOpen;   // الهاتف: الإعدادات أعلى الصفحة مطويّة وتُفتح بنقرة؛ الحاسوب: عمود جانبي مفتوح
  }
  async function renderFu() { const host = $("rqfu-content"); if (!host) return; host.innerHTML = '<div class="hint">جارٍ التحميل…</div>'; await fuLoad(); drawFu(); }
  function draw() {
    drawFu();
    const host = $("ruqya-content"); if (!host) return;
    if (S.view === "cfg") { host.innerHTML = cfgHtml(); return; }
    if (S.view === "man") { host.innerHTML = manHtml(); return; }
    if (S.pat) { host.innerHTML = patientHtml(); return; }
    const up = S.rows.filter(r => r.day >= today() && r.status !== "cancelled" && r.status !== "noshow"), pend = S.rows.filter(r => r.status === "pending").length;
    let list = S.found || S.rows;
    if (S.found) { /* نتائج البحث في كل السجل */ } else if (S.filter === "up") list = up; else if (S.filter === "pending") list = S.rows.filter(r => r.status === "pending"); else if (S.filter === "uv") list = S.uv || []; else if (S.filter === "past") list = S.rows.filter(r => r.day < today());
    const f = (k, n) => '<button class="rq-fb' + (S.filter === k ? " on" : "") + '" data-rq="f" data-k="' + k + '">' + n + '</button>';
    let h = '<div class="card" style="padding:16px"><h2 style="margin:0 0 6px">مواعيد الرقية الشرعية</h2><div class="hint">الحجوزات القادمة من صفحة الحجز العامة. اضغط «تأكيد» ثم راسل صاحب الحجز بواتساب.</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 0"><input id="rq-q" type="search" placeholder="🔍 ابحث بالاسم أو رقم الهاتف في كل السجل" value="' + esc(S.q) + '" style="flex:1;min-width:220px"><button class="btn gray" data-rq="cfg">⚙️ الإعدادات والأسعار والمنتجات</button><button class="btn gray" data-rq="ptpage">صفحة المرضى (دخول مباشر)</button><button class="btn" data-rq="mannew">حجز موعد يدوي</button></div>' + (S.msg ? '<div class="hint" style="margin:6px 0">' + esc(S.msg) + '</div>' : '') + (S.found ? '<div class="hint" style="margin:6px 0">نتائج البحث: ' + S.found.length + (S.found.length >= 300 ? ' (أول 300)' : '') + '</div>' : '') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0">' + f("up", "القادمة (" + up.length + ")") + f("pending", "بانتظار التأكيد (" + pend + ")") + f("uv", "واتساب غير مؤكَّد (" + (S.uv || []).length + ")") + f("past", "السابقة") + f("all", "الكل") +
      '</div><div class="rq-caps"><label><span>الحجوزات في الساعة الواحدة</span><input type="number" id="rq-cap" min="1" max="20" value="' + S.cap + '"></label><label><span>أقصى جلسات في السبت</span><input type="number" id="rq-max" min="1" max="60" value="' + S.max + '"></label><label><span>جلسات كل فترة (صباحاً / مساءً)</span><input type="number" id="rq-pcap" min="1" max="30" value="' + S.pcap + '"></label><button class="btn" data-rq="cap">حفظ</button></div>';
    if (S.err) h += '<div class="warn" style="margin:8px 0">' + esc(S.err) + '</div>';
    else if (!list.length) h += '<div class="hint">لا توجد حجوزات هنا.</div>';
    else {
      /* تجميع بالأيام (ترتيب الأيام كما هو) وداخل كل يوم بالساعة تصاعدياً */
      { const order = [], by = {}; list.forEach(r => { if (!by[r.day]) { by[r.day] = []; order.push(r.day); } by[r.day].push(r); }); order.sort(); if (S.filter !== "up" && S.filter !== "pending" && S.filter !== "uv") order.reverse(); list = order.reduce((acc, d) => acc.concat(by[d].sort((x, y) => String(x.slot).localeCompare(String(y.slot)))), []); }
      let lastDay = null;
      const row = (l, v) => '<div class="rq-r"><span>' + l + '</span><b>' + v + '</b></div>';
      list.forEach(r => {
        if (r.day !== lastDay) { if (lastDay !== null) h += '</div>'; lastDay = r.day; const n = list.filter(x => x.day === r.day).length; h += '<div class="rq-day"><b>' + esc(dayName(r.day)) + '</b><span>' + n + (n === 1 ? ' موعد' : ' مواعيد') + '</span></div><div class="rq-grid">'; }
        const wa = "https://wa.me/213" + String(r.whatsapp || r.phone).replace(/^0/, "") + "?text=" + encodeURIComponent("السلام عليكم " + r.name + "، بخصوص موعدك للرقية الشرعية يوم " + dayName(r.day) + (r.status === "confirmed" ? " (مؤكَّد)." : ".") + " أوقات الحضور: الفترة الصباحية 09:00-12:30 والمسائية 13:30-17:00.");
        const live = r.status !== "cancelled" && r.status !== "done" && r.status !== "noshow";
        h += '<div class="rq-card rq-s-' + esc(r.status) + '"><div class="rq-top"><span class="rq-time">' + esc(r.slot) + (r.slots > 1 ? ' <small>(' + r.slots + ' جلسات)</small>' : '') + '</span><span class="rq-st">' + esc(ST[r.status] || r.status) + '</span></div>' +
          '<a href="#" class="rq-name" data-rq="pat" data-id="' + r.id + '">' + esc(r.name) + '</a><div class="rq-sub">' + (r.first_time ? "أول مرة" : "مسجَّل") + wBadge(r.phone) + '</div>' +
          '<div class="rq-info">' + row("الهاتف", '<bdi dir="ltr">' + esc(r.phone) + '</bdi>') + row("البلدية", esc(r.commune || "—") + (r.wilaya ? " · " + esc(r.wilaya) : "")) +
          row("الجلسة", esc(KIND[r.kind] || r.kind) + " · " + r.persons + " أفراد · " + r.sessions + " جلسة") + (r.second_name ? row("فرد آخر", esc(r.second_name) + " <bdi dir=\"ltr\">" + esc(r.second_phone || "") + "</bdi>") : "") +
          (r.status === "unverified" ? row("رمز الواتساب", '<bdi dir="ltr"><b>' + esc(r.wa_code || "—") + '</b></bdi>' + (Date.now() - new Date(r.created_at).getTime() > 30 * 60000 ? ' <small>(انتهت مهلة الحجز المؤقت)</small>' : '')) + row("الواتساب", '<bdi dir="ltr">' + esc(r.whatsapp || r.phone) + '</bdi>') : "") + (Number(r.total) > 0 ? row("المبلغ", '<bdi dir="ltr">' + money(r.total) + '</bdi>' + (r.pack_price ? ' <small>(يشمل الباقة 4: <bdi dir="ltr">' + money(r.pack_price) + '</bdi>)</small>' : '')) : "") + '</div>' +
          (Array.isArray(r.products) && r.products.length ? '<ul class="rq-pl">' + r.products.map(x => '<li>' + esc(x.title) + ' <bdi dir="ltr">×' + esc(x.qty) + '</bdi></li>').join("") + '</ul>' : '') +
          '<div class="rq-acts">' +
          (r.status === "unverified" ? '<button class="btn" data-rq="wav" data-id="' + r.id + '" title="بعد وصول الرمز من رقمه على واتساب">تأكيد الرقم وتسجيل الموعد</button>' : '') +
          (r.status === "pending" ? '<button class="btn" data-rq="st" data-id="' + r.id + '" data-v="confirmed">تأكيد</button>' : '') +
          (r.status === "confirmed" ? '<button class="btn" data-rq="st" data-id="' + r.id + '" data-v="done">تمت</button>' : '') +
          '<a class="btn gray" target="_blank" rel="noopener" href="' + wa + '">واتساب</a>' +
          '<button class="btn gray" data-rq="ptfile" data-id="' + r.id + '" title="فتح ملفه مباشرة في صفحة المرضى">فتح الملف</button>' +
          '<button class="btn gray" data-rq="mannew" data-id="' + r.id + '" title="حجز موعد آخر لهذا المريض">موعد آخر</button>' +
          (live ? '<button class="btn warn" data-rq="st" data-id="' + r.id + '" data-v="cancelled" title="يلغي الموعد ويحرّر مكانه">إلغاء الموعد</button>' : '') +
          ((r.status === "pending" || r.status === "confirmed") && r.day <= today() ? '<button class="btn warn" data-rq="noshow" data-id="' + r.id + '" title="يسجَّل إنذار في ملفه">غاب بلا إخطار</button>' : '') +
          (isBlocked(r.phone) ? '<button class="btn gray" data-rq="unblock" data-ph="' + esc(r.phone) + '">رفع الحظر</button>' : '<button class="btn warn" data-rq="block" data-ph="' + esc(r.phone) + '" title="يمنع هذا الرقم من الحجز">حظر</button>') +
          '</div></div>';
      });
      if (lastDay !== null) h += '</div>';
    }
    host.innerHTML = h + '</div><style>.rq-fb{border:1px solid #ffffff44;background:transparent;color:inherit;border-radius:12px;padding:8px 14px;font:inherit;font-weight:800;cursor:pointer}.rq-fb.on{background:var(--g-mint,#e2fe17);color:#1f2123;border-color:transparent}#ruqya-content .rq-caps{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;align-items:end;margin-bottom:6px}#ruqya-content .rq-caps label{display:flex;flex-direction:column;gap:6px;font-weight:800;font-size:1rem}#ruqya-content .rq-caps input{width:100%;min-height:46px;font-size:1.1rem;box-sizing:border-box}#ruqya-content .rq-caps .btn{min-height:46px;font-size:1.05rem}#ruqya-content .rq-day{display:flex;align-items:baseline;gap:10px;margin:20px 0 10px;padding:12px 16px;border-radius:14px;background:rgba(226,254,23,.12);border:1px solid rgba(226,254,23,.35)}#ruqya-content .rq-day b{font-size:1.4rem;font-weight:900}#ruqya-content .rq-day span{font-size:.95rem;opacity:.75}#ruqya-content .rq-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:14px}#ruqya-content .rq-card{border:1px solid rgba(255,255,255,.18);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:10px;background:rgba(255,255,255,.04);min-width:0}#ruqya-content .rq-top{display:flex;justify-content:space-between;align-items:center;gap:8px}#ruqya-content .rq-time{font-size:1.7rem;font-weight:900;line-height:1}#ruqya-content .rq-time small{font-size:.9rem;font-weight:700;opacity:.7}#ruqya-content .rq-st{font-size:.95rem;font-weight:800;padding:5px 14px;border-radius:999px;background:rgba(255,255,255,.12)}#ruqya-content .rq-s-pending .rq-st{background:rgba(255,183,0,.25)}#ruqya-content .rq-s-confirmed .rq-st{background:rgba(226,254,23,.3)}#ruqya-content .rq-s-cancelled .rq-st,#ruqya-content .rq-s-noshow .rq-st{background:rgba(255,90,90,.28)}#ruqya-content .rq-s-cancelled,#ruqya-content .rq-s-noshow{opacity:.7}#ruqya-content .rq-name{font-size:1.5rem;font-weight:900;color:inherit;text-decoration:underline;line-height:1.3;word-break:break-word}#ruqya-content .rq-sub{font-size:.95rem;opacity:.75;margin-top:-6px}#ruqya-content .rq-info{display:flex;flex-direction:column;gap:6px;border-top:1px dashed rgba(255,255,255,.2);padding-top:10px}#ruqya-content .rq-r{display:flex;justify-content:space-between;gap:12px;font-size:1.05rem;line-height:1.5}#ruqya-content .rq-r span{opacity:.7;flex:none}#ruqya-content .rq-r b{font-weight:800;text-align:end;min-width:0;word-break:break-word}#ruqya-content .rq-r small{font-size:.85rem;font-weight:600}#ruqya-content ul.rq-pl{margin:0;padding:8px 12px;list-style:none;font-size:1rem;border-radius:10px;background:rgba(255,255,255,.07)}#ruqya-content ul.rq-pl li{padding:2px 0}#ruqya-content ul.rq-pl li::before{content:"\2022";margin-inline-end:6px;opacity:.6}#ruqya-content .rq-acts .btn.warn{background:rgba(255,90,90,.16);border:1.5px solid var(--g-err,#ff5a5a);color:var(--g-err,#ff5a5a);box-shadow:none}#ruqya-content .rq-acts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px}#ruqya-content .rq-acts .btn{min-height:46px;padding:8px 10px;font-size:1rem;border-radius:12px;display:flex;align-items:center;justify-content:center;text-align:center;margin:0;width:100%;box-sizing:border-box}.rq-acts.rq-fuacts{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-start}.rq-acts.rq-fuacts .btn{width:auto;min-height:32px;padding:4px 12px;font-size:.82rem;border-radius:10px;flex:0 0 auto;text-decoration:none}@media(max-width:600px){#ruqya-content .rq-grid{grid-template-columns:1fr}}</style>';
  }
  async function render() { const host = $("ruqya-content"); if (!host) return; host.innerHTML = '<div class="hint">جارٍ التحميل…</div>'; await load(); S._loaded = 1; const nx = S.next; S.next = null; if (nx) { if (nx.filter) { S.filter = nx.filter; S.found = null; S.pat = null; S.q = ""; S.view = ""; } if (nx.view === "man") { S.view = "man"; S.err = ""; S.man = null; S._af = {}; S.pat = null; } } draw(); }
  /* للصفحة الرئيسية: ملخص سريع (يُحمَّل مرة واحدة عند الحاجة) وتهيئة العرض التالي قبل فتح التبويب */
  function summary() {
    const t = today(), live = S.rows.filter(r => r.status !== "cancelled" && r.status !== "noshow"), up = live.filter(r => r.day >= t).sort((x, y) => (x.day + x.slot).localeCompare(y.day + y.slot)), nd = up.length ? up[0].day : "", sess = (am) => live.filter(r => r.day === nd && ((r.slot < "13:00") === am)).reduce((n, r) => n + (Number(r.sessions) || 1), 0);
    return { uv: (S.uv || []).length, loaded: !!S._loaded, err: S.err, pending: S.rows.filter(r => r.status === "pending" && r.day >= t).length, today: live.filter(r => r.day === t).length, nextDay: nd, am: nd ? sess(true) : 0, pm: nd ? sess(false) : 0, cap: S.pcap || 5, nextN: live.filter(r => r.day === nd).length };
  }
  async function warm(done) { if (S._w) return; S._w = 1; await load(); S._loaded = 1; if (done) done(); }
  function queue(o) { S.next = o || null; }
  document.addEventListener("click", async e => {
    const b = e.target.closest && e.target.closest("[data-rq]"); if (!b || !(($("ruqya-content") && $("ruqya-content").contains(b)) || ($("rqfu-content") && $("rqfu-content").contains(b)))) return;
    const a = b.getAttribute("data-rq");
    if (a === "f") { S.filter = b.getAttribute("data-k"); S.q = ""; S.found = null; S.pat = null; draw(); }
    else if (a === "funew") { S.fuForm = true; S.fuErr = ""; draw(); const i = $("fu-name"); if (i) i.focus(); }
    else if (a === "fusec") { fuMoveSec(b.getAttribute("data-s"), Number(b.getAttribute("data-d"))); }
    else if (a === "fuit") { fuMoveItem(b.getAttribute("data-s"), Number(b.getAttribute("data-d"))); }
    else if (a === "futxsave") { b.disabled = true; await fuEdSave(false); }
    else if (a === "futxreset") { if (!confirm("استعادة النصوص والترتيب الافتراضية في كل صفحات المرضى؟")) return; b.disabled = true; await fuEdSave(true); }
    else if (a === "fucancel") { S.fuForm = false; S.fuErr = ""; draw(); }
    else if (a === "fusave") { b.disabled = true; await fuCreate(); }
    else if (a === "fuoff") { try { await call("ruqya_fu_cases?id=eq." + encodeURIComponent(b.getAttribute("data-id")), { method: "PATCH", body: JSON.stringify({ active: b.getAttribute("data-v") === "1" }) }); await fuLoad(); draw(); } catch (er) { S.fuErr = er.message; draw(); } }
    else if (a === "fucopy") { const u = fuUrl(b.getAttribute("data-t")); try { await navigator.clipboard.writeText(u); b.textContent = "تم النسخ"; } catch (_) { try { window.prompt("انسخ الرابط", u); } catch (e2) { } } }
    else if (a === "imp") { const fi = $("rq-file"); if (fi) fi.click(); }
    else if (a === "pat") { e.preventDefault(); openPatient(b.getAttribute("data-id")); }
    else if (a === "pinv") {
      try { const inv = await call("rpc/ruqya_portal_invite2", { method: "POST", body: JSON.stringify({ p_booking_id: S.pat.id }) }); S.link = location.origin + "/ruqya-patient/?t=" + inv.token; S.pin = inv.pin; S.perr = "";
        const num = "https://wa.me/213" + String(S.pat.whatsapp || S.pat.phone).replace(/^0/, "");
        const txt = "السلام عليكم " + S.pat.name + "، هذا رابط ملفك في مواعيد الرقية الشرعية (أليسوم). افتحه وسجّل الدخول بحساب Google أو Apple أو بريدك، وسيطلب منك رمز التحقق الذي نرسله لك في رسالة منفصلة:\n" + S.link;
        S.wa = num + "?text=" + encodeURIComponent(txt); S.wa2 = num + "?text=" + encodeURIComponent("رمز التحقق لربط ملفك في مواعيد الرقية الشرعية (أليسوم): " + S.pin + "\nلا تشاركه مع أحد."); try { window.open(S.wa, "_blank", "noopener"); } catch (_) { } } catch (er) { S.perr = er.message; } draw();
    } else if (a === "pshare") {
      try { await call("ruqya_visits?booking_id=in.(" + pids() + ")", { method: "PATCH", body: JSON.stringify({ shared: true }) }); S.visits = await call("ruqya_visits?select=*&booking_id=in.(" + pids() + ")&order=day.desc,slot.desc&limit=500"); S.msg = "✅ صارت كل الزيارات ظاهرة للمريض"; } catch (er) { S.perr = er.message; } draw();
    } else if (a === "punl") {
      if (!confirm("فصل حساب المريض؟ لن يعود يرى ملفه حتى يُرسَل له رابط جديد.")) return;
      try { for (const bid of (S.pbk || [S.pat]).map(x => x.id)) await call("rpc/ruqya_portal_unlink", { method: "POST", body: JSON.stringify({ p_booking_id: bid }) }); S.accts = []; S.link = ""; S.wa = ""; S.msg = "تم فصل الحساب"; } catch (er) { S.perr = er.message; } draw();
    }
    else if (a === "noshow") {
      if (!confirm("تعليم هذا الحجز «غاب بلا إخطار» وتسجيل إنذار في ملف صاحبه؟")) return;
      try { const r = await call("rpc/ruqya_mark_noshow", { method: "POST", body: JSON.stringify({ p_booking_id: Number(b.getAttribute("data-id")) }) }); S.err = ""; await load(); S.msg = r && r.banned ? "🚫 بلغ 3 إنذارات: حُظر الرقم من الحجز." : "⚠️ سُجّل إنذار (" + (r && r.warnings) + " / " + WMAX + ")"; } catch (er) { S.err = er.message; } draw();
    } else if (a === "wadd") {
      try { await call("ruqya_warnings", { method: "POST", body: JSON.stringify({ phone: S.pat.phone, day: $("rq-wd").value || null, note: ($("rq-wn").value.trim() || "إنذار يدوي").slice(0, 500) }) }); S.warn = await call("ruqya_warnings?select=id,phone,day,note,created_at&order=id.desc&limit=5000"); S.perr = ""; } catch (er) { S.perr = er.message; } draw();
    } else if (a === "wdel") {
      try { await call("ruqya_warnings?id=eq." + encodeURIComponent(b.getAttribute("data-id")), { method: "DELETE" }); S.warn = S.warn.filter(w => String(w.id) !== b.getAttribute("data-id")); S.perr = ""; } catch (er) { S.perr = er.message; } draw();
    } else if (a === "wclr") {
      if (!confirm("حذف كل إنذارات هذا المريض ورفع الحظر؟")) return;
      try { await call("ruqya_warnings?phone=eq." + encodeURIComponent(S.pat.phone), { method: "DELETE" }); S.warn = S.warn.filter(w => w.phone !== S.pat.phone); S.perr = ""; } catch (er) { S.perr = er.message; } draw();
    }
    else if (a === "pback") { S.pat = null; S.visits = []; S.msg = ""; draw(); }
    else if (a === "psave") {
      const nm = $("rq-pn").value.trim(), rg = $("rq-pr").value.trim(); if (nm.length < 2) { S.perr = "الاسم قصير"; draw(); return; }
      try { await call("ruqya_bookings?id=eq." + encodeURIComponent(S.pat.id), { method: "PATCH", body: JSON.stringify({ name: nm.slice(0, 120), commune: rg.slice(0, 120) || null }) }); S.pat.name = nm; S.pat.commune = rg; S.perr = ""; S.msg = "✅ حُفظت بيانات المريض"; await load(); } catch (er) { S.perr = er.message; } draw();
    } else if (a === "vadd") {
      const day = $("rq-vd").value; if (!day) { S.perr = "اختر تاريخ الزيارة"; draw(); return; }
      try { await call("ruqya_visits", { method: "POST", body: JSON.stringify({ booking_id: S.pat.id, day, slot: $("rq-vt").value || null, progress: $("rq-vp").value, note: $("rq-vn").value.trim().slice(0, 4000), followup: $("rq-vf").value.trim().slice(0, 2000), shared: $("rq-vs").checked }) }); S.perr = ""; S.msg = "✅ أُضيفت الزيارة"; S.visits = await call("ruqya_visits?select=*&booking_id=in.(" + pids() + ")&order=day.desc,slot.desc&limit=500"); } catch (er) { S.perr = er.message; } draw();
    } else if (a === "vsave") {
      const card = b.closest("[data-vid]"), g = k => card.querySelector('[data-vf="' + k + '"]').value;
      try { await call("ruqya_visits?id=eq." + encodeURIComponent(b.getAttribute("data-id")), { method: "PATCH", body: JSON.stringify({ progress: g("progress"), note: g("note").trim().slice(0, 4000), followup: g("followup").trim().slice(0, 2000), shared: card.querySelector('[data-vf="shared"]').checked }) }); S.perr = ""; S.msg = "✅ حُفظت الزيارة"; S.visits = await call("ruqya_visits?select=*&booking_id=in.(" + pids() + ")&order=day.desc,slot.desc&limit=500"); } catch (er) { S.perr = er.message; } draw();
    } else if (a === "vdel") {
      if (!confirm("حذف هذه الزيارة نهائياً؟")) return;
      try { await call("ruqya_visits?id=eq." + encodeURIComponent(b.getAttribute("data-id")), { method: "DELETE" }); S.perr = ""; S.visits = await call("ruqya_visits?select=*&booking_id=in.(" + pids() + ")&order=day.desc,slot.desc&limit=500"); } catch (er) { S.perr = er.message; } draw();
    }
    else if (a === "wav") {
      if (!confirm("هل وصلك الرمز من رقم الواتساب نفسه؟ سيُسجَّل الموعد بعد التأكيد.")) return;
      try { await call("rpc/ruqya_wa_verify", { method: "POST", body: JSON.stringify({ p_id: Number(b.getAttribute("data-id")) }) }); S.msg = "تم تأكيد الرقم وتسجيل الموعد"; await load(); S.filter = "pending"; draw(); }
      catch (er) { const m = String(er.message || er); S.err = /slot_taken/.test(m) ? "الساعة امتلأت أثناء الانتظار، ألغِ هذا الحجز وراسل صاحبه" : /period_full/.test(m) ? "اكتملت هذه الفترة، ألغِ هذا الحجز وراسل صاحبه" : /not_unverified/.test(m) ? "الحجز تغيّرت حالته، حدّث القائمة" : m; draw(); }
    }
    else if (a === "st") {
      const v = b.getAttribute("data-v"); if (v === "cancelled" && !confirm("إلغاء هذا الحجز؟ سيتحرر الموعد.")) return;
      try { await call("ruqya_bookings?id=eq." + encodeURIComponent(b.getAttribute("data-id")), { method: "PATCH", body: JSON.stringify({ status: v }) }); await load(); if (S.pat) { const pid = S.pat.id; S.pat = null; await openPatient(pid); S.msg = v === "cancelled" ? "أُلغي الموعد" : S.msg; } else draw(); } catch (er) { S.err = er.message; draw(); }
    } else if (a === "cap") {
      const n = Math.max(1, Math.min(20, parseInt($("rq-cap").value, 10) || 1)), mx = Math.max(1, Math.min(60, parseInt($("rq-max").value, 10) || 15)), pc = Math.max(1, Math.min(30, parseInt($("rq-pcap").value, 10) || 5));
      try { await saveCfg({ cap: n, maxday: mx, pcap: pc }); S.cap = n; S.max = mx; S.pcap = pc; S.err = ""; S.msg = "✅ حُفظ"; note("حُفظت الإعدادات", true); draw(); } catch (er) { S.err = er.message; note("تعذّر الحفظ: " + er.message, false); draw(); }
    } else if (a === "cfg") { S.view = "cfg"; draw(); }
    else if (a === "cfgback") { S.view = ""; draw(); }
    else if (a === "mannew") {
      S.view = "man"; S.err = ""; S.man = null; S._af = {};
      const id = b.getAttribute("data-id"), r = id ? (S.rows.concat(S.found || [], S.pat ? [S.pat] : [])).find(x => String(x.id) === String(id)) : null;
      if (r) { S.man = { phone: r.phone || "", name: r.name || "", commune: r.commune || "", kind: r.kind || "single", per: r.persons || 1, known: "مريض مسجَّل: " + (r.name || "") }; S._af = { name: r.name || "", com: r.commune || "" }; }
      draw(); try { window.scrollTo({ top: 0 }); } catch (_) { }
    }
    else if (a === "manback") { S.view = ""; S.err = ""; draw(); }
    else if (a === "mansave") {
      manKeep(); const M = S.man, ph = normPh(M.phone), name = cut(M.name.trim(), 120), n = Math.max(1, Math.min(8, parseInt(M.n, 10) || 1));
      if (!/^0[1-9][0-9]{7,8}$/.test(ph)) { S.err = "رقم الهاتف غير صحيح"; draw(); return; }
      if (name.length < 2) { S.err = "اكتب اسم المريض"; draw(); return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(M.day)) { S.err = "اختر اليوم"; draw(); return; }
      const i = SLOTS.indexOf(M.slot); if (i + n > SLOTS.length || (M.slot < "13:00") !== (SLOTS[i + n - 1] < "13:00")) { S.err = "الجلسات لا تتسع في هذه الفترة، قلّل العدد أو اختر ساعة أبكر"; draw(); return; }
      const kind = M.kind, per = kind === "single" ? 1 : kind === "couple" ? 2 : Math.max(1, Math.min(10, parseInt(M.per, 10) || 1));
      const used = S.rows.filter(r => r.day === M.day && r.status !== "cancelled" && (r.slot < "13:00") === (M.slot < "13:00")).reduce((t, r) => t + (Number(r.sessions) || 1), 0), cap = S.pcap || 5;
      if (used + n > cap && !confirm("هذه الفترة فيها " + used + " من " + cap + " جلسات؛ إضافة " + n + " تتجاوز الحد. هل تحجز رغم ذلك؟")) return;
      const P = Object.assign({}, DEFP, (S.cfg && S.cfg.prices) || {}), unit = kind === "kids" ? (P.kid || 0) * per : (P[kind] || 0), known = S.rows.some(r => normPh(r.phone) === ph && r.status !== "cancelled");
      b.disabled = true;
      try { await call("ruqya_bookings", { method: "POST", body: JSON.stringify({ day: M.day, slot: M.slot, slots: n, name, phone: ph, whatsapp: /^0[5-7][0-9]{8}$/.test(ph) ? ph : null, commune: cut(M.commune.trim(), 120) || null, kind, persons: per, sessions: n, session_price: unit, pack_price: 0, total: unit * n, terms: true, status: $("mn-st").value, registered: known, first_time: !known }) }); S.view = ""; S.err = ""; S.man = null; S.msg = "تم حفظ الحجز اليدوي"; await load(); if (S.pat) { const pid = S.pat.id; S.pat = null; await openPatient(pid); } } catch (er) { S.err = er.message; }
      draw();
    }
    else if (a === "ptpage") { openPt(""); }
    else if (a === "ptfile") { e.preventDefault(); openPt(b.getAttribute("data-id")); }
    else if (a === "cfgsave") {
      const lab = b.textContent; b.disabled = true; b.textContent = "جارٍ الحفظ…";
      try {
        const num = id => Math.max(0, Math.round(Number($(id).value) || 0)), prods = [];
        document.querySelectorAll("#rq-cfg [data-pp]").forEach(r => { if (!r.querySelector("[data-pon]").checked) return; const pr = (S.catalog().find(x => x.slug === r.dataset.pp) || {}); prods.push({ slug: r.dataset.pp, title: cut(pr.title || r.dataset.pp, 120), img: pr.cover || (pr.images && pr.images[0]) || "", desc: cut(r.querySelector("[data-pdesc]").value.trim(), 160), price: Math.max(0, Math.round(Number(r.querySelector("[data-pprice]").value) || 0)) }); });
        const closed = [...document.querySelectorAll("#rq-cfg [data-closed]")].filter(c => c.checked).map(c => c.getAttribute("data-closed"));
        const prices = { single: num("cf-single"), couple: num("cf-couple"), kid: num("cf-kid"), family: num("cf-family"), pack: num("cf-pack") };
        const mapUrl = $("cf-map").value.trim(); if (mapUrl && !/^https:\/\//i.test(mapUrl)) throw new Error("رابط الخريطة يجب أن يبدأ بـ https://");
        const patch = { prices, disabled: $("cf-off").checked, msg: cut($("cf-msg").value.trim(), 300), closed, address: cut($("cf-addr").value.trim(), 300), phones: cut($("cf-phones").value.trim(), 200), map: mapUrl.slice(0, 300) }; if (document.querySelectorAll("#rq-cfg [data-pp]").length) patch.products = prods;      /* قائمة المنتجات لم تُحمَّل: لا تُمسح المحفوظة */
        await saveCfg(patch); if (!patch.products) prods.length = (S.cfg.products || []).length;
        /* تحقّق بالقراءة من الخادم أن ما حُفظ هو ما أُدخل */
        const back = await call("admin_kv?select=value&key=eq.ruqya"), v = back && back[0] && back[0].value || {};
        /* مقارنة بالقيم لا بنص JSON: قاعدة البيانات تُعيد ترتيب مفاتيح الكائن فكان النص يختلف دائماً والحفظ يُعدّ فاشلاً رغم نجاحه */
        const vp = v.prices || {}, pOk = Object.keys(prices).every(k => Number(vp[k]) === prices[k]), vq = v.products || [];
        if (!pOk || vq.length !== prods.length || prods.some(x => { const y = vq.find(z => z.slug === x.slug); return !y || Number(y.price) !== x.price; })) throw new Error("لم يتطابق المحفوظ مع المُدخل، أعد المحاولة");
        S.err = ""; S.msg = "✅ حُفظت الإعدادات (" + prods.length + " منتج، " + closed.length + " عطلة)"; S.view = ""; note("حُفظت الإعدادات", true);
      } catch (er) { S.err = er.message || String(er); note("تعذّر الحفظ: " + S.err, false); try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (_) { } }
      draw(); try { window.scrollTo({ top: 0 }); } catch (_) { }
    } else if (a === "block") {
      const ph = b.getAttribute("data-ph"); if (!confirm("حظر الرقم " + ph + " من حجز المواعيد؟")) return;
      try { await call("ruqya_blocks?on_conflict=phone", { method: "POST", headers: Object.assign(API.sb.headers(await API.sb.token()), { Prefer: "resolution=merge-duplicates,return=representation" }), body: JSON.stringify({ phone: ph, reason: "حظر يدوي" }) }); S.blocks = await call("ruqya_blocks?select=phone,reason&limit=5000"); S.err = ""; S.msg = "🚫 حُظر الرقم من الحجز"; } catch (er) { S.err = er.message; } draw();
    } else if (a === "unblock") {
      const ph = b.getAttribute("data-ph");
      try { await call("ruqya_blocks?phone=eq." + encodeURIComponent(ph), { method: "DELETE" }); S.blocks = S.blocks.filter(x => x.phone !== ph); S.err = ""; S.msg = "رُفع الحظر"; } catch (er) { S.err = er.message; } draw();
    }
  });
  document.addEventListener("change", e => { if (e.target && e.target.id === "mn-phone") {
    const ph = normPh(e.target.value), r = S.rows.filter(x => normPh(x.phone) === ph).pop(), nm = $("mn-name"), cm = $("mn-com"), af = S._af || {};
    /* يُملأ الاسم والبلدية من سجل المريض المعروف، ويُستبدلان إن غيّرتَ الرقم إلى مريض آخر ما لم تعدّلهما بيدك */
    if (nm && (!nm.value.trim() || nm.value === af.name)) nm.value = r ? (r.name || "") : "";
    if (cm && (!cm.value.trim() || cm.value === af.com)) cm.value = r ? (r.commune || "") : "";
    S._af = r ? { name: r.name || "", com: r.commune || "" } : {};
    if ($("mn-known")) $("mn-known").textContent = r ? "مريض مسجَّل: " + (r.name || "") : (/^0[1-9][0-9]{7,8}$/.test(ph) ? "مريض جديد" : "");
  } });
  document.addEventListener("input", e => { if (e.target && e.target.id === "rq-q") { S.q = e.target.value; clearTimeout(qT); qT = setTimeout(search, 350); } });
  document.addEventListener("change", e => { if (e.target && e.target.id === "rq-file" && e.target.files && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ""; importIcs(f); } });
  document.addEventListener("DOMContentLoaded", () => {
    if (typeof Admin === "undefined" || Admin._ruqyaTabWrapped) return;
    const original = Admin.tab;
    Admin.tab = function (t, btn) { const r = original.call(this, t, btn); const el = $("tab-ruqya"); if (el) el.classList.toggle("hidden", t !== "ruqya"); if (t === "ruqya") render(); const e2 = $("tab-rqfu"); if (e2) e2.classList.toggle("hidden", t !== "rqfu"); if (t === "rqfu") renderFu(); return r; };
    Admin._ruqyaTabWrapped = true;
  });
  return { render, renderFu, summary, warm, queue, parseIcs, unzipIcs, rows: () => S.rows, pending: () => S.rows.filter(r => r.status === "pending").length };
})();
