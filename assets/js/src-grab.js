/* ملتقِط الصفحة المفتوحة لـ«ماسح المنتجات المربحة»: دالة واحدة مستقلة (لا تعتمد على أي شيء خارجها) تُحقَن في زر المفضلة أو إضافة المتصفح
   وتقرأ DOM الصفحة التي فتحتَها أنت بنفسك (AliExpress / Amazon / Ouedkniss وغيرها) فتُرجع كائناً صغيراً:
   {v:1, t:"product", name, price, cur, rating, sales, weight, feedback, url, host, miss:[…]}  أو  {t:"market", prices:[…], n, q, url}.
   لا شبكة ولا حقول خاصة: تقرأ ما يظهر على الصفحة فقط؛ الحقول الناقصة تُذكر في miss ليكملها المستخدم.
   المحدّدات مبنية على هيكل الصفحات المعروف (JSON-LD أولاً ثم عناصر الموقع) وقد تتغير مع تحديثات المواقع. الاختبار: scripts/test-src-grab.js */
function srcGrab(d, l) {
  var h = String(l.hostname || ""), o = { v: 1, t: "product", host: h, url: String(l.href || "").split("#")[0].slice(0, 300), name: "", price: 0, cur: "", rating: 0, sales: 0, weight: 0, feedback: 0, miss: [] };
  var q = function (s) { try { return d.querySelector(s); } catch (e) { return null; } };
  var qa = function (s) { try { return Array.prototype.slice.call(d.querySelectorAll(s)); } catch (e) { return []; } };
  var tx = function (e) { return e ? String(e.textContent || "").replace(/\s+/g, " ").trim() : ""; };
  var meta = function (k) { var e = q('meta[property="' + k + '"],meta[name="' + k + '"]'); return e ? String(e.getAttribute("content") || "").trim() : ""; };
  /* «1 234,56» «12.34» «1,234.50» «1.234» ← رقم؛ آخر فاصل يُعدّ عشرياً إن تبعه رقمان فأقل */
  var pn = function (s) {
    var m = String(s || "").match(/\d[\d\s\u00a0.,]*/); if (!m) return 0; var t = m[0].replace(/[\s\u00a0]/g, "").replace(/[.,]+$/, ""), a = t.lastIndexOf("."), b = t.lastIndexOf(",");
    if (a > -1 && b > -1) { var k = Math.max(a, b); t = t.slice(0, k).replace(/[.,]/g, "") + "." + t.slice(k + 1); }
    else if (b > -1) t = /,\d{1,2}$/.test(t) ? t.replace(",", ".") : t.replace(/,/g, "");
    else if (a > -1 && t.split(".").length > 2) t = t.replace(/\./g, "");
    return parseFloat(t) || 0;
  };
  var cu = function (s) { s = String(s || ""); return /AED|د\.إ|dirham/i.test(s) ? "AED" : /DA\b|DZD|دج|د\.ج/i.test(s) ? "DZD" : /€|EUR/i.test(s) ? "EUR" : /\$|USD|US\s?\$/i.test(s) ? "USD" : ""; };
  var kmb = function (s) { var m = String(s || "").replace(/\s/g, "").match(/([\d.,]+)\s*([kKmM+]?)/); if (!m) return 0; var n = pn(m[1]); return Math.round(/k/i.test(m[2]) ? n * 1000 : /m/i.test(m[2]) ? n * 1e6 : n); };
  var wg = function (s) { var m = String(s || "").match(/(\d+(?:[.,]\d+)?)\s*(kg|kilogram|kilo|g\b|gr\b|gram|grams|grammes|lbs?|pounds?|oz|ounces?)/i); if (!m) return 0; var n = parseFloat(m[1].replace(",", ".")), u = m[2].toLowerCase(); return Math.round(/^k/.test(u) ? n * 1000 : /^(lb|pound)/.test(u) ? n * 453.6 : /^(oz|ounce)/.test(u) ? n * 28.35 : n); };
  var bt = function () { var b = d.body; return b ? String(b.innerText || b.textContent || "").replace(/[ \t]+/g, " ") : ""; };
  var ld = function () {
    var out = null; qa('script[type="application/ld+json"]').forEach(function (s) {
      if (out) return; var j; try { j = JSON.parse(s.textContent); } catch (e) { return; }
      var all = [].concat(j && j["@graph"] ? j["@graph"] : j); all.forEach(function (x) { if (out || !x) return; var t = [].concat(x["@type"] || []).join(" "); if (/Product/i.test(t)) out = x; });
    }); return out;
  };

  /* ───── Ouedkniss: صفحة نتائج/إعلان ← أسعار الإعلانات بالدينار (الوحدات الأخرى لا تُعتمد) ───── */
  if (/ouedkniss/i.test(h)) {
    var seen = [], ps = [];
    qa("div,span,p,strong,b").forEach(function (e) { if (e.children && e.children.length) return; var t = tx(e); if (t.length > 22 || !/^[\d\s.,\u00a0]+(DA|دج|د\.ج)$/i.test(t)) return; var v = pn(t); if (v >= 200 && v < 5e8) { var k = t + "|" + (e.parentNode && e.parentNode.tagName); ps.push(v); seen.push(k); } });
    var u = String(l.search || ""), kw = (u.match(/[?&]keywords=([^&]+)/) || [])[1]; try { kw = kw ? decodeURIComponent(kw.replace(/\+/g, " ")) : ""; } catch (e) { kw = ""; }
    o.t = "market"; o.prices = ps.slice(0, 40); o.n = ps.length; o.q = (kw || tx(q("h1")) || "").slice(0, 80); delete o.price; if (!ps.length) o.miss.push("prices"); return o;
  }

  /* ───── Amazon ───── */
  if (/amazon\./i.test(h)) {
    o.name = tx(q("#productTitle")) || meta("og:title"); var pe = q(".a-price .a-offscreen") || q("#priceblock_ourprice") || q("#priceblock_dealprice") || q("#corePrice_feature_div .a-offscreen");
    var pt = tx(pe) || (pe && pe.getAttribute("textContent")) || ""; o.price = pn(pt); o.cur = cu(pt) || cu(tx(q("#corePrice_feature_div")));
    var ra = q("#acrPopover"), rt = ra ? (ra.getAttribute("title") || tx(ra)) : tx(q("span.a-icon-alt")); o.rating = pn(String(rt).replace(",", ".")) || 0; if (o.rating > 5) o.rating = 0;
    o.sales = kmb(tx(q("#acrCustomerReviewText")).replace(/[()]/g, ""));
    var ds = tx(q("#detailBullets_feature_div")) + " " + tx(q("#productDetails_techSpec_section_1")) + " " + tx(q("#productDetails_detailBullets_sections1")) + " " + tx(q("#prodDetails")); var wm = ds.match(/(?:Item Weight|Poids de l.article|Weight|Poids|وزن)[^0-9]{0,40}(\d[\d.,]*\s*[A-Za-zé]+)/i); o.weight = wm ? wg(wm[1]) : 0;
    o.feedback = 0;
  } else {
    /* ───── AliExpress وغيرها: JSON-LD أولاً ثم عناصر الصفحة ───── */
    var p = ld(), of;
    if (p) { o.name = String(p.name || "").slice(0, 200); of = [].concat(p.offers || [])[0] || {}; o.price = pn(of.price || of.lowPrice || ""); o.cur = String(of.priceCurrency || "").toUpperCase().replace(/^US$/, "USD"); var ar = p.aggregateRating || {}; o.rating = pn(ar.ratingValue || ""); o.sales = pn(ar.reviewCount || ar.ratingCount || ""); if (p.weight) o.weight = wg(typeof p.weight === "object" ? (p.weight.value || "") + " " + (p.weight.unitCode || "") : p.weight); }
    if (!o.name) o.name = tx(q("h1")) || meta("og:title") || String(d.title || "");
    if (!o.price) { o.price = pn(meta("product:price:amount") || meta("og:price:amount")); o.cur = o.cur || String(meta("product:price:currency") || meta("og:price:currency")).toUpperCase(); }
    if (!o.price) { var pe2 = qa('[class*="price-default--current"],[class*="Price--current"],[class*="uniform-banner-box-price"],[class*="product-price-current"],[class*="price--current"],[class*="Price_Price"],[class*="price"]').filter(function (e) { return /\d/.test(tx(e)) && tx(e).length < 40; })[0]; var t2 = tx(pe2); o.price = pn(t2); o.cur = o.cur || cu(t2); }
    if (!o.rating) { var re = q('[class*="reviewer--rating"],[class*="rating--"] strong,[class*="evaluation--rating"],[class*="Rating"] [class*="average"]'); o.rating = pn(tx(re).replace(",", ".")); if (o.rating > 5) o.rating = 0; }
    if (!o.sales) { var sm = bt().match(/([\d.,]+\s*[kK+]*)\s*\+?\s*(sold|vendus?|vendu|مباع|مبيع)/i); if (sm) o.sales = kmb(sm[1]); }
    if (!o.weight) { var wm2 = bt().match(/(?:Weight|Poids|وزن)[^0-9]{0,30}(\d[\d.,]*\s*(?:kg|g|gr|grams?)\b)/i); if (wm2) o.weight = wg(wm2[1]); }
    var fb = bt().match(/(\d{2,3}(?:[.,]\d+)?)\s*%\s*(?:positive|positifs?|إيجابي|feedback)/i); if (fb) o.feedback = pn(fb[1]);
  }
  o.name = String(o.name || "").slice(0, 160); if (o.cur === "") o.cur = cu(tx(q("[class*=price]")));
  ["name", "price", "rating", "sales", "weight"].forEach(function (k) { if (!o[k]) o.miss.push(k); });
  return o;
}
if (typeof module !== "undefined" && module.exports) module.exports = srcGrab;
