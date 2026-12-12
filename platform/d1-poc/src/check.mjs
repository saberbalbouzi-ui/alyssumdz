/* مساعد اختبار صغير: يعدّ النجاح/الفشل ويطبع سطراً لكل فحص، ويُرجع رمز خروج 1 عند أي فشل */
export function suite(name) {
  const r = { name, pass: 0, fail: 0, rows: [] };
  r.ok = (title, cond, detail) => { cond ? r.pass++ : r.fail++; r.rows.push({ title, ok: !!cond, detail }); console.log(`${cond ? "PASS" : "FAIL"}  ${title}${!cond && detail !== undefined ? "  :: " + JSON.stringify(detail) : ""}`); return !!cond; };
  r.info = (title, detail) => { r.rows.push({ title, info: true, detail }); console.log(`INFO  ${title}  ${detail === undefined ? "" : JSON.stringify(detail)}`); };
  r.done = () => { console.log(`\n[${name}] pass=${r.pass} fail=${r.fail}`); if (process.env.D1POC_JSON) { import("node:fs").then((fs) => fs.writeFileSync(process.env.D1POC_JSON, JSON.stringify({ name, pass: r.pass, fail: r.fail, rows: r.rows }, null, 1))); } return r.fail === 0 ? 0 : 1; };
  return r;
}
