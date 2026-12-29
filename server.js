'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const PORT=process.env.PORT||3000, DIR=process.env.DATA_DIR||path.join(__dirname,'data');
fs.mkdirSync(DIR,{recursive:true});
const db=new DatabaseSync(path.join(DIR,'data.db'));
db.exec(`
CREATE TABLE IF NOT EXISTS users(u TEXT PRIMARY KEY, hash TEXT, role TEXT, name TEXT, locked INTEGER DEFAULT 0, status TEXT DEFAULT 'ok', balance INTEGER DEFAULT 0, parent TEXT, rate REAL, logo INTEGER, docs TEXT, ref TEXT, refpaid INTEGER DEFAULT 0, at INTEGER);
CREATE TABLE IF NOT EXISTS sessions(t TEXT PRIMARY KEY, u TEXT, exp INTEGER);
CREATE TABLE IF NOT EXISTS packs(id INTEGER PRIMARY KEY, op TEXT, type TEXT, name TEXT, gb REAL, min INTEGER, days INTEGER, price INTEGER, offer INTEGER, until INTEGER, anim TEXT, img INTEGER);
CREATE TABLE IF NOT EXISTS offers(id INTEGER PRIMARY KEY, name TEXT, pct INTEGER, op TEXT, anim TEXT, ends TEXT, ids TEXT, active INTEGER, img INTEGER);
CREATE TABLE IF NOT EXISTS banners(id INTEGER PRIMARY KEY, text TEXT, img INTEGER);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, token TEXT UNIQUE, buyer TEXT, num TEXT, kind TEXT, op TEXT, label TEXT, amt INTEGER, paid INTEGER DEFAULT 0, agent TEXT, cut INTEGER DEFAULT 0, days INTEGER, remind INTEGER, status TEXT, at INTEGER, paid_at INTEGER);
CREATE TABLE IF NOT EXISTS topups(id INTEGER PRIMARY KEY, u TEXT, amt INTEGER, method TEXT, trx TEXT, status TEXT, at INTEGER, by TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS trx_once ON topups(method,trx) WHERE status<>'bad';
CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY, at INTEGER, u TEXT, amt INTEGER, bal INTEGER, note TEXT, by TEXT);
CREATE TABLE IF NOT EXISTS files(id INTEGER PRIMARY KEY, mime TEXT, data BLOB, private INTEGER);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS log(id INTEGER PRIMARY KEY, at INTEGER, by TEXT, what TEXT);
`);
for(const t of ['packs','offers','orders'])if(!db.prepare(`PRAGMA table_info(${t})`).all().some(c=>c.name==='district'))db.exec(`ALTER TABLE ${t} ADD COLUMN district TEXT NOT NULL DEFAULT ''`);
for(const [t,c] of [['packs','code'],['orders','code'],['orders','api'],['orders','apinote']])if(!db.prepare(`PRAGMA table_info(${t})`).all().some(x=>x.name===c))db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} TEXT NOT NULL DEFAULT ''`);
/* পাঠানোর মাঝখানে সার্ভার বন্ধ হলে ফল অজানা, তাই হাতে মিলিয়ে দেখতে হবে */
db.exec("UPDATE orders SET api='check', apinote='সার্ভার বন্ধ হয়েছিল, প্রোভাইডারে মিলিয়ে দেখুন' WHERE api='sending'");
const q=(s,...a)=>db.prepare(s).all(...a), one=(s,...a)=>db.prepare(s).get(...a), run=(s,...a)=>db.prepare(s).run(...a);

const OPS=['gp','robi','bl','at'], TYPES=['এমবি','মিনিট','বান্ডেল'], ANIMS=['','ball','kick','rain','storm','fire','gift'], PAYS=['bkash','nagad','rocket'];
const DISTRICTS='বাগেরহাট বান্দরবান বরগুনা বরিশাল ভোলা বগুড়া ব্রাহ্মণবাড়িয়া চাঁদপুর চট্টগ্রাম চুয়াডাঙ্গা কক্সবাজার কুমিল্লা ঢাকা দিনাজপুর ফরিদপুর ফেনী গাইবান্ধা গাজীপুর গোপালগঞ্জ হবিগঞ্জ জামালপুর যশোর ঝালকাঠি ঝিনাইদহ জয়পুরহাট খাগড়াছড়ি খুলনা কিশোরগঞ্জ কুড়িগ্রাম কুষ্টিয়া লক্ষ্মীপুর লালমনিরহাট মাদারীপুর মাগুরা মানিকগঞ্জ মেহেরপুর মৌলভীবাজার মুন্সিগঞ্জ ময়মনসিংহ নওগাঁ নড়াইল নারায়ণগঞ্জ নরসিংদী নাটোর চাঁপাইনবাবগঞ্জ নেত্রকোনা নীলফামারী নোয়াখালী পাবনা পঞ্চগড় পটুয়াখালী পিরোজপুর রাজবাড়ী রাজশাহী রাঙামাটি রংপুর সাতক্ষীরা শরীয়তপুর শেরপুর সিরাজগঞ্জ সুনামগঞ্জ সিলেট টাঙ্গাইল ঠাকুরগাঁও'.split(' ');
const district=v=>{const d=String(v||'');need(!d||DISTRICTS.includes(d),'জেলা ঠিক নেই।');return d};
const LVL={customer:0,shop:0,agent:0,sub:1,admin:2,owner:3};
class Bad extends Error{constructor(m,c=400){super(m);this.code=c}}
const need=(ok,m,c)=>{if(!ok)throw new Bad(m,c)};
const str=(v,max,m)=>{need(typeof v==='string'&&v.trim()&&v.trim().length<=max,m);return v.trim()};
const int=(v,lo,hi,m)=>{const n=Number(v);need(Number.isInteger(n)&&n>=lo&&n<=hi,m);return n};
const isPhone=v=>typeof v==='string'&&/^01[3-9]\d{8}$/.test(v);
const phone=v=>{need(isPhone(v),'১১ সংখ্যার সঠিক নম্বর দিন (ইংরেজি অংকে)।');return v};
const password=(v,min)=>{need(typeof v==='string'&&v.length>=min&&v.length<=200,`পাসওয়ার্ড কমপক্ষে ${min} অক্ষর দিন।`);return v};
const hashPw=pw=>{const s=crypto.randomBytes(16);return s.toString('hex')+':'+crypto.scryptSync(pw,s,64).toString('hex')};
const checkPw=(pw,h)=>{const [s,k]=h.split(':');return crypto.timingSafeEqual(crypto.scryptSync(pw,Buffer.from(s,'hex'),64),Buffer.from(k,'hex'))};
const sha=t=>crypto.createHash('sha256').update(t).digest('hex');
const today=()=>new Date(Date.now()+6*36e5).toISOString().slice(0,10);
const audit=(by,what)=>run('INSERT INTO log(at,by,what) VALUES(?,?,?)',Date.now(),by,what);
const user=u=>one('SELECT * FROM users WHERE u=?',String(u));

if(!one("SELECT 1 FROM users WHERE role='owner'")){
  const pw=process.env.OWNER_PASSWORD||'';
  if(pw.length<10){console.error('প্রথমবার চালাতে OWNER_PASSWORD (কমপক্ষে ১০ অক্ষর) দিন।');process.exit(1)}
  run("INSERT INTO users(u,hash,role,name,at) VALUES('owner',?,'owner','ওনার',?)",hashPw(pw),Date.now());
}

/* ---- সেটিংস, দাম ---- */
const DEF={company:'নাগরিক রিচার্জ অ্যাপ',arOn:'',arUrl:'',arMethod:'POST',arHeaders:'',arBody:'',arSuccess:'',arOp_gp:'GP',arOp_robi:'ROBI',arOp_bl:'BL',arOp_at:'AIRTEL',color:'#0b6b63',paynote:'',bkash:'',nagad:'',rocket:'',refBonus:'0',refNew:'0',shopComm:'2',agentRate:'3',bills:'',logo:'',logo_gp:'',logo_robi:'',logo_bl:'',logo_at:'',tgToken:'',tgChat:''};
const settings=()=>({...DEF,...Object.fromEntries(q('SELECT * FROM settings').map(r=>[r.k,r.v]))});
const isSecret=k=>k.startsWith('tg')||k.startsWith('ar');
const publicSettings=()=>Object.fromEntries(Object.entries(settings()).filter(([k])=>!isSecret(k)));
const offers=()=>q('SELECT * FROM offers').map(o=>({...o,ids:JSON.parse(o.ids),live:!!o.active&&(!o.ends||o.ends>=today())}));
/* dist: গ্রাহকের বেছে নেওয়া জেলা; null হলে স্টাফের জন্য সব প্যাকেজ */
function priced(dist){const live=offers().filter(o=>o.live),now=Date.now(),all=dist===null;
  return q('SELECT * FROM packs').filter(p=>all||!p.district||p.district===dist).map(p=>{const d=live.filter(o=>(!o.district||o.district===(all?p.district:dist))&&(!o.op||o.op===p.op)&&(!o.ids.length||o.ids.includes(p.id))).sort((a,b)=>b.pct-a.pct)[0];
    const sale=p.offer&&(!p.until||p.until>now),base=sale?p.offer:p.price;
    return {...p,until:sale?p.until:0,cost:d?Math.round(base*(100-d.pct)/100):base,deal:d?d.name:''}})}
function commOf(shop){const s=settings(),a=shop.parent&&user(shop.parent);let c=shop.rate??Number(s.shopComm);
  if(a)c=Math.min(c,a.rate??Number(s.agentRate));return {c,agent:a,arate:a?(a.rate??Number(s.agentRate)):0}}

/* ---- টাকা: ব্যালেন্স শুধু এখান দিয়ে বদলায় ---- */
function money(u,amt,note,by){
  const a=user(u);need(a,'অ্যাকাউন্ট নেই।',404);const bal=a.balance+amt;need(bal>=0,'ব্যালেন্সে যথেষ্ট টাকা নেই।');
  run('UPDATE users SET balance=? WHERE u=?',bal,u);run('INSERT INTO ledger(at,u,amt,bal,note,by) VALUES(?,?,?,?,?,?)',Date.now(),u,amt,bal,note,by);
}

/* ---- ছবি ---- */
function saveImg(data,priv){
  if(!data)return null;const m=/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(data));need(m,'ছবিটা JPG বা PNG হতে হবে।');
  const b=Buffer.from(m[2],'base64');need(b.length<=600000,'ছবিটা অনেক বড়।');
  need(m[1]==='png'?b.subarray(0,4).toString('hex')==='89504e47':b[0]===0xff&&b[1]===0xd8,'ছবির ফাইল ঠিক নেই।');
  return Number(run('INSERT INTO files(mime,data,private) VALUES(?,?,?)','image/'+m[1],b,priv?1:0).lastInsertRowid);
}

/* ---- টেলিগ্রাম গ্রুপ (ঐচ্ছিক) ---- */
const outbox=[];
function telegram(o){const s=settings();if(s.tgToken&&s.tgChat)outbox.push({url:`https://api.telegram.org/bot${s.tgToken}/sendMessage`,body:{chat_id:s.tgChat,text:`পরিশোধিত অর্ডার #${o.id}\nনম্বর: ${o.num}\n${o.label}\n${o.amt} টাকা${o.district?'\nজেলা: '+o.district:''}`}})}
function flush(){for(const m of outbox.splice(0))fetch(m.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(m.body),signal:AbortSignal.timeout(8000)}).catch(()=>console.error('টেলিগ্রামে পাঠানো যায়নি'))}

/* ---- অটো রিচার্জ: ওনার সেটিংসে প্রোভাইডারের API বসালে চালু হয় ---- */
const jobs=[];
function autoSend(id){const s=settings(),o=one('SELECT * FROM orders WHERE id=?',id);
  if(s.arOn!=='1'||o.status!=='ok'||o.api||!(o.kind==='recharge'||(o.kind==='pack'&&o.code)))return;
  const val={num:o.num,amt:String(o.amt),op:s['arOp_'+o.op],code:o.code,id:String(o.id)};
  const fill=(t,enc)=>t.replace(/\{(num|amt|op|code|id)\}/g,(m,k)=>enc(val[k]));
  const json=v=>JSON.stringify(v).slice(1,-1);
  run("UPDATE orders SET api='sending' WHERE id=?",id);
  jobs.push({id,success:s.arSuccess,url:fill(s.arUrl,encodeURIComponent),method:s.arMethod,
    headers:{'Content-Type':'application/json',...JSON.parse(s.arHeaders||'{}')},body:s.arMethod==='GET'?undefined:fill(s.arBody,json)})}
/* একবারই পাঠানো হয়। ফল নিশ্চিত না হলে নিজে থেকে আবার পাঠায় না, তাতে দুবার রিচার্জ হতে পারে */
async function sendJob(j){let ok=false,note='';
  try{const r=await fetch(j.url,{method:j.method,headers:j.headers,body:j.body,redirect:'error',signal:AbortSignal.timeout(30000)});
    const t=await r.text();ok=r.ok&&t.includes(j.success);note=r.status+' '+t.slice(0,200)}
  catch(e){note='উত্তর পাওয়া যায়নি'}
  db.exec('BEGIN IMMEDIATE');
  try{const o=one('SELECT * FROM orders WHERE id=?',j.id);
    if(o&&o.api==='sending'){run('UPDATE orders SET api=?, apinote=? WHERE id=?',ok?'sent':'check',note,o.id);
      if(ok){run("UPDATE orders SET status='done' WHERE id=?",o.id);complete(o,'auto')}
      audit('auto',`অর্ডার #${o.id}: অটো রিচার্জ ${ok?'সফল':'হাতে মিলিয়ে দেখুন'}`)}
    db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');console.error(e)}}
/* অর্ডার সম্পন্ন হলে কমিশন ও রেফারেল */
function complete(o,by){
  if(o.cut&&user(o.agent))money(o.agent,o.cut,`অর্ডার #${o.id} কমিশন`,by);
  const c=o.buyer&&user(o.buyer),s=settings();
  if(c?.role==='customer'&&c.ref&&!c.refpaid&&user(c.ref)){const a=Number(s.refBonus),b=Number(s.refNew);if(a||b){
    if(a)money(c.ref,a,`রেফারেল বোনাস (${c.u})`,'system');if(b)money(c.u,b,'রেফারেল বোনাস','system');run('UPDATE users SET refpaid=1 WHERE u=?',c.u)}}
}

const hits=new Map();
function limited(key,max,ms){const now=Date.now(),a=(hits.get(key)||[]).filter(t=>now-t<ms);a.push(now);hits.set(key,a);return a.length>max}
setInterval(()=>{hits.clear();run('DELETE FROM sessions WHERE exp<?',Date.now())},36e5).unref();

const routes=[];
/* who: null = সবাই, 'in' = লগইন লাগবে, সংখ্যা = স্টাফ স্তর, 'agent' */
const on=(method,p,who,fn)=>routes.push({method,re:new RegExp('^/api/'+p+'$'),who,fn});
const profile=a=>a&&{u:a.u,role:a.role,name:a.name,balance:a.balance,logo:a.logo,status:a.status,comm:a.role==='shop'?commOf(a).c:a.role==='agent'?(a.rate??Number(settings().agentRate)):0};

on('GET','public',null,({me,query})=>{const dist=LVL[me?.role]>=1?null:district(query.get('district'));return {districts:DISTRICTS,settings:publicSettings(),packs:dist===null?priced(dist):priced(dist).map(({code,...p})=>p),offers:offers().filter(o=>o.live&&(dist===null||!o.district||o.district===dist)),banners:q('SELECT * FROM banners'),me:profile(me)||null}});

/* ---- অ্যাকাউন্ট ---- */
function startSession(u,res,secure){const t=crypto.randomBytes(32).toString('base64url');run('INSERT INTO sessions VALUES(?,?,?)',sha(t),u,Date.now()+7*864e5);
  res.setHeader('Set-Cookie',`sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${secure?'; Secure':''}`)}
on('POST','register',null,({body,ip,res,secure})=>{
  need(!limited('r'+ip,5,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);const u=phone(body.u);need(!user(u),'এই নম্বরে আগেই অ্যাকাউন্ট আছে।');
  const ref=body.ref?phone(body.ref):null;if(ref)need(ref!==u&&user(ref)?.role==='customer','রেফারেল নম্বরটা ঠিক নেই।');
  run("INSERT INTO users(u,hash,role,name,ref,at) VALUES(?,?,'customer',?,?,?)",u,hashPw(password(body.pw,6)),str(body.name,60,'নাম দিন।'),ref,Date.now());
  startSession(u,res,secure);return {};
});
function newShop(body,parent){
  const u=phone(body.u);need(!user(u),'এই নম্বরে আগেই অ্যাকাউন্ট আছে।');const d=body.docs||{};
  need(['trade','shop','front','back','self'].every(k=>d[k]),'ট্রেড লাইসেন্স, দোকান, আইডি কার্ডের দুই পাশ আর নিজের ছবি দিন।');
  const docs=Object.fromEntries(['trade','shop','front','back','self'].map(k=>[k,saveImg(d[k],true)]));docs.owner=str(body.owner,60,'আপনার নাম দিন।');
  run("INSERT INTO users(u,hash,role,name,status,parent,logo,docs,at) VALUES(?,?,'shop',?,'wait',?,?,?,?)",u,hashPw(password(body.pw,8)),str(body.name,60,'দোকানের নাম দিন।'),parent,saveImg(body.logo),JSON.stringify(docs),Date.now());
  return {};
}
on('POST','apply',null,({body,ip})=>{need(!limited('a'+ip,3,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);return newShop(body,null)});
on('POST','login',null,({body,ip,res,secure})=>{
  const u=String(body.u||'').toLowerCase(),pw=String(body.pw||'');
  need(!limited('l'+ip,30,9e5)&&!limited('l'+ip+u,6,9e5),'অনেকবার ভুল হয়েছে। ১৫ মিনিট পরে চেষ্টা করুন।',429);
  const a=user(u);need(a&&pw.length<=200&&checkPw(pw,a.hash),'ইউজারনেম বা পাসওয়ার্ড ভুল।',401);need(!a.locked,'এই অ্যাকাউন্ট লক করা আছে।',403);
  need(a.status==='ok',a.status==='wait'?'আপনার আবেদন এখনো অনুমোদন হয়নি।':'আপনার আবেদন বাতিল হয়েছে।',403);
  startSession(u,res,secure);return {};
});
on('POST','logout','in',({sid,res})=>{run('DELETE FROM sessions WHERE t=?',sha(sid));res.setHeader('Set-Cookie','sid=; Path=/; Max-Age=0');return {}});
on('POST','password','in',({body,me})=>{need(checkPw(String(body.old||''),me.hash),'পুরনো পাসওয়ার্ড ভুল।');run('UPDATE users SET hash=? WHERE u=?',hashPw(password(body.pw,LVL[me.role]?10:8)),me.u);run('DELETE FROM sessions WHERE u=?',me.u);return {}});

/* ---- অর্ডার ---- */
const BILLS={electric:'বিদ্যুৎ বিল',gas:'গ্যাস বিল',dish:'ডিশ বিল'};
on('POST','orders',null,({body,ip,me})=>{
  need(!me||me.role==='customer'||me.role==='shop','এই অ্যাকাউন্ট দিয়ে কেনা যায় না।',403);
  need(!limited('o'+(me?.u||ip),me?.role==='shop'?300:20,36e5),'অনেকবার অর্ডার হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।',429);
  let num,op='',label,amt,days=0,code='',kind=body.kind;const dist=district(body.district);
  if(kind==='pack'){num=phone(body.num);const p=priced(dist).find(p=>p.id===Number(body.pack));need(p,'এই প্যাকেজ আর নেই বা আপনার বেছে নেওয়া জেলার জন্য না।',404);({op,cost:amt,days,code}=p);label=p.name}
  else if(kind==='recharge'){num=phone(body.num);op=body.op;need(OPS.includes(op),'অপারেটর বেছে নিন।');amt=int(body.amt,20,5000,'রিচার্জ ২০ থেকে ৫০০০ টাকার মধ্যে দিন।');need(body.loanok===true,'লোনের সতর্কবার্তায় টিক দিন।');label='ব্যালেন্স রিচার্জ'}
  else if(kind==='bill'){need(settings().bills==='1','বিল সেবা এখন বন্ধ।');need(Object.hasOwn(BILLS,body.bill),'বিলের ধরন বেছে নিন।');num=str(body.num,40,'মিটার বা গ্রাহক নম্বর দিন।');amt=int(body.amt,20,50000,'টাকার অঙ্ক দিন।');label=BILLS[body.bill]}
  else need(false,'ভুল অনুরোধ।');
  const wallet=!!body.wallet;need(!wallet||me,'ব্যালেন্স দিয়ে কিনতে লগইন করুন।',401);need(me?.role!=='shop'||wallet,'দোকানের অর্ডার ব্যালেন্স থেকে হবে।');
  let paid=0,agent=null,cut=0;
  if(wallet){paid=amt;if(me.role==='shop'&&kind==='pack'){const k=commOf(me);paid=Math.round(amt*(100-k.c)/100);if(k.agent){agent=k.agent.u;cut=Math.max(0,Math.round(amt*(k.arate-k.c)/100))}}}
  const token=crypto.randomBytes(18).toString('base64url');
  const id=Number(run('INSERT INTO orders(token,buyer,num,kind,op,label,amt,paid,agent,cut,days,remind,status,at,paid_at,district,code) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',token,me?.u??null,num,kind,op,label,amt,paid,agent,cut,days,body.remind?1:0,wallet?'ok':'wait',Date.now(),wallet?Date.now():null,dist,code).lastInsertRowid);
  if(wallet){money(me.u,-paid,`অর্ডার #${id}: ${label}`,me.u);telegram({id,num,label,amt,district:dist});autoSend(id)}
  return {token};
});
const pubOrder='id,num,label,amt,paid,status,at,kind,op,days,district';
on('POST','track',null,({body,me})=>{const t=Array.isArray(body.tokens)?body.tokens.slice(0,30).map(String):[];
  const mine=me?q(`SELECT ${pubOrder} FROM orders WHERE buyer=? ORDER BY id DESC LIMIT 100`,me.u):[];
  const extra=t.map(k=>one(`SELECT ${pubOrder} FROM orders WHERE token=?`,k)).filter(o=>o&&!mine.some(m=>m.id===o.id));
  return {orders:[...mine,...extra].sort((a,b)=>b.id-a.id),ledger:me?q('SELECT at,amt,bal,note FROM ledger WHERE u=? ORDER BY id DESC LIMIT 50',me.u):[],topups:me?q('SELECT amt,method,trx,status,at FROM topups WHERE u=? ORDER BY id DESC LIMIT 20',me.u):[]}});
const NEXT={wait:['ok','bad'],ok:['done','bad'],done:[],bad:[]};
on('POST','orders/(\\d+)',1,({body,me,m})=>{
  const o=one('SELECT * FROM orders WHERE id=?',+m[1]);need(o,'অর্ডার নেই।',404);need(NEXT[o.status].includes(body.status),'এই অবস্থা থেকে এটা করা যায় না।',409);need(o.api!=='sending','অটো রিচার্জ চলছে। একটু পরে রিফ্রেশ করুন।',409);
  run('UPDATE orders SET status=?,paid_at=COALESCE(paid_at,?) WHERE id=?',body.status,body.status==='ok'?Date.now():null,o.id);
  if(body.status==='ok'){telegram(o);autoSend(o.id)}
  if(body.status==='bad'&&o.paid&&user(o.buyer))money(o.buyer,o.paid,`অর্ডার #${o.id} বাতিল, টাকা ফেরত`,me.u);
  if(body.status==='done')complete(o,me.u);
  audit(me.u,`অর্ডার #${o.id}: ${o.status} → ${body.status}`);return {};
});

/* ---- ব্যালেন্স যোগের অনুরোধ (API না আসা পর্যন্ত হাতে যাচাই) ---- */
on('POST','topups','in',({body,me})=>{need(['customer','shop','agent'].includes(me.role),'ভুল অনুরোধ।');need(!limited('t'+me.u,10,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);
  need(PAYS.includes(body.method)&&settings()[body.method],'এই মাধ্যমটা এখন চালু নেই।');const amt=int(body.amt,20,50000,'২০ থেকে ৫০০০০ টাকার মধ্যে দিন।'),trx=str(body.trx,30,'ট্রানজেকশন আইডি দিন।').toUpperCase();
  need(/^[A-Z0-9]{6,30}$/.test(trx),'ট্রানজেকশন আইডি ঠিক নেই।');need(!one("SELECT 1 FROM topups WHERE method=? AND trx=? AND status<>'bad'",body.method,trx),'এই ট্রানজেকশন আইডি আগেই জমা হয়েছে।');
  run("INSERT INTO topups(u,amt,method,trx,status,at) VALUES(?,?,?,?,'wait',?)",me.u,amt,body.method,trx,Date.now());return {}});
on('POST','topups/(\\d+)',2,({body,me,m})=>{const t=one('SELECT * FROM topups WHERE id=?',+m[1]);need(t&&t.status==='wait','এটা আগেই শেষ হয়েছে।',409);need(['ok','bad'].includes(body.status),'ভুল অনুরোধ।');
  run('UPDATE topups SET status=?,by=? WHERE id=?',body.status,me.u,t.id);if(body.status==='ok')money(t.u,t.amt,`ব্যালেন্স যোগ (${t.method} ${t.trx})`,me.u);audit(me.u,`টপ-আপ #${t.id}: ${body.status}`);return {}});

/* ---- স্টাফ ---- */
on('GET','admin',1,({me})=>{const hi=LVL[me.role]>=2;return {offers:offers(),
  orders:q('SELECT * FROM orders ORDER BY id DESC LIMIT 500').map(({token,...o})=>o),
  users:hi?q('SELECT u,role,name,locked,status,balance,parent,rate,logo,docs,at FROM users ORDER BY at DESC').map(a=>({...a,docs:a.docs?JSON.parse(a.docs):null})):[],
  topups:hi?q('SELECT * FROM topups ORDER BY id DESC LIMIT 200'):[],
  ledger:hi?q('SELECT * FROM ledger ORDER BY id DESC LIMIT 200'):[],
  log:hi?q('SELECT * FROM log ORDER BY id DESC LIMIT 100'):[],
  secret:me.role==='owner'?Object.fromEntries(Object.entries(settings()).filter(([k])=>isSecret(k))):null}});
on('POST','packs',2,({body,me})=>{
  need(OPS.includes(body.op),'অপারেটর ভুল।');need(TYPES.includes(body.type),'ধরন ভুল।');
  const price=int(body.price,1,100000,'আসল দাম দিন।'),offer=int(body.offer||0,0,100000,'ছাড়ের দাম ভুল।');need(!offer||offer<price,'ছাড়ের দাম আসল দামের চেয়ে কম হতে হবে।');
  const hours=Number(body.hours)||0,old=body.id?one('SELECT * FROM packs WHERE id=?',+body.id):null;
  const d=[body.op,body.type,str(body.name,80,'নাম দিন।'),Math.min(10000,Math.max(0,Number(body.gb)||0)),int(body.min||0,0,100000,'মিনিট ভুল।'),int(body.days,1,3650,'মেয়াদ দিন।'),price,offer,
    hours>0?Date.now()+hours*36e5:(body.noend?0:old?.until||0),ANIMS.includes(body.anim)?body.anim:'',saveImg(body.img)??old?.img??null,district(body.district),String(body.code||'').trim()];
  need(/^[\w.-]{0,40}$/.test(d[12]),'API কোডে শুধু ইংরেজি অক্ষর, সংখ্যা, ডট বা ড্যাশ দিন।');
  if(old)run('UPDATE packs SET op=?,type=?,name=?,gb=?,min=?,days=?,price=?,offer=?,until=?,anim=?,img=?,district=?,code=? WHERE id=?',...d,old.id);
  else run('INSERT INTO packs(op,type,name,gb,min,days,price,offer,until,anim,img,district,code) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',...d);
  audit(me.u,`প্যাকেজ সেভ: ${d[2]}, ${price} টাকা`);return {}});
on('DELETE','packs/(\\d+)',2,({me,m})=>{const id=+m[1];run('DELETE FROM packs WHERE id=?',id);
  for(const o of offers())if(o.ids.includes(id)){const ids=o.ids.filter(i=>i!==id);run('UPDATE offers SET ids=?,active=? WHERE id=?',JSON.stringify(ids),ids.length?o.active:0,o.id)}
  audit(me.u,'প্যাকেজ মুছেছেন #'+id);return {}});
on('POST','offers',1,({body,me})=>{
  const name=str(body.name,60,'অফারের নাম দিন।'),pct=int(body.pct,1,50,'ছাড় ১ থেকে ৫০ এর মধ্যে দিন।'),op=body.op||'';need(!op||OPS.includes(op),'অপারেটর ভুল।');
  const ends=String(body.ends||''),ids=(Array.isArray(body.ids)?body.ids:[]).map(Number);need(!ends||(/^\d{4}-\d\d-\d\d$/.test(ends)&&ends>=today()),'শেষ তারিখ আজ বা পরের দিন দিন।');
  const dist=district(body.district),packs=q('SELECT id,op,district FROM packs');need(ids.every(i=>packs.some(p=>p.id===i&&(!op||p.op===op)&&(!dist||!p.district||p.district===dist))),'বেছে নেওয়া সিম বা জেলার বাইরের প্যাকেজে টিক আছে।');
  const old=body.id?one('SELECT * FROM offers WHERE id=?',+body.id):null;
  const d=[name,pct,op,ANIMS.includes(body.anim)?body.anim:'',ends,JSON.stringify(ids),body.active===false?0:1,saveImg(body.img)??old?.img??null,dist];
  if(old)run('UPDATE offers SET name=?,pct=?,op=?,anim=?,ends=?,ids=?,active=?,img=?,district=? WHERE id=?',...d,old.id);else run('INSERT INTO offers(name,pct,op,anim,ends,ids,active,img,district) VALUES(?,?,?,?,?,?,?,?,?)',...d);
  audit(me.u,`অফার সেভ: ${name}, ${pct}%`);return {}});
on('DELETE','offers/(\\d+)',1,({me,m})=>{run('DELETE FROM offers WHERE id=?',+m[1]);audit(me.u,'অফার মুছেছেন #'+m[1]);return {}});
on('POST','banners',2,({body,me})=>{const t=str(body.text,100,'ব্যানারের লেখা দিন।'),old=body.id?one('SELECT * FROM banners WHERE id=?',+body.id):null,img=saveImg(body.img)??old?.img??null;
  if(old)run('UPDATE banners SET text=?,img=? WHERE id=?',t,img,old.id);else run('INSERT INTO banners(text,img) VALUES(?,?)',t,img);audit(me.u,'ব্যানার সেভ: '+t);return {}});
on('DELETE','banners/(\\d+)',2,({m})=>{run('DELETE FROM banners WHERE id=?',+m[1]);return {}});

const below=(me,u)=>{const a=user(u);need(a,'অ্যাকাউন্ট নেই।',404);need(a.role!=='owner'&&(LVL[a.role]<LVL[me.role]),'এই ক্ষমতা আপনার নেই।',403);return a};
on('POST','users',2,({body,me})=>{const u=String(body.u||'').toLowerCase(),role=body.role;
  need(/^[a-z][a-z0-9]{2,19}$/.test(u),'ইউজারনেম ইংরেজি অক্ষর দিয়ে শুরু, ৩ থেকে ২০ অক্ষর।');need(!user(u),'এই নাম আগে থেকেই আছে।');
  need(['admin','sub','agent'].includes(role)&&(role!=='admin'||me.role==='owner'),'এই পদ খোলার ক্ষমতা আপনার নেই।',403);
  run('INSERT INTO users(u,hash,role,name,at) VALUES(?,?,?,?,?)',u,hashPw(password(body.pw,10)),role,u,Date.now());audit(me.u,`অ্যাকাউন্ট খুলেছেন: ${u} (${role})`);return {}});
on('POST','users/(\\w+)',2,({body,me,m})=>{const a=below(me,m[1]),act=body.act;
  if(act==='lock'){run('UPDATE users SET locked=? WHERE u=?',body.locked?1:0,a.u);run('DELETE FROM sessions WHERE u=?',a.u)}
  else if(act==='status'){need(a.role==='shop'&&['ok','bad'].includes(body.status),'ভুল অনুরোধ।');run('UPDATE users SET status=? WHERE u=?',body.status,a.u)}
  else if(act==='reset'){run('UPDATE users SET hash=? WHERE u=?',hashPw(password(body.pw,10)),a.u);run('DELETE FROM sessions WHERE u=?',a.u)}
  else if(act==='money'){need(['agent','shop','customer'].includes(a.role),'এই অ্যাকাউন্টে ব্যালেন্স রাখা হয় না।');const amt=int(body.amt,me.role==='owner'?-1000000:1,100000,'টাকার অঙ্ক ঠিক নেই।');need(amt!==0,'টাকার অঙ্ক দিন।');money(a.u,amt,amt>0?'ব্যালেন্স দেওয়া হয়েছে':'ব্যালেন্স সংশোধন',me.u)}
  else if(act==='rate'){need(me.role==='owner','কমিশন শুধু ওনার বদলাতে পারেন।',403);need(['agent','shop'].includes(a.role),'ভুল অনুরোধ।');const r=Number(body.rate);need(r>=0&&r<=20,'কমিশন ০ থেকে ২০% এর মধ্যে দিন।');run('UPDATE users SET rate=? WHERE u=?',r,a.u)}
  else need(false,'ভুল অনুরোধ।');
  audit(me.u,`${a.u}: ${act}${act==='money'?' '+body.amt:''}`);return {}});
on('DELETE','users/(\\w+)',2,({me,m})=>{const a=below(me,m[1]);need(!a.balance,'ব্যালেন্স থাকা অ্যাকাউন্ট মোছা যায় না। লক করুন।');
  run('DELETE FROM users WHERE u=?',a.u);run('DELETE FROM sessions WHERE u=?',a.u);run('UPDATE users SET parent=NULL WHERE parent=?',a.u);audit(me.u,'অ্যাকাউন্ট মুছেছেন: '+a.u);return {}});
on('POST','settings',3,({body,me})=>{
  const s=body,out={company:str(s.company,60,'নাম দিন।'),color:/^#[0-9a-f]{6}$/i.test(s.color)?s.color:need(false,'রঙ ভুল।'),paynote:String(s.paynote||'').slice(0,300),bills:s.bills?'1':'',
    refBonus:String(int(s.refBonus||0,0,10000,'রেফারেল বোনাস ভুল।')),refNew:String(int(s.refNew||0,0,10000,'রেফারেল বোনাস ভুল।')),tgToken:String(s.tgToken||'').trim(),tgChat:String(s.tgChat||'').trim()};
  need(!out.tgToken||/^\d+:[\w-]+$/.test(out.tgToken),'টেলিগ্রাম টোকেন ঠিক নেই।');
  for(const k of PAYS){out[k]=String(s[k]||'').trim();need(!out[k]||isPhone(out[k]),'পেমেন্ট নম্বর ঠিক নেই।')}
  for(const k of ['shopComm','agentRate']){const n=Number(s[k]);need(n>=0&&n<=20,'কমিশন ০ থেকে ২০% এর মধ্যে দিন।');out[k]=String(n)}
  for(const k of ['logo','logo_gp','logo_robi','logo_bl','logo_at']){const id=saveImg(s[k]);if(id)out[k]=String(id)}
  out.arOn=s.arOn?'1':'';out.arMethod=s.arMethod==='GET'?'GET':'POST';
  for(const [k,max] of [['arUrl',500],['arHeaders',1000],['arBody',2000],['arSuccess',100],...OPS.map(o=>['arOp_'+o,20])]){out[k]=String(s[k]||'').trim();need(out[k].length<=max,'API-এর কোনো ঘরের লেখা বেশি বড়।')}
  if(out.arHeaders){let h;try{h=JSON.parse(out.arHeaders)}catch{}need(h&&typeof h==='object'&&!Array.isArray(h),'API হেডার JSON আকারে দিন।')}
  if(out.arOn){need(/^https:\/\//.test(out.arUrl)||/^http:\/\/127\.0\.0\.1[:/]/.test(out.arUrl),'API ঠিকানা https:// দিয়ে শুরু হতে হবে।');need(out.arSuccess,'সফল হলে উত্তরে যে লেখা থাকে সেটা দিন।')}
  for(const [k,v] of Object.entries(out))run('INSERT INTO settings VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v',k,v);audit(me.u,'সেটিংস বদলেছেন');return {}});

/* ---- এজেন্ট ---- */
const myShop=(me,u)=>{const s=user(u);need(s&&s.role==='shop'&&s.parent===me.u,'এই দোকান আপনার না।',403);return s};
on('GET','agent','agent',({me})=>({shops:q("SELECT u,name,status,locked,balance,rate FROM users WHERE parent=?",me.u).map(s=>({...s,comm:commOf(user(s.u)).c})),
  orders:q("SELECT o.id,o.num,o.label,o.amt,o.status,o.cut,u.name shop FROM orders o JOIN users u ON u.u=o.buyer WHERE o.agent=? OR u.parent=? ORDER BY o.id DESC LIMIT 200",me.u,me.u)}));
on('POST','agent/shops','agent',({body,me})=>newShop(body,me.u));
on('POST','agent/shops/(\\d+)','agent',({body,me,m})=>{const s=myShop(me,m[1]);need(s.status==='ok'&&!s.locked,'দোকানটা চালু নেই।');
  const max=me.rate??Number(settings().agentRate),rate=Number(body.rate);need(rate>=0&&rate<=max,`কমিশন ০ থেকে ${max}% এর মধ্যে রাখুন।`);run('UPDATE users SET rate=? WHERE u=?',rate,s.u);
  const amt=int(body.amt||0,0,100000,'টাকার অঙ্ক ঠিক নেই।');if(amt){money(me.u,-amt,'দোকানকে দিয়েছেন: '+s.name,me.u);money(s.u,amt,'এজেন্ট থেকে ব্যালেন্স',me.u)}return {}});

/* ---- সার্ভার ---- */
const FILES={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']};
/* public ফোল্ডারে খোঁজে; আপলোডের সময় ফোল্ডার ভেঙে গেলে server.js-এর পাশ থেকেও নেয় */
const findPage=f=>[path.join(__dirname,'public',f),path.join(__dirname,f)].find(p=>fs.existsSync(p));
for(const [f] of Object.values(FILES))if(!findPage(f))console.error('ফাইল পাওয়া যায়নি: public/'+f+' আপলোড করুন।');
async function readJson(req,max){let n=0;const c=[];for await(const d of req){n+=d.length;need(n<=max,'ছবি বা তথ্য অনেক বড়।',413);c.push(d)}
  let v;try{v=JSON.parse(Buffer.concat(c).toString()||'{}')}catch{need(false,'ভুল অনুরোধ।')}need(v&&typeof v==='object','ভুল অনুরোধ।');return v}
http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','same-origin');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; base-uri 'none'; form-action 'self'");
  const send=(c,o)=>{res.writeHead(c,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(o))};
  try{
    const url=req.url.split('?')[0];
    if(req.method==='GET'&&Object.hasOwn(FILES,url)){const[f,t]=FILES[url],p=findPage(f);need(p,'public/'+f+' ফাইলটা সার্ভারে নেই। আপলোড করুন।',500);const data=fs.readFileSync(p);res.writeHead(200,{'Content-Type':t+'; charset=utf-8'});return res.end(data)}
    const sid=/(?:^|; )sid=([\w-]+)/.exec(req.headers.cookie||'')?.[1];
    const session=()=>sid?one("SELECT users.* FROM sessions JOIN users USING(u) WHERE t=? AND exp>? AND locked=0 AND status='ok'",sha(sid),Date.now()):undefined;
    let m=/^\/files\/(\d+)$/.exec(url);
    if(req.method==='GET'&&m){const f=one('SELECT * FROM files WHERE id=?',+m[1]);need(f&&(!f.private||LVL[session()?.role]>=2),'পাওয়া যায়নি।',404);
      res.writeHead(200,{'Content-Type':f.mime,'Cache-Control':f.private?'no-store':'public, max-age=86400'});return res.end(Buffer.from(f.data))}
    const r=routes.find(r=>r.method===req.method&&(m=url.match(r.re)));need(r,'পাওয়া যায়নি।',404);
    const ip=(process.env.TRUST_PROXY==='1'&&String(req.headers['x-forwarded-for']||'').split(',').pop().trim())||req.socket.remoteAddress;
    let body={};
    if(req.method!=='GET'){need(String(req.headers['content-type']).startsWith('application/json'),'ভুল অনুরোধ।',415);
      const me=session(),big=/^\/api\/(apply|agent\/shops|settings)$/.test(url)||LVL[me?.role]>=1;body=await readJson(req,big?5e6:2e4)}
    const me=session();
    if(r.who!==null){need(me,'আবার লগইন করুন।',401);if(r.who==='agent')need(me.role==='agent','এই ক্ষমতা আপনার নেই।',403);else if(r.who!=='in')need(LVL[me.role]>=r.who,'এই ক্ষমতা আপনার নেই।',403)}
    const ctx={query:new URLSearchParams(req.url.split('?')[1]||''),body,ip,res,sid,me,m,secure:process.env.INSECURE_COOKIE!=='1'};
    let out;
    if(req.method==='GET')out=r.fn(ctx);
    else{db.exec('BEGIN IMMEDIATE');const queued=outbox.length;try{out=r.fn(ctx);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');outbox.length=queued;jobs.length=0;throw e}flush();for(const j of jobs.splice(0))sendJob(j)}
    send(200,out);
  }catch(e){if(!(e instanceof Bad))console.error(e);if(res.headersSent)return res.end();send(e instanceof Bad?e.code:500,{error:e instanceof Bad?e.message:'সার্ভারে সমস্যা হয়েছে।'})}
}).listen(PORT,()=>console.log('চালু হয়েছে: http://localhost:'+PORT));
