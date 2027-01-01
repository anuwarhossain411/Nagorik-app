'use strict';
const OPS=[['gp','গ্রামীণফোন','#0a6fc2'],['robi','রবি','#c4262e'],['bl','বাংলালিংক','#d96a00'],['at','Airtel / Cirkle','#b3125a'],['tt','টেলিটক','#1d8a3a'],['sk','স্কিটো','#7b2cbf']];
const ANIM={'':'নেই',ball:'ক্রিকেট বল',kick:'ফুটবল',rain:'বৃষ্টি',storm:'ঝড়',fire:'আগুন',gift:'উপহার'},ICON={'':'📶',ball:'🏏',kick:'⚽',rain:'🌧️',storm:'🌀',fire:'🔥',gift:'🎁'};
const ST={wait:'পেন্ডিং',ok:'পরিশোধিত',done:'সম্পন্ন',bad:'বাতিল (রিজেক্ট)'},ROLE={owner:'ওনার',super:'সুপার অ্যাডমিন',support:'সাপোর্ট',admin:'অ্যাডমিন',sub:'সাব অ্যাডমিন',agent:'এজেন্ট',shop:'দোকান',customer:'গ্রাহক'},LVL={customer:0,shop:0,agent:0,support:1,sub:2,admin:3,super:4,owner:5};
const PERMS=[['orders','অর্ডার'],['funds','টাকা লেনদেন'],['offers','অফার'],['packs','প্যাকেজ, সার্ভিস ও ব্যানার'],['users','অ্যাকাউন্ট'],['reports','হিসাব'],['support','সাপোর্ট']];
const can=p=>!!D.me?.perms?.includes(p);
const PAY=[['bkash','বিকাশ'],['nagad','নগদ'],['rocket','রকেট'],['upay','উপায়'],['trustmoney','ট্রাস্ট মানি'],['bank','ব্যাংক']],PTYPE=[['','উল্লেখ নেই'],['merchant','মার্চেন্ট'],['agent','এজেন্ট'],['personal','পার্সোনাল']],SHOPST={wait:'অনুমোদনের অপেক্ষায়',ok:'চালু',bad:'বাতিল'};
let EARN=null,CL=null,SEC=null,REP=null,AUD=null,N={list:[],unread:0},T=[],D,A=null,G=null,F=null,C=[],M={orders:[],ledger:[],topups:[]},files={},busy=false;
let U={tab:location.hash==='#admin'?'auth':'home',atab:'dash',op:'',q:'',max:2000,type:'',buy:null,edit:null,slide:0,msg:'',best:null,district:'',auth:'login',period:'month',nq:'',acct:'customer',after:null,found:null,cat:null,svc:null,afterSvc:null,ticket:null,area:'',tag:'',bill:'',game:'',hist:'',rop:'',other:false,dirty:false,stale:false,need2fa:false,setup:null,codes:null,rf:{},aq2:''};
const $=s=>document.querySelector(s),v=id=>($('#'+id)?.value||'').trim(),ck=id=>!!$('#'+id)?.checked;
const bn=n=>Number(n).toLocaleString('bn-BD',{maximumFractionDigits:1}),when=t=>new Date(t).toLocaleString('bn-BD');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const op=id=>OPS.find(o=>o[0]===id);
const opt=(l,s)=>l.map(([k,t])=>`<option value="${k}" ${String(k)===String(s)?'selected':''}>${esc(t)}</option>`).join('');
const sel=(id,label,l,s)=>`<label for="${id}">${label}</label><select id="${id}">${opt(l,s)}</select>`;
const tabs=(l,c,a)=>`<div class="tabs">${l.map(([k,t])=>`<button data-a="${a}" data-v="${k}" aria-pressed="${k===c}">${t}</button>`).join('')}</div>`;
const field=(id,label,val='',type='text')=>`<label for="${id}">${label}</label><input id="${id}" type="${type}" value="${esc(val)}">`;
const pic=(id,label)=>`<label for="${id}">${label}${files[id]?' ✓':''}</label><input id="${id}" type="file" accept="image/*" data-pic>${typeof files[id]==='string'?`<img class="picprev" src="${files[id]}" alt="বাছা ছবি">`:''}`;
const box=(id,label,on)=>`<label><input type="checkbox" id="${id}" ${on?'checked':''}> ${label}</label>`;
const btn=(a,t,val='',cls='')=>`<button class="${cls}" data-a="${a}" data-v="${esc(val)}" style="margin-top:8px">${t}</button>`;
const empty=t=>`<p class="card">${t}</p>`;
const fileUrl=id=>`/files/${+id}?v=${esc(D?.settings?.fv||'')}`;
const img=(id,cls,alt='')=>`<img class="${cls}" src="${fileUrl(id)}" alt="${esc(alt)}">`;
/* প্রতিটা ছবির ঘরের নিজের ক্রম; ছবি তৈরি শেষ না হলে সেভ অপেক্ষা করে */
const pickSeq={},pending_=new Set();
const later=job=>{pending_.add(job);job.finally(()=>pending_.delete(job));return job};
const opLogo=id=>D.settings['logo_'+id]?img(D.settings['logo_'+id],'logo oplogo op-'+id,op(id)[1]):`<span class="logo" style="background:${op(id)[2]}">${op(id)[1][0]}</span>`;
const store=(k,val)=>{try{if(val===undefined)return JSON.parse(localStorage.getItem(k));localStorage.setItem(k,JSON.stringify(val))}catch(e){return null}};
/* উত্তর না পাওয়া পর্যন্ত একই অনুরোধে একই চাবি, তাই নেট কেটে গেলেও দুবার হয় না */
const unsent={};
async function api(url,method='GET',body){
  const data=method==='GET'?undefined:JSON.stringify(body||{}),sig=method+url+data,headers={};
  if(data!==undefined){headers['Content-Type']='application/json';headers['Idempotency-Key']=unsent[sig]||=[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('')}
  const r=await fetch('/api/'+url,{method,headers,body:data});delete unsent[sig];
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'সমস্যা হয়েছে।');return j;
}
async function load(){
  U.district=store('district')||'';
  D=await api('public?district='+encodeURIComponent(U.district));const r=D.me?.role;A=G=null;
  F=null;C=[];if(LVL[r]>=1){A=await api('admin');if(can('reports'))F=await api('finance?period='+U.period)}else if(r==='shop')C=(await api('shop/customers')).customers;
  if(LVL[r]>=1);else if(r==='agent')G=await api('agent');
  if(!A)M=await api('track','POST',{tokens:store('orders')||[]});
  SEC=D.me?await api('security'):null;setTimeout(()=>notice(A),0);
  EARN=D.me?.role==='shop'&&U.tab==='earn'?await api('shop/earnings'):null;CL=can('reports')&&LVL[D.me.role]>=3&&U.atab==='close'?await api('close'+(U.clday?'?day='+U.clday:'')):null;
  REP=AUD=null;if(can('reports')){if(U.atab==='report')REP=await api('report?'+repQuery());if(U.atab==='audit')AUD=await api('audit?'+new URLSearchParams(U.af||{}))}
  N={list:[],unread:0};T=[];
  if(D.me&&!LVL[r])N=await api('notes');
  if(D.me&&(!LVL[r]||can('support')))T=(await api('tickets')).tickets;
  render();$('#fresh').hidden=true;
}
const brand=()=>{const s=D.settings;
  const mark=s.logo?img(s.logo,'logo','লোগো'):`<svg width="48" height="48" viewBox="0 0 64 64" style="flex:none" aria-hidden="true"><circle cx="32" cy="32" r="32" style="fill:var(--pri)"/><g fill="#fff"><circle cx="32" cy="27" r="7"/><path d="M19 49c0-8 6-12 13-12s13 4 13 12z"/></g><g fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M22 14q10-7 20 0"/><path d="M13 39q-4-9 2-18"/><path d="M51 39q4-9-2-18"/></g></svg>`;
  return mark};
const avatar=me=>`<button class="avatar" data-a="nav" data-v="profile" aria-label="প্রোফাইল">${esc([...me.name][0]||'?')}</button>`;
const filterPeople=()=>{const q=U.nq.trim().toLowerCase();document.querySelectorAll('#people [data-find]').forEach(x=>x.hidden=!x.dataset.find.includes(q))};
function render(){
  const s=D.settings,me=D.me;document.title=s.company+' | রিচার্জ ও ড্রাইভ অফার';applyTheme(s);U.dirty=false;U.stale=false;
  if(me&&U.tab==='auth')U.tab='home';
  const auth=!me&&U.tab==='auth';
  $('#head').innerHTML=auth?'':brand()+`<div class="grow"><h1>${esc(s.company)}</h1>${s.helpline&&(!me||LVL[me.role])?`<div class="mut">🎧 হেল্পলাইন ${esc(s.helpline)}</div>`:''}</div>`+(me?(LVL[me.role]?'':bell()+avatar(me)):btn('login','লগইন','','p'));
  $('#view').innerHTML=(U.msg?`<p class="card ok" role="status">${esc(U.msg)}</p>`:'')+(auth?authView():A?adminView():me?.role==='agent'?agentView():userView());
  list();slide();filterPeople();seeAds();chrome_();
  if(U.tab==='notes'&&N.unread){const id=N.list[0].id;N.unread=0;$('#bell')&&($('#bell').textContent='🔔');api('notes/seen','POST',{id}).catch(()=>{})}
}
/* ---- লগইন, সাইন আপ, রিকভারি ---- */
function authView(){const s=D.settings;
  const top=`<div class="hero">${brand()}<h1>${esc(s.company)}</h1><span class="pill">ডিজিটাল সার্ভিস • ফাস্ট রিচার্জ • সার্ভিস পেমেন্ট</span></div>${s.loginimg?img(s.loginimg,'poster',s.company):''}`;
  const back=btn('public','← না ঢুকেই অফার দেখুন','','link'),pays=PAY.filter(x=>s[x[0]]);
  const foot=`${pays.length?`<div class="row chips">${pays.map(x=>`<span class="card grow">${x[1]}</span>`).join('')}</div>`:''}${s.helpline?`<p class="mut center">🎧 হেল্পলাইন ${esc(s.helpline)}</p>`:''}`;
  if(U.auth==='signup')return top+`<div class="card"><h3>কোন অ্যাকাউন্ট খুলবেন?</h3><div class="row">${[['customer','🙍 গ্রাহক'],['biz','🏪 এজেন্ট / দোকানদার']].map(([k,t])=>`<button class="opt grow" data-a="acct" data-v="${k}" aria-pressed="${U.acct===k}">${t}</button>`).join('')}</div>
    ${U.acct==='customer'?`${field('cname','আপনার নাম')}${field('cphone','মোবাইল নম্বর','','tel')}${field('cpw','পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)','','password')}${field('cref','রেফারেল নম্বর (থাকলে)','','tel')}${field('cshop','দোকানের আইডি (থাকলে)','','number')}${btn('register','অ্যাকাউন্ট খুলুন','','p wide')}`
    :`<p class="mut">কাগজপত্র যাচাইয়ের পর অ্যাকাউন্ট চালু হবে।</p>${shopForm()}${btn('apply','আবেদন জমা দিন','','p wide')}`}</div>${btn('login','আগেই অ্যাকাউন্ট আছে? লগইন','','link')}${back}${foot}`;
  if(U.auth==='forgot')return top+`<div class="card"><h3>পাসওয়ার্ড রিকভারি</h3>${field('rphone','আপনার অ্যাকাউন্টের মোবাইল নম্বর','','tel')}${btn('recover','রিকভারির অনুরোধ দিন','','p wide')}<p class="mut">আমরা ফোনে যাচাই করে নতুন পাসওয়ার্ড দেব। কেউ ফোনে আপনার পুরনো পাসওয়ার্ড চাইলে দেবেন না।</p></div>${btn('login','← লগইন পেজে ফিরুন','','link')}${foot}`;
  return top+`<form class="card" id="login"><h3 class="bar">লগইন করুন</h3>${field('u','মোবাইল নম্বর বা ইউজারনেম')}<label for="pw">পাসওয়ার্ড</label><div class="row nowrap"><input id="pw" type="password" autocomplete="current-password"><button type="button" data-a="showpw" aria-label="পাসওয়ার্ড দেখুন">👁</button></div>
    ${U.need2fa?codeField:''}
    <div class="row between">${box('remember','আমাকে মনে রাখুন')}${btn('forgot','পাসওয়ার্ড ভুলে গেছেন?','','link')}</div><button class="p wide">➜ লগইন</button><div class="center">অ্যাকাউন্ট নেই? ${btn('signup','সাইন আপ করুন','','link')}</div></form>${back}${foot}`;
}
/* ---- সাধারণ টুকরো ---- */
const hero=(me,extra='')=>`<div class="dash ${me.role}"><div class="row between"><b>${esc(me.name)}</b><span>${ROLE[me.role]} · ID ${me.uid}</span></div>${extra}</div>`;
const tiles=(l,a='tab')=>`<div class="tiles">${l.map(([k,i,t])=>`<button data-a="${a}" data-v="${k}"><span aria-hidden="true">${i}</span>${t}</button>`).join('')}</div>`;
const line=(a,b,c)=>`<div class="line"><span class="grow">${a}<div class="mut">${b}</div></span><b>${c}</b></div>`;
const sameDay=(a,b)=>new Date(a).toDateString()===new Date(b).toDateString();
const chips=(l,cur,a,cls='')=>`<div class="chips ${cls}">${l.map(([k,t])=>`<button data-a="${a}" data-v="${esc(k)}" aria-pressed="${k===cur}">${t}</button>`).join('')}</div>`;
const newBadge='<span class="new">NEW</span>';
const title=(t,back='home')=>`<div class="title"><button class="round" data-a="tab" data-v="${back}" aria-label="ফিরে যান">‹</button><h2>${t}</h2></div>`;
const hms=ms=>{const s=Math.max(0,Math.floor(ms/1000)),p=n=>String(n).padStart(2,'0');return `${p(Math.floor(s/3600))}:${p(Math.floor(s/60)%60)}:${p(s%60)}`};
const dtv=t=>t>Date.now()?new Date(t+6*36e5).toISOString().slice(0,16):'',dtn=v=>v?Date.parse(v+':00+06:00'):0;
const timer=end=>`<span class="timer" data-end="${+end}">${hms(end-Date.now())}</span>`;
const expiry=end=>`<div class="exp">⏱ শেষ হতে ${timer(end)}<br>শেষ তারিখ: ${new Date(+end).toLocaleString('bn-BD',{timeZone:'Asia/Dhaka',day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit'})}</div>`;
const guessOp=n=>({'017':'gp','013':'gp','018':'robi','019':'bl','014':'bl','016':'at','015':'tt'})[n.slice(0,3)];
/* ---- স্লাইডার ---- */
/* ব্যানার না থাকলেও স্লাইডার দেখায় */
const slides=()=>D.banners.length?D.banners:[{text:D.settings.company+' · নতুন অফার দেখুন',anim:'gift',link:'offers',until:0},{text:'সব সিমের মিনিট, এমবি ও কম্বো',anim:'fire',link:'offers',until:0},{text:'মোবাইল রিচার্জ করুন সহজে',anim:'storm',link:'recharge',until:0}];
const slider=()=>slides().length?`<div class="slider" id="slider"><div class="track" id="track">${slides().map((b,i)=>`<div class="slide ${b.img?'im':''}" data-i="${i}" ${b.link?`data-a="blink" data-v="${i}" role="button" tabindex="0"`:''}>${b.img?img(b.img,'',b.text):''}${b.anim?`<span class="anim ${b.anim}" aria-hidden="true">${ICON[b.anim]}</span>`:''}${b.text?`<b>${esc(b.text)}</b>`:''}${b.until>Date.now()?`<em class="count">⏱ ${timer(b.until)}</em>`:''}</div>`).join('')}</div><div class="dots">${slides().map((b,i)=>`<i data-i="${i}"></i>`).join('')}</div></div>`:'';
function slide(){const t=$('#track');const len=slides().length;if(!t||!len)return;const n=((U.slide%len)+len)%len;t.style.transform=`translate3d(-${n*100}%,0,0)`;
  for(const x of t.children)x.classList.toggle('on',+x.dataset.i===n);document.querySelectorAll('.dots i').forEach(d=>d.classList.toggle('on',+d.dataset.i===n))}
/* ---- প্যাকেজ কার্ড ---- */
const allPacks=()=>[...new Map([...D.packs,...D.areaPacks].map(p=>[p.id,p])).values()];
function card(p){const left=p.until?p.until-Date.now():0;
  return `<article class="card pack">${p.img?img(p.img,'thumb'):''}<div class="row nowrap">${opLogo(p.op)}<div class="grow"><h3>${esc(p.name)} ${p.tag?newBadge:''}</h3><div class="mut">${op(p.op)[1]} · ${p.type} · ${bn(p.days)} দিন${p.gb?' · '+bn(p.gb)+' জিবি':''}${p.min?' · '+bn(p.min)+' মিনিট':''}</div></div>${p.anim?`<span class="anim ${p.anim}" aria-hidden="true">${ICON[p.anim]}</span>`:''}</div>
  <div class="row"><span class="price">৳${bn(p.cost)}</span>${p.cost<p.price?`<s class="mut">৳${bn(p.price)}</s><span class="tag bad">ছাড়</span>`:''}${p.cashback?`<span class="tag ok">ক্যাশব্যাক ৳${bn(p.cashback)}</span>`:''}${p.deal?`<span class="tag ok">${esc(p.deal)}</span>`:''}${distTag(p.district)}</div>${left>0?expiry(p.until):''}
  <div class="row nowrap"><button class="p grow" data-a="buy" data-v="${p.id}">রিচার্জ করুন</button><button data-a="send" data-v="${p.id}">অন্যকে পাঠান</button></div></article>`}
const offerCard=o=>`<div class="card offer">${o.img?img(o.img,'thumb'):''}<span class="anim ${o.anim}" aria-hidden="true">${ICON[o.anim]}</span> <b>${esc(o.name)}</b>: ${o.op?op(o.op)[1]:'সব সিমে'} ${bn(o.pct)}% ছাড়${distTag(o.district)}${o.ends?expiry(Date.parse(o.ends+'T23:59:59+06:00')):''}</div>`;
const distTag=d=>d?` <span class="tag wait">${esc(d)}</span>`:'';
/* প্রিয় আর সাম্প্রতিক তালিকা: চাপলে ঘরে বসে, পর্দা নতুন করে আঁকা হয় না */
const buyer=()=>D.me&&(D.me.role==='customer'||D.me.role==='shop');
const favRow=f=>`<span class="fav"><button type="button" data-a="pick" data-v="${esc(f.val)}">⭐ ${esc(f.label?f.label+' · ':'')}${esc(f.val)}</button><button type="button" data-a="unfav" data-v="${f.id}" aria-label="প্রিয় থেকে সরান">✕</button></span>`;
function favInner(bill){const favs=D.me.favs.filter(f=>bill?f.kind==='bill'&&f.bill===bill:f.kind==='num'),recent=bill?[]:[...new Set(M.orders.filter(o=>o.kind==='recharge'||o.kind==='pack').map(o=>o.num))].filter(n=>!favs.some(f=>f.val===n)).slice(0,10);
  return `<div class="chips">${favs.map(favRow).join('')||'<span class="mut">এখনো কোনো প্রিয় নেই।</span>'}</div>${recent.length?`<div class="mut">সাম্প্রতিক</div><div class="chips">${recent.map(n=>`<button type="button" data-a="pick" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>`:''}<button type="button" data-a="addfav">☆ ঘরের নম্বরটা প্রিয় করুন</button>`}
const favBox=bill=>buyer()?`<details class="favbox" data-bill="${bill||''}"><summary>${bill?'প্রিয় বিল':'প্রিয় ও সাম্প্রতিক নম্বর'}</summary><div class="favin">${favInner(bill)}</div></details>`:'';
const fillFav=box=>{box.querySelector('.favin').innerHTML=favInner(box.dataset.bill)};
function earnView(){if(!EARN)return title('লাভের হিসাব','profile')+empty('আনা হচ্ছে…');
  return title('লাভের হিসাব','profile')+'<p class="mut">শুধু সম্পন্ন অর্ডার। গ্রাহকের কাছ থেকে পুরো দাম নিয়েছেন ধরে লাভ দেখানো হয়।</p>'+[['today','আজ'],['month','এই মাস'],['all','সব মিলিয়ে']].map(([k,t])=>{const x=EARN[k];return `<div class="card"><h3>${t}: লাভ ৳${bn(x.profit)}</h3><div class="mut">${bn(x.n)}টি অর্ডার · বিক্রি ৳${bn(x.sales)} · আপনার খরচ ৳${bn(x.cost)} · ক্যাশব্যাক ৳${bn(x.cashback)}</div></div>`}).join('')}
function closeView(){if(!CL)return empty('আনা হচ্ছে…');const n=CL.now,done=CL.past.find(c=>c.day===CL.day),kv=d=>[['সম্পন্ন অর্ডার',bn(d.orders)],['বিক্রি',bn(d.sales)+'৳'],['খাতায় নগদ জমা (খরচ বাদে)',bn(d.cash)+'৳'],['কেনা দাম',bn(d.cost)+'৳'],['কমিশন ও রেফারেল',bn(d.commission)+'৳'],['অন্য খরচ',bn(d.expense)+'৳'],['বাকি অর্ডার',bn(d.pendingOrders)],['বাকি টাকা জমার অনুরোধ',bn(d.pendingTopups)],['গ্রাহকদের কাছে দেনা',bn(d.owed)+'৳'],['খাতার মিল',d.balanced?'ঠিক আছে ✅':'মেলেনি ❌']].map(([a,b])=>`<div class="kv"><span class="mut">${a}</span><b>${b}</b></div>`).join('');
  return `<div class="card">${field('clday','কোন দিন',CL.day,'date')}${btn('clshow','দেখান')}</div>`+(done?`<p class="card ok">${done.day} ক্লোজ হয়েছে।</p>`:`<div class="card"><h3>${CL.day}</h3>${kv(n)}${field('clcount','আজ হাতে ও বিকাশ/নগদে আসলে কত জমা পড়েছে (ঐচ্ছিক)','','number')}${field('clnote','মন্তব্য (টাকা না মিললে কারণ)')}${btn('clsave','দিন ক্লোজ করুন','','p')}</div>`)+
    '<h2>আগের ক্লোজিং</h2>'+(CL.past.map(c=>`<details class="card"><summary>${c.day}${c.data.counted!==null?(c.data.counted===c.data.cash?' · মিলেছে':` · তফাত ${bn(c.data.counted-c.data.cash)}৳`):''}</summary>${kv(c.data)}${c.data.note?`<p>${esc(c.data.note)}</p>`:''}<div class="mut">করেছেন ${esc(c.by)} · ${when(c.at)}</div></details>`).join('')||empty('এখনো কোনো দিন ক্লোজ হয়নি।'))}
const distOpts=first=>[['',first],...Object.keys(D.divisions).map(d=>[d,d]),...D.districts.map(d=>[d,d+' জেলা'])];
const orderNote=o=>o.note?`<div class="card ok" style="margin:6px 0 0"><div class="small">আপনার কোড বা তথ্য</div><b style="overflow-wrap:anywhere">${esc(o.note)}</b></div>`:'';
const orderCard=o=>`<div class="card order ${o.status}"><div class="row between"><b>${esc(o.label)}</b><b>৳${bn(o.amt)}</b></div><div>${esc(o.num)} · <span class="tag ${o.status}">${ST[o.status]}</span></div><div class="mut">#${o.id} · ${when(o.at)}${o.cashback?' · ক্যাশব্যাক ৳'+bn(o.cashback):''}</div>${orderNote(o)}${o.kind==='pack'&&allPacks().some(p=>p.name===o.label&&p.op===o.op)?btn('again','আবার কিনুন',o.id):''}</div>`;
/* ---- হোম ---- */
function balanceCard(){const me=D.me;
  if(!me)return `<div class="balance"><div><div class="small">রিচার্জ করতে লগইন করুন</div><b>রেজিস্ট্রেশন করতে ১ মিনিট সময় লাগে</b></div><button class="signup" data-a="signup">সাইন আপ</button></div>`;
  return `<div class="balance"><div class="grow"><div class="small">মেইন ব্যালেন্স</div><div class="big">৳${bn(me.balance)}</div><div class="small">কমিশন ওয়ালেট <b>৳${bn(me.cwallet)}</b></div></div><button class="p" data-a="tab" data-v="wallet">+ অ্যাড মানি</button></div>`}
/* হোম বাটনের রং, ছবি ও অ্যানিমেশন (ওনার ঠিক করেন) */
const tileCfg=()=>{try{return JSON.parse(D.settings.tiles||'{}')}catch{return {}}};
const bright=c=>{const[r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));return .299*r+.587*g+.114*b>150};
function tile(key,attrs,icon,label,extra=''){const t=tileCfg()[key]||{},full=t.full&&t.img&&key!=='sk';
  if(t.img)icon=`<img class="${full?'tbg':'logo'} ${t.anim?'mv '+t.anim:''}" src="${fileUrl(t.img)}" alt="">`;
  else if(t.lc)icon=icon.replace(/class="logo[^"]*"( style="[^"]*")?|aria-hidden="true"/,`class="logo ${t.anim?'mv '+t.anim:''}" style="background:${esc(t.lc)}"`);
  else if(t.anim)icon=`<span class="mv ${t.anim}">${icon}</span>`;
  const style=t.bg?` style="background:${esc(t.bg)};color:${bright(t.bg)?'#06130e':'#fff'}"`:'';
  return `<button ${attrs}${style} class="${full?'full':''}">${icon}<span class="tl">${label}</span>${extra}</button>`}
const QUICK=[['recharge','📱','মোবাইল রিচার্জ'],['bill','💡','ইউটিলিটি বিল'],['ff','🔥','Free Fire'],['pubg','🎯','PUBG']];
const quick=()=>`<div class="quick">${QUICK.map(([k,i,t])=>tile(k,`data-a="quick" data-v="${k}"`,`<span aria-hidden="true">${i}</span>`,t)).join('')}</div>`;
const opGrid=()=>`<div class="ops home">${[['','সব অপারেটর'],...OPS.map(o=>[o[0],o[1]])].map(([k,t])=>tile(k||'all',`data-a="opage" data-v="${k}" aria-pressed="${U.op===k}"`,k?opLogo(k):'<span class="logo all">★</span>',t)).join('')}${tile('divisional','data-a="tab" data-v="divisional"','<span class="logo all">📍</span>','বিভাগীয় অফার')}${tile('offers','data-a="tab" data-v="offers"','<span class="logo all shine">✨</span>','নতুন অফার',newBadge)}</div>`;
const BANNER_SIZE='<div class="note">ব্যানারের মাপ: ১০০০ × ৩৭০ পিক্সেল (প্রায় ২.৭:১)। ফোনভেদে পাশ থেকে সামান্য কাটতে পারে, তাই লেখা ও লোগো মাঝখানে রাখুন। JPG/PNG নিজে থেকে ছোট হয়; GIF ১.৫ এমবির মধ্যে।</div>';
const AD_SIZE='<div class="note">বিজ্ঞাপনের মাপ: ১০০০ × ৫০০ পিক্সেল (২:১)। অন্য মাপের ছবি কেটে দেখাবে। GIF ১.৫ এমবির মধ্যে।</div>';
/* ব্যানার তালিকা: প্রতিটার নিজের ছবি আর নিজের লিংক */
const LINKS=[['','কোথাও না'],['offers','অফার'],['divisional','বিভাগীয় অফার'],['recharge','রিচার্জ'],['services','সার্ভিস'],['best','সেরা প্যাকেজ'],['url','নিচের ওয়েব লিংকে']];
const bannerRow=(b,i)=>{const web=b.link?.startsWith('https');return `<div class="card brow"><b>${bn(i+1)}. ${esc(b.text||'ছবির ব্যানার')}</b>${b.active?'':' <span class="tag bad">লুকানো</span>'}${b.until&&b.until<Date.now()?' <span class="tag wait">সময় শেষ</span>':''}${b.img?img(b.img,'bthumb',b.text):''}${pic('bim'+b.id,'ছবি বদলান')}${sel('blk'+b.id,'চাপলে কোথায় যাবে',LINKS,web?'url':b.link||'')}${field('bur'+b.id,'টার্গেট লিংক (https://…)',web?b.link:'','url')}<div class="row">${btn('bsave','ছবি ও লিংক সেভ',b.id,'p')}${btn('edit','এডিট',b.id)}${btn('del','ডিলিট','banners/'+b.id)}</div></div>`};
/* একটা লিংক লিখলে সেটাই যাবে, তালিকা থেকে "ওয়েব লিংক" না বাছলেও */
const linkOf=(pick,url)=>pick==='url'||(!pick&&url.trim())?url.trim():pick;
/* অপারেটর ও ধরন বাছাই: এমবি, মিনিট, কম্বো */
const KINDS=[['','সব ধরন'],['এমবি','এমবি'],['মিনিট','মিনিট'],['বান্ডেল','কম্বো']];
const opChips=(cur,act,all='সব সিম')=>`<div class="chips opf">${[['',all,''],...OPS].map(([k,t,c])=>`<button data-a="${act}" data-v="${k}" aria-pressed="${k===cur}"${c?` style="--c:${c}"`:''}>${k?opLogo(k):''}${t}</button>`).join('')}</div>`;
const kindBtns=()=>`<div class="kinds">${KINDS.map(([k,t])=>`<button class="k${k==='এমবি'?'mb':k==='মিনিট'?'min':k?'combo':'all'}" data-a="htype" data-v="${k}" aria-pressed="${k===(U.htype||'')}">${t}</button>`).join('')}</div>`;
const picker=()=>opChips(U.hop||'','hop')+kindBtns();
const words=p=>(p.name+' '+op(p.op)[1]+' '+p.type+(p.type==='বান্ডেল'?' কম্বো':'')+' '+p.days+' দিন '+bn(p.days)+' দিন '+p.price+' '+bn(p.price)+' '+p.district).toLowerCase();
const fits=p=>(!U.hop||p.op===U.hop)&&(!U.htype||p.type===U.htype)&&words(p).includes((U.hq||'').toLowerCase());
const searchBox=()=>`<label for="hq">অফার খুঁজুন</label><input id="hq" type="search" value="${esc(U.hq||'')}" placeholder="যেমন: ৩০ দিন, ১০০, কম্বো">`;
function homeList(){const l=allPacks().filter(fits).sort((a,b)=>(!!(b.deal||b.tag||b.cost<b.price))-(!!(a.deal||a.tag||a.cost<a.price))||b.id-a.id),camp=D.offers.filter(o=>(!U.hop||!o.op||o.op===U.hop)&&(!U.hq||o.name.toLowerCase().includes(U.hq.toLowerCase())));
  return camp.map(offerCard).join('')+(l.map(card).join('')||empty(allPacks().length?'এই বাছাইয়ে কোনো অফার নেই।':'এখনো কোনো প্যাকেজ যোগ করা হয়নি।'))}
const preview=()=>`<h2>সব অফার</h2>${searchBox()}<div id="hpick">${picker()}</div><div id="hlist">${homeList()}</div>`;
function homeView(){const me=D.me;
  let h=balanceCard()+slider()+installBtn()+(me?.mustpw?'<p class="card wait">দোকান থেকে খোলা অ্যাকাউন্ট। ব্যালেন্স ব্যবহারের আগে প্রোফাইল থেকে পাসওয়ার্ড বদলান।</p>':'')+quick()+(D.cats.length?'<button class="link" data-a="tab" data-v="services">🧩 শিক্ষা, টিকিট ও অন্যান্য সার্ভিস ›</button>':'')+opGrid()+ads();
  if(me?.role==='shop'){const t=M.orders.filter(o=>sameDay(o.at,Date.now())&&o.status!=='bad'),sum=k=>t.reduce((n,o)=>n+o[k],0);
    h+=`<div class="card"><h3>আজকের হিসাব</h3>${line('মোট বিক্রি',bn(t.length)+'টি অর্ডার','৳'+bn(sum('amt')))}${line('আমার কমিশন','প্যাকেজে '+bn(me.comm)+'%','৳'+bn(sum('amt')-sum('paid')))}${btn('tab','👥 আমার গ্রাহক','customers')}</div>`}
  const ending=M.orders.filter(o=>o.kind==='pack'&&(o.status==='ok'||o.status==='done')).map(o=>({...o,left:Math.ceil((o.at+o.days*864e5-Date.now())/864e5)})).filter(o=>o.left>=0&&o.left<=3);
  if(ending.length)h+=`<div class="card"><h3>মেয়াদ শেষ হচ্ছে</h3>${ending.map(o=>line(esc(o.label),'বাকি '+bn(o.left)+' দিন',btn('again','আবার কিনুন',o.id))).join('')}</div>`;
  return h+preview()+(me?'':btn('tab','🎧 সাহায্য দরকার? লগইন করে আলাদিনকে লিখুন','support','link'));
}
/* ---- রিচার্জ ---- */
const myNum=()=>D.me?.role==='customer'?D.me.u:'';
const recents=()=>[...new Set([...M.orders.filter(o=>o.kind==='recharge'||o.kind==='pack').map(o=>o.num),...C.map(c=>c.u),...(myNum()?[myNum()]:[])])].slice(0,30);
const numField=val=>`<label for="num">মোবাইল নম্বর (১১ সংখ্যা)</label><div class="row nowrap"><input id="num" type="tel" inputmode="numeric" maxlength="11" list="nums" autocomplete="tel" value="${esc(val)}" placeholder="01XXXXXXXXX"><button type="button" data-a="contacts" aria-label="কন্টাক্ট থেকে বাছুন">👥</button></div><datalist id="nums">${recents().map(n=>`<option value="${esc(n)}">${esc(C.find(c=>c.u===n)?.name||'')}</option>`).join('')}</datalist>
  <div class="chips">${myNum()?`<button data-a="mynum">নিজের নম্বর</button>`:''}<button data-a="othernum">অন্য নম্বর</button></div>${favBox()}`;
function rechargeView(){const cur=U.rop||U.op||'gp';
  return title('মোবাইল রিচার্জ')+`<div class="card">${numField(myNum())}<label>অপারেটর</label><div class="ops" id="ropbox">${OPS.map(o=>`<button data-a="rop" data-v="${o[0]}" aria-pressed="${cur===o[0]}">${opLogo(o[0])}${o[1]}</button>`).join('')}</div>
  <label>সংযোগের ধরন</label><div class="seg" id="postbox"><button data-a="post" data-v="" aria-pressed="true">প্রিপেইড</button><button data-a="post" data-v="1" aria-pressed="false">পোস্টপেইড</button></div>
  <div class="chips amounts">${[50,100,200,500].map(a=>`<button data-a="amount" data-v="${a}">৳${bn(a)}</button>`).join('')}</div>${field('ramt','টাকার পরিমাণ (২০ থেকে ৫০০০)','','number')}
  <p class="card wait">সিমে লোন থাকলে রিচার্জের টাকা থেকে কেটে নিতে পারে।</p>${box('loanok','আমি বুঝেছি')}<button class="p wide" data-a="recharge">এগিয়ে যান</button></div>`}
/* ---- প্যাকেজ কেনা ---- */
function buyView(p){const list=D.divisions[p.district];
  return title('অফার পাঠান',U.tab)+`<div class="card"><h3>${esc(p.name)} · ৳${bn(p.cost)}</h3><div class="mut oprow">${opLogo(p.op)}${op(p.op)[1]} · ${bn(p.days)} দিন</div>${p.until>Date.now()?expiry(p.until):''}${numField(U.other?'':myNum())}<p class="mut">নম্বরটা ${op(p.op)[1]} সিমের হতে হবে।</p>
  ${list?sel('bdist',esc(p.district)+': নম্বরটা কোন জেলার',list.map(d=>[d,d]),list.includes(U.district)?U.district:list[0]):''}${p.district?`<p class="card wait">এই অফার শুধু ${esc(p.district)}-এর জন্য। অন্য এলাকার নম্বরে নাও চলতে পারে।</p>`:''}${box('remind','মেয়াদ শেষের আগে মনে করিয়ে দিন',true)}<div class="row"><button class="p grow" data-a="order">এগিয়ে যান</button><button data-a="back">ফিরে যান</button></div></div>`}
/* ---- অফার স্ক্রিন ---- */
const TAGS=[['','সব নতুন'],['dhamaka','ধামাকা'],['cashback','ক্যাশব্যাক'],['special','স্পেশাল']];
function offersView(){const l=newOffers();
  return title('নতুন অফার '+newBadge)+searchBox()+picker()+chips(TAGS,U.tag,'tag')+`<div id="olist">${offerList(l)}</div>`+`<div class="row">${btn('opage','সব প্যাকেজ','')}${btn('tab','⭐ সেরা প্যাকেজ খুঁজুন','best')}</div>`}
const offerList=l=>(U.tag?'':D.offers.filter(o=>(!U.hop||!o.op||o.op===U.hop)&&(!U.hq||o.name.toLowerCase().includes(U.hq.toLowerCase()))).map(offerCard).join(''))+(l.map(card).join('')||empty('এই ট্যাবে এখন কোনো অফার নেই।'));
const newOffers=()=>allPacks().filter(fits).filter(p=>U.tag?p.tag===U.tag:(p.tag||p.deal||p.cost<p.price)).sort((a,b)=>(a.until||9e15)-(b.until||9e15));
/* বিভাগ বা জেলার প্রথম কয়েক অক্ষর */
const areaNames=()=>[...Object.keys(D.divisions),...D.districts];
const areaHits=t=>{const x=t.trim().normalize();return x?areaNames().filter(a=>a.normalize().startsWith(x)).slice(0,8):[]};
const areaFits=p=>{if(!U.area)return true;const inside=(a,d)=>a===d||!!D.divisions[a]?.includes(d);return inside(p.district,U.area)||inside(U.area,p.district)};
function divisionalView(){
  return title('বিভাগীয় অফার')+`<div class="card"><label for="aq">বিভাগ বা জেলা (২-৩ অক্ষর লিখুন)</label><input id="aq" autocomplete="off" placeholder="যেমন: রাজ, কুমি" value="${esc(U.area)}"><div class="chips" id="ahits"></div>${U.area?btn('area','✕ সব এলাকা',''):chips(Object.keys(D.divisions).map(d=>[d,d.replace(' বিভাগ','')]),U.area,'area','divf')}
  ${opChips(U.op,'sim','সব')}${kindBtns()}<label for="max">বাজেট: ৳<b id="maxv">${bn(U.max)}</b> পর্যন্ত</label><input id="max" type="range" min="20" max="2000" step="10" value="${U.max}"><label for="q">কীওয়ার্ড</label><input id="q" value="${esc(U.q)}" placeholder="যেমন: মিনিট, ৩০ দিন"></div><div id="list"></div>`}
function packsView(){return title(U.op?op(U.op)[1]+' অফার':'সব অফার')+opChips(U.op,'sim','সব')+kindBtns()+D.offers.filter(o=>!U.op||!o.op||o.op===U.op).map(offerCard).join('')+
  `<div class="card">${distPick()}<label for="q">খুঁজুন</label><input id="q" value="${esc(U.q)}"><label for="max">বাজেট: ৳<b id="maxv">${bn(U.max)}</b> পর্যন্ত</label><input id="max" type="range" min="20" max="2000" step="10" value="${U.max}"></div><div id="list"></div>`}
const distPick=()=>`<label for="district">আপনার জেলা (নাম লিখুন বা বেছে নিন)</label><input id="district" list="dlist" autocomplete="off" value="${esc(U.district)}" placeholder="যেমন: ঢাকা"><datalist id="dlist">${D.districts.map(d=>`<option value="${d}">`).join('')}</datalist>${U.district?btn('nodist','জেলা মুছুন'):''}`;
/* পুরো নাম, অথবা শুরুর অক্ষর যদি একটাই জেলার সাথে মেলে */
function findDist(text,partial){const t=text.trim().normalize();if(!t)return '';const all=D.districts.filter(d=>d.normalize().startsWith(t));
  return all.find(d=>d.normalize()===t)||(partial&&all.length===1?all[0]:null)}
function setDist(d){if(d===U.district)return;store('district',d);U.district=d;U.msg='';act(()=>{})}
function list(){
  const el=$('#list');if(!el)return;const q=U.q.toLowerCase(),div=U.tab==='divisional';
  const fits=p=>(!U.op||p.op===U.op)&&(!U.htype||p.type===U.htype)&&p.cost<=U.max&&words(p).includes(q);
  const l=(div?D.areaPacks.filter(areaFits):D.packs).filter(fits).sort((a,b)=>a.cost-b.cost);
  el.innerHTML=l.map(card).join('')||empty('এই খোঁজে কোনো অফার নেই।');
}
function bestList(){const b=U.best,score=p=>(b.need==='gb'?p.gb:b.need==='min'?p.min:p.gb*100+p.min)/p.cost;
  const l=D.packs.filter(p=>p.cost<=b.bud&&p.days>=b.days&&score(p)>0).sort((a,c)=>score(c)-score(a)).slice(0,3);
  return l.map(card).join('')||empty('এই চাহিদায় কোনো প্যাকেজ নেই।')}
const bestView=()=>title('সেরা প্যাকেজ','offers')+`<div class="card">${field('bbud','বাজেট (টাকা)',U.best?.bud??300,'number')}${field('bdays','কমপক্ষে কত দিন মেয়াদ',U.best?.days??7,'number')}${sel('bneed','কী বেশি দরকার',[['gb','ইন্টারনেট'],['min','মিনিট'],['both','দুটোই']],U.best?.need)}${btn('best','খুঁজে দিন','','p')}</div>`+(U.best?bestList():'');
/* ---- ইউটিলিটি বিল ---- */
const BILLS=[['electric','⚡','বিদ্যুৎ'],['gas','🔥','গ্যাস'],['water','💧','পানি'],['dish','🌐','ইন্টারনেট ও টিভি'],['phone','☎️','টেলিফোন'],['other','🧾','অন্যান্য']];
function billView(){const b=BILLS.find(x=>x[0]===U.bill);
  if(D.settings.bills!=='1')return title('ইউটিলিটি বিল')+empty('বিল সেবা এখন বন্ধ আছে।');
  if(!b)return title('ইউটিলিটি বিল')+tiles(BILLS,'bill')+btn('tab','অন্যান্য সার্ভিস ›','services','link');
  return title(b[2]+' বিল','bill')+`<div class="card">${field('bnum','গ্রাহক বা মিটার নম্বর (ইংরেজিতে)')}${favBox(U.bill)}${field('ramt','বিলের টাকা','','number')}<p class="mut">নম্বর আর টাকা বিলের কাগজের সাথে মিলিয়ে নিন। আমাদের স্টাফ জমা দেওয়ার পর রসিদে "সম্পন্ন" দেখাবে।</p><button class="p wide" data-a="paybill">এগিয়ে যান</button></div>`}
/* ---- সার্ভিস ও গেম ---- */
const svcPrice=x=>x.price?'৳'+bn(x.price+x.fee):'৳'+bn(x.minamt)+'–'+bn(x.maxamt)+(x.fee?' + চার্জ ৳'+bn(x.fee):'');
const GAME={ff:/free\s*fire|ফ্রি\s*ফায়ার/i,pubg:/pubg|পাবজি/i};
const svcRow=x=>`<div class="card row nowrap">${x.img?img(x.img,'logo'):''}<div class="grow"><b>${esc(x.name)}</b><div class="mut">${svcPrice(x)}</div></div>${btn('svc','কিনুন',x.id,'p')}</div>`;
function servicesView(){
  const x=D.services.find(x=>x.id===U.svc),cat=D.cats.find(c=>c.id===(x?x.cat:U.cat)),note=cat?.note?`<p class="card wait">${esc(cat.note)}</p>`:'';
  if(x)return title(esc(x.name),'services')+note+`<div class="card">${x.img?img(x.img,'thumb'):''}${x.descr?`<p class="mut">${esc(x.descr)}</p>`:''}<div class="price">${svcPrice(x)}</div>${field('svnum',esc(x.field))}${x.price?'':field('svamt','কত টাকা','','number')}<p class="mut">তথ্যটা ভালোভাবে মিলিয়ে নিন। ভুল আইডিতে পাঠানো হলে ফেরত আনা যায় না।</p><button class="p wide" data-a="svcorder">এগিয়ে যান</button></div>`;
  if(U.game){const l=D.services.filter(s=>GAME[U.game].test(s.name));return title(U.game==='ff'?'Free Fire টপ-আপ':'PUBG টপ-আপ')+(l.map(svcRow).join('')||empty('এই গেমের টপ-আপ এখনো যোগ করা হয়নি।'))}
  if(cat)return title(esc(cat.name),'services')+note+D.services.filter(x=>x.cat===cat.id).map(svcRow).join('');
  return title('সার্ভিস')+(D.cats.length?tiles(D.cats.map(c=>[c.id,c.name==='গেম টপ-আপ'?'🎮':'🧩',esc(c.name)]),'cat'):empty('এখনো কোনো সার্ভিস যোগ করা হয়নি।'));
}
/* ---- ওয়ালেট, হিস্ট্রি, প্রোফাইল ---- */
function walletView(){const me=D.me,s=D.settings,m=PAY.filter(x=>s[x[0]]);
  return `<div class="card"><h3>অ্যাড মানি</h3>${m.length?`${m.map(x=>`<div class="payrow">${s['paylogo_'+x[0]]?img(s['paylogo_'+x[0]],'logo paylogo',x[1]):`<span class="logo paylogo">${x[1][0]}</span>`}<div class="grow">${x[1]}${s['ptype_'+x[0]]?` <span class="tag">${PTYPE.find(t=>t[0]===s['ptype_'+x[0]])[1]}</span>`:''}<br><b class="payno">${esc(s[x[0]])}</b></div></div>`).join('')}<p class="mut">ওপরের নম্বরে টাকা দিন, তারপর ট্রানজেকশন আইডি জমা দিন। যাচাইয়ের পর ব্যালেন্স যোগ হবে।</p>${sel('method','মাধ্যম',m)}${field('tamt','কত টাকা দিয়েছেন','','number')}${field('trx','ট্রানজেকশন আইডি')}${pic('shot','পেমেন্টের স্ক্রিনশট (ঐচ্ছিক)')}${btn('topup','জমা দিন','','p')}`:'<p class="mut">পেমেন্ট নম্বর এখনো যোগ করা হয়নি।</p>'}</div>`+M.topups.map(x=>`<div class="card order ${x.status}">৳${bn(x.amt)} · ${esc(x.trx)} · <b>${{wait:'যাচাই চলছে',ok:'যোগ হয়েছে',bad:'বাতিল'}[x.status]}</b></div>`).join('')}
const ledgerView=()=>M.ledger.map(l=>`<div class="card"><b>${l.amt>0?'+':''}৳${bn(l.amt)}</b> · ${esc(l.note)}<div class="mut">বাকি ৳${bn(l.bal)} · ${when(l.at)}</div></div>`).join('')||empty('এখনো কোনো লেনদেন নেই।');
const historyView=()=>`<h2>হিস্ট্রি</h2><div class="seg"><button data-a="hist" data-v="" aria-pressed="${!U.hist}">অর্ডার</button><button data-a="hist" data-v="money" aria-pressed="${!!U.hist}">টাকার হিসাব</button></div>`+(U.hist?ledgerView():M.orders.map(orderCard).join('')||empty('এখনো কোনো অর্ডার নেই।'));
const passwordCard=n=>`<details class="card"><summary>পাসওয়ার্ড বদলান</summary>${field('old','পুরনো পাসওয়ার্ড','','password')}${field('newpw',`নতুন পাসওয়ার্ড (কমপক্ষে ${n} অক্ষর)`,'','password')}${btn('chpw','বদলান')}</details>`;
const pinFields=()=>`${field('pinpw','লগইন পাসওয়ার্ড','','password')}<label for="newpin">নতুন PIN (৪ থেকে ৬ সংখ্যা)</label><input id="newpin" type="password" inputmode="numeric" maxlength="6" autocomplete="off">`;
function profileView(){const me=D.me,s=D.settings;
  return `<div class="card row nowrap"><span class="avatar big">${esc([...me.name][0]||'?')}</span><div class="grow"><b>${esc(me.name)}</b><div class="mut">${ROLE[me.role]} · ID ${me.uid} · ${esc(me.u)}</div></div></div>`+
  `<div class="card"><h3>কমিশন ওয়ালেট: ৳${bn(me.cwallet)}</h3><p class="mut">কমিশন, রেফারেল আর ক্যাশব্যাক এখানে জমা হয়।</p>${me.cwallet>0?(me.hasPin?`${field('mamt','মেইন ব্যালেন্সে কত নেবেন','','number')}<label for="mpin">PIN</label><input id="mpin" type="password" inputmode="numeric" maxlength="6">${btn('move','মেইন ব্যালেন্সে নিন','','p')}`:'<p class="mut">টাকা নিতে আগে PIN সেট করুন।</p>'):''}</div>`+
  `<details class="card"><summary>${me.hasPin?'PIN বদলান বা ভুলে গেছেন':'লেনদেনের PIN সেট করুন'}</summary>${pinFields()}${btn('setpin','PIN সেভ করুন','','p')}</details>`+
  `<div class="card">${sel('myarea','আমার জেলা',[['','বেছে নিন'],...D.districts.map(d=>[d,d])],me.area)}${btn('savearea','জেলা সেভ')}</div>`+
  tiles([...(me.role==='shop'?[['earn','💹','লাভের হিসাব']]:[]),['wallet','➕','অ্যাড মানি'],['services','🧩','সার্ভিস'],['notes','🔔','নোটিফিকেশন'],['support','🪔','সাপোর্ট'],...(me.role==='shop'?[['customers','👥','আমার গ্রাহক']]:[])])+
  (me.role==='customer'&&(+s.refBonus||+s.refNew)?`<p class="card">বন্ধুকে বলুন অ্যাকাউন্ট খোলার সময় আপনার নম্বর <b>${esc(me.u)}</b> দিতে। তার প্রথম অর্ডার সম্পন্ন হলে আপনি ৳${bn(s.refBonus)}${+s.refNew?`, সে ৳${bn(s.refNew)}`:''} পাবেন।</p>`:'')+
  backupCard()+securityCard()+passwordCard(me.role==='customer'?6:8)+btn('logout','লগআউট')}
const customersView=()=>title('আমার গ্রাহক')+`<p class="mut">আপনার দোকানের আইডি <b>${D.me.uid}</b>। গ্রাহক সাইন আপে এই আইডি দিলে আপনার তালিকায় আসবে।</p><details class="card"><summary>নতুন গ্রাহক যোগ করুন</summary>${field('nname','গ্রাহকের নাম')}${field('nphone','মোবাইল নম্বর','','tel')}${field('npass','অস্থায়ী পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)')}${btn('addc','যোগ করুন','','p')}</details>${field('nq','নাম, আইডি বা নম্বর দিয়ে খুঁজুন',U.nq)}<div id="people">`+C.map(x=>`<div class="card" data-find="${esc((x.name+' '+x.u+' '+x.uid).toLowerCase())}"><b>${esc(x.name)}</b> · ID ${x.uid}<div class="mut">${esc(x.u)} · ${when(x.at)}</div>${x.orders.map(o=>line(esc(o.label),'৳'+bn(o.amt),ST[o.status])).join('')}</div>`).join('')+'</div>'+(C.length?'':empty('এখনো কোনো গ্রাহক নেই।'));
function userView(){const me=D.me,t=U.tab;
  if(U.buy){const p=allPacks().find(p=>p.id===U.buy);if(p)return buyView(p)}
  const views={...(me?.role==='shop'?{earn:earnView}:{}),recharge:rechargeView,bill:billView,services:servicesView,offers:offersView,divisional:divisionalView,packs:packsView,best:bestView};
  if(views[t])return views[t]();
  if(me){if(t==='wallet')return title('অ্যাড মানি')+walletView();if(t==='history')return historyView();if(t==='profile')return profileView();if(t==='notes')return notesView();if(t==='support')return title('আলাদিন সাপোর্ট')+genie()+ticketView(false);if(t==='customers'&&me.role==='shop')return customersView()}
  return homeView();
}
const shopForm=()=>`${field('sname','দোকানের নাম')}${field('sowner','মালিকের নাম')}${field('sphone','মোবাইল নম্বর (এটাই ইউজারনেম)','','tel')}${field('spw','পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)','','password')}${pic('logo','দোকানের লোগো (ঐচ্ছিক)')}${pic('trade','ট্রেড লাইসেন্স')}${pic('shop','দোকানের ছবি')}${pic('front','আইডি কার্ড, সামনের পাশ')}${pic('back','আইডি কার্ড, পেছনের পাশ')}${pic('self','মালিকের ছবি')}`;
/* ---- নিচের মেনু, আলাদিন, থিম ---- */
function chrome_(){const me=D.me,staff=!!A,authing=!me&&U.tab==='auth',show=!staff&&!authing;
  const items=me?.role==='agent'?[['home','🏠','হোম'],['shops','🏪','দোকান'],['history','🧾','হিস্ট্রি'],['profile','👤','প্রোফাইল']]:[['home','🏠','হোম'],['offers','🎁','অফার'],['history','🧾','হিস্ট্রি'],['profile','👤','প্রোফাইল']];
  $('#nav').hidden=!show;$('#nav').innerHTML=items.map(([k,i,t])=>`<button data-a="nav" data-v="${k}" aria-pressed="${U.tab===k}"><span aria-hidden="true">${i}</span>${t}</button>`).join('');
  const f=$('#fab');f.hidden=!show||U.tab==='support';const s=D.settings;f.classList.toggle('pic',!!s.suppicon);f.innerHTML=(s.suppicon?img(s.suppicon,'',''):'<span class="lamp" aria-hidden="true">🪔</span>')+'<small>আলাদিন</small>';
  document.body.classList.toggle('member',show);document.body.dataset.page=staff?'admin':authing?'auth':U.buy?'form':U.tab}
function applyTheme(s){const r=document.documentElement,hex=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),lum=c=>{const[a,b,d]=hex(c);return .299*a+.587*b+.114*d};
  for(const [k,v] of [['--bg-primary','th_bg'],['--surface-glass','th_surface'],['--accent-primary','th_accent'],['--accent-secondary','th_accent2'],['--text-primary','th_text'],['--border-glow','th_glow']])r.style.setProperty(k,s[v]);
  r.style.setProperty('--on-accent',lum(s.th_accent)>150?'#06130e':'#fff');r.style.colorScheme=lum(s.th_bg)>140?'light':'dark'}
/* ---- পেমেন্টের ধাপ: যাচাই → PIN → প্রসেসিং → রসিদ ---- */
let pending=null;
const closeSheet=()=>{$('#sheet').hidden=true;$('#sheet').innerHTML='';pending=null};
function openSheet(html){const s=$('#sheet');s.innerHTML=`<div class="panel" role="dialog" aria-modal="true">${html}</div>`;s.hidden=false}
function confirmPay(body,rows,total,walletDefault){const me=D.me,shop=me.role==='shop';pending={body,total,rows};
  openSheet(`<h3>যাচাই করুন</h3>${rows.map(([a,b])=>`<div class="kv"><span class="mut">${a}</span><b class="oprow">${a==='অপারেটর'&&body.op_?opLogo(body.op_):''}${esc(b)}</b></div>`).join('')}
  ${body.kind==='pack'?'<p class="card wait loanwarn" role="alert">⚠️ সতর্কতা: আপনার সিমে লোন বা বকেয়া থাকলে পরবর্তীতে রিচার্জ বা ব্যালেন্স থেকে তা কেটে নিতে পারে। কেনার আগে সিমে লোন আছে কি না যাচাই করুন।</p>':''}
  ${shop?`<p class="mut">দোকানের ব্যালেন্স ৳${bn(me.balance)} থেকে কাটবে (কমিশন বাদ দিয়ে)।</p>`:box('wallet',`মেইন ব্যালেন্স থেকে দেব (৳${bn(me.balance)})`,walletDefault&&me.balance>=total)}${!shop&&me.balance<total?'<p class="card wait">ব্যালেন্সে যথেষ্ট টাকা নেই। টিক ছাড়া অর্ডার দিলে পেমেন্ট বাকি থাকবে, অথবা আগে অ্যাড মানি করুন।</p>':''}
  <div id="pinbox">${me.hasPin?`<label for="pin">আপনার PIN</label><input id="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off">`:`<p class="card wait">প্রথমবার: একটা PIN সেট করুন।</p>${pinFields()}`}</div>
  <div class="err" id="serr" role="alert"></div><div class="row"><button class="p grow" data-a="confirm">নিশ্চিত করুন</button><button data-a="close">বাতিল</button></div>`);
  syncPin()}
const syncPin=()=>{const b=$('#pinbox');if(b)b.hidden=D.me.role!=='shop'&&!ck('wallet')};
const receipt=(o,rows)=>{lastReceipt={o,rows};openSheet(`<div class="stamp ${o.status}">${o.status==='done'?'✓':o.status==='bad'?'✕':'⏳'}</div><h3 class="center">${{wait:'অর্ডার জমা হয়েছে, পেমেন্ট বাকি',ok:'অর্ডার জমা ও পরিশোধ হয়েছে',done:'সম্পন্ন হয়েছে',bad:'বাতিল হয়েছে'}[o.status]}</h3><div class="kv"><span class="mut">রসিদ নম্বর</span><b>#${o.id}</b></div>${rows.map(([a,b])=>`<div class="kv"><span class="mut">${a}</span><b>${esc(b)}</b></div>`).join('')}${orderNote(o)}${o.status==='wait'?`<p class="card wait">${esc(D.settings.paynote||'আমরা যোগাযোগ করে পেমেন্টের নিয়ম জানাব।')}</p>`:''}${o.status==='ok'?'<p class="mut center">সার্ভিস পৌঁছালে "সম্পন্ন" দেখাবে ও নোটিফিকেশন পাবেন।</p>':''}<button class="p wide" data-a="close">ঠিক আছে</button><button class="wide" data-a="share">📤 রসিদ শেয়ার করুন</button>`)};
let lastReceipt=null;
async function confirmStep(){if(!pending)return;const{body,rows,total}=pending,me=D.me,wallet=me.role==='shop'||ck('wallet'),err=m=>{const e=$('#serr');if(e)e.textContent=m};
  let pin=v('pin');
  try{if(wallet&&!me.hasPin){pin=v('newpin');await api('pin','POST',{pw:v('pinpw'),pin});me.hasPin=true;$('#pinbox').innerHTML=`<input id="pin" type="password" value="${esc(pin)}" aria-label="PIN">`}}catch(e){return err(e.message)}
  const keep=$('#sheet').innerHTML,vals={pin,wallet};
  $('#sheet .panel').innerHTML='<div class="spinner"></div><h3 class="center">প্রসেসিং হচ্ছে…</h3>';
  let r;try{r=await api('orders','POST',{...body,wallet,pin,price:total})}catch(e){if(e.message.startsWith('দাম বদলে')){closeSheet();U.buy=null;U.dirty=false;await load().catch(()=>{});$('#err').textContent=e.message;$('#err').scrollIntoView({block:'nearest'});return}$('#sheet').innerHTML=keep;if($('#pin'))$('#pin').value='';if($('#wallet'))$('#wallet').checked=vals.wallet;return err(e.message)}
  pending=null;store('orders',[r.token,...(store('orders')||[])].slice(0,30));U.buy=null;U.svc=null;U.dirty=false;
  const get=async()=>(await api('track','POST',{tokens:[r.token]})).orders.find(o=>o.id===r.id);
  let o=await get().catch(()=>null)||{id:r.id,status:wallet?'ok':'wait'};receipt(o,rows);await load().catch(()=>{});
  for(let i=0;i<3&&o.status==='ok';i++){await new Promise(s=>setTimeout(s,2000));if($('#sheet').hidden)return;o=await get().catch(()=>o)||o;if(o.status!=='ok')receipt(o,rows)}}
/* ---- বিজ্ঞাপন, নোটিফিকেশন, সাপোর্ট ---- */
const bell=()=>`<button id="bell" data-a="tab" data-v="notes" aria-label="নোটিফিকেশন">🔔${N.unread?' '+bn(N.unread):''}</button>`;
const ads=()=>D.ads.length?`<div class="adbox"><div class="small mut">বিজ্ঞাপন</div><div class="ads" id="ads">${D.ads.map(a=>{const inner=`${a.img?img(a.img,'adimg',a.title):''}<b>${esc(a.title)}</b><div class="mut">${esc(a.company)}${a.descr?' · '+esc(a.descr):''}</div>`;
  return a.url?`<a class="card ad" data-ad="${a.id}" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer sponsored">${inner}</a>`:`<div class="card ad" data-ad="${a.id}">${inner}</div>`}).join('')}</div></div>`:'';
const viewed=new Set();
function seeAds(){const ids=[...document.querySelectorAll('[data-ad]')].map(x=>+x.dataset.ad).filter(i=>!viewed.has(i));if(!ids.length||A)return;ids.forEach(i=>viewed.add(i));api('ads/view','POST',{ids}).catch(()=>{})}
const notesView=()=>'<h2>নোটিফিকেশন</h2>'+(N.list.map(n=>`<div class="card ${n.fresh?'ok':''}"><b>${esc(n.title)}</b><div style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(n.body)}</div><div class="small">${when(n.at)}</div></div>`).join('')||empty('এখনো কোনো নোটিফিকেশন নেই।'));
const TS={open:['wait','উত্তরের অপেক্ষায়'],answered:['ok','উত্তর দেওয়া হয়েছে'],closed:['done','বন্ধ']};
const tsTag=t=>`<span class="tag ${TS[t.status][0]}">${TS[t.status][1]}</span>`;
function ticketView(staff){
  const t=T.find(t=>t.id===U.ticket),who=x=>staff?`${esc(x.name||x.u)} · ${ROLE[x.role]||''} ${x.uid?'ID '+x.uid:''}`:'';
  if(t)return btn('topen','← সব টিকিট','','link')+`<div class="card"><h3>#${t.id} ${esc(t.subject)}</h3>${tsTag(t)}${t.ord?` <span class="mut">অর্ডার #${t.ord}</span>`:''}${staff?`<div class="mut">${who(t)} · ${esc(t.u)}</div>`:''}</div>`+t.msgs.map(m=>`<div class="card ${m.staff?'ok':''}"><div class="small">${m.staff?'সাপোর্ট'+(staff?' · '+esc(m.by):''):staff?'গ্রাহক':'আপনি'} · ${when(m.at)}</div><div style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(m.text)}</div>${m.file?(m.ftype==='video/mp4'?`<video class="attach" controls preload="metadata" src="${fileUrl(+m.file)}"></video>`:`<a href="${fileUrl(+m.file)}" target="_blank">${img(m.file,'attach','সংযুক্ত ছবি')}</a>`):''}</div>`).join('')+
    `<div class="card"><label for="treply">${t.status==='closed'?'আবার লিখলে টিকিট খুলে যাবে':'উত্তর লিখুন'}</label><textarea id="treply" rows="3" maxlength="1000"></textarea>${attachField()}<div class="row">${btn('treply','পাঠান',t.id,'p')}${t.status!=='closed'?btn('tclose','সমাধান হয়েছে, বন্ধ করুন',t.id):''}</div></div>`;
  const list=T.map(t=>`<div class="card row"><div class="grow"><b>#${t.id} ${esc(t.subject)}</b><div class="mut">${staff?who(t)+' · ':''}${when(t.updated)}</div>${tsTag(t)}</div>${btn('topen','খুলুন',t.id)}</div>`).join('')||empty('এখনো কোনো টিকিট নেই।');
  if(staff)return list;
  return `<p class="mut">${ROLE[D.me.role]} · ID ${D.me.uid} নিজে থেকেই যুক্ত হবে। সরাসরি সাপোর্ট ডেস্কে যায়।</p><details class="card" ${T.length?'':'open'}><summary>নতুন সমস্যা জানান</summary>${field('tsub','বিষয়')}${sel('tord','কোন অর্ডার নিয়ে (ঐচ্ছিক)',[['','কোনো অর্ডার না'],...M.orders.slice(0,20).map(o=>[o.id,`#${o.id} ${o.label}`])])}<label for="ttext">বিস্তারিত</label><textarea id="ttext" rows="4" maxlength="1000"></textarea>${attachField()}<p class="mut">পাসওয়ার্ড, পিন বা OTP কখনো লিখবেন না।</p>${btn('tnew','পাঠান','','p')}</details>`+list;
}
const genie=()=>`<div class="genie card">${D.settings.suppicon?img(D.settings.suppicon,'botpic','আলাদিন'):'<div class="spirit" aria-hidden="true"><i></i><span>🧞</span><b>🪔</b></div>'}<p>বলুন! আপনাকে কিভাবে সহযোগিতা করতে পারি?</p></div>`;
const attachField=()=>`<label for="tfile">ছবি (JPG/PNG) বা ছোট ভিডিও (MP4, ৮ এমবি পর্যন্ত)</label><input id="tfile" type="file" accept="image/jpeg,image/png,video/mp4"><div id="tprev"></div><progress id="tprog" max="100" value="0" hidden></progress>`;
let attach=null;
/* আপলোডের অগ্রগতি দেখাতে XHR */
const upload=(url,body)=>new Promise((res,rej)=>{const x=new XMLHttpRequest(),bar=$('#tprog');x.open('POST','/api/'+url);x.setRequestHeader('Content-Type','application/json');
  if(body.file&&bar){bar.hidden=false;x.upload.onprogress=e=>{if(e.lengthComputable)bar.value=e.loaded*100/e.total}}
  x.onload=()=>{let j={};try{j=JSON.parse(x.responseText)}catch{}x.status<300?res(j):rej(new Error(j.error||'পাঠানো যায়নি।'))};x.onerror=()=>rej(new Error('নেটওয়ার্ক সমস্যা।'));x.send(JSON.stringify(body))});
const AUDN=[['all','সবাই'],['guest','লগইন ছাড়া দর্শক'],['customer','গ্রাহক'],['shop','দোকান'],['agent','এজেন্ট'],['staff','স্টাফ']];
/* ---- নিরাপত্তা ও রিপোর্ট ---- */
const loginList=()=>SEC?.logins.map(l=>`<div class="line"><span class="grow">${l.ok?'✅ লগইন':'❌ ভুল চেষ্টা'}<div class="mut" style="overflow-wrap:anywhere">${when(l.at)} · ${esc(l.ip)}<br>${esc(l.device)}</div></span></div>`).join('')||'<p class="mut">এখনো কিছু নেই।</p>';
const backupCard=()=>SEC&&D.me?.role==='owner'?`<div class="card"><h3>ডাটার ব্যাকআপ</h3>${SEC.noSecret?'<p class="card wait">হোস্টিংয়ে APP_SECRET দেওয়া নেই। তাই API ও দুই ধাপের গোপন key ডাটাবেজে খোলা থাকে।</p>':''}<p class="mut">ফাইলে সবার তথ্য আর কাগজের ছবি থাকে। কাউকে দেবেন না। সপ্তাহে অন্তত একবার নামান।</p>${field('bkpw','পাসওয়ার্ড','','password')}${SEC.twofa?field('bkcode','৬ সংখ্যার কোড'):''}${btn('backup','⬇ ব্যাকআপ নামান','','p')}</div>`:'';
const securityCard=()=>SEC?`<details class="card"><summary>লগইনের ইতিহাস ও ডিভাইস</summary><p class="mut">এখন ${bn(SEC.sessions)}টি জায়গায় লগইন আছে।</p>${btn('logoutall','সব ডিভাইস থেকে লগআউট')}${loginList()}</details>`:'';
function twofaCard(){if(!SEC)return '';
  if(U.codes)return `<div class="card ok"><h3>ব্যাকআপ কোড, এখনই লিখে রাখুন</h3><p class="mut">ফোন হারালে কোডের জায়গায় এর একটা দেবেন। প্রতিটা একবার চলে। এগুলো আর দেখানো হবে না।</p><textarea rows="8" readonly>${U.codes.join('\n')}</textarea>${btn('codesdone','লিখে রেখেছি','','p')}</div>`;
  if(SEC.twofa)return `<div class="card"><h3>দুই ধাপে লগইন: চালু ✅</h3><p class="mut">ব্যাকআপ কোড বাকি ${bn(SEC.backupLeft)}টি।</p><details><summary>বন্ধ করুন</summary>${field('tfpw','পাসওয়ার্ড','','password')}${field('tfcode','৬ সংখ্যার কোড')}${btn('tfoff','বন্ধ করুন')}</details></div>`;
  if(U.setup)return `<div class="card"><h3>দুই ধাপে লগইন চালু করুন</h3><p>১. ফোনে Google Authenticator খুলে "+" চাপুন, "Enter a setup key" বাছুন।<br>২. নিচের key দিন (Time based)।</p><input readonly value="${U.setup.secret.match(/.{1,4}/g).join(' ')}" aria-label="setup key"><p><a href="${esc(U.setup.uri)}">এই ফোনে অ্যাপ থাকলে এখানে চাপুন</a></p>${field('tfcode','৩. অ্যাপে যে ৬ সংখ্যা দেখাচ্ছে')}${btn('tfon','চালু করুন','','p')}</div>`;
  return `<div class="card"><h3>দুই ধাপে লগইন: বন্ধ</h3><p class="mut">চালু করলে পাসওয়ার্ড চুরি হলেও কেউ ঢুকতে পারবে না।</p>${field('tfpw','আপনার পাসওয়ার্ড','','password')}${btn('tfstart','শুরু করুন','','p')}</div>`}
const repQuery=()=>new URLSearchParams(Object.fromEntries(Object.entries(U.rf).filter(x=>x[1])));
function reportView(){if(!REP)return empty('রিপোর্ট আনা হচ্ছে…');const f=U.rf,t=REP.total,c=REP.company,q=repQuery().toString(),card=(n,v)=>`<div class="card"><div class="mut">${n}</div><div class="price">${bn(v)}৳</div></div>`;
  return `<div class="card noprint">${field('rfrom','কোন তারিখ থেকে',f.from||'','date')}${field('rto','কোন তারিখ পর্যন্ত',f.to||'','date')}${sel('rfop','অপারেটর',[['','সব'],...OPS.map(o=>[o[0],o[1]])],f.op||'')}${sel('rfst','অবস্থা',[['','সব'],...Object.entries(ST)],f.status||'')}${sel('rfarea','জেলা বা বিভাগ',distOpts('সব'),f.area||'')}${field('rfwho','এজেন্ট বা দোকানের আইডি/নম্বর (ঐচ্ছিক)',f.who||'')}${btn('rrun','দেখান','','p')}
    <div class="row"><a class="btnlink" href="/api/report.xlsx?${q}">⬇ Excel</a><a class="btnlink" href="/api/report.csv?${q}">⬇ CSV</a>${btn('print','🖨 প্রিন্ট / PDF')}</div></div>
    <h2>বাছাই করা অর্ডার</h2><p class="mut">${esc(D.settings.company)} · ${f.from||'শুরু'} থেকে ${f.to||'আজ'} · মোট ${bn(t.count)}টি, সম্পন্ন ${bn(t.done)}টি। টাকার হিসাব শুধু সম্পন্ন অর্ডারের।</p><div class="stats">${card('বিক্রি',t.sales)}${card('কেনা দাম',t.cost)}${card('কমিশন ও ক্যাশব্যাক',t.commission+t.cashback)}${card('লাভ',t.profit)}</div>
    <h2>এলাকা অনুযায়ী</h2><div class="scroll"><table><tr><th>জেলা</th><th>সম্পন্ন</th><th>বিক্রি</th><th>লাভ</th></tr>${REP.areas.map(x=>`<tr><td>${esc(x.area)}</td><td>${bn(x.done)}</td><td>${bn(x.sales)}</td><td>${bn(x.profit)}</td></tr>`).join('')}</table></div>
    <h2>পুরো কোম্পানি (হিসাবের খাতা)</h2><p class="mut">এখানে টাকা পাওয়ার সাথে সাথেই বিক্রি ধরা হয় (পেন্ডিং অর্ডারও), আর কেনা দাম ধরা হয় অর্ডার সম্পন্ন হলে। তাই উপরের হিসাবের সাথে না মিলতে পারে।</p><div class="stats">${card('বিক্রি',c.sales)}${card('খরচ',c.expense)}${card('রেফারেল',c.referral)}${card('আসল লাভ',c.profit)}</div>
    <div class="scroll"><table><tr><th>#</th><th>তারিখ</th><th>নম্বর</th><th>বিবরণ</th><th>টাকা</th><th>অবস্থা</th></tr>${REP.rows.slice(0,200).map(o=>`<tr><td>${o.id}</td><td>${new Date(o.at).toLocaleDateString('bn-BD')}</td><td>${esc(o.num)}</td><td>${esc(o.label)}</td><td>${bn(o.amt)}</td><td>${ST[o.status]}</td></tr>`).join('')}</table></div>${REP.rows.length>200?'<p class="mut">পর্দায় প্রথম ২০০টি। সব পেতে Excel নামান।</p>':''}`}
const codeField='<label for="code">অ্যাপের ৬ সংখ্যার কোড (বা ব্যাকআপ কোড)</label><input id="code" inputmode="numeric" autocomplete="one-time-code">';
const groupText=o=>[`অর্ডার #${o.id}`,`নম্বর: ${o.num}`,o.op?`অপারেটর: ${op(o.op)[1]}${o.kind==='recharge'?(o.postpaid?' (পোস্টপেইড)':' (প্রিপেইড)'):''}`:'',`বিবরণ: ${o.label}`,`টাকা: ${o.amt}`,o.district?`এলাকা: ${o.district}`:''].filter(Boolean).join('\n');
/* ---- স্টাফ ---- */
const source=u=>sel('src_'+u,'টাকা কি হাতে পেয়েছেন?',[['issue','না (বাকি বা বোনাস)'],['cash','হ্যাঁ, পেয়েছি']]);
function staffTabs(){
  const n=A.orders.filter(o=>o.status==='ok'||o.status==='wait').length,tn=A.topups.filter(x=>x.status==='wait').length,an=A.users.filter(a=>a.status==='wait').length;
  return [...(can('orders')?[['orders','📦',`অর্ডার (${bn(n)})`],['cust','⏰','মেয়াদ']]:[]),...(can('funds')?[['topups','💰',`টাকা জমা (${bn(tn)})`],['money','💸','ব্যালেন্স দিন']]:[]),...(can('offers')?[['offers','🎁','অফার']]:[]),...(can('packs')?[['packs','📶','প্যাকেজ'],['banners','🖼️','ব্যানার'],['services','🎮','সার্ভিস'],['ads','📣','বিজ্ঞাপন']]:[]),...(can('offers')?[['notify','🔔','নোটিফিকেশন']]:[]),...(can('support')?[['tickets','🎧',`টিকিট (${bn(T.filter(t=>t.status==='open').length)})`]]:[]),...(D.me.role==='owner'?[['providers','🔌','API প্রোভাইডার']]:[]),
    ...(D.me.role==='owner'?[['tiles','🎨','হোম বাটন'],['logos','🔵','অপারেটর লোগো']]:[]),...(can('users')?[['apps','📝',`আবেদন (${bn(an)})`],['users','👥','অ্যাকাউন্ট']]:[]),...(can('support')||can('users')?[['recover','🔑',`রিকভারি (${bn(A.recover.length)})`]]:[]),...(can('support')?[['search','🔍','গ্রাহক খুঁজুন']]:[]),...(can('users')?[['net','🌳','নেটওয়ার্ক']]:[]),...(can('reports')?[['finance','📊','আয়-ব্যয়'],['log','📒','হিসাব'],['report','📑','রিপোর্ট'],['audit','🕵️','কাজের ইতিহাস']]:[]),...(can('reports')&&LVL[D.me.role]>=3?[['close','🔒','দিনের ক্লোজিং']]:[]),...(can('funds')?[['approvals','✅',`অনুমোদন (${bn(A.approvals.filter(a=>a.status==='wait').length)})`]]:[]),...(LVL[D.me.role]>=3?[['alerts','🚨',`সতর্কতা (${bn(A.alerts.filter(a=>!a.seen).length)})`]]:[]),...(D.me.role==='owner'?[['settings','⚙️','সেটিংস']]:[]),['me','👤','আমি']];
}
function adminView(){
  const me=D.me,l=LVL[me.role],T=[['dash','🏠','ড্যাশবোর্ড'],...staffTabs()];if(!T.some(x=>x[0]===U.atab))U.atab='dash';
  let h=`<div class="row"><b class="grow">${ROLE[me.role]} · ${esc(me.u)}</b>${btn('mute',store('mute')?'🔕 আওয়াজ বন্ধ':'🔊 আওয়াজ চালু')}${btn('refresh','রিফ্রেশ')}</div>${me.role==='owner'&&SEC?.dataDir?`<div class="note">হিসাব রাখা আছে: <b>${esc(SEC.dataDir)}</b> · ডাটা শুরু ${when(SEC.dataSince)} · অ্যাকাউন্ট ${bn(SEC.accounts)}টি। আপডেটের পর এই তারিখ বদলে গেলে বুঝবেন ডাটার ফোল্ডার মুছে গেছে।</div>`:''}`,t=U.atab;
  if(t==='dash'){const x=A.stats,card=(n,v)=>`<div class="card"><div class="mut">${n}</div><div class="price">${v}</div></div>`;
    return h+hero(me,`<div class="small">${me.perms.map(p=>PERMS.find(x=>x[0]===p)[1]).join(' • ')}</div>`)+ads()+(x?`<div class="stats">${card('গ্রাহক',bn(x.customers))}${card('দোকান',bn(x.shops))}${card('এজেন্ট',bn(x.agents))}${card('আজকের অর্ডার',bn(x.today.n))}${card('আজকের বিক্রি',bn(x.today.s)+'৳')}${card('জমা ব্যালেন্স (দেনা)',bn(x.liability)+'৳')}</div>`:'')+tiles(T.slice(1),'atab')}
  h+=tabs(T.map(x=>[x[0],x[2]]),t,'atab').replace('class="tabs"','class="tabs side"');
  if(t==='net'){const U_=A.users,kids=(p,r)=>U_.filter(a=>a.role===r&&a.parent===p),who=u=>{const a=U_.find(x=>x.u===u);return a?`${a.name} (ID ${a.uid})`:u||'কোম্পানি'},week=Date.now()-7*864e5,
      node=a=>`<div class="node" data-find="${esc((a.name+' '+a.u+' '+a.uid).toLowerCase())}"><b>${esc(a.name)}</b> · ${ROLE[a.role]} · ID ${a.uid}<div class="mut">${esc(a.u)} · ${new Date(a.at).toLocaleDateString('bn-BD')} · খুলেছে: ${a.creator===a.u?'নিজে':esc(who(a.creator))}${a.locked?' · লক':''}${a.status!=='ok'?' · '+SHOPST[a.status]:''}</div>${l>=4&&a.role!=='agent'?`<div class="row nowrap"><input id="np_${esc(a.u)}" type="number" placeholder="${a.role==='shop'?'নতুন এজেন্টের আইডি':'নতুন দোকানের আইডি'}" aria-label="নতুন আইডি">${btn('move','সরান',a.u)}</div>`:''}</div>`,
      cust=p=>kids(p,'customer').map(node).join(''),shop=s=>node(s)+`<div class="branch">${cust(s.u)}</div>`;
    const n=r=>U_.filter(a=>a.role===r).length,nw=U_.filter(a=>!LVL[a.role]&&a.at>week).length,off=U_.filter(a=>!LVL[a.role]&&(a.locked||a.status!=='ok')).length;
    h+=`<div class="card">এজেন্ট ${bn(n('agent'))} · দোকান ${bn(n('shop'))} · গ্রাহক ${bn(n('customer'))}<div class="mut">গত ৭ দিনে নতুন ${bn(nw)} · নিষ্ক্রিয় ${bn(off)}</div></div>${field('nq','নাম, আইডি বা নম্বর দিয়ে খুঁজুন',U.nq)}<p class="mut">আইডি খালি রেখে "সরান" চাপলে সরাসরি কোম্পানির অধীনে যাবে।</p><div id="people">`+
      U_.filter(a=>a.role==='agent').map(g=>node(g)+`<div class="branch">${kids(g.u,'shop').map(shop).join('')}</div>`).join('')+'<h2>সরাসরি কোম্পানির দোকান</h2>'+kids(null,'shop').map(shop).join('')+'<h2>সরাসরি কোম্পানির গ্রাহক</h2>'+cust(null)+'</div>'+
      (A.netlog.length?'<h2>সরানোর ইতিহাস</h2>'+A.netlog.map(x=>`<div class="card">${esc(who(x.u))}: ${esc(who(x.old))} → ${esc(who(x.new))}<div class="mut">${esc(x.by)} · ${when(x.at)}</div></div>`).join(''):'')}
  if(t==='finance'&&F){const card=(n,v)=>`<div class="card"><div class="mut">${n}</div><div class="price">${bn(v)}৳</div></div>`;
    h+=tabs([['today','আজ'],['month','এই মাস'],['all','সব']],U.period,'period')+`<p class="card ${F.balanced?'ok':'bad'}">${F.balanced?'হিসাবের খাতা মিলছে।':'হিসাব মিলছে না। লেনদেন বন্ধ রেখে পরীক্ষা করান।'}</p><div class="stats">${card('আসল টাকা পাওয়া',F.received)}${card('টাকা ছাড়া ব্যালেন্স দেওয়া',F.issued)}${card('গ্রাহকদের জমা (দেনা, মোট)',F.liability)}${card('বিক্রি',F.sales)}${card('প্রোভাইডারের দাম',F.cost)}${card('কমিশন',F.commission)}${card('রেফারেল',F.referral)}${card('কোম্পানির খরচ',F.expense)}${card('আসল লাভ',F.profit)}</div>
    <p class="mut">লাভ = বিক্রি − কেনা দাম − কমিশন − রেফারেল − খরচ। কেনা দাম না দিলে লাভ ০ ধরা হয়।</p>${l>=4?`<div class="card">${sel('fkind','নতুন এন্ট্রি',[['expense','কোম্পানির খরচ'],['supplier','প্রোভাইডারে টাকা জমা']])}${field('famt','টাকা','','number')}${field('fnote','বিবরণ')}${btn('fadd','লিখে রাখুন','','p')}</div>`:''}`+
    F.entries.map(e=>`<div class="card"><b>${bn(e.amt||0)}৳</b> · ${esc(e.note)}<div class="mut">#${e.id} · ${esc(e.by)} · ${when(e.at)}${e.reversed?' · উল্টানো হয়েছে':''}</div>${l>=4&&e.manual&&!e.reversed&&!e.reverses?btn('frev','ভুল হয়েছে, উল্টান',e.id):''}</div>`).join('')}
  if(t==='money'){const w=A.users.filter(a=>['agent','shop','customer'].includes(a.role));
    h+=`<p class="mut">${me.role==='sub'?'আপনার দৈনিক সীমা '+bn(D.settings.subLimit)+' টাকা।':l===5?'কমাতে মাইনাস দিন।':''}</p>`+(w.map(a=>`<details class="card" ${U.open===a.u?'open':''}><summary data-open="${esc(a.u)}">ID ${a.uid} · ${esc(a.name)} · ${ROLE[a.role]} · ${bn(a.balance)}৳</summary><div class="mut">${esc(a.u)}</div>${field('m_'+a.u,'টাকার পরিমাণ','','number')}${source(a.u)}${btn('give','টাকা পাঠান',a.u,'p')}</details>`).join('')||empty('এখনো কোনো অ্যাকাউন্ট নেই।'))}
  if(t==='recover')h+=A.recover.map(r=>`<div class="card"><b>${esc(r.name)}</b> · ${ROLE[r.role]} · ID ${r.uid}<div>${esc(r.u)} · <a href="https://wa.me/88${esc(r.u)}" target="_blank" rel="noopener">হোয়াটসঅ্যাপ</a></div><div class="mut">${when(r.at)}</div>${can('users')?`${field('p_'+r.u,'নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)')}${btn('reset','পাসওয়ার্ড বদলান',r.u,'p')}`:'<p class="mut">যাচাই করে অ্যাডমিনকে জানান।</p>'}</div>`).join('')||empty('কোনো অনুরোধ নেই।');
  if(t==='search')h+=`<div class="card">${field('sq','আইডি বা মোবাইল নম্বর',U.found?.q??'')}${btn('find','খুঁজুন','','p')}</div>`+(U.found?U.found.list.map(a=>`<div class="card"><b>${esc(a.name)}</b> · ${ROLE[a.role]} · ID ${a.uid}<div class="mut">${esc(a.u)}${a.locked?' · লক':''}</div>${a.orders.map(o=>line(esc(o.label),esc(o.num)+' · '+when(o.at),ST[o.status])).join('')}</div>`).join('')||empty('পাওয়া যায়নি।'):'');
  if(t==='orders')h+=['ok','wait','done','bad'].map(st=>{const r=A.orders.filter(o=>o.status===st);return r.length?`<h2>${ST[st]} (${bn(r.length)})</h2>`+r.map(o=>`<div class="card order ${st}"><b>${esc(o.num)}</b>${o.op?' · '+op(o.op)[1]:''}${distTag(o.district)}<div>${esc(o.label)} · ${bn(o.amt)} টাকা · #${o.id}</div><div class="mut">${when(o.at)}${o.buyer?' · ক্রেতা '+esc(o.buyer):''}${o.paid?' · ব্যালেন্স থেকে '+bn(o.paid):''}</div>${o.api==='sending'?'<div class="tag wait">অটো ডেলিভারি চলছে, রিফ্রেশ করুন</div>':o.api==='check'?`<div class="err">অটো ডেলিভারি নিশ্চিত হয়নি। আবার পাঠানোর আগে প্রোভাইডারের প্যানেলে মিলিয়ে দেখুন। উত্তর: ${esc(o.apinote)}</div>`:o.api==='sent'?`<div class="tag ok">API সফল বলেছে</div>${st==='ok'?`<div class="err">${esc(o.apinote)}</div>`:''}`:''}${o.kind==='service'&&st==='ok'?field('note_'+o.id,'গ্রাহককে দেওয়ার কোড বা তথ্য (থাকলে)',o.note):''}${o.kind==='service'&&st==='done'?field('note_'+o.id,'গ্রাহককে দেওয়া কোড বা তথ্য',o.note)+btn('onote','সেভ',o.id):''}${o.api==='check'&&st==='ok'&&l>=3?btn('retry','আবার API-তে পাঠান',o.id):''}<div class="row">${st==='wait'?btn('st','টাকা পেয়েছি',o.id+':ok'):''}${st==='ok'&&o.api!=='sending'?`<a class="btnlink wa" href="https://wa.me/?text=${encodeURIComponent(groupText(o))}" target="_blank" rel="noopener">গ্রুপে পাঠান</a>${btn('copyorder','কপি',o.id)}${btn('st','সম্পন্ন',o.id+':done')}`:''}${(st==='wait'||st==='ok')&&o.api!=='sending'&&o.api!=='sent'?btn('st','ক্যান্সেল',o.id+':bad'):''}</div></div>`).join(''):''}).join('')||empty('এখনো কোনো অর্ডার নেই।');
  if(t==='topups')h+='<p class="mut">নিজের মার্চেন্ট হিসাবে টাকা এসেছে কি না মিলিয়ে তবেই অনুমোদন দিন।</p>'+(A.topups.map(x=>`<div class="card order ${x.status}"><b>${bn(x.amt)} টাকা</b> · ${esc(x.u)}<div>${esc(PAY.find(p=>p[0]===x.method)?.[1]||x.method)} · ${esc(x.trx)}</div>${x.shot?`<a class="shot" href="${fileUrl(x.shot)}" target="_blank" rel="noopener">${img(x.shot,'bthumb','স্ক্রিনশট')}</a>`:''}<div class="mut">${when(x.at)}${x.by?' · '+esc(x.by):''}</div>${x.status==='wait'?`<div class="row">${btn('tu','অনুমোদন',x.id+':ok','p')}${btn('tu','বাতিল',x.id+':bad')}</div>`:''}</div>`).join('')||empty('কোনো অনুরোধ নেই।'));
  if(t==='cust'){const r=A.orders.filter(o=>o.kind==='pack'&&(o.status==='ok'||o.status==='done')).map(o=>({...o,left:Math.ceil(((o.paid_at||o.at)+o.days*864e5-Date.now())/864e5)})).sort((a,b)=>a.left-b.left),nums=[...new Set(r.filter(o=>o.remind).map(o=>o.num))];
    h+=(nums.length?`<div class="card"><label for="nums">রিমাইন্ডার চান এমন সব নম্বর (ব্রডকাস্ট তালিকার জন্য কপি করুন)</label><textarea id="nums" rows="3" readonly>${esc(nums.join(', '))}</textarea></div>`:'')+(r.map(o=>`<div class="card"><b>${esc(o.num)}</b><div>${esc(o.label)}</div><span class="tag wait">বাকি ${bn(Math.max(0,o.left))} দিন</span> ${o.remind?`<a target="_blank" rel="noopener" href="https://wa.me/88${esc(o.num)}?text=${encodeURIComponent(`আপনার ${o.label} প্যাকেজের মেয়াদ শেষ হয়ে আসছে। আবার ${D.settings.company} থেকে কিনুন।`)}">রিমাইন্ডার পাঠান</a>`:'<span class="mut">রিমাইন্ডার চান না</span>'}</div>`).join('')||empty('পরিশোধিত অর্ডার এলে এখানে দেখা যাবে।'))}
  if(t==='packs'){const every=D.packs,p=every.find(p=>p.id===U.edit)||{op:'gp',type:'এমবি',days:30,anim:''};
    h+=`<div class="card">${sel('pop','অপারেটর',OPS,p.op)}${sel('ptype','ধরন',['এমবি','মিনিট','বান্ডেল'].map(x=>[x,x]),p.type)}${field('pname','নাম',p.name)}${sel('pdist','কোন জেলা বা বিভাগের জন্য',distOpts('সারা বাংলাদেশ'),p.district)}${field('pgb','জিবি',p.gb,'number')}${field('pmin','মিনিট',p.min,'number')}${field('pdays','মেয়াদ (দিন)',p.days,'number')}${field('pprice','আসল দাম',p.price,'number')}${field('pbuy','আমার কেনা দাম (লাভ হিসাবের জন্য)',p.buycost||'','number')}${field('poffer','ছাড়ের দাম (ঐচ্ছিক)',p.offer||'','number')}${field('puntil','ছাড় কোন তারিখ ও সময়ে শেষ হবে (ঐচ্ছিক)',dtv(p.until),'datetime-local')}${field('phours','ছাড় আর কত ঘণ্টা (ঐচ্ছিক)','','number')}${U.edit?box('noend','সময়সীমা তুলে দিন'):''}${sel('panim','অ্যানিমেশন',Object.entries(ANIM),p.anim)}${field('pcode','অটো রিচার্জ API-এর প্যাক কোড (ঐচ্ছিক)',p.code)}${sel('ptag','নতুন অফার ট্যাব',[['','কোনোটা না'],['dhamaka','ধামাকা'],['cashback','ক্যাশব্যাক'],['special','স্পেশাল']],p.tag)}${field('pcash','ক্যাশব্যাক টাকা (থাকলে কমিশন ওয়ালেটে যাবে)',p.cashback||'','number')}${box('phidden','লুকিয়ে রাখুন',p.hidden)}${pic('pimg','ছবি (ঐচ্ছিক)')}${btn('savep',U.edit?'আপডেট করুন':'যোগ করুন','','p')}</div>`+D.packs.map(p=>`<div class="card row"><span class="grow">${op(p.op)[1]} · ${esc(p.name)} · ${bn(p.cost)}৳${distTag(p.district)}${p.hidden?' <span class="tag bad">লুকানো</span>':''}</span>${btn('edit','এডিট',p.id)}${btn('del','ডিলিট','packs/'+p.id)}</div>`).join('')}
  if(t==='offers'){const o=A.offers.find(o=>o.id===U.edit)||{op:'',anim:'gift',pct:5,ids:[]};
    h+=`<div class="card">${field('oname','অফারের নাম',o.name)}${field('opct','ছাড় %',o.pct,'number')}${sel('odist','কোন জেলা বা বিভাগের জন্য',distOpts('সারা বাংলাদেশ'),o.district)}${sel('oop','সিম',[['','সব সিম'],...OPS.map(x=>[x[0],x[1]])],o.op)}${sel('oanim','অ্যানিমেশন',Object.entries(ANIM),o.anim)}${field('oends','শেষ তারিখ (ঐচ্ছিক)',o.ends||'','date')}${pic('oimg','ছবি (ঐচ্ছিক)')}<div class="mut">প্যাকেজে টিক না দিলে সিমের সব প্যাকেজে চলবে।</div>${D.packs.map(p=>`<label><input type="checkbox" class="opk" value="${p.id}" ${o.ids.includes(p.id)?'checked':''}> ${op(p.op)[1]} · ${esc(p.name)}${p.district?' · '+esc(p.district):''}</label>`).join('')}${box('oactive','চালু',o.active!==0)}${btn('saveo',U.edit?'আপডেট করুন':'যোগ করুন','','p')}</div>`+A.offers.map(o=>`<div class="card row"><span class="grow">${esc(o.name)} · ${bn(o.pct)}% · ${o.live?'চালু':'বন্ধ'}${distTag(o.district)}</span>${btn('edit','এডিট',o.id)}${btn('del','ডিলিট','offers/'+o.id)}</div>`).join('')}
  if(t==='logos')h+='<div class="note">চৌকো ছবি দিন (৪০০ × ৪০০)। নতুন লোগো দিলে হোম বাটন, বাছাইয়ের বোতাম, অফার ও রিচার্জ পাতায় একই লোগো দেখাবে।</div>'+OPS.map(([k,n])=>`<div class="card lcard"><div class="row nowrap">${opLogo(k)}<b class="grow">${n}</b></div>${pic('lg_'+k,n+': নতুন লোগো')}<div class="row">${btn('lsave','সেভ করুন',k,'p')}${D.settings['logo_'+k]?btn('ldel','লোগো সরান',k):''}</div></div>`).join('');
  if(t==='tiles'){const k=U.tkey||'recharge',cf=tileCfg()[k]||{},names=[...QUICK.map(x=>[x[0],x[2]]),['all','সব অপারেটর'],...OPS.map(o=>[o[0],o[1]]),['divisional','বিভাগীয় অফার'],['offers','নতুন অফার']];
    h+=`<div class="card">${sel('tkey','কোন বাটন',names,k)}<div class="mut">${cf.bg||cf.lc||cf.img||cf.anim?'এই বাটন বদলানো আছে।':'এখন আসল চেহারায় আছে।'}</div>
    ${box('tbgon','ঘরের পেছনের রং বদলাব',!!cf.bg)}${field('tbg','ঘরের রং',cf.bg||'#16213a','color')}${box('tlcon','লোগোর গোল অংশের রং বদলাব',!!cf.lc)}${field('tlc','লোগোর রং',cf.lc||'#12b76a','color')}
    ${pic('timg','ছবি বা অ্যানিমেশন (PNG, JPG বা GIF)')}${box('tfull','ছবিটা পুরো ঘর জুড়ে দেখান',!!cf.full)}${cf.img?box('tnoimg','আগের ছবি তুলে দিন'):''}${sel('tanim','নড়াচড়া',Object.entries(ANIM).map(([a,n])=>[a,n]),cf.anim||'')}
    <div class="row">${btn('tsave','সেভ করুন','','p')}${btn('treset','আসল চেহারায় ফেরান')}</div></div><h2>দেখতে এমন হবে</h2>${quick()}${opGrid()}`}
  if(t==='banners'){const b=D.allBanners.find(b=>b.id===U.edit);h+=`<div class="card">${field('btext','ব্যানার বা বিজ্ঞাপনের লেখা',b?.text)}${sel('banim','অ্যানিমেশন (ঝড়, আগুন ইত্যাদি)',Object.entries(ANIM),b?.anim||'')}${pic('bimg','ছবি বা GIF (ঐচ্ছিক)')}${BANNER_SIZE}${sel('blinkto','চাপলে কোথায় যাবে',[['','কোথাও না'],['offers','অফার'],['divisional','বিভাগীয় অফার'],['recharge','রিচার্জ'],['services','সার্ভিস'],['best','সেরা প্যাকেজ'],['url','নিচের ওয়েব লিংকে']],b?.link?.startsWith('https')?'url':b?.link||'')}${field('blurl','ওয়েব লিংক (https://…)',b?.link?.startsWith('https')?b.link:'','url')}${field('buntil','কোন তারিখ ও সময়ে শেষ হবে (ঐচ্ছিক)',dtv(b?.until),'datetime-local')}${field('bhours','কাউন্টডাউন: আর কত ঘণ্টা (ঐচ্ছিক)','','number')}${b?.until?box('bnoend','কাউন্টডাউন তুলে দিন'):''}${box('bactive','দেখাবে',b?b.active:1)}${btn('saveb',b?'আপডেট করুন':'যোগ করুন','','p')}</div>`+`<div class="card"><h3>একসাথে অনেক ছবি</h3><p class="mut">ব্যানার আছে ${bn(D.allBanners.length)}টি, সর্বোচ্চ ২৪টি।</p>${BANNER_SIZE}<label for="bmulti">ছবিগুলো একসাথে বাছুন</label><input id="bmulti" type="file" accept="image/*" multiple><div class="mut" id="bmcount">${files.bmulti?bn(files.bmulti.length)+'টি ছবি বাছা আছে':''}</div><div id="bmprev" class="multiprev">${(files.bmulti||[]).map(d=>`<img src="${d}" alt="">`).join('')}</div>${btn('bulkb','সব যোগ করুন','','p')}</div>`+D.allBanners.map((b,i)=>bannerRow(b,i)).join('')}
  if(t==='services'){const c=A.cats.find(c=>'c'+c.id===U.edit),x=A.services.find(x=>x.id===U.edit)||{active:1,comm:0,acomm:0,fee:0,field:'প্লেয়ার আইডি',minamt:'',maxamt:''},cn=id=>A.cats.find(c=>c.id===id)?.name||'';
    h+=`<details class="card" ${c?'open':''}><summary>ক্যাটাগরি (${bn(A.cats.length)})</summary>${field('ctname','ক্যাটাগরির নাম',c?.name)}${field('ctnote','গ্রাহকের জন্য সতর্কবার্তা (ঐচ্ছিক)',c?.note)}${box('ctactive','চালু',c?c.active:1)}${btn('savec',c?'আপডেট করুন':'যোগ করুন',c?c.id:'','p')}${A.cats.map(c=>`<div class="line"><span class="grow">${esc(c.name)}${c.active?'':' (বন্ধ)'}</span>${btn('editc','এডিট',c.id)}${btn('del','ডিলিট','categories/'+c.id)}</div>`).join('')}</details>
    <div class="card"><h3>${U.edit&&x.id?'সার্ভিস বদলান':'নতুন সার্ভিস বা গেম টপ-আপ'}</h3>${sel('svcat','ক্যাটাগরি',A.cats.map(c=>[c.id,c.name]),x.cat||A.cats.find(c=>c.name==='গেম টপ-আপ')?.id)}${field('svname','নাম (যেমন: গেমের নাম আর পরিমাণ)',x.name)}${field('svdesc','বিবরণ (ঐচ্ছিক)',x.descr)}${field('svfield','গ্রাহক কী লিখবে',x.field)}${field('svprice','নির্দিষ্ট দাম (০ বা খালি হলে গ্রাহক টাকা লিখবে)',x.price||'','number')}${field('svmin','সর্বনিম্ন টাকা (দাম খালি থাকলে)',x.minamt||'','number')}${field('svmax','সর্বোচ্চ টাকা (দাম খালি থাকলে)',x.maxamt||'','number')}${field('svbuy','আমার কেনা দাম (লাভ হিসাবের জন্য)',x.buycost||'','number')}${field('svfee','সার্ভিস চার্জ (টাকা)',x.fee,'number')}${field('svcomm','দোকানের কমিশন %',x.comm,'number')}${field('svacomm','ওই দোকানের এজেন্টের কমিশন %',x.acomm,'number')}
    ${me.role==='owner'?sel('svprov','অটো ডেলিভারি',[[0,'হাতে দেব'],...A.providers.map(p=>[p.id,p.name+(p.active?'':' (বন্ধ)')])],x.provider||0)+field('svcode','প্রোভাইডারের প্রোডাক্ট কোড',x.code):'<p class="mut">অটো ডেলিভারি শুধু ওনার ঠিক করেন।</p>'}${pic('svimg','ছবি (ঐচ্ছিক)')}${box('svactive','চালু',x.active)}${btn('savesv',x.id?'আপডেট করুন':'যোগ করুন',x.id||'','p')}</div>`+(A.services.map(x=>`<div class="card row"><span class="grow"><b>${esc(x.name)}</b><div class="mut">${esc(cn(x.cat))} · ${svcPrice(x)}${x.active?'':' · বন্ধ'}${x.provider?' · অটো':''}</div></span>${btn('edit','এডিট',x.id)}${btn('del','ডিলিট','services/'+x.id)}</div>`).join('')||empty('এখনো কোনো সার্ভিস নেই। ওপরের ঘরে যোগ করুন।'))}
  if(t==='providers'){const p=A.providers.find(p=>p.id===U.edit),pn=id=>id?A.providers.find(p=>p.id===id)?.name||'মুছে ফেলা প্রোভাইডার':'রিচার্জ API (সেটিংস)';
    h+=`<p class="mut">গেম টপ-আপ বা অন্য সার্ভিসের সরবরাহকারীর API এখানে বসান, তারপর সার্ভিসে বেছে দিন। রিচার্জ ও প্যাকেজের API আগের মতো সেটিংসে। ঘরে {num} {amt} {code} {id} লেখা যায়।</p><div class="card">${field('pvname','প্রোভাইডারের নাম',p?.name)}${field('pvurl','API ঠিকানা (https://...)',p?.url)}${sel('pvmethod','পদ্ধতি',[['POST','POST'],['GET','GET']],p?.method)}<label for="pvheaders">গোপন হেডার (JSON)${p?.hasHeaders?'। সেভ করা আছে, বদলাতে না চাইলে খালি রাখুন':''}</label><textarea id="pvheaders" rows="3" placeholder='{"Authorization":"Bearer আপনার-key"}'></textarea><label for="pvbody">বডি</label><textarea id="pvbody" rows="3" placeholder='{"player":"{num}","product":"{code}","ref":"{id}"}'>${esc(p?.body)}</textarea>${field('pvok','সফল হলে উত্তরে যে লেখা থাকে',p?.success)}${field('pvres','উত্তরে কোড কোন ঘরে থাকে (যেমন data.code, না থাকলে খালি)',p?.result)}${box('pvactive','চালু',p?p.active:0)}${btn('savepv',p?'আপডেট করুন':'যোগ করুন',p?p.id:'','p')}</div>`+
    A.providers.map(p=>{const st=A.pstats.find(s=>s.provider===p.id);return `<div class="card row"><span class="grow"><b>${esc(p.name)}</b><div class="mut">${p.active?'চালু':'বন্ধ'} · সম্পন্ন ${bn(st?.n||0)}টি · মোট খরচ ${bn(st?.cost||0)}৳</div></span>${btn('edit','এডিট',p.id)}${btn('del','ডিলিট','providers/'+p.id)}</div>`}).join('')+
    '<h2>শেষ ৫০টি API কল</h2>'+(A.apilog.map(x=>`<div class="card order ${x.ok?'ok':'bad'}">অর্ডার #${x.ord} · ${esc(pn(x.provider))} · <b>${x.ok?'সফল':'ব্যর্থ বা অনিশ্চিত'}</b><div class="mut" style="overflow-wrap:anywhere">${esc(x.note)}</div><div class="mut">${when(x.at)}</div></div>`).join('')||empty('এখনো কোনো কল হয়নি।'))}
  if(t==='tickets')h+=ticketView(true);
  if(t==='notify')h+=`<div class="card">${field('mtitle','শিরোনাম')}<label for="mbody">বার্তা</label><textarea id="mbody" rows="3" maxlength="500"></textarea>${sel('mtarget','কারা পাবে',AUDN.filter(a=>['all','customer','shop','agent'].includes(a[0])))}${field('mto','অথবা শুধু একজনকে (মোবাইল বা আইডি)')}${btn('msend','পাঠান','','p')}<p class="mut">বার্তা শুধু অ্যাপের ভেতরে দেখা যায়। SMS বা পুশ যায় না।</p></div>`+(A.sent.map(n=>`<div class="card"><b>${esc(n.title)}</b><div>${esc(n.body)}</div><div class="mut">${n.u?esc(n.u):AUDN.find(a=>a[0]===n.target)?.[1]} · ${esc(n.by)} · ${when(n.at)}</div></div>`).join(''));
  if(t==='ads'){const x=A.ads.find(x=>x.id===U.edit),tv=A.ads.reduce((n,a)=>n+a.views,0),tc=A.ads.reduce((n,a)=>n+a.clicks,0),rate=(c,v)=>v?bn(c*100/v)+'%':'—';
    h+=`<div class="card">${field('acompany','বিজ্ঞাপনদাতা কোম্পানি',x?.company)}${field('atitle','শিরোনাম',x?.title)}${field('adesc','বিবরণ (ঐচ্ছিক)',x?.descr)}${field('aurl','চাপলে যে লিংক খুলবে (ঐচ্ছিক)',x?.url,'url')}${pic('aimg','ছবি')}${AD_SIZE}${sel('atarget','কারা দেখবে',AUDN,x?.target)}${field('astart','শুরুর তারিখ (ঐচ্ছিক)',x?.start,'date')}${field('aend','শেষ তারিখ (ঐচ্ছিক)',x?.ends,'date')}${field('asort','ক্রম (ছোট সংখ্যা আগে)',x?.sort??0,'number')}${box('aactive','চালু',x?x.active:1)}${btn('savead',x?'আপডেট করুন':'যোগ করুন',x?x.id:'','p')}</div>
    <div class="card"><b>মোট রিপোর্ট</b><div class="mut">দেখেছে ${bn(tv)} বার · চাপ দিয়েছে ${bn(tc)} বার · হার ${rate(tc,tv)}</div></div>`+A.ads.map(a=>`<div class="card row"><div class="grow"><b>${esc(a.title)}</b><div class="mut">${esc(a.company)} · ${AUDN.find(z=>z[0]===a.target)?.[1]} · ${a.active?'চালু':'বন্ধ'}${a.start||a.ends?` · ${a.start||'…'} থেকে ${a.ends||'…'}`:''}</div><div class="mut">দেখা ${bn(a.views)} · চাপ ${bn(a.clicks)} · হার ${rate(a.clicks,a.views)}</div></div>${btn('edit','এডিট',a.id)}${btn('del','ডিলিট','ads/'+a.id)}</div>`).join('')}
  if(t==='report')h+=reportView();
  if(t==='close')h+=closeView();
  if(t==='audit')h+=`<div class="card">${field('auq','নাম বা কাজ দিয়ে খুঁজুন',U.af?.q||'')}${field('aufrom','তারিখ থেকে',U.af?.from||'','date')}${field('auto_','তারিখ পর্যন্ত',U.af?.to||'','date')}${btn('arun','খুঁজুন','','p')}</div>`+(AUD?.log.map(x=>`<div class="card">${esc(x.what)}<div class="mut">${esc(x.by)} · ${when(x.at)}</div></div>`).join('')||empty('কিছু পাওয়া যায়নি।'));
  if(t==='approvals')h+=`<p class="mut">${+D.settings.approveOver?`${bn(D.settings.approveOver)} টাকার বেশি হলে আরেকজন অ্যাডমিনের অনুমোদন লাগে।`:'দুজনের অনুমোদন এখন বন্ধ। ওনার সেটিংস থেকে চালু করতে পারেন।'}</p>`+(A.approvals.map(a=>`<div class="card order ${a.status}"><b>${bn(a.amt)} টাকা</b> · ${{topup:'অ্যাড মানি অনুমোদন',reset:'পাসওয়ার্ড রিসেট (এই ব্যালেন্সের অ্যাকাউন্ট)'}[a.kind]||'ব্যালেন্স দেওয়া'} · ${esc(a.kind==='topup'?'#'+a.target:a.target)}<div class="mut">চেয়েছেন ${esc(a.by)} · ${when(a.at)}${a.decided_by?` · ${a.status==='ok'?'অনুমোদন':'বাতিল'}: ${esc(a.decided_by)}`:''}</div>${a.status==='wait'?`<div class="row">${a.by!==me.u&&l>=3?btn('apv','অনুমোদন দিন',a.id+':ok','p'):''}${a.by===me.u||l>=3?btn('apv','বাতিল',a.id+':bad'):''}</div>`:''}</div>`).join('')||empty('কোনো অনুরোধ নেই।'));
  if(t==='alerts')h+=btn('alseen','সব দেখেছি')+(A.alerts.map(a=>`<div class="card ${a.seen?'':'wait'}">${esc(a.detail)}<div class="mut">${esc(a.u)} · ${when(a.at)}</div></div>`).join('')||empty('কোনো সতর্কতা নেই।'));
  if(t==='apps')h+=A.users.filter(a=>a.role==='shop'&&a.docs).map(a=>`<div class="card"><b>${esc(a.name)}</b> <span class="tag ${a.status}">${SHOPST[a.status]}</span><div class="mut">${esc(a.docs.owner)} · ${esc(a.u)}${a.parent?' · এজেন্ট '+esc(a.parent):''}</div><details><summary>কাগজ ও ছবি</summary><div class="row docs">${Object.entries({trade:'লাইসেন্স',shop:'দোকান',front:'আইডি সামনে',back:'আইডি পেছনে',self:'মালিক'}).map(([k,n])=>`<a href="${fileUrl(+a.docs[k])}" target="_blank">${n}</a>`).join('')}</div></details>${a.status==='wait'?`<div class="row">${btn('appr','দোকানদার হিসেবে অনুমোদন',a.u+':ok','p')}${a.parent?'':btn('appr','এজেন্ট হিসেবে অনুমোদন',a.u+':ok:agent')}${btn('appr','বাতিল',a.u+':bad')}</div>`:''}</div>`).join('')||empty('কোনো আবেদন নেই।');
  if(t==='users')h+=`<div class="card">${field('nu','ইউজারনেম (ইংরেজিতে)')}${field('npw','পাসওয়ার্ড (কমপক্ষে ১০ অক্ষর)','','password')}${sel('nr','পদ',['super','admin','sub','support','agent'].filter(r=>LVL[r]<l).map(r=>[r,ROLE[r]]))}${btn('addu','অ্যাকাউন্ট খুলুন','','p')}</div><p class="mut">পাসওয়ার্ড রিসেট করতে অ্যাকাউন্টের ঘরে নতুন পাসওয়ার্ড লিখে চাপুন।</p>`+A.users.map(a=>{const low=a.role!=='owner'&&LVL[a.role]<l,wal=['agent','shop','customer'].includes(a.role)&&can('funds');
      return `<details class="card" id="d_${esc(a.u)}" ${U.open===a.u?'open':''}><summary data-open="${esc(a.u)}">ID ${a.uid} · ${esc(a.name)} · ${ROLE[a.role]}${wal?' · '+bn(a.balance)+'৳':''}${a.locked?' · লক':''}</summary><div class="mut">${esc(a.u)}${a.parent?' · এজেন্ট '+esc(a.parent):''}</div>${a.bound?`<div class="row">${btn('devreset','ডিভাইস রিসেট (নতুন ফোন)',a.u)}</div>`:''}${low?`${wal?`${field('m_'+a.u,l===5?'ব্যালেন্স দিন (কমাতে মাইনাস দিন)':'ব্যালেন্স দিন','','number')}${source(a.u)}${btn('give','টাকা পাঠান',a.u,'p')}`:''}${l===5&&(a.role==='shop'||a.role==='agent')?`${field('r_'+a.u,'কমিশন %',a.rate??'','number')}${btn('rate','কমিশন সেভ',a.u)}`:''}${field('p_'+a.u,'নতুন পাসওয়ার্ড','','password')}${LVL[a.role]>=2&&D.me.role==='owner'?`<div class="mut">অনুমতি</div>${PERMS.filter(p=>can(p[0])).map(p=>`<label><input type="checkbox" class="perm" data-u="${esc(a.u)}" value="${p[0]}" ${a.perms.includes(p[0])?'checked':''}> ${p[1]}</label>`).join('')}${btn('perms','অনুমতি সেভ',a.u)}`:''}<div class="row">${btn('reset','পাসওয়ার্ড রিসেট',a.u)}${btn('lock',a.locked?'লক খুলুন':'লক করুন',a.u+':'+(a.locked?0:1))}${(a.hold_until>Date.now()&&D.me.role==='owner'?btn('unhold','খরচ আটকানো তুলুন',a.u):'')+btn('del','অ্যাকাউন্ট বন্ধ করুন','users/'+a.u)}</div>`:''}</details>`}).join('');
  if(t==='log')h+='<h2>টাকার লেনদেন</h2>'+(A.ledger.map(x=>`<div class="card"><b>${x.amt>0?'+':''}${bn(x.amt)}</b> · ${esc(x.u)} · ${esc(x.note)}<div class="mut">করেছেন ${esc(x.by)} · বাকি ${bn(x.bal)} · ${when(x.at)}</div></div>`).join('')||empty('এখনো লেনদেন নেই।'))+'<h2>কাজের তালিকা</h2>'+A.log.map(x=>`<div class="card">${esc(x.what)}<div class="mut">${esc(x.by)} · ${when(x.at)}</div></div>`).join('');
  if(t==='settings'){const s=D.settings;h+=`<div class="card">${field('cname','প্রতিষ্ঠানের নাম',s.company)}<h2>থিমের রঙ (সেভ করলেই সবার অ্যাপে বদলাবে)</h2>${[['th_bg','পেছনের রঙ'],['th_surface','কার্ডের রঙ'],['th_accent','প্রধান রঙ'],['th_accent2','দ্বিতীয় রঙ'],['th_text','লেখার রঙ'],['th_glow','বর্ডারের আভা']].map(([k,n])=>field(k,n,s[k],'color')).join('')}${btn('thdef','ডিফল্ট রঙে ফেরান')}${pic('clogo','প্রতিষ্ঠানের লোগো')}${pic('loginimg','লগইন পেজের ব্যানার ছবি')}${pic('suppicon','আলাদিন বাটনের ছবি বা GIF')}${s.suppicon?box('suppoff','নিজের ছবি সরিয়ে প্রদীপ দেখান'):''}${field('helpline','হেল্পলাইন নম্বর',s.helpline,'tel')}${field('approveOver','কত টাকার বেশি দিতে হলে দুজনের অনুমোদন লাগবে (০ মানে বন্ধ)',s.approveOver,'number')}${field('subLimit','সাব অ্যাডমিন দিনে সর্বোচ্চ কত টাকা দিতে পারবে',s.subLimit,'number')}${OPS.map(o=>pic('logo_'+o[0],o[1]+' লোগো')).join('')}
    <h2>পেমেন্ট</h2>${PAY.map(x=>`<details class="card"><summary>${x[1]}${s[x[0]]?' ✓':''}</summary>${field(x[0],x[0]==='bank'?'ব্যাংকের নাম, শাখা ও হিসাব নম্বর':x[1]+' নম্বর',s[x[0]],x[0]==='bank'?'text':'tel')}${x[0]==='bank'?'':sel('ptype_'+x[0],'হিসাবের ধরন',PTYPE,s['ptype_'+x[0]])}${pic('paylogo_'+x[0],x[1]+' লোগো (ঐচ্ছিক)')}</details>`).join('')}<h2>নিরাপত্তা</h2>${field('idleMember','গ্রাহক, দোকান ও এজেন্ট কত মিনিট কিছু না করলে লগআউট হবে (০ মানে বন্ধ)',s.idleMember,'number')}${field('idleStaff','স্টাফ ও ওনার কত মিনিট কিছু না করলে লগআউট হবে (০ মানে বন্ধ)',s.idleStaff,'number')}${box('deviceLock','এক অ্যাকাউন্ট এক ডিভাইস (ওনার ছাড়া)',s.deviceLock==='1')}<label for="paynote">অর্ডারের পরে গ্রাহক যে নির্দেশনা দেখবে</label><textarea id="paynote" rows="3">${esc(s.paynote)}</textarea>
    <h2>রিফারেল ও কমিশন</h2>${field('refBonus','যে রেফার করল সে পাবে (টাকা, ০ মানে বন্ধ)',s.refBonus,'number')}${field('refNew','নতুন গ্রাহক পাবে (টাকা, ০ মানে বন্ধ)',s.refNew,'number')}${field('shopComm','দোকানের ডিফল্ট কমিশন %',s.shopComm,'number')}${field('agentRate','এজেন্টের ডিফল্ট কমিশন %',s.agentRate,'number')}${field('rechargeCost','রিচার্জে কেনা দাম % (যেমন ৯৭)',s.rechargeCost,'number')}${box('bills','বিল সেবা চালু',s.bills==='1')}
    ${smsFields()}<h2>টেলিগ্রাম গ্রুপ (ঐচ্ছিক)</h2>${field('tgToken','বট টোকেন'+(A.secret.tgTokenSet?' (সেভ করা আছে, খালি রাখুন)':''),'','password')}${field('tgChat','গ্রুপ আইডি',A.secret.tgChat)}<h2>অটো রিচার্জ API</h2><p class="mut">প্রোভাইডারের ডকুমেন্ট দেখে ঘরগুলো পূরণ করুন। যেখানে নম্বর, টাকা ইত্যাদি বসবে সেখানে লিখুন {num} {amt} {op} {code} {id}</p>${box('arOn','অটো রিচার্জ চালু',A.secret.arOn==='1')}${field('arUrl','API ঠিকানা (https://...)',A.secret.arUrl)}${sel('arMethod','পদ্ধতি',[['POST','POST'],['GET','GET']],A.secret.arMethod)}<label for="arHeaders">হেডার (JSON, API key এখানে)${A.secret.arHeadersSet?'। সেভ করা আছে, বদলাতে না চাইলে খালি রাখুন':''}</label><textarea id="arHeaders" rows="3" placeholder='{"Authorization":"Bearer আপনার-key"}'></textarea><label for="arBody">বডি</label><textarea id="arBody" rows="3" placeholder='{"mobile":"{num}","amount":"{amt}","operator":"{op}","ref":"{id}"}'>${esc(A.secret.arBody)}</textarea>${field('arSuccess','সফল হলে উত্তরে যে লেখা থাকে',A.secret.arSuccess)}${OPS.map(o=>field('arOp_'+o[0],'প্রোভাইডারে '+o[1]+'-এর কোড',A.secret['arOp_'+o[0]])).join('')}${btn('savecfg','সেভ করুন','','p')}</div>`}
  if(t==='me')h+=twofaCard()+backupCard()+securityCard()+passwordCard(10)+btn('logout','লগআউট');
  return h;
}
/* ---- এজেন্ট ---- */
function agentView(){const me=D.me;
  const t=['shops','history','wallet','profile','notes','support'].includes(U.tab)?U.tab:'home';
  const mine=()=>G.orders.map(o=>`<div class="card order ${o.status}"><b>${esc(o.shop)}</b> · ${esc(o.num)}<div>${esc(o.label)} · ৳${bn(o.amt)} · ${ST[o.status]}${o.cut?' · আপনার কমিশন ৳'+bn(o.cut):''}</div></div>`).join('')||empty('এখনো কোনো অর্ডার নেই।');
  if(t==='wallet')return title('অ্যাড মানি')+walletView();
  if(t==='notes')return notesView();
  if(t==='support')return title('আলাদিন সাপোর্ট')+genie()+ticketView(false);
  if(t==='profile')return profileView();
  if(t==='history')return '<h2>দোকানের অর্ডার</h2>'+mine()+'<h2>আমার টাকার হিসাব</h2>'+ledgerView();
  if(t==='shops')return title('আমার দোকান')+(G.shops.map(s=>`<div class="card"><b>${esc(s.name)}</b> <span class="tag ${s.locked?'bad':s.status}">${s.locked?'লক':SHOPST[s.status]}</span><div class="mut">ID ${s.uid} · ${esc(s.u)} · ব্যালেন্স ৳${bn(s.balance)} · গ্রাহক ${bn(s.customers)} জন</div>${s.status==='ok'&&!s.locked?`${field('ga'+s.u,'ব্যালেন্স দিন (টাকা)','','number')}${field('gc'+s.u,'দোকানের কমিশন %',s.comm,'number')}<label for="gp${esc(s.u)}">আপনার PIN (টাকা দিলে)</label><input id="gp${esc(s.u)}" type="password" inputmode="numeric" maxlength="6">${btn('gsave','সেভ',s.u,'p')}`:''}</div>`).join('')||empty('এখনো কোনো দোকান নেই।'))+`<details class="card"><summary>নতুন দোকান যোগ করুন</summary>${shopForm()}${btn('gadd','জমা দিন','','p')}</details>`;
  const done=G.orders.filter(o=>o.status==='done'),sum=f=>done.filter(o=>f(new Date(o.at))).reduce((n,o)=>n+o.cut,0),now=new Date();
  return balanceCard()+tiles([['shops','🏪','দোকান ও নতুন দোকান'],['history','📋','দোকানের অর্ডার'],['wallet','➕','টাকা যোগ'],['support','🪔','সাপোর্ট']])+slider()+ads()+
    `<div class="card"><h3>আমার কমিশন (${bn(me.comm)}%)</h3>${line('আজ','সম্পন্ন অর্ডার থেকে','৳'+bn(sum(d=>sameDay(d,now))))}${line('এই মাস','সম্পন্ন অর্ডার থেকে','৳'+bn(sum(d=>d.getMonth()===now.getMonth()&&d.getFullYear()===now.getFullYear())))}</div>`;
}
/* ---- কাজ ---- */
function needLogin(pack){U.after=pack||null;U.afterSvc=pack?null:U.svc;closeSheet();U.buy=null;U.tab='auth';U.auth='login';U.msg='কিনতে হলে আগে লগইন করুন বা অ্যাকাউন্ট খুলুন।'}
const resume=()=>{if(U.afterSvc){U.svc=U.afterSvc;U.afterSvc=null;U.tab='services'}if(U.after){U.buy=U.after;U.after=null;U.tab='packs'}};
/* কেনার আগে যা দেখানো হবে; আসল যাচাই সার্ভারে হয় */
function proceed(body,rows,total){if(!D.me)return act(()=>needLogin(body.kind==='pack'?body.pack:undefined));
  if(!['customer','shop'].includes(D.me.role))throw new Error('এই অ্যাকাউন্ট দিয়ে কেনা যায় না।');confirmPay(body,rows,total,true)}
const checkNum=n=>{if(!/^01[3-9]\d{8}$/.test(n))throw new Error('১১ সংখ্যার সঠিক নম্বর দিন (ইংরেজি অংকে)।');return n};
const checkAmt=(a,lo,hi)=>{const n=+a;if(!Number.isInteger(n)||n<lo||n>hi)throw new Error(`টাকা ${bn(lo)} থেকে ${bn(hi)} এর মধ্যে দিন।`);return n};
const pressed=(id,fallback)=>$(`#${id} [aria-pressed=true]`)?.dataset.v??fallback;
const goTab=x=>{U.tab=x;U.ticket=null;U.buy=null;U.cat=null;U.svc=null;U.game='';U.bill='';U.hq='';attach=null;files={};scrollTo(0,0)};
/* এই কাজগুলো পাতা নতুন করে লোড করে না, তাই লেখা ঘরগুলো থেকে যায় */
const redrawList=()=>{if(U.tab==='home'){$('#hpick').innerHTML=picker();$('#hlist').innerHTML=homeList()}else render()};
const LOCAL={
  hop:x=>{U.hop=x;redrawList()},
  htype:x=>{U.htype=x;redrawList()},
  blink:x=>{const b=slides()[+x];if(!b?.link)return;if(b.id)api('banners/'+b.id+'/click','POST').catch(()=>{});
    if(b.link.startsWith('https://'))window.open(b.link,'_blank','noopener');else if(!D.me&&b.link==='recharge'){U.tab='auth';render()}else{U.tab=b.link;U.buy=null;render();scrollTo(0,0)}},
  share:async(x,b)=>{const{o,rows}=lastReceipt,text=[D.settings.company,'রসিদ #'+o.id,...(rows||[]).map(r=>r.join(': ')),'অবস্থা: '+(ST[o.status]||o.status)].join('\n');
    if(navigator.share){try{await navigator.share({title:'রসিদ #'+o.id,text})}catch{}}else{await navigator.clipboard.writeText(text);b.textContent='✓ কপি হয়েছে, এখন পাঠাতে পারেন'}},
  install:async()=>{const p=deferredInstall;deferredInstall=null;if(p){p.prompt();await p.userChoice}render()},
  rop:(x,b)=>{U.rop=x;for(const c of $('#ropbox').children)c.setAttribute('aria-pressed',c===b)},
  post:(x,b)=>{for(const c of $('#postbox').children)c.setAttribute('aria-pressed',c===b)},
  amount:x=>{$('#ramt').value=x},
  mynum:()=>{$('#num').value=myNum()},
  pick:(x,b)=>{const box=b.closest('.favbox'),i=box.dataset.bill?$('#bnum'):$('#num');i.value=x;i.dispatchEvent(new Event('input',{bubbles:true}));box.open=false},
  addfav:async(x,b)=>{const box=b.closest('.favbox'),bill=box.dataset.bill,val=(bill?$('#bnum'):$('#num')).value.trim();if(!val)throw new Error('আগে নম্বরটা ঘরে লিখুন।');D.me.favs=(await api('favs','POST',{kind:bill?'bill':'num',bill,val})).favs;fillFav(box)},
  unfav:async(x,b)=>{const box=b.closest('.favbox');D.me.favs=(await api('favs/'+x,'DELETE')).favs;fillFav(box)},
  othernum:()=>{const n=$('#num');n.value='';n.focus()},
  contacts:async()=>{if(navigator.contacts?.select){try{const r=await navigator.contacts.select(['name','tel'],{multiple:false});const n=(r[0]?.tel?.[0]||'').replace(/\D/g,'').replace(/^88/,'');if(n){$('#num').value=n;$('#num').dispatchEvent(new Event('input',{bubbles:true}))}}catch{}return}
    const l=recents();openSheet(`<h3>আগের নম্বর</h3><p class="mut">এই ব্রাউজার ফোনের কন্টাক্ট খুলতে দেয় না। আগে ব্যবহার করা নম্বর থেকে বাছুন।</p>${l.map(n=>`<button class="wide" data-a="pick" data-v="${esc(n)}">${esc(C.find(c=>c.u===n)?.name||'')} ${esc(n)}</button>`).join('')||'<p>এখনো কোনো নম্বর নেই।</p>'}<button class="wide p" data-a="close">বন্ধ</button>`)},
  pick:x=>{closeSheet();$('#num').value=x;$('#num').dispatchEvent(new Event('input',{bubbles:true}))},
  close:()=>closeSheet(),
  print:()=>window.print(),
  copyorder:(x,b)=>{const t=groupText(A.orders.find(o=>o.id==x));return navigator.clipboard.writeText(t).then(()=>{b.textContent='কপি হয়েছে ✓'}).catch(()=>openSheet(`<h3>লেখাটা কপি করুন</h3><textarea rows="7" readonly>${esc(t)}</textarea><button class="wide p" data-a="close">বন্ধ</button>`))},
  confirm:()=>confirmStep(),
  recharge:()=>{const num=checkNum(v('num')),amt=checkAmt(v('ramt'),20,5000),o=U.rop||U.op||'gp',postpaid=pressed('postbox','')==='1';if(!ck('loanok'))throw new Error('লোনের সতর্কবার্তায় টিক দিন।');
    proceed({kind:'recharge',op:o,num,amt,loanok:true,postpaid},[['নম্বর',num],['অপারেটর',op(o)[1]],['ধরন',postpaid?'পোস্টপেইড':'প্রিপেইড'],['টাকা','৳'+bn(amt)]],amt)},
  order:()=>{const p=allPacks().find(p=>p.id===U.buy),num=checkNum(v('num')),district=D.divisions[p.district]?v('bdist'):p.district||U.district;
    proceed({kind:'pack',op_:p.op,pack:p.id,num,district,remind:ck('remind')},[['অফার',p.name],['নম্বর',num],['অপারেটর',op(p.op)[1]],['দাম','৳'+bn(p.cost)]],p.cost)},
  paybill:()=>{const num=v('bnum');if(!/^[A-Za-z0-9\/-]{4,40}$/.test(num))throw new Error('গ্রাহক নম্বর ইংরেজি অক্ষর ও সংখ্যায় দিন।');const amt=checkAmt(v('ramt'),20,50000),name=BILLS.find(x=>x[0]===U.bill)[2];
    proceed({kind:'bill',bill:U.bill,num,amt},[['বিল',name],['গ্রাহক নম্বর',num],['টাকা','৳'+bn(amt)]],amt)},
  svcorder:()=>{const x=D.services.find(x=>x.id===U.svc),num=v('svnum');if(!num)throw new Error(x.field+' দিন।');const val=x.price||checkAmt(v('svamt'),x.minamt,x.maxamt);
    proceed({kind:'service',service:x.id,num,amt:val},[['সার্ভিস',x.name],[x.field,num],...(x.fee?[['চার্জ','৳'+bn(x.fee)]]:[]),['মোট','৳'+bn(val+x.fee)]],val+x.fee)},
};
const shopBody=()=>({name:v('sname'),owner:v('sowner'),u:v('sphone'),pw:v('spw'),logo:files.logo,docs:{trade:files.trade,shop:files.shop,front:files.front,back:files.back,self:files.self}});
const HELD='বড় অঙ্ক, তাই আরেকজন অ্যাডমিনের অনুমোদনের জন্য জমা হয়েছে।';
const userAct=(u,body,msg)=>api('users/'+u,'POST',body).then(r=>{U.msg=r.held?HELD:msg});
const ACT={
  tab:x=>{goTab(x)},
  nav:x=>{if(!D.me&&(x==='profile'||x==='history')){U.tab='auth';U.auth='login';return}goTab(x)},
  quick:x=>{if(x==='ff'||x==='pubg'){goTab('services');U.game=x}else goTab(x)},
  opage:x=>{goTab('packs');U.op=x},area:x=>{U.area=x},tag:x=>{U.tag=x},bill:x=>{goTab('bill');U.bill=x},hist:x=>{U.hist=x},
  send:x=>{U.buy=+x;U.other=true;scrollTo(0,0);if(!D.me)needLogin(+x)},
  setpin:async()=>{await api('pin','POST',{pw:v('pinpw'),pin:v('newpin')});U.msg='PIN সেভ হয়েছে।'},
  cat:x=>{U.cat=+x||null;U.svc=null},svc:x=>{U.svc=+x},
  thdef:()=>api('settings/theme-reset','POST').then(()=>{U.msg='ডিফল্ট রঙ ফিরেছে।'}),
  retry:x=>{if(confirm('প্রোভাইডারের প্যানেলে মিলিয়ে দেখেছেন যে আগেরটা যায়নি? না দেখে পাঠালে দুবার যেতে পারে।'))return api('orders/'+x+'/retry','POST',{checked:true})},
  onote:x=>api('orders/'+x+'/note','POST',{note:v('note_'+x)}).then(()=>{U.msg='সেভ হয়েছে।'}),
  editc:x=>{U.edit='c'+x},
  savec:async x=>{await api('categories','POST',{id:x||null,name:v('ctname'),note:v('ctnote'),active:ck('ctactive')});U.edit=null;U.msg='সেভ হয়েছে।'},
  savesv:async x=>{await api('services','POST',{id:x||null,cat:v('svcat'),name:v('svname'),descr:v('svdesc'),field:v('svfield'),price:v('svprice'),minamt:v('svmin'),maxamt:v('svmax'),buycost:v('svbuy'),fee:v('svfee'),comm:v('svcomm'),acomm:v('svacomm'),provider:v('svprov'),code:v('svcode'),img:files.svimg,active:ck('svactive')});U.edit=null;files={};U.msg='সেভ হয়েছে।'},
  topen:x=>{U.ticket=+x||null},
  tnew:async()=>{const r=await upload('tickets',{subject:v('tsub'),ord:v('tord'),text:v('ttext'),file:attach});attach=null;U.ticket=r.id;U.msg='জমা হয়েছে। উত্তর এলে নোটিফিকেশন পাবেন।'},
  treply:x=>upload('tickets/'+x,{text:v('treply'),file:attach}).then(()=>{attach=null}),
  tclose:x=>{if(confirm('টিকিট বন্ধ করবেন?'))return api('tickets/'+x,'POST',{text:v('treply'),close:true})},
  msend:async()=>{if(!confirm('বার্তাটা পাঠাবেন? পাঠানোর পর ফেরত নেওয়া যায় না।'))return;await api('notes','POST',{title:v('mtitle'),body:v('mbody'),target:v('mtarget'),to:v('mto')});U.msg='পাঠানো হয়েছে।'},
  savead:async x=>{await api('ads','POST',{id:x||null,company:v('acompany'),title:v('atitle'),descr:v('adesc'),url:v('aurl'),target:v('atarget'),start:v('astart'),ends:v('aend'),sort:v('asort'),active:ck('aactive'),img:files.aimg});U.edit=null;files={};U.msg='সেভ হয়েছে।'},
  backup:async()=>{const r=await api('backup','POST',{pw:v('bkpw'),code:v('bkcode')});location.href='/api/backup?t='+r.t;U.msg='ব্যাকআপ নামছে।'},
  savearea:async()=>{await api('me/area','POST',{area:v('myarea')});U.msg='জেলা সেভ হয়েছে।'},
  clshow:()=>{U.clday=v('clday')},
  clsave:async()=>{if(!confirm('ক্লোজ করলে আর বদলানো যাবে না। এই দিনের পরের লেনদেন এতে থাকবে না। নিশ্চিত?'))return;await api('close','POST',{day:CL.day,counted:v('clcount'),note:v('clnote')});U.msg='দিন ক্লোজ হয়েছে।'},
  bsave:async id=>{await api('banners','POST',{id:+id,link:linkOf(v('blk'+id),v('bur'+id)),img:files['bim'+id]});delete files['bim'+id];U.msg='ব্যানার সেভ হয়েছে।'},
  bulkb:async()=>{const l=files.bmulti;if(!l?.length)throw new Error('আগে ছবি বাছুন।');const room=24-D.allBanners.length;if(l.length>room)throw new Error(`আর ${bn(Math.max(0,room))}টি ব্যানার যোগ করা যাবে। কম ছবি বাছুন।`);
    for(const data of l)await api('banners','POST',{text:'',img:data});delete files.bmulti;U.msg=bn(l.length)+'টি ব্যানার যোগ হয়েছে।'},
  lsave:async k=>{const data=files['lg_'+k];if(!data)throw new Error('আগে '+op(k)[1]+'-এর ঘরে ছবি বাছুন।');await api('oplogo','POST',{op:k,img:data});delete files['lg_'+k];U.msg=op(k)[1]+' লোগো সেভ হয়েছে।'},
  ldel:async k=>{await api('oplogo','POST',{op:k,remove:true});delete files['lg_'+k];U.msg=op(k)[1]+' লোগো সরানো হয়েছে।'},
  tsave:async()=>{await api('tiles','POST',{key:v('tkey'),bg:ck('tbgon')?v('tbg'):'',lc:ck('tlcon')?v('tlc'):'',img:files.timg,noimg:ck('tnoimg'),full:ck('tfull'),anim:v('tanim')});files={};U.msg='সেভ হয়েছে।'},
  treset:async()=>{await api('tiles','POST',{key:v('tkey'),reset:true});files={};U.msg='আসল চেহারায় ফিরেছে।'},
  logoutall:async()=>{if(!confirm('সব ডিভাইস থেকে লগআউট করবেন?'))return;await api('logout-all','POST');U.tab='home';U.atab='dash'},
  tfstart:async()=>{U.setup=await api('2fa/start','POST',{pw:v('tfpw')})},
  tfon:async()=>{U.codes=(await api('2fa/enable','POST',{code:v('tfcode')})).codes;U.setup=null},
  tfoff:async()=>{await api('2fa/disable','POST',{pw:v('tfpw'),code:v('tfcode')});U.msg='বন্ধ হয়েছে।'},
  codesdone:()=>{U.codes=null},
  rrun:()=>{U.rf={from:v('rfrom'),to:v('rto'),op:v('rfop'),status:v('rfst'),area:v('rfarea'),who:v('rfwho')}},
  arun:()=>{U.af={q:v('auq'),from:v('aufrom'),to:v('auto_')}},
  apv:x=>{const[id,status]=x.split(':');if(confirm(status==='ok'?'অনুমোদন দিলে টাকা সাথে সাথে চলে যাবে।':'বাতিল করবেন?'))return api('approvals/'+id,'POST',{status})},
  alseen:()=>api('alerts/seen','POST'),
  savepv:async x=>{await api('providers','POST',{id:x||null,name:v('pvname'),url:v('pvurl'),method:v('pvmethod'),headers:v('pvheaders'),body:v('pvbody'),success:v('pvok'),result:v('pvres'),active:ck('pvactive')});U.edit=null;U.msg='সেভ হয়েছে।'},
  login:()=>{U.tab='auth';U.auth='login';files={}},signup:()=>{U.tab='auth';U.auth='signup';files={}},forgot:()=>{U.auth='forgot'},public:()=>{U.tab='home';U.after=null},acct:x=>{U.acct=x;files={}},
  recover:async()=>{await api('recover','POST',{u:v('rphone')});U.auth='login';U.msg='অনুরোধ জমা হয়েছে। নম্বরটায় অ্যাকাউন্ট থাকলে আমরা যোগাযোগ করব।'},
  move:u=>{if(u){if(confirm('এই অ্যাকাউন্ট সরাবেন?'))return userAct(u,{act:'parent',parent:v('np_'+u)},'সরানো হয়েছে।');return}
    return api('wallet/move','POST',{amt:v('mamt'),pin:v('mpin')}).then(()=>{U.msg='মেইন ব্যালেন্সে যোগ হয়েছে।'})},
  period:x=>{U.period=x},
  fadd:async()=>{await api('finance','POST',{kind:v('fkind'),amt:v('famt'),note:v('fnote')});U.msg='লেখা হয়েছে।'},
  frev:x=>{if(confirm('উল্টো এন্ট্রি দেবেন?'))return api('finance','POST',{reverse:x})},
  addc:async()=>{await api('shop/customers','POST',{name:v('nname'),u:v('nphone'),pw:v('npass')});U.msg='গ্রাহক যোগ হয়েছে।'},
  find:async()=>{const q=v('sq');U.found={q,list:(await api('search','POST',{q})).found}},
  perms:u=>userAct(u,{act:'perms',perms:[...document.querySelectorAll('.perm:checked')].filter(c=>c.dataset.u===u).map(c=>c.value)},'অনুমতি সেভ হয়েছে।'),sim:x=>{U.op=x;U.rop=''},atab:x=>{U.ticket=null;U.nq='';U.atab=x;U.edit=null;files={}},buy:x=>{U.other=false;scrollTo(0,0);if(D.me)U.buy=+x;else needLogin(+x)},back:()=>{U.buy=null},edit:x=>{U.edit=+x;files={}},refresh:()=>{},
  nodist:()=>{store('district','');U.district=''},
  best:()=>{U.best={bud:+v('bbud'),days:+v('bdays'),need:v('bneed')}},
  again:x=>{const o=M.orders.find(o=>o.id==x),p=allPacks().find(p=>p.name===o.label&&p.op===o.op);if(!p)throw new Error('প্যাকেজটা আর নেই।');U.buy=p.id;U.other=false},
  register:async()=>{await api('register','POST',{device:deviceId(),name:v('cname'),u:v('cphone'),pw:v('cpw'),ref:v('cref'),shop:v('cshop')});U.tab='home';U.msg='অ্যাকাউন্ট খোলা হয়েছে।';resume()},
  apply:async()=>{await api('apply','POST',shopBody());files={};U.tab='auth';U.auth='login';U.msg='আবেদন জমা হয়েছে। অনুমোদন হলে লগইন করতে পারবেন।'},
  logout:async()=>{await api('logout','POST');U.tab='home';U.atab='dash';U.found=null},
  chpw:async()=>{await api('password','POST',{old:v('old'),pw:v('newpw')});U.tab='profile';U.msg='পাসওয়ার্ড বদলেছে। আবার লগইন করুন।'},
  topup:async()=>{await api('topups','POST',{method:v('method'),amt:v('tamt'),trx:v('trx'),shot:files.shot});delete files.shot;U.msg='জমা হয়েছে। যাচাই করে যোগ করা হবে।'},
  tu:x=>{const[id,status]=x.split(':');if(confirm(status==='ok'?'টাকা এসেছে মিলিয়ে দেখেছেন?':'বাতিল করবেন?'))return api('topups/'+id,'POST',{status}).then(r=>{if(r.held)U.msg=HELD})},
  st:x=>{const[id,status]=x.split(':'),o=A.orders.find(o=>o.id==id);if(status==='bad'&&!confirm(o.paid?'ক্যান্সেল করলে ব্যালেন্সের টাকা ফেরত যাবে।':o.status==='ok'?'টাকা পাওয়া গেছে। ক্যান্সেল করলে হাতে ফেরত দিতে হবে।':'ক্যান্সেল করবেন?'))return;return api('orders/'+id,'POST',{status,note:v('note_'+id)})},
  savep:async()=>{await api('packs','POST',{id:U.edit,tag:v('ptag'),cashback:v('pcash'),hidden:ck('phidden'),buycost:v('pbuy'),code:v('pcode'),district:v('pdist'),op:v('pop'),type:v('ptype'),name:v('pname'),gb:v('pgb'),min:v('pmin'),days:v('pdays'),price:v('pprice'),offer:v('poffer'),untilAt:dtn(v('puntil')),hours:v('phours'),noend:ck('noend'),anim:v('panim'),img:files.pimg});U.edit=null;files={};U.msg='সেভ হয়েছে।'},
  saveo:async()=>{await api('offers','POST',{id:U.edit,district:v('odist'),name:v('oname'),pct:v('opct'),op:v('oop'),anim:v('oanim'),ends:v('oends'),active:ck('oactive'),img:files.oimg,ids:[...document.querySelectorAll('.opk:checked')].map(c=>+c.value)});U.edit=null;files={};U.msg='সেভ হয়েছে।'},
  saveb:async()=>{await api('banners','POST',{id:U.edit,untilAt:dtn(v('buntil')),hours:v('bhours'),noend:ck('bnoend'),active:ck('bactive'),link:linkOf(v('blinkto'),v('blurl')),anim:v('banim'),text:v('btext'),img:files.bimg});U.edit=null;files={};U.msg='সেভ হয়েছে।'},
  del:x=>{if(confirm('মুছে ফেলবেন?'))return api(x,'DELETE')},
  appr:x=>{const[u,status,as]=x.split(':');return userAct(u,{act:'status',status,as},'হয়েছে।')},
  addu:()=>api('users','POST',{u:v('nu'),pw:v('npw'),role:v('nr')}).then(()=>{U.msg='অ্যাকাউন্ট খোলা হয়েছে।'}),
  give:u=>{const amt=v('m_'+u);if(confirm(`${u} কে ${amt} টাকা?`))return userAct(u,{act:'money',amt,source:v('src_'+u)},'টাকা পাঠানো হয়েছে।')},
  rate:u=>userAct(u,{act:'rate',rate:v('r_'+u)},'কমিশন সেভ হয়েছে।'),
  devreset:u=>confirm('এই অ্যাকাউন্টের ডিভাইস বাঁধন খুলবেন?')&&userAct(u,{act:'devreset'},'খুলে দেওয়া হয়েছে।'),
  unhold:u=>confirm('গ্রাহক নিজে রিসেট চেয়েছেন, নিশ্চিত?')&&userAct(u,{act:'unhold'},'তুলে দেওয়া হয়েছে।'),
  reset:u=>userAct(u,{act:'reset',pw:v('p_'+u)},D.settings.notifySms&&/^01\d{9}$/.test(u)?'পাসওয়ার্ড বদলেছে। গ্রাহকের নম্বরে SMS পাঠানো হচ্ছে।':'পাসওয়ার্ড বদলেছে।'),
  smstest:async()=>{await api('sms/test','POST',{num:v('smsnum')});U.msg='পরীক্ষা SMS পাঠানো হচ্ছে। একটু পরে রিফ্রেশ করে ফল দেখুন।'},
  lock:x=>{const[u,locked]=x.split(':');return userAct(u,{act:'lock',locked:locked==='1'},'হয়েছে।')},
  savecfg:async()=>{const b={approveOver:v('approveOver'),company:v('cname'),color:v('th_accent'),suppicon:files.suppicon,suppiconOff:ck('suppoff'),paynote:v('paynote'),bills:ck('bills'),arOn:ck('arOn'),logo:files.clogo,loginimg:files.loginimg,helpline:v('helpline'),subLimit:v('subLimit'),rechargeCost:v('rechargeCost')};for(const k of ['th_bg','th_surface','th_accent','th_accent2','th_text','th_glow','arUrl','arMethod','arHeaders','arBody','arSuccess',...OPS.map(o=>'arOp_'+o[0])])b[k]=v(k);for(const [m] of PAY){b[m]=v(m);if(m!=='bank')b['ptype_'+m]=v('ptype_'+m);b['paylogo_'+m]=files['paylogo_'+m]}b.idleMember=v('idleMember');b.idleStaff=v('idleStaff');b.deviceLock=ck('deviceLock');for(const k of ['refBonus','refNew','shopComm','agentRate','tgToken','tgChat'])b[k]=v(k);for(const o of OPS)b['logo_'+o[0]]=files['logo_'+o[0]];Object.assign(b,{smsMode:v('smsMode')});for(const k of ['smsDevice','smsKey','smsUrl','smsMethod','smsHeaders','smsBody','smsSuccess'])b[k]=v(k);await api('settings','POST',b);files={};U.msg='সেটিংস সেভ হয়েছে।'},
  gsave:u=>api('agent/shops/'+u,'POST',{amt:v('ga'+u),rate:v('gc'+u),pin:v('gp'+u)}).then(()=>{U.msg='সেভ হয়েছে।'}),
  gadd:async()=>{await api('agent/shops','POST',shopBody());files={};U.msg='দোকান জমা হয়েছে। অ্যাডমিন অনুমোদন দিলে চালু হবে।'}
};
async function act(fn){if(busy)return;busy=true;$('#err').textContent='';
  try{if(pending_.size&&(await Promise.all([...pending_])).includes(false))return;if(await fn()!==false)await load()}catch(e){$('#err').textContent=e.message;if(e.message.includes('আবার লগইন'))await load().catch(()=>{})}finally{busy=false}}
const readData=f=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(new Error('ফাইলটা পড়া যায়নি।'));r.readAsDataURL(f)});
const shrink=f=>new Promise((res,rej)=>{const im=new Image(),u=URL.createObjectURL(f);im.onload=()=>{const k=Math.min(1,1000/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;const x=c.getContext('2d');x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);
  const png=f.type==='image/png'&&c.toDataURL('image/png');res(png&&png.length<700000?png:c.toDataURL('image/jpeg',.75))};im.onerror=()=>rej(new Error('ছবিটা খোলা যায়নি।'));im.src=u});
document.addEventListener('click',e=>{const o=e.target.closest('[data-open]');if(o)U.open=o.parentElement.open?null:o.dataset.open;const b=e.target.closest('[data-a]');if(!b)return;e.preventDefault();const loc=LOCAL[b.dataset.a];if(loc){const show=m=>{const x=$('#serr')||$('#err');x.textContent=m.message;x.scrollIntoView({block:'nearest'})};$('#err').textContent='';try{Promise.resolve(loc(b.dataset.v,b)).catch(show)}catch(m){show(m)}return}if(b.dataset.a==='showpw'){const i=$('#pw');i.type=i.type==='password'?'text':'password';return}U.msg='';act(()=>ACT[b.dataset.a](b.dataset.v))});
document.addEventListener('submit',e=>{e.preventDefault();act(async()=>{const r=await api('login','POST',{device:deviceId(),u:v('u'),pw:v('pw'),code:v('code'),remember:ck('remember')});
  if(r.need2fa){U.need2fa=true;/* পর্দা নতুন করে না এঁকে শুধু কোডের ঘর যোগ, যাতে লেখা নম্বর ও পাসওয়ার্ড থাকে */
    if(!$('#code'))$('#pw').parentElement.insertAdjacentHTML('afterend',codeField);$('#code').focus();return false}U.need2fa=false;U.tab='home';U.atab='dash';U.msg='';resume()})});
document.addEventListener('change',async e=>{const t=e.target;if(t.closest('#view'))U.dirty=true;
  if(t.id==='wallet')syncPin();
  if(t.id==='bmulti'){const list=[...t.files].slice(0,24),out=$('#bmcount'),pv=$('#bmprev'),n=pickSeq.bmulti=(pickSeq.bmulti||0)+1;delete files.bmulti;pv.innerHTML='';out.textContent=list.length?'ছবি তৈরি হচ্ছে…':'';if(!list.length)return;
    later((async()=>{try{const data=[];for(const f of list){if(f.type==='image/gif'&&f.size>15e5)throw new Error('GIF ১.৫ এমবির মধ্যে দিন।');data.push(f.type==='image/gif'?await readData(f):await shrink(f))}
      if(pickSeq.bmulti!==n||!t.isConnected)return true;files.bmulti=data;out.textContent=bn(data.length)+'টি ছবি বাছা হয়েছে';pv.innerHTML=data.map(d=>`<img src="${d}" alt="">`).join('');return true}
      catch(x){if(pickSeq.bmulti!==n)return true;t.value='';out.textContent='';$('#err').textContent=x.message;return false}})());return}
  if(t.id==='tkey'){U.tkey=t.value;files={};render();return}
  if(t.id==='tfile'){const f=t.files[0],p=$('#tprev'),n=pickSeq.tfile=(pickSeq.tfile||0)+1;attach=null;p.innerHTML='';if(!f)return;
    later((async()=>{try{let data;if(f.type==='video/mp4'){if(f.size>8e6)throw new Error('ভিডিও ৮ এমবির মধ্যে দিন। ছোট করে কেটে পাঠান।');data=await readData(f)}else data=await shrink(f);
      if(pickSeq.tfile!==n||!t.isConnected)return true;attach=data;if(f.type==='video/mp4'){p.innerHTML='<video class="attach" controls muted></video>';p.firstChild.src=URL.createObjectURL(f)}else{p.innerHTML='<img class="attach" alt="প্রিভিউ">';p.firstChild.src=data}return true}
      catch(x){if(pickSeq.tfile!==n)return true;t.value='';$('#err').textContent=x.message;return false}})());return}
  if(t.id==='type'){U.type=t.value;list()}if(t.id==='district'){const d=findDist(t.value,true);if(d===null)$('#err').textContent='এই নামে একটা জেলা পাওয়া যায়নি। পুরো নাম লিখুন বা তালিকা থেকে বেছে নিন।';else{t.value=d;$('#err').textContent='';setDist(d)}}if(t.dataset.pic===undefined)return;
  /* নতুন ছবি বাছলেই ঘরের আগের ছবি বাদ, তারপর যে ছবির প্রিভিউ সেটাই পাঠানো হয় */
  const id=t.id,f=t.files[0],n=pickSeq[id]=(pickSeq[id]||0)+1,l=document.querySelector(`label[for="${id}"]`);delete files[id];l.textContent=l.textContent.replace(/ ✓$/,'');if(t.nextElementSibling?.classList.contains('picprev'))t.nextElementSibling.remove();if(!f)return;
  later((async()=>{try{if(f.type==='image/gif'&&f.size>15e5)throw new Error('GIF ১.৫ এমবির মধ্যে দিন।');const data=f.type==='image/gif'?await readData(f):await shrink(f);if(pickSeq[id]!==n||!t.isConnected)return true;files[id]=data;
    const pv=document.createElement('img');pv.className='picprev';pv.alt='বাছা ছবি';pv.src=data;t.after(pv);l.textContent+=' ✓';return true}catch(x){if(pickSeq[id]!==n)return true;t.value='';$('#err').textContent=x.message;return false}})())});
document.addEventListener('input',e=>{const id=e.target.id;if(e.target.closest('#view'))U.dirty=true;
  if(id==='district'){const d=findDist(e.target.value);if(d)setDist(d);return}if(id==='nq'){U.nq=e.target.value;filterPeople();return}
  if(id==='num'){const g=guessOp(e.target.value),box=$('#ropbox');if(g&&box&&e.target.value.length===11&&!(g==='gp'&&pressed('ropbox','')==='sk')){U.rop=g;for(const c of box.children)c.setAttribute('aria-pressed',c.dataset.v===g)}return}
  if(id==='aq'){const t=e.target.value,hits=areaHits(t);if(!t.trim()){U.area='';list()}else if(hits[0]?.normalize()===t.trim().normalize()){U.area=hits[0];list()}$('#ahits').innerHTML=hits.map(a=>`<button data-a="area" data-v="${a}">${a}</button>`).join('');return}
  if(id==='hq'){U.hq=e.target.value.trim();if(U.tab==='home')$('#hlist').innerHTML=homeList();else $('#olist').innerHTML=offerList(newOffers());return}
  if(id==='q')U.q=e.target.value.trim();else if(id==='max'){U.max=+e.target.value;$('#maxv').textContent=bn(U.max)}else return;list()});
/* লাইভ সিঙ্ক: সার্ভারে কিছু বদলালে নতুন করে আনে। কেউ লিখতে থাকলে তার লেখা মোছে না */
async function sync(){if(!D)return;const busyNow=busy||U.dirty||U.buy||!$('#sheet').hidden||Object.keys(files).length||/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'')||[...document.querySelectorAll('video')].some(x=>!x.paused);
  if(!busyNow){await load().catch(()=>{});return}
  if(A)api('admin').then(notice).catch(()=>{});
  U.stale=true;try{D.settings=(await api('public?district='+encodeURIComponent(U.district))).settings;applyTheme(D.settings)}catch{}$('#fresh').hidden=false}
new EventSource('/api/events').onmessage=sync;
setInterval(()=>{let over=false;for(const t of document.querySelectorAll('[data-end]')){t.textContent=hms(t.dataset.end-Date.now());if(t.dataset.end<=Date.now()&&!ended.has(t.dataset.end)){ended.add(t.dataset.end);over=true}}if(over)sync()},1000);
document.addEventListener('focusin',e=>{if(e.target.id==='num'||e.target.id==='bnum'){const b=e.target.closest('.card')?.querySelector('.favbox');if(b)b.open=true}});
/* হোম স্ক্রিনে অ্যাপ */
let deferredInstall=null;
const installBtn=()=>deferredInstall?'<button class="wide" data-a="install">📲 ফোনে অ্যাপ হিসেবে রাখুন</button>':'';
addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;if(D&&U.tab==='home'&&!U.dirty)render()});
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
/* আলাদিন: আঙুল দিয়ে টেনে যেকোনো জায়গায় রাখা যায় */
(()=>{const f=$('#fab');let start=null,moved=false;
  const place=(x,y)=>{const w=f.offsetWidth||62,h=f.offsetHeight||62;x=Math.max(4,Math.min(innerWidth-w-4,x));y=Math.max(4,Math.min(innerHeight-h-4,y));Object.assign(f.style,{left:x+'px',top:y+'px',right:'auto',bottom:'auto'});return [x,y]};
  const saved=()=>{const p=store('fabpos');if(Array.isArray(p))place(p[0]*innerWidth,p[1]*innerHeight)};
  f.addEventListener('pointerdown',e=>{const r=f.getBoundingClientRect();start={x:e.clientX,y:e.clientY,l:r.left,t:r.top};moved=false;f.setPointerCapture(e.pointerId)});
  f.addEventListener('pointermove',e=>{if(!start)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(!moved&&Math.hypot(dx,dy)<8)return;moved=true;f.classList.add('drag');place(start.l+dx,start.t+dy)});
  const end=()=>{if(!start)return;start=null;f.classList.remove('drag');if(moved){const r=f.getBoundingClientRect();store('fabpos',[r.left/innerWidth,r.top/innerHeight])}};
  f.addEventListener('pointerup',end);f.addEventListener('pointercancel',end);
  f.addEventListener('click',e=>{if(moved){e.preventDefault();e.stopPropagation();moved=false}},true);
  addEventListener('resize',saved);saved()})();
let touchX=null;
const ended=new Set();
document.addEventListener('touchstart',e=>{touchX=e.target.closest('#slider')?e.touches[0].clientX:null},{passive:true});
document.addEventListener('touchend',e=>{if(touchX===null)return;const d=e.changedTouches[0].clientX-touchX;if(Math.abs(d)>40){U.slide+=d<0?1:-1;slide()}touchX=null},{passive:true});
setInterval(()=>{if(D){U.slide++;slide()}},3000);
setInterval(()=>{const a=$('#ads');if(a&&a.children.length>1)a.scrollTo({left:a.scrollLeft+a.clientWidth>=a.scrollWidth-4?0:a.scrollLeft+a.firstElementChild.offsetWidth+8,behavior:'smooth'})},5000);
setInterval(async()=>{if(!D?.me||LVL[D.me.role]||document.hidden)return;try{N=await api('notes');notice(null);const b=$('#bell');if(b)b.textContent='🔔'+(N.unread?' '+bn(N.unread):'')}catch{}},60000);
document.addEventListener('click',e=>{const a=e.target.closest('a[data-ad]');if(a)api('ads/'+a.dataset.ad+'/click','POST').catch(()=>{})});
load().catch(e=>{$('#view').textContent=e.message});

/* ---- ডিভাইস, অটো লগ-আউট, নতুন অর্ডারের আওয়াজ ---- */
function deviceId(){let d=store('device');if(!/^[a-f0-9]{32}$/.test(d||'')){d=[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('');store('device',d)}return d}
let lastAct=Date.now(),lastPing=Date.now();
for(const ev of ['pointerdown','keydown','scroll'])addEventListener(ev,()=>{if(!D?.me)return;const now=Date.now();if(!idleOver(now))lastAct=now;if(now-lastPing>6e4&&!idleOver(now)){lastPing=now;api('ping','POST').catch(()=>{})}},{passive:true,capture:true});
const idleOver=now=>{const m=+D?.settings?.[LVL[D?.me?.role]?'idleStaff':'idleMember'];return m>0&&now-lastAct>m*6e4};
setInterval(async()=>{if(!D?.me||!idleOver(Date.now())||busy)return;try{await api('logout','POST')}catch{}lastAct=Date.now();closeSheet();files={};U.tab='home';U.atab='dash';await load().catch(()=>{});$('#err').textContent='অনেকক্ষণ কোনো কাজ না হওয়ায় লগআউট হয়েছে।'},15000);
let audio=null,ringer=0,rung=0;
addEventListener('pointerdown',()=>{try{audio||=new AudioContext();audio.resume()}catch{}},{capture:true});
function tone(){if(!audio||store('mute'))return;for(let i=0;i<8;i++){const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*.35;o.type='square';o.frequency.value=i%2?660:990;g.gain.setValueAtTime(.18,t);g.gain.exponentialRampToValueAtTime(.001,t+.3);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.31)}navigator.vibrate?.([400,150,400])}
const stopRing=()=>{clearInterval(ringer);ringer=0};
let known=null,knownFor='',alertOrders=[];
function showAlert(text,order){let b=$('#alertbar');if(!b){b=document.createElement('div');b.id='alertbar';b.setAttribute('role','alert');document.body.append(b)}
  b.innerHTML=`<b>🔔 ${esc(text)}</b>${order?`<pre>${esc(groupText(order))}</pre>`:''}<div class="row">${order?`<button class="p" data-a="acopy">কপি করুন</button><button data-a="ashare">শেয়ার করুন</button>`:''}<button data-a="aclose">ঠিক আছে</button></div>`;
  stopRing();rung=1;tone();ringer=setInterval(()=>{if(++rung>6)return stopRing();tone()},8000)}
/* প্রথমবার চুপ থাকে; তারপর যা নতুন আসে তার জন্য বাজে */
function notice(a){const me=D?.me;if(!me){known=null;return}
  const orders=a?.orders?.filter(o=>o.status==='ok'||o.status==='wait')||[],keys=a?[...orders.map(o=>'o'+o.id),...(a.topups||[]).filter(t=>t.status==='wait').map(t=>'t'+t.id)]:Array.from({length:N.unread||0},(_,i)=>'n'+i);
  if(knownFor!==me.u){knownFor=me.u;known=new Set(keys);return}
  const fresh=keys.filter(k=>!known?.has(k));known=a?new Set([...(known||[]),...keys]):new Set(keys);if(!fresh.length)return;
  const o=orders.find(o=>fresh.includes('o'+o.id));if(o){alertOrders=[o];showAlert('নতুন অর্ডার #'+o.id,o)}else showAlert(a?'নতুন টাকা জমার অনুরোধ':'নতুন নোটিফিকেশন আছে')}
LOCAL.aclose=()=>{stopRing();$('#alertbar')?.remove()};
LOCAL.acopy=(x,b)=>{stopRing();navigator.clipboard.writeText(groupText(alertOrders[0])).then(()=>{b.textContent='কপি হয়েছে ✓'}).catch(()=>{})};
LOCAL.ashare=(x,b)=>{stopRing();const text=groupText(alertOrders[0]);if(navigator.share)navigator.share({text}).catch(()=>{});else LOCAL.acopy(x,b)};
LOCAL.mute=(x,b)=>{store('mute',store('mute')?'':'1');b.textContent=store('mute')?'🔕 আওয়াজ বন্ধ':'🔊 আওয়াজ চালু';if(!store('mute'))tone()};

function smsFields(){const s=A.secret,last=String(s.smsLast||'').split('|');
  return `<h2>SMS (পাসওয়ার্ড রিসেট করলে গ্রাহককে যাবে)</h2>${sel('smsMode','কীভাবে পাঠাবেন',[['','বন্ধ'],['textbee','নিজের অ্যান্ড্রয়েড ফোন (textbee)'],['custom','কেনা SMS গেটওয়ে']],s.smsMode)}
  <details class="card"><summary>নিজের ফোন (textbee)</summary><p class="mut">textbee.dev-এ অ্যাকাউন্ট খুলে ফোনে অ্যাপ বসান, ফোন যোগ করুন, তারপর Device ID আর API key এখানে দিন। ফোন চালু ও অনলাইনে থাকতে হবে।</p>${field('smsDevice','Device ID',s.smsDevice)}${field('smsKey','API key'+(s.smsKeySet?' (সেভ করা আছে, খালি রাখুন)':''),'','password')}</details>
  <details class="card"><summary>কেনা গেটওয়ে</summary><p class="mut">প্রোভাইডারের ডকুমেন্ট দেখে পূরণ করুন। নম্বরের জায়গায় {num} (01…) বা {num880} (8801…), লেখার জায়গায় {msg}।</p>${field('smsUrl','API ঠিকানা (https://…)',s.smsUrl)}${sel('smsMethod','পদ্ধতি',[['POST','POST'],['GET','GET']],s.smsMethod)}${field('smsHeaders','হেডার JSON'+(s.smsHeadersSet?' (সেভ করা আছে, খালি রাখুন)':' (না লাগলে খালি)'),'','password')}${field('smsBody','বডি (POST হলে), যেমন {"to":"{num880}","text":"{msg}"}',s.smsBody)}${field('smsSuccess','সফল হলে উত্তরে যে লেখা থাকে (ঐচ্ছিক)',s.smsSuccess)}</details>
  ${s.smsMode?`${field('smsnum','পরীক্ষার নম্বর','','tel')}${btn('smstest','পরীক্ষা SMS পাঠান')}<p class="mut">আগে সেটিংস সেভ করুন।${last[1]?` শেষ ফল: ${esc(last[1])} · ${when(+last[0])}`:''}</p>`:''}`}
