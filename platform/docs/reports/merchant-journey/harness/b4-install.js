const { open, OUT, STORE } = require("./lib");
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const ROOTDIR = "/home/user/alyssumdz/.claude/worktrees/agent-a26c94f202e244703/dist/mj-store";
const sleep = ms => new Promise(r => setTimeout(r, ms));
function walk(dir, rel, out) { for (const n of fs.readdirSync(dir)) { const p = path.join(dir, n), r = rel ? rel + "/" + n : n; const st = fs.statSync(p); if (st.isDirectory()) { if (!/^api\/_data$/.test(r)) walk(p, r, out); } else out[r] = crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex"); } return out; }
const R = {}; const log = (k, v) => { R[k] = v; console.log("##", k, JSON.stringify(v).slice(0, 1200)); };
const PICK = process.env.TPL_NAME || "";
(async () => {
  const { b, ctx, pg, external, errs } = await open({ state: "/tmp/mj-state.json", vp: { width: 1360, height: 900 } });
  const dialogs = []; pg.on("dialog", d => { dialogs.push(d.message().slice(0, 160).replace(/\n/g, " / ")); d.accept(); });
  const before = walk(ROOTDIR, "", {});
  const homeBefore = await (await fetch(STORE + "/index.html")).text();
  await pg.goto(STORE + "/admin.html"); await pg.waitForFunction(() => typeof Admin !== "undefined" && typeof AdminNav !== "undefined" && typeof PBApp !== "undefined", null, { timeout: 60000 }); await sleep(4000);
  try { await pg.locator("text=منتجات مادية").last().click({ timeout: 2000 }); await sleep(1000); } catch (e) { }
  await pg.evaluate(() => Admin.tab("builder")); await sleep(2000);
  await pg.click("#pbx-nbtn"); await sleep(300);
  await pg.locator("#pbx-nmenu button", { hasText: "استعمال قالب" }).click(); await sleep(2000);
  await pg.locator("button:visible", { hasText: "مكتبة القوالب" }).first().click(); await sleep(3000);
  // فلتر «موقع كامل»
  await pg.evaluate(() => { const sels = [...document.querySelectorAll("#tl-lib select")]; const s = sels.find(x => [...x.options].some(o => /موقع كامل/.test(o.text))); s.value = [...s.options].find(o => /موقع كامل/.test(o.text)).value; s.dispatchEvent(new Event("change", { bubbles: true })); });
  await sleep(1500);
  await pg.screenshot({ path: OUT + "/screens/16-library-full-store.png" });
  const cards = await pg.evaluate(() => [...document.querySelectorAll("#tl-lib .tl-c")].map(c => ({ n: c.querySelector(".ap-h b")?.innerText, fld: c.querySelector(".ap-s")?.innerText, full: !!c.querySelector(".tl-adv")?.innerText.includes("قالب كامل") })));
  log("fullStoreCards", { total: cards.length, names: cards.map(c => c.n + "|" + c.fld + "|" + c.full).slice(0, 30) });
  const idx = PICK ? cards.findIndex(c => c.n === PICK) : cards.findIndex(c => c.full);
  if (idx < 0) { log("abort", "no full-store card"); await b.close(); return; }
  const card = pg.locator("#tl-lib .tl-c").nth(idx);
  log("picked", cards[idx]);
  // معاينة حقيقية
  await card.locator("button", { hasText: "معاينة حقيقية" }).click(); await sleep(6000);
  await pg.screenshot({ path: OUT + "/screens/17-template-preview.png" });
  const prev = await pg.evaluate(() => { const f = document.querySelector("iframe"); let t = ""; try { t = f ? f.contentDocument.body.innerText.slice(0, 200).replace(/\s+/g, " ") : ""; } catch (e) { t = "cross-origin"; } return { iframes: document.querySelectorAll("iframe").length, text: t, buttons: [...document.querySelectorAll("button:not([hidden])")].map(x => x.innerText.trim()).filter(x => /تثبيت|تعديل القالب|إغلاق|رجوع/.test(x)).slice(0, 8) }; });
  log("preview", prev);
  // تثبيت من نافذة المعاينة
  await pg.locator("button:visible", { hasText: "تثبيت القالب" }).first().click(); await sleep(1500);
  await pg.screenshot({ path: OUT + "/screens/18-install-options.png" });
  await pg.locator("#tl-inst button", { hasText: "على الصفحة الرئيسية" }).click();
  await pg.waitForFunction(() => PBApp.E && PBApp.E.page && PBApp.E.page.tplSkin, null, { timeout: 60000 }).catch(() => { });
  await sleep(4000);
  const ed = await pg.evaluate(() => { const P = PBApp.E && PBApp.E.page; return P ? { skin: P.tplSkin, title: P.title, sections: P.sections.length, types: P.sections.slice(0, 12).map(s => (s.type || s.name || s.id || "").toString().slice(0, 24)), dirty: PBApp.E.dirty, origin: P.origin } : null; });
  log("editorAfterInstall", ed);
  await pg.screenshot({ path: OUT + "/screens/19-builder-after-install.png" });
  log("dialogsAfterInstall", dialogs.slice());
  // حفظ ونشر عبر الزر
  const pub = pg.locator("#pbx-pubb"); log("publishBtnVisible", await pub.isVisible());
  await pub.click(); await sleep(3000);
  await pg.screenshot({ path: OUT + "/screens/20-publish-dialog.png" });
  // قد تظهر نافذة اختيار طريقة النشر
  const modalBtns = await pg.evaluate(() => [...document.querySelectorAll("button:not([hidden])")].filter(x => x.offsetParent && /نشر|حفظ|مباشر|تأكيد/.test(x.innerText)).map(x => x.innerText.trim().slice(0, 40)).slice(0, 12));
  log("publishButtons", modalBtns);
  await pg.locator("button:visible", { hasText: "حفظ مباشر" }).first().click(); await sleep(2500);
  await pg.screenshot({ path: OUT + "/screens/20b-publishing.png" });
  await pg.waitForFunction(() => !(PBApp.E && PBApp.E.dirty), null, { timeout: 90000 }).catch(() => { });
  await sleep(9000);
  log("toastsAfterPublish", await pg.evaluate(() => [...document.querySelectorAll("#toast, .toast")].map(e => e.innerText).filter(Boolean)));
  log("dirtyAfterPublish", await pg.evaluate(() => PBApp.E ? PBApp.E.dirty : null));
  await pg.screenshot({ path: OUT + "/screens/21-after-publish.png" });
  const after = walk(ROOTDIR, "", {});
  const ch = Object.keys(after).filter(k => before[k] && before[k] !== after[k]), add = Object.keys(after).filter(k => !before[k]), del = Object.keys(before).filter(k => !after[k]);
  log("fsDiff", { changed: ch.slice(0, 20), added: add.slice(0, 30), nAdded: add.length, deleted: del.slice(0, 10) });
  const homeAfter = await (await fetch(STORE + "/index.html")).text();
  log("homeChanged", { same: homeAfter === homeBefore, lenBefore: homeBefore.length, lenAfter: homeAfter.length, titleAfter: (homeAfter.match(/<title>([^<]*)/) || [])[1], h1After: (homeAfter.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1], hasTplSkinMarker: /tpl|data-pb|pbx/.test(homeAfter) });
  log("dialogsAll", dialogs);
  await ctx.storageState({ path: "/tmp/mj-state.json" });
  await b.close();
  fs.writeFileSync(OUT + "/evidence-b-install.json", JSON.stringify(R, null, 1));
  console.log("ext:", [...new Set(external)].slice(0, 8)); console.log("errs:", errs.slice(0, 6));
})();
