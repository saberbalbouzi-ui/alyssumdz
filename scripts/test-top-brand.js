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
  const R=await p.evaluate(async()=>{document.getElementById("app").classList.remove("hidden");window.AdminPaintBrand&&AdminPaintBrand();await new Promise(r=>setTimeout(r,900));const hb=document.getElementById("top-home"),bl=document.getElementById("bell-btn"),sr=document.getElementById("top-search"),mn=document.getElementById("top-menu"),X=e=>e?Math.round(e.getBoundingClientRect().left+e.getBoundingClientRect().width/2):null;const h=document.querySelector("#app .top>h1"),top=document.querySelector("#app .top").getBoundingClientRect(),r=h.getBoundingClientRect();return{mid:Math.abs(X(h)-Math.round(document.documentElement.clientWidth/2)),imgH:(h.querySelector("img")||{}).height||0,xs:{home:X(hb),h1:X(h),search:X(sr),bell:X(bl),menu:X(mn)},home:hb?getComputedStyle(hb).display:"none",img:!!h.querySelector("img"),txt:h.textContent.trim(),cx:Math.round(r.left+r.width/2),mid:Math.round(top.left+top.width/2),w:Math.round(r.width),vis:getComputedStyle(h).display!=="none"&&r.width>10}});
  if(name==="mobile-name"){
    const TR=await p.evaluate(async()=>{const h=document.querySelector("#app .top>h1"),st=AdminPaintBrand._st,A=Admin,keep=A.theme;const c=document.createElement("canvas");c.width=c.height=1000;const x=c.getContext("2d");x.fillStyle="#124";x.fillRect(300,400,400,200);const url=c.toDataURL("image/png");
      st.done=true;A.theme={logo:{url}};st.sig="";AdminPaintBrand();await new Promise(r=>setTimeout(r,600));const im=h.querySelector("img"),o={w:im&&im.naturalWidth,h:im&&im.naturalHeight,rh:im&&Math.round(im.getBoundingClientRect().height),html:h.outerHTML.slice(0,160),cls:h.className,theme:JSON.stringify(A.theme).slice(0,60)};A.theme=keep;st.sig="";AdminPaintBrand();return o});
    t(name+": هوامش الشعار الفارغة تُقصّ في الشريط (1000×1000 بمحتوى 400×200 ← نحو 424×224) ويُعرض بارتفاع ≥ 50px",TR.w<=460&&TR.h<=260&&TR.rh>=50,TR);
    const B=await p.evaluate(()=>{const h=document.querySelector("#app .top>h1"),st=AdminPaintBrand._st,o={},A=Admin,keep=A.theme,K="alyssum_brand_logo";const go=()=>{st.sig="";AdminPaintBrand()};
      st.done=false;st.url="";A.theme={};try{localStorage.removeItem(K)}catch(e){}go();o.wait=h.classList.contains("brand-wait")&&h.textContent.trim()==="";
      st.url="assets/img/alyssum-logo.webp";go();o.cachedHidden=h.classList.contains("brand-wait")&&!h.querySelector("img");st.done=true;go();o.cached=!!h.querySelector("img")&&!h.classList.contains("brand-wait")&&h.textContent.trim()==="";st.done=false;
      A.theme={logo:{url:"assets/img/x.webp"}};go();o.known=!!h.querySelector("img")&&localStorage.getItem(K)==="assets/img/x.webp";
      A.theme={seoTitle:"x"};go();o.noLogo=!h.querySelector("img")&&h.textContent.trim().length>0&&localStorage.getItem(K)===null;
      st.done=true;A.theme=keep;go();return o});
    t(name+": لا وميض اسم ولا شعار قديم — المكان محجوز مخفياً حتى يصل المظهر الفعلي (المحفوظ احتياط بعد المهلة فقط)، والاسم فقط حين لا شعار",B.wait&&B.cachedHidden&&B.cached&&B.known&&B.noLogo,B);
    const G=await p.evaluate(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),o={},B=document.body,rc=id=>{const e=document.querySelector(id);if(!e)return null;const r=e.getBoundingClientRect();return{l:Math.round(r.left),r:Math.round(r.right),vis:getComputedStyle(e).visibility}};
      document.getElementById("top-home").click();await W(600);o.rightOpen=B.classList.contains("nav-open")&&!B.classList.contains("nx-open");o.right=rc(".side-nav");o.hasFtInRight=!!document.querySelector(".side-nav #nav-ft");
      document.getElementById("top-menu").click();await W(700);o.leftOpen=B.classList.contains("nx-open")&&!B.classList.contains("nav-open");o.left=rc("#nav-ex");o.ft=!!document.querySelector("#nav-ex #nav-ft .ft-row");o.rowsTxt=[...document.querySelectorAll("#nav-ex .ft-h")].map(e=>e.textContent);
      document.getElementById("nav-bg").click();await W(500);o.closed=!B.classList.contains("nx-open")&&!B.classList.contains("nav-open");
      document.getElementById("top-menu").click();await W(500);document.querySelector("#nav-ex .nx-x").click();await W(400);o.closedX=!B.classList.contains("nx-open");
      return o});
    t("المربع الليموني يفتح بقية الإعدادات (الأقسام) من اليمين بلا ذيل الإعدادات الإضافية",G.rightOpen&&G.right&&G.right.r>=380&&!G.hasFtInRight,G);
    t("☰ يفتح الإعدادات الإضافية من اليسار (اختصارات/تفضيلات/الموقع) ويغلق الأيمن",G.leftOpen&&G.left&&G.left.l<=1&&G.ft&&G.rowsTxt.length>=2,G);
    t("الإغلاق بالخلفية وبزر ✕",G.closed&&G.closedX,G);
  }
  await p.screenshot({path:"/tmp/brand-"+name+".png",clip:{x:0,y:0,width:ctxOpts.viewport?ctxOpts.viewport.width:390,height:90}});
  if(name==="mobile-logo")t(name+": الشعار في منتصف الشريط وبحجم أكبر (≥ 40px ارتفاعاً)",Math.abs(R.cx-195)<=3&&R.imgH>=40,R);if(name.startsWith("mobile")){const x=R.xs;t(name+": الترتيب: لوحة التحكم وبحث يميناً، والشعار/الاسم في الوسط، وتنبيهات وقائمة يساراً",R.home!=="none"&&x.home>x.search&&x.search>x.h1&&x.h1>x.bell&&x.bell>x.menu,R)}else t(name+": ظاهر",R.vis,R);t(name+(withLogo?": الشعار ظاهر":": اسم المتجر بدل الشعار"),withLogo?R.img:(!R.img&&R.txt.length>0),R);t(name+": بلا أخطاء JS",!errs.length,errs);await c.close();}
await run("mobile-logo",{...devices["iPhone 13"],deviceScaleFactor:1},true);
await run("mobile-name",{...devices["iPhone 13"],deviceScaleFactor:1},false);
await run("desk-logo",{viewport:{width:1300,height:800}},true);
await run("desk-name",{viewport:{width:1300,height:800}},false);
await b.close();process.exit(bad?1:0)})();
