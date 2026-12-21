/** استعلام TXT عبر DNS-over-HTTPS (الإنتاج). يُحقن في السياق ليُستبدل بمحاكاة في الاختبار. نتائج مخزّنة لمدة الطلب. */
export function dohTxt(fetchFn, url = "https://cloudflare-dns.com/dns-query") {
  const memo = new Map();
  return async (name) => {
    const k = String(name).toLowerCase(); if (!/^[a-z0-9._-]+$/.test(k) || k.length > 253) return [];
    if (memo.has(k)) return memo.get(k);
    const r = await fetchFn(`${url}?name=${encodeURIComponent(k)}&type=TXT`, { headers: { accept: "application/dns-json" } });
    if (!r || r.status !== 200) throw new Error("dns_unavailable");
    const j = JSON.parse(await r.text()), out = (j.Answer ?? []).filter((a) => a.type === 16).map((a) => String(a.data).replace(/^"|"$/g, "").replace(/"\s*"/g, ""));
    memo.set(k, out); return out;
  };
}
