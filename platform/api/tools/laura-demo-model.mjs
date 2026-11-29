/* نموذج عرض محلي (HTTP بنفس بروتوكول generateContent وstreamGenerateContent): مخطِّط بقواعد كلمات مفتاحية متعدد الخطوات للعربية والدارجة (عربية/لاتينية) والفرنسية.
   ⚠ ليس نموذجاً لغوياً ولا ذكاءً حقيقياً: يخدم عرض الدورة الكاملة محلياً (الأدوات والموافقة والتنفيذ حقيقية؛ الفهم والصياغة قوالب). في الإنتاج يحلّ محلّه النموذج الحقيقي عبر LAURA_LLM_KEY.
   أي طلب لا يطابق مخطِّط العرض يُفوَّض إلى المحاكاة العامة (test/_mock_llm.mjs). الرد النصي يُبثّ أجزاءً صغيرة بتأخير قصير ليُرى التدفّق. */
import http from "node:http";
import { createMock } from "../test/_mock_llm.mjs";
const has = (t, ...ws) => ws.some((w) => (w instanceof RegExp ? w.test(t) : t.includes(w)));
const langOf = (t) => (/[؀-ۿ]/.test(t) ? (has(t, /(شحال|واش|علاش|بزاف|راهي|ديري|دير|كيفاش|نخدم|هادي|ماشي|ديرلي)/) ? "dz" : "ar") : has(t, /\b(ventes?|aujourd|produits?|offre|cr[ée]e|analyse|vendus?|meilleur|premier)\b/i) ? "fr" : "dz");
const num = (n) => Number(n ?? 0).toLocaleString("en-US").replace(/,/g, " ");
const isDemo = (q) => { const x = q.toLowerCase(); return has(x, "مبيعات", "ventes", "mabi3at", "lmabi3at", "bi3") && has(x, "أكثر", "اكثر", "الأكثر", "meilleur", "plus vendu", "ahsen", "akther", "top", "best") && has(x, "عرض", "offre", "3ard", "offer"); };
const periodOf = (q) => (has(q.toLowerCase(), "اليوم", "aujourd", "lyoum", "lyum", "today") ? "today" : has(q.toLowerCase(), "شهر", "mois", "30") ? "30d" : "7d");
const PER = { ar: { today: "اليوم", "7d": "آخر 7 أيام", "30d": "آخر 30 يوماً", all: "الكل" }, fr: { today: "aujourd'hui", "7d": "7 derniers jours", "30d": "30 derniers jours", all: "tout" }, dz: { today: "lyoum", "7d": "akher 7 ayam", "30d": "akher 30 yom", all: "kolchi" } };
function compose(L, per, sales, top, offer) {
  const p = top?.products?.[0], title = p?.title || p?.slug, list = (top?.products ?? []).map((x, i) => `${i + 1}) ${x.title || x.slug} — ${x.units}`).join(L === "fr" ? " ; " : "، ");
  const save = offer ? offer.qty * (p.price_dzd ?? 0) - offer.price : 0;
  if (L === "fr") return `Ventes (${PER.fr[per]}) : ${sales.orders} commande(s) pour ${num(sales.revenue_dzd)} DA (panier moyen ${num(sales.avg_order_dzd)} DA).\nProduits les plus vendus : ${list || "aucun"}.\n` + (offer ? `Ma proposition pour « ${title} » : ${offer.qty} pièces à ${num(offer.price)} DA au lieu de ${num(offer.qty * p.price_dzd)} DA (le client économise ${num(save)} DA). Je n'exécute rien sans votre approbation — appuyez sur « Approuver ».` : "Pas assez de ventes pour proposer une offre.");
  if (L === "dz") return `Lmabi3at (${PER.dz[per]}): ${sales.orders} commande b ${num(sales.revenue_dzd)} DA (moyenne ${num(sales.avg_order_dzd)} DA).\nAkther lmontajat mabi3a: ${list || "walo"}.\n` + (offer ? `L'iqtirah ta3i 3la «${title}»: ${offer.qty} qta3 b ${num(offer.price)} DA bedl ${num(offer.qty * p.price_dzd)} DA (zboun yweffer ${num(save)} DA). Ma nnefedh walo 9bel ma twafe9 — dos 3la «موافقة وتنفيذ».` : "Ma kafach mabi3at bach nqtarah 3ard.");
  return `مبيعات ${PER.ar[per]}: ${sales.orders} طلب بإيراد ${num(sales.revenue_dzd)} دج (متوسط الطلب ${num(sales.avg_order_dzd)} دج).\nالأكثر مبيعاً: ${list || "لا شيء"}.\n` + (offer ? `اقتراحي لعرض «${title}»: ${offer.qty} قطع بـ${num(offer.price)} دج بدل ${num(offer.qty * p.price_dzd)} دج (يوفّر الزبون ${num(save)} دج). لن أنفّذ شيئاً قبل موافقتك — اضغط «موافقة وتنفيذ».` : "لا مبيعات كافية لاقتراح عرض.");
}
export function createDemoModel() {
  const base = createMock(), state = { calls: 0 };
  /* يعيد {calls:[{name,args}]} أو {text} أو null (تفويض للمحاكاة العامة) */
  function plan(body) {
    const cs = body.contents ?? [], declared = new Set((body.tools?.[0]?.functionDeclarations ?? []).map((d) => d.name));
    let li = -1; cs.forEach((c, i) => { if (c.role === "user" && c.parts?.some((p) => typeof p.text === "string")) li = i; }); if (li < 0) return null;
    const q = cs[li].parts.find((p) => typeof p.text === "string").text; if (!isDemo(q)) return null; const L = langOf(q), per = periodOf(q), turn = cs.slice(li + 1);
    const resp = {}; for (const c of turn) for (const p of c.parts ?? []) if (p.functionResponse) resp[p.functionResponse.name] = p.functionResponse.response?.result ?? p.functionResponse.response;
    const need = ["sales_summary", "top_products", "product_set_offer"]; if (!need.every((n) => declared.has(n))) return { text: L === "fr" ? "Je n'ai pas les outils ou les droits nécessaires pour cette demande." : L === "dz" ? "Ma 3andich s-salahiya wla l'outil l had talab." : "لا أملك الأدوات أو الصلاحية اللازمة لهذا الطلب." };
    if (!resp.sales_summary) return { calls: [{ name: "sales_summary", args: { period: per } }] };
    if (!resp.top_products) return { calls: [{ name: "top_products", args: { period: per === "today" ? "all" : per, limit: 3 } }] };
    const top = resp.top_products, p = top?.products?.[0];
    if (!p || !p.price_dzd) return { text: compose(L, per, resp.sales_summary, top, null) };
    const qty = 2, price = Math.max(1, Math.round((qty * p.price_dzd * 0.9) / 50) * 50);
    if (!resp.product_set_offer) return { calls: [{ name: "product_set_offer", args: { slug: p.slug, qty, price } }], pre: L === "fr" ? "Je prépare une offre sur le produit le plus vendu…" : L === "dz" ? "Nwajed 3ard 3la akther montaj mabi3a…" : "أجهّز عرضاً على المنتج الأول…" };
    return { text: compose(L, per, resp.sales_summary, top, { qty, price }) };
  }
  const handler = async (url, init) => {
    const body = JSON.parse(init.body), pl = plan(body); if (!pl) return base.handler(url, init);
    const hdr = Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])); if (hdr["x-goog-api-key"] !== "mock-key") return [401, { error: { code: 401 } }];
    state.calls++; const parts = pl.calls ? [...(pl.pre ? [{ text: pl.pre }] : []), ...pl.calls.map((c) => ({ functionCall: c }))] : [{ text: pl.text }];
    return [200, { candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 200, candidatesTokenCount: 80 } }];
  };
  return { handler, base, state };
}
export function startDemoModel(port = 8799, { chunk = 5, delayMs = 28 } = {}) {
  const demo = createDemoModel(), mock = demo.base;
  const srv = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c); const body = Buffer.concat(chunks).toString("utf8");
    if (req.url === "/__ctl") { const j = JSON.parse(body || "{}"); if ("fail" in j) mock.fail = j.fail; if ("loop" in j) mock.loop = !!j.loop; if ("delay" in j) mock.delay = +j.delay || 0; res.end("ok"); return; }
    if (req.url === "/__calls") { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ n: mock.calls.length + demo.state.calls })); return; }
    const ac = new AbortController(); req.on("close", () => ac.abort());
    try {
      const r = await demo.handler("http://" + req.headers.host + req.url, { method: req.method, headers: req.headers, body, signal: ac.signal });
      if (!/streamGenerateContent/.test(req.url) || r[0] !== 200 || !r[1]?.candidates) { res.statusCode = r[0]; res.setHeader("content-type", "application/json"); res.end(typeof r[1] === "string" ? r[1] : JSON.stringify(r[1])); return; }
      res.statusCode = 200; res.setHeader("content-type", "text/event-stream"); res.setHeader("cache-control", "no-store"); const ps = r[1].candidates[0].content.parts, w = (o) => res.write("data: " + JSON.stringify(o) + "\r\n\r\n");
      for (const p of ps) { if (typeof p.text === "string") { for (let i = 0; i < p.text.length; i += chunk) { w({ candidates: [{ content: { role: "model", parts: [{ text: p.text.slice(i, i + chunk) }] } }] }); await new Promise((k) => setTimeout(k, delayMs)); } } else w({ candidates: [{ content: { role: "model", parts: [p] } }] }); }
      w({ candidates: [{ content: { role: "model", parts: [] }, finishReason: "STOP" }], usageMetadata: r[1].usageMetadata }); res.end();
    } catch { res.destroy(); }
  });
  return new Promise((ok) => srv.listen(port, "127.0.0.1", () => ok({ srv, mock, port })));
}
