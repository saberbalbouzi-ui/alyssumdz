/* سباق حقيقي على خادم PHP+SQLite (متعدد العمال): 6 جولات × 100 طلب يدوي متزامن بنفس رمز الخصم. المتوقع: 600×200 وواحد فقط بلا promo_invalid في كل جولة. يلزم خادم الحزمة على 127.0.0.1:8765 (seed/make-php-store.sh) */
const url="http://127.0.0.1:8765";const call=async(route,body,method="POST",cookie="")=>{const r=await fetch(`${url}/api/index.php?r=${route}`,{method,headers:{"X-Requested-With":"XMLHttpRequest","Content-Type":"application/json",Cookie:cookie},body:body?JSON.stringify(body):undefined});return{r,j:await r.json().catch(()=>({}))}};
const lg=await call("login",{password:"TestPass12345"});const ck=(lg.r.headers.getSetCookie()||[]).map(c=>c.split(";")[0]).join("; ");
const stat={};let applied=[];
for(let round=0;round<6;round++){const phone="0558"+String(Math.floor(Math.random()*1e6)).padStart(6,"0");const code=(await call("promo_create",{phone,type:"percent",value:10,days:5},"POST",ck)).j.code;
const res=await Promise.all(Array.from({length:100},(_,i)=>call("order",{order:{name:"اختبار "+i,phone,items:[{id:"p1",n:"x",q:1,p:100}],total:100,subtotal:100,promo:code,manual:true}},"POST",ck)));
for(const x of res){const k=x.r.status+":"+(x.j.error||"ok");stat[k]=(stat[k]||0)+1}
const ol=await call("orders",null,"GET",ck);const mine=ol.j.orders.filter(o=>o.phone===phone);applied.push(mine.filter(o=>!(o.extra&&o.extra.promo_invalid)).length+"/"+mine.length)}
console.log(JSON.stringify({status_counts:stat,applied_without_flag_per_round:applied}));
