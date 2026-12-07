/* تجهيز الطلبات: تحديد طلب لا يجعل الصفحة تقفز (تحويل الجدول إلى m-scroll كان يجري بعد 250ms فيتغيّر ارتفاع رأسه). NODE_PATH=/opt/node-tools/node_modules node scripts/test-pack-jump.js */
const { chromium, devices } = require('playwright');
(async()=>{
  const b = await chromium.launch(); const c = await b.newContext({...devices['iPhone 13'],colorScheme:'light'}); const p = await c.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,140)));
  await p.route(/fonts\.|generativelanguage/, r=>r.abort()); await p.route(/supabase\.co/, r=>r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'[]'}));
  await p.addInitScript(()=>{ try{ localStorage.setItem('alyssum_admin_on','1'); localStorage.setItem('au_dismiss','99'); localStorage.setItem('admin_theme','white'); }catch(e){} });
  await p.goto('http://localhost:8765/admin.html',{waitUntil:'commit'}); await p.waitForTimeout(8000);
  await p.evaluate(async()=>{ document.getElementById('app').classList.remove('hidden'); Admin.tab('pack'); await new Promise(r=>setTimeout(r,1500));
    const S=AdminPack._S; S.rows=Array.from({length:40},(_,i)=>({id:'P'+i,name:'ز'+i,items:'منتج '+(i%5)+' ×1 = 1800',wilaya:['Alger','Oran','Blida'][i%3],commune:'x',status:'confirmee',tracking:'T'+i,packed:false})); S.f='all'; S.busy=false; S.err=''; S.host=document.getElementById('tab-pack'); const t=document.getElementById('tab-pack'); t.style.setProperty('display','block','important'); t.classList.remove('hidden'); new MutationObserver(()=>{ t.classList.remove('hidden'); }).observe(t,{attributes:true,attributeFilter:['class']}); AdminPack.draw(); await new Promise(r=>setTimeout(r,500)); });
  const info = await p.evaluate(()=>{ const t=document.getElementById('tab-pack'); return {hidden:t.classList.contains('hidden'), rows:t.querySelectorAll('tbody tr[data-id]').length, cb:t.querySelectorAll('[data-pk=sel]').length, sy:scrollY, sh:document.documentElement.scrollHeight}; });
  console.log(JSON.stringify(info));
  if(process.env.NOANIM) await p.addStyleTag({content:'*,*::before,*::after{animation:none!important;transition:none!important}'});
  const res=[];
  for(const idx of [20]){
    await p.evaluate(async idx=>{ const t=document.getElementById('tab-pack'); const rows=[...t.querySelectorAll('tbody tr[data-id]')]; rows[idx].scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,300)); window.__m=[]; const id=rows[idx].dataset.id; window.__id=id; const sample=tag=>{ const row=document.querySelector('#tab-pack tr[data-id="'+id+'"]'), tb=document.querySelector('#tab-pack .pk-tbc'), ac=document.querySelector('#tab-pack .pk-acts'); window.__m.push({tag, y:scrollY, row: row?Math.round(row.getBoundingClientRect().top):null, tbc: Math.round(tb.getBoundingClientRect().top+scrollY), acts: Math.round(ac.getBoundingClientRect().height), H:[...document.querySelectorAll('#tab-pack tbody tr')].map(e=>Math.round(e.getBoundingClientRect().height)).join(','), th:[...document.querySelectorAll('#tab-pack thead th')].map(e=>Math.round(e.getBoundingClientRect().height)+'/'+Math.round(e.getBoundingClientRect().width)+'/'+getComputedStyle(e).fontFamily.slice(0,18)+'/'+getComputedStyle(e).paddingTop).join(' '), sel:document.querySelectorAll('#tab-pack [data-pk=sel]:checked').length}); }; sample('before'); window.__sample=sample; }, idx);
    await p.locator('#tab-pack tr[data-id="P'+0+'"]').count();
    const id = await p.evaluate(()=>window.__id);
    await p.locator('#tab-pack tr[data-id="'+id+'"] [data-pk=sel]').first().click({force:true});
    for(const ms of [0,40,100,150,200,300,400]){ await p.waitForTimeout(ms); await p.evaluate(ms=>window.__sample('t+'+ms), ms); }
    res.push(await p.evaluate(()=>window.__m));
  }
  const M=res[0], ys=new Set(M.map(m=>m.y)), rows=new Set(M.map(m=>m.row)); const ok=ys.size===1&&rows.size===1&&!errs.length; console.log((ok?'✓ ':'✗ ')+'تحديد طلب في تجهيز الطلبات: لا قفز في التمرير ولا إزاحة للصف (y='+[...ys]+' صف='+[...rows]+')', errs.join('|')); await b.close(); process.exit(ok?0:1);
})();
