// قيم البوابة المركزية للاختبارات والأدوات: تُقرأ من core/config.py (المصدر الوحيد) — بريد التواصل، رقم واتساب، مسار المخرجات والرابط العام.
const cp = require("child_process"), path = require("path");
module.exports = JSON.parse(cp.execFileSync("python3", ["-c",
  "import sys,json;sys.path.insert(0,sys.argv[1]);from core import config as c;print(json.dumps({'email':c.EMAIL,'wa':c.WA,'out_dir':c.OUT_DIR,'public_base':c.BASE}))", __dirname], { encoding: "utf8" }));
