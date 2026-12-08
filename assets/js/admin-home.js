/* الصفحة الرئيسية للوحة (Dashboard): ترحيب + فترة (اليوم/7/30) + 4 بطاقات + مخطط المبيعات والطلبات + حلقة الحالات
   + «يحتاج انتباهك» + آخر الطلبات + أفضل المنتجات. تُحسب كلها محلياً من Admin.orders/products (لا طلبات شبكة جديدة)، فتعمل
   على كل الأنظمة (GitHub/Supabase/PHP/محلي). مخططات SVG بلا مكتبات؛ ألوان الحلقة مُتحقَّق منها بـ validate_palette (dark) وتحمل وسيلة إيضاح بالأرقام. */
const AdminHome = (() => {
  const $ = id => document.getElementById(id);
  const A = () => (typeof Admin !== "undefined" ? Admin : {});
  const S = { days: 7, from: "", to: "", metric: "sales", table: false, shown: false };
  const MINT = "var(--fo-acc)", INK = "var(--fo-txt)", MUT = "var(--fo-mut)", GRID = "var(--fo-grid)";
  /* ألوان الحالات (دلالية كالنموذج: أخضر مُسلَّم، أحمر ملغاة، برتقالي في الطريق) ثابتة الترتيب تتبع تدفّق الطلب، وتحمل وسيلة إيضاح بالأرقام */
  const ST = [
    { k: "nouvelle", g: 0, t: "في انتظار التأكيد", c: "#3b9eff" },
    { k: "confirmee", g: 1, t: "قيد التجهيز", c: "#a78bfa" },
    { k: "expediee", g: 2, t: "في الطريق", c: "#ff9f43" },
    { k: "livree", g: 3, t: "تم التسليم", c: "#2fcf55" },
    { k: "annulee", g: 4, t: "ملغاة / فشل", c: "#ff5d6c" }, { k: "echec", g: 4 },
  ];
  const GROUPS = [0, 1, 2, 3, 4].map(g => ST.find(s => s.g === g && s.t));
  const num = n => Number(n || 0).toLocaleString("fr-DZ");
  const money = n => num(Math.round(n)) + "\u00a0دج";      /* مسافة غير قابلة للكسر: لا ينفصل المبلغ عن «دج» بين سطرين */
  const day0 = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
  const DAY = 864e5;
  const css = () => {
    if ($("ahome-css")) return;
    const st = document.createElement("style"); st.id = "ahome-css";
    /* #ahome:not(#_) يرفع الأفضلية فوق قواعد المظاهر العامة (admin-theme/soft) دون !important */
    st.textContent = `body.ah-on #stats{display:none!important}#ahome{display:grid;align-content:start;gap:18px;color:var(--fo-txt)}#ahome *{box-sizing:border-box}
#ahome .fo-hd{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start;justify-content:space-between}#ahome .fo-hd h2{margin:0;font-size:1.9rem;font-weight:900;line-height:1.2;color:var(--fo-txt)}#ahome .fo-hd p{margin:.4rem 0 0;color:var(--fo-mut);font-size:1rem}
#ahome .fo-dr{position:relative}#ahome .fo-pill{display:inline-flex;align-items:center;gap:12px;min-height:50px;padding:8px 16px;border-radius:16px;font:inherit;cursor:pointer;color:var(--fo-txt);background:var(--fo-card);border:1px solid var(--fo-line);box-shadow:var(--fo-shadow)}#ahome .fo-pill:hover{border-color:var(--fo-line2)}
#ahome .fo-pill svg{width:22px;height:22px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}#ahome .fo-pill svg.cv{width:16px;height:16px;opacity:.7}#ahome .fo-pt{display:grid;text-align:start;line-height:1.3}#ahome .fo-pt b{font-size:1rem}#ahome .fo-pt small{font-size:12.5px;color:var(--fo-mut)}
#ahome .fo-menu{display:none;position:absolute;inset-inline-end:0;top:calc(100% + 8px);z-index:30;min-width:270px;padding:10px;border-radius:18px;background:var(--fo-card-solid);border:1px solid var(--fo-line2);box-shadow:var(--fo-shadow);gap:6px}#ahome .fo-menu.on{display:grid}
#ahome .fo-menu button{all:unset;box-sizing:border-box;display:flex;align-items:center;min-height:44px;padding:0 14px;border-radius:12px;cursor:pointer;color:var(--fo-txt);font-size:.95rem;font-weight:700}#ahome .fo-menu button:hover{background:var(--fo-tile2)}#ahome .fo-menu button.on{background:rgba(var(--fo-acc-rgb),.18);color:var(--fo-acc-t)}#ahome .fo-menu button:focus-visible{outline:2px solid var(--fo-acc);outline-offset:1px}
#ahome .fo-menu .ah-dr{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 4px 2px}#ahome .fo-menu .ah-dr input{flex:1;min-width:120px;min-height:42px;font:inherit;padding:6px 10px;border-radius:12px;color:var(--fo-txt);background:var(--fo-tile);border:1px solid var(--fo-line)}
#ahome .ah-card{padding:18px;border-radius:22px;background:var(--fo-card);border:1px solid var(--fo-line);box-shadow:var(--fo-shadow);color:var(--fo-txt);min-width:0;position:relative}
#ahome .ah-card h3{margin:0 0 12px;font-size:1.1rem;font-weight:800;color:var(--fo-txt);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}#ahome .ah-card h3 small{font-weight:600;color:var(--fo-mut);font-size:12.5px}
#ahome .fo-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}#ahome .ah-clk{cursor:pointer;transition:transform .18s,border-color .18s}#ahome .ah-clk:hover{transform:translateY(-2px);border-color:var(--fo-line2)}#ahome .ah-clk:focus-visible{outline:2px solid var(--fo-acc);outline-offset:2px}
#ahome .kpi{display:grid;gap:4px;border-color:var(--fo-line2);overflow:hidden}#ahome .kpi::after{content:"";position:absolute;inset:auto -30% -55% -30%;height:70%;background:radial-gradient(closest-side,rgba(var(--fo-acc-rgb),.16),transparent);pointer-events:none}
#ahome .kpi .ic{width:42px;height:42px;border-radius:13px;display:grid;place-items:center;color:var(--fo-acc-t);background:rgba(var(--fo-acc-rgb),.12);border:1px solid var(--fo-line)}#ahome .kpi .ic svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#ahome .kpi .lb{display:block;margin-top:8px;color:var(--fo-mut);font-size:.95rem;font-weight:600}#ahome .kpi .v{font-size:1.85rem;font-weight:900;line-height:1.15;letter-spacing:-.01em;color:var(--fo-txt)}
#ahome .fo-kf{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin-top:6px;position:relative;z-index:1}#ahome .kpi .d{font-size:.9rem;font-weight:800;white-space:nowrap;display:inline-flex;gap:4px;align-items:center}#ahome .kpi .d.up{color:var(--fo-acc-t)}#ahome .kpi .d.dn{color:var(--fo-red)}#ahome .kpi .d.eq{color:var(--fo-mut)}#ahome .kpi .d span{font-weight:600;color:var(--fo-mut)}
#ahome .kpi svg.sp{display:block;flex:1;max-width:60%;height:36px;margin:0}#ahome .kpi svg.sp .sf{fill:var(--fo-acc-t);opacity:.16}#ahome .kpi svg.sp .sl{fill:none;stroke:var(--fo-acc-t);stroke-width:2;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}
#ahome .fo-mini{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}#ahome .fo-mini .kpi{padding:14px 16px}#ahome .fo-mini .kpi .v{font-size:1.5rem}
#ahome .fo-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.7fr);gap:16px}#ahome .fo-row.r2{grid-template-columns:minmax(0,1fr) minmax(0,1.35fr)}#ahome .fo-row.one{grid-template-columns:1fr}#ahome .fo-row>*{min-width:0}
#ahome .fo-ctl{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap}#ahome .fo-sel{appearance:none;-webkit-appearance:none;min-height:40px;padding:0 14px;padding-inline-end:34px;border-radius:12px;font:inherit;font-size:.9rem;font-weight:700;cursor:pointer;color:var(--fo-txt);background:var(--fo-tile) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2399aaa0' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E") no-repeat;background-size:16px;background-position:calc(100% - 10px) 50%;border:1px solid var(--fo-line)}#ahome .fo-sel:focus-visible{outline:2px solid var(--fo-acc)}
html[dir=rtl] #ahome .fo-sel{background-position:10px 50%}
#ahome .fo-all{all:unset;box-sizing:border-box;cursor:pointer;color:var(--fo-acc-t);font-size:.92rem;font-weight:800;padding:6px 2px;border-radius:6px}#ahome .fo-all:hover{text-decoration:underline;text-underline-offset:3px}#ahome .fo-all:focus-visible{outline:2px solid var(--fo-acc);outline-offset:2px}
#ahome .ch{position:relative}#ahome .ch svg{display:block;width:100%;height:auto;overflow:visible}#ahome .ch text{fill:var(--fo-mut);font-size:12.5px;font-family:inherit}#ahome .ch .gl{stroke:var(--fo-grid);stroke-width:1;stroke-dasharray:2 5}#ahome .ch .vg{stroke:var(--fo-grid);stroke-width:1;opacity:.55}#ahome .ch .ar{fill:url(#ah-g)}#ahome .ch .ln{fill:none;stroke:var(--fo-acc);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}#ahome .ch .gx{stroke:var(--fo-txt);stroke-width:1.2;stroke-dasharray:3 4;opacity:.55}#ahome .ch .gd{fill:var(--fo-txt);stroke:var(--fo-acc);stroke-width:3}
html.glass #ahome .ch .ln{filter:drop-shadow(0 0 6px rgba(var(--fo-acc-rgb),.55))}
#ahome .tip{position:absolute;pointer-events:none;z-index:4;min-width:120px;padding:8px 12px;border-radius:12px;background:var(--fo-card-solid);border:1px solid var(--fo-line2);box-shadow:var(--fo-shadow);font-size:12.5px;opacity:0;transition:opacity .12s;text-align:center}#ahome .tip.on{opacity:1}#ahome .tip span{display:block;color:var(--fo-mut)}#ahome .tip b{display:block;color:var(--fo-txt);font-size:1rem;margin-top:2px}
#ahome .dn-w{display:flex;gap:18px;align-items:center;flex-wrap:wrap;justify-content:center}#ahome .dn-w svg{width:156px;height:156px;flex:none}#ahome .dn-w svg text{font-family:inherit}#ahome .lg{display:grid;gap:9px;flex:1;min-width:190px}#ahome .lg div{display:grid;grid-template-columns:12px minmax(0,1fr) auto auto;align-items:center;gap:8px;font-size:.92rem;color:var(--fo-txt)}#ahome .lg i{width:11px;height:11px;border-radius:50%}#ahome .lg b{color:var(--fo-txt);text-align:end;min-width:30px}#ahome .lg span.pc{color:var(--fo-mut);font-size:12.5px;min-width:46px;text-align:end}
#ahome table{width:100%;border-collapse:collapse;font-size:.9rem}#ahome th{text-align:start;color:var(--fo-mut);font-weight:600;font-size:12.5px;padding:8px 10px;border-bottom:1px solid var(--fo-line);background:transparent}#ahome td{padding:11px 10px;border-bottom:1px solid var(--fo-line);color:var(--fo-txt);white-space:nowrap;max-width:200px;overflow:hidden;text-overflow:ellipsis}#ahome tr.cl{cursor:pointer}#ahome tr.cl:hover td{background:var(--fo-tile)}#ahome tbody tr:last-child td{border-bottom:0}
#ahome .fo-ot td.id{font-weight:800;color:var(--fo-mut);font-size:.88rem}#ahome .fo-ot td.cu b{display:block;font-weight:800;overflow:hidden;text-overflow:ellipsis}#ahome .fo-ot td.cu small{display:block;color:var(--fo-mut);font-size:12.5px;overflow:hidden;text-overflow:ellipsis}#ahome .fo-ot td.am{font-weight:800}#ahome .fo-ot td.ac{width:44px;text-align:center}
#ahome .fo-dots{all:unset;box-sizing:border-box;width:34px;height:34px;border-radius:10px;display:inline-grid;place-items:center;cursor:pointer;color:var(--fo-mut)}#ahome .fo-dots:hover{background:var(--fo-tile2);color:var(--fo-txt)}#ahome .fo-dots:focus-visible{outline:2px solid var(--fo-acc)}#ahome .fo-dots svg{width:20px;height:20px;fill:currentColor}
#ahome .bd{display:inline-block;padding:4px 12px;border-radius:10px;font-size:12.5px;font-weight:800;color:var(--fo-txt);border:1px solid;white-space:nowrap}
#ahome .fo-cm{display:grid}#ahome .fo-cr{display:flex;align-items:center;gap:12px;padding:12px 2px;border-bottom:1px solid var(--fo-line)}#ahome .fo-cr:last-child{border-bottom:0}#ahome .fo-cr.off{opacity:.7}#ahome .fo-ci{width:42px;height:42px;border-radius:50%;flex:none;display:grid;place-items:center;color:var(--fo-acc-t);background:rgba(var(--fo-acc-rgb),.12);border:1px solid var(--fo-line2)}#ahome .fo-ci svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#ahome .fo-cb{flex:1;min-width:0}#ahome .fo-cb b{display:block;font-size:.98rem;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#ahome .fo-cb span{display:block;font-size:12.5px;color:var(--fo-mut);line-height:1.5}
#ahome .fo-sw{all:unset;box-sizing:border-box;position:relative;flex:none;width:50px;height:30px;border-radius:99px;cursor:pointer;background:var(--fo-tile2);border:1px solid var(--fo-line2);transition:background .18s}#ahome .fo-sw::after{content:"";position:absolute;top:3px;inset-inline-start:3px;width:22px;height:22px;border-radius:50%;background:var(--fo-knob);box-shadow:0 1px 4px rgba(0,0,0,.35);transition:inset-inline-start .18s}#ahome .fo-sw[aria-checked=true]{background:var(--fo-acc);border-color:var(--fo-acc)}#ahome .fo-sw[aria-checked=true]::after{inset-inline-start:23px}#ahome .fo-sw:focus-visible{outline:2px solid var(--fo-acc);outline-offset:2px}#ahome .fo-sw:disabled{opacity:.55;cursor:wait}
#ahome .ah-nav{display:flex;gap:.5rem;overflow-x:auto;padding:.3rem .1rem;scrollbar-width:none}#ahome .ah-nav .ah-nc{flex:0 0 auto;display:inline-flex;align-items:center;gap:.45rem;min-height:42px;padding:0 1rem;border-radius:999px;white-space:nowrap;font-size:.88rem;font-weight:800;color:var(--fo-txt);background:var(--fo-tile);border:1px solid var(--fo-line);box-shadow:none}#ahome .ah-nav .ah-nc b{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:rgba(var(--fo-acc-rgb),.18);color:var(--fo-acc-t);font-size:12.5px}#ahome .ah-nav .ah-nc.on{background:rgba(var(--fo-acc-rgb),.18);border-color:var(--fo-line2);outline:0}
#ahome .ah-sec{display:grid;gap:14px;scroll-margin-top:118px;min-width:0}#ahome .ah-sh{display:flex;align-items:center;gap:.8rem;padding-bottom:.3rem;border-bottom:1px solid var(--fo-line)}#ahome .ah-sn{flex:0 0 auto;display:grid;place-items:center;width:34px;height:34px;border-radius:12px;background:rgba(var(--fo-acc-rgb),.14);color:var(--fo-acc-t);font-weight:900;border:1px solid var(--fo-line)}#ahome .ah-st{margin:0;font-size:1.12rem;font-weight:900;color:var(--fo-txt)}#ahome .ah-sx p{margin:.15rem 0 0;font-size:12.5px;line-height:1.5;color:var(--fo-mut);opacity:1}
#ahome .ah-act{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#ahome .ah-btn{padding:9px 16px;border-radius:14px;font:inherit;font-weight:800;cursor:pointer;color:var(--fo-acc-ink);background:linear-gradient(180deg,#effe17,#e2fe17);border:0;box-shadow:none;min-height:40px}#ahome .ah-btn:hover{transform:translateY(-2px)}#ahome .ah-btn.gh{color:var(--fo-txt);background:var(--fo-tile);border:1px solid var(--fo-line)}#ahome .ah-btn.gh:hover{background:var(--fo-tile2);border-color:var(--fo-line2)}
#ahome .ah-pay{display:grid;grid-template-columns:repeat(auto-fill,minmax(205px,1fr));gap:10px;margin-bottom:10px}#ahome .ah-pay.ah-pays{grid-template-columns:repeat(auto-fit,minmax(140px,1fr))}@media(max-width:600px){#ahome .ah-pay{grid-template-columns:repeat(2,minmax(0,1fr))}}#ahome .ah-pc{padding:12px;border-radius:16px;border:1px solid var(--fo-line);background:var(--fo-tile);display:flex;flex-direction:column;gap:3px}#ahome .ah-pc b{font-size:.95rem;color:var(--fo-mut);font-weight:700}#ahome .ah-pc strong{font-size:1.2rem;color:var(--fo-acc-t)}#ahome .ah-pc span{font-size:12.5px;color:var(--fo-mut)}#ahome .ah-pc span.w{color:var(--fo-amber)}#ahome .ah-pc span.r{color:var(--fo-red)}
#ahome .ah-quick{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 4px}#ahome .ah-quick .ah-btn,#ahome .ah-rqb .ah-btn{flex:0 1 auto;min-height:44px;display:inline-flex;align-items:center;justify-content:center;text-align:center;line-height:1.25;font-size:.92rem}
#ahome .ah-rqs{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:0 0 12px}#ahome .ah-rqs>div{padding:10px 12px;border-radius:16px;background:var(--fo-tile);border:1px solid var(--fo-line)}#ahome .ah-rqs b{display:block;font-size:1.3rem;font-weight:900;color:var(--fo-txt)}#ahome .ah-rqs span{font-size:12.5px;color:var(--fo-mut)}#ahome .ah-rqb{display:flex;flex-wrap:wrap;gap:8px}
#ahome .tp{display:grid;gap:10px}#ahome .tp .r{display:grid;grid-template-columns:24px 1fr auto;gap:4px 10px;align-items:center}#ahome .tp .n{width:24px;height:24px;border-radius:8px;display:grid;place-items:center;font-size:12.5px;font-weight:900;background:var(--fo-tile2);color:var(--fo-txt)}#ahome .tp .t{color:var(--fo-txt);font-size:.92rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#ahome .tp .q{color:var(--fo-mut);font-size:12.5px}#ahome .tp .bar{grid-column:2/4;height:6px;border-radius:6px;background:var(--fo-tile2);overflow:hidden}#ahome .tp .bar i{display:block;height:100%;border-radius:6px;background:var(--fo-acc)}
#ahome .at{display:grid;gap:8px}#ahome .at button{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:12px;padding:11px 14px;border-radius:14px;cursor:pointer;color:var(--fo-txt);background:var(--fo-tile);border:1px solid var(--fo-line);transition:transform .18s,background .18s}#ahome .at button:hover{transform:translateY(-1px);background:var(--fo-tile2)}#ahome .at button:focus-visible{outline:2px solid var(--fo-acc)}#ahome .at b{font-size:1.15rem;min-width:32px;color:var(--fo-txt)}#ahome .at span{color:var(--fo-mut);font-size:.9rem;line-height:1.5}#ahome .at .w{border-color:rgba(247,179,43,.55)}#ahome .at .w b{color:var(--fo-amber)}#ahome .at .ok b{color:var(--fo-acc-t)}
#ahome .em{padding:22px;text-align:center;color:var(--fo-mut)}
#ahome .ah-lnk{all:unset;display:inline;cursor:pointer;color:var(--fo-amber);font-weight:800;text-decoration:underline;text-underline-offset:3px}#ahome .ah-lnk:hover{opacity:.85}#ahome .ah-lnk:focus-visible{outline:2px solid currentColor;outline-offset:2px;border-radius:4px}
#ahome .ah-dr{display:inline-flex;align-items:center;gap:6px}#ahome .ah-dr input{color-scheme:dark}html.white #ahome .ah-dr input{color-scheme:light}
#ahome .rt-bar{display:flex;height:12px;border-radius:999px;overflow:hidden;background:var(--fo-tile2);gap:2px;margin:6px 0 14px}#ahome .rt-bar i{display:block;min-width:4px}
#ahome .rt-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}#ahome .rt-c{display:grid;gap:3px}#ahome .rt-c span{color:var(--fo-mut);font-size:.9rem;display:flex;align-items:center;gap:6px}#ahome .rt-c u{width:9px;height:9px;border-radius:50%;display:inline-block}#ahome .rt-c b{font-size:1.6rem;font-weight:900;color:var(--fo-txt)}#ahome .rt-c small{color:var(--fo-mut);font-size:12.5px}
#ahome .rt-m{height:6px;border-radius:999px;background:var(--fo-tile2);overflow:hidden}#ahome .rt-m i{display:block;height:100%;border-radius:999px}#ahome .rt-n{margin:8px 0 0;color:var(--fo-mut);font-size:12.5px}
#ahome .pf-v{font-size:2rem;font-weight:900;margin:4px 0}
#ahome .ah-g2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;min-width:0}#ahome .ah-g2>*{min-width:0}#ahome .ah-g2:empty{display:none}#ahome .ah-sl{display:flex;gap:.4rem;flex-wrap:wrap;justify-content:flex-end}#ahome .ah-sec .ah-card{margin:0!important}
#ahome .ah-rel{display:inline-block;margin-inline-start:.4rem;padding:2px 9px;border-radius:99px;font-size:12.5px;font-weight:900;vertical-align:middle}#ahome .ah-rel.ok{background:rgba(var(--fo-acc-rgb),.18);color:var(--fo-acc-t)}#ahome .ah-rel.w{background:rgba(247,179,43,.2);color:var(--fo-amber)}
#ahome .sk{display:grid;gap:.4rem}#ahome .sk .r{display:flex;justify-content:space-between;align-items:center;gap:.6rem;padding:.4rem 0;border-bottom:1px solid var(--fo-line);font-size:.9rem}#ahome .sk .t{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#ahome .sk b{flex:0 0 auto;padding:2px 10px;border-radius:99px;font-size:12.5px}#ahome .sk b.o{background:rgba(255,107,112,.18);color:var(--fo-red)}#ahome .sk b.l{background:rgba(247,179,43,.2);color:var(--fo-amber)}
@media(max-width:1180px){#ahome .fo-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}#ahome .fo-row,#ahome .fo-row.r2{grid-template-columns:1fr}}
@media(max-width:700px){#ahome{gap:14px}#ahome .fo-hd h2{font-size:1.6rem}#ahome .fo-hd{flex-direction:column;align-items:stretch}#ahome .fo-pill{width:100%;justify-content:space-between}#ahome .fo-menu{inset-inline:0;min-width:0}
#ahome .fo-kpis{gap:10px}#ahome .ah-card{padding:14px;border-radius:20px}#ahome .kpi .v{font-size:1.3rem}#ahome .kpi .lb{font-size:.9rem}#ahome .kpi svg.sp{max-width:52%}#ahome .fo-kf{flex-wrap:wrap}
#ahome .dn-w{gap:12px}#ahome .ah-g2{grid-template-columns:1fr}
#ahome .fo-ot thead{display:none}#ahome .fo-ot,#ahome .fo-ot tbody{display:block}#ahome .fo-ot tr{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"cu am" "id bd";gap:2px 12px;padding:12px 4px;border-bottom:1px solid var(--fo-line)}#ahome .fo-ot tbody tr:last-child{border-bottom:0}#ahome .fo-ot td{display:block;border:0;padding:0;max-width:none;white-space:normal}#ahome .fo-ot td.cu{grid-area:cu}#ahome .fo-ot td.am{grid-area:am;text-align:end}#ahome .fo-ot td.id{grid-area:id;align-self:center}#ahome .fo-ot td.st{grid-area:bd;text-align:end}#ahome .fo-ot td.ac{display:none}
#ahome .ah-act{display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%}#ahome .ah-quick{display:grid;grid-template-columns:1fr 1fr;gap:8px}#ahome .ah-quick .ah-btn{width:100%}#ahome .ah-rqb{display:grid;grid-template-columns:1fr 1fr;gap:8px}#ahome .ah-rqb .ah-btn{width:100%}#ahome .ah-sh{flex-wrap:wrap}#ahome .ah-sl{width:100%;justify-content:flex-start}
}
`.replace(/#ahome /g, "#ahome:not(#_) ");
    document.head.appendChild(st);
  };
  const ICONS = {
    sales: '<path d="M3 17l6-6 4 4 7-8"/><path d="M14 7h6v6"/>', orders: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/>',
    wait: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', avg: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    wallet: '<path d="M3 7a2 2 0 0 1 2-2h12v4"/><path d="M3 7v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/><path d="M21 11h-4a2 2 0 0 0 0 4h4z"/>',
    coins: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.6 12.4a1 1 0 0 0 1 .8h8.6a1 1 0 0 0 1-.8L20 7H6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 14.2c2.6.3 4.5 2.1 4.5 5"/>',
    cal: '<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 3v3M16 3v3"/>', cv: '<path d="M6 9l6 6 6-6"/>',
    mega: '<path d="M3 11v3a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12"/>',
    dots: '<circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/>',
  };
  const svgi = (k, c) => '<svg viewBox="0 0 24 24"' + (c ? ' class="' + c + '"' : "") + ' aria-hidden="true">' + ICONS[k] + "</svg>";
  const stOf = s => (GROUPS.find(g => g.k === s) || (s === "echec" ? GROUPS[4] : GROUPS[0]));
  /* الحالة الحقيقية عند الشركة: حالة الطرد من قائمة الشركة ثم آخر حالة خام مزامَنة، وإلا حالة الطلب المحلية (والجديد/المؤكَّد غير المرسَل بوسم صريح) */
  function realSt(o) {
    const a = A(), g = stOf(o.status); let t = null; try { t = a.trackingOf && a.trackingOf(o); } catch (e) { }
    if (!t) return o.status === "nouvelle" || !o.status ? { t: "جديد", c: g.c } : o.status === "confirmee" ? { t: "مؤكَّد — لم يُرسل للشركة", c: g.c } : { t: g.t, c: g.c };
    let raw = "", gone = false; try {
      const Y = typeof AdminYd !== "undefined" ? AdminYd : null, rows = (Y && Y.S.rows) || [], r = rows.find(x => String(x.tracking) === String(t.tracking)); raw = (r && r.status) || "";
      /* طرد مسجَّل محلياً لكنه غير موجود في قائمة الشركة (حُذف هناك) ⟵ لا نعرض حالة قديمة محفوظة */
      if (!r && rows.length && (!t.company || t.company === "yalidine") && ["confirmee", "nouvelle", "expediee"].includes(o.status)) {
        const tm = d => { const x = new Date(String(d || "").replace(" ", "T")).getTime(); return isFinite(x) ? x : 0; }, oldest = Math.min.apply(null, rows.map(x => tm(x.date)).filter(Boolean).concat([Infinity]));
        if (tm(o.date) >= oldest) gone = true;
      }
    } catch (e) { }
    if (gone) return { t: "⚠️ الطرد غير موجود عند الشركة (حُذف)", c: "#f87171" };
    if (!raw) { try { raw = ((a.shipRaw || {})[o.id] || {}).raw || ""; } catch (e) { } }
    try { if (a.coStale && a.coStale(o)) return { t: "⚠️ لا حالة من الشركة بعد", c: "#e08a1a" }; } catch (e) { }
    return { t: raw || (g.t + " (بانتظار الشركة)"), c: g.c };
  }
  let _soft = 0; function refreshSoft() { clearTimeout(_soft); _soft = setTimeout(() => { const r = $("ahome"); if (r && r.offsetParent !== null) { try { render(); } catch (e) { } } }, 600); }
  function orders() { return (A().orders || []).filter(o => o && o.date && !isNaN(new Date(o.date))); }
  const okOrder = o => !["annulee", "echec"].includes(o.status);
  function range(days, back) { /* [from, to) بمنتصف الليل المحلي */
    const end = day0(Date.now()) + DAY - back * days * DAY, start = end - days * DAY; return [start, end];
  }
  function bucket(list, from, to, step, key) {
    const n = Math.round((to - from) / step), v = Array(n).fill(0);
    list.forEach(o => { const t = new Date(o.date).getTime(); if (t >= from && t < to) { const i = Math.min(n - 1, Math.floor((t - from) / step)); v[i] += key(o); } });
    return v;
  }
  const sum = a => a.reduce((s, x) => s + x, 0);
  function delta(cur, prev) {
    if (!prev && !cur) return { c: "eq", t: "—", p: "" };
    if (!prev) return { c: "up", t: "جديد", p: "" };
    const p = Math.round((cur - prev) / prev * 100);
    return { c: p > 0 ? "up" : p < 0 ? "dn" : "eq", t: (p > 0 ? "▲ " : p < 0 ? "▼ " : "") + Math.abs(p) + "%", p: "" };
  }
  function fdelta(cur, prev) {
    if (!prev && !cur) return { c: "eq", t: "—" };
    if (!prev) return { c: "up", t: "جديد" };
    const p = Math.round((cur - prev) / Math.abs(prev) * 1000) / 10, v = Math.abs(p).toLocaleString("fr-DZ", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%";
    return { c: p > 0 ? "up" : p < 0 ? "dn" : "eq", t: (p > 0 ? "↑ +" : p < 0 ? "↓ −" : "") + v };
  }
  function spark(vals) {
    const W = 120, H = 36, n = vals.length; if (n < 2) return "";
    const hi = Math.max(1, ...vals), lo = Math.min(0, ...vals), rg = (hi - lo) || 1;
    const d = vals.map((v, i) => (i ? "L" : "M") + (i * W / (n - 1)).toFixed(1) + " " + (H - 4 - ((v - lo) / rg) * (H - 10)).toFixed(1)).join(" ");
    return `<svg class="sp" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="sf" d="${d} L${W} ${H} L0 ${H}Z"/><path class="sl" d="${d}"/></svg>`;
  }
  function fkpi(ic, label, value, dl, vals, go, all) {
    return `<div class="ah-card kpi${go ? " ah-clk" : ""}"${go ? ` data-go="${go}"${all ? ' data-all="1"' : ""} role="button" tabindex="0"` : ""}><span class="ic">${svgi(ic)}</span><span class="lb">${label}</span><div class="v">${value}</div><div class="fo-kf">${dl ? `<span class="d ${dl.c}" title="مقارنة بالفترة السابقة"><bdi dir="ltr">${dl.t}</bdi></span>` : '<span class="d eq">&nbsp;</span>'}${spark(vals)}</div></div>`;
  }
  const dateLabel = (t, hourly) => { const d = new Date(t); return hourly ? d.getHours() + ":00" : d.toLocaleDateString("ar-DZ", { day: "numeric", month: "short" }); };

  function chartSvg(vals, labels, fmt, W) {
    const H = 236, L = 48, R = 14, T = 14, B = 32, n = vals.length, m = Math.max(1, ...vals);
    const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10], e = Math.pow(10, Math.floor(Math.log10(m / 5))), f = steps.find(k => k * e * 5 >= m - 1e-9) || 10;
    let tick = f * e; if (S.metric !== "sales") tick = Math.max(1, Math.ceil(tick - 1e-9)); const top = tick * 5;
    const x = i => L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)), y = v => T + (H - T - B) * (1 - v / top);
    const line = "M" + vals.map((v, i) => x(i).toFixed(1) + " " + y(v).toFixed(1)).join(" L"), area = line + " L" + x(n - 1).toFixed(1) + " " + y(0).toFixed(1) + " L" + x(0).toFixed(1) + " " + y(0).toFixed(1) + "Z";
    let g = "", vg = "", xl = "";
    for (let k = 0; k <= 5; k++) { const yy = y(tick * k); g += `<line class="gl" x1="${L}" x2="${W - R}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}"/><text x="${L - 8}" y="${(yy + 4).toFixed(1)}" text-anchor="end">${fmt(tick * k)}</text>`; }
    const per = Math.max(2, Math.floor((W - L - R) / 72)), every = Math.max(1, Math.ceil(n / per));
    labels.forEach((t, i) => { const last = i === n - 1; if (i % every !== 0 && !(last && (n - 1) % every >= every * .6)) return; const xx = x(i).toFixed(1); vg += `<line class="vg" x1="${xx}" x2="${xx}" y1="${T}" y2="${H - B}"/>`; xl += `<text x="${xx}" y="${H - 8}" text-anchor="${i === 0 ? "start" : last ? "end" : "middle"}">${t}</text>`; });
    return { svg: `<svg class="chs" style="direction:ltr" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${S.metric === "sales" ? "مخطط المبيعات" : "مخطط الطلبات"}"><defs><linearGradient id="ah-g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:var(--fo-acc);stop-opacity:.34"/><stop offset="1" style="stop-color:var(--fo-acc);stop-opacity:0"/></linearGradient></defs>${g}${vg}<path class="ar" d="${area}"/><path class="ln" d="${line}"/><line class="gx" id="ah-cx" y1="${T}" y2="${H - B}" opacity="0"/><circle class="gd" id="ah-cd" r="5.5" cx="0" cy="0" opacity="0"/>${xl}</svg>`, x, y, W, H, n };
  }
  /* يرسم المنحنى بعرض الحاوية الفعلي (فالخط 12.5px حقيقي على الهاتف) ويثبّت الإيضاح عند ذروة الفترة كالنموذج؛ المرور/اللمس يحرّكه */
  function drawChart() {
    const box = $("ah-ch"), D = S.cd; if (!box || !D) return;
    if (D.empty) { box.innerHTML = '<div class="em">لا طلبات في هذه الفترة بعد.</div>'; return; }
    const ch = chartSvg(D.series, D.labels, D.fmt, Math.max(260, Math.round(box.clientWidth || 640)));
    box.innerHTML = ch.svg + '<div class="tip" id="ah-tip"></div>';
    const svg = box.querySelector("svg"), tip = $("ah-tip"), cx = $("ah-cx"), cd = $("ah-cd"), n = ch.n;
    let peak = 0; D.series.forEach((v, i) => { if (v > D.series[peak]) peak = i; });
    const at = i => {
      const X = ch.x(i), Y = ch.y(D.series[i]); cx.setAttribute("x1", X); cx.setAttribute("x2", X); cx.setAttribute("opacity", 1); cd.setAttribute("cx", X); cd.setAttribute("cy", Y); cd.setAttribute("opacity", 1);
      tip.replaceChildren(); const sp = document.createElement("span"), b = document.createElement("b");
      sp.textContent = D.labels[i]; b.textContent = S.metric === "sales" ? money(D.series[i]) : num(D.series[i]) + " طلب"; tip.append(sp, b);
      const r = svg.getBoundingClientRect(), k = r.width / ch.W, w = tip.offsetWidth || 130, h = tip.offsetHeight || 52;
      tip.style.left = Math.max(0, Math.min(r.width - w, X * k - w / 2)) + "px"; tip.style.top = (Y * k - h - 12 < 0 ? Y * k + 14 : Y * k - h - 12) + "px"; tip.classList.add("on");
    };
    const move = e => { const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * ch.W; at(Math.max(0, Math.min(n - 1, Math.round((px - 48) / ((ch.W - 62) / Math.max(1, n - 1)))))); };
    svg.addEventListener("pointermove", move); svg.addEventListener("pointerdown", move); svg.addEventListener("pointerleave", () => at(peak));
    at(peak);
  }
  function donut(counts) {
    const total = sum(counts), R = 70, r = 48, C = 78, Z = 156;
    if (!total) return `<svg viewBox="0 0 ${Z} ${Z}" aria-hidden="true"><circle cx="${C}" cy="${C}" r="${(R + r) / 2}" fill="none" style="stroke:var(--fo-tile2)" stroke-width="${R - r}"/></svg>`;
    let a0 = -Math.PI / 2, out = "";
    counts.forEach((c, i) => {
      if (!c) return; const a1 = a0 + c / total * 2 * Math.PI, gap = Math.min(.045, (a1 - a0) / 3), s = a0 + gap, e = a1 - gap, large = e - s > Math.PI ? 1 : 0;
      const P = (rad, a) => (C + rad * Math.cos(a)).toFixed(2) + " " + (C + rad * Math.sin(a)).toFixed(2);
      out += `<path d="M${P(R, s)} A${R} ${R} 0 ${large} 1 ${P(R, e)} L${P(r, e)} A${r} ${r} 0 ${large} 0 ${P(r, s)}Z" fill="${GROUPS[i].c}"><title>${GROUPS[i].t}: ${c}</title></path>`; a0 = a1;
    });
    return `<svg viewBox="0 0 ${Z} ${Z}" role="img" aria-label="توزيع الطلبات حسب الحالة">${out}<text x="${C}" y="${C + 2}" text-anchor="middle" style="fill:var(--fo-txt);font-size:26px;font-weight:900">${num(total)}</text><text x="${C}" y="${C + 22}" text-anchor="middle" style="fill:var(--fo-mut);font-size:12.5px">طلب</text></svg>`;
  }
  const roleOk = k => { try { const R = window.AdminRoles; return !R || !R.state || !R.state.me || !R.TAB_PERM || !(k in R.TAB_PERM) || R.tabAllowed(R.state.me, k); } catch (e) { return true; } },   /* الدور المسجَّل لا يرى روابط أو أرقام قسم لا يملكه (المالية/المدفوعات…) */
    hasTab = k => roleOk(k) && [...document.querySelectorAll(".nav-btn")].some(b => !b.classList.contains("rl-hid") && (b.getAttribute("onclick") || "").includes("'" + k + "'")), hasRuqya = () => typeof AdminRuqya !== "undefined" && hasTab("ruqya");   /* مواعيد الرقية خاصة بموقع البائع فقط */
  /* وصول سريع إلى ما يُستعمل كل يوم (يُخفى ما ليس له قسم في هذه النسخة/الصلاحية) */
  function quickBar(waiting) {
    let toPack = 0; try { if (typeof AdminPack !== "undefined" && AdminPack.count && hasTab("pack")) { toPack = S.packN || 0; AdminPack.count().then(n => { if (n !== null && n !== S.packN) { S.packN = n; refreshSoft(); } }); } } catch (e) { }   /* العدد من قائمة التجهيز نفسها (دالة الخادم) لا من حالة الطلبات */
    /* ترتيب الاختصارات (طلب صاحب المتجر): الطلبات معاً ثم المنتج والعملاء (الأرباح والمسجلة والرقية تُفتح من القائمة/البطاقة)؛ كل مجموعة في صفها وما لا قسم له في هذه النسخة يُخفى */
    let nPre = 0; try { nPre = typeof AdminPreSend !== "undefined" ? AdminPreSend.pending().length : 0; } catch (e) { }
    const G = [
      [["neword", "+ طلب", hasTab("orders"), 1], ["orders", "كل الطلبات", hasTab("orders"), 0], ["orders-new", "الطلبات الجديدة" + (waiting ? " (" + num(waiting) + ")" : ""), 1, 0], ["pack", "تجهيز الطلبات" + (toPack ? " (" + num(toPack) + ")" : ""), hasTab("pack"), 0], ["presend", "قبل الإرسال" + (nPre ? " (" + num(nPre) + ")" : ""), hasTab("orders") && typeof AdminPreSend !== "undefined", 0], ["sent", "المرسَلة اليوم", hasTab("shipped") && typeof AdminSent !== "undefined", 0]],
      [["newp", "+ منتج", 1, 1], ["customers", "العملاء", hasTab("customers"), 0]]
    ];      /* أزرار الرقية حُذفت من الاختصارات (طلب صاحب المتجر): تبقى في بطاقة «مواعيد الرقية» أسفلها */
    return G.map(g => g.filter(q => q[2])).filter(g => g.length).map(g => '<div class="ah-quick">' + g.map(q => '<button type="button" class="ah-btn' + (q[3] ? "" : " gh") + '" data-go="' + q[0] + '">' + q[1] + '</button>').join("") + '</div>').join("");
  }
  function ruqyaCard() {
    if (!hasRuqya()) return "";
    const r = AdminRuqya.summary();
    if (!r.loaded) { AdminRuqya.warm(refreshSoft); return '<div class="ah-card" style="margin:0 0 14px;min-height:118px"><h3>مواعيد الرقية <small>جارٍ التحميل…</small></h3></div>'; }
    if (r.err) return "";
    const nd = r.nextDay ? new Date(r.nextDay + "T12:00:00").toLocaleDateString("ar-DZ", { weekday: "long", day: "numeric", month: "long" }) : "لا مواعيد قادمة";
    return '<div class="ah-card" style="margin:0 0 14px"><h3>مواعيد الرقية <small>' + nd + '</small></h3><div class="ah-rqs">' +
      '<div><b>' + num(r.pending) + '</b><span>بانتظار التأكيد</span></div><div><b>' + num(r.today) + '</b><span>مواعيد اليوم</span></div>' +
      '<div><b>' + num(r.am) + '/' + r.cap + '</b><span>جلسات صباحاً</span></div><div><b>' + num(r.pm) + '/' + r.cap + '</b><span>جلسات مساءً</span></div></div>' +
      '<div class="ah-rqb"><button type="button" class="ah-btn" data-go="ruqya-new">حجز موعد يدوي</button><button type="button" class="ah-btn gh" data-go="ruqya-pending">بانتظار التأكيد</button>' + (r.uv ? '<button type="button" class="ah-btn" data-go="ruqya-uv">واتساب غير مؤكَّد (' + num(r.uv) + ')</button>' : '') + '<button type="button" class="ah-btn gh" data-go="ruqya">كل المواعيد</button></div></div>';
  }
  /* صافي كل شركة توصيل (ما يخصّك بعد العمولة والتوصيل والإرجاع) كما في «تفاصيل الدفع» */
  /* إحصائيات اليوم: الطلبات التي أُرسلت اليوم إلى شركات التوصيل (من سجلّ الإرسال نفسه الذي يقرأه «المرسَلة اليوم») — العدد، السعر الإجمالي (مجموع ما يدفعه الزبائن)، سعر التوصيل (تعريفة الشركة إن عُرفت وإلا رسم الطلب)، والصافي = الإجمالي − التوصيل (قبل كلفة البضاعة) */
  function todayStats() {
    const a = A(); if (!a) return null;
    let reg = {}; try { reg = (typeof AdminYd !== "undefined" && AdminYd.sentLog) ? (AdminYd.sentLog() || {}) : (JSON.parse(localStorage.getItem("alyssum_yd_sent") || "{}") || {}); } catch (e) { reg = {}; }      /* على الهاتف قد لا يكون AdminYd جاهزاً عند أول رسم: يُقرأ السجلّ المحفوظ مباشرة */
    const f = new Date(); f.setHours(0, 0, 0, 0); const from = f.getTime(), to = from + 864e5, seen = new Set(), by = {}; let n = 0, total = 0, del = 0, miss = 0, est = 0;
    Object.keys(reg).forEach(tr => {
      const x = reg[tr]; if (!x || !(x.at >= from && x.at < to) || seen.has(String(x.id))) return; seen.add(String(x.id)); n++;
      const o = (a.orders || []).find(q => String(q.id) === String(x.id)); if (!o) { miss++; return; }
      const t = Number(o.total) || 0; let fee = 0; try { fee = a.carrierFee ? (a.carrierFee(x.co, o) || 0) : 0; } catch (e) { } if (!fee) { fee = Number(o.fee) || 0; est++; }
      total += t; del += fee; const g = by[x.co || ""] || (by[x.co || ""] = { n: 0, total: 0, del: 0 }); g.n++; g.total += t; g.del += fee;
    });
    return { n, total, del, net: total - del, miss, est, by };
  }
  function todayCard() {
    const T = todayStats(); if (!T) return "";
    /* سجلّ الإرسال يصل من الخادم بعد الإقلاع (خصوصاً على الهاتف): إعادة رسم هادئة حتى 3 مرات إن كان العدّ صفراً */
    if (!T.n && (S._tr = (S._tr || 0) + 1) <= 3) setTimeout(() => { try { refreshSoft(); } catch (e) { } }, 3500 * S._tr);
    const tile = (lb, v, sub, red) => '<div class="ah-pc" data-noco><b>' + lb + '</b><strong' + (red ? ' style="color:#fca5a5"' : "") + '>' + v + '</strong><span>' + sub + '</span></div>';
    const hint = (T.miss ? " · " + num(T.miss) + " طلب محذوف لا يُحسب مبلغه" : "") + (T.est ? " · تعريفة الشركة غير معروفة لـ" + num(T.est) + " فاستُعمل رسم الطلب" : "");
    return '<div class="ah-card" style="margin:0 0 14px"><h3>إحصائيات اليوم <small>الطلبات المرسَلة اليوم إلى شركات التوصيل</small></h3><div class="ah-pay ah-pays">'
      + tile("عدد الطلبات المرسَلة", num(T.n), "اليوم") + tile("السعر الإجمالي", money(T.total), "مجموع ما يدفعه الزبائن") + tile("سعر التوصيل", money(T.del), "تعريفة الشركات") + tile("الصافي", money(T.net), "الإجمالي − التوصيل", T.net < 0) + "</div>"
      + coToday(T) + (hint ? '<div class="hint" style="margin:.5rem 0 0">' + hint.slice(3) + "</div>" : "") + "</div>";
  }
  /* لا تُخلط حسابات الشركات: عند وجود أكثر من شركة أُرسل إليها اليوم يظهر جدول لكل شركة على حدة */
  const esc = x => String(x == null ? "" : x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const coName = k => { try { return (typeof AdminCoStats !== "undefined" ? AdminCoStats.nameOf(k) : "") || ((A().allDeliveryCompanies() || {})[k] || {}).name || k || "—"; } catch (e) { return k || "—"; } };
  function coToday(T) {
    const ks = Object.keys(T.by || {}).filter(k => T.by[k] && T.by[k].n); if (ks.length < 2) return "";
    return '<div class="ah-cot"><b>حسب شركة التوصيل</b><table><thead><tr><th></th><th>الطلبات</th><th>السعر الإجمالي</th><th>التوصيل</th><th>الصافي</th></tr></thead><tbody>' + ks.map(k => { const g = T.by[k]; return "<tr><td>" + esc(coName(k)) + "</td><td>" + num(g.n) + "</td><td>" + money(g.total) + "</td><td>" + money(g.del) + "</td><td>" + money(g.total - g.del) + "</td></tr>"; }).join("") + "</tbody></table></div>";
  }
  function payCard() {
    if (typeof AdminPayments === "undefined" || !hasTab("payments")) return "";
    const P = AdminPayments;
    if (!P.S.loaded) { if (!P.S.loading) { try { P.load().then(refreshSoft).catch(() => { }); } catch (e) { } } return '<div class="ah-card" style="margin:0 0 14px;min-height:150px"><h3>صافي الشركات <small>جارٍ التحميل…</small></h3></div>'; }
    let L; try { L = P.coNets(); } catch (e) { return ""; }
    try { const en = A().enabledCompanyKeys ? A().enabledCompanyKeys() : null; if (Array.isArray(en)) { L = L.filter(g => en.indexOf(g.k) >= 0); en.forEach(k => { if (!L.some(g => g.k === k)) L.push({ k, net: 0, got: 0, nDone: 0, nRet: 0, nExp: 0, netExp: 0 }); }); } } catch (e) { }      /* كل الشركات المفعّلة تظهر؛ التي لا مستحقات لها تُكتب «لا مستحقات» فلا يُظنّ أنها حُذفت */
    if (!L.length) return "";
    const nm = k => (typeof AdminCoStats !== "undefined" ? AdminCoStats.nameOf(k) : k), esc = x => String(x == null ? "" : x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const tot = L.reduce((t, g) => t + g.net, 0);
    /* كشوف الدفع المستوردة «المدفوعة» تُعدّ مسوّاة فتخرج من المستحق (net=0) بتصميم صفحة المدفوعات؛ نُظهرها هنا لكل شركة كي لا يبدو الصفر «لم يُحمَّل شيء» */
    const stm = {}; try { const ya = A().ydActual || {}; Object.keys(ya).forEach(t => { const x = ya[t]; if (!x || x.pend) return; const k = x.co || "yalidine", g = stm[k] || (stm[k] = { n: 0, net: 0 }); g.n++; g.net += Number(x.net) || 0; }); } catch (e) { }
    const sd = g => stm[g.k] ? '<span class="ah-sd">كشوف مدفوعة: ' + num(stm[g.k].n) + '\u00a0طرد · ' + money(stm[g.k].net) + '</span>' : "", stT = Object.keys(stm).reduce((t, k) => t + stm[k].net, 0);
    return '<div class="ah-card" style="margin:0 0 14px"><h3>صافي الشركات <small>المجموع ' + money(tot) + (stT ? ' · مُسوّى بكشوف ' + money(stT) : "") + '</small></h3><div class="ah-pay">' + L.map(g => '<div class="ah-pc" data-noco><b>' + esc(nm(g.k)) + '</b>' + (!g.net && !g.got && !g.nExp ? '<strong style="opacity:.6;font-size:1rem">' + (stm[g.k] ? 'مُسوّى بالكشف' : 'لا مستحقات') + '</strong>' + sd(g) + '</div>' : '<strong' + (g.net < 0 ? ' style="color:#fca5a5"' : "") + '>' + money(g.net) + '</strong><span>الصافي · ' + num(g.nDone) + '\u00a0مسلَّم' + (g.nRet ? ' · ' + num(g.nRet) + '\u00a0مرتجع' : "") + '</span><span>لم يُستلم بعد (عند الشركة)</span><span class="v">' + money(g.got) + '</span>' + (g.nExp ? '<span class="w">في الطريق ' + num(g.nExp) + ' · ' + money(g.gotExp) + '</span><span class="w">الصافي المتوقع ' + money(g.netExp) + '</span>' : "") + sd(g) + '</div>')).join("") + '</div><div class="ah-rqb"><button type="button" class="ah-btn gh" data-go="payments">تفاصيل الدفع</button></div></div>';
  }
  /* أداء الحملات الإعلانية (حملة لكل منتج) مع تفعيل/تعطيل مباشر؛ المنتهية بتاريخ «إلى» لا تظهر. الأرقام من حساب صفحة الإعلانات نفسه (adSummary): الطلبات المسلَّمة والعائد على الإنفاق */
  function campsCard(P) {
    const a = A(); if (!a || !a.fin || !a.fin.ads || typeof a.adAllCamps !== "function") return "";
    const today = a.isoDay ? a.isoDay() : new Date().toISOString().slice(0, 10);
    let L; try { L = a.adAllCamps(); } catch (e) { return ""; }
    L = L.filter(c => c.cur && !(c.cfg.to && c.cfg.to < today) && (a.products || []).some(p => p.slug === c.slug));
    const SM = {}; try { if (a.adSummary && L.length) ((a.adSummary({ from: P.f1, to: P.t1 }) || {}).rows || []).forEach(r => { SM[r.c.id] = r; }); } catch (e) { }
    const head = '<h3><span>أداء الحملات الإعلانية</span><button type="button" class="fo-all" data-go="ads">عرض الكل</button></h3>';
    if (!L.length) return '<div class="ah-card fo-cp">' + head + '<div class="em">لا حملات إعلانية بعد.</div></div>';
    return '<div class="ah-card fo-cp">' + head + '<div class="fo-cm">' + L.map(c => {
      const p = (a.products || []).find(x => x.slug === c.slug), off = !!c.cfg.off, r = SM[c.id];
      const m = off ? "<i>معطّلة</i>" : r ? num(r.units) + " <i>مسلّمة</i> · <i>العائد على الإنفاق</i> " + (r.roi == null ? "—" : Math.round(r.roi) + "%") : c.cfg.from ? "<i>منذ</i> " + esc(c.cfg.from) : "<i>نشطة</i>";
      return '<div class="fo-cr' + (off ? " off" : "") + '"><span class="fo-ci">' + svgi("mega") + '</span><div class="fo-cb"><b>' + esc(c.cfg.name || (p ? p.title : c.slug)) + "</b><span>" + (c.cfg.name && p ? esc(p.title) + " · " : "") + m + '</span></div><button type="button" class="fo-sw" role="switch" aria-checked="' + (off ? "false" : "true") + '" aria-label="' + (off ? "تفعيل الحملة" : "تعطيل الحملة") + '" data-adt="' + esc(c.key || c.slug) + '"></button></div>';
    }).join("") + "</div></div>";
  }
  /* آخر الطلبات غير المسلَّمة بحالتها الحقيقية عند الشركة (قرار المالك السابق يبقى): رقم الطلب، العميل (الولاية والتاريخ تحته)، المبلغ، الحالة */
  function ordersCard(last, lastSt) {
    const rows = last.map((o, i) => { const c = lastSt[i].c; return `<tr class="cl" data-o="${i}"><td class="id"></td><td class="cu"><b></b><small></small></td><td class="am">${money(o.total)}</td><td class="st"><span class="bd" data-rs="${i}" style="background:${c}2e;border-color:${c}99;color:var(--fo-txt);color:color-mix(in srgb,${c} 60%,var(--fo-txt))"></span></td><td class="ac"><button type="button" class="fo-dots" aria-label="فتح الطلب">${svgi("dots")}</button></td></tr>`; }).join("");
    return '<div class="ah-card fo-od"><h3><span>آخر الطلبات <small>غير المسلَّمة بعد</small></span><button type="button" class="fo-all" data-go="orders" data-all="1">عرض الكل</button></h3>' + (last.length ? `<div class="ah-sw"><table class="ah-scr fo-ot"><thead><tr><th>رقم الطلب</th><th>العميل</th><th>المبلغ</th><th>الحالة</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="em">لا طلبات غير مسلَّمة الآن.</div>') + "</div>";
  }
  /* الربح الصافي لبطاقة المؤشر + منحنى يومي صغير من حساب الأرباح نفسه (يُخفى بلا صلاحية المالية) */
  function profitKpi(P, hourly) {
    const a = A(); if (!hasTab("finance") || !a.computeFinance) return null; let K, K0;
    try { K = a.computeFinance(0, { from: P.f1, to: P.t1 }).K; K0 = a.computeFinance(0, { from: P.f0, to: P.t0 }).K; } catch (e) { return null; } if (!K) return null;
    let vals = []; try { const from = hourly ? day0(Date.now()) - 6 * DAY : P.f1, n = Math.max(1, Math.round((P.t1 - from) / DAY)), g = Math.max(1, Math.ceil(n / 31)); for (let i = 0; i < n; i += g) vals.push((a.computeFinance(0, { from: from + i * DAY, to: Math.min(P.t1, from + (i + g) * DAY) }).K || {}).real || 0); } catch (e) { vals = []; }
    return { val: K.real || 0, d: fdelta(K.real || 0, K0 ? K0.real || 0 : 0), vals };
  }
  /* الفترة: 1 اليوم، 7، 30، -1 هذا الشهر، 0 مخصصة (من/إلى)؛ والفترة السابقة بالطول نفسه للمقارنة */
  function span() {
    let days = S.days, f1, t1;
    if (days === -1) { const d = new Date(); f1 = new Date(d.getFullYear(), d.getMonth(), 1).getTime(); t1 = day0(Date.now()) + DAY; days = Math.max(1, Math.round((t1 - f1) / DAY)); }
    else if (days === 0) {
      const x = new Date(S.from + "T00:00:00").getTime(), y = new Date(S.to + "T00:00:00").getTime();
      if (isFinite(x) && isFinite(y) && y >= x) { f1 = day0(x); t1 = day0(y) + DAY; days = Math.max(1, Math.min(366, Math.round((t1 - f1) / DAY))); if (days === 366) f1 = t1 - 366 * DAY; }
      else { S.days = 7; return span(); }
    } else { [f1, t1] = range(days, 0); }
    const L = t1 - f1; return { days, f1, t1, f0: f1 - L, t0: f1, hourly: days === 1 };
  }
  const perTxt = days => S.days === 1 ? "اليوم" : S.days === -1 ? "هذا الشهر" : S.days === 0 ? "من " + S.from + " إلى " + S.to : days <= 10 ? "آخر " + days + " أيام" : "آخر " + days + " يوماً";
  const perLabel = () => S.days === 1 ? "اليوم" : S.days === -1 ? "هذا الشهر" : S.days === 0 ? "فترة مخصصة" : S.days <= 10 ? "آخر " + S.days + " أيام" : "آخر " + S.days + " يوماً";
  const iso = d => { const x = new Date(d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const pct = (x, n) => n ? (Math.round(x / n * 1000) / 10).toLocaleString("fr-DZ") + "%" : "—";
  const isConf = o => ["confirmee", "expediee", "livree", "echec"].indexOf(o.status) >= 0;      /* «مؤكَّدة»: أُكِّدت أو أُرسلت أو سُلّمت أو فشلت/رجعت */
  const C_OK = "#199e70", C_RET = "#d55181", C_RUN = "#3987e5";
  /* بطاقة نسب التسليم والإرجاع: شريط مقسَّم + النسب من الطلبات المؤكَّدة في الفترة */
  function ratesCard(cur, perT) {
    const c = cur.filter(isConf), n = c.length, d = c.filter(o => o.status === "livree").length, r = c.filter(o => o.status === "echec").length, p = n - d - r;
    const seg = (v, col) => v ? `<i style="flex:${v};background:${col}"></i>` : "";
    const col = (lb, v, col, cls) => `<div class="rt-c"><span><u style="background:${col}"></u>${lb}</span><b>${num(v)}</b><div class="rt-m"><i style="width:${n ? Math.max(2, v / n * 100) : 0}%;background:${col}"></i></div><small>${pct(v, n)} من ${num(n)} مؤكَّدة</small></div>`;
    return `<div class="ah-card"><h3>نسب التسليم والإرجاع <small>${perT} · ${num(cur.length)} طلب أُنشئ</small></h3>${n ? `<div class="rt-bar">${seg(d, C_OK)}${seg(p, C_RUN)}${seg(r, C_RET)}</div><div class="rt-g">${col("تم التسليم", d, C_OK)}${col("مرتجعة / فشل", r, C_RET)}${col("قيد الطريق", p, C_RUN)}</div>${coRates(c)}` : '<div class="em">لا طلبات مؤكَّدة في هذه الفترة</div>'}</div>`;
  }
  /* نسب التسليم والإرجاع لكل شركة توصيل على حدة (أكثر من شركة فقط)؛ الطلبات المؤكَّدة التي لم تُرسَل بعد في سطر مستقل */
  function coRates(c) {
    const a = A(), g = {}; c.forEach(o => { let k = ""; try { const t = a.trackingOf && a.trackingOf(o); k = (t && t.company) || ""; } catch (e) { } const x = g[k] || (g[k] = { n: 0, d: 0, r: 0 }); x.n++; if (o.status === "livree") x.d++; else if (o.status === "echec") x.r++; });
    const ks = Object.keys(g).filter(k => k); if (ks.length < 2) return "";
    const row = (lb, x) => "<tr><td>" + lb + "</td><td>" + num(x.n) + "</td><td>" + pct(x.d, x.n) + "</td><td>" + pct(x.r, x.n) + "</td><td>" + pct(x.n - x.d - x.r, x.n) + "</td></tr>";
    return '<div class="ah-cot"><b>حسب شركة التوصيل</b><table><thead><tr><th></th><th>مؤكَّدة</th><th>تسليم</th><th>إرجاع</th><th>في الطريق</th></tr></thead><tbody>' + ks.map(k => row(esc(coName(k)), g[k])).join("") + (g[""] ? row("لم تُرسَل بعد", g[""]) : "") + "</tbody></table></div>";
  }
  /* نسبة التسليم لكل ولاية: أكثر 8 ولايات طلباً (كل التواريخ)، والنسبة من الطلبات المنتهية (سُلّمت أو رجعت)؛ الولاية الصفرية تظهر بالأحمر */
  function wilayaCard(all) {
    const a = A(), m = {};
    all.filter(isConf).forEach(o => { let nm = String(o.wilaya || "").trim(); try { const w = a.wCo && a.wCo(nm); if (w && w.name) nm = w.name; } catch (e) { } nm = nm || "—"; const g = m[nm] || (m[nm] = { n: 0, d: 0, r: 0 }); g.n++; if (o.status === "livree") g.d++; else if (o.status === "echec") g.r++; });
    const L = Object.keys(m).map(k => Object.assign({ k }, m[k])).sort((x, y) => y.n - x.n || x.k.localeCompare(y.k)).slice(0, 8);
    const rows = L.map(g => { const fin = g.d + g.r, rate = fin ? g.d / fin : null, c = rate == null ? "rgba(255,255,255,.3)" : rate === 0 ? "#e5484d" : rate < .5 ? "#e08a1a" : rate < .8 ? C_RUN : C_OK; return `<tr><td data-wl></td><td style="width:42%"><div class="rt-m"><i style="width:${rate == null ? 0 : Math.max(rate ? 3 : 0, rate * 100)}%;background:${c}"></i></div></td><td style="color:${rate != null && rate >= .8 ? "var(--fo-acc-t)" : c};font-weight:800;white-space:nowrap">${rate == null ? "—" : pct(g.d, fin)}</td><td style="text-align:end">${num(g.n)}</td></tr>`; }).join("");
    return `<div class="ah-card"><h3>نسبة التسليم حسب الولاية <small>أعلى 8 بالطلبات · كل التواريخ</small></h3>${L.length ? `<table><thead><tr><th>الولاية</th><th>المسلَّمة</th><th></th><th style="text-align:end">الطلبات</th></tr></thead><tbody>${rows}</tbody></table><p class="rt-n">النسبة من الطلبات المنتهية (سُلّمت أو رجعت)؛ «—» لا طلب منتهياً بعد.</p>` : '<div class="em">لا بيانات بعد</div>'}</div>`;
  }
  /* الربح الصافي المحقق للفترة (من حساب تبويب الأرباح نفسه): سعر الشراء + التوصيل + المرتجع + التغليف... */
  function profitCard(P, perT) {
    const a = A(); if (!hasTab("finance") || !a.computeFinance) return "";
    let K = null, K0 = null, per1 = null; try { const r1 = a.computeFinance(0, { from: P.f1, to: P.t1 }); K = r1.K; per1 = r1.per; K0 = a.computeFinance(0, { from: P.f0, to: P.t0 }).K; } catch (e) { return ""; }
    if (!K) return "";
    const miss = a.finUnpriced ? a.finUnpriced(per1).length : (a.products || []).filter(p => p && p.active !== false && p.slug !== "test" && a.fin && a.fin.costs && a.fin.costs[p.slug] == null).length, d = delta(K.real, K0 ? K0.real : 0), margin = K.revenue ? Math.round(K.real / K.revenue * 100) : 0;
    const bad = typeof Priv !== "undefined" && Priv.health && Priv.health().some(k => ["costs", "finset", "adcfg"].indexOf(k) >= 0), est = K.estN || 0, rel = !miss && !est && !bad;
    return `<div class="ah-card"><h3>الربح الصافي المحقق <small>${perT}</small><span class="ah-rel ${rel ? "ok" : "w"}" title="${rel ? "كل المنتجات لها سعر شراء وأرقام التوصيل فعلية" : "الرقم يعتمد على تقديرات: أدخل أسعار الشراء أو استورد كشف الشركة"}">${rel ? "أرقام فعلية" : "تقديري"}</span><button type="button" class="ah-btn gh" data-go="finance" style="padding:6px 11px;font-size:.78rem">التفاصيل</button></h3><div class="pf-v" style="color:${K.real >= 0 ? C_OK : "#e5484d"}">${money(K.real)}</div>${bad ? '<div class="hint" style="color:#e5484d;font-weight:800">⛔ تعذّر تحميل أسعار الشراء والحملات من الخادم: الرقم غير صحيح — أعد تحميل الصفحة أو سجّل الدخول من جديد.</div>' : ""}<div class="kpi"><span class="d ${d.c}">${d.t}</span> <small style="color:${MUT}">عن الفترة السابقة</small></div><div class="rt-g" style="margin-top:12px"><div class="rt-c"><span>ربح متوقع (قيد التوصيل)</span><b>${money(K.exp || 0)}</b></div><div class="rt-c"><span>الهامش على المبيعات</span><b>${margin}%</b></div></div>${miss ? `<p class="rt-n" style="color:#e08a1a">${num(miss)} منتج بلا سعر شراء: الربح المعروض غير دقيق، أدخل أسعار الشراء من تبويب الأرباح.</p>` : ""}${est ? `<p class="rt-n">${num(est)} طلب بتكلفة توصيل مقدَّرة (لم تصل أرقام الشركة بعد) — الربح تقريبي.</p>` : ""}</div>`;
  }
  function render() {
    const root = $("ahome"); if (!root) return;
    css(); const a = A(), all = orders(), P = span(), days = P.days, hourly = P.hourly, f1 = P.f1, t1 = P.t1, f0 = P.f0, t0 = P.t0, perT = perTxt(days);
    const cur = all.filter(o => { const t = new Date(o.date).getTime(); return t >= f1 && t < t1; }), prev = all.filter(o => { const t = new Date(o.date).getTime(); return t >= f0 && t < t0; });
    const step = hourly ? 36e5 : DAY, ok = cur.filter(okOrder), okp = prev.filter(okOrder);
    const sales = sum(ok.map(o => Number(o.total) || 0)), salesP = sum(okp.map(o => Number(o.total) || 0));
    const od = a.overdueList ? a.overdueList().length : 0;
    let dupN = 0; try { dupN = typeof AdminDup !== "undefined" ? AdminDup.groups().length : 0; } catch (e) { }
    const waiting = all.filter(o => o.status === "nouvelle" || !o.status).length;
    try { localStorage.setItem("adm_snap", JSON.stringify({ t: Date.now(), name: (typeof SITE_CFG !== "undefined" && SITE_CFG.name) || "", per: days === 1 ? "اليوم" : days === 7 ? "7 أيام" : days + " يوماً", sales: money(sales), orders: num(cur.length), wait: num(waiting), pack: S.packN == null ? null : num(S.packN) })); } catch (e) { }   /* لقطة تُعرض فور فتح اللوحة التالي قبل اكتمال التحميل */
    const avg = ok.length ? sales / ok.length : 0, avgP = okp.length ? salesP / okp.length : 0;
    const sb = hourly ? bucket(all, day0(Date.now()) - 6 * DAY, t1, DAY, o => okOrder(o) ? Number(o.total) || 0 : 0) : bucket(all, f1, t1, step, o => okOrder(o) ? Number(o.total) || 0 : 0);
    const ob = hourly ? bucket(all, day0(Date.now()) - 6 * DAY, t1, DAY, () => 1) : bucket(all, f1, t1, step, () => 1);
    const series = S.metric === "sales" ? bucket(all, f1, t1, step, o => okOrder(o) ? Number(o.total) || 0 : 0) : bucket(all, f1, t1, step, () => 1);
    const labels = series.map((_, i) => dateLabel(f1 + i * step, hourly));
    const fmt = S.metric === "sales" ? v => v >= 1000 ? (v / 1000).toLocaleString("fr-DZ", { maximumFractionDigits: 1 }) + "K" : Math.round(v) : v => Math.round(v);
    S.cd = { series, labels, fmt, empty: !(cur.length || sum(series)) };
    const counts = GROUPS.map((g, i) => cur.filter(o => stOf(o.status).g === i).length);
    /* «آخر الطلبات»: الأخيرة التي لم تُسلَّم بعد (لا مسلَّمة ولا ملغاة ولا مرتجعة) بحالتها الحقيقية عند الشركة */
    const undelivered = o => { let st = o.status; try { if (typeof AdminPayments !== "undefined" && AdminPayments.effStatus && st !== "annulee") st = AdminPayments.effStatus(o) || st; } catch (e) { } return !["livree", "annulee", "echec"].includes(st); };
    const last = all.filter(undelivered).sort((p, q) => new Date(q.date) - new Date(p.date)).slice(0, 8), lastSt = last.map(realSt);
    const prodMap = {}; cur.filter(okOrder).forEach(o => (a.orderItemsCanon ? a.orderItemsCanon(o) : a.parseOrderItems ? a.parseOrderItems(o.items) : []).forEach(it => { prodMap[it.title] = (prodMap[it.title] || 0) + it.qty; }));
    const top = Object.entries(prodMap).sort((p, q) => q[1] - p[1]).slice(0, 5), topMax = top.length ? top[0][1] : 1;
    const prods = (a.products || []).filter(p => p.active !== false), low = prods.filter(p => p.stock !== undefined && p.stock !== null && p.stock !== "" && Number(p.stock) > 0 && Number(p.stock) <= 5), out = prods.filter(p => p.stock !== undefined && p.stock !== null && p.stock !== "" && Number(p.stock) <= 0);
    const fail = all.filter(o => o.status === "echec").length, stockList = out.concat(low).slice(0, 6);
    const sOver = (typeof StockCheck !== "undefined") ? StockCheck.summary() : { orders: 0, products: [] };
    let dh = 0; try { dh = typeof AdminDelHealth !== "undefined" ? AdminDelHealth.attention() : 0; } catch (e) { }      /* شركات توصيل تحتاج انتباهاً (أسعار تغيّرت/فحص فشل/مكاتب غير محمَّلة) */
    let mg = []; try { mg = window.AdminUpsell && AdminUpsell.mergeable ? AdminUpsell.mergeable(a.orders || []) : []; } catch (e) { }
    let ag = null; try { if (typeof AdminAgency !== "undefined") { ag = AdminAgency.alerts(); AdminAgency.warm(); } } catch (e) { }
    let dg = null; try { if (typeof AdminDigital !== "undefined") { dg = AdminDigital.alerts(); AdminDigital.warm(); } } catch (e) { }
    let mk = null; try { if (typeof AdminMarketplace !== "undefined") { mk = AdminMarketplace.alerts(); AdminMarketplace.warm(); } } catch (e) { }
    let aic = null; try { if (typeof ImgGen !== "undefined" && ImgGen.credit) { const st = ImgGen.credit.state(); if (st !== "ok") aic = { st, p: ImgGen.credit.pct() }; } } catch (e) { }
    let adLow = []; try { adLow = a.adStockAlerts ? a.adStockAlerts(5) : []; } catch (e) { }
    let rr = []; try { rr = a.retReadyList ? a.retReadyList() : []; } catch (e) { }
    let orph = []; try { orph = (typeof AdminYd !== "undefined" && AdminYd.orphans) ? AdminYd.orphans() : []; } catch (e) { }
    let dgHint = 0; try { if (typeof AdminKind !== "undefined" && AdminKind.kind() === "physical" && typeof AdminStores !== "undefined" && AdminStores.kind() !== "digital") dgHint = (a.products || []).filter(p => p && p.digital && p.active !== false).length; } catch (e) { }
    const PF = profitKpi(P, hourly);
    const pk = o => { try { return a.normalizePhone ? a.normalizePhone(o.phone) : String(o.phone || ""); } catch (e) { return String(o.phone || ""); } };
    const custN = list => new Set(list.map(pk).filter(Boolean)).size;      /* العميل = رقم هاتف مطبَّع كما في صفحة العملاء */
    const spf = hourly ? day0(Date.now()) - 6 * DAY : f1, spt = t1, sps = hourly ? DAY : step;
    const cb = (() => { const n = Math.round((spt - spf) / sps), sets = Array.from({ length: n }, () => new Set()); all.forEach(o => { const t = new Date(o.date).getTime(); if (t >= spf && t < spt) { const k = pk(o); if (k) sets[Math.min(n - 1, Math.floor((t - spf) / sps))].add(k); } }); return sets.map(x => x.size); })();
    const okb = bucket(all, spf, spt, sps, o => okOrder(o) ? 1 : 0), avgB = sb.map((v, i) => okb[i] ? v / okb[i] : 0);
    const custCur = custN(cur), custPrev = custN(prev);
    const k1 = PF ? fkpi("wallet", "الأرباح الصافية", money(PF.val), PF.d, PF.vals, "finance") : fkpi("avg", "متوسط قيمة الطلب", money(avg), fdelta(avg, avgP), avgB, "orders", 1);
    const k2 = fkpi("coins", "المبيعات", money(sales), fdelta(sales, salesP), sb, "orders", 1);
    const k3 = fkpi("cart", "الطلبات", num(cur.length), fdelta(cur.length, prev.length), ob, "orders", 1);
    const k4 = fkpi("users", "العملاء", num(custCur), fdelta(custCur, custPrev), cb, hasTab("customers") ? "customers" : "orders", hasTab("customers") ? 0 : 1);
    const camps = campsCard(P), oc = ordersCard(last, lastSt), totSt = sum(counts);
    const __html = `
<div class="fo-hd"><div><h2>لوحة التحكم</h2><p>${od ? `<button type="button" class="ah-lnk" data-go="callcenter"><b>${num(od)}</b> طلب ينتظر مكالمة منذ أكثر من يوم</button> · ` : ""}مرحباً بك في إدارة متجرك</p></div>
<div class="fo-dr"><button type="button" class="fo-pill" data-dr="1" aria-haspopup="true" aria-expanded="${S.dm ? "true" : "false"}">${svgi("cal")}<span class="fo-pt"><b>${perLabel()}</b><small><bdi dir="ltr">${iso(f1)} ← ${iso(t1 - DAY)}</bdi></small></span>${svgi("cv", "cv")}</button>
<div class="fo-menu${S.dm ? " on" : ""}" role="group" aria-label="الفترة">${[[1, "اليوم"], [7, "7 أيام"], [30, "30 يوماً"], [-1, "هذا الشهر"], [0, "مخصص"]].map(([d, t]) => `<button type="button" data-d="${d}" class="${S.days === d ? "on" : ""}">${t}</button>`).join("")}${S.days === 0 ? `<span class="ah-dr"><input type="date" id="ah-from" value="${S.from}" max="${S.to || iso(Date.now())}" aria-label="من"><span>←</span><input type="date" id="ah-to" value="${S.to}" min="${S.from}" max="${iso(Date.now())}" aria-label="إلى"></span>` : ""}</div></div></div>
<div class="fo-kpis">${k1}${k2}${k3}${k4}</div>
<div class="fo-row">
<div class="ah-card fo-st"><h3><span>حالة الطلبات <small>${perT}</small></span></h3><div class="dn-w">${donut(counts)}<div class="lg">${GROUPS.map((g, i) => `<div><i style="background:${g.c}"></i><span>${g.t}</span><b>${num(counts[i])}</b><span class="pc">${pct(counts[i], totSt)}</span></div>`).join("")}</div></div></div>
<div class="ah-card fo-ev"><h3><span>${S.metric === "sales" ? "تطور المبيعات" : "تطور الطلبات"}</span><span class="fo-ctl"><select class="fo-sel" data-msel aria-label="المقياس"><option value="sales"${S.metric === "sales" ? " selected" : ""}>المبيعات</option><option value="orders"${S.metric === "orders" ? " selected" : ""}>الطلبات</option></select><button type="button" class="ah-btn gh" data-tb="1" style="padding:6px 12px;font-size:.82rem;min-height:40px">${S.table ? "عرض المخطط" : "عرض كجدول"}</button></span></h3>
${S.table ? `<div style="max-height:260px;overflow:auto"><table><thead><tr><th>${hourly ? "الساعة" : "اليوم"}</th><th>${S.metric === "sales" ? "المبيعات" : "الطلبات"}</th></tr></thead><tbody>${series.map((v, i) => `<tr><td>${labels[i]}</td><td>${S.metric === "sales" ? money(v) : num(v)}</td></tr>`).join("")}</tbody></table></div>` : '<div class="ch" id="ah-ch"></div>'}</div>
</div>
<div class="fo-row r2${camps ? "" : " one"}">${camps}${oc}</div>
<nav class="ah-nav" aria-label="أقسام لوحة التحكم">${[["ahs1", "اليوم"], ["ahs2", "شركات التوصيل"], ["ahs3", "الأرباح والمؤشرات"], ["ahs4", "التسليم والإرجاع"], ["ahs5", "التنبيهات والمخزون"]].map(([id, t], i) => `<button type="button" class="ah-btn gh ah-nc" data-sec="${id}"><b>${i + 1}</b>${t}</button>`).join("")}</nav>
<section class="ah-sec" id="ahs1"><header class="ah-sh"><span class="ah-sn">1</span><div class="ah-sx"><h2 class="ah-st">اليوم والمتابعة</h2><p>اختصارات العمل، إحصائيات الإرسال اليوم، والمواعيد</p></div></header>
${quickBar(waiting)}
<div class="ah-g2">
${todayCard()}
${ruqyaCard()}
</div></section>
<section class="ah-sec" id="ahs2"><header class="ah-sh"><span class="ah-sn">2</span><div class="ah-sx"><h2 class="ah-st">صافي شركات التوصيل والتسويات</h2><p>ما تدين به كل شركة لك بعد العمولة والتوصيل والإرجاع — منفصل عن الأرباح</p></div><div class="ah-sl"><button type="button" class="ah-btn gh ah-ml" data-go="payments">المدفوعات</button></div></header>
${payCard()}
</section>
<section class="ah-sec" id="ahs3"><header class="ah-sh"><span class="ah-sn">3</span><div class="ah-sx"><h2 class="ah-st">الأرباح والمؤشرات</h2><p>الربح من حساب صفحة الأرباح نفسه، وأفضل المنتجات مبيعاً في الفترة</p></div><div class="ah-sl"><button type="button" class="ah-btn gh ah-ml" data-go="finance">صفحة الأرباح</button></div></header>
<div class="fo-mini">${fkpi("wait", "في انتظار التأكيد", num(waiting), null, [], "orders-new")}${PF ? fkpi("avg", "متوسط قيمة الطلب", money(avg), fdelta(avg, avgP), avgB, "orders", 1) : ""}</div>
<div class="ah-g2">
${profitCard(P, perT) || ""}
<div class="ah-card"><h3>أفضل المنتجات مبيعاً <small>${perT}</small></h3>${top.length ? `<div class="tp">${top.map(([t, q], i) => `<div class="r"><span class="n">${i + 1}</span><span class="t"></span><span class="q">${num(q)} قطعة</span><span class="bar"><i style="width:${Math.max(6, q / topMax * 100)}%"></i></span></div>`).join("")}</div>` : '<div class="em" style="padding:10px">لا مبيعات في هذه الفترة.</div>'}</div>
</div>
</section>
<section class="ah-sec" id="ahs4"><header class="ah-sh"><span class="ah-sn">4</span><div class="ah-sx"><h2 class="ah-st">نسب التسليم والإرجاع وتحليل الولايات</h2><p>من الطلبات المؤكَّدة؛ بيانات الشحن وحدها بلا أرباح</p></div><div class="ah-sl"><button type="button" class="ah-btn gh ah-ml" data-go="shipped">الطلبات المسجلة</button><button type="button" class="ah-btn gh ah-ml" data-go="returns">المرتجعات</button></div></header>
<div class="ah-g2">
${ratesCard(cur, perT)}
${wilayaCard(all)}
</div></section>
<section class="ah-sec" id="ahs5"><header class="ah-sh"><span class="ah-sn">5</span><div class="ah-sx"><h2 class="ah-st">التنبيهات والمخزون</h2><p>ما يحتاج متابعتك الآن</p></div></header>
<div class="ah-g2">
<div class="ah-card"><h3>يحتاج انتباهك</h3><div class="at">
<button type="button" class="${waiting ? "w" : "ok"}" data-go="orders-new"><b>${num(waiting)}</b><span>طلب في انتظار التأكيد</span></button>
<button type="button" class="${low.length ? "w" : "ok"}" data-go="products"><b>${num(low.length)}</b><span>منتج مخزونه منخفض (5 أو أقل)</span></button>
<button type="button" class="${out.length ? "w" : "ok"}" data-go="products"><b>${num(out.length)}</b><span>منتج نفد من المخزون</span></button>
<button type="button" class="${sOver.orders ? "w" : "ok"}" data-go="orders-new" title="${sOver.products.map(x => x.title + ": المطلوب " + x.demand + " والمتاح " + x.stock).join(" | ").replace(/"/g, "")}"><b>${num(sOver.orders)}</b><span>طلب جديد يفوق المخزون</span></button>
<button type="button" class="${adLow.length ? "w" : "ok"}" data-go="ads" title="${adLow.map(x => x.p.title + ": " + x.stock + " علبة تكفي ≈ " + x.left + " يوم").join(" | ").replace(/"/g, "")}"><b>${num(adLow.length)}</b><span>حملة نشطة مخزونها يكفي 5 أيام أو أقل</span></button>
<button type="button" class="${mg.length ? "w" : "ok"}" data-go="merge"><b>${num(mg.length)}</b><span>طلب مرتبط (عرض بعد الشراء) ينتظر الدمج</span></button>
${dh ? `<button type="button" class="w" data-go="delivery"><b>${num(dh)}</b><span>شركة توصيل تحتاج انتباهك (أسعار أو مكاتب)</span></button>` : ""}
${ag ? `<button type="button" class="${ag.ready ? "w" : "ok"}" data-go="agency"><b>${num(ag.ready)}</b><span>حساب إعلاني جاهز — استلم رابط الدعوة</span></button>
<button type="button" class="${ag.late ? "w" : "ok"}" data-go="agency"><b>${num(ag.late)}</b><span>طلب خدمة تسويق تأخر عن مهلة التسليم</span></button>` : ""}
${aic ? `<button type="button" class="w" data-go="aicredit"><b>${aic.st === "out" ? "نفد" : "قارب"}</b><span>${aic.st === "out" ? "رصيد Alyssum API نفد — تتوقف أدوات الذكاء حتى تجديده" : "رصيد Alyssum API على وشك النفاد" + (aic.p != null ? " (متبقٍ " + aic.p + "٪)" : "")}</span></button>` : ""}
${dgHint ? `<button type="button" class="w" data-go="kinddg"><b>${num(dgHint)}</b><span>منتج رقمي في متجر مادي — أنشئ متجراً رقمياً (بلا توصيل) لها</span></button>` : ""}
${dg ? `<button type="button" class="${dg.proofs ? "w" : "ok"}" data-go="digital"><b>${num(dg.proofs)}</b><span>إثبات دفع رقمي ينتظر موافقتك</span></button>
<button type="button" class="${dg.low + dg.out + dg.short ? "w" : "ok"}" data-go="digital" title="${(dg.lowSkus || []).join(" | ").replace(/"/g, "")}"><b>${num(dg.low + dg.out + dg.short)}</b><span>منتج رقمي مخزون مفاتيحه ${dg.out ? "نفد" : "منخفض"}${dg.short ? " (وطلبات تنتظر مفاتيح)" : ""}</span></button>` : ""}
${mk && (mk.to_ship || mk.rej) ? `<button type="button" class="w" data-go="market"><b>${num(mk.to_ship + mk.rej)}</b><span>${mk.to_ship ? "طلب التسويق بالعمولة ينتظر شحنك" : ""}${mk.to_ship && mk.rej ? " · " : ""}${mk.rej ? "طلب رُفض لنقص رصيدك كمورّد" : ""}</span></button>` : ""}
<button type="button" class="${od ? "w" : "ok"}" data-go="callcenter"><b>${num(od)}</b><span>طلب بلا استجابة منذ مدة</span></button>
${dupN ? `<button type="button" class="w" data-dup="1"><b>${num(dupN)}</b><span>طلب مكرّر لنفس الزبون خلال 3 أيام — راجعه قبل الإرسال</span></button>` : ""}
${rr.length ? `<button type="button" class="w" data-go="returns" title="${rr.slice(0, 8).map(x => x.o.id + ": " + x.days + " يوم").join(" | ").replace(/\"/g, "")}"><b>${num(rr.length)}</b><span>طرد راجع جاهز للسحب (Retour à récupérer) — المهلة 10 أيام ثم 10 دج/يوم${rr.some(x => x.late) ? " · غرامة جارية " + num(rr.reduce((t, x) => t + x.late, 0)) + " دج" : rr.some(x => x.days >= 7) ? " · بعضها يقترب من المهلة" : ""}</span></button>` : ""}
${orph.length ? `<button type="button" class="w" data-go="orphans" title="${orph.slice(0, 8).map(r => r.tracking).join(" | ")}"><b>${num(orph.length)}</b><span>طرد عند الشركة بلا طلب في اللوحة — اربطه كي لا يضيع من الحساب</span></button>` : ""}
<button type="button" class="${fail ? "w" : "ok"}" data-go="shipped"><b>${num(fail)}</b><span>فشل توصيل / مرتجع</span></button></div>
</div>
<div class="ah-card"><h3>المخزون <small>${num(out.length)} نفد · ${num(low.length)} منخفض</small><button type="button" class="ah-btn gh ah-ml" data-go="inventory">إدارة المخزون</button></h3>${stockList.length ? `<div class="sk">${stockList.map((p, i) => `<div class="r"><span class="t" data-sk="${i}"></span><b class="${Number(p.stock) <= 0 ? "o" : "l"}">${Number(p.stock) <= 0 ? "نفد" : num(p.stock)}</b></div>`).join("")}</div>` : '<div class="em">كل المنتجات بمخزون كافٍ.</div>'}</div>
</div>
</section>`;
    /* بلا إعادة رسم إن لم يتغيّر شيء (تُستدعى الصفحة من مؤقّتات وأحداث كثيرة فكانت البطاقات «تتحرك» وتقفز عند كل إعادة بناء)، ومع إعادة الرسم يُحفظ موضع التمرير */
    const __sig = JSON.stringify([last.map(o => [o.name, o.wilaya, o.id]), lastSt.map(x => x.t), top.map(t => t[0]), wlTop(), series, S.metric, S.table]);
    if (root.childElementCount && root._ahHtml === __html && root._ahSig === __sig) return;
    const __y = window.scrollY; root.innerHTML = __html; root._ahHtml = __html; root._ahSig = __sig;
    /* نصوص من البيانات بـtextContent (لا innerHTML) */
    root.querySelectorAll("tr[data-o]").forEach(tr => { const o = last[+tr.dataset.o]; tr.querySelector("td.id").textContent = "#" + (o.id == null ? "" : o.id); tr.querySelector("td.cu b").textContent = o.name || "—"; tr.querySelector("td.cu small").textContent = [o.wilaya || "", new Date(o.date).toLocaleDateString("ar-DZ", { day: "numeric", month: "short" })].filter(Boolean).join(" · "); tr._o = o; });
    { const wl = wlTop(); root.querySelectorAll("td[data-wl]").forEach((td, i) => { td.textContent = wl[i] || "—"; }); }
    root.querySelectorAll("[data-rs]").forEach(el => { el.textContent = lastSt[+el.dataset.rs].t; });
    root.querySelectorAll(".tp .t").forEach((el, i) => { el.textContent = top[i][0]; el.title = top[i][0]; });
    root.querySelectorAll("[data-sk]").forEach(el => { const p = stockList[+el.dataset.sk]; el.textContent = p ? p.title : "—"; });
    root.classList.add("fo"); bind(root); if (!S.table) drawChart();
    try { if (Math.abs(window.scrollY - __y) > 2) window.scrollTo(0, __y); } catch (e) { }
  }
  function wlTop() { const a = A(), m = {}; orders().filter(isConf).forEach(o => { let nm = String(o.wilaya || "").trim(); try { const w = a.wCo && a.wCo(nm); if (w && w.name) nm = w.name; } catch (e) { } nm = nm || "—"; m[nm] = (m[nm] || 0) + 1; }); return Object.keys(m).sort((x, y) => m[y] - m[x] || x.localeCompare(y)).slice(0, 8); }
  function bind(root) {
    root.querySelectorAll("[data-d]").forEach(b => b.onclick = () => { S.days = +b.dataset.d; S.dm = S.days === 0; if (S.days === 0 && (!S.from || !S.to)) { S.to = iso(Date.now()); S.from = iso(Date.now() - 6 * DAY); } render(); });
    { const pl = root.querySelector("[data-dr]"), mn = root.querySelector(".fo-menu"); if (pl && mn) pl.onclick = () => { S.dm = !S.dm; mn.classList.toggle("on", S.dm); pl.setAttribute("aria-expanded", S.dm ? "true" : "false"); }; }
    { const f = $("ah-from"), g = $("ah-to"); if (f) f.onchange = () => { if (f.value) { S.from = f.value; if (S.to && S.to < S.from) S.to = S.from; render(); } }; if (g) g.onchange = () => { if (g.value) { S.to = g.value; if (S.from && S.from > S.to) S.from = S.to; render(); } }; }
    root.querySelectorAll("[data-msel]").forEach(el => el.onchange = () => { S.metric = el.value === "orders" ? "orders" : "sales"; render(); });
    root.querySelectorAll("[data-sec]").forEach(b => b.onclick = () => { const t = $(b.dataset.sec); if (t && t.scrollIntoView) t.scrollIntoView({ behavior: "smooth", block: "start" }); });
    root.querySelectorAll(".ah-clk").forEach(c => c.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); c.click(); } });
    try { if (window.IntersectionObserver) { const io = new IntersectionObserver(es => { es.forEach(en => { if (en.isIntersecting) root.querySelectorAll(".ah-nc").forEach(x => x.classList.toggle("on", x.dataset.sec === en.target.id)); }); }, { rootMargin: "-30% 0px -60% 0px" }); root.querySelectorAll(".ah-sec").forEach(x => io.observe(x)); } } catch (e) { }
    root.querySelectorAll("[data-tb]").forEach(b => b.onclick = () => { S.table = !S.table; render(); });
    /* الدور المسجَّل: لا زر ولا بطاقة قابلة للضغط تقود إلى قسم لا يملكه (يطابق إخفاء القائمة وحارس Admin.tab) */
    root.querySelectorAll("[data-go]").forEach(b => { const k = b.dataset.go; if (goOk(k)) return; if (b.classList.contains("ah-clk") || !/^(BUTTON|A)$/.test(b.tagName)) { b.removeAttribute("data-go"); b.classList.remove("ah-clk"); b.removeAttribute("tabindex"); b.removeAttribute("role"); b.style.cursor = "default"; } else b.remove(); });
    root.querySelectorAll("[data-go]").forEach(b => b.onclick = () => {
      /* «عرض الكل»: الطلبات المرسَلة للشركة تُخفى افتراضياً من جدول الطلبات (تنتقل لصفحة الشحن)، فكان الزر لا يعرض ما في البطاقة؛ يفتح الجدول بلا فلاتر وبإظهار المسجَّلة وتظهر حالة الشركة تحت كل طلب */
      go(b.dataset.go);
      if (b.dataset.all) { try { const a = A(), c = document.getElementById("order-show-shipped"); if (a.resetOrderFilters) a.resetOrderFilters(); if (c) c.checked = true; if (a.applyOrderFilters) a.applyOrderFilters(); } catch (e) { console.warn("AdminHome", e); } }
    });
    root.querySelectorAll("[data-dup]").forEach(b => b.onclick = () => { try { AdminDup.open(); } catch (e) { console.warn("AdminHome", e); } });
    root.querySelectorAll("[data-adt]").forEach(b => b.onclick = async () => { b.disabled = true; try { await A().toggleAdSlug(b.dataset.adt); } catch (e) { console.warn("AdminHome", e); } render(); });
    root.querySelectorAll("tr[data-o]").forEach(tr => tr.onclick = () => { const o = tr._o, ix = (A().orders || []).indexOf(o); if (ix >= 0 && A().openOrderPreview) { try { A().openOrderPreview(ix); return; } catch (e) { } } go("orders"); const q = $("order-filter-q"); if (q) { q.value = o.phone || o.id || ""; try { A().applyOrderFilters(); } catch (e) { } } });
  }
  const GO_TAB = { "orders-new": "orders", merge: "orders", neword: "orders", presend: "orders", sent: "orders" };
  const goOk = k => { try { const R = window.AdminRoles; const me = R && R.state && R.state.me; return !me || R.tabAllowed(me, GO_TAB[k] || k); } catch (e) { return true; } };
  function go(w) {
    const a = A(), btn = k => [...document.querySelectorAll(".nav-btn")].find(b => (b.getAttribute("onclick") || "").includes("'" + k + "'"));
    if (w === "presend") { try { AdminPreSend.open(); } catch (e) { } return; }
    if (w === "sent") { try { AdminSent.open(); } catch (e) { } return; }
    if (w === "neword") { try { if (typeof ManualOrder !== "undefined") ManualOrder.open({ mode: "new" }); } catch (e) { } return; }
    if (w === "ruqya-new" || w === "ruqya-pending" || w === "ruqya-uv" || w === "ruqya") { try { AdminRuqya.queue(w === "ruqya-new" ? { view: "man" } : w === "ruqya-pending" ? { filter: "pending" } : w === "ruqya-uv" ? { filter: "uv" } : { filter: "up" }); } catch (e) { } const rb = btn("ruqya"); if (rb) a.tab("ruqya", rb); return; }
    if (w === "newp") { try { a.editProduct(null); } catch (e) { } return; }
    if (w === "orders-new") { a.tab("orders", btn("orders")); const s = $("order-filter-status"); if (s) { s.value = "nouvelle"; try { a.applyOrderFilters(); } catch (e) { } } return; }
    if (w === "merge") { a.tab("orders", btn("orders")); try { const g = (AdminUpsell.mergeable(a.orders || []) || [])[0]; if (g) { const ix = (a.orders || []).indexOf(g.keep); const q = $("order-filter-q"); if (q) { q.value = g.keep.phone || g.keep.id || ""; a.applyOrderFilters(); } if (ix >= 0 && a.openOrderPreview) setTimeout(() => { try { a.openOrderPreview(ix); } catch (e) { } }, 150); } } catch (e) { } return; }
    if (w === "aicredit") { try { a.tab("imggen"); if (typeof ImgGen !== "undefined" && ImgGen.tab) ImgGen.tab("set"); } catch (e) { } return; }
    if (w === "orphans") { a.tab("shipped", btn("shipped")); try { AdminYd.showOrphans(); } catch (e) { } return; }
    if (w === "kinddg") { try { AdminStores.newKind("digital"); } catch (e) { } return; }
    if (w === "ads") { a.tab("ads", btn("ads")); return; }
    const b = btn(w); if (b) a.tab(w, b);
  }
  function open() { try { if (typeof AdminEdition !== "undefined" && AdminEdition.edition() === "design") return AdminEdition.land(); } catch (e) { } try { if (typeof AdminKind !== "undefined" && AdminKind.landing() === "digital") { const d = [...document.querySelectorAll(".nav-btn")].find(x => (x.getAttribute("onclick") || "").includes("'digital'")); if (d && A().tab) return A().tab("digital", d); } } catch (e) { } const b = [...document.querySelectorAll(".nav-btn")].find(x => (x.getAttribute("onclick") || "").includes("'home'")); if (b && A().tab) A().tab("home", b); }
  /* عند فتح اللوحة تبدأ دائماً على «لوحة التحكم»: إن انتقل قسم آخر تلقائياً أثناء التحميل (قبل أي نقر من المستخدم) نعيدها */
  function guard() {
    let touched = false; const mark = () => { touched = true; };
    document.addEventListener("pointerdown", mark, { capture: true, once: true }); document.addEventListener("keydown", mark, { capture: true, once: true });
    [1200, 3000].forEach(ms => setTimeout(() => { if (touched || window.__auHold || /^#(?!$)/.test(location.hash)) return; const on = document.querySelector(".nav-btn.on"); const land = (typeof AdminEdition !== "undefined" && AdminEdition.edition() === "design") ? "builder" : (typeof AdminKind !== "undefined" && AdminKind.landing() === "digital") ? "digital" : "home"; if (on && !new RegExp("'" + land + "'").test(on.getAttribute("onclick") || "")) open(); }, ms));
  }
  /* زر/سحب الرجوع (من حافة الشاشة) لا يغلق اللوحة: يغلق النافذة المفتوحة أولاً، ثم يعود للقسم السابق، وعلى الرئيسية يحذّر مرة قبل الخروج.
     مدخل سجلّ «حارس» يُعاد دفعه بعد كل رجوع (الاستوديو وروابط الأدوات تدفع مداخلها الخاصة فلا يتعارض معها: لا نتصرف إلا عند بلوغ المدخل الأساسي). */
  const TABS = ["home"];
  function trackTab(t) { if (S.popping || !t) return; if (t === "home") { TABS.length = 0; TABS.push("home"); return; } if (TABS[TABS.length - 1] !== t) { TABS.push(t); if (TABS.length > 30) TABS.shift(); } }
  function backGuard() {
    if (S.bg) return; S.bg = 1;
    try { history.pushState({ adm: 1 }, "", location.href); } catch (e) { return; }
    window.addEventListener("popstate", e => {
      if (e.state && e.state.adm) return;                                   // رجوع من مدخل خاص (استوديو/أداة) إلى الحارس: لا شيء
      const a = A(); let did = false;
      const mb = [...document.querySelectorAll(".modal-bg.open")], pb = document.getElementById("pb-app"), spv = document.getElementById("spv");
      if (mb.length) { mb.forEach(x => x.classList.remove("open")); did = true; }
      else if (pb && pb.classList.contains("on") && typeof PBApp !== "undefined" && PBApp.close) { try { PBApp.close(); } catch (x) { } did = true; }
      else if (spv && spv.classList.contains("on") && typeof SitePreview !== "undefined" && SitePreview.close) { try { SitePreview.close(); } catch (x) { } did = true; }
      else if (TABS.length > 1 && a && a.tab) { TABS.pop(); S.popping = true; try { a.tab(TABS[TABS.length - 1]); } catch (x) { } S.popping = false; did = true; }
      if (did) { try { history.pushState({ adm: 1 }, "", location.href); } catch (x) { } S.exitT = 0; return; }
      if (S.exitT && Date.now() - S.exitT < 2500) { S.exitT = 0; history.back(); return; }          // ثاني رجوع خلال ثانيتين: خروج فعلي
      S.exitT = Date.now(); try { toast("اسحب مرة أخرى للخروج من اللوحة"); } catch (x) { } try { history.pushState({ adm: 1 }, "", location.href); } catch (x) { }
    });
  }
  function init() {
    const a = A(); if (!a || a.__homeWrap || typeof a.renderAll !== "function") return setTimeout(init, 400);
    a.__homeWrap = 1; const o = a.renderAll;
    /* الرئيسية تُفتح حتى لو تعثّر رسم قسم آخر (finally) وفور إظهار اللوحة دون انتظار أي رسم: كان تعثّر renderAll يترك «الطلبات» ظاهرة طويلاً */
    a.renderAll = function () { try { return o.apply(this, arguments); } finally { try { render(); if (!S.shown) { S.shown = true; open(); guard(); backGuard(); } } catch (e) { console.warn("AdminHome", e); } } };
    { const app = $("app"); if (app && app.classList.contains("hidden")) { const ob = new MutationObserver(() => { if (app.classList.contains("hidden")) return; ob.disconnect(); if (!S.shown) { S.shown = true; try { if (!window.__auHold) open(); guard(); backGuard(); } catch (e) { console.warn("AdminHome", e); } } }); ob.observe(app, { attributes: true, attributeFilter: ["class"] }); } }
    const ot = a.tab; a.tab = function (t, b) { const r = ot.apply(this, arguments); document.body.classList.toggle("ah-on", t !== "orders"); if (t === "home") render(); try { trackTab(t); } catch (e) { } return r; };
    if (a.orders && a.orders.length !== undefined && !$("app").classList.contains("hidden")) { render(); if (!S.shown) { S.shown = true; open(); guard(); backGuard(); } }
  }
  window.addEventListener("alyssum:ai-credit", () => refreshSoft());
  window.addEventListener("resize", () => { clearTimeout(S.rz); S.rz = setTimeout(() => { const b = $("ah-ch"); if (b && b.offsetParent !== null) drawChart(); }, 180); });
  const closeMenu = () => { if (!S.dm) return; S.dm = false; const m = document.querySelector("#ahome .fo-menu"), pl = document.querySelector("#ahome [data-dr]"); if (m) m.classList.remove("on"); if (pl) pl.setAttribute("aria-expanded", "false"); };
  document.addEventListener("click", e => { if (S.dm && !(e.target.closest && e.target.closest(".fo-dr"))) closeMenu(); });
  document.addEventListener("keydown", e => { if (String(e.key || "") === "Escape") closeMenu(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  return { render, open, S, refreshSoft, realSt, todayStats };
})();
