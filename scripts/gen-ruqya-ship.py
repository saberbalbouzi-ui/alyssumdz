#!/usr/bin/env python3
"""يولّد ruqya-followup/ship.js بنسخ منطق التوصيل نفسه من assets/js/app.js (نموذج الطلب الخاص بالموقع):
الولايات والبلديات (مع الاستثناءات) ومكاتب Stop Desk وحساب الرسم. أعد تشغيله عند تغيّر منطق التوصيل في app.js.
الاستعمال: python3 scripts/gen-ruqya-ship.py [--check]"""
import sys, re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = (ROOT / "assets/js/app.js").read_text(encoding="utf-8").split("\n")
OUT = ROOT / "ruqya-followup/ship.js"

def rng(a, b, must):
    seg = SRC[a - 1:b]
    if not seg[0].lstrip().startswith(must):
        raise SystemExit("تغيّر app.js: السطر %d لا يبدأ بـ %r (وجدت %r)" % (a, must, seg[0][:60]))
    return "\n".join(seg)

parts = [
    rng(13, 21, "function shipBlocked"),
    rng(25, 26, "let __OCSC"),
    rng(28, 29, "let __SHIPDK"),
    rng(32, 33, "const preferDesks"),
    rng(35, 35, "const cheapDesks"),
    rng(37, 37, "const deskAddrOf"),
    rng(38, 40, "const shipDesks"),
    rng(42, 46, "function applyShipNd"),
    rng(48, 54, "function applyShipList"),
    rng(81, 84, "function __adjSkip"),
    rng(85, 108, "function shipQuote"),
    rng(116, 116, "function shipOptLabel"),
    rng(119, 124, "function commHidden"),
    rng(125, 129, "function commOpts"),
]
body = "\n".join(parts)
# التحميل: نفس شرط تحميل ship-co.json في app.js (سطر 58) + السعر الموحّد من checkout.json (سطر 605)
loader = r'''
function __load(base){
  var a = fetch(base + "assets/data/ship-co.json", {cache:"no-store"}).then(r=>r.ok?r.json():null).then(j=>{ if(j && j.companies){ __SHIPCO = j.companies; __SHIPDEF = j.def || ""; __SHIPDK = j.dk || ""; __SHIPDP = String(j.dp || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean); __SHIPCD = (j.cd && typeof j.cd === "object") ? j.cd : {}; __SHIPNOSTOP = !!j.noStop; __SHIPSUP = j.sup || {}; __SHIPCP = j.cp || {}; try{ applyShipNd(j.nd, j.def); applyShipList(j.companies, j.def); }catch(e){} } }).catch(()=>{});
  var b = fetch(base + "assets/data/checkout.json", {cache:"no-store"}).then(r=>r.ok?r.json():null).then(cfg=>{ if(!cfg) return; try{ const fs = cfg.flatShip, nn = v=>(v === undefined || v === null || v === "" || !isFinite(Number(v)) || Number(v) < 0) ? null : Number(v); __FLATSHIP = (fs && typeof fs === "object" && fs.on && (nn(fs.home) !== null || nn(fs.stop) !== null)) ? { on:true, home:nn(fs.home), stop:nn(fs.stop) } : null; }catch(e){ __FLATSHIP = null; } window.RQ_WA = String(cfg.waNumber || "").replace(/[^\d]/g, ""); }).catch(()=>{});
  return Promise.all([a, b]);
}
var API = {
  load: __load,
  wilayas: function(){ return (typeof WILAYAS === "undefined" ? [] : WILAYAS).filter(function(w){ return !w.hide; }); },
  byId: function(id){ return (typeof WILAYAS === "undefined" ? [] : WILAYAS).find(function(w){ return w.id == id; }) || null; },
  communes: function(w){ return commOpts(w).map(function(x){ return { name: x.c, label: shipOptLabel(x.w, x.c) + (x.kid ? " — ولاية " + x.w.name : ""), kid: x.kid ? x.w.id : 0, off: !!(x.w.xc && x.w.xc[x.c] === "all") }; }); },
  desks: function(w, commune){ if(!w) return []; var all = shipDesks(w, null), d0 = commune ? all.filter(function(d){ return d.commune === commune; }) : all; return cheapDesks(preferDesks(d0), w); },
  deskAddr: deskAddrOf,
  blocked: shipBlocked,
  quote: function(w, commune, type, sub){ return shipQuote(w, commune, type, sub, "", null, null); },
  noStop: function(){ return __SHIPNOSTOP; }
};
window.RQShip = API;
'''
js = ("/* منسوخ آلياً من assets/js/app.js (نموذج الطلب الخاص بالموقع) بواسطة scripts/gen-ruqya-ship.py — لا تعدّله يدوياً.\n"
      "   الولايات والبلديات ومكاتب Stop Desk وحساب رسم التوصيل كما في نموذج الطلب نفسه. */\n(function(){\n\"use strict\";\n" + body + "\n" + loader + "})();\n")
if "--check" in sys.argv:
    cur = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
    if cur != js:
        print("ship.js قديم: شغّل python3 scripts/gen-ruqya-ship.py"); sys.exit(1)
    print("ship.js مطابق"); sys.exit(0)
OUT.write_text(js, encoding="utf-8"); print("كُتب", OUT, len(js), "بايت")
