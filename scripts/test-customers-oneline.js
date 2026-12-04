/* صفحة العملاء: بلا أي سحب أفقي (الهاتف وسطح المكتب)؛ بطاقات على الهاتف وأسماء المنتجات كاملة. NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async()=>{const b=await chromium.launch();let bad=0;const t=(n,ok,x)=>{console.log((ok?"✓ ":"✗ ")+n+(ok?"":" "+JSON.stringify(x)));if(!ok)bad++};
for(const [label,ctxo] of [["هاتف",devices["iPhone 13"]],["حاسوب",{viewport:{width:1200,height:900}}]]){
const c=await b.newContext({...ctxo,colorScheme:"light"}),p=await c.newPage();const errs=[];p.on("pageerror",e=>errs.push(String(e).slice(0,120)));
await p.route(/fonts\.|generativelanguage/,r=>r.abort());await p.route(/supabase\.co/,r=>r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:"[]"}));
await p.addInitScript(()=>{try{localStorage.setItem("alyssum_admin_on","1");localStorage.setItem("au_dismiss","99");localStorage.setItem("admin_theme","white")}catch(e){}});
await p.goto("http://localhost:"+(process.env.PORT||8765)+"/admin.html",{waitUntil:"commit"});await p.waitForTimeout(7000);
const r=await p.evaluate(async()=>{document.getElementById("app").classList.remove("hidden");document.dispatchEvent(new Event("pointerdown"));const w=ms=>new Promise(r=>setTimeout(r,ms));await w(3500);
const LONG="التركيز و الذاكرة ألبسوم الطويل جداً للتجربة";
Admin.orders=Array.from({length:6},(_,i)=>({id:"C"+i,date:new Date().toISOString(),name:"زبون رقم "+i,phone:"055000000"+i,wilaya:"Biskra",items:LONG+" ×1 = 3200 DA",subtotal:3200,fee:0,total:3200,status:"livree"}));
Admin.tab("customers");await w(1800);
const sc=e=>e.scrollWidth>e.clientWidth+2&&/(auto|scroll)/.test(getComputedStyle(e).overflowX);
const app=document.querySelector("#customers-app");const tag=app.querySelector(".cx-pc .nm");
const out={scroll:[...app.querySelectorAll("*")].filter(sc).length,page:document.documentElement.scrollWidth>innerWidth+1,tag:tag&&tag.textContent,tagFull:tag&&tag.scrollWidth<=tag.clientWidth+1&&tag.scrollHeight<=tag.clientHeight+6&&getComputedStyle(tag).textOverflow!=="ellipsis",mscroll:!!app.querySelector("table.m-scroll,.hs-bar.on")||sc(app.querySelector(".cx-t")||app)};
app.querySelector("[data-act=flt]").click();await w(300);app.querySelector("[data-act=merge]").click();await w(500);const ov=app.querySelector(".cc-overlay");out.mergeScroll=[...ov.querySelectorAll("*")].filter(sc).length;out.mergeBg=getComputedStyle(ov.querySelector(".cc-detail")).backgroundColor;ov.remove();
app.querySelector("tr[data-customer]").click();await w(500);const ov2=app.querySelector(".cc-overlay");out.detailScroll=[...ov2.querySelectorAll("*")].filter(sc).length+(ov2.querySelector(".cc-detail").scrollWidth>ov2.querySelector(".cc-detail").clientWidth+1?1:0);
ov2.remove();app.querySelector("[data-qa=bulk]").click();await w(500);out.bulkScroll=[...app.querySelectorAll("*")].filter(sc).length+(document.documentElement.scrollWidth>innerWidth+1?1:0);const ta=app.querySelector("#bk-text");out.taOk=!!ta&&ta.scrollHeight<=ta.clientHeight+6;return out});
t(label+": بلا سحب أفقي في الصفحة والنوافذ",r.scroll===0&&!r.page&&!r.mscroll&&r.mergeScroll===0&&r.detailScroll===0,r);
t(label+": اسم المنتج كامل في بطاقة المنتج",r.tag&&r.tag.includes("الطويل جداً")&&r.tagFull,r);
t(label+": الرسائل الجماعية بلا سحب أفقي ومربع النص بلا شريط",r.bulkScroll===0&&r.taOk,r);
t(label+": نافذة الدمج بيضاء",/255, 255, 255/.test(r.mergeBg),r);
t(label+": بلا أخطاء JS",errs.length===0,errs);await c.close()}
await b.close();process.exit(bad?1:0)})();
