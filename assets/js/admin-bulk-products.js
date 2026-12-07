/* تعديل المنتجات جماعياً بثلاث مراحل (اختيار ← تعديلات ← مراجعة وتنفيذ) + تحرير مباشر بالجدول. الحقول المكتوبة فقط: السبعة المعتمدة + الإعدادات المشتركة (توصيل/شحن مجاني/ملاحظة طبية/عروض). لا يُكتب شيء قبل تأكيد المراجعة. */
const AdminBulkProducts = (() => {
  const $=id=>document.getElementById(id), esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const copy=x=>JSON.parse(JSON.stringify(x)), FIELDS=["title","price","old","cat","tags","active","stock"],SHARED=["shipCo","shipFreeHome","shipFreeStop","shipAdj","freeShip","medNoteOff","offers","offersOff"];
  let original=[], changes=new Map(), selected=new Set(), query="", host=null, preview=null, initialized=false;
  const A=()=>typeof Admin==="undefined"?null:Admin;
  function getBase(slug){return original.find(p=>String(p.slug)===String(slug));}
  function val(slug,field){const p=getBase(slug),patch=changes.get(slug)||{};return Object.prototype.hasOwnProperty.call(patch,field)?patch[field]:p?.[field];}
  function patchCount(){let n=0;changes.forEach(p=>n+=Object.keys(p).length);return n;}
  function categoryList(){const c=A()?.categories||{};return Array.isArray(c)?c.map(x=>typeof x==="string"?{key:x,label:x}:{key:x.key||x.id||x.slug,label:x.label||x.name||x.title||x.key||x.id}).filter(x=>x.key):Object.entries(c).map(([key,label])=>({key,label:String(label)}));}
  function tagList(){return (A()?.collections||[]).map(x=>x.key||x.label).filter(Boolean);}
  function parseTags(v){return [...new Set(String(v||"").split(",").map(x=>x.trim()).filter(Boolean))];}
  function display(field,v){if(field==="tags")return Array.isArray(v)?v.join(", "):String(v||"");if(field==="old"||field==="stock")return v==null?"":String(v);if(field==="active")return v!==false;return v==null?"":v;}
  function cell(slug,field){const v=val(slug,field),changed=Object.prototype.hasOwnProperty.call(changes.get(slug)||{},field),cls=changed?"bp-changed":"";
    if(field==="active")return `<td class="${cls}"><input type="checkbox" data-edit="active" data-slug="${esc(slug)}" ${v!==false?"checked":""} aria-label="تفعيل المنتج"></td>`;
    if(field==="cat")return `<td class="${cls}"><select data-edit="cat" data-slug="${esc(slug)}" aria-label="التصنيف"><option value="">—</option>${categoryList().map(c=>`<option value="${esc(c.key)}" ${String(v||"")===String(c.key)?"selected":""}>${esc(c.label)}</option>`).join("")}</select></td>`;
    const type=["price","old","stock"].includes(field)?"number":"text", step=field==="price"||field==="old"?"50":"1", list=field==="tags"?` list="bp-tags"`:"";
    return `<td class="${cls}"><input type="${type}" ${type==="number"?`min="0" step="${step}"`:""}${list} data-edit="${field}" data-slug="${esc(slug)}" value="${esc(display(field,v))}" aria-label="${field}"></td>`;
  }
  /* ───── الواجهة بثلاث مراحل: اختيار المنتجات ← التعديلات ← المراجعة والتنفيذ (لا يُكتب شيء قبل تأكيد المراجعة) ───── */
  const IC={chev:'<path d="m6 9 6 6 6-6"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',layers:'<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/>',box:'<path d="M21 8 12 3 3 8v8l9 5 9-5V8Z"/><path d="m3 8 9 5 9-5M12 13v8"/>',filter:'<path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z"/>',check:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',upload:'<path d="M12 16V4m0 0-4 4m4-4 4 4"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',pen:'<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',tag:'<path d="M3 12V4h8l10 10-8 8L3 12Z"/><circle cx="7.5" cy="8.5" r="1.2"/>',pct:'<circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/><path d="M19 5 5 19"/>',truck:'<path d="M2 6h11v10H2zM13 9h5l3 3v4h-8"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',power:'<path d="M12 3v9"/><path d="M6.3 6.6a8 8 0 1 0 11.4 0"/>',eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',gift:'<rect x="3" y="8" width="18" height="4"/><path d="M12 8v13M5 12v9h14v-9M8 8a2.5 2.5 0 1 1 4-2 2.5 2.5 0 1 1 4 2"/>',folder:'<path d="M3 6h7l2 2h9v11H3V6Z"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',x:'<path d="m6 6 12 12M18 6 6 18"/>'};
  const ico=(k,s)=>`<svg viewBox="0 0 24 24" width="${s||22}" height="${s||22}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]||""}</svg>`;
  const S={chosen:false,rev:"",mode:"filter",q:"",cat:"",tag:"",st:"",pick:new Set(),exc:new Set(),dd:"",excl:new Set(),logs:null,sheet:false,csvMsg:""};
  const nf=n=>Number(n||0).toLocaleString("en-US");
  function filtered(){const q=S.q.trim().toLowerCase();return original.filter(p=>{if(q&&!(String(p.title||"")+" "+p.slug+" "+(p.sku||"")).toLowerCase().includes(q))return false;if(S.cat&&String(p.cat||"")!==S.cat)return false;if(S.tag&&!(Array.isArray(p.tags)?p.tags:[]).includes(S.tag))return false;if(S.mode==="filter"&&S.pick.size&&!S.pick.has(String(p.slug)))return false;if(S.exc.has(String(p.slug)))return false;const act=p.active!==false;if(S.st==="active"&&!act)return false;if(S.st==="off"&&act)return false;if(S.st==="out"&&!(p.stock!=null&&p.stock!==""&&Number(p.stock)<=0))return false;return true;});}
  function targets(){return S.mode==="filter"?(S.chosen?filtered():[]):original.filter(p=>selected.has(String(p.slug))&&!S.exc.has(String(p.slug)));}
  const sigNow=()=>JSON.stringify([readOps(),targets().map(p=>String(p.slug)),[...S.excl]]);
  const catLabel=k=>(categoryList().find(c=>String(c.key)===String(k))||{}).label||k;
  const ST_LBL={active:"نشط",off:"متوقف",out:"نفد المخزون"};
  const OFN={1:"الأول",2:"الثاني",3:"الثالث"};
  function ofBlock(n){return `<div class="bpx-ofb" data-ofn="${n}"><label class="bpx-ofsw"><b>العرض ${OFN[n]}</b><select id="bp-ofe${n}"><option value="set">تفعيل وتحديد الإعدادات</option><option value="off">تعطيل العرض</option><option value="keep">بلا تغيير</option></select></label><div class="bp-ofset" id="bp-ofset${n}"><div class="bp-ofgrid"><label>عدد العلب المدفوعة<input id="bp-ofq${n}" type="number" min="1" max="19" step="1" value="${n}" title="العلب التي يدفع ثمنها الزبون"></label><label class="bp-ofchk"><input id="bp-off${n}" type="checkbox" checked> + علبة مجانية إضافية</label><label>سعر العرض<select id="bp-ofm${n}"><option value="mul">سعر علبة واحدة × رقم</option><option value="add">سعر علبة واحدة + مبلغ ثابت</option><option value="one">سعر علبة واحدة (بلا زيادة)</option><option value="pct">خصم نسبة % من سعر العلب المدفوعة</option></select></label><label id="bp-ofvl${n}">القيمة<input id="bp-ofv${n}" type="number" step="any" value="${n}"></label><label class="bp-ofchk"><input id="bp-of50${n}" type="checkbox"> تقريب لأقرب 50 دج</label></div><div class="bp-ofhow" id="bp-ofhow${n}" aria-live="polite"></div></div></div>`;}
  function opRow(k,icon,label,ctl,extra){return `<div class="bpx-op" data-op="${k}"><label class="bpx-ck"><input type="checkbox" id="bp-on-${k}" data-on="${k}"><span class="bpx-oi">${ico(icon,20)}</span><b>${label}</b></label><div class="bpx-ctl">${ctl}</div>${extra||""}</div>`;}
  function build(){host=$("bulk-products-app");if(!host)return;
    const sel=(id,opts)=>`<select id="${id}" aria-label="${id}">${opts.map(o=>`<option value="${o[0]}">${o[1]}</option>`).join("")}</select>`;
    const num=(id,ph,extra)=>`<input id="${id}" type="text" inputmode="decimal" placeholder="${ph}" ${extra||""}>`;
    host.innerHTML=`<style>
      #bulk-products-app .bpx{display:flex;flex-direction:column;gap:.9rem;max-width:1080px}#bulk-products-app .bpx h2,#bulk-products-app .bpx h3,#bulk-products-app .bpx p{margin:0}
      #bulk-products-app .bpx-ph{display:flex;align-items:center;gap:.8rem}#bulk-products-app .bpx-ph .bpx-pi{width:54px;height:54px;border-radius:16px;display:grid;place-items:center;background:linear-gradient(145deg,#1b7a43,#0f5a30);color:#ecfdf5;flex:none}
      #bulk-products-app .bpx-ph h2{font-size:1.35rem;font-weight:900}#bulk-products-app .bpx-ph p{opacity:.8;font-size:.9rem}
      #bulk-products-app .bpx-hero{display:flex;align-items:center;gap:1rem;padding:.9rem 1.1rem;border-radius:20px;background:linear-gradient(100deg,rgba(74,222,128,.2),rgba(74,222,128,.06))}
      #bulk-products-app .bpx-hero ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:.45rem;font-weight:700}#bulk-products-app .bpx-hero li{display:flex;align-items:center;gap:.5rem}#bulk-products-app .bpx-hero li svg{color:#22c55e;flex:none}
      #bulk-products-app .bpx-hero .bpx-art{flex:none;width:92px;height:70px}
      #bulk-products-app .bpx-steps{display:flex;align-items:center;gap:.25rem;padding:.5rem;border-radius:20px;border:1px solid rgba(127,127,127,.22)}#bulk-products-app .bpx-steps hr{flex:1;border:0;border-top:2px solid rgba(127,127,127,.3);margin:0;min-width:4px}#bulk-products-app .bpx-st span{min-width:0}@media(max-width:560px){#bulk-products-app .bpx-st{flex-direction:column;gap:.25rem;padding:.35rem .3rem;border-radius:14px;white-space:normal;text-align:center;flex:1 1 0;line-height:1.25;font-size:.74rem}#bulk-products-app .bpx-steps hr{display:none}#bulk-products-app .bpx-steps{gap:.3rem}}
      #bulk-products-app .bpx-st{display:flex;align-items:center;gap:.35rem;padding:.3rem .4rem .3rem .7rem;border-radius:999px;border:1px solid rgba(127,127,127,.3);font-weight:800;font-size:clamp(.7rem,2.9vw,.88rem);cursor:pointer;background:transparent;color:inherit;white-space:nowrap;flex:0 1 auto;min-width:0}
      #bulk-products-app .bpx-st i{font-style:normal;width:24px;height:24px;flex:none;border-radius:50%;display:grid;place-items:center;background:rgba(127,127,127,.22);font-weight:900}#bulk-products-app .bpx-st.cur{background:linear-gradient(180deg,#16a34a,#0f7a36);color:#ecfdf5;border-color:transparent}#bulk-products-app .bpx-st.cur i{background:#ecfdf5;color:#0f7a36}#bulk-products-app .bpx-st.ok i{background:#22c55e;color:#04210f}
      #bulk-products-app .bpx-c{padding:1rem 1.1rem;border-radius:22px;display:flex;flex-direction:column;gap:.8rem}#bulk-products-app .bpx-c>h3{display:flex;align-items:center;gap:.5rem;font-size:1.15rem;font-weight:900}#bulk-products-app .bpx-c>h3 svg{color:#22c55e}#bulk-products-app .bpx-sub{opacity:.8;font-size:.88rem}
      #bulk-products-app .bpx-modes{display:flex;gap:.5rem;flex-wrap:wrap}#bulk-products-app .bpx-modes .bp-btn{display:inline-flex;align-items:center;gap:.4rem;border-radius:999px;padding:.5rem 1rem;font-weight:800}
      #bulk-products-app .bpx-fl{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:.7rem;padding:.8rem;border-radius:16px;border:1px solid rgba(127,127,127,.22)}#bulk-products-app .bpx-fl label{display:flex;flex-direction:column;gap:.3rem;font-weight:800;font-size:.84rem}#bulk-products-app .bpx-fl input,#bulk-products-app .bpx-fl select{width:100%}
      #bulk-products-app .bpx-res{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap}#bulk-products-app .bpx-chip{display:inline-flex;align-items:center;gap:.35rem;padding:.3rem .75rem;border-radius:999px;font-weight:800;font-size:.84rem;border:1px solid rgba(34,197,94,.45);background:rgba(34,197,94,.14)}#bulk-products-app .bpx-chip.r{border-color:rgba(244,63,94,.45);background:rgba(244,63,94,.14)}#bulk-products-app .bpx-chip.n{border-color:rgba(127,127,127,.35);background:rgba(127,127,127,.12)}#bulk-products-app .bpx-chip [data-clr]{cursor:pointer;opacity:.75;display:inline-flex}
      #bulk-products-app .bpx-clr{margin-inline-start:auto;color:#e11d48;font-weight:800;cursor:pointer;display:inline-flex;gap:.3rem;align-items:center;background:none;border:0}
      #bulk-products-app .bpx-list{max-height:320px;overflow:auto;border:1px solid rgba(127,127,127,.22);border-radius:14px}#bulk-products-app .bpx-li{display:flex;align-items:center;gap:.6rem;padding:.45rem .7rem;border-bottom:1px solid rgba(127,127,127,.15);cursor:pointer}#bulk-products-app .bpx-li small{opacity:.7;margin-inline-start:auto;direction:ltr}
      #bulk-products-app .bpx-body{display:grid;grid-template-columns:minmax(0,1fr);gap:.9rem}@media(min-width:900px){#bulk-products-app .bpx-body{grid-template-columns:minmax(0,1fr) 270px}}
      #bulk-products-app .bpx-ops{border:1px solid rgba(127,127,127,.22);border-radius:16px;overflow:hidden}#bulk-products-app .bpx-op{display:flex;align-items:center;gap:.7rem;flex-wrap:wrap;padding:.55rem .8rem;border-bottom:1px solid rgba(127,127,127,.15)}#bulk-products-app .bpx-op:last-child{border-bottom:0}
      #bulk-products-app .bpx-ck{display:flex;align-items:center;gap:.55rem;min-width:190px;cursor:pointer;font-weight:900}#bulk-products-app .bpx-oi{display:grid;place-items:center;color:#22c55e}#bulk-products-app .bpx-ctl{display:flex;gap:.45rem;flex-wrap:wrap;align-items:center;flex:1;min-width:210px;justify-content:flex-end}#bulk-products-app .bpx-op:not(.on) .bpx-ctl{opacity:.72;pointer-events:none}#bulk-products-app .bpx-op:not(.on) .bpx-more{display:none}
      #bulk-products-app .bpx-ctl input:not([type=checkbox]){width:110px}#bulk-products-app .bpx-u{display:grid;place-items:center;min-width:34px;height:36px;padding:0 .5rem;border-radius:10px;background:rgba(34,197,94,.18);font-weight:900}#bulk-products-app .bpx-ctl label{display:flex;align-items:center;gap:.3rem;font-size:.8rem}
      #bulk-products-app .bpx-more{flex-basis:100%}#bulk-products-app .bpx-sep{padding:.35rem .8rem;font-size:.78rem;font-weight:900;opacity:.7;background:rgba(127,127,127,.1)}
      #bulk-products-app .bpx-note{padding:.8rem 1rem;border-radius:16px;border:1px solid rgba(245,158,11,.4);background:rgba(245,158,11,.1);align-self:start}#bulk-products-app .bpx-note h4{margin:0 0 .4rem;display:flex;align-items:center;gap:.4rem}#bulk-products-app .bpx-note ul{margin:0;padding-inline-start:1.1rem;font-size:.86rem;line-height:1.8}
      #bulk-products-app .bpx-sum{display:flex;gap:1rem;flex-wrap:wrap;align-items:stretch;padding:.8rem;border:1px solid rgba(127,127,127,.22);border-radius:16px}#bulk-products-app .bpx-sum>div{flex:1;min-width:210px}#bulk-products-app .bpx-sum small{display:flex;align-items:center;gap:.35rem;opacity:.75;font-weight:800;margin-bottom:.3rem}#bulk-products-app .bpx-big{font-size:1.9rem;font-weight:900}
      #bulk-products-app .bpx-acts{display:flex;gap:.6rem;flex-wrap:wrap}#bulk-products-app .bpx-acts .bp-btn{display:inline-flex;align-items:center;justify-content:center;gap:.4rem;font-weight:900}#bulk-products-app .bpx-go{flex:1;min-width:230px;padding:.8rem 1rem;font-size:1.02rem}
      #bulk-products-app details.bpx-d>summary{cursor:pointer;font-weight:900;display:flex;align-items:center;gap:.5rem;list-style:none}#bulk-products-app details.bpx-d>summary::-webkit-details-marker{display:none}
      @media(max-width:640px){html body #bulk-products-app .bpx-r:not(#_){flex-direction:column;align-items:stretch}html body #bulk-products-app .bpx-r .bpx-rt:not(#_){max-width:none}html body #bulk-products-app .bpx-r .bpx-rd:not(#_){width:100%}}#bulk-products-app .bpx-ofd{align-items:flex-start}#bulk-products-app .bpx-ofc{display:flex;flex-direction:column;gap:.2rem;flex:1 1 100%;padding:.35rem .5rem;border:1px solid rgba(127,127,127,.25);border-radius:12px}#bulk-products-app .bpx-ofc small{opacity:.7;font-weight:800;font-size:.9rem}#bulk-products-app .bpx-ofr{display:flex;flex-wrap:wrap;gap:.35rem;align-items:baseline;font-size:.9rem}#bulk-products-app .bpx-ofr i{font-style:normal;opacity:.75}#bulk-products-app .bpx-ofr b{margin-inline-start:auto}#bulk-products-app .bpx-ofr.off{opacity:.55}#bulk-products-app .bpx-ofr em{font-style:normal;font-weight:800;font-size:.85rem}
      #bulk-products-app .bpx-rl{max-height:56vh;overflow:auto;display:flex;flex-direction:column;gap:.4rem}#bulk-products-app .bpx-r{display:flex;gap:.7rem;align-items:flex-start;padding:.55rem .7rem;border:1px solid rgba(127,127,127,.25);border-radius:12px;cursor:pointer}#bulk-products-app .bpx-r.x{opacity:.55}#bulk-products-app .bpx-r.e{border-color:rgba(244,63,94,.5);cursor:default}
      #bulk-products-app .bpx-r .bpx-rt{min-width:150px;max-width:210px}#bulk-products-app .bpx-r .bpx-rt small{display:block;opacity:.7;direction:ltr;text-align:right}#bulk-products-app .bpx-rd{display:flex;flex-direction:column;gap:.2rem;flex:1;font-size:.86rem}#bulk-products-app .bpx-df{display:flex;gap:.4rem;align-items:center;flex-wrap:wrap}#bulk-products-app .bpx-df s{opacity:.65}#bulk-products-app .bpx-df em{font-style:normal;font-weight:900;color:#16a34a}#bulk-products-app .bpx-df em.d{color:#e11d48}
      #bulk-products-app .bpx-lg{display:flex;flex-direction:column;gap:.45rem;margin-top:.6rem}#bulk-products-app .bpx-lr{padding:.5rem .7rem;border:1px solid rgba(127,127,127,.22);border-radius:12px;font-size:.86rem;display:flex;flex-direction:column;gap:.25rem}
      #bulk-products-app input:not([type=checkbox]),#bulk-products-app select{box-sizing:border-box;min-height:38px;padding:.45rem .55rem;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.07);color:inherit;max-width:100%}
      #bulk-products-app .bp-btn{cursor:pointer;color:#fff;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);border-radius:12px;padding:.55rem .8rem;box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 5px 14px #0002;transition:.16s}
      #bulk-products-app .bp-btn:hover{transform:translateY(-2px);background:rgba(91,181,112,.24)}#bulk-products-app .bp-btn.primary{border-color:rgba(123,220,143,.4);background:rgba(56,136,73,.25)}#bulk-products-app .bp-btn:disabled{opacity:.45;cursor:not-allowed;transform:none}
      #bulk-products-app .bp-wrap{overflow:auto}#bulk-products-app table{border-collapse:collapse;width:100%;min-width:1000px}#bulk-products-app th,#bulk-products-app td{padding:.45rem;border-bottom:1px solid rgba(255,255,255,.1);text-align:right;white-space:nowrap}
      #bulk-products-app th{color:#cde9d1}#bulk-products-app td input:not([type=checkbox]),#bulk-products-app td select{width:100%;min-width:90px}#bulk-products-app td:first-child{max-width:250px;overflow:hidden;text-overflow:ellipsis}#bulk-products-app .bp-changed{background:rgba(105,190,119,.19)}
      #bulk-products-app .bp-count{font-weight:800;color:#d4f4d8}#bulk-products-app .bp-warning{color:#ffd45e;font-size:.86rem}#bulk-products-app .bp-overlay{position:fixed;inset:0;z-index:100030;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(2,8,5,.78);backdrop-filter:blur(7px)}#bulk-products-app .bp-modal{width:min(900px,100%);max-height:90vh;overflow:auto;padding:1rem;border-radius:20px;background:rgba(9,24,18,.985);border:1px solid rgba(255,255,255,.14);color:#eef3f6}
      #bulk-products-app .bp-ofgrid{display:flex;flex-wrap:wrap;gap:.6rem;align-items:flex-end}#bulk-products-app .bp-ofgrid label,#bulk-products-app .bp-ofset label{display:flex;flex-direction:column;gap:.25rem;font-size:.82rem}#bulk-products-app .bp-ofchk{flex-direction:row!important;align-items:center;gap:.4rem!important}#bulk-products-app .bp-ofhow{font-size:.82rem;opacity:.85;line-height:1.7}
      #bulk-products-app .bpx-modes{flex-wrap:nowrap}#bulk-products-app .bpx-modes .bp-btn{flex:1 1 0;justify-content:center;white-space:nowrap;min-width:0}
      #bulk-products-app input[type=checkbox]{accent-color:#118044;width:20px;height:20px;flex:none}
      #bulk-products-app .bpx-xd{border-top:1px solid rgba(127,127,127,.2)}#bulk-products-app .bpx-xd>summary{cursor:pointer;font-weight:800;padding:.6rem .8rem;font-size:.86rem;opacity:.85}#bulk-products-app .bpx-rnd{display:flex;align-items:center;gap:.5rem;padding:.35rem .8rem;font-size:.82rem}
      #bulk-products-app .bpx-rv{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.6rem;align-items:stretch}#bulk-products-app .bpx-rv .bpx-sum{margin:0}#bulk-products-app .bpx-pvc{display:flex;align-items:center;padding:.5rem;border:1px solid rgba(127,127,127,.22);border-radius:16px}#bulk-products-app .bpx-pvc .bp-btn{display:inline-flex;align-items:center;gap:.4rem;font-weight:800;white-space:nowrap}
      #bulk-products-app .bpx-sum{flex-wrap:nowrap;gap:0}#bulk-products-app .bpx-sum>div{min-width:0}#bulk-products-app .bpx-sm2{border-inline-start:1px solid rgba(127,127,127,.25);padding-inline-start:.9rem}#bulk-products-app .bpx-sm1{padding-inline-end:.9rem}#bulk-products-app .bpx-sum small{font-size:.8rem}#bulk-products-app .bpx-big{color:#118044}
      #bulk-products-app .bpx-go{display:flex;width:100%;align-items:center;justify-content:center;gap:.5rem;font-weight:900;padding:.85rem 1rem;font-size:1.05rem}
      @media(max-width:640px){
        #bulk-products-app .bpx-c{padding:.75rem .7rem;border-radius:18px}
        #bulk-products-app .bpx-ph h2{font-size:1.12rem}#bulk-products-app .bpx-ph p{font-size:.78rem}#bulk-products-app .bpx-ph .bpx-pi{width:46px;height:46px;border-radius:14px}
        #bulk-products-app .bpx-hero{padding:.6rem .7rem;gap:.5rem}#bulk-products-app .bpx-hero ul{font-size:.8rem;gap:.3rem}#bulk-products-app .bpx-hero .bpx-art{width:72px;height:56px}
        #bulk-products-app .bpx-steps{padding:.35rem;gap:.15rem}#bulk-products-app .bpx-steps hr{display:block;min-width:6px}
        #bulk-products-app .bpx-st{flex-direction:row;gap:.25rem;padding:.2rem .35rem .2rem .45rem;font-size:.64rem;border-radius:999px;white-space:nowrap;flex:0 1 auto;line-height:1.2}#bulk-products-app .bpx-st i{width:18px;height:18px;font-size:.68rem}#bulk-products-app .bpx-steps hr{min-width:2px}#bulk-products-app .bpx-st{white-space:normal;padding:.2rem .3rem .2rem .35rem;gap:.2rem}#bulk-products-app .bpx-st span{white-space:normal;line-height:1.15;text-align:start}#bulk-products-app .bpx-steps hr{flex:0 0 3px;min-width:3px}#bulk-products-app .bpx-steps{padding:.3rem .2rem;gap:0}#bulk-products-app .bpx-st{flex:1 1 auto}
        #bulk-products-app .bpx-modes{gap:.35rem}#bulk-products-app .bpx-modes .bp-btn{padding:.45rem .3rem;font-size:.76rem;gap:.25rem}#bulk-products-app .bpx-modes .bp-btn svg{width:16px;height:16px}
        #bulk-products-app .bpx-fl{grid-template-columns:1.1fr 1fr 1fr 1fr;gap:.3rem;padding:.5rem .45rem}#bulk-products-app .bpx-fl label{font-size:.66rem;gap:.2rem;min-width:0;white-space:nowrap}#bulk-products-app .bpx-fl input,#bulk-products-app .bpx-fl select{min-height:34px;padding:.3rem .15rem;font-size:.66rem;border-radius:8px;text-overflow:ellipsis}
        #bulk-products-app .bpx-res{gap:.35rem}#bulk-products-app .bpx-chip{font-size:.74rem;padding:.25rem .55rem}#bulk-products-app .bpx-clr{font-size:.76rem}
        #bulk-products-app .bpx-op{flex-wrap:wrap;gap:.35rem .5rem;padding:.5rem .55rem}#bulk-products-app .bpx-ck{min-width:0;flex:0 0 auto;gap:.3rem;font-size:.72rem;white-space:nowrap}#bulk-products-app .bpx-oi svg{width:16px;height:16px}#bulk-products-app input[type=checkbox]{width:18px;height:18px}
        #bulk-products-app .bpx-ctl{flex:1 1 0;min-width:0;flex-wrap:nowrap;gap:.3rem}#bulk-products-app .bpx-ctl select{flex:1 1 0;min-width:0;font-size:.72rem;padding:.3rem .25rem;min-height:34px}#bulk-products-app .bpx-ctl input:not([type=checkbox]){width:46px;flex:none;font-size:.76rem;padding:.3rem .15rem;min-height:34px;text-align:center}#bulk-products-app .bpx-u{min-width:22px;height:34px;padding:0 .2rem;font-size:.76rem}
        #bulk-products-app .bpx-note{padding:.6rem .7rem}#bulk-products-app .bpx-note ul{font-size:.78rem}
        #bulk-products-app .bpx-rv{grid-template-columns:minmax(0,1fr) 108px;gap:.4rem}#bulk-products-app .bpx-sum{padding:.55rem .5rem}#bulk-products-app .bpx-sm1{padding-inline-end:.5rem}#bulk-products-app .bpx-sm2{padding-inline-start:.5rem}#bulk-products-app .bpx-big{font-size:1.5rem}#bulk-products-app .bpx-sum small{font-size:.7rem}#bulk-products-app .bpx-pvc{padding:.35rem}#bulk-products-app .bpx-pvc .bp-btn{font-size:.72rem;padding:.4rem .3rem;white-space:normal;gap:.2rem;flex-direction:column;text-align:center}
      }

      html.white #bulk-products-app .bpx-hero{background:linear-gradient(100deg,#d9f0dd,#eef9f0)!important;border:0!important}html.glass #bulk-products-app .bpx-hero{background:linear-gradient(100deg,rgba(74,222,128,.2),rgba(74,222,128,.06))!important}
      html.white #bulk-products-app .bpx-u{background:#dff3e2;color:#0b6034}html.white #bulk-products-app .bpx-chip{background:#e3f5e7;border-color:#b5e0bf;color:#0b4d28}html.white #bulk-products-app .bpx-chip.r{background:#fde8ec;border-color:#f6b8c4;color:#9f1239}html.white #bulk-products-app .bpx-chip.n{background:#e3f5e7;border-color:#b5e0bf;color:#0b4d28}
      html.white #bulk-products-app .bpx-ph h2,html.white #bulk-products-app .bpx-c>h3{color:#0e1b13}html.white #bulk-products-app .bpx-c>h3 svg,html.white #bulk-products-app .bpx-oi{color:#118044}
      html body #bulk-products-app .bpx-st:not(#_){box-shadow:none;text-shadow:none;border:1px solid rgba(127,127,127,.35)}html body #bulk-products-app .bpx-st:not(#_) span{color:inherit;text-shadow:none}
      html.white body #bulk-products-app .bpx-st:not(#_){background:#fff;color:#17261d;border-color:#d3dcd5}html.white body #bulk-products-app .bpx-st:not(#_) i{background:#e7ece9;color:#17261d;text-shadow:none}html.white body #bulk-products-app .bpx-st.ok:not(#_) i{background:#16a34a;color:#fff}
      html.glass body #bulk-products-app .bpx-st:not(#_){background:transparent;color:#eef3f6}
      html body #bulk-products-app .bpx-st.cur:not(#_){background:linear-gradient(180deg,#118044,#0b6034);color:#fff;border-color:transparent}html body #bulk-products-app .bpx-st.cur:not(#_) i{background:#fff;color:#0b6034}
      html.white body #bulk-products-app .bp-btn:not(.primary):not(.sel):not(#_){background:#fff;color:#17261d;border:1px solid #d3dcd5;box-shadow:0 2px 6px rgba(15,60,30,.07);text-shadow:none}html.white body #bulk-products-app .bp-btn:not(.primary):not(.sel):not(#_) svg{color:#118044}
      html body #bulk-products-app .bpx-modes .bp-btn.sel:not(#_){background:linear-gradient(180deg,#118044,#0b6034);color:#fff;border-color:transparent;text-shadow:none;box-shadow:0 3px 8px rgba(11,96,52,.3)}
      /* خلفية خضراء داكنة ← نص أبيض دائماً (قواعد المظاهر العامة كانت تُظهره أسود على الأخضر) */
      html body #bulk-products-app .bpx-modes .bp-btn.sel:not(#_),html body #bulk-products-app .bpx-modes .bp-btn.sel:not(#_) *,html body #bulk-products-app .bpx-st.cur:not(#_),html body #bulk-products-app .bpx-st.cur:not(#_) span,html body #bulk-products-app .bpx-ph .bpx-pi:not(#_),html body #bulk-products-app .bpx-ph .bpx-pi:not(#_) *{color:#fff!important;-webkit-text-fill-color:#fff!important;text-shadow:none!important}
      html body #bulk-products-app .bpx-modes .bp-btn.sel:not(#_) svg,html body #bulk-products-app .bpx-ph .bpx-pi:not(#_) svg{color:#fff!important;stroke:#fff!important}
      html body #bulk-products-app .bpx-st.cur:not(#_) i{background:#fff!important;color:#0b6034!important;-webkit-text-fill-color:#0b6034!important}
      #bulk-products-app .bpx-ofnote{padding:.45rem .8rem .6rem;font-size:.78rem;line-height:1.7;opacity:.85;border-bottom:1px solid rgba(127,127,127,.15)}
      #bulk-products-app .bpx-pk{display:grid;grid-template-columns:1fr 1fr;gap:.5rem}#bulk-products-app .bpx-pk[hidden]{display:none}#bulk-products-app .bpx-dd.open{grid-column:1/-1}
      #bulk-products-app .bpx-ddb{display:flex;align-items:center;gap:.4rem;width:100%;min-height:42px;padding:.4rem .7rem;border-radius:12px;border:1px solid rgba(127,127,127,.3);cursor:pointer;font:inherit;font-size:.8rem;text-align:start;box-shadow:none}#bulk-products-app .bpx-ddl{font-weight:900;white-space:nowrap}#bulk-products-app .bpx-ddv{flex:1;font-weight:700;opacity:.85;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#bulk-products-app .bpx-dd.open .bpx-ddb svg{transform:rotate(180deg)}
      #bulk-products-app .bpx-ddp{display:none;margin-top:.35rem;padding:.5rem;border:1px solid rgba(127,127,127,.3);border-radius:14px;gap:.4rem;flex-direction:column}#bulk-products-app .bpx-dd.open .bpx-ddp{display:flex}#bulk-products-app .bpx-ddq{width:100%}
      #bulk-products-app .bpx-ddall{display:flex;align-items:center;gap:.5rem;font-weight:900;padding:.3rem .2rem;border-bottom:1px solid rgba(127,127,127,.2)}#bulk-products-app .bpx-ddlist{max-height:240px;overflow:auto;display:flex;flex-direction:column}#bulk-products-app .bpx-ddi{display:flex;align-items:center;gap:.5rem;padding:.4rem .2rem;border-bottom:1px solid rgba(127,127,127,.12);cursor:pointer;font-size:.84rem}#bulk-products-app .bpx-ddi[hidden]{display:none}#bulk-products-app .bpx-ddi small{margin-inline-start:auto;opacity:.65;direction:ltr}
      html.white body #bulk-products-app .bpx-ddb:not(#_){background:#fff;color:#17261d;border-color:#d3dcd5;text-shadow:none}html.glass body #bulk-products-app .bpx-ddb:not(#_){background:rgba(255,255,255,.07);color:#eef3f6;border-color:rgba(255,255,255,.18);text-shadow:none}html.white body #bulk-products-app .bpx-ddb:not(#_),html.white body #bulk-products-app .bpx-ddb:not(#_) *{color:#17261d!important;-webkit-text-fill-color:#17261d!important;text-shadow:none!important}html.glass body #bulk-products-app .bpx-ddb:not(#_),html.glass body #bulk-products-app .bpx-ddb:not(#_) *{color:#eef3f6!important;-webkit-text-fill-color:#eef3f6!important;text-shadow:none!important}html body #bulk-products-app .bpx-ddb:not(#_) svg{stroke:currentColor!important}html.white body #bulk-products-app .bpx-ddp:not(#_){background:#fff}html.glass body #bulk-products-app .bpx-ddp:not(#_){background:rgba(9,24,18,.9)}
      @media(max-width:520px){#bulk-products-app .bpx-pk{grid-template-columns:1fr}}
      /* أزرار الأعلى أكبر: الخطوات الثلاث وأوضاع الاختيار */
      html body #bulk-products-app .bpx-st:not(#_){min-height:54px;font-size:.9rem;padding:.4rem .55rem .4rem .7rem;gap:.4rem}html body #bulk-products-app .bpx-st:not(#_) i{width:26px;height:26px;font-size:.9rem}
      html body #bulk-products-app .bpx-modes .bp-btn:not(#_){min-height:58px;font-size:1rem;padding:.6rem .4rem;gap:.4rem}html body #bulk-products-app .bpx-modes .bp-btn:not(#_) svg{width:22px!important;height:22px!important;flex:0 0 22px}
      @media(max-width:420px){html body #bulk-products-app .bpx-st:not(#_){font-size:.78rem;padding:.35rem .4rem .35rem .5rem}html body #bulk-products-app .bpx-modes .bp-btn:not(#_){font-size:.88rem}}
      @media(min-width:640px){#bulk-products-app .bpx-body{grid-template-columns:minmax(0,1fr) 250px}}
      /* التزام بتصميم صاحب المتجر */
      /* التزام بتصميم صاحب المتجر */
      /* التزام بتصميم صاحب المتجر */
      /* التزام بتصميم صاحب المتجر */
      /* التزام بتصميم صاحب المتجر */
      /* التزام بتصميم صاحب المتجر */
      /* التزام بتصميم صاحب المتجر */
html body #bulk-products-app .bpx-hero:not(#_){display:flex;flex-direction:row;align-items:center;gap:.5rem;padding:.55rem .8rem;border-radius:22px;min-height:80px}
html body #bulk-products-app .bpx-hero ul:not(#_){flex:1 1 auto;min-width:0;gap:.55rem;font-size:clamp(8px,2.2vw,13px);font-weight:700;line-height:1.6;overflow:hidden}
html body #bulk-products-app .bpx-hero li:not(#_){font-size:clamp(8px,2.25vw,13px);line-height:1.6;display:flex;align-items:center;gap:.35rem;white-space:normal}
html body #bulk-products-app .bpx-cc:not(#_){display:inline-flex;flex:none;width:22px;height:22px}
html body #bulk-products-app .bpx-cc svg:not(#_){width:22px;height:22px;filter:drop-shadow(0 1px 2px rgba(15,90,48,.25))}
html body #bulk-products-app .bpx-hero .bpx-art:not(#_){flex:0 0 auto;width:clamp(52px,14vw,118px);height:auto;margin-inline-start:auto}
html body #bulk-products-app .bpx-steps:not(#_){display:flex;flex-direction:row;align-items:center;gap:0;padding:.45rem .35rem;border-radius:22px}
html body #bulk-products-app .bpx-steps hr:not(#_){display:block;flex:1 1 4px;max-width:44px;min-width:3px;margin:0;border:0;border-top:2px solid #cfd9d2;height:0}
html body #bulk-products-app .bpx-st:not(#_){flex:1 1 0;min-width:0;display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:.25rem;padding:.25rem .35rem .25rem .25rem;min-height:44px;border-radius:999px;white-space:normal;overflow:hidden;font-size:clamp(8px,2.2vw,13px);justify-content:flex-start;font-weight:800;line-height:1.1}
html body #bulk-products-app .bpx-st span:not(#_){white-space:normal;overflow:visible;text-overflow:clip;min-width:0;text-align:start;line-height:1.1}
html body #bulk-products-app .bpx-st i:not(#_){width:clamp(15px,4.4vw,28px);height:clamp(15px,4.4vw,28px);font-size:clamp(9px,2.5vw,14px);flex:none}
html.white body #bulk-products-app .bpx-st:not(.cur):not(.ok):not(#_){background:#f1f3f2;border:1px solid #e1e6e3;color:#17261d}
html.white body #bulk-products-app .bpx-st:not(.cur):not(.ok) i:not(#_){background:#dde3df;color:#17261d}
html body #bulk-products-app .bpx-st:not(#_){height:46px;min-height:46px;box-sizing:border-box;font-size:.9rem;padding:.2rem .45rem .2rem .35rem;gap:.3rem}
html body #bulk-products-app .bpx-steps hr:not(#_){flex:0 0 10px;max-width:10px;min-width:10px}
html body #bulk-products-app .bpx-st i:not(#_){width:24px;height:24px;font-size:.8rem}
html body #bulk-products-app .bpx-modes .bp-btn:not(#_){height:46px;min-height:46px;box-sizing:border-box;font-size:.9rem;padding:.2rem .4rem;gap:.35rem}
html body #bulk-products-app .bpx-modes .bp-btn:not(#_) svg{width:20px!important;height:20px!important;flex:0 0 20px}
html body #bulk-products-app .bpx-fl:not(#_){display:grid;grid-template-columns:1.45fr 1fr 1fr 1fr;gap:.35rem;padding:.55rem .5rem;border-radius:16px;align-items:end}
html body #bulk-products-app .bpx-fl label:not(#_){display:flex;flex-direction:column;gap:.25rem;min-width:0;font-size:clamp(8.5px,2.35vw,13px);font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html body #bulk-products-app .bpx-fl select:not(#_){min-height:36px;padding:.3rem .2rem;font-size:clamp(9px,2.45vw,13px);border-radius:10px;min-width:0;text-overflow:ellipsis}html body #bulk-products-app .bpx-fl input:not(#_){min-height:36px;padding:.3rem .2rem;font-size:clamp(9px,2.45vw,13px);border-radius:10px;min-width:0;text-overflow:ellipsis}
html body #bulk-products-app .bpx-ctl select:not(#_){margin:0}html body #bulk-products-app .bpx-ctl input:not([type=checkbox]):not(#_){margin:0}html body #bulk-products-app .bpx-fl select:not(#_){margin:0}html body #bulk-products-app .bpx-fl input:not(#_){margin:0}
html body #bulk-products-app .bpx-qw:not(#_){position:relative;display:block;min-width:0}
html body #bulk-products-app .bpx-qw svg:not(#_){position:absolute;inset-inline-start:.4rem;top:50%;transform:translateY(-50%);pointer-events:none;opacity:.65;width:14px;height:14px}
html body #bulk-products-app .bpx-qw input:not(#_){padding-inline-start:1.5rem;width:100%}
html body #bulk-products-app .bpx-res:not(#_){display:flex;flex-direction:row;align-items:center;flex-wrap:wrap;gap:.4rem}
html body #bulk-products-app .bpx-clr:not(#_){background:none;border:0;box-shadow:none;color:#e11d48;font-weight:800;font-size:.78rem;padding:.2rem .1rem;margin:0;display:inline-flex;align-items:center;gap:.3rem;cursor:pointer;text-shadow:none}
html body #bulk-products-app .bpx-clr svg:not(#_){stroke:currentColor}
html.white body #bulk-products-app .bpx-rc:not(#_){margin-inline-start:auto;background:#d4f1db;border-color:#a9dcb7;color:#0b4d28;font-weight:900}
html body #bulk-products-app .bpx-rc:not(#_){margin-inline-start:auto}
html body #bulk-products-app .bpx-ops:not(#_){border-radius:20px;overflow:hidden}
html body #bulk-products-app .bpx-op:not(#_){display:flex;flex-wrap:wrap;align-items:center;gap:.3rem .25rem;padding:.5rem .4rem}
html body #bulk-products-app .bpx-op:not(.on):not(#_){background:rgba(127,127,127,.06)}
html body #bulk-products-app .bpx-ck:not(#_){flex:0 0 auto;min-width:0;gap:.35rem;font-size:clamp(9px,2.45vw,13.5px);white-space:nowrap}
html body #bulk-products-app .bpx-oi svg:not(#_){width:clamp(14px,3.8vw,22px);height:clamp(14px,3.8vw,22px)}
html body #bulk-products-app .bpx-ctl:not(#_){flex:1 1 0;min-width:0;display:flex;flex-wrap:nowrap;justify-content:flex-start;align-items:center;gap:.3rem}
html body #bulk-products-app .bpx-ctl select:not(#_){flex:1 1 0;min-width:0;font-size:clamp(9px,2.45vw,13px);padding:.3rem .2rem;min-height:36px;border-radius:12px;text-overflow:ellipsis}
html body #bulk-products-app .bpx-ctl input:not([type=checkbox]):not(#_){width:clamp(34px,9vw,92px);flex:none;direction:ltr;text-align:center;font-size:clamp(10px,2.7vw,13.5px);padding:.3rem .15rem;min-height:36px;border-radius:12px}
html body #bulk-products-app .bpx-u:not(#_){flex:none;min-width:clamp(22px,5.8vw,40px);height:36px;border-radius:10px;font-size:.8rem}
html body #bulk-products-app .bpx-op .bpx-more:not(#_){flex-basis:100%}
html body #bulk-products-app .bpx-op[data-op=offers] .bpx-ctl:not(#_){flex:1 1 100%;order:5}
html body #bulk-products-app .bpx-ofnote:not(#_){flex:1 1 100%;order:9;padding:.2rem .1rem .1rem;font-size:.72rem;line-height:1.7;opacity:.85;border:0}
html body #bulk-products-app .bpx-ck input[type=checkbox]:not(#_){-webkit-appearance:none;appearance:none;width:clamp(19px,5.2vw,26px);height:clamp(19px,5.2vw,26px);flex:none;border-radius:8px;border:2px solid #c9d3cc;background:#fff;cursor:pointer;margin:0;display:inline-block;position:relative}html body #bulk-products-app .bpx-rnd input[type=checkbox]:not(#_){-webkit-appearance:none;appearance:none;width:clamp(19px,5.2vw,26px);height:clamp(19px,5.2vw,26px);flex:none;border-radius:8px;border:2px solid #c9d3cc;background:#fff;cursor:pointer;margin:0;display:inline-block;position:relative}html body #bulk-products-app .bpx-ddall input[type=checkbox]:not(#_){-webkit-appearance:none;appearance:none;width:clamp(19px,5.2vw,26px);height:clamp(19px,5.2vw,26px);flex:none;border-radius:8px;border:2px solid #c9d3cc;background:#fff;cursor:pointer;margin:0;display:inline-block;position:relative}
html body #bulk-products-app .bpx-ck input[type=checkbox]:checked:not(#_){background:#118044 url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27white%27 stroke-width=%273.2%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27m5 12.5 4.5 4.5L19 7.5%27/%3E%3C/svg%3E") center/78% no-repeat;border-color:#118044}html body #bulk-products-app .bpx-rnd input[type=checkbox]:checked:not(#_){background:#118044 url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27white%27 stroke-width=%273.2%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27m5 12.5 4.5 4.5L19 7.5%27/%3E%3C/svg%3E") center/78% no-repeat;border-color:#118044}
html body #bulk-products-app .bpx-ddi input[type=checkbox]:not(#_){-webkit-appearance:none;appearance:none;width:22px;height:22px;flex:none;border-radius:7px;border:2px solid #c9d3cc;background:#fff;cursor:pointer;margin:0;display:inline-block}
html body #bulk-products-app .bpx-ddall input[type=checkbox]:not(#_){width:22px;height:22px}
html body #bulk-products-app .bpx-ddall input[type=checkbox]:checked:not(#_),html body #bulk-products-app .bpx-ddi input[type=checkbox]:checked:not(#_){background:#118044 url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27white%27 stroke-width=%273.2%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27%3E%3Cpath d=%27m5 12.5 4.5 4.5L19 7.5%27/%3E%3C/svg%3E") center/78% no-repeat;border-color:#118044}
html body #bulk-products-app .bpx-ddall input[type=checkbox]:indeterminate:not(#_){background:#118044 url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27white%27 stroke-width=%273.2%27 stroke-linecap=%27round%27%3E%3Cpath d=%27M6 12h12%27/%3E%3C/svg%3E") center/78% no-repeat;border-color:#118044}
html body #bulk-products-app .bpx-body:not(#_){display:grid;grid-template-columns:minmax(0,1fr);gap:.8rem;align-items:stretch}
      @media(min-width:640px){html body #bulk-products-app .bpx-body:not(#_){grid-template-columns:minmax(0,2fr) minmax(0,1fr)}
}
html.white body #bulk-products-app .bpx-note:not(#_){padding:.8rem .9rem;border-radius:22px;border:0;background:#fff3cc;align-self:stretch}
html body #bulk-products-app .bpx-note h4:not(#_){display:flex;align-items:center;gap:.4rem;font-size:.95rem;font-weight:900;margin:0 0 .45rem}
html body #bulk-products-app .bpx-note ul:not(#_){margin:0;padding-inline-start:1.1rem;font-size:.76rem;line-height:1.85}
html body #bulk-products-app .bpx-rv:not(#_){display:grid;grid-template-columns:minmax(0,1fr);gap:.5rem;align-items:stretch}
html body #bulk-products-app .bpx-pvc:not(#_){order:2;display:flex;align-items:center;justify-content:center;padding:.3rem;border:1px solid rgba(127,127,127,.25);border-radius:18px}
html body #bulk-products-app .bpx-pvc .bp-btn:not(#_){display:inline-flex;flex-direction:row;justify-content:center;width:100%;align-items:center;gap:.25rem;white-space:normal;text-align:center;font-size:clamp(9.5px,2.5vw,12px);font-weight:800;padding:.35rem .2rem;border-radius:14px;min-width:0}
html body #bulk-products-app .bpx-sum:not(#_){display:flex;flex-wrap:nowrap;gap:0;align-items:stretch;padding:.6rem .5rem;border-radius:18px;border:1px solid rgba(127,127,127,.25);min-width:0;overflow:hidden}
html body #bulk-products-app .bpx-sum>div:not(#_){flex:1 1 auto;min-width:0}
html body #bulk-products-app .bpx-sm1:not(#_){flex:1 1 auto;padding-inline-end:.4rem;min-width:0}
html body #bulk-products-app .bpx-sm2:not(#_){flex:0 0 auto;border-inline-start:1px solid rgba(127,127,127,.25);padding-inline-start:.45rem}
html body #bulk-products-app .bpx-sum small:not(#_){display:flex;align-items:center;gap:.3rem;font-size:clamp(9px,2.45vw,13px);font-weight:800;margin-bottom:.4rem;white-space:nowrap}
html body #bulk-products-app .bpx-sum small span:not(#_){overflow:hidden;text-overflow:ellipsis}
html body #bulk-products-app .bpx-sum small svg:not(#_){flex:none;color:#118044}
html body #bulk-products-app .bpx-rs2:not(#_){display:flex;flex-direction:column;align-items:flex-start;gap:.3rem}
html body #bulk-products-app .bpx-rs2 .bpx-chip:not(#_){display:inline-flex;align-items:center;gap:.25rem;font-size:clamp(9px,2.4vw,12px);padding:.22rem .45rem;white-space:nowrap}
html body #bulk-products-app .bpx-nb:not(#_){display:inline-flex;align-items:baseline;gap:.25rem;color:#118044;white-space:nowrap}
html body #bulk-products-app .bpx-big:not(#_){font-size:clamp(1.15rem,5.6vw,1.9rem);line-height:1.1}
html body #bulk-products-app .bpx-bu:not(#_){font-size:clamp(10px,2.6vw,13px);font-weight:800;color:#118044}
      @media(min-width:520px){html body #bulk-products-app .bpx-rv:not(#_){grid-template-columns:auto minmax(0,1fr)}
html body #bulk-products-app .bpx-pvc:not(#_){order:0}
html body #bulk-products-app .bpx-pvc .bp-btn:not(#_){flex-direction:column;width:auto}
html body #bulk-products-app .bpx-rs2:not(#_){flex-direction:row;flex-wrap:wrap}
html body #bulk-products-app .bpx-sum small:not(#_){font-size:.8rem}
}
html body #bulk-products-app .bpx-dd:not(#_){min-width:0}
html body #bulk-products-app .bpx-ddb:not(#_){min-height:38px;padding:.3rem .5rem;font-size:clamp(10px,2.7vw,13px);gap:.25rem;overflow:hidden}
/* v1.89.1748: حقول أوضح (خط ≥12.5px) + استثناء المنتجات + عروض ثانٍ/ثالث بإعدادات مستقلة + مراجعة قبل التطبيق */
html body #bulk-products-app .bpx-fl:not(#_){grid-template-columns:1fr 1fr;gap:.65rem;padding:.8rem}
html body #bulk-products-app .bpx-fl>label:first-child:not(#_),html body #bulk-products-app .bpx-fl>label:nth-child(4):not(#_){grid-column:1/-1}
html body #bulk-products-app .bpx-fl label:not(#_){font-size:.9rem;font-weight:800;gap:.35rem;white-space:normal}
html body #bulk-products-app .bpx-fl input:not(#_),html body #bulk-products-app .bpx-fl select:not(#_){min-height:46px;font-size:.9rem;font-weight:700;padding:.4rem .7rem;border-radius:12px;text-overflow:ellipsis}
html body #bulk-products-app .bpx-qw input:not(#_){padding-inline-start:2rem}html body #bulk-products-app .bpx-qw svg:not(#_){width:18px;height:18px;inset-inline-start:.65rem}
html.white body #bulk-products-app input:not([type=checkbox]):not(#_),html.white body #bulk-products-app select:not(#_){background:#fff;color:#17261d;border:1.5px solid #d3dcd5;box-shadow:0 1px 3px rgba(15,60,30,.06)}
html.white body #bulk-products-app input::placeholder{color:#5b6b61;opacity:1}html.glass body #bulk-products-app input::placeholder{color:#b9c6be;opacity:1}
html body #bulk-products-app .bpx-ddb:not(#_){font-size:.9rem;min-height:48px;padding:.4rem .7rem;gap:.4rem}
html body #bulk-products-app .bpx-ddl:not(#_){font-size:.9rem}html body #bulk-products-app .bpx-ddv:not(#_){font-size:.9rem;font-weight:700}html body #bulk-products-app .bpx-ddi:not(#_){font-size:.9rem}html body #bulk-products-app .bpx-ddq:not(#_){font-size:.9rem;min-height:44px}
#bulk-products-app .bpx-dd[hidden]{display:none}
#bulk-products-app .bpx-pk{grid-template-columns:1fr}
@media(min-width:760px){#bulk-products-app .bpx-pk{grid-template-columns:1fr 1fr}}
html body #bulk-products-app .bpx-ctl:not(#_){flex:1 1 100%;flex-wrap:wrap;gap:.45rem}
html body #bulk-products-app .bpx-ctl select:not(#_){flex:1 1 150px;min-width:0;font-size:.9rem;min-height:44px;padding:.4rem .6rem}
html body #bulk-products-app .bpx-ctl input:not([type=checkbox]):not(#_){width:96px;flex:0 0 96px;font-size:.9rem;min-height:44px;text-align:center}
html body #bulk-products-app .bpx-u:not(#_){font-size:.9rem;min-width:34px;height:44px}
html body #bulk-products-app .bpx-ck:not(#_){font-size:.95rem;flex:1 1 100%}
html body #bulk-products-app .bpx-ofs:not(#_){display:flex;flex-direction:column;gap:.7rem;flex-basis:100%}
html body #bulk-products-app .bpx-ofb:not(#_){border:1px solid rgba(127,127,127,.28);border-radius:16px;padding:.7rem .75rem;display:flex;flex-direction:column;gap:.6rem}
html body #bulk-products-app .bpx-ofsw:not(#_){display:flex;flex-direction:column;align-items:stretch;gap:.4rem;font-size:.95rem;font-weight:900}html body #bulk-products-app .bpx-ofsw select:not(#_){min-height:46px;font-size:.9rem;width:100%}
html body #bulk-products-app .bp-ofgrid:not(#_){display:grid;grid-template-columns:1fr 1fr;gap:.6rem;align-items:end}
html body #bulk-products-app .bp-ofgrid label:not(#_){font-size:.9rem;font-weight:700}
html body #bulk-products-app .bp-ofgrid input:not([type=checkbox]):not(#_),html body #bulk-products-app .bp-ofgrid select:not(#_){min-height:44px;font-size:.9rem;width:100%}
html body #bulk-products-app .bp-ofchk:not(#_){flex-direction:row;align-items:center;gap:.45rem;font-size:.9rem}
html body #bulk-products-app .bp-ofhow:not(#_){font-size:.9rem;line-height:1.7}
html body #bulk-products-app .bpx-ofnote:not(#_){font-size:.9rem;line-height:1.8}html body #bulk-products-app .bpx-ofover:not(#_){padding:.1rem .2rem}
html body #bulk-products-app .bpx-hint:not(#_){font-size:.9rem;font-weight:700;color:#b45309}html body #bulk-products-app .bpx-hint.ok:not(#_){color:#118044}
html body #bulk-products-app .bpx-op .bpx-more:not(#_){flex-basis:100%}
@media(max-width:420px){html body #bulk-products-app .bp-ofgrid:not(#_){grid-template-columns:1fr}}
    </style>
    <div class="bpx">
      <div class="bpx-ph"><span class="bpx-pi">${ico("layers",28)}</span><div><h2>التعديلات الجماعية على المنتجات</h2><p>تطبيق تعديلات موحّدة على مجموعة منتجات دفعة واحدة.</p></div></div>
      <div class="bpx-hero card">
        <ul><li><span class="bpx-cc"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#fff"/><path d="m7.5 12.5 3 3 6-7" fill="none" stroke="#16a34a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>عدِّل الأسعار، المخزون، العروض، الشحن، والمزيد ...</li><li><span class="bpx-cc"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#fff"/><path d="m7.5 12.5 3 3 6-7" fill="none" stroke="#16a34a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>وفر وقتك بإجراء تعديلات على عدة منتجات معاً.</li></ul><svg class="bpx-art" viewBox="0 0 120 80" fill="none" aria-hidden="true"><path d="M10 14l1.6 4 4 1.6-4 1.6L10 25l-1.6-3.8-4-1.6 4-1.6Z" fill="#16a34a"/><path d="M106 10l1.8 4.4 4.4 1.8-4.4 1.8-1.8 4.4-1.8-4.4-4.4-1.8 4.4-1.8Z" fill="#16a34a"/><path d="M112 30l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1Z" fill="#16a34a"/><path d="M14 36v-4M12 34h4" stroke="#16a34a" stroke-width="1.6" stroke-linecap="round"/><rect x="14" y="44" width="40" height="30" rx="3" fill="#d9a066"/><path d="M14 44h40l-4-8H18l-4 8Z" fill="#e8b27a"/><path d="M30 44v8h8v-8" fill="#c18444"/><rect x="40" y="26" width="38" height="36" rx="3" fill="#e8b27a"/><path d="M40 26h38M59 26v12h-9" stroke="#b9803f" stroke-width="2"/><rect x="62" y="38" width="40" height="38" rx="10" fill="#15803d"/><circle cx="82" cy="45" r="3.2" fill="#d1fae5"/><path d="M71 69l3-9 15-15 6 6-15 15-9 3Z" fill="#ecfdf5"/><path d="M88 46l6 6" stroke="#15803d" stroke-width="1.6"/></svg></div>
      <div class="bpx-steps" id="bp-steps"></div>
      <section class="card bpx-c" id="bp-s1"><h3>${ico("box",22)}1. اختيار المنتجات</h3>
        <div class="bpx-modes"><button type="button" class="bp-btn" data-mode="filter">${ico("filter",18)}حسب الفلترة</button><button type="button" class="bp-btn" data-mode="manual">${ico("check",18)}تحديد يدوي</button><button type="button" class="bp-btn" data-mode="csv">${ico("upload",18)}استيراد CSV</button></div>
        <div id="bp-dd" class="bpx-pk"></div><div id="bp-selbox"></div></section>
      <section class="card bpx-c" id="bp-s2"><h3>${ico("pen",22)}2. التعديلات الجماعية</h3><p class="bpx-sub">اختر التعديلات التي تريد تطبيقها مع تحديد قيمتها الجديدة.</p>
        <div class="bpx-body"><div class="bpx-ops">
          ${opRow("price","tag","تعديل السعر",sel("bp-pm",[["pct","تغيير بنسبة"],["amt","تغيير بمبلغ"],["set","تعيين سعر ثابت"]])+num("bp-pv","+10")+'<span class="bpx-u" id="bp-pu">%</span>')}
          ${opRow("stock","box","تعديل المخزون",sel("bp-sm",[["set","تعيين القيمة"],["add","زيادة بمقدار"],["sub","نقص بمقدار"]])+num("bp-sv","0"))}
          ${opRow("disc","pct","تعديل العرض/الخصم",sel("bp-dm",[["pct","خصم بنسبة"],["amt","خصم بمبلغ"],["remove","إلغاء الخصم (استعادة السعر القديم)"],["clear","مسح السعر القديم فقط"]])+num("bp-dv","15")+'<span class="bpx-u" id="bp-du">%</span>')}
          ${opRow("offers","gift","تعديل عروض الكميات (حزم)","",`<div class="bpx-more bpx-ofs">${[2,3].map(ofBlock).join("")}<label class="bp-ofchk bpx-ofover"><input id="bp-ofover" type="checkbox"> استبدال حتى العروض المعدَّلة فردياً</label><div class="bpx-ofnote">اختر لكل عرض: تفعيل وتحديد إعداداته (يُحسب سعره من سعر العلبة الواحدة)، أو تعطيله، أو بلا تغيير. إذا عُطِّلت العروض ولم يبقَ في المنتج أي عرض مفعَّل يُلغى العرض الأول تلقائياً، ويعود تلقائياً عند تفعيل عرض آخر. العروض المعدَّلة يدوياً في المنتج لا تُمسّ إلا بخيار «استبدال حتى العروض المعدَّلة فردياً».</div></div>`)}
          ${opRow("ship","truck","إعدادات الشحن",'<select id="bp-sop" aria-label="shipping"></select><input id="bp-sh-home" type="number" min="0" step="50" placeholder="منزل دج" hidden><input id="bp-sh-stop" type="number" min="0" step="50" placeholder="مكتب دج" hidden><input id="bp-sh-adj" type="number" min="1" step="50" placeholder="المبلغ المنقوص دج" hidden>')}
          ${opRow("active","power","تفعيل / إيقاف",sel("bp-am",[["on","تفعيل المنتجات"],["off","إيقاف المنتجات"]]))}
          <details class="bpx-xd"><summary>تعديلات أخرى</summary>
          <label class="bpx-rnd"><input type="checkbox" id="bp-pr50"> تقريب السعر الجديد لأقرب 50 دج</label><label class="bpx-rnd"><input type="checkbox" id="bp-dr50"> تقريب السعر بعد الخصم لأقرب 50 دج</label>
          ${opRow("cat","folder","نقل إلى تصنيف",'<select id="bp-cv" aria-label="cat"></select>')}
          ${opRow("tag","tag","الوسوم",sel("bp-tm",[["add","إضافة وسم"],["remove","إزالة وسم"]])+'<select id="bp-tv" aria-label="tag"></select>')}
          ${opRow("med","info","الملاحظة الطبية",sel("bp-mm",[["off","إخفاء الملاحظة الطبية"],["on","إظهار الملاحظة الطبية"]]))}
          </details>
        </div>
        <aside class="bpx-note"><h4>${ico("info",20)}ملاحظات مهمة</h4><ul><li id="bp-n1"></li><li>يمكن اختيار أكثر من تعديل في نفس العملية.</li><li>لا يمكن التراجع بعد التنفيذ، لذا يُنصح بالمراجعة أولاً.</li></ul></aside></div></section>
      <section class="card bpx-c" id="bp-s3"><h3>${ico("check",22)}3. المراجعة والتنفيذ</h3><p class="bpx-sub">مراجعة التعديلات قبل تطبيقها.</p><div id="bp-sum"></div></section>
      <details class="card bpx-c bpx-d" id="bp-sheet-d"><summary>${ico("list",20)}التحرير المباشر بالجدول (متقدّم)</summary><div id="bp-sheet"></div></details>
      <details class="card bpx-c bpx-d" id="bp-log-d"><summary>${ico("clock",20)}سجل التعديلات الجماعية</summary><div id="bp-log" class="bpx-lg"></div></details>
      <input id="bp-file" type="file" accept=".csv,text/csv" hidden>
    </div>`;
    host.dataset.built="1";bindEvents();
  }
  function fillSelects(){const keep=(id,html)=>{const e=$(id);if(!e)return;const v=e.value;e.innerHTML=html;if([...e.options].some(o=>o.value===v))e.value=v;};
    keep("bp-sop",sharedOps().filter(o=>!/^mednote/.test(o.v)).map(o=>`<option value="${esc(o.v)}">${esc(o.l)}</option>`).join(""));
    keep("bp-cv",categoryList().map(c=>`<option value="${esc(c.key)}">${esc(c.label)}</option>`).join(""));
    keep("bp-tv",tagList().map(t=>`<option value="${esc(t)}">${esc(t)}</option>`).join(""));updateSharedInputs();updateOfferInputs();}
  function renderSteps(){const T=targets().length,O=readOps().length,cur=!T?1:!O?2:3,L=[["بخطوة اختيار المنتجات","اختيار المنتجات"],["","التعديلات"],["","المراجعة والتنفيذ"]];
    $("bp-steps").innerHTML=[1,2,3].map((n,i)=>`<button type="button" class="bpx-st ${n===cur?"cur":n<cur?"ok":""}" data-go="bp-s${n}"><i>${n}</i><span>${L[i][1]}</span></button>${n<3?"<hr>":""}`).join("");}
  /* قوائم منسدلة بكل المنتجات: «المنتجات» (اختيار منتجات محددة أو الكل) و«استثناء منتجات»؛ تُبنى مرة وتُحدَّث في مكانها (لا تُعاد عند كل نقرة فلا يضيع التمرير ولا البحث) */
  const NONE="\u0000none";
  function ddSet(k){return k==="pick"?S.pick:S.exc;}
  function ddHtml(k){const set=ddSet(k),items=original.map(p=>`<label class="bpx-ddi" data-t="${esc((String(p.title||"")+" "+p.slug).toLowerCase())}"><input type="checkbox" data-dd="${k}" value="${esc(p.slug)}" ${set.has(String(p.slug))?"checked":""}><span>${esc(p.title||p.slug)}</span><small>${esc(p.slug)}</small></label>`).join("");
    return `<div class="bpx-dd${S.dd===k?" open":""}" data-ddk="${k}"><button type="button" class="bpx-ddb" data-ddt="${k}"><span class="bpx-ddl">${k==="pick"?"المنتجات":"استثناء المنتجات"}</span><b class="bpx-ddv"></b>${ico("chev",16)}</button><div class="bpx-ddp"><input type="search" class="bpx-ddq" data-ddq="${k}" placeholder="بحث عن منتج..."><label class="bpx-ddall"><input type="checkbox" data-ddall="${k}"><span>${k==="pick"?"كل المنتجات":"بدون استثناء"}</span></label><div class="bpx-ddlist">${items||'<div class="bpx-ddi">لا توجد منتجات</div>'}</div></div></div>`;}
  function ddSync(){if(!host)return;["pick","exc"].forEach(k=>{const set=ddSet(k),d=host.querySelector('[data-ddk="'+k+'"]');if(!d)return;const v=d.querySelector(".bpx-ddv");
      const none=set.has(NONE),n=set.size-(none?1:0);
      if(none)v.innerHTML=`<span>لم يُحدَّد أي منتج</span>`;else if(set.size)v.innerHTML=`<span>${n}</span> <span>${k==="pick"?"منتجاً محدداً":"منتجاً مستثنى"}</span>`;else v.innerHTML=k==="pick"?(S.chosen?`<span>كل المنتجات</span> <span>${original.length}</span>`:"<span>اختر المنتجات</span>"):"<span>بدون استثناء</span>";
      const all=d.querySelector("[data-ddall]");if(all)all.checked=k==="pick"?(S.chosen&&!set.size):!set.size;d.querySelectorAll("[data-dd]").forEach(i=>{i.checked=(k==="pick"&&S.chosen&&!set.size)?true:set.has(i.value);});});}
  function renderDD(){const box=$("bp-dd");if(!box)return;const sig=original.map(p=>p.slug).join("|");
    if(box._sig!==sig){const keep={};box.querySelectorAll("[data-ddq]").forEach(q=>{keep[q.dataset.ddq]=q.value;});box.innerHTML=ddHtml("pick")+ddHtml("exc");box._sig=sig;ddSync();}
    ddVis();}
  function ddVis(){const b=$("bp-dd");if(!b)return;b.hidden=false;const pk=b.querySelector('[data-ddk="pick"]');if(pk)pk.hidden=S.mode!=="filter";}
  function ddToggle(k){S.dd=S.dd===k?"":k;host.querySelectorAll(".bpx-dd").forEach(d=>d.classList.toggle("open",d.dataset.ddk===S.dd));}
  function ddRefresh(){ddSync();renderSel();renderSum();renderSteps();renderSheet();}
  function renderSel(){const box=$("bp-selbox");if(!box)return;ddVis();host.querySelectorAll("[data-mode]").forEach(b=>b.classList.toggle("sel",b.dataset.mode===S.mode));
    const cats=categoryList(),tags=tagList(),F=filtered(),T=targets();let h="";
    if(S.mode==="csv"){h+=`<div class="bpx-fl" style="grid-template-columns:1fr"><div class="bpx-sub">ارفع ملف CSV فيه عمود slug: يُحدَّد كل منتج مطابق. وإن حمل الملف أعمدة قيم (price, old, stock, cat, tags, active, title) تظهر لك معاينة قبل/بعد لتطبيقها.</div><div class="bpx-acts"><button type="button" class="bp-btn primary" data-act="import">${ico("upload",18)}اختيار ملف CSV</button><button type="button" class="bp-btn" data-act="export">تصدير CSV بالمنتجات الحالية</button></div>${S.csvMsg?`<div class="bp-warning">${esc(S.csvMsg)}</div>`:""}</div>`;}
    else h+=`<div class="bpx-fl"><label>المنتج / الاسم<span class="bpx-qw">${ico("search",15)}<input id="bp-q" type="search" value="${esc(S.q)}" placeholder="بحث بالاسم أو SKU..."></span></label><label>الفئة<select id="bp-fc"><option value="">كل الفئات</option>${cats.map(c=>`<option value="${esc(c.key)}" ${S.cat===String(c.key)?"selected":""}>${esc(c.label)}</option>`).join("")}</select></label><label>العلامة<select id="bp-ft"><option value="">كل العلامات</option>${tags.map(t=>`<option value="${esc(t)}" ${S.tag===t?"selected":""}>${esc(t)}</option>`).join("")}</select></label><label>حالة المنتج<select id="bp-fs"><option value="">كل المنتجات</option><option value="active" ${S.st==="active"?"selected":""}>نشط</option><option value="off" ${S.st==="off"?"selected":""}>متوقف</option><option value="out" ${S.st==="out"?"selected":""}>نفد المخزون</option></select></label></div>`;
    const chips=[];if(S.q.trim())chips.push(["q","المنتج: "+S.q.trim()]);if(S.cat)chips.push(["cat","الفئة: "+catLabel(S.cat)]);if(S.tag)chips.push(["tag","العلامة: "+S.tag]);if(S.st)chips.push(["st","الحالة: "+ST_LBL[S.st]]);if(S.mode==="filter"&&S.pick.size)chips.push(["pick","المنتجات: "+(S.pick.size-(S.pick.has(NONE)?1:0))]);if(S.exc.size)chips.push(["exc","المستثنى: "+S.exc.size]);
    h+=`<div class="bpx-res">${chips.length&&S.mode!=="csv"?`<button type="button" class="bpx-clr" data-act="clear-filters">${ico("trash",16)}إلغاء الفلاتر</button>`:""}${chips.filter(c=>S.mode!=="csv"||c[0]==="exc").map(c=>`<span class="bpx-chip n">${esc(c[1])}<span data-clr="${c[0]}" role="button" aria-label="إلغاء">${ico("x",14)}</span></span>`).join("")}<span class="bpx-chip bpx-rc">${ico("box",16)}${S.mode==="filter"?(S.chosen?"النتيجة "+T.length+" منتجاً":"لم يُحدَّد أي منتج بعد"):"المحدد "+T.length+" منتجاً"}</span></div>`;
    if(S.mode==="manual")h+=`<div class="bpx-acts"><button type="button" class="bp-btn" data-act="sel-all">تحديد كل المعروض (${F.length})</button><button type="button" class="bp-btn" data-act="sel-none">إلغاء التحديد</button></div><div class="bpx-list">${F.map(p=>`<label class="bpx-li"><input type="checkbox" data-pick="${esc(p.slug)}" ${selected.has(String(p.slug))?"checked":""}><span>${esc(p.title)}</span><small>${esc(p.slug)}</small></label>`).join("")||'<div class="bpx-li">لا توجد منتجات مطابقة</div>'}</div>`;
    const keepQ=document.activeElement&&document.activeElement.id==="bp-q",pos=keepQ?document.activeElement.selectionStart:0;box.innerHTML=h;if(keepQ){const q=$("bp-q");q.focus();q.setSelectionRange(pos,pos);}}
  /* قراءة التعديلات المفعَّلة من الحقول */
  const nv=id=>{const v=$(id)?.value;if(v===""||v==null)return null;const n=Number(String(v).replace(",","."));return Number.isFinite(n)?n:NaN;};
  function readOps(){const on=k=>$("bp-on-"+k)?.checked,o=[];if(!host||!$("bp-on-price"))return o;
    if(on("price"))o.push({k:"price",m:$("bp-pm").value,v:nv("bp-pv"),r50:$("bp-pr50").checked});
    if(on("stock"))o.push({k:"stock",m:$("bp-sm").value,v:nv("bp-sv")});
    if(on("disc"))o.push({k:"disc",m:$("bp-dm").value,v:nv("bp-dv"),r50:$("bp-dr50").checked});
    if(on("ship"))o.push({k:"ship",op:$("bp-sop").value});
    if(on("active"))o.push({k:"active",m:$("bp-am").value});
    if(on("offers")){const over=$("bp-ofover").checked;let nSet=0,nOff=0;const sets={};
      [2,3].forEach(n=>{const m0=$("bp-ofe"+n).value;if(m0==="set"){nSet++;const free=$("bp-off"+n).checked,paid=Math.round(nv("bp-ofq"+n)||0),m=$("bp-ofm"+n).value,x={k:"offers",n,act:"set",over,free,paid,q:paid+(free?1:0),m,v:["mul","add","pct"].includes(m)?nv("bp-ofv"+n):null,r50:$("bp-of50"+n).checked};sets[n]=x;o.push(x);}else if(m0==="off"){nOff++;o.push({k:"offers",n,act:"off",over});}});
      if(sets[2]&&sets[3]&&!(sets[3].q>sets[2].q))sets[3].err="كمية العرض الثالث يجب أن تفوق كمية العرض الثاني";
      if(!nSet&&nOff)o.push({k:"offers",n:1,act:"off",over,auto:true});}
    if(on("cat"))o.push({k:"cat",v:$("bp-cv").value});
    if(on("tag"))o.push({k:"tag",m:$("bp-tm").value,v:$("bp-tv").value});
    if(on("med"))o.push({k:"med",m:$("bp-mm").value});return o;}
  function opError(o){const bad=v=>v===null||Number.isNaN(v);if(o.err)return o.err;
    if(o.k==="price"){if(bad(o.v))return "أدخل قيمة صالحة لتعديل السعر";if(o.m==="pct"&&o.v<=-100)return "نسبة تخفيض السعر يجب أن تكون أكبر من -100%";if(o.m==="set"&&o.v<0)return "السعر الثابت لا يقل عن صفر";}
    if(o.k==="stock"){if(bad(o.v)||o.v<0||(o.m!=="set"&&o.v===0))return "أدخل كمية صالحة للمخزون";}
    if(o.k==="disc"&&(o.m==="pct"||o.m==="amt")){if(bad(o.v)||o.v<=0||(o.m==="pct"&&o.v>=100))return o.m==="pct"?"نسبة الخصم بين 1 و99":"أدخل مبلغ الخصم (أكبر من صفر)";}
    if(o.k==="ship"){const d=sharedDelta(o.op);if(typeof d==="string")return d;}
    if(o.k==="offers"&&o.act==="set"){if(!(o.q>=2&&o.q<=20))return "عدد العلب بين 1 و19";if(o.m==="mul"&&!(o.v!==null&&o.v>0))return "أدخل رقماً أكبر من صفر للعرض";if(o.m==="pct"&&!(o.v!==null&&o.v>=0&&o.v<100))return "نسبة خصم العرض بين 0 و99";if(o.m==="add"&&!(o.v!==null&&o.v>=0))return "أدخل المبلغ الثابت للعرض (صفر أو أكثر)";}
    if(o.k==="cat"&&!o.v)return "اختر التصنيف";if(o.k==="tag"&&!o.v)return "اختر وسماً";return "";}
  function opChip(o){const sg=v=>(v>0?"+":"")+v;
    if(o.k==="price")return o.m==="pct"?[sg(o.v)+"% على السعر",o.v<0?"r":""]:o.m==="amt"?[sg(o.v)+" دج على السعر",o.v<0?"r":""]:["السعر = "+nf(o.v)+" دج",""];
    if(o.k==="stock")return [{set:"المخزون = "+o.v,add:"المخزون +"+o.v,sub:"المخزون −"+o.v}[o.m],""];
    if(o.k==="disc")return [{pct:"خصم "+o.v+"%",amt:"خصم "+nf(o.v)+" دج",remove:"إلغاء الخصم",clear:"مسح السعر القديم"}[o.m],"r"];
    if(o.k==="ship"){const op=sharedOps().find(x=>x.v===o.op);return [op?op.l:"الشحن",""];}
    if(o.k==="active")return [o.m==="on"?"تفعيل المنتجات":"إيقاف المنتجات",o.m==="on"?"":"r"];
    if(o.k==="offers")return o.auto?["إلغاء العرض الأول تلقائياً","r"]:o.act==="off"?["تعطيل العرض "+OFN[o.n],"r"]:["تفعيل العرض "+OFN[o.n],""];
    if(o.k==="cat")return ["نقل إلى: "+catLabel(o.v),""];if(o.k==="tag")return [(o.m==="add"?"إضافة وسم: ":"إزالة وسم: ")+o.v,""];
    if(o.k==="med")return [o.m==="off"?"إخفاء الملاحظة الطبية":"إظهار الملاحظة الطبية",""];return ["",""];}
  /* تطبيق التعديلات على منتج واحد (بالتسلسل: السعر ثم الخصم على السعر الجديد…) */
  function applyOps(p,ops){const n={...p},skip=[];const rnd=(x,r)=>r?Math.round(x/50)*50:Math.round(x);
    for(const o of ops){
      if(o.k==="price"){const b=Number(n.price)||0,x=o.m==="pct"?b*(1+o.v/100):o.m==="amt"?b+o.v:o.v;n.price=rnd(Math.max(0,x),o.r50);}
      else if(o.k==="disc"){const b=Number(n.price)||0;
        if(o.m==="pct"||o.m==="amt"){const x=rnd(o.m==="pct"?b*(1-o.v/100):b-o.v,o.r50);if(!(x>=0&&x<b)){skip.push("الخصم لا يخفض السعر");continue;}n.old=Number(n.old)>b?Number(n.old):b;n.price=x;}
        else if(o.m==="remove"){if(Number(n.old)>b)n.price=Number(n.old);n.old=null;}else n.old=null;}
      else if(o.k==="stock"){const has=n.stock!==null&&n.stock!==undefined&&n.stock!=="",b=Number(n.stock)||0;if(o.m==="set")n.stock=o.v;else if(!has){skip.push("المخزون غير مفعّل لهذا المنتج");continue;}else n.stock=o.m==="add"?b+o.v:Math.max(0,b-o.v);}
      else if(o.k==="offers"){const r=offersDelta(n,o);if(r.skip){skip.push(r.skip);continue;}if(!r.same){n.offers=r.offers;n.offersOff=r.offersOff;if(r.offersOff==null)delete n.offersOff;}}
      else if(o.k==="ship"){const d=sharedDelta(o.op);if(typeof d!=="string")for(const f of Object.keys(d)){if(d[f]===null)delete n[f];else n[f]=d[f];}}
      else if(o.k==="active")n.active=o.m==="on";
      else if(o.k==="cat")n.cat=o.v;
      else if(o.k==="tag"){const list=Array.isArray(n.tags)?n.tags.slice():[];n.tags=o.m==="add"?[...new Set([...list,o.v])]:list.filter(x=>x!==o.v);}
      else if(o.k==="med"){if(o.m==="off")n.medNoteOff=true;else delete n.medNoteOff;}
    }return {n,skip};}
  const same=(a,b)=>JSON.stringify(a===undefined?null:a)===JSON.stringify(b===undefined?null:b);
  function buildReview(){const ops=readOps(),errs=ops.map(opError).filter(Boolean),rows=[];
    if(!errs.length)for(const p0 of targets()){const slug=String(p0.slug),cur=currentProduct(slug),{n,skip}=applyOps(cur,ops),delta={};
      FIELDS.forEach(f=>{if(!same(n[f],cur[f]))delta[f]=n[f]===undefined?null:n[f];});SHARED.forEach(f=>{if(!same(n[f],cur[f]))delta[f]=n[f]===undefined?null:n[f];});
      const base=getBase(slug),merged={...(changes.get(slug)||{}),...delta};[...FIELDS,...SHARED].forEach(f=>{if(Object.prototype.hasOwnProperty.call(merged,f)&&same(merged[f],base[f]))delete merged[f];});
      const probe={...base};FIELDS.forEach(f=>{if(Object.prototype.hasOwnProperty.call(merged,f))probe[f]=merged[f];});const err=Object.keys(delta).length?validate(probe):"";
      rows.push({slug,p:cur,n,delta,merged,err,skip,none:!Object.keys(delta).length});}
    return {ops,errs,rows};}
  const exCount=R=>R.rows.filter(r=>!r.none&&!r.err&&!S.excl.has(r.slug)).length;
  function renderSum(){const box=$("bp-sum");if(!box)return;const T=targets().length,ops=readOps(),errs=ops.map(opError).filter(Boolean);
    const chips=ops.map(o=>{const c=opChip(o),ik={price:"tag",disc:"pct",stock:"box",ship:"truck",active:"power",offers:"gift",cat:"folder",tag:"tag",med:"info"}[o.k];return `<span class="bpx-chip ${c[1]}">${ik?ico(ik,14):""}${esc(c[0])}</span>`;}).join("")||'<span class="bpx-sub">لم تُحدَّد تعديلات بعد.</span>';
    const can=T&&ops.length?"":"disabled",rv=!!(T&&ops.length&&!errs.length)&&S.rev===sigNow(),ap=can||!rv?"disabled":"",hint=!T?"اختر المنتجات أولاً (الخطوة 1): لا يُنفَّذ أي تعديل قبل ذلك.":!ops.length?"اختر تعديلاً واحداً على الأقل (الخطوة 2).":errs.length?"":rv?"تمت المراجعة: يمكنك الآن التطبيق.":"اضغط «معاينة التغييرات» وراجعها أولاً ثم اعتمدها ليُفعَّل زر التطبيق.";
    box.innerHTML=`<div class="bpx-rv"><div class="bpx-pvc"><button type="button" class="bp-btn" data-act="review" ${can}>${ico("eye",18)}معاينة التغييرات</button></div><div class="bpx-sum"><div class="bpx-sm1"><small>${ico("pen",16)}<span>التعديلات التي ستُطبَّق</span></small><div class="bpx-res bpx-rs2">${chips}</div></div><div class="bpx-sm2"><small>${ico("box",16)}<span>المنتجات المستهدفة</span></small><span class="bpx-nb"><span class="bpx-big">${T}</span> <span class="bpx-bu">منتجاً</span></span></div></div></div>${errs.length?`<div class="bp-warning">${esc(errs[0])}</div>`:""}
      ${hint?`<p class="bpx-sub bpx-hint${rv?" ok":""}">${hint}</p>`:""}<button type="button" class="bp-btn primary bpx-go" data-act="apply" ${ap}>${ico("pen",18)}تطبيق التعديلات على ${T} منتجاً</button>`;
    const n1=$("bp-n1");if(n1)n1.textContent="تُطبَّق التعديلات على المنتجات المحددة فقط ("+T+" منتجاً).";}
  function dfLine(label,a,b,pct){return `<div class="bpx-df"><span>${label}:</span><s>${esc(a)}</s><span>←</span><b>${esc(b)}</b>${pct}</div>`;}
  function reviewLines(r){const o=r.p,n=r.n,L=[];
    if(!same(o.price,n.price)){const d=Number(o.price)>0?Math.round((Number(n.price)-Number(o.price))/Number(o.price)*1000)/10:0;L.push(dfLine("السعر",nf(o.price)+" دج",nf(n.price)+" دج",d?`<em class="${d<0?"d":""}">${d>0?"+":""}${d}%</em>`:""));}
    if(!same(o.old,n.old))L.push(dfLine("السعر القديم",o.old==null?"—":nf(o.old)+" دج",n.old==null?"—":nf(n.old)+" دج",""));
    if(!same(o.stock,n.stock))L.push(dfLine("المخزون",o.stock==null?"—":o.stock,n.stock==null?"—":n.stock,""));
    if((o.active!==false)!==(n.active!==false))L.push(dfLine("الحالة",o.active!==false?"نشط":"متوقف",n.active!==false?"نشط":"متوقف",""));
    if(!same(o.cat,n.cat))L.push(dfLine("التصنيف",catLabel(o.cat)||"—",catLabel(n.cat)||"—",""));
    if(!same(o.tags,n.tags))L.push(dfLine("الوسوم",display("tags",o.tags)||"—",display("tags",n.tags)||"—",""));
    const so=sharedText(applyShared({...o}),true),sn=sharedText(applyShared({...n}),true);if(so!==sn)L.push(dfLine("الشحن",so||"—",sn||"—",""));
    const oa=offerRows(applyShared({...o})),ob=offerRows(applyShared({...n}));if(JSON.stringify(oa)!==JSON.stringify(ob))L.push(`<div class="bpx-df bpx-ofd"><span>العروض:</span>${ofBox("قبل",oa)}${ofBox("بعد",ob)}</div>`);
    return L.join("");}
  function openReview(title,approve){const R=buildReview();if(R.errs.length)return toast(R.errs[0]);if(!targets().length)return toast("حدد منتجاً واحداً على الأقل");if(!R.ops.length)return toast("اختر تعديلاً واحداً على الأقل");
    closeReview();const eff=R.rows.filter(r=>!r.none),none=R.rows.length-eff.length,errc=eff.filter(r=>r.err).length,noneWhy=[...new Set(R.rows.filter(r=>r.none).flatMap(r=>r.skip))];if(!eff.length)return toast("لا تغيير: المنتجات المحددة على هذه القيم أصلاً أو لا ينطبق عليها التعديل");
    const modal=document.createElement("div");modal.className="bp-overlay";modal.dataset.review="1";
    const smp=eff.find(r=>!r.err);S.excl.clear();const list=(smp?[smp]:[]).map(r=>r.err?`<div class="bpx-r e"><div class="bpx-rt"><b>${esc(r.p.title)}</b><small>${esc(r.slug)}</small></div><div class="bpx-rd"><span class="bp-warning">مستبعد تلقائياً: ${esc(r.err)}</span></div></div>`:`<div class="bpx-r"><div class="bpx-rt"><b>${esc(r.p.title)}</b><small>${esc(r.slug)}</small></div><div class="bpx-rd">${reviewLines(r)}${r.skip.length?`<span class="bp-warning">${esc([...new Set(r.skip)].join("، "))}</span>`:""}</div></div>`).join("");
    modal.innerHTML=`<section class="bp-modal" role="dialog" aria-modal="true"><h3>${esc(title)}</h3><p class="bpx-sub" id="bp-rvs"></p><div class="bpx-res" style="margin:.5rem 0">${R.ops.map(o=>{const c=opChip(o),ik={price:"tag",disc:"pct",stock:"box",ship:"truck",active:"power",offers:"gift",cat:"folder",tag:"tag",med:"info"}[o.k];return `<span class="bpx-chip ${c[1]}">${ik?ico(ik,14):""}${esc(c[0])}</span>`;}).join("")}</div>
      ${none?`<div class="bp-warning">${none} منتج لن يتغيّر (على هذه القيم أصلاً أو لا ينطبق عليه)${noneWhy.length?": "+esc(noneWhy.join("، ")):""}.${noneWhy.some(x=>/معدَّل فردياً/.test(x))?" لتشملها فعّل «استبدال حتى العروض المعدَّلة فردياً» في تعديل العروض.":""}</div>`:""}${errc?`<div class="bp-warning">${errc} منتج استُبعد لأن نتيجته غير صالحة.</div>`:""}
      <p class="bpx-sub">المعاينة لمنتج واحد فقط كمثال، ويُطبَّق التعديل نفسه على بقية المنتجات. لن يُطبَّق شيء قبل ضغط «تأكيد وتنفيذ».</p><div class="bpx-rl" id="bp-rl">${list||'<div class="bpx-sub">لا توجد تغييرات للتنفيذ.</div>'}</div>
      <div class="bpx-acts" style="margin-top:.8rem"><button type="button" class="bp-btn primary bpx-go" data-act="${approve?"approve-review":"execute"}" data-m="${approve?"a":"x"}" id="bp-ex">${approve?"اعتماد المراجعة":"تأكيد وتنفيذ"}</button><button type="button" class="bp-btn" data-act="close-review">إلغاء</button></div></section>`;
    host.appendChild(modal);updateReviewCount(R);}
  function updateReviewCount(R){R=R||buildReview();const n=exCount(R),b=$("bp-ex"),s=$("bp-rvs");if(s)s.textContent="سيُغيَّر "+n+" منتج"+(S.excl.size?" (مستثنى يدوياً: "+S.excl.size+")":"")+".";if(b){b.disabled=!n;b.textContent=(b.dataset.m==="a"?"اعتماد المراجعة لـ ":"تأكيد وتنفيذ على ")+n+" منتجاً";}}
  function closeReview(){host?.querySelectorAll("[data-review]").forEach(e=>e.remove());}
  const FR=()=>document.documentElement.lang==="fr";
  async function getLogs(){if(S.logs)return S.logs;try{S.logs=typeof Priv!=="undefined"?((await Priv.get("bulklog",[]))||[]):[];}catch(e){S.logs=[];}if(!Array.isArray(S.logs))S.logs=[];return S.logs;}
  function whoAmI(){try{const me=window.AdminRoles&&AdminRoles.state&&AdminRoles.state.me;return me&&!me.owner&&me.email?me.email:"المالك";}catch(e){return "المالك";}}
  async function addLog(entry){const L=await getLogs();L.unshift(entry);S.logs=L.slice(0,100);try{if(typeof Priv!=="undefined")await Priv.set("bulklog",S.logs);}catch(e){}}
  async function renderLog(){const box=$("bp-log");if(!box)return;const L=await getLogs();box.innerHTML=L.length?L.map(e=>`<div class="bpx-lr"><span>${esc(new Date(e.ts).toLocaleString(FR()?"fr-FR":"ar-DZ",{dateStyle:"medium",timeStyle:"short"}))} · ${esc(FR()&&typeof AdminI18n!=="undefined"?AdminI18n.t(e.who):e.who)} · ${e.n} منتجاً${e.excl?" (مستثنى "+e.excl+")":""}</span><span class="bpx-res">${(e.chips||[]).map(c=>`<span class="bpx-chip ${c[1]||""}">${esc(c[0])}</span>`).join("")}</span><small style="opacity:.7">${esc((e.names||[]).join(FR()?", ":"، "))}${e.n>(e.names||[]).length?" …":""}</small></div>`).join(""):'<span class="bpx-sub">لا تعديلات جماعية منفَّذة بعد.</span>';}
  function refreshApp(){const a=A();try{a.renderProducts&&a.renderProducts();}catch(e){}try{a.renderStats&&a.renderStats();}catch(e){}try{a.renderFinance&&a.renderFinance();}catch(e){}}
  async function execute(){const R=buildReview();if(R.errs.length)return toast(R.errs[0]);const rows=R.rows.filter(r=>!r.none&&!r.err&&!S.excl.has(r.slug));if(!rows.length)return toast("لا توجد تغييرات للتنفيذ");
    const a=A(),before=copy(a.products||[]),patches=new Map(changes);rows.forEach(r=>patches.set(r.slug,r.merged));const next=buildNext(original,patches);
    for(const [slug] of patches){const p=next.find(x=>String(x.slug)===String(slug));const err=p&&validate(p);if(err){toast(p.title+": "+err);return;}}
    const b=$("bp-ex");if(b)b.disabled=true;a.products=next;const ok=await a.publishDataJs();if(!ok){a.products=before;if(b)b.disabled=false;return;}
    original=copy(a.products);changes.clear();refreshApp();
    await addLog({ts:new Date().toISOString(),who:whoAmI(),n:rows.length,excl:S.excl.size,chips:R.ops.map(opChip),names:rows.slice(0,5).map(r=>r.p.title)});
    S.excl.clear();S.rev="";closeReview();renderAll2();toast("✅ نُفِّذت التعديلات على "+rows.length+" منتجاً");}
  function renderSheet(){const box=$("bp-sheet");if(!box)return;if(!S.sheet){box.innerHTML="";return;}const rows=filtered();
    box.innerHTML=`<div class="bpx-acts" style="margin:.6rem 0"><span class="bp-count">${patchCount()} تغيير غير محفوظ</span><span style="margin-inline-start:auto"></span><button class="bp-btn" data-act="undo" ${changes.size?"":"disabled"}>تراجع</button><button class="bp-btn primary" data-act="save" ${changes.size?"":"disabled"}>حفظ التغييرات</button></div><div class="bp-wrap"><table><thead><tr><th>المنتج (slug ثابت)</th><th>العنوان</th><th>السعر</th><th>السعر القديم</th><th>التصنيف</th><th>الوسوم</th><th>نشط</th><th>المخزون</th></tr></thead><tbody>${rows.map(p=>`<tr data-row="${esc(p.slug)}"><td dir="ltr">${esc(p.slug)}</td>${FIELDS.map(f=>cell(p.slug,f)).join("")}</tr>`).join("")||`<tr><td colspan="8" style="text-align:center">لا توجد منتجات</td></tr>`}</tbody></table></div><datalist id="bp-tags">${tagList().map(t=>`<option value="${esc(t)}">`).join("")}</datalist>`;}
  function renderAll2(){if(!host||!host.dataset.built)build();fillSelects();renderDD();renderSel();renderSum();renderSteps();renderSheet();renderLog();}
  /* قائمة المنتجات قد تُحمَّل بعد تهيئة الصفحة: نزامن النسخة الأصلية مع منتجات اللوحة عند كل رسم ما دامت لا تغييرات معلّقة */
  function syncOrig(){const a=A();if(!a||!Array.isArray(a.products)||changes.size)return;const sig=l=>l.length+":"+l.map(p=>p&&p.slug).join("|");if(sig(a.products)!==sig(original))original=copy(a.products);}
  function render(){host=$("bulk-products-app");if(!host)return;syncOrig();if(!host.dataset.built)build();renderAll2();}
  function clearFilter(k){if(k==="pick"){S.pick.clear();ddSync();return;}if(k==="exc"){S.exc.clear();ddSync();return;}if(k==="q")S.q="";else if(k==="cat")S.cat="";else if(k==="tag")S.tag="";else if(k==="st")S.st="";}
  function bindEvents(){
    host.oninput=e=>{const t=e.target;if(t.matches("[data-ddq]")){const q=t.value.trim().toLowerCase();t.closest(".bpx-ddp").querySelectorAll(".bpx-ddi[data-t]").forEach(l=>{l.hidden=!!q&&!l.dataset.t.includes(q);});return;}if(t.id==="bp-q"){S.q=t.value;if(t.value.trim())S.chosen=true;renderSel();renderSum();renderSteps();renderSheet();return;}if(t.matches("[data-edit]")){record(t);return;}
      if(/^bp-of[vq]/.test(t.id))updateOfferInputs();if(t.closest(".bpx-ops")){renderSum();renderSteps();}};
    host.onchange=e=>{const t=e.target;if(t.matches("[data-dd]")){S.chosen=true;const k=t.dataset.dd,set=ddSet(k);if(k==="pick"){if(!set.size&&!t.checked)original.forEach(p=>set.add(String(p.slug)));set.delete(NONE);t.checked?set.add(t.value):set.delete(t.value);if(!t.checked&&!set.size)set.add(NONE);else if(set.size>=original.length&&original.every(p=>set.has(String(p.slug))))set.clear();}else t.checked?set.add(t.value):set.delete(t.value);ddRefresh();return;}if(t.matches("[data-ddall]")){if(t.dataset.ddall==="pick")S.chosen=true;const k=t.dataset.ddall,set=ddSet(k);set.clear();if(k==="pick"&&!t.checked)set.add(NONE);ddRefresh();return;}
      if(t.id==="bp-fc"||t.id==="bp-ft"||t.id==="bp-fs"){S.chosen=true;S.cat=$("bp-fc").value;S.tag=$("bp-ft").value;S.st=$("bp-fs").value;renderSel();renderSum();renderSteps();renderSheet();return;}
      if(t.matches("[data-pick]")){t.checked?selected.add(t.dataset.pick):selected.delete(t.dataset.pick);renderSel();renderSum();renderSteps();return;}
      if(t.matches("[data-ex]")){t.checked?S.excl.delete(t.dataset.ex):S.excl.add(t.dataset.ex);t.closest(".bpx-r")?.classList.toggle("x",!t.checked);updateReviewCount();return;}
      if(t.matches("[data-on]")){t.closest(".bpx-op").classList.toggle("on",t.checked);renderSum();renderSteps();return;}
      if(t.matches("[data-edit]")){record(t);return;}
      if(t.id==="bp-pm")$("bp-pu").textContent=t.value==="pct"?"%":"دج";if(t.id==="bp-dm"){$("bp-du").textContent=t.value==="pct"?"%":"دج";$("bp-dv").hidden=$("bp-du").hidden=!/^(pct|amt)$/.test(t.value);}
      if(t.id==="bp-sop")updateSharedInputs();if(/^bp-of/.test(t.id))updateOfferInputs();if(t.id==="bp-file"){importFile(t.files?.[0]);return;}
      if(t.closest(".bpx-ops")){renderSum();renderSteps();}};
    host.onclick=e=>{const dt=e.target.closest("[data-ddt]");if(dt){ddToggle(dt.dataset.ddt);return;}const m=e.target.closest("[data-mode]");if(m){S.mode=m.dataset.mode;S.csvMsg="";renderSel();renderSum();renderSteps();return;}
      const c=e.target.closest("[data-clr]");if(c){clearFilter(c.dataset.clr);renderSel();renderSum();renderSteps();renderSheet();return;}
      const g=e.target.closest("[data-go]");if(g){$(g.dataset.go)?.scrollIntoView({behavior:"smooth",block:"start"});return;}
      const b=e.target.closest("[data-act]");if(!b)return;switch(b.dataset.act){case"clear-filters":S.q=S.cat=S.tag=S.st="";S.pick.clear();S.exc.clear();S.chosen=false;ddSync();renderSel();renderSum();renderSteps();renderSheet();break;
        case"sel-all":filtered().forEach(p=>selected.add(String(p.slug)));renderSel();renderSum();renderSteps();break;case"sel-none":selected.clear();renderSel();renderSum();renderSteps();break;
        case"review":openReview("معاينة التغييرات",true);break;case"approve-review":S.rev=sigNow();closeReview();renderSum();toast("تمت مراجعة التغييرات: يمكنك الآن التطبيق");break;case"apply":if(S.rev!==sigNow()){toast("راجع التغييرات أولاً");openReview("معاينة التغييرات",true);break;}openReview("تأكيد التنفيذ");break;case"execute":execute();break;case"close-review":closeReview();break;
        case"undo":undo();break;case"save":save();break;case"export":exportCsv();break;case"import":$("bp-file")?.click();break;case"confirm-preview":applyPreview();break;case"cancel-preview":closePreview();break;}};
    $("bp-sheet-d").ontoggle=e=>{S.sheet=e.target.open;renderSheet();};
  }

  function record(input){const slug=input.dataset.slug,field=input.dataset.edit;if(!FIELDS.includes(field))return;let v;
    if(field==="active")v=!!input.checked;else if(field==="tags")v=parseTags(input.value);else if(["price","old","stock"].includes(field)){v=input.value===""&&(field==="old"||field==="stock")?null:input.value===""?"":Number(input.value);if(v!==null&&v!==""&&!Number.isFinite(v))v=input.value;}else v=input.value;
    const base=getBase(slug);if(!base)return;const p={...(changes.get(slug)||{})};if(JSON.stringify(v)===JSON.stringify(base[field]))delete p[field];else p[field]=v;if(Object.keys(p).length)changes.set(slug,p);else changes.delete(slug);
    input.closest("td")?.classList.toggle("bp-changed",Object.prototype.hasOwnProperty.call(p,field));const count=document.querySelector("#bulk-products-app .bp-count");if(count)count.textContent=patchCount()+" تغيير غير محفوظ";const saveBtn=document.querySelector('#bulk-products-app [data-act="save"]'),undoBtn=document.querySelector('#bulk-products-app [data-act="undo"]');if(saveBtn)saveBtn.disabled=!changes.size;if(undoBtn)undoBtn.disabled=!changes.size;
  }
  function companyOps(){const a=A();try{const all=a.allDeliveryCompanies(),en=a.enabledCompanyKeys();return en.filter(k=>all[k]&&all[k].feesRequest).map(k=>({v:"ship-co:"+k,l:"التوصيل: تعريفة شركة "+all[k].name}));}catch(e){return [];}}
  function sharedOps(){return [{v:"ship-default",l:"التوصيل: يتبع تسعير المتجر الافتراضي"},{v:"ship-zones",l:"التوصيل: أسعار المناطق (رسوم الولايات)"},...companyOps(),{v:"ship-free",l:"التوصيل: سعر حر ثابت للمنتج"},{v:"adj-follow",l:"المبلغ المنقوص من التوصيل: يتبع إعداد الشركة"},{v:"adj-none",l:"المبلغ المنقوص من التوصيل: بلا نقص"},{v:"adj-custom",l:"المبلغ المنقوص من التوصيل: مبلغ محدَّد"},{v:"freeship-on",l:"الشحن المجاني: تفعيل"},{v:"freeship-off",l:"الشحن المجاني: إلغاء"},{v:"mednote-off",l:"الملاحظة الطبية: إخفاء"},{v:"mednote-on",l:"الملاحظة الطبية: إظهار"}];}
  function updateSharedInputs(){const op=$("bp-sop")?.value||"";const fr=op==="ship-free",ad=op==="adj-custom";if($("bp-sh-home"))$("bp-sh-home").hidden=!fr;if($("bp-sh-stop"))$("bp-sh-stop").hidden=!fr;if($("bp-sh-adj"))$("bp-sh-adj").hidden=!ad;}
  function offersText(p){const L=A()?.mergeOffersOff?A().mergeOffersOff(p.offers,p.offersOff):(p.offers||[]);if(!Array.isArray(L)||!L.length)return "";return "عروض: "+L.map(o=>(Number(o.qty)||1)+"×"+Math.round(Number(o.price)||0)+(o.free?"+1":"")+(o.off?"⊘":"")+(o.man?"✎":"")).join(" | ");}
  function updateOfferInputs(){[2,3].forEach(n=>{const set=($("bp-ofe"+n)?.value||"set")==="set",m=$("bp-ofm"+n)?.value||"mul",box=$("bp-ofset"+n);if(box)box.hidden=!set;const v=$("bp-ofv"+n);
    if(v){const need=set&&(m==="mul"||m==="add"||m==="pct"),lbl=$("bp-ofvl"+n);if(lbl)lbl.hidden=!need;v.hidden=!need;v.placeholder=m==="pct"?"نسبة الخصم %":m==="mul"?"الرقم (مثال 2)":"المبلغ (دج)";if(v.dataset.m!==m){v.dataset.m=m;v.value=m==="mul"?String(n):m==="pct"?"10":m==="add"?"500":"";}}
    const how=$("bp-ofhow"+n);if(!how)return;if(!set){how.textContent="";return;}const t0=targets()[0]||original[0],pp=t0?Number(t0.price)||0:0,price=pp>0?Math.round(pp):1000,fr=$("bp-off"+n)?.checked,paid=Math.max(1,Math.round(Number($("bp-ofq"+n)?.value)||2)),q=paid+(fr?1:0),val=Number($("bp-ofv"+n)?.value)||0;
    const t={mul:"الحساب: سعر العرض = سعر علبة واحدة × الرقم المدخل.",add:"الحساب: سعر العرض = سعر علبة واحدة + المبلغ الثابت المدخل.",one:"الحساب: سعر العرض = سعر علبة واحدة نفسه (الكمية الإضافية بلا مقابل).",pct:"الحساب: سعر العرض = (سعر علبة واحدة × عدد العلب المدفوعة) بعد خصم النسبة المدخلة.",x:"الحساب: سعر العرض = سعر علبة واحدة × عدد العلب المدفوعة."}[m];
    const np=A()?.offerRulePrice?A().offerRulePrice({m,paid,v:val,r50:$("bp-of50"+n)?.checked?1:0},price):0;
    how.innerHTML="";const l1=document.createElement("div");l1.textContent=t;how.appendChild(l1);if(fr){const l2=document.createElement("div");l2.textContent="العلبة المجانية: الزبون يستلم علبة إضافية دون زيادة في السعر.";how.appendChild(l2);}
    const l3=document.createElement("div");l3.textContent="مثال: سعر العلبة "+price+" دج ← "+q+" علبة = "+np+" دج";how.appendChild(l3);});}
  /* العروض جماعياً: العرض رقم n (بترتيب الكمية في بطاقة المنتج). التعديل الفردي (man) يعلو: لا يُمسّ إلا بخيار الاستبدال */
  function offersDelta(p,o){const a=A(),L0=a.mergeOffersOff?a.mergeOffersOff(p.offers,p.offersOff):(p.offers||[]).slice(),L=L0.map(x=>({...x})),i=o.n-1,price=Number(p.price)||0;
    if(p.type==="variable"||p.type==="grouped")return {skip:"منتج متنوّع/مجمّع"};if(!(price>0))return {skip:"بلا سعر"};
    let t=L[i];
    if(o.auto&&L.slice(1).some(x=>!x.off))return {same:true};
    if(o.act==="on"||o.act==="off"){if(!t)return o.act==="off"?{same:true}:{skip:"ليس له عرض رقم "+o.n};if(t.man&&!o.over)return {skip:"عرضه معدَّل فردياً"};const want=o.act==="off";if(!!t.off===want)return {same:true};if(want)t.off=1;else delete t.off;delete t.man;}
    else{if(t&&t.man&&!o.over)return {skip:"عرضه معدَّل فردياً"};const re=i>0&&L[0]&&L[0].off&&!(L[0].man&&!o.over);if(re)delete L[0].off;const paid=Math.max(1,o.q-(o.free?1:0)),rule={m:o.m,paid},rv=Number(o.v);if(o.m==="mul"||o.m==="add"||o.m==="pct")rule.v=rv;if(o.r50)rule.r50=1;const np=a.offerRulePrice(rule,price);if(!(np>0))return {skip:"سعر غير صالح"};
      const nt={...(t||{}),qty:o.q,price:np,rule};delete nt.off;if(o.free)nt.free=1;else delete nt.free;delete nt.man;if(!re&&t&&!t.off&&t.qty===nt.qty&&t.price===nt.price&&!!t.free===!!nt.free&&JSON.stringify(t.rule||null)===JSON.stringify(rule))return {same:true};if(t)L[i]=nt;else L.push(nt);}
    const offers=[],off=[];L.forEach((x,k)=>{const y={...x};if(x.off){delete y.off;y.at=k;off.push(y);}else offers.push(y);});return {offers,offersOff:off.length?off:null};}
  function sharedText(p,noOff){const a=A(),nm=k=>{try{return a.allDeliveryCompanies()[k]?.name||k;}catch(e){return k;}};const tr=x=>typeof AdminI18n!=="undefined"&&document.documentElement.lang==="fr"?AdminI18n.t(x):x;const parts=[];const c=p.shipCo;parts.push(tr("توصيل: "+(!c?"افتراضي":c==="zones"?"المناطق":c==="free"?"حر":nm(c)))+(c==="free"?" "+(p.shipFreeHome??"—")+"/"+(p.shipFreeStop??"—"):""));if(p.shipAdj!=null&&p.shipAdj!=="")parts.push(tr("منقوص: ")+p.shipAdj);if(p.freeShip)parts.push(tr("شحن مجاني"));if(p.medNoteOff)parts.push(tr("بلا ملاحظة طبية"));const ot=noOff?"":offersText(p);if(ot)parts.push(tr(ot));return parts.join(" · ");}
  function offerRows(p){const L=A()?.mergeOffersOff?A().mergeOffersOff(p.offers,p.offersOff):(p.offers||[]);if(!Array.isArray(L))return [];return L.map(o=>{const q=Number(o.qty)||1,fr=Number(o.free)||0;let paid=Math.max(1,q-fr);const bp=Number(p.price)||0,rt=bp>0?(Number(o.price)||0)/bp:0;if(rt>=1&&Math.abs(rt-Math.round(rt))<.05)paid=Math.round(rt);return {l:fr?(fr+"+"+paid+" هدية"):String(q),f:"",pr:nf(Math.round(Number(o.price)||0))+" دج",off:!!o.off};});}
  function ofBox(lbl,rows){return `<div class="bpx-ofc"><small>${lbl}</small>${rows.length?rows.map(r=>`<div class="bpx-ofr${r.off?" off":""}"><span>${esc(r.l)}</span>${r.f?`<i>${esc(r.f)}</i>`:""}<b>${esc(r.pr)}</b>${r.off?"<em>معطّل</em>":""}</div>`).join(""):"<div class=\"bpx-ofr\"><span>—</span></div>"}</div>`;}
  function sharedDelta(op){const num=id=>{const v=$(id)?.value;return v===""||v==null?null:Number(v);};
    if(op==="ship-default")return {shipCo:null,shipFreeHome:null,shipFreeStop:null};if(op==="ship-zones")return {shipCo:"zones",shipFreeHome:null,shipFreeStop:null};if(op.startsWith("ship-co:"))return {shipCo:op.slice(8),shipFreeHome:null,shipFreeStop:null};
    if(op==="ship-free"){const h=num("bp-sh-home"),s=num("bp-sh-stop");if(h===null&&s===null)return "أدخل مبلغاً واحداً على الأقل (منزل أو مكتب)";if((h!==null&&!(h>=0))||(s!==null&&!(s>=0)))return "المبلغ يجب أن يكون رقماً لا يقل عن صفر";return {shipCo:"free",shipFreeHome:h,shipFreeStop:s};}
    if(op==="adj-follow")return {shipAdj:null};if(op==="adj-none")return {shipAdj:0};if(op==="adj-custom"){const n=num("bp-sh-adj");if(n===null||!(n>0))return "أدخل المبلغ المنقوص (أكبر من صفر)";return {shipAdj:Math.round(n)};}
    if(op==="freeship-on")return {freeShip:true};if(op==="freeship-off")return {freeShip:null};if(op==="mednote-off")return {medNoteOff:true};if(op==="mednote-on")return {medNoteOff:null};return "إجراء غير معروف";}
  function validate(p){if(!String(p.title||"").trim())return "العنوان مطلوب";if(p.price===null||p.price===undefined||p.price==="")return "السعر يجب أن يكون رقماً لا يقل عن صفر";const price=Number(p.price);if(!Number.isFinite(price)||price<0)return "السعر يجب أن يكون رقماً لا يقل عن صفر";if(p.old!==null&&p.old!==undefined&&p.old!==""&&(!Number.isFinite(Number(p.old))||Number(p.old)<=price))return "السعر القديم يجب أن يكون أكبر من السعر الحالي أو فارغاً";if(p.stock!==null&&p.stock!==undefined&&p.stock!==""&&(!Number.isFinite(Number(p.stock))||Number(p.stock)<0))return "المخزون يجب أن يكون رقماً موجباً أو فارغاً";return "";}
  function buildNext(base,patches){const next=copy(base),bySlug=new Map(next.map(p=>[String(p.slug),p]));for(const [slug,patch] of patches){const p=bySlug.get(String(slug));if(p){FIELDS.forEach(f=>{if(Object.prototype.hasOwnProperty.call(patch,f))p[f]=copy(patch[f]);});SHARED.forEach(f=>{if(Object.prototype.hasOwnProperty.call(patch,f)){if(patch[f]===null)delete p[f];else p[f]=copy(patch[f]);}});}}return next;}
  function applyShared(o){SHARED.forEach(f=>{if(o[f]===null)delete o[f];});return o;}
  function currentProduct(slug){const p=getBase(slug);return p?applyShared({...p,...copy(changes.get(slug)||{})}):null;}
  function showPreview(data){preview=data;const modal=document.createElement("div");modal.className="bp-overlay";modal.dataset.preview="1";const rows=(data.products||[]).slice(0,10).map(p=>{const old=currentProduct(p.slug),next=applyShared({...p,...copy(data.patches.get(String(p.slug))||{})});return `<tr><td>${esc(p.title)}</td><td>${esc(old.price)} / ${esc(old.old??"")} / ${esc(old.cat||"")} / ${esc(display("tags",old.tags))} / ${old.active!==false?"نعم":"لا"} / ${esc(old.stock??"")}</td><td>${esc(next.price)} / ${esc(next.old??"")} / ${esc(next.cat||"")} / ${esc(display("tags",next.tags))} / ${next.active!==false?"نعم":"لا"} / ${esc(next.stock??"")}</td><td>${esc(sharedText(old))} ← ${esc(sharedText(next))}</td></tr>`;}).join("");
    modal.innerHTML=`<section class="bp-modal" role="dialog" aria-modal="true"><h3>${esc(data.label)} — معاينة قبل/بعد</h3><p>سيُطبّق التغيير على ${data.patches.size} منتج. تعرض المعاينة أول ${Math.min(10,data.products.length)} منتجات.</p>${data.warnings?.length?`<div class="bp-warning">${data.warnings.map(esc).join("<br>")}</div>`:""}<div class="bp-wrap"><table><thead><tr><th>المنتج</th><th>قبل: السعر / القديم / التصنيف / الوسوم / التفعيل / المخزون</th><th>بعد: السعر / القديم / التصنيف / الوسوم / التفعيل / المخزون</th><th>الإعدادات المشتركة والعروض: قبل ← بعد</th></tr></thead><tbody>${rows||"<tr><td colspan='3'>لا توجد تغييرات صالحة للمعاينة</td></tr>"}</tbody></table></div><p><button class="bp-btn primary" data-act="confirm-preview" ${data.patches.size?"":"disabled"}>تأكيد التغييرات</button> <button class="bp-btn" data-act="cancel-preview">إلغاء</button></p></section>`;host.appendChild(modal);
  }
  function closePreview(){host?.querySelector("[data-preview]")?.remove();preview=null;}
  function applyPreview(){if(!preview)return;changes=preview.patches;closePreview();render();}
  function undo(){changes.clear();renderAll2();}
  function csvCell(v){return '"'+String(v==null?"":v).replace(/"/g,'""')+'"';}
  function exportCsv(){const head=["slug","title","price","old","cat","tags","active","stock"],lines=[head,...original.map(p=>{const v=currentProduct(p.slug);return [p.slug,v.title,v.price,v.old??"",v.cat||"",(v.tags||[]).join("|"),v.active===false?"false":"true",v.stock??""];})];const blob=new Blob(["\uFEFF"+lines.map(r=>r.map(csvCell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="products-bulk.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);}
  function parseCsv(text){const out=[];let row=[],cell="",quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"')quoted=false;else cell+=c;}else if(c==='"')quoted=true;else if(c===","){row.push(cell);cell="";}else if(c==="\n"){row.push(cell.replace(/\r$/,""));out.push(row);row=[];cell="";}else cell+=c;}if(cell!==""||row.length){row.push(cell.replace(/\r$/,""));out.push(row);}return out.filter(r=>r.some(x=>x!==""));}
  async function importFile(file){if(!file)return;let matrix;try{matrix=parseCsv(await file.text());}catch(e){return toast("تعذّرت قراءة CSV");}if(matrix.length<2)return toast("الملف فارغ");const head=matrix.shift().map(x=>x.replace(/^\uFEFF/,"").trim().toLowerCase()),idx=Object.fromEntries(head.map((x,i)=>[x,i]));if(idx.slug==null)return toast("يجب وجود عمود slug");
    const found=[],missing=[];matrix.forEach(c=>{const sl=String(c[idx.slug]||"").trim();if(!sl)return;if(getBase(sl))found.push(sl);else missing.push(sl);});
    selected.clear();found.forEach(s=>selected.add(s));S.mode="csv";S.csvMsg="حُدِّد "+found.length+" منتجاً من الملف"+(missing.length?" — "+missing.length+" غير موجود: "+missing.slice(0,5).join("، "):"");if($("bp-file"))$("bp-file").value="";renderSel();renderSum();renderSteps();
    if(!FIELDS.some(f=>idx[f]!=null))return;
    const patches=new Map(changes),valid=[],warnings=[];
    for(let n=0;n<matrix.length;n++){const cells=matrix[n],slug=String(cells[idx.slug]||"").trim(),p=getBase(slug);if(!p){warnings.push("السطر "+(n+2)+": slug غير موجود — "+slug);continue;}const d={...(patches.get(slug)||{})};
      for(const f of FIELDS){if(idx[f]==null)continue;const raw=String(cells[idx[f]]??"").trim();if(f==="title")d.title=raw;else if(f==="price")d.price=raw===""?"":Number(raw);else if(f==="old")d.old=raw===""?null:Number(raw);else if(f==="cat")d.cat=raw;else if(f==="tags")d.tags=parseTags(raw.replace(/\|/g,","));else if(f==="active")d.active=/^(true|1|yes|نعم|مفعّل)$/i.test(raw);else if(f==="stock")d.stock=raw===""?null:Number(raw);}
      if(!Object.keys(d).length)continue;const candidate={...p,...d},err=validate(candidate);if(err){warnings.push("السطر "+(n+2)+" ("+p.title+"): "+err);continue;}patches.set(slug,d);valid.push(p);
    }
    showPreview({patches,products:valid,warnings,label:"استيراد CSV"});
  }
  async function save(){if(!changes.size)return;const a=A(),before=copy(a.products||[]),next=buildNext(original,changes);
    for(const [slug,patch] of changes){const p=next.find(x=>String(x.slug)===String(slug));if(!p)continue;const err=validate(p);if(err){toast(p.title+": "+err);return;}}
    a.products=next;const ok=await a.publishDataJs();if(!ok){a.products=before;return;}original=copy(a.products);changes.clear();selected.clear();refreshApp();render();toast("✅ تم حفظ التغييرات دفعة واحدة");
  }
  function init(){if(initialized)return;const a=A();if(!a||!Array.isArray(a.products)||typeof a.tab!=="function")return setTimeout(init,300);initialized=true;original=copy(a.products);host=$("bulk-products-app");render();
    const oldTab=a.tab;a.tab=function(t,btn){if(t!=="bulkp"&&changes.size&&!confirm("لديك "+patchCount()+" تغيير غير محفوظ. هل تريد مغادرة التبويب؟"))return;if(t!=="bulkp")$("tab-bulkp")?.classList.add("hidden");const r=oldTab.apply(this,arguments);if(t==="bulkp"){$("tab-bulkp")?.classList.remove("hidden");render();}return r;};
    const oldAll=a.renderAll;if(oldAll)a.renderAll=function(){const r=oldAll.apply(this,arguments);if(!changes.size)original=copy(a.products||[]);render();return r;};
    setInterval(()=>{try{const t=$("tab-bulkp");if(!t||t.classList.contains("hidden")||changes.size)return;const n=original.length;syncOrig();if(original.length!==n)render();}catch(e){}},1500);
    window.addEventListener("beforeunload",e=>{if(changes.size){e.preventDefault();e.returnValue="";}});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
  function selectSlugs(list){selected.clear();(list||[]).forEach(x=>{if(getBase(x))selected.add(String(x));});S.mode="manual";S.q=S.cat=S.tag=S.st="";S.pick.clear();S.exc.clear();S.excl.clear();if(host&&host.dataset.built){renderSel();renderSum();renderSteps();}}
  return {selectSlugs,render,undo,save,validate,parseCsv,buildNext,openReview,execute,buildReview,readOps,targets,filtered,state:S,get changes(){return changes;},get original(){return original;}};
})();
window.AdminBulkProducts=AdminBulkProducts;
