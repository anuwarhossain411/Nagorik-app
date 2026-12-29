'use strict';
const OPS=[['gp','গ্রামীণফোন','#0a6fc2'],['robi','রবি','#c4262e'],['bl','বাংলালিংক','#d96a00'],['at','এয়ারটেল','#b3125a']];
const ANIM={'':'নেই',ball:'ক্রিকেট বল',kick:'ফুটবল',rain:'বৃষ্টি',storm:'ঝড়',fire:'আগুন',gift:'উপহার'},ICON={'':'📶',ball:'🏏',kick:'⚽',rain:'🌧️',storm:'🌀',fire:'🔥',gift:'🎁'};
const ST={wait:'পেন্ডিং',ok:'পরিশোধিত',done:'সম্পন্ন',bad:'বাতিল (রিজেক্ট)'},ROLE={owner:'ওনার',admin:'অ্যাডমিন',sub:'সাব অ্যাডমিন',agent:'এজেন্ট',shop:'দোকান',customer:'গ্রাহক'},LVL={customer:0,shop:0,agent:0,sub:1,admin:2,owner:3};
const PAY=[['bkash','বিকাশ'],['nagad','নগদ'],['rocket','রকেট']],SHOPST={wait:'অনুমোদনের অপেক্ষায়',ok:'চালু',bad:'বাতিল'};
let D,A=null,G=null,M={orders:[],ledger:[],topups:[]},files={},busy=false;
let U={tab:location.hash==='#admin'?'account':'home',atab:'orders',op:'',q:'',max:1000,type:'',buy:null,edit:null,slide:0,msg:'',best:null,district:''};
const $=s=>document.querySelector(s),v=id=>($('#'+id)?.value||'').trim(),ck=id=>!!$('#'+id)?.checked;
const bn=n=>Number(n).toLocaleString('bn-BD',{maximumFractionDigits:1}),when=t=>new Date(t).toLocaleString('bn-BD');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const op=id=>OPS.find(o=>o[0]===id);
const opt=(l,s)=>l.map(([k,t])=>`<option value="${k}" ${String(k)===String(s)?'selected':''}>${esc(t)}</option>`).join('');
const sel=(id,label,l,s)=>`<label for="${id}">${label}</label><select id="${id}">${opt(l,s)}</select>`;
const tabs=(l,c,a)=>`<div class="tabs">${l.map(([k,t])=>`<button data-a="${a}" data-v="${k}" aria-pressed="${k===c}">${t}</button>`).join('')}</div>`;
const field=(id,label,val='',type='text')=>`<label for="${id}">${label}</label><input id="${id}" type="${type}" value="${esc(val)}">`;
const pic=(id,label)=>`<label for="${id}">${label}${files[id]?' ✓':''}</label><input id="${id}" type="file" accept="image/*" data-pic>`;
const box=(id,label,on)=>`<label><input type="checkbox" id="${id}" ${on?'checked':''}> ${label}</label>`;
const btn=(a,t,val='',cls='')=>`<button class="${cls}" data-a="${a}" data-v="${esc(val)}" style="margin-top:8px">${t}</button>`;
const empty=t=>`<p class="card">${t}</p>`;
const img=(id,cls,alt='')=>`<img class="${cls}" src="/files/${+id}" alt="${esc(alt)}">`;
const opLogo=id=>D.settings['logo_'+id]?img(D.settings['logo_'+id],'logo',op(id)[1]):`<span class="logo" style="background:${op(id)[2]}">${op(id)[1][0]}</span>`;
const store=(k,val)=>{try{if(val===undefined)return JSON.parse(localStorage.getItem(k));localStorage.setItem(k,JSON.stringify(val))}catch(e){return null}};
async function api(url,method='GET',body){
  const r=await fetch('/api/'+url,{method,headers:method==='GET'?{}:{'Content-Type':'application/json'},body:method==='GET'?undefined:JSON.stringify(body||{})});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'সমস্যা হয়েছে।');return j;
}
async function load(){
  U.district=store('district')||'';
  D=await api('public?district='+encodeURIComponent(U.district));const r=D.me?.role;A=G=null;
  if(LVL[r]>=1)A=await api('admin');else if(r==='agent')G=await api('agent');
  if(!A&&!G)M=await api('track','POST',{tokens:store('orders')||[]});
  render();
}
function render(){
  const s=D.settings,me=D.me;document.title=s.company+' | রিচার্জ ও ড্রাইভ অফার';document.documentElement.style.setProperty('--pri',s.color);
  const mark=s.logo?img(s.logo,'logo','লোগো'):`<svg width="48" height="48" viewBox="0 0 64 64" style="flex:none" aria-hidden="true"><circle cx="32" cy="32" r="32" style="fill:var(--pri)"/><g fill="#fff"><circle cx="32" cy="27" r="7"/><path d="M19 49c0-8 6-12 13-12s13 4 13 12z"/></g><g fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M22 14q10-7 20 0"/><path d="M13 39q-4-9 2-18"/><path d="M51 39q4-9-2-18"/></g></svg>`;
  $('#head').innerHTML=mark+`<h1 class="grow">${esc(s.company)}</h1>`+(me?.role==='shop'?`<div class="row">${me.logo?img(me.logo,'logo'):''}<b>${esc(me.name)}</b></div>`:'');
  $('#view').innerHTML=(U.msg?`<p class="card ok" role="status">${esc(U.msg)}</p>`:'')+(A?adminView():G?agentView():userView());
  list();slide();
}
/* ---- গ্রাহক ও দোকান ---- */
const offerCard=o=>`<div class="card ok">${o.img?img(o.img,'thumb'):''}<span class="anim ${o.anim}" aria-hidden="true">${ICON[o.anim]}</span> <b>${esc(o.name)}</b>: ${o.op?op(o.op)[1]:'সব সিমে'} ${bn(o.pct)}% ছাড়${distTag(o.district)}${o.ends?` · শেষ ${new Date(o.ends+'T00:00').toLocaleDateString('bn-BD')}`:''}</div>`;
const distOpts=first=>[['',first],...D.districts.map(d=>[d,d])];
const distTag=d=>d?` <span class="tag wait">${esc(d)} জেলা</span>`:'';
const distPick=()=>`<label for="district">আপনার জেলা (নাম লিখুন বা বেছে নিন)</label><input id="district" list="dlist" autocomplete="off" value="${esc(U.district)}" placeholder="যেমন: ঢাকা"><datalist id="dlist">${D.districts.map(d=>`<option value="${d}">`).join('')}</datalist>${U.district?btn('nodist','জেলা মুছুন'):''}`;
/* পুরো নাম, অথবা শুরুর অক্ষর যদি একটাই জেলার সাথে মেলে */
function findDist(text,partial){const t=text.trim().normalize();if(!t)return '';const all=D.districts.filter(d=>d.normalize().startsWith(t));
  return all.find(d=>d.normalize()===t)||(partial&&all.length===1?all[0]:null)}
function setDist(d){if(d===U.district)return;store('district',d);U.district=d;U.msg='';act(()=>{})}
const simTabs=()=>tabs([['','সব সিম'],...OPS.map(o=>[o[0],o[1]])],U.op,'sim');
const filters=()=>`${simTabs()}<label for="q">অফার বা প্যাকেজ খুঁজুন</label><input id="q" value="${esc(U.q)}" placeholder="যেমন: রবি, ঝড়, মিনিট"><label for="amt">কত টাকার মধ্যে চান?</label><input id="amt" type="number" min="20" value="${U.max}"><input id="max" type="range" min="20" max="1000" value="${U.max}" aria-label="টাকার স্লাইড বার">${sel('type','ধরন',[['','সব ধরন'],['এমবি','এমবি'],['মিনিট','মিনিট'],['বান্ডেল','বান্ডেল']],U.type)}`;
const payChoice=()=>{const me=D.me;if(!me)return '<p class="mut">অর্ডার দিলে পেন্ডিং থাকবে, টাকা পাওয়া গেলে পরিশোধিত হবে। ব্যালেন্স দিয়ে কিনতে লগইন করুন।</p>';
  if(me.role==='shop')return `<p class="mut">ব্যালেন্স ${bn(me.balance)} টাকা থেকে কাটবে। প্যাকেজে কমিশন ${bn(me.comm)}%।</p>`;return box('wallet',`আমার ব্যালেন্স থেকে কিনব (${bn(me.balance)} টাকা)`,true)};
const myNum=()=>D.me?.role==='customer'?D.me.u:D.me?.role==='shop'?'':store('num')||'';
function userView(){
  const me=D.me,s=D.settings;
  const nav=tabs([['home','প্যাকেজ'],['offers','অফার'],['best','সেরা প্যাকেজ'],['recharge','রিচার্জ'],...(s.bills?[['bill','বিল']]:[]),['mine','আমার অর্ডার'],...(me?[['wallet','ব্যালেন্স']]:[]),['account',me?'অ্যাকাউন্ট':'লগইন']],U.tab,'tab');
  if(U.buy){const p=D.packs.find(p=>p.id===U.buy);if(p)return nav+`<div class="card"><h3>${esc(p.name)} · ${bn(p.cost)} টাকা</h3>${field('num','যে নম্বরে পাঠাবেন (নিজের বা অন্যের)',myNum(),'tel')}<p class="mut">নম্বরটা ${op(p.op)[1]} সিমের হতে হবে।</p>${p.district?`<p class="card wait">এই অফার শুধু ${esc(p.district)} জেলার জন্য। অন্য জেলার নম্বরে নাও চলতে পারে।</p>`:''}${box('remind','মেয়াদ শেষের আগে মনে করিয়ে দিন',true)}${payChoice()}<div class="row">${btn('order','অর্ডার দিন','','p grow')}${btn('back','ফিরে যান')}</div></div>`}
  const t=U.tab;
  if(t==='recharge')return nav+`<div class="card">${sel('rop','অপারেটর',OPS,U.op||'gp')}${field('num','মোবাইল নম্বর (নিজের বা অন্যের)',myNum(),'tel')}${field('ramt','টাকার পরিমাণ','50','number')}<p class="card wait" style="margin-top:8px">আপনার সিমে লোন থাকলে রিচার্জের টাকা থেকে তা কেটে নেওয়া হতে পারে।</p>${box('loanok','আমি বুঝেছি')}${payChoice()}${btn('recharge','অর্ডার দিন','','p')}</div>`;
  if(t==='bill'&&s.bills)return nav+`<div class="card">${sel('bill','বিলের ধরন',[['electric','বিদ্যুৎ'],['gas','গ্যাস'],['dish','ডিশ']])}${field('num','মিটার বা গ্রাহক নম্বর')}${field('ramt','টাকার পরিমাণ','','number')}${payChoice()}${btn('paybill','বিলের অনুরোধ দিন','','p')}</div>`;
  if(t==='mine')return nav+(M.orders.map(o=>`<div class="card order ${o.status}"><b>${esc(o.label)}</b><div>${esc(o.num)} · ${bn(o.amt)} টাকা · <b>${ST[o.status]}</b></div><div class="mut">${when(o.at)}</div>${o.kind==='pack'&&D.packs.some(p=>p.name===o.label&&p.op===o.op)?btn('again','আবার কিনুন',o.id):''}</div>`).join('')||empty('এখনো কোনো অর্ডার নেই।'));
  if(t==='wallet'&&me){const m=PAY.filter(x=>s[x[0]]);return nav+`<div class="card"><div class="mut">আপনার ব্যালেন্স</div><div class="price">${bn(me.balance)} টাকা</div></div><div class="card"><h3>ব্যালেন্স যোগ করুন</h3>${m.length?`${m.map(x=>`<div>${x[1]}: <b>${esc(s[x[0]])}</b></div>`).join('')}<p class="mut">ওপরের নম্বরে টাকা দিন, তারপর ট্রানজেকশন আইডি জমা দিন। যাচাইয়ের পর ব্যালেন্স যোগ হবে।</p>${sel('method','মাধ্যম',m)}${field('tamt','কত টাকা দিয়েছেন','','number')}${field('trx','ট্রানজেকশন আইডি')}${btn('topup','জমা দিন','','p')}`:'<p class="mut">পেমেন্ট নম্বর এখনো যোগ করা হয়নি।</p>'}</div>`+M.topups.map(x=>`<div class="card order ${x.status}">${bn(x.amt)} টাকা · ${esc(x.trx)} · <b>${{wait:'যাচাই চলছে',ok:'যোগ হয়েছে',bad:'বাতিল'}[x.status]}</b></div>`).join('')+'<h2>হিসাব</h2>'+M.ledger.map(l=>`<div class="card"><b>${l.amt>0?'+':''}${bn(l.amt)}</b> · ${esc(l.note)}<div class="mut">বাকি ${bn(l.bal)} · ${when(l.at)}</div></div>`).join('')}
  if(t==='account'){
    if(me)return nav+`<div class="card"><b>${esc(me.name)}</b><div class="mut">${ROLE[me.role]} · ${esc(me.u)}</div>${me.role==='customer'&&(+s.refBonus||+s.refNew)?`<p>বন্ধুকে বলুন অ্যাকাউন্ট খোলার সময় আপনার নম্বর <b>${esc(me.u)}</b> দিতে। তার প্রথম অর্ডার সম্পন্ন হলে আপনি ${bn(s.refBonus)} টাকা${+s.refNew?`, সে ${bn(s.refNew)} টাকা`:''} পাবেন।</p>`:''}</div>${passwordCard(8)}${btn('logout','লগআউট')}`;
    return nav+`<form class="card" id="login"><h3>লগইন</h3>${field('u','মোবাইল নম্বর বা ইউজারনেম')}${field('pw','পাসওয়ার্ড','','password')}<button class="p" style="margin-top:8px">লগইন</button></form>
    <details class="card"><summary>নতুন গ্রাহক অ্যাকাউন্ট</summary>${field('cname','আপনার নাম')}${field('cphone','মোবাইল নম্বর','','tel')}${field('cpw','পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)','','password')}${field('cref','রেফারেল নম্বর (থাকলে)','','tel')}${btn('register','অ্যাকাউন্ট খুলুন','','p')}</details>
    <details class="card"><summary>দোকানদার হিসেবে আবেদন</summary>${shopForm()}${btn('apply','আবেদন জমা দিন','','p')}</details>`;
  }
  let h=nav+distPick();
  if(t==='best')return h+`<div class="card">${field('bbud','বাজেট (টাকা)',U.best?.bud??300,'number')}${field('bdays','কমপক্ষে কত দিন মেয়াদ',U.best?.days??7,'number')}${sel('bneed','কী বেশি দরকার',[['gb','ইন্টারনেট'],['min','মিনিট'],['both','দুটোই']],U.best?.need)}${btn('best','খুঁজে দিন','','p')}</div>`+(U.best?bestList():'');
  if(t==='home'){if(D.banners.length)h+=`<div class="slider"><div class="track" id="track">${D.banners.map(b=>`<div class="slide ${b.img?'im':''}">${b.img?img(b.img,''):''}<b>${esc(b.text)}</b></div>`).join('')}</div></div>`;
    h+=D.offers.filter(o=>!U.op||!o.op||o.op===U.op).map(offerCard).join('')}
  return h+filters()+'<div id="list"></div>';
}
const shopForm=()=>`${field('sname','দোকানের নাম')}${field('sowner','মালিকের নাম')}${field('sphone','মোবাইল নম্বর (এটাই ইউজারনেম)','','tel')}${field('spw','পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)','','password')}${pic('logo','দোকানের লোগো (ঐচ্ছিক)')}${pic('trade','ট্রেড লাইসেন্স')}${pic('shop','দোকানের ছবি')}${pic('front','আইডি কার্ড, সামনের পাশ')}${pic('back','আইডি কার্ড, পেছনের পাশ')}${pic('self','মালিকের ছবি')}`;
const passwordCard=n=>`<details class="card"><summary>পাসওয়ার্ড বদলান</summary>${field('old','পুরনো পাসওয়ার্ড','','password')}${field('newpw',`নতুন পাসওয়ার্ড (কমপক্ষে ${n} অক্ষর)`,'','password')}${btn('chpw','বদলান')}</details>`;
function card(p){const left=p.until?p.until-Date.now():0;
  return `<article class="card">${p.img?img(p.img,'thumb'):''}<div class="row">${opLogo(p.op)}<div class="grow"><h3>${esc(p.name)}</h3><div class="mut">${op(p.op)[1]} · ${p.type} · ${bn(p.days)} দিন${p.gb?' · '+bn(p.gb)+' জিবি':''}${p.min?' · '+bn(p.min)+' মিনিট':''}</div></div>${p.anim?`<span class="anim ${p.anim}" aria-hidden="true">${ICON[p.anim]}</span>`:''}</div><div class="row"><span class="price">${bn(p.cost)} টাকা</span>${p.cost<p.price?`<s class="mut">${bn(p.price)}</s><span class="tag bad">ছাড়</span>`:''}${p.deal?`<span class="tag ok">${esc(p.deal)}</span>`:''}${distTag(p.district)}</div>${left>0?`<div class="err">অফার শেষ হতে ${bn(Math.floor(left/36e5))} ঘণ্টা ${bn(Math.floor(left%36e5/6e4))} মিনিট</div>`:''}<button class="p" style="width:100%" data-a="buy" data-v="${p.id}">এখনই কিনুন</button></article>`}
function bestList(){const b=U.best,score=p=>(b.need==='gb'?p.gb:b.need==='min'?p.min:p.gb*100+p.min)/p.cost;
  const l=D.packs.filter(p=>p.cost<=b.bud&&p.days>=b.days&&score(p)>0).sort((a,c)=>score(c)-score(a)).slice(0,3);
  return l.map(card).join('')||empty('এই চাহিদায় কোনো প্যাকেজ নেই।')}
function list(){
  const el=$('#list');if(!el)return;const q=U.q.toLowerCase();
  const fits=p=>(!U.op||p.op===U.op)&&(!U.type||p.type===U.type)&&p.cost<=U.max,text=p=>(p.name+' '+op(p.op)[1]+' '+p.type).toLowerCase().includes(q);
  if(U.tab==='home')el.innerHTML=D.packs.filter(p=>fits(p)&&text(p)).sort((a,b)=>a.cost-b.cost).map(card).join('')||empty('এই খোঁজে কোনো প্যাকেজ নেই।');
  else el.innerHTML=D.offers.filter(o=>!U.op||!o.op||o.op===U.op).map(o=>{const l=D.packs.filter(p=>(!o.op||o.op===p.op)&&(!o.ids.length||o.ids.includes(p.id))&&fits(p)&&(o.name.toLowerCase().includes(q)||text(p)));return l.length?offerCard(o)+l.map(card).join(''):''}).join('')||empty('এই খোঁজে কোনো চালু অফার নেই।');
}
const slide=()=>{const t=$('#track');if(t&&D.banners.length)t.style.transform=`translateX(-${U.slide%D.banners.length*100}%)`};
/* ---- স্টাফ ---- */
function adminView(){
  const me=D.me,l=LVL[me.role],n=A.orders.filter(o=>o.status==='ok'||o.status==='wait').length,tn=A.topups.filter(x=>x.status==='wait').length,an=A.users.filter(a=>a.status==='wait').length;
  const T=[['orders',`অর্ডার (${bn(n)})`],...(l>=2?[['topups',`টাকা জমা (${bn(tn)})`]]:[]),['cust','মেয়াদ'],['offers','অফার'],...(l>=2?[['packs','প্যাকেজ'],['banners','ব্যানার'],['apps',`আবেদন (${bn(an)})`],['users','অ্যাকাউন্ট'],['log','হিসাব']]:[]),...(l>=3?[['settings','সেটিংস']]:[]),['me','আমি']];
  let h=`<div class="row"><b class="grow">${ROLE[me.role]} · ${esc(me.u)}</b>${btn('refresh','রিফ্রেশ')}</div>`+tabs(T,U.atab,'atab'),t=U.atab;
  if(t==='orders')h+=['ok','wait','done','bad'].map(st=>{const r=A.orders.filter(o=>o.status===st);return r.length?`<h2>${ST[st]} (${bn(r.length)})</h2>`+r.map(o=>`<div class="card order ${st}"><b>${esc(o.num)}</b>${o.op?' · '+op(o.op)[1]:''}${distTag(o.district)}<div>${esc(o.label)} · ${bn(o.amt)} টাকা · #${o.id}</div><div class="mut">${when(o.at)}${o.buyer?' · ক্রেতা '+esc(o.buyer):''}${o.paid?' · ব্যালেন্স থেকে '+bn(o.paid):''}</div>${o.api==='sending'?'<div class="tag wait">অটো রিচার্জ চলছে, রিফ্রেশ করুন</div>':o.api==='check'?`<div class="err">অটো রিচার্জ নিশ্চিত হয়নি। আবার পাঠানোর আগে প্রোভাইডারের প্যানেলে মিলিয়ে দেখুন। উত্তর: ${esc(o.apinote)}</div>`:o.api==='sent'?'<div class="tag ok">অটো রিচার্জ হয়েছে</div>':''}<div class="row">${st==='wait'?btn('st','টাকা পেয়েছি',o.id+':ok'):''}${st==='ok'&&o.api!=='sending'?`<a href="https://wa.me/?text=${encodeURIComponent(`রিচার্জ দিন: ${o.num}, ${o.op?op(o.op)[1]:''}, ${o.label}, ${o.amt} টাকা${o.district?', জেলা: '+o.district:''}`)}" target="_blank" rel="noopener">গ্রুপে পাঠান</a>${btn('st','সম্পন্ন',o.id+':done')}`:''}${(st==='wait'||st==='ok')&&o.api!=='sending'?btn('st','ক্যান্সেল',o.id+':bad'):''}</div></div>`).join(''):''}).join('')||empty('এখনো কোনো অর্ডার নেই।');
  if(t==='topups')h+='<p class="mut">নিজের মার্চেন্ট হিসাবে টাকা এসেছে কি না মিলিয়ে তবেই অনুমোদন দিন।</p>'+(A.topups.map(x=>`<div class="card order ${x.status}"><b>${bn(x.amt)} টাকা</b> · ${esc(x.u)}<div>${esc(x.method)} · ${esc(x.trx)}</div><div class="mut">${when(x.at)}${x.by?' · '+esc(x.by):''}</div>${x.status==='wait'?`<div class="row">${btn('tu','অনুমোদন',x.id+':ok','p')}${btn('tu','বাতিল',x.id+':bad')}</div>`:''}</div>`).join('')||empty('কোনো অনুরোধ নেই।'));
  if(t==='cust'){const r=A.orders.filter(o=>o.kind==='pack'&&(o.status==='ok'||o.status==='done')).map(o=>({...o,left:Math.ceil(((o.paid_at||o.at)+o.days*864e5-Date.now())/864e5)})).sort((a,b)=>a.left-b.left),nums=[...new Set(r.filter(o=>o.remind).map(o=>o.num))];
    h+=(nums.length?`<div class="card"><label for="nums">রিমাইন্ডার চান এমন সব নম্বর (ব্রডকাস্ট তালিকার জন্য কপি করুন)</label><textarea id="nums" rows="3" readonly>${esc(nums.join(', '))}</textarea></div>`:'')+(r.map(o=>`<div class="card"><b>${esc(o.num)}</b><div>${esc(o.label)}</div><span class="tag wait">বাকি ${bn(Math.max(0,o.left))} দিন</span> ${o.remind?`<a target="_blank" rel="noopener" href="https://wa.me/88${esc(o.num)}?text=${encodeURIComponent(`আপনার ${o.label} প্যাকেজের মেয়াদ শেষ হয়ে আসছে। আবার ${D.settings.company} থেকে কিনুন।`)}">রিমাইন্ডার পাঠান</a>`:'<span class="mut">রিমাইন্ডার চান না</span>'}</div>`).join('')||empty('পরিশোধিত অর্ডার এলে এখানে দেখা যাবে।'))}
  if(t==='packs'){const p=D.packs.find(p=>p.id===U.edit)||{op:'gp',type:'এমবি',days:30,anim:''};
    h+=`<div class="card">${sel('pop','অপারেটর',OPS,p.op)}${sel('ptype','ধরন',['এমবি','মিনিট','বান্ডেল'].map(x=>[x,x]),p.type)}${field('pname','নাম',p.name)}${sel('pdist','কোন জেলার জন্য',distOpts('সারা বাংলাদেশ'),p.district)}${field('pgb','জিবি',p.gb,'number')}${field('pmin','মিনিট',p.min,'number')}${field('pdays','মেয়াদ (দিন)',p.days,'number')}${field('pprice','আসল দাম',p.price,'number')}${field('poffer','ছাড়ের দাম (ঐচ্ছিক)',p.offer||'','number')}${field('phours','ছাড় আর কত ঘণ্টা (ঐচ্ছিক)','','number')}${U.edit?box('noend','সময়সীমা তুলে দিন'):''}${sel('panim','অ্যানিমেশন',Object.entries(ANIM),p.anim)}${field('pcode','অটো রিচার্জ API-এর প্যাক কোড (ঐচ্ছিক)',p.code)}${pic('pimg','ছবি (ঐচ্ছিক)')}${btn('savep',U.edit?'আপডেট করুন':'যোগ করুন','','p')}</div>`+D.packs.map(p=>`<div class="card row"><span class="grow">${op(p.op)[1]} · ${esc(p.name)} · ${bn(p.cost)}৳${distTag(p.district)}</span>${btn('edit','এডিট',p.id)}${btn('del','ডিলিট','packs/'+p.id)}</div>`).join('')}
  if(t==='offers'){const o=A.offers.find(o=>o.id===U.edit)||{op:'',anim:'gift',pct:5,ids:[]};
    h+=`<div class="card">${field('oname','অফারের নাম',o.name)}${field('opct','ছাড় %',o.pct,'number')}${sel('odist','কোন জেলার জন্য',distOpts('সারা বাংলাদেশ'),o.district)}${sel('oop','সিম',[['','সব সিম'],...OPS.map(x=>[x[0],x[1]])],o.op)}${sel('oanim','অ্যানিমেশন',Object.entries(ANIM),o.anim)}${field('oends','শেষ তারিখ (ঐচ্ছিক)',o.ends||'','date')}${pic('oimg','ছবি (ঐচ্ছিক)')}<div class="mut">প্যাকেজে টিক না দিলে সিমের সব প্যাকেজে চলবে।</div>${D.packs.map(p=>`<label><input type="checkbox" class="opk" value="${p.id}" ${o.ids.includes(p.id)?'checked':''}> ${op(p.op)[1]} · ${esc(p.name)}${p.district?' · '+esc(p.district):''}</label>`).join('')}${box('oactive','চালু',o.active!==0)}${btn('saveo',U.edit?'আপডেট করুন':'যোগ করুন','','p')}</div>`+A.offers.map(o=>`<div class="card row"><span class="grow">${esc(o.name)} · ${bn(o.pct)}% · ${o.live?'চালু':'বন্ধ'}${distTag(o.district)}</span>${btn('edit','এডিট',o.id)}${btn('del','ডিলিট','offers/'+o.id)}</div>`).join('')}
  if(t==='banners'){const b=D.banners.find(b=>b.id===U.edit);h+=`<div class="card">${field('btext','ব্যানার বা বিজ্ঞাপনের লেখা',b?.text)}${pic('bimg','ছবি (ঐচ্ছিক)')}${btn('saveb',b?'আপডেট করুন':'যোগ করুন','','p')}</div>`+D.banners.map(b=>`<div class="card row"><span class="grow">${esc(b.text)}</span>${btn('edit','এডিট',b.id)}${btn('del','ডিলিট','banners/'+b.id)}</div>`).join('')}
  if(t==='apps')h+=A.users.filter(a=>a.role==='shop'&&a.docs).map(a=>`<div class="card"><b>${esc(a.name)}</b> <span class="tag ${a.status}">${SHOPST[a.status]}</span><div class="mut">${esc(a.docs.owner)} · ${esc(a.u)}${a.parent?' · এজেন্ট '+esc(a.parent):''}</div><details><summary>কাগজ ও ছবি</summary><div class="row docs">${Object.entries({trade:'লাইসেন্স',shop:'দোকান',front:'আইডি সামনে',back:'আইডি পেছনে',self:'মালিক'}).map(([k,n])=>`<a href="/files/${+a.docs[k]}" target="_blank">${n}</a>`).join('')}</div></details>${a.status==='wait'?`<div class="row">${btn('appr','অনুমোদন',a.u+':ok','p')}${btn('appr','বাতিল',a.u+':bad')}</div>`:''}</div>`).join('')||empty('কোনো আবেদন নেই।');
  if(t==='users')h+=`<div class="card">${field('nu','ইউজারনেম (ইংরেজিতে)')}${field('npw','পাসওয়ার্ড (কমপক্ষে ১০ অক্ষর)','','password')}${sel('nr','পদ',[...(l===3?[['admin','অ্যাডমিন']]:[]),['sub','সাব অ্যাডমিন'],['agent','এজেন্ট']])}${btn('addu','অ্যাকাউন্ট খুলুন','','p')}</div><p class="mut">পাসওয়ার্ড রিসেট করতে অ্যাকাউন্টের ঘরে নতুন পাসওয়ার্ড লিখে চাপুন।</p>`+A.users.map(a=>{const low=a.role!=='owner'&&LVL[a.role]<l,wal=['agent','shop','customer'].includes(a.role);
      return `<details class="card" id="d_${esc(a.u)}" ${U.open===a.u?'open':''}><summary data-open="${esc(a.u)}">${esc(a.name)} · ${ROLE[a.role]}${wal?' · '+bn(a.balance)+'৳':''}${a.locked?' · লক':''}</summary><div class="mut">${esc(a.u)}${a.parent?' · এজেন্ট '+esc(a.parent):''}</div>${low?`${wal?`${field('m_'+a.u,l===3?'ব্যালেন্স দিন (কমাতে মাইনাস দিন)':'ব্যালেন্স দিন','','number')}${btn('give','টাকা পাঠান',a.u,'p')}`:''}${l===3&&(a.role==='shop'||a.role==='agent')?`${field('r_'+a.u,'কমিশন %',a.rate??'','number')}${btn('rate','কমিশন সেভ',a.u)}`:''}${field('p_'+a.u,'নতুন পাসওয়ার্ড','','password')}<div class="row">${btn('reset','পাসওয়ার্ড রিসেট',a.u)}${btn('lock',a.locked?'লক খুলুন':'লক করুন',a.u+':'+(a.locked?0:1))}${btn('del','মুছুন','users/'+a.u)}</div>`:''}</details>`}).join('');
  if(t==='log')h+='<h2>টাকার লেনদেন</h2>'+(A.ledger.map(x=>`<div class="card"><b>${x.amt>0?'+':''}${bn(x.amt)}</b> · ${esc(x.u)} · ${esc(x.note)}<div class="mut">করেছেন ${esc(x.by)} · বাকি ${bn(x.bal)} · ${when(x.at)}</div></div>`).join('')||empty('এখনো লেনদেন নেই।'))+'<h2>কাজের তালিকা</h2>'+A.log.map(x=>`<div class="card">${esc(x.what)}<div class="mut">${esc(x.by)} · ${when(x.at)}</div></div>`).join('');
  if(t==='settings'){const s=D.settings;h+=`<div class="card">${field('cname','প্রতিষ্ঠানের নাম',s.company)}${field('color','অ্যাপের রঙ',s.color,'color')}${pic('clogo','প্রতিষ্ঠানের লোগো')}${OPS.map(o=>pic('logo_'+o[0],o[1]+' লোগো')).join('')}
    <h2>পেমেন্ট</h2>${PAY.map(x=>field(x[0],x[1]+' নম্বর',s[x[0]],'tel')).join('')}<label for="paynote">অর্ডারের পরে গ্রাহক যে নির্দেশনা দেখবে</label><textarea id="paynote" rows="3">${esc(s.paynote)}</textarea>
    <h2>রিফারেল ও কমিশন</h2>${field('refBonus','যে রেফার করল সে পাবে (টাকা, ০ মানে বন্ধ)',s.refBonus,'number')}${field('refNew','নতুন গ্রাহক পাবে (টাকা, ০ মানে বন্ধ)',s.refNew,'number')}${field('shopComm','দোকানের ডিফল্ট কমিশন %',s.shopComm,'number')}${field('agentRate','এজেন্টের ডিফল্ট কমিশন %',s.agentRate,'number')}${box('bills','বিল সেবা চালু',s.bills==='1')}
    <h2>টেলিগ্রাম গ্রুপ (ঐচ্ছিক)</h2>${field('tgToken','বট টোকেন',A.secret.tgToken,'password')}${field('tgChat','গ্রুপ আইডি',A.secret.tgChat)}<h2>অটো রিচার্জ API</h2><p class="mut">প্রোভাইডারের ডকুমেন্ট দেখে ঘরগুলো পূরণ করুন। যেখানে নম্বর, টাকা ইত্যাদি বসবে সেখানে লিখুন {num} {amt} {op} {code} {id}</p>${box('arOn','অটো রিচার্জ চালু',A.secret.arOn==='1')}${field('arUrl','API ঠিকানা (https://...)',A.secret.arUrl)}${sel('arMethod','পদ্ধতি',[['POST','POST'],['GET','GET']],A.secret.arMethod)}<label for="arHeaders">হেডার (JSON, API key এখানে)</label><textarea id="arHeaders" rows="3" placeholder='{"Authorization":"Bearer আপনার-key"}'>${esc(A.secret.arHeaders)}</textarea><label for="arBody">বডি</label><textarea id="arBody" rows="3" placeholder='{"mobile":"{num}","amount":"{amt}","operator":"{op}","ref":"{id}"}'>${esc(A.secret.arBody)}</textarea>${field('arSuccess','সফল হলে উত্তরে যে লেখা থাকে',A.secret.arSuccess)}${OPS.map(o=>field('arOp_'+o[0],'প্রোভাইডারে '+o[1]+'-এর কোড',A.secret['arOp_'+o[0]])).join('')}${btn('savecfg','সেভ করুন','','p')}</div>`}
  if(t==='me')h+=passwordCard(10)+btn('logout','লগআউট');
  return h;
}
/* ---- এজেন্ট ---- */
function agentView(){const me=D.me;
  return `<div class="card"><b>এজেন্ট · ${esc(me.u)}</b><div class="price">${bn(me.balance)} টাকা</div><div class="mut">আপনার কমিশন ${bn(me.comm)}%। দোকানকে যা দেবেন, বাকিটা অর্ডার সম্পন্ন হলে আপনার ব্যালেন্সে আসবে। ব্যালেন্স নিতে অ্যাডমিনের সাথে যোগাযোগ করুন।</div></div>
  <h2>আমার দোকান</h2>${G.shops.map(s=>`<div class="card"><b>${esc(s.name)}</b> <span class="tag ${s.locked?'bad':s.status}">${s.locked?'লক':SHOPST[s.status]}</span><div class="mut">${esc(s.u)} · ব্যালেন্স ${bn(s.balance)} টাকা</div>${s.status==='ok'&&!s.locked?`${field('ga'+s.u,'ব্যালেন্স দিন (টাকা)','','number')}${field('gc'+s.u,'দোকানের কমিশন %',s.comm,'number')}${btn('gsave','সেভ',s.u,'p')}`:''}</div>`).join('')||empty('এখনো কোনো দোকান নেই।')}
  <details class="card"><summary>নতুন দোকান যোগ করুন</summary>${shopForm()}${btn('gadd','জমা দিন','','p')}</details>
  <h2>দোকানের অর্ডার</h2>${G.orders.map(o=>`<div class="card order ${o.status}"><b>${esc(o.shop)}</b> · ${esc(o.num)}<div>${esc(o.label)} · ${bn(o.amt)} টাকা · ${ST[o.status]}${o.cut?' · আপনার কমিশন '+bn(o.cut):''}</div></div>`).join('')||empty('এখনো কোনো অর্ডার নেই।')}${passwordCard(8)}${btn('logout','লগআউট')}`;
}
/* ---- কাজ ---- */
async function placed(body){
  const wallet=D.me?.role==='shop'||ck('wallet');
  const {token}=await api('orders','POST',{...body,wallet,district:U.district});store('orders',[token,...(store('orders')||[])].slice(0,30));
  if(!D.me&&body.kind!=='bill')store('num',body.num);
  U.buy=null;U.tab='mine';U.msg=wallet?'অর্ডার জমা ও পরিশোধ হয়েছে।':'অর্ডার জমা হয়েছে। '+(D.settings.paynote||'আমরা যোগাযোগ করে পেমেন্টের নিয়ম জানাব।');
}
const shopBody=()=>({name:v('sname'),owner:v('sowner'),u:v('sphone'),pw:v('spw'),logo:files.logo,docs:{trade:files.trade,shop:files.shop,front:files.front,back:files.back,self:files.self}});
const userAct=(u,body,msg)=>api('users/'+u,'POST',body).then(()=>{U.msg=msg});
const ACT={
  tab:x=>{U.tab=x;U.buy=null;files={}},sim:x=>{U.op=x},atab:x=>{U.atab=x;U.edit=null;files={}},buy:x=>{U.buy=+x},back:()=>{U.buy=null},edit:x=>{U.edit=+x;files={}},refresh:()=>{},
  nodist:()=>{store('district','');U.district=''},
  best:()=>{U.best={bud:+v('bbud'),days:+v('bdays'),need:v('bneed')}},
  again:x=>{const o=M.orders.find(o=>o.id==x),p=D.packs.find(p=>p.name===o.label&&p.op===o.op);U.buy=p.id;U.tab='home'},
  order:()=>placed({kind:'pack',pack:U.buy,num:v('num'),remind:ck('remind')}),
  recharge:()=>placed({kind:'recharge',op:v('rop'),num:v('num'),amt:v('ramt'),loanok:ck('loanok')}),
  paybill:()=>placed({kind:'bill',bill:v('bill'),num:v('num'),amt:v('ramt')}),
  register:async()=>{await api('register','POST',{name:v('cname'),u:v('cphone'),pw:v('cpw'),ref:v('cref')});U.tab='home';U.msg='অ্যাকাউন্ট খোলা হয়েছে।'},
  apply:async()=>{await api('apply','POST',shopBody());files={};U.tab='home';U.msg='আবেদন জমা হয়েছে। অনুমোদন হলে লগইন করতে পারবেন।'},
  logout:async()=>{await api('logout','POST');U.tab='home';U.atab='orders'},
  chpw:async()=>{await api('password','POST',{old:v('old'),pw:v('newpw')});U.tab='account';U.msg='পাসওয়ার্ড বদলেছে। আবার লগইন করুন।'},
  topup:async()=>{await api('topups','POST',{method:v('method'),amt:v('tamt'),trx:v('trx')});U.msg='জমা হয়েছে। যাচাই করে যোগ করা হবে।'},
  tu:x=>{const[id,status]=x.split(':');if(confirm(status==='ok'?'টাকা এসেছে মিলিয়ে দেখেছেন?':'বাতিল করবেন?'))return api('topups/'+id,'POST',{status})},
  st:x=>{const[id,status]=x.split(':'),o=A.orders.find(o=>o.id==id);if(status==='bad'&&!confirm(o.paid?'ক্যান্সেল করলে ব্যালেন্সের টাকা ফেরত যাবে।':o.status==='ok'?'টাকা পাওয়া গেছে। ক্যান্সেল করলে হাতে ফেরত দিতে হবে।':'ক্যান্সেল করবেন?'))return;return api('orders/'+id,'POST',{status})},
  savep:async()=>{await api('packs','POST',{id:U.edit,code:v('pcode'),district:v('pdist'),op:v('pop'),type:v('ptype'),name:v('pname'),gb:v('pgb'),min:v('pmin'),days:v('pdays'),price:v('pprice'),offer:v('poffer'),hours:v('phours'),noend:ck('noend'),anim:v('panim'),img:files.pimg});U.edit=null;files={};U.msg='সেভ হয়েছে।'},
  saveo:async()=>{await api('offers','POST',{id:U.edit,district:v('odist'),name:v('oname'),pct:v('opct'),op:v('oop'),anim:v('oanim'),ends:v('oends'),active:ck('oactive'),img:files.oimg,ids:[...document.querySelectorAll('.opk:checked')].map(c=>+c.value)});U.edit=null;files={};U.msg='সেভ হয়েছে।'},
  saveb:async()=>{await api('banners','POST',{id:U.edit,text:v('btext'),img:files.bimg});U.edit=null;files={};U.msg='সেভ হয়েছে।'},
  del:x=>{if(confirm('মুছে ফেলবেন?'))return api(x,'DELETE')},
  appr:x=>{const[u,status]=x.split(':');return userAct(u,{act:'status',status},'হয়েছে।')},
  addu:()=>api('users','POST',{u:v('nu'),pw:v('npw'),role:v('nr')}).then(()=>{U.msg='অ্যাকাউন্ট খোলা হয়েছে।'}),
  give:u=>{const amt=v('m_'+u);if(confirm(`${u} কে ${amt} টাকা?`))return userAct(u,{act:'money',amt},'টাকা পাঠানো হয়েছে।')},
  rate:u=>userAct(u,{act:'rate',rate:v('r_'+u)},'কমিশন সেভ হয়েছে।'),
  reset:u=>userAct(u,{act:'reset',pw:v('p_'+u)},'পাসওয়ার্ড বদলেছে।'),
  lock:x=>{const[u,locked]=x.split(':');return userAct(u,{act:'lock',locked:locked==='1'},'হয়েছে।')},
  savecfg:async()=>{const b={company:v('cname'),color:v('color'),paynote:v('paynote'),bills:ck('bills'),arOn:ck('arOn'),logo:files.clogo};for(const k of ['arUrl','arMethod','arHeaders','arBody','arSuccess',...OPS.map(o=>'arOp_'+o[0])])b[k]=v(k);for(const k of ['bkash','nagad','rocket','refBonus','refNew','shopComm','agentRate','tgToken','tgChat'])b[k]=v(k);for(const o of OPS)b['logo_'+o[0]]=files['logo_'+o[0]];await api('settings','POST',b);files={};U.msg='সেটিংস সেভ হয়েছে।'},
  gsave:u=>api('agent/shops/'+u,'POST',{amt:v('ga'+u),rate:v('gc'+u)}).then(()=>{U.msg='সেভ হয়েছে।'}),
  gadd:async()=>{await api('agent/shops','POST',shopBody());files={};U.msg='দোকান জমা হয়েছে। অ্যাডমিন অনুমোদন দিলে চালু হবে।'}
};
async function act(fn){if(busy)return;busy=true;$('#err').textContent='';
  try{await fn();await load()}catch(e){$('#err').textContent=e.message;if(e.message.includes('আবার লগইন'))await load().catch(()=>{})}finally{busy=false}}
const shrink=f=>new Promise((res,rej)=>{const im=new Image(),u=URL.createObjectURL(f);im.onload=()=>{const k=Math.min(1,1000/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;const x=c.getContext('2d');x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);
  const png=f.type==='image/png'&&c.toDataURL('image/png');res(png&&png.length<700000?png:c.toDataURL('image/jpeg',.75))};im.onerror=()=>rej(new Error('ছবিটা খোলা যায়নি।'));im.src=u});
document.addEventListener('click',e=>{const o=e.target.closest('[data-open]');if(o)U.open=o.parentElement.open?null:o.dataset.open;const b=e.target.closest('[data-a]');if(!b)return;e.preventDefault();U.msg='';act(()=>ACT[b.dataset.a](b.dataset.v))});
document.addEventListener('submit',e=>{e.preventDefault();act(async()=>{await api('login','POST',{u:v('u'),pw:v('pw')});U.tab='home';U.msg=''})});
document.addEventListener('change',async e=>{const t=e.target;if(t.id==='type'){U.type=t.value;list()}if(t.id==='district'){const d=findDist(t.value,true);if(d===null)$('#err').textContent='এই নামে একটা জেলা পাওয়া যায়নি। পুরো নাম লিখুন বা তালিকা থেকে বেছে নিন।';else{t.value=d;$('#err').textContent='';setDist(d)}}if(t.dataset.pic===undefined||!t.files[0])return;
  try{files[t.id]=await shrink(t.files[0]);const l=document.querySelector(`label[for="${t.id}"]`);if(!l.textContent.endsWith('✓'))l.textContent+=' ✓'}catch(x){$('#err').textContent=x.message}});
document.addEventListener('input',e=>{const id=e.target.id;if(id==='district'){const d=findDist(e.target.value);if(d)setDist(d);return}if(id==='q')U.q=e.target.value.trim();else if(id==='amt'||id==='max'){U.max=+e.target.value||0;$(id==='max'?'#amt':'#max').value=U.max}else return;list()});
setInterval(()=>{if(D){U.slide++;slide()}},3000);
setInterval(()=>{if(D&&!U.buy&&(U.tab==='home'||U.tab==='offers')&&!A&&!G)list()},60000);
load().catch(e=>{$('#view').textContent=e.message});
