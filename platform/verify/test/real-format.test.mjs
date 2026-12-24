/* الصيغة الحقيقية لرسالة BaridiMob (لقطة مرجعية من صاحب المنتج): الموضوع «Reçu pour virement» من baridimob@poste.dz،
   أربعة أسطر نصية فقط وبلا تاريخ في الجسم. يختبر المحلل والمحرك على هذه الصيغة، ومسارات التحويل (مباشر / مرفق / مضمَّن).
   الصدق: لم نرَ الترويسات الخام الحقيقية (هل يوقّع poste.dz بـDKIM وبأي ترويسات)؛ التوقيعات هنا RSA حقيقية بمفتاح اختباري. */
import { Tally, makeEnv, makeDkimKey, seedMerchant, newOrder, driveBuyer, mailAddr, buildSigned, mailHeaders, plainMail } from "./_harness.mjs";
import { ingestEmail } from "../src/engine/email.js";
import { extractTransfer } from "../src/mail/baridimob.js";
import { enc } from "../src/lib/util.js";
const t = Tally("real-format");
const RIP = "00799999004027432155";
const REAL_BODY = (o = {}) => `Montant: ${o.amount ?? "10000.00"}\r\nTarget account/card number: ${o.rip ?? RIP}\r\nIdentifiant de la transaction: ${o.txid ?? "012951503108"}\r\nMonnaie de l'Opération: ${o.cur ?? "DZD"}\r\n`;

/* 1) المحلل على النص الحقيقي حرفياً */
{ const r = extractTransfer(REAL_BODY()); t.ok("real body parsed completely (no date in body)", r.complete && r.fields.txid === "012951503108" && r.fields.amount_minor === 1000000 && r.fields.currency === "DZD" && r.fields.beneficiary === RIP, r);
  t.eq("amount with dot decimal and no currency sign", extractTransfer(REAL_BODY({ amount: "1250.50" })).fields.amount_minor, 125050);
  t.eq("currency other than DZD is read as such", extractTransfer(REAL_BODY({ cur: "EUR" })).fields.currency, "EUR");
  t.ok("body tolerates LF only / trailing spaces", extractTransfer(REAL_BODY().replace(/\r/g, "") + "  \n").complete && extractTransfer("  " + REAL_BODY().replace(/\r\n/g, "  \r\n")).complete); }

const key = await makeDkimKey("poste.dz");           // نطاق المرسل الحقيقي
async function setup(over = {}) {
  const env = await makeEnv({ dnsMap: { [key.dnsName]: [key.txt] }, trustedDomains: ["poste.dz"] }), m = await seedMerchant(env, { ripAcc: RIP });
  const o = await newOrder(env, m, { amount_dzd: "10000.00", ...over }), pay = await driveBuyer(env, o.token); if (!pay.pay) throw new Error(JSON.stringify(pay));
  const order = env.q("SELECT * FROM vf_orders WHERE id=?", o.id); return { env, o, to: mailAddr(env, order), st: () => env.q("SELECT * FROM vf_orders WHERE id=?", o.id) };
}
const gm = (env) => new Date(env.clock.t + 20_000).toUTCString();
/** الرسالة الأصلية كما ترسلها BaridiMob للمستخدم (موقَّعة poste.dz) */
const original = (S, b = REAL_BODY(), from = "baridimob@poste.dz") => buildSigned({ headers: mailHeaders({ from, to: "buyer@gmail.com", subject: "Reçu pour virement", date: gm(S.env), ct: "text/plain; charset=UTF-8" }), body: b, key });

/* 2) وصولها مباشرة (مثلاً توجيه بقاعدة تحويل آلي يحفظ التوقيع) */
{ const S = await setup(); const raw = await original(S).then((u8) => new TextDecoder().decode(u8).replace(/^(To: ).*$/m, "$1" + S.to));
  /* تغيير To يكسر التوقيع إن كان موقَّعاً؛ نعيد توقيعها صحيحة إلى عنوان الإثبات مباشرة */
  const direct = await buildSigned({ headers: mailHeaders({ from: "baridimob@poste.dz", to: S.to, subject: "Reçu pour virement", date: gm(S.env), ct: "text/plain; charset=UTF-8" }), body: REAL_BODY(), key });
  const r = await ingestEmail(S.env.ctx, { to: S.to, raw: direct }); t.eq("real-format direct, DKIM poste.dz → confirmed", r.status, "confirmed", r); t.eq("state", S.st().state, "TRANSFER_CONFIRMED");
  t.ok("transfer time came from the Date header (no date in body)", S.env.q("SELECT transfer_at FROM vf_orders WHERE id=?", S.o.id).transfer_at > 0); }

/* 3) فروق المحتوى */
for (const [name, b, reason] of [["amount less", REAL_BODY({ amount: "9999.00" }), "amount_less"], ["amount greater", REAL_BODY({ amount: "10000.01" }), "amount_greater"], ["wrong beneficiary", REAL_BODY({ rip: "00799999001234567890" }), "beneficiary_mismatch"], ["wrong currency", REAL_BODY({ cur: "EUR" }), "currency_mismatch"]]) {
  const S = await setup(); const raw = await buildSigned({ headers: mailHeaders({ from: "baridimob@poste.dz", to: S.to, subject: "Reçu pour virement", date: gm(S.env), ct: "text/plain; charset=UTF-8" }), body: b, key });
  const r = await ingestEmail(S.env.ctx, { to: S.to, raw }); t.ok(`${name} → rejected (${reason})`, r.status === "rejected" && r.reasons.includes(reason) && S.st().state !== "TRANSFER_CONFIRMED", r); }
{ const S = await setup(); const raw = await buildSigned({ headers: mailHeaders({ from: "baridimob@poste.dz", to: S.to, subject: "Reçu pour virement", date: gm(S.env), ct: "text/plain; charset=UTF-8" }), body: REAL_BODY().replace(/Montant.*\r\n/, ""), key });
  const r = await ingestEmail(S.env.ctx, { to: S.to, raw }); t.ok("missing amount → review (parse_failed), never auto-confirm", r.status !== "confirmed" && S.st().state !== "TRANSFER_CONFIRMED", r); }

/* 4) التوجيه من المشتري (الواقع: الرسالة تصله هو ثم يوجّهها) */
{ // أ) توجيه كمرفق .eml/message/rfc822: توقيع poste.dz الأصلي يبقى صالحاً
  const S = await setup(); const orig = await original(S), b = "BNDRY" + Math.random().toString(36).slice(2);
  const outer = enc.encode(["From: Buyer <buyer@gmail.com>", `To: ${S.to}`, "Subject: Fwd: Reçu pour virement", `Date: ${gm(S.env)}`, "MIME-Version: 1.0", `Content-Type: multipart/mixed; boundary="${b}"`, "", `--${b}`, "Content-Type: text/plain; charset=UTF-8", "", "voir pièce jointe", `--${b}`, "Content-Type: message/rfc822", "Content-Disposition: attachment; filename=\"Reçu pour virement.eml\"", "", new TextDecoder().decode(orig), `--${b}--`, ""].join("\r\n"));
  const r = await ingestEmail(S.env.ctx, { to: S.to, raw: outer }); t.eq("forwarded AS ATTACHMENT keeps poste.dz DKIM → confirmed", r.status, "confirmed", r); }
{ // ب) توجيه مضمَّن (Gmail للجوال): لا يحمل إلا توقيع بريد المشتري، أما محتوى poste.dz فمقتبس نصاً
  const S = await setup(); const gkey = await makeDkimKey("gmail.com");
  const quoted = `---------- Forwarded message ---------\r\nDe : baridimob@poste.dz\r\nDate: 20 déc. 2026, 22:32\r\nSubject: Reçu pour virement\r\nTo: buyer@gmail.com\r\n\r\n${REAL_BODY()}`;
  const raw = await buildSigned({ headers: mailHeaders({ from: "Buyer <buyer@gmail.com>", to: S.to, subject: "Fwd: Reçu pour virement", date: gm(S.env), ct: "text/plain; charset=UTF-8" }), body: quoted, key: gkey });
  S.env.dnsMap[gkey.dnsName] = [gkey.txt]; const r = await ingestEmail(S.env.ctx, { to: S.to, raw });
  t.ok("INLINE forward (mobile Gmail): original authenticity unprovable → never auto-confirmed", r.status !== "confirmed" && S.st().state !== "TRANSFER_CONFIRMED", r);
  t.ok("…no human review by default: soft_fail with explicit reason, order back to PAYMENT_PENDING so the buyer re-sends directly", r.status === "soft_fail" && r.technical === "source_unverified" && S.st().state === "PAYMENT_PENDING" && S.st().state_reason === "source_unverified", [r, S.st().state]);
  const resend = await ingestEmail(S.env.ctx, { to: S.to, raw: await buildSigned({ headers: mailHeaders({ from: "baridimob@poste.dz", to: S.to, subject: "Reçu pour virement", date: gm(S.env), ct: "text/plain; charset=UTF-8" }), body: REAL_BODY(), key }) });
  t.eq("buyer then re-sends the original directly from the BaridiMob app (same order, inside the window) → confirmed automatically, no human", resend.status, "confirmed", resend); }
{ // ج) بريد مزوَّر ادّعى أنه من poste.dz بلا توقيع صالح
  const S = await setup(); const raw = plainMail({ headers: mailHeaders({ from: "baridimob@poste.dz", to: S.to, subject: "Reçu pour virement", date: gm(S.env), ct: "text/plain; charset=UTF-8" }), body: REAL_BODY() });
  const r = await ingestEmail(S.env.ctx, { to: S.to, raw }); t.ok("From poste.dz without valid DKIM → not confirmed", r.status !== "confirmed" && S.st().state !== "TRANSFER_CONFIRMED", r); }
t.done();
