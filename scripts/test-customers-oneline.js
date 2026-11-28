/* قائمة العملاء: العنوان وشريط الأدوات والشرائح كل منها في سطر واحد (تمرير أفقي عند الضيق) وصفوف الجدول بسطر واحد. NODE_PATH=/opt/node-tools/node_modules */
const { chromium, devices } = require("playwright");
(async()=>{const b=await chromium.launch(),c=await b.newContext({...devices["iPhone 13"],colorScheme:"light"}),p=await c.newPage();let bad=0;const t=(n,ok,x)=>{console.log((ok?"✓ ":"✗ ")+n+(ok?"":" "+JSON.stringify(x)));if(!ok)bad++};
const errs=[];p.on("pageerror",e=>errs.push(String(e).slice(0,120)));
await p.route(/fonts\.|generativelanguage/,r=>r.abort());await p.route(/supabase\.co/,r=>r.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:"[]"}));
await p.addInitScript(()=>{try{localStorage.setItem("alyssum_admin_on","1");localStorage.setItem("au_dismiss","99");localStorage.setItem("admin_theme","white")}catch(e){}});
await p.goto("http://localhost:"+(process.env.PORT||8765)+"/admin.html",{waitUntil:"commit"});await p.waitForTimeout(7000);
const r=await p.evaluate(async()=>{document.getElementById("app").classList.remove("hidden");document.dispatchEvent(new Event("pointerdown"));await new Promise(r=>setTimeout(r,3500));
Admin.orders=Array.from({length:6},(_,i)=>({id:"C"+i,date:new Date().toISOString(),name:"زبون رقم "+i,phone:"055000000"+i,wilaya:"Biskra",items:"عسل التركيز ×1 = 3200 DA",subtotal:3200,fee:0,total:3200,status:i%2?"livree":"confirmee",note:""}));
Admin.tab("customers");await new Promise(r=>setTimeout(r,1800));
const q=s=>document.querySelector(s),mid=e=>{const r=e.getBoundingClientRect();return Math.round(r.top+r.height/2)};
const one=e=>{const k=[...e.children].filter(x=>x.offsetParent&&x.type!=="hidden");return Math.max(...k.map(mid))-Math.min(...k.map(mid))<=4};
const head=q("#customers-app .card>div"),tb=q("#customers-app .cc-toolbar"),fl=q("#customers-app .cc-filters");
return{head:one(head),tb:one(tb),fl:one(fl),tbScroll:tb.scrollWidth>tb.clientWidth,rows:[...document.querySelectorAll("#customers-app tbody tr")].every(t=>t.getBoundingClientRect().height<60),noOver:document.documentElement.scrollWidth<=innerWidth+1}});
t("العنوان وشريط الأدوات والشرائح كل منها في سطر واحد",r.head&&r.tb&&r.fl,r);
t("شريط الأدوات يُمرَّر أفقياً بدل الالتفاف، والصفحة بلا فيضان",r.tbScroll&&r.noOver,r);
t("صفوف الجدول بسطر واحد",r.rows,r);
t("بلا أخطاء JS",errs.length===0,errs);
await b.close();process.exit(bad?1:0)})();
