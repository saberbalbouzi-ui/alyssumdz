const { chromium, devices } = require("playwright");
(async()=>{const b=await chromium.launch();const c=await b.newContext({...devices["iPhone 13"]}),p=await c.newPage();
await p.route(/supabase\.co/,r=>{const u=r.request().url(),H={"access-control-allow-origin":"*","content-type":"application/json","access-control-allow-headers":"*","access-control-allow-methods":"*"};if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers:H});if(/rpc\/staff_me/.test(u))return r.fulfill({status:200,headers:H,body:JSON.stringify({owner:true,role:"owner",perms:["*"],email:"t@t"})});if(/rpc\/is_admin/.test(u))return r.fulfill({status:200,headers:H,body:"true"});return r.fulfill({status:200,headers:H,body:"[]"});});
await p.route(/fonts\.|generativelanguage/,r=>r.abort());
await p.addInitScript(()=>{try{localStorage.setItem("alyssum_admin_on","1");localStorage.setItem("au_dismiss","99");localStorage.setItem("alyssum_auto_send","0");localStorage.setItem("alyssum_sb_session",JSON.stringify({access_token:"x.y.z",refresh_token:"r",expires_at:Date.now()+36e5,email:"t@t",user:{email:"t@t"}}))}catch(e){}});
await p.goto("http://localhost:8765/admin.html",{waitUntil:"commit"});await p.waitForTimeout(11000);
const r=await p.evaluate(async()=>{window.toast=()=>{};const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=(i,st,note)=>({id:"S2612"+String(i).padStart(2,"0"),name:"زبون"+i,phone:"0550000"+String(i).padStart(3,"0"),wilaya:"Alger",commune:"x",dtype:"home",items:"عسل ×1 = 1800 DA",subtotal:1800,fee:700,total:2500,status:st,date:new Date(Date.now()-i*3600e3).toISOString(),extra:{},note:note||"",source:"site"});
Admin.orders=[];for(let i=1;i<=40;i++)Admin.orders.push(mk(i,i%3===0?"confirmee":"nouvelle",i%3===1?"📞1":""));
Admin.tab("orders");Admin.renderOrders();await wait(800);
const out={};
// 1) صفحة الطلبات: قفز عند حذف طلب من القائمة (كالإرسال لشركة)
window.scrollTo(0,1400);await wait(300);out.before=Math.round(window.scrollY);
const t=Admin.orders.find(o=>o.status==="confirmee"&&true);Admin.orders=Admin.orders.filter(o=>o!==t);Admin.renderOrders();await wait(400);out.after=Math.round(window.scrollY);out.max=document.documentElement.scrollHeight-innerHeight;
// 2) تجهيز الطلبات
Admin.orders.forEach(o=>{if(o.status==="confirmee"){o.note=(o.note||"")}});
AdminPreSend.open();await wait(600);
const bg=document.getElementById("presend-bg"),md=bg.querySelector(".modal"),wr=md.querySelector('div[style*="overflow:auto"]');
out.ps={has:!!wr,rows:bg.querySelectorAll("tbody input[data-id]").length};
if(wr){wr.scrollTop=300;md.scrollTop=50;bg.scrollTop=40;out.ps.before=[wr.scrollTop,md.scrollTop,bg.scrollTop];
const cb=bg.querySelectorAll("tbody input[data-id]")[6];if(cb){cb.checked=!cb.checked;cb.dispatchEvent(new Event("change",{bubbles:true}));}
await wait(300);const bg2=document.getElementById("presend-bg"),md2=bg2.querySelector(".modal"),wr2=md2.querySelector('div[style*="overflow:auto"]');out.ps.after=[wr2?wr2.scrollTop:null,md2.scrollTop,bg2.scrollTop];}
return out});
console.log(JSON.stringify(r));await b.close();
let bad=[];if(Math.abs(r.after-r.before)>12)bad.push("orders scroll jumped");if(!r.ps.has||r.ps.after[0]!==300||r.ps.after[1]!==50)bad.push("presend scroll reset");
if(bad.length){console.log("FAIL",bad);process.exit(1)}console.log("OK scroll kept");})();
