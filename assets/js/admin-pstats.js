/* إحصائيات المنتجات (إعادة تصميم وفق نموذج صاحب المتجر): ترويسة + فلاتر (الفترة/الصفحة/المنتج) + تبويبات (الملخص، التوصيل، الزيارات، الصفحات، الأكثر مبيعاً، الولايات)
   وبطاقات: ملخص الأداء بمقارنة الفترة السابقة، توزيع الحالات، تطور المبيعات، شركات التوصيل، الزيارات، مقارنة صفحات المنتج، الولايات، فرص التحسين.
   منصة عامة: لا شيء خاص بمتجر بعينه. تستبدل Admin.renderAnalytics وAdmin.renderVisits (يستدعيهما Admin.tab("analytics")). */
const AdminPStats = (() => {
  const A = () => (typeof Admin !== "undefined" ? Admin : {}), $ = id => document.getElementById(id);
  const S = { days: 30, page: "", prod: "", tab: "sum", vis: null, visBusy: false };
  const DAY = 864e5, esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = n => Math.round(Number(n) || 0).toLocaleString("fr-DZ");
  const IC = {
    bars: '<path d="M5 20V12M12 20V4M19 20v-9"/>', truck: '<path d="M2.5 6.5h11V16h-11zM13.5 9.5h4l3.5 3.5V16h-7.5"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    eye: '<path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/>', layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 12.5l9 5 9-5"/><path d="M3 17l9 5 9-5"/>',
    trophy: '<path d="M8 4h8v6a4 4 0 01-8 0zM8 6H4v1a4 4 0 004 4M16 6h4v1a4 4 0 01-4 4M12 14v4M8 21h8M10 18h4"/>', pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01"/>', filter: '<path d="M3.5 5h17l-6.5 8v6l-4-2v-4z"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l6.5-6.5M16.5 3.5v3h3"/>', cart: '<path d="M3 4h2.5l2 11h10.5l2-8H7"/><circle cx="9.5" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>',
    coins: '<ellipse cx="9" cy="6.5" rx="6" ry="2.5"/><path d="M3 6.5v4c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-4M3 10.5v4c0 1.4 2.7 2.5 6 2.5M15 14c3.3 0 6 1.1 6 2.5s-2.7 2.5-6 2.5-6-1.1-6-2.5 2.7-2.5 6-2.5zM9 16.5v2c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-2"/>',
    bag: '<path d="M9 3h6l-1.4 3h-3.2zM8 6h8c3 2 4.5 5 4.5 8a6.5 6.5 0 01-6.5 6.5h-4A6.5 6.5 0 013.5 14C3.5 11 5 8 8 6z"/><path d="M12 10v7M10 12.3h3a1.3 1.3 0 010 2.6h-3"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8v.01"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>', ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0012 3z"/>', userp: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M19 8v6M16 11h6"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
    up: '<path d="M7 17L17 7M9 7h8v8"/>', down: '<path d="M7 7l10 10M17 9v8H9"/>'
  };
  const ic = (n, c) => '<svg class="pst-i' + (c ? " " + c : "") + '" viewBox="0 0 24 24" aria-hidden="true">' + (IC[n] || "") + "</svg>";
  const MON = ["يناير", "فبراير", "مارس", "أبريل", "ماي", "جوان", "جويلية", "أوت", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  const PERIODS = [[7, "آخر 7 أيام"], [30, "آخر 30 يوماً"], [90, "آخر 90 يوماً"], [0, "كل المدة"]];
  const SALES_LBL = { 7: "مبيعات آخر 7 أيام", 30: "مبيعات آخر 30 يوماً", 90: "مبيعات آخر 90 يوماً", 0: "مبيعات كل المدة" };
  const TABS = [["sum", "الملخص", "bars"], ["del", "التوصيل", "truck"], ["vis", "الزيارات", "eye"], ["pag", "الصفحات", "layers"], ["best", "الأكثر مبيعاً", "trophy"], ["wil", "الولايات", "pin"]];
  const SHOW = { sum: ["sum", "del", "vis", "cmp", "wil", "opp"], del: ["del"], vis: ["vis", "top"], pag: ["pgs", "cmp"], best: ["best"], wil: ["wil", "opp"] };

  const T = o => new Date(o.date).getTime(), okSale = o => !["annulee", "echec"].includes(o.status), isConf = o => ["confirmee", "expediee", "livree"].includes(o.status);
  const SRC = o => { let ex = o.extra; if (typeof ex === "string") { try { ex = JSON.parse(ex); } catch (e) { ex = {}; } } const src = (ex && ex["📄 الصفحة"]) || "", al = (typeof Admin !== "undefined" && Admin._pageAliases) || {}; return al[src] || src; };
  const itemsOf = o => { try { return A().orderItemsCanon ? A().orderItemsCanon(o) : []; } catch (e) { return []; } };
  const sum = (l, f) => l.reduce((s, o) => s + (Number(f ? f(o) : o.total) || 0), 0);
  const inR = (l, a, b) => l.filter(o => { const t = T(o); return t >= a && t < b; });

  /* الطلبات بعد فلتري الصفحة والمنتج (بلا فلتر الفترة) */
  function base() {
    const ad = A(), p = S.prod && (ad.products || []).find(x => x.slug === S.prod);
    return (ad.orders || []).filter(o => { if (S.page && SRC(o) !== S.page) return false; if (p && !itemsOf(o).some(it => (it.slug && it.slug === p.slug) || it.title === p.title)) return false; return true; });
  }
  const delta = (c, p) => (p > 0 ? (c - p) / p * 100 : null);
  const pill = d => (d == null ? "" : '<span class="pst-d ' + (d < 0 ? "neg" : "pos") + '">' + ic(d < 0 ? "down" : "up") + '<bdi dir="ltr">' + (d < 0 ? "−" : "+") + Math.abs(d).toFixed(1) + "%</bdi></span>");

  function kpis(b, now) {
    const d = S.days, cur = d ? inR(b, now - d * DAY, now + 1) : b, prev = d ? inR(b, now - 2 * d * DAY, now - d * DAY) : null;
    const w7 = inR(b, now - 7 * DAY, now + 1).filter(okSale).length, w7p = inR(b, now - 14 * DAY, now - 7 * DAY).filter(okSale).length;
    const rate = l => (l.length ? l.filter(isConf).length / l.length * 100 : 0), salesOf = l => sum(l.filter(okSale));
    const r = { cur, n: cur.length, rate: rate(cur), sales: salesOf(cur), w7 };
    r.dN = prev ? delta(r.n, prev.length) : null; r.dRate = prev && prev.length ? rate(cur) - rate(prev) : null; r.dSales = prev ? delta(r.sales, salesOf(prev)) : null; r.dW7 = delta(w7, w7p);
    return r;
  }
  function kpiHtml(k) {
    const t = (icon, val, lbl, dl) => '<div class="pst-k">' + ic(icon, "pst-ki") + "<b>" + val + "</b><span>" + esc(lbl) + "</span>" + pill(dl) + "</div>";
    return '<div class="pst-kg">' + t("cart", k.n, "عدد الطلبات", k.dN) + t("target", (Math.round(k.rate * 10) / 10) + "%", "نسبة تأكيد الطلبات", k.dRate) + t("cal", k.w7, "طلبات آخر 7 أيام", k.dW7) + t("coins", nf(k.sales) + " <small>دج</small>", SALES_LBL[S.days], k.dSales) + "</div>";
  }
  function donutHtml(cur) {
    const n = cur.length, conf = cur.filter(isConf).length, fresh = cur.filter(o => o.status === "nouvelle").length, canc = n - conf - fresh;
    const segs = [["conf", conf, "#22a447", "مؤكدة"], ["fresh", fresh, "#2f66e8", "جديدة"], ["canc", canc, "#ef4444", "ملغاة"]], R = 40, C = 2 * Math.PI * R; let off = 0;
    const arcs = n ? segs.map(([k, v, col]) => { const len = v / n * C; const s = v ? '<circle cx="50" cy="50" r="' + R + '" fill="none" stroke="' + col + '" stroke-width="13" stroke-dasharray="' + Math.max(0, len - (v < n ? 1.5 : 0)).toFixed(2) + " " + (C - len + (v < n ? 1.5 : 0)).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 50 50)"/>' : ""; off += len; return s; }).join("") : "";
    const leg = segs.map(([k, v, col, lb]) => '<li><i style="background:' + col + '"></i><span>' + lb + "</span><b>" + (n ? (Math.round(v / n * 1000) / 10) : 0) + "%</b></li>").join("");
    return '<div class="pst-dn"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="' + R + '" fill="none" stroke="var(--pst-track)" stroke-width="13"/>' + arcs + '</svg><div class="pst-dc"><b>' + n + "</b><span>طلب</span></div></div><ul class=\"pst-lg\">" + leg + "</ul>";
  }
  function trendHtml(b, now) {
    const okl = b.filter(okSale); let span = S.days;
    if (!span) { const ts = okl.map(T).filter(x => x > 0); span = ts.length ? Math.min(90, Math.max(7, Math.ceil((now - Math.min(...ts)) / DAY) + 1)) : 30; }
    const day0 = new Date(now); day0.setHours(0, 0, 0, 0); const start = day0.getTime() - (span - 1) * DAY, vals = new Array(span).fill(0);
    okl.forEach(o => { const i = Math.floor((T(o) - start) / DAY); if (i >= 0 && i < span) vals[i] += Number(o.total) || 0; });
    const mx = Math.max(...vals, 1), step = [1, 2, 2.5, 5, 10].map(m => m * Math.pow(10, Math.floor(Math.log10(mx / 4)))).find(s => s * 4 >= mx) || mx / 4, top = step * 4;
    const W = 210, H = 150, L = 34, Rr = 6, Tp = 8, Bt = 22, iw = W - L - Rr, ih = H - Tp - Bt, X = i => L + (span > 1 ? i / (span - 1) : 0.5) * iw, Y = v => Tp + ih - (v / top) * ih;
    const pts = vals.map((v, i) => [X(i), Y(v)]), line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" "), area = line + " L" + X(span - 1).toFixed(1) + " " + (Tp + ih) + " L" + X(0).toFixed(1) + " " + (Tp + ih) + " Z";
    const fm = v => (v >= 1000 ? (v / 1000) + "k" : String(v)), grid = [0, 1, 2, 3, 4].map(k => { const v = step * k, y = Y(v); return '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '" class="pst-gl"/><text x="' + (L - 6) + '" y="' + (y + 3.5).toFixed(1) + '" text-anchor="end" class="pst-ax">' + fm(v) + "</text>"; }).join("");
    const xl = [0, 1 / 3, 2 / 3, 1].map(f => { const i = Math.round(f * (span - 1)), dt = new Date(start + i * DAY); return '<text x="' + X(i).toFixed(1) + '" y="' + (H - 5) + '" text-anchor="' + (f === 0 ? "start" : f === 1 ? "end" : "middle") + '" class="pst-ax">' + dt.getDate() + (f === 0 ? " " + MON[dt.getMonth()] : "") + "</text>"; }).join("");
    const dots = span <= 31 ? pts.map(p => '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.2" class="pst-dot"/>').join("") : "";
    const ttl = S.days === 0 ? "تطور المبيعات (كل المدة)" : S.days === 7 ? "تطور المبيعات (آخر 7 أيام)" : S.days === 90 ? "تطور المبيعات (آخر 90 يوماً)" : "تطور المبيعات (آخر 30 يوماً)";
    return '<div class="pst-ch"><div class="pst-cht">' + ic("bars", "pst-gi") + "<b>" + ttl + '</b></div><svg viewBox="0 0 ' + W + " " + H + '" dir="ltr" role="img" aria-label="' + ttl + '"><defs><linearGradient id="pst-ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22a447" stop-opacity=".28"/><stop offset="1" stop-color="#22a447" stop-opacity=".03"/></linearGradient></defs>' + grid + '<path d="' + area + '" fill="url(#pst-ag)"/><path d="' + line + '" class="pst-ln"/>' + dots + xl + "</svg></div>";
  }
  const stripHtml = cur => '<div class="pst-st"><div class="pst-sti"><div>' + ic("bag", "pst-gi big") + '</div><div><span>المبالغ المحصلة فعلياً</span><b>' + nf(sum(cur.filter(o => o.status === "livree"))) + ' <small>دج</small></b></div><button type="button" class="pst-inf" data-info="col" aria-label="شرح">' + ic("info") + '</button></div><div class="pst-sti"><div>' + ic("coins", "pst-gi big") + '</div><div><span>المبيعات الناتجة عن الطلبات</span><b>' + nf(sum(cur.filter(okSale))) + ' <small>دج</small></b></div><button type="button" class="pst-inf" data-info="sal" aria-label="شرح">' + ic("info") + "</button></div></div>";
  const INFO = { col: "المبالغ المحصلة فعلياً: مجموع الطلبات المسلَّمة فقط خلال الفترة.", sal: "المبيعات الناتجة عن الطلبات: مجموع الطلبات غير الملغاة والمرتجعة خلال الفترة." };

  function head(title, sub, icon) { return '<div class="pst-hd">' + ic(icon, "pst-gi big") + "<div><h3>" + title + "</h3>" + (sub ? "<p>" + sub + "</p>" : "") + "</div></div>"; }
  const card = (id, inner) => '<section class="pst-card" data-sec="' + id + '">' + inner + "</section>";

  function deliveryHtml(cur) {
    const CS = typeof AdminCoStats !== "undefined" ? AdminCoStats : null, ad = A(); let rows = "";
    if (CS) {
      const ag = CS.aggregate(cur, 0), hue = k => { let h = 0; String(k).split("").forEach(c => { h = (h * 31 + c.charCodeAt(0)) % 360; }); return h; };
      let en = [], dk = ""; try { en = ad.enabledCompanyKeys ? ad.enabledCompanyKeys() : []; dk = ad.activeCompanyKey ? ad.activeCompanyKey() : ""; } catch (e) { }
      /* الشركة الافتراضية أولاً ثم بقية الشركات المفعَّلة بترتيب نشاطها (عدد طلباتها)، وتُضاف أي شركة غير مفعَّلة لها طلبات */
      const ks = ag.keys.filter(k => k !== CS.NONE && ag.by[k] && (ag.by[k].n > 0 || en.includes(k))), ord = k => (en.indexOf(k) < 0 ? 99 : en.indexOf(k));
      ks.sort((x, y) => ((y === dk) - (x === dk)) || (ag.by[y].n - ag.by[x].n) || (ord(x) - ord(y)));
      rows = ks.map(k => { const g = ag.by[k], done = g.delivered + g.returned, r = done ? Math.round(g.delivered * 1000 / done) / 10 : null;
        return '<tr><td><div class="pst-co"><span class="pst-lg2" style="background:hsl(' + hue(k) + ',58%,42%)">' + ic("truck") + "</span><b>" + esc(CS.nameOf(k)) + "</b></div></td><td>" + g.n + "</td><td>" + g.transit + "</td><td>" + g.delivered + "</td><td>" + g.returned + "</td><td>" + (r == null ? "—" : '<span class="pst-rt ' + (r >= 80 ? "ok" : r >= 50 ? "mid" : "bad") + '">' + r + "%</span>") + "</td></tr>"; }).join("");
    }
    return card("del", head("إحصائيات شركات التوصيل", "أداء شركات التوصيل خلال الفترة المحددة", "truck") + (rows ? '<div class="pst-tw"><table class="pst-t"><thead><tr><th>شركة التوصيل</th><th>المرسلة</th><th>في الطريق</th><th>مسلمة</th><th>مرتجعة</th><th>نسبة التسليم</th></tr></thead><tbody>' + rows + "</tbody></table></div>" : '<p class="pst-em">لا توجد طلبات مرسلة لشركات التوصيل في هذه الفترة.</p>'));
  }
  function visitsHtml(b) {
    const v = S.vis;
    if (!v) return card("vis", head("إحصائيات الزيارات", "أداء صفحات المنتجات وتحويل الزيارات إلى طلبات", "eye") + '<p class="pst-em">' + (S.visBusy ? "جارِ التحميل…" : "لم تُفعَّل إحصاءات الزيارات بعد — تواصل مع الدعم لتفعيلها.") + "</p>");
    const orders = b.filter(okSale).length, conv = v.total ? Math.round(orders / v.total * 1000) / 10 : 0;
    const t = (icon, val, lbl, sub) => '<div class="pst-vk">' + ic(icon, "pst-ki") + "<b>" + val + "</b><span>" + lbl + "</span>" + (sub ? "<small>" + sub + "</small>" : "") + "</div>";
    return card("vis", head("إحصائيات الزيارات", "أداء صفحات المنتجات وتحويل الزيارات إلى طلبات", "eye") + '<div class="pst-vg">' + t("eye", nf(v.total), "إجمالي الزيارات") + t("cal", nf(v.today), "زيارات اليوم") + t("userp", nf(v.unique || 0), "زوار جدد") + t("trend", conv + "%", "معدل التحويل", "(الطلبات ÷ الزيارات)") + "</div>");
  }
  function pagesOf(b) {
    const v = S.vis; if (!v || !v.pages) return [];
    const ad = A(), ob = {}; b.filter(okSale).forEach(o => { new Set(itemsOf(o).map(i => i.title)).forEach(t => { ob[t] = (ob[t] || 0) + 1; }); });
    return Object.keys(v.pages).map(pg => { const p = (ad.products || []).find(x => x.slug === pg), n = p ? (ob[p.title] || 0) : 0, vs = v.pages[pg]; return { pg, name: pg === "home" ? "الصفحة الرئيسية" : (p ? p.title : pg), v: vs, n, conv: p && vs ? n / vs * 100 : null }; }).sort((a, c) => c.v - a.v);
  }
  function pagesTableHtml(b) {
    const rows = pagesOf(b); if (!rows.length) return "";
    return card("pgs", head("زيارات الصفحات", "الزيارات والطلبات ونسبة التحويل لكل صفحة", "layers") + '<div class="pst-tw"><table class="pst-t"><thead><tr><th>الصفحة</th><th>الزيارات</th><th>الطلبات</th><th>التحويل</th></tr></thead><tbody>' + rows.map(x => "<tr><td class=\"pst-nm\">" + esc(x.name) + "</td><td>" + nf(x.v) + "</td><td>" + (x.conv == null ? "—" : x.n) + "</td><td>" + (x.conv == null ? "—" : x.conv.toFixed(1) + "%") + "</td></tr>").join("") + "</tbody></table></div>");
  }
  /* تبويب «الزيارات»: أكثر الصفحات زيارة (أعمدة)؛ أما جدول الصفحات (زيارات/طلبات/تحويل) ومقارنتها فتبويب «الصفحات» */
  function topHtml(b) {
    const v = S.vis; if (!v || !v.pages) return "";
    const rows = pagesOf(b).slice(0, 8).map(x => [x.name, x.v]);
    return card("top", head("أكثر الصفحات زيارة", "الصفحات الأعلى زيارات في الفترة", "eye") + barsHtml(rows));
  }
  function compareHtml(cur) {
    const ad = A(), v = S.vis, g = {}, aliases = ad._pageAliases || {};
    cur.filter(okSale).forEach(o => { let src = SRC(o); if (!src) return; src = aliases[src] || src; const seen = new Set();
      itemsOf(o).forEach(it => { const p = (it.slug && (ad.products || []).find(x => x.slug === it.slug)) || (ad.products || []).find(x => x.title === it.title); if (!p || seen.has(p.slug)) return; seen.add(p.slug); const r = ((g[p.slug] = g[p.slug] || {})[src] = g[p.slug][src] || { n: 0, rev: 0 }); r.n++; r.rev += Number(o.total) || 0; }); });
    const groups = Object.entries(g).filter(([slug, m]) => Object.keys(m).length > 1 || (ad.products || []).some(p => p.slug === slug && (p.ab || p.route)));
    const visOf = src => { if (!v || !v.pages) return null; const k = [src, src.replace(/^(lp|p)\//, ""), src.replace(/\/$/, "")].find(x => v.pages[x] != null); return k == null ? null : v.pages[k]; };
    let body = "";
    groups.forEach(([slug, m]) => { const p = (ad.products || []).find(x => x.slug === slug), ent = Object.entries(m).sort((a, c) => c[1].n - a[1].n), best = ent[0][0];
      if (groups.length > 1) body += '<tr class="pst-gh"><td colspan="5">' + esc(p ? p.title : slug) + "</td></tr>";
      ent.forEach(([src, r]) => { const vs = visOf(src), cv = vs ? r.n / vs * 100 : null;
        body += '<tr><td dir="ltr"><div class="pst-pg"><a href="/' + esc(src) + '/" target="_blank" rel="noopener" aria-label="فتح الصفحة">' + ic("ext") + "</a><span>" + esc(src) + "</span></div></td><td>" + (vs == null ? "—" : nf(vs)) + "</td><td>" + r.n + "</td><td>" + nf(r.rev) + " دج</td><td>" + (cv == null ? "—" : '<span class="pst-cv">' + cv.toFixed(1) + "%</span>") + (src === best && ent.length > 1 ? '<br><span class="pst-bst">' + ic("trophy") + "الأفضل</span>" : "") + "</td></tr>"; });
    });
    return card("cmp", head("مقارنة صفحات المنتج (أي صفحة تبيع أكثر)", "أداء الصفحات المختلفة لنفس المنتج (اختبار A/B)", "doc") + (body ? '<div class="pst-tw"><table class="pst-t pst-tc"><thead><tr><th>الصفحة</th><th>الزيارات</th><th>الطلبات</th><th>المبيعات</th><th>معدل التحويل</th></tr></thead><tbody>' + body + "</tbody></table></div>" : '<p class="pst-em">لا توجد بعد بيانات كافية — تظهر هنا حين تأتي طلبات لمنتج واحد من أكثر من صفحة.</p>'));
  }
  function barsHtml(rows) {
    if (!rows.length) return '<p class="pst-em">لا توجد بيانات كافية بعد</p>'; const mx = Math.max(...rows.map(r => r[1]));
    return '<ul class="pst-bs">' + rows.map(([l, n]) => '<li><span class="pst-bl">' + esc(l) + '</span><span class="pst-bt"><i style="width:' + Math.max(4, Math.round(n / mx * 100)) + '%"></i></span><b>' + n + "</b></li>").join("") + "</ul>";
  }
  function wilHtml(cur) { const t = {}; cur.forEach(o => { if (o.wilaya) t[o.wilaya] = (t[o.wilaya] || 0) + 1; }); return { rows: Object.entries(t).sort((a, c) => c[1] - a[1]).slice(0, 8) }; }
  function oppsHtml(b, wil) {
    const v = S.vis, ad = A(), lines = []; let low = 0;
    if (v && v.pages) {
      const ob = {}; b.filter(okSale).forEach(o => { new Set(itemsOf(o).map(i => i.title)).forEach(t => { ob[t] = (ob[t] || 0) + 1; }); });
      const ps = (ad.products || []).map(p => ({ v: v.pages[p.slug] || 0, n: ob[p.title] || 0 })).filter(x => x.v > 0), avg = ps.length ? ps.reduce((s, x) => s + x.v, 0) / ps.length : 0, tot = v.total ? b.filter(okSale).length / v.total : 0;
      low = ps.filter(x => x.v >= avg && x.v / 1 > 0 && x.n / x.v < tot * 0.6).length;
    }
    if (low) { lines.push('<li>' + ic("check") + "<span><b>" + low + "</b> منتجات تحصل على زيارات مرتفعة وتحويل منخفض.</span></li>", "<li>" + ic("check") + "<span>حسّن صفحاتها (العرض، الصور، الوصف).</span></li>"); }
    if (wil.rows.length) lines.push("<li>" + ic("check") + "<span>ركّز على الولايات الأعلى طلباً لتوسيع المبيعات.</span></li>");
    lines.push("<li>" + ic("check") + "<span>استمر بدعم المنتجات الأعلى تحويلاً.</span></li>");
    return card("opp", head("فرص لتحسين المبيعات", "اقتراحات مبنية على بياناتك", "bulb") + '<ul class="pst-op">' + lines.join("") + "</ul>");
  }

  function build() {
    const ad = A(), now = Date.now(), b = base(), k = kpis(b, now), cur = k.cur, wil = wilHtml(cur);
    const pages = [...new Set((ad.orders || []).map(SRC).filter(Boolean))].sort(), prods = (ad.products || []).slice().sort((x, y) => String(x.title).localeCompare(String(y.title), "ar"));
    const sel = (key, opts, val, icon) => '<label class="pst-sel">' + (icon ? ic(icon) : "") + '<select data-k="' + key + '" aria-label="' + key + '">' + opts.map(([v, l]) => '<option value="' + esc(v) + '"' + (String(v) === String(val) ? " selected" : "") + ">" + esc(l) + "</option>").join("") + "</select></label>";
    const filters = '<div class="pst-card pst-fl">' + sel("days", PERIODS, S.days, "cal") + sel("page", [["", "كل الصفحات"]].concat(pages.map(p => [p, p])), S.page) + sel("prod", [["", "كل المنتجات"]].concat(prods.map(p => [p.slug, p.title])), S.prod) + '<button type="button" class="pst-fb" data-reset="1" title="إعادة ضبط الفلاتر" aria-label="إعادة ضبط الفلاتر">' + ic("filter") + "</button></div>";
    const tabs = '<nav class="pst-tabs" role="tablist">' + TABS.map(([id, l, i]) => '<button type="button" role="tab" data-t="' + id + '" class="' + (S.tab === id ? "on" : "") + '">' + ic(i) + "<span>" + l + "</span></button>").join("") + "</nav>";
    const summary = card("sum", head("ملخص الأداء", "أهم مؤشرات الأداء للفترة المحددة مقارنة بالفترة السابقة", "target") + kpiHtml(k) + '<div class="pst-mid">' + donutHtml(cur) + trendHtml(b, now) + "</div>" + stripHtml(cur));
    const best = {}; cur.filter(okSale).forEach(o => itemsOf(o).forEach(it => { best[it.title] = (best[it.title] || 0) + (Number(it.qty) || 1); }));
    const secs = { sum: summary, del: deliveryHtml(cur), vis: visitsHtml(b), pgs: pagesTableHtml(b), cmp: compareHtml(cur), top: topHtml(b),
      best: card("best", head("الأكثر مبيعاً", "حسب الكمية المباعة (من الطلبات غير الملغاة)", "trophy") + barsHtml(Object.entries(best).sort((a, c) => c[1] - a[1]).slice(0, 8))),
      wil: card("wil", head("توزيع الطلبات حسب الولاية", "أكثر 8 ولايات طلباً", "pin") + barsHtml(wil.rows)), opp: oppsHtml(b, wil) };
    const show = SHOW[S.tab] || SHOW.sum, order = ["sum", "del", "vis", "top", "pgs", "cmp", "best"], bottom = show.filter(x => x === "wil" || x === "opp");
    const main = order.filter(x => show.includes(x)).map(x => secs[x]).join(""), bot = bottom.length ? '<div class="pst-two' + (bottom.length === 1 ? " one" : "") + '">' + bottom.map(x => secs[x]).join("") + "</div>" : "";
    const hdr = '<div class="pst-top"><span class="pst-ttl">' + ic("bars", "pst-gi hero") + "<div><h2>إحصائيات المنتجات</h2><p>تحليل أداء المنتجات وصفحاتها والزيارات والمبيعات</p></div></span></div>";
    return hdr + filters + tabs + main + bot;
  }
  function ensure() {
    const tab = $("tab-analytics"); if (!tab) return null; let r = $("pst");
    if (!r) { [...tab.children].forEach(c => { if (!c.classList.contains("pghead")) c.remove(); }); r = document.createElement("div"); r.id = "pst"; tab.appendChild(r); r.addEventListener("change", onChange); r.addEventListener("click", onClick); }
    return r;
  }
  /* صفحات قديمة أُوقفت وحُوّلت إلى الصفحة الحالية (assets/data/page-aliases.json): تُدمج طلباتها في صفحة واحدة؛ يُحمَّل الملف مرة ثم يُعاد الرسم */
  function loadAliases() {
    const ad = A(); if (!ad || ad._pageAliases !== undefined) return; ad._pageAliases = null;
    fetch("assets/data/page-aliases.json?t=" + Date.now(), { cache: "no-store" }).then(r => r.ok ? r.json() : null).then(j => { if (j && typeof j === "object") { delete j._doc; ad._pageAliases = j; try { render(); } catch (e) { } } }).catch(() => { });
  }
  function render() {
    loadAliases();
    const r = ensure(); if (!r) return; const y = window.scrollY, tabsEl = r.querySelector(".pst-tabs"), sl = tabsEl ? tabsEl.scrollLeft : 0;
    try { r.innerHTML = build(); } catch (e) { console.warn("pstats", e); r.innerHTML = '<p class="pst-em">تعذّر عرض الإحصائيات.</p>'; }
    const t2 = r.querySelector(".pst-tabs"); if (t2 && sl) t2.scrollLeft = sl; if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
  }
  function onChange(e) {
    const s = e.target.closest && e.target.closest("select[data-k]"); if (!s) return; const k = s.dataset.k; S[k] = k === "days" ? Number(s.value) || 0 : s.value; render();
  }
  function onClick(e) {
    const t = e.target.closest && e.target.closest("[data-t],[data-reset],[data-info]"); if (!t) return;
    if (t.dataset.t) { S.tab = t.dataset.t; render(); }
    else if (t.dataset.reset) { S.days = 30; S.page = ""; S.prod = ""; render(); }
    else if (t.dataset.info) { try { toast(AdminI18n.t(INFO[t.dataset.info])); } catch (_) { try { toast(INFO[t.dataset.info]); } catch (__) { } } }
  }
  async function loadVisits() {
    S.visBusy = true; render();
    try { const r = await API.analytics(A().key); S.vis = r && r.ok ? r : null; } catch (e) { S.vis = null; }
    S.visBusy = false; render();
  }
  function chip(host) {
    const h = host && host.querySelector(":scope > .pghead"); if (!h || h.querySelector(".pst-chip")) return;
    const c = document.createElement("span"); c.className = "pst-chip"; c.innerHTML = ic("cube") + "<span>المنتجات</span>"; h.appendChild(c);
  }
  function hook() {
    if (typeof Admin === "undefined" || Admin.__pstHook) return false; Admin.__pstHook = 1;
    Admin.renderAnalytics = function () { render(); }; Admin.renderVisits = function () { return loadVisits(); };
    const o = Admin.tab; Admin.tab = function (t, btn) { const r = o.call(this, t, btn); if (t === "analytics") [60, 500, 1500].forEach(ms => setTimeout(() => { try { chip($("tab-analytics")); } catch (e) { } }, ms)); return r; };
    return true;
  }
  (function init() { let n = 0; const iv = setInterval(() => { if (hook() || ++n > 60) clearInterval(iv); }, 400); document.addEventListener("DOMContentLoaded", hook); })();
  return { S, render, build, loadVisits };
})();
