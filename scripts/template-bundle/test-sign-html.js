// يقود sign.html في متصفح حقيقي: ينشئ مفتاحاً (تنزيل) ثم يوقّع manifest ويكتب النتائج إلى المجلد المُمرَّر. يتحقق منها test-sign-html.py.
const { chromium } = require("playwright"); const fs = require("fs"), path = require("path");
const S = process.argv[2], PAGE = "file://" + path.resolve(__dirname, "sign.html");
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ acceptDownloads: true }); const p = await c.newPage();
  const errs = []; p.on("pageerror", e => errs.push(String(e))); p.on("console", m => m.type() === "error" && errs.push(m.text()));
  await p.goto(PAGE);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#gen")]); await dl.saveAs(S + "/k.pem"); await p.waitForSelector("#pubout");
  fs.writeFileSync(S + "/pub.pem", await p.inputValue("#pubout"));
  await p.setInputFiles("#keyfile", S + "/k.pem"); await p.fill("#mtext", fs.readFileSync(S + "/manifest.json", "utf8")); await p.click("#sign"); await p.waitForSelector("#sigout");
  fs.writeFileSync(S + "/sig.txt", await p.inputValue("#sigout"));
  await p.fill("#mtext", '{"channel":"other"}'); await p.click("#sign"); await p.waitForTimeout(300);
  fs.writeFileSync(S + "/reject.txt", await p.locator("#signout").innerText()); fs.writeFileSync(S + "/errs.txt", errs.join("\n")); await b.close();
})().catch(e => { console.error(e); process.exit(2); });
