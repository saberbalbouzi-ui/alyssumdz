const { chromium, devices } = require("playwright");
(async()=>{const b=await chromium.launch();const c=await b.newContext({...devices["iPhone 13"],deviceScaleFactor:1}),p=await c.newPage();
await p.route(/supabase\.co/,r=>{const H={"access-control-allow-origin":"*","content-type":"application/json","access-control-allow-headers":"*","access-control-allow-methods":"*"};if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers:H});if(/staff_me/.test(r.request().url()))return r.fulfill({status:200,headers:H,body:JSON.stringify({owner:true,role:"owner",perms:["*"],email:"t@t"})});return r.fulfill({status:200,headers:H,body:/is_admin/.test(r.request().url())?"true":"[]"});});
await p.route(/fonts\.|generativelanguage/,r=>r.abort());
await p.addInitScript(()=>{try{localStorage.setItem("alyssum_admin_on","1");localStorage.setItem("au_dismiss","99");localStorage.setItem("alyssum_sb_session",JSON.stringify({access_token:"x.y.z",refresh_token:"r",expires_at:Date.now()+36e5,email:"t@t",user:{email:"t@t"}}))}catch(e){}});
await p.goto("http://localhost:8765/admin.html",{waitUntil:"commit"});await p.waitForTimeout(9000);
const R=await p.evaluate(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));document.getElementById("app").classList.remove("hidden");window.toast=()=>{};
const mk=(i)=>({id:"S2612"+String(i).padStart(2,"0"),name:"زبون"+i,phone:"0550000"+String(i).padStart(3,"0"),wilaya:"Alger",commune:"x",dtype:"home",items:"عسل ×1 = 1800 DA",subtotal:1800,fee:700,total:2500,status:"nouvelle",date:new Date(Date.now()-i*3600e3).toISOString(),extra:{},note:"",source:"site"});
Admin.orders=[];for(let i=1;i<=40;i++)Admin.orders.push(mk(i));Admin.tab("orders");Admin.renderOrders();await W(800);
const o={};window.scrollTo(0,900);await W(300);o.y0=Math.round(scrollY);
document.getElementById("bell-btn").click();await W(900);
const vis=id=>!document.getElementById("tab-"+id).classList.contains("hidden");
o.alerts=vis("alerts")&&vis("orders")===false;const h=document.querySelector("#tab-alerts>.pghead");o.title=h&&h.querySelector("h2").textContent;o.sec=document.getElementById("sec-title").textContent;o.hasBack=!!(h&&h.querySelector("[data-pgback]"));
h.querySelector("[data-pgback]").click();await W(1500);
o.back=vis("orders")&&!vis("alerts");o.y1=Math.round(scrollY);
document.getElementById("bell-btn").click();await W(600);document.getElementById("bell-btn").click();await W(600);document.querySelector("#tab-alerts>.pghead [data-pgback]").click();await W(1200);o.back2=vis("orders");

/* كل صفحة عادية لها «رجوع» في أعلاها، وسلسلة رجوع متعددة الخطوات، والرئيسية بلا زر */
const go=t=>{document.dispatchEvent(new Event("pointerdown",{bubbles:true}));Admin.tab(t)};go("home");await W(300);o.homeNo=!document.querySelector("#tab-home>.pghead");
go("orders");await W(300);go("finance");await W(500);go("products");await W(500);
o.slim=!!document.querySelector("#tab-products>.pghead.slim [data-pgback]");o.slimFin=!!document.querySelector("#tab-finance>.pghead [data-pgback]");
document.querySelector("#tab-products>.pghead [data-pgback]").click();await W(600);o.chain1=vis("finance");
document.querySelector("#tab-finance>.pghead [data-pgback]").click();await W(600);o.chain2=vis("orders");
return o});
console.log(JSON.stringify(R));
let bad=[];if(!R.homeNo)bad.push("home has back");if(!R.slim||!R.slimFin)bad.push("page lacks back");if(!R.chain1||!R.chain2)bad.push("back chain");if(!R.alerts)bad.push("alerts not shown");if(R.title!=="التنبيهات"||!R.hasBack)bad.push("head");if(R.sec!=="التنبيهات")bad.push("sec-title");if(!R.back)bad.push("back not to orders");if(Math.abs(R.y1-R.y0)>60)bad.push("scroll not restored "+R.y0+"->"+R.y1);if(!R.back2)bad.push("second back");
await b.close();if(bad.length){console.log("FAIL",bad);process.exit(1)}console.log("OK pagehead");})();