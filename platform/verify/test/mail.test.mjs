import { Tally, makeDkimKey, buildSigned, plainMail, baridiBody, mailHeaders } from "./_harness.mjs";
import { parseMime, bodyText, htmlToText, decodeWords } from "../src/mail/mime.js";
import { verifyDkim, aligned, fromDomainOf } from "../src/mail/dkim.js";
import { extractTransfer, matchBeneficiary, parseDateAlgiers } from "../src/mail/baridimob.js";
import { parseAmountMinor, localPhone, enc } from "../src/lib/util.js";
import { evalSource } from "../src/engine/email.js";
const t = Tally("mail");

// ── المبالغ والأرقام ──
for (const [s, v] of [["1 500,00 DA", 150000], ["1.500,00 DZD", 150000], ["1,500.00", 150000], ["1500", 150000], ["١٬٥٠٠٫٥٠", 150050], ["2 000 دج", 200000], ["0", null], ["abc", null], ["-5", 500]]) t.eq("amount " + s, parseAmountMinor(s), v);
t.eq("phone +213", localPhone("+213 551 23 45 67"), "0551234567"); t.eq("phone invalid", localPhone("0412345678"), null);

// ── تنسيقات النص ──
const f1 = extractTransfer(baridiBody({ txid: "BM123456", amountText: "1 500,00 DA", rip: "00799999001234567890", dateText: "20/12/2026 10:05:30" })).fields;
t.eq("text format", [f1.txid, f1.amount_minor, f1.currency, f1.beneficiary], ["BM123456", 150000, "DZD", "00799999001234567890"]);
const f2 = extractTransfer(htmlToText(baridiBody({ format: "html", txid: "AB-778899" }))).fields; t.eq("html table", [f2.txid, f2.amount_minor, f2.currency], ["AB-778899", 150000, "DZD"]);
const f3 = extractTransfer(baridiBody({ format: "ar", txid: "X99887766", amountText: "٢٬٥٠٠٫٠٠ دج", dateText: "٢٠/١٢/٢٠٢٦ ١٠:٠٥:٣٠" })).fields; t.eq("arabic format + arabic digits", [f3.txid, f3.amount_minor, f3.currency, f3.transfer_at != null], ["X99887766", 250000, "DZD", true]);
const f4 = extractTransfer("Identifiant de la transaction\n\nBM777\u00a0888\nMontant\n  1 500,00   DZD\nCompte bénéficiaire\n0079 9999 0012 3456 7890\nDate\n20/12/2026 à 10:05"); t.ok("labels on next line + NBSP + grouped RIP", f4.complete && f4.fields.beneficiary === "00799999001234567890" && f4.fields.amount_minor === 150000, f4);
t.ok("extraction never throws on garbage", !extractTransfer("\u0000\u0001<<<>>>").complete);
t.eq("Algiers date (UTC+1)", parseDateAlgiers("20/12/2026 11:00:00").at, Date.UTC(2026, 11, 20, 10) / 1000); t.eq("invalid date", parseDateAlgiers("31/02/2026 10:00"), null);

// ── المستفيد ──
const RIP = "00799999001234567890";
t.eq("exact", matchBeneficiary(RIP, RIP).level, "exact"); t.eq("masked ok", matchBeneficiary("007999990012**567890", RIP).level, "masked"); t.eq("masked too wide", matchBeneficiary("0079****************90", RIP).level, "none");
t.eq("wrong", matchBeneficiary("00799999001234567891", RIP).level, "none"); t.eq("masked wrong digit", matchBeneficiary("007999990013**567890", RIP).level, "none");

// ── MIME: ترميزات ──
const qp = enc.encode("From: a@b.dz\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nMontant : 1 500,00 DA\r\nB=C3=A9n=C3=A9ficiaire : 00799999001234567890\r\n");
t.ok("quoted-printable utf-8", bodyText(parseMime(qp)).includes("Bénéficiaire"));
const b64 = enc.encode("Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" + btoa(String.fromCharCode(...enc.encode("المبلغ: 100,00 دج"))) + "\r\n"); t.ok("base64 arabic", bodyText(parseMime(b64)).includes("المبلغ"));
const mp = enc.encode('Content-Type: multipart/alternative; boundary="BB"\r\n\r\n--BB\r\nContent-Type: text/plain\r\n\r\nplain part\r\n--BB\r\nContent-Type: text/html\r\n\r\n<p>html <b>part</b></p>\r\n--BB--\r\n'); const pm = parseMime(mp); t.ok("multipart plain+html", pm.text.includes("plain part") && pm.html.includes("html"));
t.eq("RFC2047", decodeWords("=?UTF-8?B?2KrYrdmI2YrZhA==?="), "تحويل");

// ── DKIM حقيقي (RSA-2048) ──
const key = await makeDkimKey("baridimob.test"), dns = async (n) => (n === key.dnsName ? [key.txt] : []);
const hdr = mailHeaders({ to: "pay-x@mail.verify.test" }), body = baridiBody({});
const good = await buildSigned({ headers: hdr, body, key }); let r = await verifyDkim(good, dns); t.ok("valid signature passes", r[0]?.pass === true && r[0].signed.from && r[0].signed.date, r);
r = await verifyDkim(await buildSigned({ headers: hdr, body, key, tamperBody: body.replace("1 500,00", "1 000,00") }), dns); t.ok("tampered body fails", r[0].pass === false && r[0].reason === "body_hash_mismatch", r);
const tamperedHdr = new TextDecoder().decode(good).replace("Subject: Confirmation de virement", "Subject: Autre sujet"); r = await verifyDkim(enc.encode(tamperedHdr), dns); t.ok("tampered signed header fails", r[0].pass === false, r);
r = await verifyDkim(good, async () => []); t.ok("missing key fails", r[0].pass === false && r[0].reason === "key_not_found", r);
const other = await makeDkimKey("baridimob.test"); r = await verifyDkim(good, async () => [other.txt]); t.ok("wrong key fails", r[0].pass === false, r);
r = await verifyDkim(await buildSigned({ headers: hdr, body, key, signed: ["to", "subject"] }), dns); t.ok("signature not covering From rejected", r[0].pass === false && r[0].reason === "from_not_signed", r);
r = await verifyDkim(plainMail({ headers: hdr, body }), dns); t.eq("unsigned mail → no results", r.length, 0);
const withL = new TextDecoder().decode(good).replace("d=baridimob.test;", "d=baridimob.test; l=10;"); r = await verifyDkim(enc.encode(withL), dns); t.ok("l= body-length tag rejected", r[0].pass === false, r);
const rotated = await verifyDkim(good, async () => ["v=DKIM1; k=rsa; p="]); t.ok("revoked key (empty p=) fails", rotated[0].pass === false, rotated);

// ── تقييم المصدر ──
const parsed = parseMime(good), dk = await verifyDkim(good, dns);
let src = evalSource({ dkim: dk, headers: parsed.headers, trustedDomains: ["baridimob.test"], acceptUpstream: false }); t.ok("trusted domain + aligned", src.trusted && src.via === "dkim" && src.date_signed, src);
src = evalSource({ dkim: dk, headers: parsed.headers, trustedDomains: ["other.dz"], acceptUpstream: false }); t.ok("valid DKIM but domain not trusted", !src.trusted && !src.forged, src);
const spoof = await buildSigned({ headers: mailHeaders({ from: "BaridiMob <noreply@baridimob.test>" }), body, key: await makeDkimKey("attacker.example") }); const sp = parseMime(spoof);
src = evalSource({ dkim: await verifyDkim(spoof, async () => []), headers: sp.headers, trustedDomains: ["baridimob.test"], acceptUpstream: false }); t.ok("spoofed From, attacker DKIM → untrusted", !src.trusted, src);
const mis = await buildSigned({ headers: mailHeaders({ from: "x <a@evil.org>" }), body, key }); src = evalSource({ dkim: await verifyDkim(mis, dns), headers: parseMime(mis).headers, trustedDomains: ["baridimob.test"], acceptUpstream: false }); t.ok("DKIM d= not aligned with From → untrusted", !src.trusted, src);
const fakeAR = enc.encode("Authentication-Results: mx.verify.test; dkim=pass header.d=baridimob.test; spf=pass\r\n" + "From: BaridiMob <noreply@baridimob.test>\r\nSubject: x\r\n\r\nbody"); const arh = parseMime(fakeAR).headers;
src = evalSource({ dkim: [], headers: arh, trustedDomains: ["baridimob.test"], acceptUpstream: false, upstreamServId: "mx.verify.test" }); t.ok("upstream Authentication-Results ignored by default", !src.trusted, src);
src = evalSource({ dkim: [], headers: arh, trustedDomains: ["baridimob.test"], acceptUpstream: true, upstreamServId: "mx.verify.test" }); t.ok("upstream accepted only when enabled + authserv-id matches", src.trusted && src.via === "upstream_auth_results", src);
src = evalSource({ dkim: [], headers: arh, trustedDomains: ["baridimob.test"], acceptUpstream: true, upstreamServId: "other-mx" }); t.ok("upstream with different authserv-id rejected", !src.trusted, src);
t.eq("fromDomainOf", fromDomainOf('"X" <A@Sub.Baridimob.Test>'), "sub.baridimob.test"); t.ok("subdomain aligned", aligned("sub.baridimob.test", "baridimob.test") && !aligned("baridimob.test", "sub.baridimob.test") && !aligned("evilbaridimob.test", "baridimob.test"));
t.done();
