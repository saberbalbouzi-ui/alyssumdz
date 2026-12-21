#!/usr/bin/env node
/* خدمة قراءة وصول CCP محلية (ذاتية الاستضافة): الصور لا تغادر الجهاز ولا تُرسل إلى أي مزوّد خارجي.
 *   READER_TOKEN=<سر> PORT=8787 node tools/ccp/reader/reader-service.mjs
 * ثم في بيئة Verify: OCR_ENDPOINT=http://<مضيف>:8787/ocr  VISION_ENDPOINT=http://<مضيف>:8787/vision  OCR_TOKEN=VISION_TOKEN=<السر نفسه>
 *  /ocr    القارئ الأول: PaddleOCR (RapidOCR/ONNX) مع تجربة 4 اتجاهات وتقويم الميل → {text, confidence}
 *  /vision القارئ الثاني: Tesseract (محرك مختلف) → حقول مفسَّرة {fields:{amount_minor,donor,ccp_number,op_ref}, confidence}
 * تنبيه صريح: هذا ليس «رؤية» بمعنى نموذج متعدد الوسائط؛ الاستقلال جزئي (محركان مختلفان) ودقتهما على صور الهاتف الحقيقية ضعيفة
 * (انظر docs/CCP-FORENSICS.md). بدون قارئ ثانٍ موثوق تبقى الإحالة إلى المراجعة (ccp_require_visual). */
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { writeFileSync, unlinkSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { timingSafeEqual } from "node:crypto";
import { parseReceipt } from "../../../src/ccp/engine.js";
const HERE = dirname(fileURLToPath(import.meta.url)), TOKEN = process.env.READER_TOKEN ?? "", PORT = +(process.env.PORT ?? 8787), MAX = 4_000_000;
if (!TOKEN) { console.error("READER_TOKEN مطلوب (لا خدمة قراءة بلا مصادقة)"); process.exit(2); }
const ok = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const run = (img, mode) => new Promise((res, rej) => { const d = mkdtempSync(join(tmpdir(), "rdr-")), f = join(d, "i.jpg"); writeFileSync(f, img);
  const p = spawn("python3", ["-I", join(HERE, "read.py"), f, mode], { stdio: ["ignore", "pipe", "pipe"] }); let o = ""; p.stdout.on("data", (c) => (o += c)); const kill = setTimeout(() => p.kill("SIGKILL"), 60_000);
  p.on("close", () => { clearTimeout(kill); try { unlinkSync(f); } catch { /* */ } try { res(JSON.parse(o)); } catch { rej(new Error("reader_failed")); } }); });
let busy = 0;
createServer(async (req, rsp) => {
  const send = (c, o) => { rsp.writeHead(c, { "content-type": "application/json" }); rsp.end(JSON.stringify(o)); };
  if (req.method !== "POST" || !["/ocr", "/vision"].includes(req.url)) return send(404, { error: "not_found" });
  if (!ok(String(req.headers.authorization ?? ""), "Bearer " + TOKEN)) return send(401, { error: "unauthorized" });
  if (busy >= 2) return send(429, { error: "busy" });
  const chunks = []; let n = 0; for await (const c of req) { n += c.length; if (n > MAX) return send(413, { error: "too_large" }); chunks.push(c); }
  busy++; try {
    const img = Buffer.concat(chunks);
    if (req.url === "/ocr") { const r = await run(img, "R"); return send(200, { text: r.text ?? "", confidence: r.confidence ?? 0 }); }
    const r = await run(img, "A"), p = parseReceipt(r.text ?? "", {}); return send(200, { fields: { amount_minor: p.amount_minor ?? null, donor: p.donor ?? null, ccp_number: p.ccp_number ?? null, op_ref: p.op_ref ?? null }, confidence: r.confidence ?? 0 });
  } catch { return send(500, { error: "reader_error" }); } finally { busy--; }
}).listen(PORT, "127.0.0.1", () => console.error("reader on 127.0.0.1:" + PORT));
