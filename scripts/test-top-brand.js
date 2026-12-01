/* قاعدة المنصة: شعار المتجر (أو اسمه إن لم يوجد) في منتصف الشريط العلوي */
const { chromium, devices } = require("playwright");
(async()=>{const b=await chromium.launch();let bad=0;const t=(n,c,x)=>{console.log((c?"✓ ":"✗ ")+n+(c?"":" "+JSON.stringify(x)));if(!c)bad++};
async function run(name,ctxOpts,withLogo){
  const c=await b.newContext({...ctxOpts,serviceWorkers:"block"}),p=await c.newPage();const errs=[];p.on("pageerror",e=>{if(!/serviceWorker/.test(String(e)))errs.push(String(e).slice(0,120))});
  await p.route(/supabase\.co/,r=>{const H={"access-control-allow-origin":"*","content-type":"application/json","access-control-allow-headers":"*","access-control-allow-methods":"*"};if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers:H});if(/staff_me/.test(r.request().url()))return r.fulfill({status:200,headers:H,body:JSON.stringify({owner:true,role:"owner",perms:["*"],email:"t@t"})});return r.fulfill({status:200,headers:H,body:/is_admin/.test(r.request().url())?"true":"[]"});});
  await p.route(/fonts\.|generativelanguage/,r=>r.abort());
  await p.route(/assets\/data\/theme\.json/,r=>r.fulfill({status:200,contentType:"application/json",body:withLogo?JSON.stringify({logo:{url:"assets/img/tools/ic/12-createur-de-logo.webp"}}):"{}"}));
  await p.addInitScript(()=>{try{localStorage.setItem("alyssum_admin_on","1");localStorage.setItem("au_dismiss","99");localStorage.setItem("alyssum_sb_session",JSON.stringify({access_token:"x.y.z",refresh_token:"r",expires_at:Date.now()+36e5,email:"t@t",user:{email:"t@t"}}))}catch(e){}});
  await p.goto("http://localhost:8765/admin.html",{waitUntil:"commit"});await p.waitForTimeout(9500);
  const R=await p.evaluate(async()=>{document.getElementById("app").classList.remove("hidden");window.AdminPaintBrand&&AdminPaintBrand();await new Promise(r=>setTimeout(r,900));const hb=document.getElementById("top-home"),bl=document.getElementById("bell-btn"),sr=document.getElementById("top-search"),mn=document.getElementById("top-menu"),X=e=>e?Math.round(e.getBoundingClientRect().left+e.getBoundingClientRect().width/2):null;const h=document.querySelector("#app .top>h1"),top=document.querySelector("#app .top").getBoundingClientRect(),r=h.getBoundingClientRect();return{xs:{home:X(hb),h1:X(h),search:X(sr),bell:X(bl),menu:X(mn)},home:hb?getComputedStyle(hb).display:"none",img:!!h.querySelector("img"),txt:h.textContent.trim(),cx:Math.round(r.left+r.width/2),mid:Math.round(top.left+top.width/2),w:Math.round(r.width),vis:getComputedStyle(h).display!=="none"&&r.width>10}});
  if(name==="mobile-name"){
    const G=await p.evaluate(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),o={};const nv=document.querySelector(".side-nav");
      o.t1=document.getElementById("top-home").title;o.t2=document.getElementById("top-menu").title;
      document.getElementById("top-home").click();await W(700);o.open1=document.body.classList.contains("nav-open");o.g=nv.dataset.g;o.closed=nv.classList.contains("acc-closed");
      document.getElementById("top-menu").click();await W(500);o.closedAfter=!document.body.classList.contains("nav-open");
      document.getElementById("top-menu").click();await W(900);const ft=document.getElementById("nav-ft");o.open2=document.body.classList.contains("nav-open");const r=ft&&ft.getBoundingClientRect();o.ftVisible=!!r&&r.top<innerHeight&&r.bottom>0;o.ftTop=r&&Math.round(r.top);
      return o});
    t("المربع الليموني = إعدادات المنصة: يفتح الدرج على «الإعدادات العامة»",G.t1==="إعدادات المنصة"&&G.open1&&G.g==="gen"&&!G.closed,G);
    t("☰ على اليسار = الإعدادات الإضافية: يغلق إن كان مفتوحاً ويفتح عند ذيل الدرج",G.t2==="الإعدادات الإضافية"&&G.closedAfter&&G.open2&&G.ftVisible,G);
  }
  await p.screenshot({path:"/tmp/brand-"+name+".png",clip:{x:0,y:0,width:ctxOpts.viewport?ctxOpts.viewport.width:390,height:90}});
  if(name.startsWith("mobile")){const x=R.xs;t(name+": الترتيب يميناً: لوحة التحكم ثم الاسم ثم بحث وتنبيهات وقائمة يساراً",R.home!=="none"&&x.home>x.h1&&x.h1>x.search&&x.search>x.bell&&x.bell>x.menu,R)}else t(name+": ظاهر",R.vis,R);t(name+(withLogo?": الشعار ظاهر":": اسم المتجر بدل الشعار"),withLogo?R.img:(!R.img&&R.txt.length>0),R);t(name+": بلا أخطاء JS",!errs.length,errs);await c.close();}
await run("mobile-logo",{...devices["iPhone 13"],deviceScaleFactor:1},true);
await run("mobile-name",{...devices["iPhone 13"],deviceScaleFactor:1},false);
await run("desk-logo",{viewport:{width:1300,height:800}},true);
await run("desk-name",{viewport:{width:1300,height:800}},false);
await b.close();process.exit(bad?1:0)})();
