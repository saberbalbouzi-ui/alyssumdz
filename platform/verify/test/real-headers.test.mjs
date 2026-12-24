/* بنية رسالة BaridiMob كما وصلت فعلاً (ترويسات خام من صاحب المنتج، 2026-12-20): موقَّعة DKIM من poste.dz (selector=postedkim، rsa-sha256،
   c=relaxed/relaxed، h=date:from:to:message-id:subject:mime-version:content-type، بلا l=)، وجسمها quoted-printable («Op=C3=A9ration»)،
   وDate بصيغة «+0100 (CET)»، والموضوع RFC2047 («Re=C3=A7u»)، وCTE غير موقَّع. الاختبار يعيد بناء هذه البنية بمفتاح اختباري (المفتاح الحقيقي في DNS غير متاح هنا)،
   فيختبر المنطق على البنية الحقيقية لا على صيغة افتراضية. التحقق من بصمة الجسم الحقيقية bh تمّ يدوياً مرة (مطابقة)، ولا يدخل المستودع لأن الترويسات تحمل بريداً شخصياً.
   الصدق: توقيع هذه الرسالة الحقيقي نفسه لم يُتحقَّق منه بالمفتاح العام (لا DNS هنا). */
import { Tally, makeEnv, makeDkimKey, seedMerchant, newOrder, driveBuyer, mailAddr, buildSigned } from "./_harness.mjs";
import { ingestEmail } from "../src/engine/email.js";
const t = Tally("real-headers");
const RIP = "00799999004027432155", key = await makeDkimKey("poste.dz", "postedkim");
const SIGNED = ["date", "from", "to", "message-id", "subject", "mime-version", "content-type"];   // h= الحقيقية
const qpBody = (o = {}) => `Montant: ${o.amount ?? "10000.00"}\r\nTarget account/card number: ${o.rip ?? RIP}\r\nIdentifiant de la transaction: ${o.txid ?? "012951503108"}\r\nMonnaie de l'Op=C3=A9ration: ${o.cur ?? "DZD"}`;
const dayN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], monN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], p2 = (n) => String(n).padStart(2, "0");
const cet = (ms) => { const d = new Date(ms + 3600_000); return `${dayN[d.getUTCDay()]}, ${p2(d.getUTCDate())} ${monN[d.getUTCMonth()]} ${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} +0100 (CET)`; };
async function setup() {
  const env = await makeEnv({ dnsMap: { [key.dnsName]: [key.txt] }, trustedDomains: ["poste.dz"] }), m = await seedMerchant(env, { ripAcc: RIP });
  const o = await newOrder(env, m, { amount_dzd: "10000.00" }), pay = await driveBuyer(env, o.token); if (!pay.pay) throw new Error(JSON.stringify(pay));
  const order = env.q("SELECT * FROM vf_orders WHERE id=?", o.id); return { env, o, order, to: mailAddr(env, order), st: () => env.q("SELECT * FROM vf_orders WHERE id=?", o.id) };
}
/** الرسالة بترتيب الترويسات الحقيقي؛ CTE ترويسة غير موقَّعة */
const real = (S, { body = qpBody(), to = "buyer@gmail.com", signed = SIGNED, tamperBody = null } = {}) => buildSigned({
  headers: { Date: cet(S.env.clock.t + 20_000), From: "baridimob@poste.dz", To: to, "Message-ID": "<497998290.5030988.1797802379089@apmail-smtp.poste.dz>", Subject: "=?UTF-8?Q?Re=C3=A7u_pour_virement?=", "MIME-Version": "1.0", "X-TNEFEvaluated": "1", "Content-Transfer-Encoding": "quoted-printable", "Content-Type": "text/plain; charset=UTF-8" },
  body, key, signed, tamperBody });

/* 1) الأصل المباشر إلى بريد الإثبات: يُؤكَّد، رغم QP والمنطقة (CET) والموضوع المشفّر */
{ const S = await setup(); const raw = await real(S, { to: S.to }); const r = await ingestEmail(S.env.ctx, { to: S.to, raw });
  t.eq("real structure (QP body, CET date, RFC2047 subject, selector postedkim) → confirmed", r.status, "confirmed", r); t.eq("state", S.st().state, "TRANSFER_CONFIRMED");
  const ev = S.env.q("SELECT * FROM vf_orders WHERE id=?", S.o.id); t.ok("transfer time taken from the Date header (+0100), within the window", ev.transfer_at > 0 && Math.abs(ev.transfer_at - Math.floor((S.env.clock.t + 20_000) / 1000)) <= 1, ev.transfer_at); }

/* 2) رسالة أصلية مُعاد توجيهها كمرفق message/rfc822: التوقيع الأصلي يبقى صالحاً (To الأصلي هو المشتري، والبريد المؤقت في المغلّف) */
{ const S = await setup(); const orig = new TextDecoder().decode(await real(S)); const outer = `From: buyer@gmail.com\r\nTo: ${S.to}\r\nSubject: Fwd: Reçu pour virement\r\nDate: ${cet(S.env.clock.t + 40_000)}\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="B1"\r\n\r\n--B1\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nvoir pièce jointe\r\n--B1\r\nContent-Type: message/rfc822\r\nContent-Disposition: attachment; filename="Reçu pour virement.eml"\r\n\r\n${orig}\r\n--B1--\r\n`;
  const r = await ingestEmail(S.env.ctx, { to: S.to, raw: new TextEncoder().encode(outer) }); t.eq("forward-as-attachment of the real structure → confirmed", r.status, "confirmed", r); }

/* 3) الجسم المعدَّل بعد التوقيع (مبلغ مختلف) يكسر bh فلا يُؤكَّد حتى لو بدا الجسم صحيحاً */
{ const S = await setup(); const raw = await real(S, { to: S.to, tamperBody: qpBody({ amount: "100000.00" }) }); const r = await ingestEmail(S.env.ctx, { to: S.to, raw });
  t.ok("body altered after signing (10000→100000) → NOT confirmed", r.status !== "confirmed" && S.st().state !== "TRANSFER_CONFIRMED", r); }

/* 4) توقيع لا يغطي Date: يؤكَّد رغم ذلك لأن Date ليس شرط الأصالة، لكنّ From إلزامي: توقيع بلا from مرفوض */
{ const S = await setup(); const raw = await real(S, { to: S.to, signed: ["date", "to", "message-id", "subject", "mime-version", "content-type"] }); const r = await ingestEmail(S.env.ctx, { to: S.to, raw }); t.ok("signature not covering From → NOT confirmed", r.status !== "confirmed", r); }

/* 5) الأصالة والمحتوى: مبلغ أقل، مستفيد آخر، معرف مكرر */
for (const [n, o, reason] of [["amount less", { amount: "9999.00" }, "amount_less"], ["wrong beneficiary", { rip: "00799999001234567890" }, "beneficiary_mismatch"]]) {
  const S = await setup(); const r = await ingestEmail(S.env.ctx, { to: S.to, raw: await real(S, { to: S.to, body: qpBody(o) }) }); t.ok(`${n} (signed by poste.dz) → rejected (${reason})`, r.status === "rejected" && r.reasons.includes(reason), r); }
{ const S = await setup(); const r1 = await ingestEmail(S.env.ctx, { to: S.to, raw: await real(S, { to: S.to }) });
  t.eq("first use confirmed", r1.status, "confirmed"); const again = await ingestEmail(S.env.ctx, { to: S.to, raw: await real(S, { to: S.to }) }); t.ok("same message again → no second confirmation (replay/duplicate)", again.status !== "confirmed", again); }
t.done();
