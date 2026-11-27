'use strict';
// ---------- storage ----------
const KEY='pharmacy_pro_db';
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const today=()=>new Date().toISOString().slice(0,10);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>(Math.round((+n||0)*100)/100).toFixed(2);
let db=null,snap='',br='main',smc=null;
function seed(){return{drugs:[
 {id:uid(),name:'Panadol 500mg 24 tab',generic:'paracetamol',barcode:'6221000000011',price:30,cost:24,min:10,form:'أقراص',company:'GSK'},
 {id:uid(),name:'Cetal 500mg 20 tab',generic:'paracetamol',barcode:'6221000000028',price:18,cost:13,min:10,form:'أقراص',company:'Chemipharm'},
 {id:uid(),name:'Augmentin 1g 14 tab',generic:'amoxicillin+clavulanate',barcode:'6221000000035',price:150,cost:125,min:5,form:'أقراص',company:'GSK'},
 {id:uid(),name:'Hibiotic 1g 14 tab',generic:'amoxicillin+clavulanate',barcode:'6221000000042',price:110,cost:90,min:5,form:'أقراص',company:'Amoun'}],
 batches:[],customers:[{id:'walk',name:'عميل نقدي',phone:'',balance:0}],suppliers:[{id:uid(),name:'مورد افتراضي',phone:'',balance:0}],
 sales:[],purchases:[],returns:[],expenses:[],audit:[],
 users:[{id:uid(),name:'admin',pass:'admin',role:'admin'}],
 settings:{name:'صيدليتي',phone:'',address:'',expiryDays:90,tax:0,counter:1}};}
function load(){try{const d=JSON.parse(localStorage.getItem(KEY));if(d)return d}catch(e){}
 const d=seed();d.batches=[
 {id:uid(),drugId:d.drugs[0].id,batch:'A1',exp:'2027-12-31',qty:50},{id:uid(),drugId:d.drugs[1].id,batch:'B1',exp:'2027-06-30',qty:40},
 {id:uid(),drugId:d.drugs[2].id,batch:'C1',exp:'2027-03-01',qty:3},{id:uid(),drugId:d.drugs[3].id,batch:'D1',exp:'2026-12-15',qty:12}];return d}
const idbOpen=()=>new Promise((res,rej)=>{const r=indexedDB.open('pharmacy_pro',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const idbGet=async()=>{const d=await idbOpen();return new Promise(res=>{const q=d.transaction('kv').objectStore('kv').get('db');q.onsuccess=()=>res(q.result);q.onerror=()=>res(null)})};
const idbPut=t=>idbOpen().then(d=>d.transaction('kv','readwrite').objectStore('kv').put(t,'db'));
const save=()=>{snap=JSON.stringify(db);smc=null;idbPut(snap)};
function migrate(){db.branches||=[{id:'main',name:'الفرع الرئيسي'}];db.contracts||=[];db.transfers||=[];db.counts||=[];db.wanted||=[];db.writeoffs||=[];db.shifts||=[];db.settings.margin??=15;
 ['batches','sales','purchases','expenses'].forEach(k=>(db[k]||[]).forEach(x=>{x.b||='main'}));}
const drug=id=>db.drugs.find(d=>d.id===id);
const stock=(id,b=br)=>{if(!smc){smc={};db.batches.forEach(x=>{const k=(x.b||'main')+'|'+x.drugId;smc[k]=(smc[k]||0)+x.qty})}return smc[b+'|'+id]||0};
const bname=id=>(db.branches.find(x=>x.id===id)||{}).name||id;
const myB=()=>db.batches.filter(x=>x.b===br);
const cust=id=>db.customers.find(c=>c.id===id);
const log=a=>{db.audit.unshift({t:new Date().toISOString(),u:user&&user.name,a});db.audit=db.audit.slice(0,500)};
let user=null,cart=[],view='dash';
const daysTo=d=>Math.ceil((new Date(d)-new Date(today()))/864e5);
// ---------- ui helpers ----------
const $=s=>document.querySelector(s);
function modal(html){const m=$('#modal');m.innerHTML='<div>'+html+'</div>';m.hidden=false}
function close(){$('#modal').hidden=true}
function form(title,fields,onok,vals={}){
 modal(`<h3>${title}</h3>`+fields.map(f=>`<label>${f[1]}</label>`+(f[2]==='select'?`<select id="f_${f[0]}">${f[3].map(o=>`<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('')}</select>`:`<input id="f_${f[0]}" type="${f[2]||'text'}" value="${esc(vals[f[0]]??'')}">`)).join('')+
 `<div class="row" style="margin-top:14px"><button id="ok">حفظ</button><button class="g" id="cx">إلغاء</button></div>`);
 fields.forEach(f=>{if(f[2]==='select'&&vals[f[0]]!=null)$('#f_'+f[0]).value=vals[f[0]]});
 $('#cx').onclick=close;$('#ok').onclick=()=>{const v={};fields.forEach(f=>{let x=$('#f_'+f[0]).value;if(f[2]==='number')x=+x;v[f[0]]=x});if(onok(v)!==false){save();close();render()}};}
function table(cols,rows){return `<table><tr>${cols.map(c=>`<th>${c}</th>`).join('')}</tr>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')||`<tr><td colspan=${cols.length}>لا توجد بيانات</td></tr>`}</table>`}
function csv(name,rows){const t='\ufeff'+rows.map(r=>r.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n');dl(name,t,'text/csv')}
function dl(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click()}
// ---------- login ----------
function showLogin(){$('#app').hidden=true;$('#login').hidden=false;$('#login').innerHTML=`<form><h2>💊 Pharmacy Pro</h2><input id="lu" placeholder="اسم المستخدم" value="admin"><input id="lp" type="password" placeholder="كلمة السر"><button style="width:100%">دخول</button><p class="g" style="font-size:12px">الافتراضي: admin / admin (غيّره من الإعدادات)</p></form>`;
 $('#login form').onsubmit=e=>{e.preventDefault();const u=db.users.find(x=>x.name===$('#lu').value&&x.pass===$('#lp').value);if(!u)return alert('بيانات غلط');user=u;$('#login').hidden=true;$('#app').hidden=false;log('دخول');render()}}
// ---------- nav ----------
const PAGES=[['dash','الرئيسية'],['pos','نقطة البيع'],['drugs','الأدوية'],['inv','المخزون والدفعات'],['lbl','طباعة باركود'],['cnt','الجرد'],['sht','النواقص'],['exy','الصلاحيات (الاكسبير)'],['sft','الورديات'],['trf','الفروع والتحويلات'],['con','التعاقدات والتأمين'],['alt','البدائل والتفاعلات'],['buy','المشتريات'],['sup','الموردين'],['cus','العملاء والآجل'],['ret','المرتجعات'],['exp','المصروفات'],['rep','التقارير'],['set','الإعدادات']];
function render(){
 $('#nav').innerHTML=`<h2>💊 ${esc(db.settings.name)}</h2>`+PAGES.filter(p=>user.role==='admin'||!['rep','set','exp'].includes(p[0])).map(p=>`<div class="${p[0]===view?'on':''}" data-v="${p[0]}">${p[1]}</div>`).join('')+`<div id="lo">خروج</div>`;
 document.querySelectorAll('#nav [data-v]').forEach(d=>d.onclick=()=>{view=d.dataset.v;render()});$('#lo').onclick=()=>{user=null;showLogin()};
 $('#top').innerHTML=`<b>${PAGES.find(p=>p[0]===view)[1]}</b><span>الفرع: <select id="brs">${db.branches.map(x=>`<option value="${x.id}" ${x.id===br?'selected':''}>${esc(x.name)}</option>`).join('')}</select> · ${esc(user.name)} (${user.role==='admin'?'مدير':'صيدلي'}) · ${today()}</span>`;
 $('#brs').onchange=e=>{br=e.target.value;cart=[];render()};
 smc=null;$('#view').innerHTML='';V[view]();}
const V={};
// ---------- dashboard ----------
V.dash=()=>{const t=today(),ts=db.sales.filter(s=>s.b===br&&s.date.slice(0,10)===t);const tot=ts.reduce((s,x)=>s+x.total,0);
 const B=myB();const low=db.drugs.filter(d=>d.min>0&&stock(d.id)<=d.min),near=B.filter(b=>b.qty>0&&daysTo(b.exp)<=db.settings.expiryDays&&daysTo(b.exp)>=0),exp=B.filter(b=>b.qty>0&&daysTo(b.exp)<0);
 const val=B.reduce((s,b)=>s+b.qty*(drug(b.drugId)?.cost||0),0);
 $('#view').innerHTML=`<div class="cards"><div class="card">مبيعات اليوم<b>${money(tot)}</b></div><div class="card">عدد الفواتير<b>${ts.length}</b></div><div class="card">قيمة المخزون (بالتكلفة)<b>${money(val)}</b></div><div class="card">نواقص<b class="warn">${low.length}</b></div><div class="card">قريبة الانتهاء<b class="warn">${near.length}</b></div><div class="card">منتهية<b class="warn">${exp.length}</b></div></div>
 <h3>النواقص</h3>${table(['الدواء','الرصيد','الحد الأدنى'],low.slice(0,200).map(d=>[esc(d.name),stock(d.id),d.min]))}
 <h3>قريبة الانتهاء / منتهية</h3>${table(['الدواء','تشغيلة','الانتهاء','الكمية','متبقي (يوم)'],[...exp,...near].map(b=>[esc(drug(b.drugId)?.name),esc(b.batch),b.exp,b.qty,daysTo(b.exp)]))}`};
// ---------- POS ----------
V.pos=()=>{const sub=cart.reduce((s,i)=>s+i.qty*i.price,0);
 $('#view').innerHTML=`<div class="pos"><div><div class="row"><input id="q" placeholder="باركود أو اسم الدواء أو المادة الفعالة (Enter)" style="flex:1" autofocus></div><div id="res"></div>
 <table><tr><th>الصنف</th><th>سعر</th><th>كمية</th><th>إجمالي</th><th></th></tr>${cart.map((i,k)=>`<tr><td>${esc(drug(i.id).name)}</td><td><input type="number" step="0.01" value="${i.price}" style="width:80px" data-p="${k}"></td><td><input type="number" min="1" value="${i.qty}" style="width:60px" data-n="${k}"></td><td>${money(i.qty*i.price)}</td><td><button class="r" data-x="${k}">×</button></td></tr>`).join('')}</table></div>
 <div class="card"><div>الإجمالي</div><div class="big">${money(sub)}</div>
 <label>خصم %</label><input id="disc" type="number" value="0" style="width:100%"><label>جهة التعاقد / تأمين</label><select id="ct" style="width:100%"><option value="">بدون</option>${db.contracts.map(c=>`<option value="${c.id}">${esc(c.name)} (تتحمل ${c.cover}%)</option>`).join('')}</select><label>العميل</label><select id="cu" style="width:100%">${db.customers.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
 <label>المدفوع (اتركه فارغاً = كامل)</label><input id="paid" type="number" style="width:100%"><label>طريقة الدفع</label><select id="pm" style="width:100%"><option>نقدي</option><option>فيزا</option><option>محفظة</option></select>
 <div class="row" style="margin-top:12px"><button id="pay">إتمام البيع</button><button class="g" id="clr">إلغاء</button></div></div></div>`;
 const q=$('#q');q.focus();
 q.onkeydown=e=>{if(e.key!=='Enter')return;const v=q.value.trim().toLowerCase();if(!v)return;
  const exact=db.drugs.find(d=>d.barcode===v);if(exact)return add(exact.id);
  const m=db.drugs.filter(d=>(d.name+' '+d.generic).toLowerCase().includes(v));
  if(m.length===1)return add(m[0].id);
  $('#res').innerHTML=table(['الدواء','سعر','رصيد',''],m.slice(0,15).map(d=>[esc(d.name),money(d.price),stock(d.id),`<button data-a="${d.id}">إضافة</button>`]));
  document.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>add(b.dataset.a))};
 function add(id){if(stock(id)<=0&&!confirm('الرصيد صفر. أضيف رغم ذلك؟'))return;const i=cart.find(x=>x.id===id);i?i.qty++:cart.push({id,qty:1,price:drug(id).price});V.pos()}
 document.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{cart.splice(+b.dataset.x,1);V.pos()});
 document.querySelectorAll('[data-n]').forEach(b=>b.onchange=()=>{cart[+b.dataset.n].qty=Math.max(1,+b.value|0);V.pos()});
 document.querySelectorAll('[data-p]').forEach(b=>b.onchange=()=>{cart[+b.dataset.p].price=+b.value;V.pos()});
 $('#clr').onclick=()=>{cart=[];V.pos()};
 $('#pay').onclick=()=>{if(!cart.length)return;const sh=openShift();if(!sh)return alert('افتح وردية أولاً من صفحة الورديات');
  for(const i of cart)if(stock(i.id)<i.qty)return alert('الرصيد لا يكفي: '+drug(i.id).name);
  const disc=+$('#disc').value||0,gross=sub*(1-disc/100)*(1+(db.settings.tax||0)/100);const ct=db.contracts.find(c=>c.id===$('#ct').value);const claim=ct?gross*ct.cover/100:0,total=gross-claim;const pd=$('#paid').value===''?total:+$('#paid').value;const cid=$('#cu').value;
  if(pd<total&&cid==='walk')return alert('البيع الآجل يتطلب اختيار عميل');
  const items=[];for(const i of cart){let need=i.qty;for(const b of db.batches.filter(b=>b.b===br&&b.drugId===i.id&&b.qty>0&&daysTo(b.exp)>=0).sort((a,b)=>a.exp.localeCompare(b.exp))){const t=Math.min(need,b.qty);b.qty-=t;need-=t;items.push({id:i.id,qty:t,price:i.price,batch:b.batch,cost:drug(i.id).cost});if(!need)break}
   if(need>0){alert('لا توجد دفعات صالحة كافية: '+drug(i.id).name);load2();return}}
  if(ct)ct.balance+=claim;const s={id:db.settings.counter++,b:br,shift:sh.id,contractId:ct?ct.id:'',claim,date:new Date().toISOString(),items,total,disc,paid:Math.min(pd,total),cid,pm:$('#pm').value,user:user.name};
  if(pd<total)cust(cid).balance+=total-pd;db.sales.unshift(s);log('بيع فاتورة '+s.id);save();cart=[];receipt(s);V.pos()};
 function load2(){db=JSON.parse(snap)}};
function receipt(s){const st=db.settings;const w=window.open('','_blank','width=380,height=600');if(!w)return;
 w.document.write(`<html dir="rtl"><body style="font-family:Tahoma;width:300px"><h3 style="text-align:center">${esc(st.name)}</h3><p style="text-align:center">${esc(st.address)} ${esc(st.phone)}</p><p>فاتورة #${s.id} - ${s.date.slice(0,16).replace('T',' ')}<br>الكاشير: ${esc(s.user)}</p><table width="100%">${s.items.map(i=>`<tr><td>${esc(drug(i.id)?.name)}</td><td>${i.qty}×${money(i.price)}</td><td>${money(i.qty*i.price)}</td></tr>`).join('')}</table><hr>خصم: ${s.disc}%<br>${s.claim?`تتحمله الجهة المتعاقدة: ${money(s.claim)}<br>`:''}<b>المطلوب من العميل: ${money(s.total)}</b><br>المدفوع: ${money(s.paid)}<p style="text-align:center">شكراً لزيارتكم</p></body></html>`);w.document.close();w.print()}
// ---------- drugs ----------
V.drugs=()=>{const fs=[['name','الاسم'],['generic','المادة الفعالة'],['barcode','الباركود'],['form','الشكل'],['company','الشركة'],['price','سعر البيع','number'],['cost','سعر التكلفة','number'],['min','حد الطلب','number']];
 $('#view').innerHTML=`<div class="row"><button id="n">+ دواء جديد</button><input id="s" placeholder="بحث"><button class="g" id="ex">تصدير CSV</button><button class="g" id="im">استيراد CSV</button><button id="eg">استيراد قاعدة الأدوية المصرية (25 ألف صنف)</button><input type="file" id="fe" hidden accept=".csv"><input type="file" id="fi" hidden accept=".csv"></div><div id="t"></div>`;
 const draw=()=>{const v=$('#s').value.toLowerCase();const F=db.drugs.filter(d=>(d.name+' '+(d.ar||'')+' '+d.generic+' '+d.barcode).toLowerCase().includes(v));$('#t').innerHTML=`<p>${F.length} صنف${F.length>200?' (يعرض أول 200، استخدم البحث)':''}</p>`+table(['الاسم','المادة الفعالة','الباركود','سعر','تكلفة','رصيد',''],F.slice(0,200).map(d=>[esc(d.name),esc(d.generic),esc(d.barcode),money(d.price),money(d.cost),stock(d.id),`<button data-e="${d.id}">تعديل</button> <button class="r" data-d="${d.id}">حذف</button>`]));
  document.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{const d=drug(b.dataset.e);form('تعديل',fs,v=>{Object.assign(d,v)},d)});
  document.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{if(confirm('حذف؟')){db.drugs=db.drugs.filter(d=>d.id!==b.dataset.d);db.batches=db.batches.filter(x=>x.drugId!==b.dataset.d);save();render()}})};
 $('#s').oninput=draw;draw();$('#n').onclick=()=>form('دواء جديد',fs,v=>{if(!v.name)return false;db.drugs.push({id:uid(),...v})});
 $('#ex').onclick=()=>csv('drugs.csv',[['name','generic','barcode','form','company','price','cost','min'],...db.drugs.map(d=>[d.name,d.generic,d.barcode,d.form,d.company,d.price,d.cost,d.min])]);
 $('#eg').onclick=()=>$('#fe').click();$('#fe').onchange=e=>{const r=new FileReader();r.onload=()=>{const rows=parseCSV(r.result.replace(/^\ufeff/,''));const h=rows.shift();const ix=n=>h.indexOf(n);if(ix('commercial_name_en')<0)return alert('الملف غير مطابق: متوقع egyptian-drugs.csv');
 const have=new Map(db.drugs.map(d=>[d.name.toUpperCase(),d]));let add=0,upd=0;const m=1-(db.settings.margin||15)/100;
 for(const c of rows){const nm=c[ix('commercial_name_en')];if(!nm)continue;const pr=+c[ix('price_egp')]||0;const ex=have.get(nm.toUpperCase());
  if(ex){if(pr&&ex.price!==pr){ex.price=pr;upd++}if(!ex.ar)ex.ar=c[ix('commercial_name_ar')]}
  else{db.drugs.push({id:uid(),name:nm,ar:c[ix('commercial_name_ar')],generic:c[ix('scientific_name')],barcode:'',form:c[ix('route')],company:c[ix('manufacturer')],cls:c[ix('drug_class')],price:pr,cost:Math.round(pr*m*100)/100,min:0});add++}}
 save();alert(`تمت إضافة ${add} وتحديث سعر ${upd}. سعر التكلفة المبدئي = السعر ناقص هامش ${db.settings.margin||15}% (عدّله من الإعدادات)`);render()};r.readAsText(e.target.files[0])};
 $('#im').onclick=()=>$('#fi').click();$('#fi').onchange=e=>{const r=new FileReader();r.onload=()=>{let n=0;r.result.replace(/^\ufeff/,'').split(/\r?\n/).slice(1).forEach(l=>{const c=l.split(',').map(x=>x.replace(/^"|"$/g,''));if(c[0]){db.drugs.push({id:uid(),name:c[0],generic:c[1]||'',barcode:c[2]||'',form:c[3]||'',company:c[4]||'',price:+c[5]||0,cost:+c[6]||0,min:+c[7]||0});n++}});save();alert('تم استيراد '+n);render()};r.readAsText(e.target.files[0])}};
// ---------- inventory ----------
V.inv=()=>{$('#view').innerHTML=`<div class="row"><button id="a">+ إضافة رصيد / تشغيلة</button><button class="g" id="adj">جرد وتسوية</button><button class="g" id="ex">تصدير CSV</button></div>`+table(['الدواء','تشغيلة','الانتهاء','الكمية','الحالة'],myB().slice().sort((a,b)=>a.exp.localeCompare(b.exp)).map(b=>{const d=daysTo(b.exp);return[esc(drug(b.drugId)?.name),esc(b.batch),b.exp,b.qty,d<0?'<span class="warn">منتهي</span>':d<=db.settings.expiryDays?'<span class="warn">قريب الانتهاء</span>':'<span class="ok">سليم</span>']}));
 const opt=db.drugs.slice(0,3000).map(d=>[d.id,d.name]);
 $('#a').onclick=()=>form('إضافة تشغيلة',[['drugId','الدواء','select',opt],['batch','رقم التشغيلة'],['exp','تاريخ الانتهاء','date'],['qty','الكمية','number']],v=>{if(!v.exp||v.qty<=0)return false;db.batches.push({id:uid(),b:br,...v});log('إضافة رصيد')});
 $('#adj').onclick=()=>form('جرد: ضبط الرصيد الفعلي لدواء',[['drugId','الدواء','select',opt],['real','الرصيد الفعلي','number']],v=>{let diff=v.real-stock(v.drugId);if(!diff)return;if(diff>0)db.batches.push({id:uid(),b:br,drugId:v.drugId,batch:'ADJ',exp:'2099-01-01',qty:diff});else{for(const b of myB().filter(b=>b.drugId===v.drugId&&b.qty>0).sort((a,b)=>a.exp.localeCompare(b.exp))){const t=Math.min(-diff,b.qty);b.qty-=t;diff+=t;if(!diff)break}}log('جرد '+drug(v.drugId).name)});
 $('#ex').onclick=()=>csv('stock.csv',[['drug','batch','exp','qty'],...myB().map(b=>[drug(b.drugId)?.name,b.batch,b.exp,b.qty])])};
// ---------- alternatives & interactions ----------
const INTER=[['warfarin','aspirin','خطر نزيف'],['warfarin','ibuprofen','خطر نزيف'],['sildenafil','nitroglycerin','هبوط ضغط شديد - ممنوع'],['clarithromycin','simvastatin','خطر اعتلال عضلي'],['metformin','contrast','راجع الطبيب قبل الأشعة بالصبغة'],['ciprofloxacin','antacid','قلل الامتصاص - فاصل ساعتين'],['enalapril','spironolactone','ارتفاع بوتاسيوم'],['aspirin','ibuprofen','تقليل تأثير الأسبرين وزيادة خطر المعدة'],['methotrexate','ibuprofen','سمية الميثوتريكسات'],['fluoxetine','tramadol','خطر متلازمة السيروتونين']];
V.alt=()=>{$('#view').innerHTML=`<div class="row"><input id="q" placeholder="ابحث باسم الدواء أو المادة الفعالة" style="width:340px"></div><div id="r"></div><h3>فحص التفاعلات الدوائية</h3><div class="row"><input id="a" placeholder="مادة فعالة 1 (انجليزي)"><input id="b" placeholder="مادة فعالة 2"><button id="c">فحص</button></div><div id="ir"></div><p class="g" style="font-size:12px">قائمة التفاعلات مختصرة للتنبيه فقط ولا تغني عن مرجع دوائي معتمد. يمكنك توسيعها داخل app.js.</p>`;
 $('#q').oninput=()=>{const v=$('#q').value.toLowerCase();if(!v)return $('#r').innerHTML='';const m=db.drugs.filter(d=>(d.name+' '+(d.ar||'')+' '+d.generic).toLowerCase().includes(v)).slice(0,30);const gs=[...new Set(m.map(d=>d.generic))];
  $('#r').innerHTML=table(['الدواء','المادة الفعالة','السعر','الرصيد'],db.drugs.filter(d=>gs.includes(d.generic)).sort((a,b)=>a.price-b.price).slice(0,150).map(d=>[esc(d.name),esc(d.generic),money(d.price),stock(d.id)]))};
 $('#c').onclick=()=>{const a=$('#a').value.toLowerCase().trim(),b=$('#b').value.toLowerCase().trim();const f=INTER.filter(i=>(a.includes(i[0])&&b.includes(i[1]))||(a.includes(i[1])&&b.includes(i[0])));$('#ir').innerHTML=f.length?f.map(i=>`<p class="warn">⚠ ${i[0]} + ${i[1]}: ${i[2]}</p>`).join(''):'<p class="ok">لا يوجد تفاعل مسجل في القائمة</p>'}};
// ---------- purchases ----------
V.buy=()=>{const opt=db.drugs.slice(0,3000).map(d=>[d.id,d.name]);$('#view').innerHTML=`<div class="row"><button id="n">+ فاتورة شراء</button></div>`+table(['#','التاريخ','المورد','الإجمالي','المدفوع'],db.purchases.map(p=>[p.id,p.date,esc(db.suppliers.find(s=>s.id===p.sid)?.name),money(p.total),money(p.paid)]));
 $('#n').onclick=()=>form('فاتورة شراء (صنف واحد؛ كرر للأصناف)',[['sid','المورد','select',db.suppliers.map(s=>[s.id,s.name])],['drugId','الدواء','select',opt],['batch','تشغيلة'],['exp','الانتهاء','date'],['qty','الكمية','number'],['cost','سعر الشراء للوحدة','number'],['paid','المدفوع','number']],v=>{if(!v.exp||v.qty<=0)return false;const total=v.qty*v.cost;db.batches.push({id:uid(),b:br,drugId:v.drugId,batch:v.batch,exp:v.exp,qty:v.qty});drug(v.drugId).cost=v.cost;db.suppliers.find(s=>s.id===v.sid).balance+=total-v.paid;db.purchases.unshift({id:db.purchases.length+1,b:br,date:today(),sid:v.sid,total,paid:v.paid,drugId:v.drugId,qty:v.qty});log('شراء')})};
// ---------- suppliers / customers ----------
function partyPage(key,label){V[key==='suppliers'?'sup':'cus']=()=>{const L=db[key];$('#view').innerHTML=`<div class="row"><button id="n">+ ${label}</button></div>`+table(['الاسم','الهاتف','الرصيد (مستحق)',''],L.map(p=>[esc(p.name),esc(p.phone),`<span class="${p.balance>0?'warn':''}">${money(p.balance)}</span>`,p.id==='walk'?'':`<button data-s="${p.id}">تسديد</button> <button class="g" data-e="${p.id}">تعديل</button>`]));
 $('#n').onclick=()=>form(label,[['name','الاسم'],['phone','الهاتف']],v=>{if(!v.name)return false;L.push({id:uid(),...v,balance:0})});
 document.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{const p=L.find(x=>x.id===b.dataset.s);form('تسديد',[['amt','المبلغ','number']],v=>{p.balance=Math.max(0,p.balance-v.amt);log('تسديد '+p.name)})});
 document.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{const p=L.find(x=>x.id===b.dataset.e);form('تعديل',[['name','الاسم'],['phone','الهاتف']],v=>{Object.assign(p,v)},p)})}}
partyPage('suppliers','مورد');partyPage('customers','عميل');
// ---------- returns ----------
V.ret=()=>{$('#view').innerHTML=`<div class="row"><input id="n" type="number" placeholder="رقم الفاتورة"><button id="f">بحث</button></div><div id="r"></div><h3>المرتجعات السابقة</h3>`+table(['التاريخ','فاتورة','المبلغ'],db.returns.map(r=>[r.date,r.sale,money(r.amount)]));
 $('#f').onclick=()=>{const s=db.sales.find(x=>x.id==+$('#n').value);if(!s)return $('#r').innerHTML='غير موجودة';
  $('#r').innerHTML=table(['الصنف','تشغيلة','كمية','سعر',''],s.items.map((i,k)=>[esc(drug(i.id)?.name),esc(i.batch),i.qty,money(i.price),`<button data-k="${k}">إرجاع</button>`]));
  document.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{const i=s.items[+b.dataset.k];form('كمية المرتجع',[['q','الكمية','number']],v=>{if(v.q<=0||v.q>i.qty)return false;const bt=db.batches.find(x=>x.b===s.b&&x.drugId===i.id&&x.batch===i.batch);bt?bt.qty+=v.q:db.batches.push({id:uid(),b:s.b,drugId:i.id,batch:i.batch,exp:'2099-01-01',qty:v.q});i.qty-=v.q;const full=v.q*i.price*(1-s.disc/100);const cc=db.contracts.find(c=>c.id===s.contractId);const cl=cc?full*cc.cover/100:0;if(cc){cc.balance-=cl;s.claim-=cl}const amt=full-cl;s.total-=amt;db.returns.unshift({date:today(),t:new Date().toISOString(),b:s.b,sale:s.id,amount:amt});log('مرتجع فاتورة '+s.id)})})}};
// ---------- expenses ----------
V.exp=()=>{$('#view').innerHTML=`<div class="row"><button id="n">+ مصروف</button></div>`+table(['التاريخ','البند','المبلغ'],db.expenses.map(e=>[e.date,esc(e.title),money(e.amt)]));
 $('#n').onclick=()=>form('مصروف',[['title','البند'],['amt','المبلغ','number']],v=>{db.expenses.unshift({date:today(),t:new Date().toISOString(),b:br,...v})})};
// ---------- reports ----------
V.rep=()=>{const m=today().slice(0,7);$('#view').innerHTML=`<div class="row"><label>من</label><input type="date" id="f" value="${m}-01"><label>إلى</label><input type="date" id="t" value="${today()}"><select id="rb"><option value="">كل الفروع</option>${db.branches.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select><button id="g">عرض</button></div><div id="o"></div>`;
 $('#g').onclick=()=>{const f=$('#f').value,t=$('#t').value;const rb=$('#rb').value,S=db.sales.filter(s=>s.date.slice(0,10)>=f&&s.date.slice(0,10)<=t&&(!rb||s.b===rb));const rev=S.reduce((a,s)=>a+s.total+(s.claim||0),0);
  const cogs=S.reduce((a,s)=>a+s.items.reduce((b,i)=>b+i.qty*i.cost,0),0);const ex=db.expenses.filter(e=>e.date>=f&&e.date<=t&&(!rb||e.b===rb)).reduce((a,e)=>a+e.amt,0);
  const by={};S.forEach(s=>s.items.forEach(i=>{by[i.id]=(by[i.id]||0)+i.qty}));const top=Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,10);
  $('#o').innerHTML=`<div class="cards"><div class="card">الإيراد<b>${money(rev)}</b></div><div class="card">تكلفة البضاعة<b>${money(cogs)}</b></div><div class="card">المصروفات<b>${money(ex)}</b></div><div class="card">صافي الربح<b class="${rev-cogs-ex<0?'warn':'ok'}">${money(rev-cogs-ex)}</b></div></div><h3>الأكثر مبيعاً</h3>${table(['الدواء','الكمية'],top.map(x=>[esc(drug(x[0])?.name),x[1]]))}<h3>الفواتير</h3>${table(['#','التاريخ','الكاشير','دفع','الإجمالي (مدفوع من العميل)'],S.map(s=>[s.id,s.date.slice(0,16).replace('T',' '),esc(s.user),s.pm,money(s.total)]))}<button class="g noprint" onclick="print()">طباعة</button>`};$('#g').click()};
// ---------- settings ----------
V.set=()=>{const s=db.settings;$('#view').innerHTML=`<div class="row"><button id="p">بيانات الصيدلية</button><button id="u">المستخدمون</button><button id="b">نسخة احتياطية</button><button class="g" id="r">استرجاع نسخة</button><input type="file" id="fi" hidden accept=".json"><button class="g" id="au">سجل العمليات</button></div><div id="o"></div>`;
 $('#p').onclick=()=>form('الصيدلية',[['name','الاسم'],['phone','الهاتف'],['address','العنوان'],['expiryDays','تنبيه الانتهاء (يوم)','number'],['tax','ضريبة %','number'],['margin','هامش الربح الافتراضي لحساب التكلفة عند الاستيراد %','number']],v=>{Object.assign(s,v)},s);
 $('#u').onclick=()=>{$('#o').innerHTML=table(['المستخدم','الدور',''],db.users.map(u=>[esc(u.name),u.role,`<button data-p="${u.id}">كلمة سر</button> ${u.name==='admin'?'':`<button class="r" data-d="${u.id}">حذف</button>`}`]))+'<button id="nu">+ مستخدم</button>';
  $('#nu').onclick=()=>form('مستخدم',[['name','الاسم'],['pass','كلمة السر','password'],['role','الدور','select',[['pharmacist','صيدلي'],['admin','مدير']]]],v=>{if(!v.name||!v.pass)return false;db.users.push({id:uid(),...v})});
  document.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>form('كلمة سر جديدة',[['pass','كلمة السر','password']],v=>{if(!v.pass)return false;db.users.find(u=>u.id===b.dataset.p).pass=v.pass}));
  document.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{db.users=db.users.filter(u=>u.id!==b.dataset.d);save();render()})};
 $('#b').onclick=()=>dl('pharmacy-backup-'+today()+'.json',JSON.stringify(db),'application/json');
 $('#r').onclick=()=>$('#fi').click();$('#fi').onchange=e=>{const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(!d.drugs)throw 0;db=d;save();alert('تم الاسترجاع');user=null;showLogin()}catch(x){alert('ملف غير صالح')}};r.readAsText(e.target.files[0])};
 $('#au').onclick=()=>{$('#o').innerHTML=table(['الوقت','المستخدم','العملية'],db.audit.map(a=>[a.t.slice(0,16).replace('T',' '),esc(a.u),esc(a.a)]))}};

// ---------- csv parse ----------
function parseCSV(t){const out=[];let row=[],f='',q=false;for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}else if(c==='"')q=true;else if(c===','){row.push(f);f=''}else if(c==='\n'){row.push(f);f='';out.push(row);row=[]}else if(c!=='\r')f+=c}if(f||row.length){row.push(f);out.push(row)}return out}
// ---------- Code128 (set B) ----------
const C128='212222,222122,222221,121223,121322,131222,122213,122312,132212,221213,221312,231212,112232,122132,122231,113222,123122,123221,223211,221132,221231,213212,223112,312131,311222,321122,321221,312212,322112,322211,212123,212321,232121,111323,131123,131321,112313,132113,132311,211313,231113,231311,112133,112331,132131,113123,113321,133121,313121,211331,231131,213113,213311,213131,311123,311321,331121,312113,312311,332111,314111,221411,431111,111224,111422,121124,121421,141122,141221,112214,112412,122114,122411,142112,142211,241211,221114,413111,241112,134111,111242,121142,121241,114212,124112,124211,411212,421112,421211,212141,214121,412121,111143,111341,131141,114113,114311,411113,411311,113141,114131,311141,411131,211412,211214,211232'.split(',');
function code128(txt,h=40){const v=[104];for(const ch of txt)v.push(ch.charCodeAt(0)-32);let sum=104;for(let i=1;i<v.length;i++)sum+=v[i]*i;v.push(sum%103);let pat=v.map(x=>C128[x]).join('')+'2331112';let x=10,svg='';let bar=true;for(const d of pat){const w=+d;if(bar)svg+=`<rect x="${x}" y="0" width="${w}" height="${h}"/>`;x+=w;bar=!bar}return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x+10} ${h}" preserveAspectRatio="none" style="width:100%;height:${h*0.6}px">${svg}</svg>`}
// ---------- barcode labels ----------
V.lbl=()=>{const sel=window._lbl=window._lbl||[];
 $('#view').innerHTML=`<div class="row"><input id="q" placeholder="ابحث عن دواء لإضافته" style="width:300px"><select id="sz"><option value="38x25">38×25 مم</option><option value="50x30">50×30 مم</option><option value="58x40">58×40 مم</option></select><label><input type="checkbox" id="pr" checked> السعر</label><button id="pb">طباعة</button><button class="g" id="cl">مسح</button></div><div id="res"></div><h3>قائمة الطباعة</h3><div id="lst"></div>`;
 const draw=()=>{$('#lst').innerHTML=table(['الدواء','الباركود','عدد النسخ',''],sel.map((x,k)=>[esc(drug(x.id).name),esc(drug(x.id).barcode)||'<i>سيُولَّد كود داخلي</i>',`<input type="number" min="1" value="${x.n}" style="width:70px" data-n="${k}">`,`<button class="r" data-x="${k}">×</button>`]));
  document.querySelectorAll('[data-n]').forEach(i=>i.onchange=()=>sel[+i.dataset.n].n=Math.max(1,+i.value|0));document.querySelectorAll('[data-x]').forEach(i=>i.onclick=()=>{sel.splice(+i.dataset.x,1);draw()})};draw();
 $('#q').oninput=()=>{const v=$('#q').value.toLowerCase();if(!v)return $('#res').innerHTML='';const m=db.drugs.filter(d=>(d.name+' '+(d.ar||'')+d.barcode).toLowerCase().includes(v)).slice(0,10);$('#res').innerHTML=table(['الدواء','سعر',''],m.map(d=>[esc(d.name),money(d.price),`<button data-a="${d.id}">إضافة</button>`]));document.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{sel.push({id:b.dataset.a,n:Math.max(1,stock(b.dataset.a))});draw()})};
 $('#cl').onclick=()=>{sel.length=0;draw()};
 $('#pb').onclick=()=>{if(!sel.length)return;let ch=false;sel.forEach(x=>{const d=drug(x.id);if(!d.barcode){db.settings.bc=(db.settings.bc||0)+1;d.barcode='2000'+String(db.settings.bc).padStart(8,'0');ch=true}});if(ch)save();
  const [w,h]=$('#sz').value.split('x');const sp=$('#pr').checked;let html='';sel.forEach(x=>{const d=drug(x.id);for(let i=0;i<x.n;i++)html+=`<div class="l"><div class="n">${esc(d.name.slice(0,34))}</div>${code128(d.barcode,30)}<div class="c">${esc(d.barcode)}${sp?' &nbsp; <b>'+money(d.price)+' ج</b>':''}</div></div>`});
  const win=window.open('','_blank');if(!win)return alert('تعذر فتح نافذة الطباعة');win.document.write(`<html><head><style>@page{size:${w}mm ${h}mm;margin:0}body{margin:0;font-family:Tahoma}.l{width:${w}mm;height:${h}mm;padding:1.5mm;box-sizing:border-box;page-break-after:always;overflow:hidden;text-align:center}.n{font-size:8pt;line-height:1.1;height:9mm;overflow:hidden}.c{font-size:8pt}svg rect{fill:#000}</style></head><body>${html}</body></html>`);win.document.close();win.print();render()}};
// ---------- branches & transfers ----------
V.trf=()=>{$('#view').innerHTML=`<div class="row"><button id="nb">+ فرع جديد</button><button id="nt">تحويل أصناف بين فروع</button></div><h3>الفروع</h3>${table(['الفرع','قيمة المخزون (تكلفة)'],db.branches.map(x=>[esc(x.name),money(db.batches.filter(b=>b.b===x.id).reduce((a,b)=>a+b.qty*(drug(b.drugId)?.cost||0),0))]))}<h3>سجل التحويلات</h3>${table(['التاريخ','الدواء','كمية','من','إلى'],db.transfers.map(t=>[t.date,esc(drug(t.drugId)?.name),t.qty,esc(bname(t.from)),esc(bname(t.to))]))}`;
 $('#nb').onclick=()=>form('فرع',[['name','اسم الفرع']],v=>{if(!v.name)return false;db.branches.push({id:uid(),name:v.name})});
 $('#nt').onclick=()=>{const bo=db.branches.map(x=>[x.id,x.name]);form('تحويل (من الفرع الحالي: '+bname(br)+')',[['q','ابحث باسم الدواء أو الباركود'],['to','إلى فرع','select',bo.filter(x=>x[0]!==br)],['qty','الكمية','number']],v=>{const d=db.drugs.find(d=>d.barcode===v.q)||db.drugs.find(d=>d.name.toLowerCase().includes(v.q.toLowerCase()));if(!d||v.qty<=0||!v.to)return alert('تحقق من البيانات'),false;if(stock(d.id)<v.qty)return alert('الرصيد لا يكفي'),false;
  let need=v.qty;for(const b of myB().filter(b=>b.drugId===d.id&&b.qty>0&&daysTo(b.exp)>=0).sort((a,b)=>a.exp.localeCompare(b.exp))){const t=Math.min(need,b.qty);b.qty-=t;need-=t;db.batches.push({id:uid(),b:v.to,drugId:d.id,batch:b.batch,exp:b.exp,qty:t});if(!need)break}
  if(need>0)return alert('لا توجد دفعات صالحة كافية'),false;db.transfers.unshift({date:today(),drugId:d.id,qty:v.qty,from:br,to:v.to});log('تحويل '+d.name)})};};
// ---------- contracts ----------
V.con=()=>{$('#view').innerHTML=`<div class="row"><button id="n">+ جهة تعاقد</button><button class="g" id="st">كشف مطالبات (CSV)</button></div>`+table(['الجهة','تتحمل %','مستحق لنا','تسجيل سداد'],db.contracts.map(c=>[esc(c.name),c.cover,`<span class="${c.balance>0?'warn':''}">${money(c.balance)}</span>`,`<button data-s="${c.id}">سداد</button> <button class="g" data-e="${c.id}">تعديل</button>`]))+'<p>لتطبيق التعاقد: اختر الجهة في شاشة البيع، وتُحسب حصة الجهة تلقائياً وتُسجل مديونية عليها.</p>';
 $('#n').onclick=()=>form('جهة تعاقد',[['name','الاسم (شركة تأمين / شركة / نقابة)'],['cover','نسبة تحمل الجهة %','number']],v=>{if(!v.name||v.cover<0||v.cover>100)return false;db.contracts.push({id:uid(),...v,balance:0})});
 document.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{const c=db.contracts.find(x=>x.id===b.dataset.s);form('سداد من '+c.name,[['amt','المبلغ','number']],v=>{c.balance=Math.max(0,c.balance-v.amt);log('سداد تعاقد '+c.name)})});
 document.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{const c=db.contracts.find(x=>x.id===b.dataset.e);form('تعديل',[['name','الاسم'],['cover','نسبة %','number']],v=>{Object.assign(c,v)},c)});
 $('#st').onclick=()=>{const r=[['contract','invoice','date','branch','claim']];db.sales.filter(x=>x.contractId).forEach(x=>r.push([db.contracts.find(c=>c.id===x.contractId)?.name,x.id,x.date.slice(0,10),bname(x.b),money(x.claim)]));csv('claims.csv',r)}};
// ---------- shifts ----------
const openShift=()=>db.shifts.find(x=>x.status==='open'&&x.user===user.name&&x.b===br);
function shiftSum(sh){const S=db.sales.filter(x=>x.shift===sh.id);const by=m=>S.filter(x=>x.pm===m).reduce((a,x)=>a+x.paid,0);const end=sh.close||new Date().toISOString();
 const rf=db.returns.filter(r=>r.b===sh.b&&r.t>=sh.open&&r.t<=end).reduce((a,r)=>a+r.amount,0);const ex=db.expenses.filter(e=>e.b===sh.b&&e.t&&e.t>=sh.open&&e.t<=end).reduce((a,e)=>a+e.amt,0);
 return{n:S.length,cash:by('نقدي'),card:by('فيزا'),wallet:by('محفظة'),rf,ex,expected:sh.openCash+by('نقدي')-rf-ex}}
V.sft=()=>{const sh=openShift();let h='';
 if(!sh)h=`<button id="o">فتح وردية</button>`;else{const m=shiftSum(sh);h=`<div class="cards"><div class="card">بدأت<b style="font-size:15px">${sh.open.slice(0,16).replace('T',' ')}</b></div><div class="card">فواتير<b>${m.n}</b></div><div class="card">نقدي<b>${money(m.cash)}</b></div><div class="card">فيزا/محفظة<b>${money(m.card+m.wallet)}</b></div><div class="card">المتوقع في الدرج<b>${money(m.expected)}</b></div></div><button id="c">إغلاق الوردية</button>`}
 $('#view').innerHTML=h+`<h3>سجل الورديات</h3>`+table(['المستخدم','الفرع','البداية','النهاية','المتوقع','الفعلي','الفرق'],db.shifts.slice().reverse().map(x=>[esc(x.user),esc(bname(x.b)),x.open.slice(0,16).replace('T',' '),(x.close||'مفتوحة').slice(0,16).replace('T',' '),money(x.expected||0),x.status==='closed'?money(x.closeCash):'',x.status==='closed'?`<span class="${Math.abs(x.diff)>0.009?'warn':'ok'}">${money(x.diff)}</span>`:'']));
 if($('#o'))$('#o').onclick=()=>form('فتح وردية',[['c','رصيد الدرج الافتتاحي','number']],v=>{db.shifts.push({id:uid(),user:user.name,b:br,open:new Date().toISOString(),openCash:v.c,status:'open'});log('فتح وردية')});
 if($('#c'))$('#c').onclick=()=>{const m=shiftSum(sh);form('إغلاق الوردية (المتوقع '+money(m.expected)+')',[['c','النقدية الفعلية في الدرج','number']],v=>{sh.close=new Date().toISOString();sh.closeCash=v.c;sh.expected=m.expected;sh.diff=v.c-m.expected;sh.status='closed';sh.sum=m;log('إغلاق وردية');alert(`ملخص: نقدي ${money(m.cash)} | فيزا ${money(m.card)} | محفظة ${money(m.wallet)} | فرق الدرج ${money(sh.diff)}`)})}};
// ---------- stocktake ----------
V.cnt=()=>{const c=db.counts.find(x=>x.status==='open'&&x.b===br);
 if(!c){$('#view').innerHTML=`<button id="s">بدء جرد جديد لفرع ${esc(bname(br))}</button><h3>الجرد السابق</h3>`+table(['التاريخ','المستخدم','أصناف بها فرق','قيمة العجز','قيمة الزيادة'],db.counts.filter(x=>x.b===br&&x.status==='done').map(x=>[x.date,esc(x.user),x.diffs,money(x.loss),money(x.gain)]));
  $('#s').onclick=()=>{db.counts.push({id:uid(),b:br,date:today(),user:user.name,status:'open',lines:{}});save();render()};return}
 $('#view').innerHTML=`<div class="row"><input id="bc" placeholder="امسح الباركود أو اكتب الاسم (Enter) = +1" style="width:340px" autofocus><label><input type="checkbox" id="z"> اعتبر غير المعدود صفراً عند الإنهاء</label><button id="fin">إنهاء وتسوية</button><button class="r" id="can">إلغاء الجرد</button></div><div id="r"></div><div id="t"></div>`;
 const draw=()=>{const ids=Object.keys(c.lines);$('#t').innerHTML=table(['الدواء','النظام','المعدود','الفرق',''],ids.map(id=>{const d=drug(id),sy=stock(id),n=c.lines[id];return[esc(d.name),sy,`<input type="number" min="0" value="${n}" style="width:70px" data-i="${id}">`,`<span class="${n-sy?'warn':'ok'}">${n-sy}</span>`,`<button class="r" data-x="${id}">×</button>`]}));
  document.querySelectorAll('[data-i]').forEach(i=>i.onchange=()=>{c.lines[i.dataset.i]=Math.max(0,+i.value|0);save();draw()});document.querySelectorAll('[data-x]').forEach(i=>i.onclick=()=>{delete c.lines[i.dataset.x];save();draw()})};draw();
 const bc=$('#bc');bc.focus();bc.onkeydown=e=>{if(e.key!=='Enter')return;const v=bc.value.trim().toLowerCase();if(!v)return;const ex=db.drugs.find(d=>d.barcode===v);const m=ex?[ex]:db.drugs.filter(d=>(d.name+' '+(d.ar||'')).toLowerCase().includes(v)).slice(0,10);
  if(m.length===1){c.lines[m[0].id]=(c.lines[m[0].id]||0)+1;save();bc.value='';$('#r').innerHTML='';draw()}else $('#r').innerHTML=table(['اختر',''],m.map(d=>[esc(d.name),`<button data-a="${d.id}">+1</button>`]));document.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{c.lines[b.dataset.a]=(c.lines[b.dataset.a]||0)+1;save();$('#r').innerHTML='';draw()})};
 $('#can').onclick=()=>{if(confirm('إلغاء؟')){db.counts=db.counts.filter(x=>x!==c);save();render()}};
 $('#fin').onclick=()=>{const ids=new Set(Object.keys(c.lines));if($('#z').checked)db.drugs.forEach(d=>{if(stock(d.id)>0)ids.add(d.id)});let dif=0,loss=0,gain=0;
  for(const id of ids){const real=c.lines[id]||0;let diff=real-stock(id);if(!diff)continue;dif++;const cost=drug(id).cost;if(diff>0){gain+=diff*cost;db.batches.push({id:uid(),b:br,drugId:id,batch:'ADJ',exp:'2099-01-01',qty:diff})}else{loss+=-diff*cost;for(const b of myB().filter(b=>b.drugId===id&&b.qty>0).sort((a,b)=>a.exp.localeCompare(b.exp))){const t=Math.min(-diff,b.qty);b.qty-=t;diff+=t;if(!diff)break}}}
  Object.assign(c,{status:'done',diffs:dif,loss,gain});log('جرد: '+dif+' أصناف بها فرق');save();smc=null;alert(`تم الجرد. أصناف بها فرق: ${dif}، العجز ${money(loss)}، الزيادة ${money(gain)}`);render()}};
// ---------- shortages ----------
V.sht=()=>{const low=db.drugs.filter(d=>d.min>0&&stock(d.id)<=d.min);
 $('#view').innerHTML=`<div class="row"><button id="ex">تصدير قائمة الطلب CSV</button><button class="g" id="pr" onclick="print()">طباعة</button></div><h3>نواقص حسب الحد الأدنى (${low.length})</h3>`+table(['الدواء','الرصيد','الحد الأدنى','مقترح الطلب'],low.slice(0,500).map(d=>[esc(d.name),stock(d.id),d.min,Math.max(1,d.min*2-stock(d.id))]))+`<h3>نواقص طلبها العملاء ولم تتوفر</h3><div class="row"><input id="wn" placeholder="اسم الدواء المطلوب"><input id="wt" placeholder="ملاحظة"><button id="wa">إضافة</button></div>`+table(['التاريخ','الدواء','ملاحظة',''],db.wanted.filter(w=>!w.done).map(w=>[w.date,esc(w.name),esc(w.note),`<button data-d="${w.id}">تم توفيره</button>`]));
 $('#wa').onclick=()=>{const n=$('#wn').value.trim();if(!n)return;db.wanted.unshift({id:uid(),date:today(),name:n,note:$('#wt').value,done:false});save();render()};
 document.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{db.wanted.find(w=>w.id===b.dataset.d).done=true;save();render()});
 $('#ex').onclick=()=>csv('shortages.csv',[['drug','stock','min','suggested'],...low.map(d=>[d.name,stock(d.id),d.min,Math.max(1,d.min*2-stock(d.id))]),...db.wanted.filter(w=>!w.done).map(w=>[w.name,'','',''])])};
// ---------- expiry ----------
V.exy=()=>{$('#view').innerHTML=`<div class="row"><label>عرض الدفعات التي تنتهي خلال</label><select id="w"><option value="0">منتهية فقط</option><option value="30">30 يوم</option><option value="60">60</option><option value="90" selected>90</option><option value="180">180</option></select><button class="g" id="ex">CSV</button></div><div id="t"></div><h3>سجل الإعدام / المرتجع للمورد</h3>${table(['التاريخ','الدواء','تشغيلة','كمية','قيمة','النوع'],db.writeoffs.filter(x=>x.b===br).map(x=>[x.date,esc(drug(x.drugId)?.name),esc(x.batch),x.qty,money(x.val),x.type]))}`;
 const list=()=>{const w=+$('#w').value;return myB().filter(b=>b.qty>0&&daysTo(b.exp)<=w).sort((a,b)=>a.exp.localeCompare(b.exp))};
 const draw=()=>{const L=list();$('#t').innerHTML=`<p>إجمالي القيمة المعرضة: <b class="warn">${money(L.reduce((a,b)=>a+b.qty*(drug(b.drugId)?.cost||0),0))}</b></p>`+table(['الدواء','تشغيلة','الانتهاء','كمية','متبقي','قيمة التكلفة',''],L.slice(0,500).map(b=>[esc(drug(b.drugId)?.name),esc(b.batch),b.exp,b.qty,daysTo(b.exp),money(b.qty*(drug(b.drugId)?.cost||0)),`<button data-r="${b.id}">مرتجع للمورد</button> <button class="r" data-w="${b.id}">إعدام</button>`]));
  const act=(id,type)=>{const b=db.batches.find(x=>x.id===id);if(!confirm(type+' كمية '+b.qty+'؟'))return;db.writeoffs.unshift({date:today(),b:br,drugId:b.drugId,batch:b.batch,qty:b.qty,val:b.qty*(drug(b.drugId)?.cost||0),type});b.qty=0;log(type);save();render()};
  document.querySelectorAll('[data-r]').forEach(x=>x.onclick=()=>act(x.dataset.r,'مرتجع للمورد'));document.querySelectorAll('[data-w]').forEach(x=>x.onclick=()=>act(x.dataset.w,'إعدام'))};
 $('#w').onchange=draw;draw();$('#ex').onclick=()=>csv('expiry.csv',[['drug','batch','exp','qty'],...list().map(b=>[drug(b.drugId)?.name,b.batch,b.exp,b.qty])])};
(async()=>{const t=await idbGet();if(t){snap=t;db=JSON.parse(t)}else{db=load();save()}migrate();showLogin()})();
