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
for(const [t,c,d] of [['users','uid','INTEGER'],['users','perms','TEXT'],['banners','anim',"TEXT NOT NULL DEFAULT ''"]])if(!db.prepare(`PRAGMA table_info(${t})`).all().some(x=>x.name===c))db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${d}`);
db.exec(`CREATE TABLE IF NOT EXISTS seq(k TEXT PRIMARY KEY, next INTEGER);
CREATE TABLE IF NOT EXISTS staff_funds(id INTEGER PRIMARY KEY, by TEXT, day TEXT, amt INTEGER);
CREATE TABLE IF NOT EXISTS recover(id INTEGER PRIMARY KEY, u TEXT, at INTEGER, done INTEGER NOT NULL DEFAULT 0);
CREATE UNIQUE INDEX IF NOT EXISTS uid_once ON users(role,uid);`);
for(const [t,c,d] of [['users','creator','TEXT'],['users','mustpw','INTEGER NOT NULL DEFAULT 0'],['packs','buycost','INTEGER NOT NULL DEFAULT 0'],['orders','cost','INTEGER NOT NULL DEFAULT 0']])if(!db.prepare(`PRAGMA table_info(${t})`).all().some(x=>x.name===c))db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${d}`);
db.exec(`CREATE TABLE IF NOT EXISTS net_log(id INTEGER PRIMARY KEY, at INTEGER, u TEXT, old TEXT, new TEXT, by TEXT);
CREATE TABLE IF NOT EXISTS gl_tx(id INTEGER PRIMARY KEY, at INTEGER, note TEXT, by TEXT, reverses INTEGER UNIQUE);
CREATE TABLE IF NOT EXISTS gl(id INTEGER PRIMARY KEY, tx INTEGER NOT NULL, account TEXT NOT NULL, amt INTEGER NOT NULL);`);
/* হিসাবের খাতা বদলানো বা মোছা যায় না। ভুল হলে উল্টো এন্ট্রি দিতে হয় */
for(const t of ['gl_tx','gl','ledger'])for(const op of ['UPDATE','DELETE'])db.exec(`CREATE TRIGGER IF NOT EXISTS keep_${t}_${op} BEFORE ${op} ON ${t} BEGIN SELECT RAISE(ABORT,'ledger is append only'); END`);
db.exec('UPDATE users SET creator=COALESCE(parent,u) WHERE creator IS NULL');
db.exec(`CREATE TABLE IF NOT EXISTS categories(id INTEGER PRIMARY KEY, name TEXT, note TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS services(id INTEGER PRIMARY KEY, cat INTEGER, name TEXT, descr TEXT, price INTEGER, minamt INTEGER, maxamt INTEGER, buycost INTEGER, fee INTEGER, field TEXT, comm REAL, acomm REAL, active INTEGER, provider INTEGER NOT NULL DEFAULT 0, code TEXT NOT NULL DEFAULT '', img INTEGER);
CREATE TABLE IF NOT EXISTS providers(id INTEGER PRIMARY KEY, name TEXT, url TEXT, method TEXT, headers TEXT, body TEXT, success TEXT, result TEXT, active INTEGER);
CREATE TABLE IF NOT EXISTS api_log(id INTEGER PRIMARY KEY, at INTEGER, ord INTEGER, provider INTEGER, ok INTEGER, note TEXT);`);
for(const [c,d] of [['service','INTEGER'],['val','INTEGER'],['note',"TEXT NOT NULL DEFAULT ''"],['provider','INTEGER']])if(!db.prepare('PRAGMA table_info(orders)').all().some(x=>x.name===c))db.exec(`ALTER TABLE orders ADD COLUMN ${c} ${d}`);
if(!db.prepare('SELECT 1 FROM categories').get())for(const [n,note] of [['বিল পেমেন্ট',''],['ইন্টারনেট ও টিভি',''],['টিকিট',''],['শিক্ষা',''],['সরকারি সেবা সহায়তা','এটা সরকারি ওয়েবসাইট না। আমরা শুধু আবেদন বা ফি জমার কাজে সহায়তা করি।'],['গেম টপ-আপ',''],['ডিজিটাল কোড ও ভাউচার','']])db.prepare('INSERT INTO categories(name,note) VALUES(?,?)').run(n,note);
db.exec(`CREATE TABLE IF NOT EXISTS ads(id INTEGER PRIMARY KEY, company TEXT, title TEXT, descr TEXT, url TEXT, img INTEGER, start TEXT, ends TEXT, sort INTEGER, target TEXT, active INTEGER, views INTEGER NOT NULL DEFAULT 0, clicks INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY, at INTEGER, u TEXT, target TEXT, title TEXT, body TEXT, by TEXT);
CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY, u TEXT, subject TEXT, ord INTEGER, status TEXT, at INTEGER, updated INTEGER);
CREATE TABLE IF NOT EXISTS ticket_msgs(id INTEGER PRIMARY KEY, tid INTEGER, at INTEGER, by TEXT, staff INTEGER, text TEXT);`);
if(!db.prepare('PRAGMA table_info(users)').all().some(x=>x.name==='seen'))db.exec('ALTER TABLE users ADD COLUMN seen INTEGER NOT NULL DEFAULT 0');
const q=(s,...a)=>db.prepare(s).all(...a), one=(s,...a)=>db.prepare(s).get(...a), run=(s,...a)=>db.prepare(s).run(...a);

const OPS=['gp','robi','bl','at'], TYPES=['এমবি','মিনিট','বান্ডেল'], ANIMS=['','ball','kick','rain','storm','fire','gift'], PAYS=['bkash','nagad','rocket'];
const DISTRICTS='বাগেরহাট বান্দরবান বরগুনা বরিশাল ভোলা বগুড়া ব্রাহ্মণবাড়িয়া চাঁদপুর চট্টগ্রাম চুয়াডাঙ্গা কক্সবাজার কুমিল্লা ঢাকা দিনাজপুর ফরিদপুর ফেনী গাইবান্ধা গাজীপুর গোপালগঞ্জ হবিগঞ্জ জামালপুর যশোর ঝালকাঠি ঝিনাইদহ জয়পুরহাট খাগড়াছড়ি খুলনা কিশোরগঞ্জ কুড়িগ্রাম কুষ্টিয়া লক্ষ্মীপুর লালমনিরহাট মাদারীপুর মাগুরা মানিকগঞ্জ মেহেরপুর মৌলভীবাজার মুন্সিগঞ্জ ময়মনসিংহ নওগাঁ নড়াইল নারায়ণগঞ্জ নরসিংদী নাটোর চাঁপাইনবাবগঞ্জ নেত্রকোনা নীলফামারী নোয়াখালী পাবনা পঞ্চগড় পটুয়াখালী পিরোজপুর রাজবাড়ী রাজশাহী রাঙামাটি রংপুর সাতক্ষীরা শরীয়তপুর শেরপুর সিরাজগঞ্জ সুনামগঞ্জ সিলেট টাঙ্গাইল ঠাকুরগাঁও'.split(' ');
const district=v=>{const d=String(v||'');need(!d||DISTRICTS.includes(d),'জেলা ঠিক নেই।');return d};
const LVL={customer:0,shop:0,agent:0,support:1,sub:2,admin:3,super:4,owner:5};
/* স্টাফের অনুমতি। সেটিংস, কমিশন আর API সবসময় শুধু ওনারের */
const PERMS=['orders','funds','offers','packs','users','reports','support'];
const DEFPERMS={super:PERMS,admin:PERMS,sub:['orders','funds','offers','support'],support:['support']};
const permsOf=a=>!a||!LVL[a.role]?[]:a.role==='owner'?PERMS:a.role==='support'?['support']:JSON.parse(a.perms||'null')||DEFPERMS[a.role];
const has=(a,p)=>permsOf(a).includes(p);
const allow=(a,p)=>need(has(a,p),'এই ক্ষমতা আপনার নেই।',403);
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

/* দেখানোর আইডি: এজেন্ট ১০০, দোকান ৫০০, গ্রাহক ১০০০ থেকে। মোছা আইডি আর ব্যবহার হয় না */
const START={agent:100,shop:500,customer:1000,staff:1};
function setUid(u,role){const k=LVL[role]?'staff':role;run('INSERT OR IGNORE INTO seq VALUES(?,?)',k,START[k]);
  const n=one('SELECT next FROM seq WHERE k=?',k).next;run('UPDATE seq SET next=? WHERE k=?',n+1,k);run('UPDATE users SET uid=? WHERE u=?',n,u)}
if(!one("SELECT 1 FROM users WHERE role='owner'")){
  const pw=process.env.OWNER_PASSWORD||'';
  if(pw.length<10){console.error('প্রথমবার চালাতে OWNER_PASSWORD (কমপক্ষে ১০ অক্ষর) দিন।');process.exit(1)}
  run("INSERT INTO users(u,hash,role,name,at) VALUES('owner',?,'owner','ওনার',?)",hashPw(pw),Date.now());
}
for(const a of q('SELECT u,role FROM users WHERE uid IS NULL ORDER BY at'))setUid(a.u,a.role);

/* ---- সেটিংস, দাম ---- */
const DEF={company:'নাগরিক রিচার্জ অ্যাপ',arOn:'',arUrl:'',arMethod:'POST',arHeaders:'',arBody:'',arSuccess:'',arOp_gp:'GP',arOp_robi:'ROBI',arOp_bl:'BL',arOp_at:'AIRTEL',color:'#12852f',rechargeCost:'100',helpline:'01777-735884',subLimit:'5000',loginimg:'',paynote:'',bkash:'',nagad:'',rocket:'',refBonus:'0',refNew:'0',shopComm:'2',agentRate:'3',bills:'',logo:'',logo_gp:'',logo_robi:'',logo_bl:'',logo_at:'',tgToken:'',tgChat:''};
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
/* ডেবিট +, ক্রেডিট −। প্রতি লেনদেনের যোগফল শূন্য হতেই হবে */
function post(note,by,lines,reverses=null){
  if(lines.reduce((n,l)=>n+l[1],0)!==0)throw new Error('হিসাব মেলেনি: '+note);
  const tx=Number(run('INSERT INTO gl_tx(at,note,by,reverses) VALUES(?,?,?,?)',Date.now(),note,by,reverses).lastInsertRowid);
  for(const [acc,amt] of lines)if(amt)run('INSERT INTO gl(tx,account,amt) VALUES(?,?,?)',tx,acc,amt);
}
function money(u,amt,note,by,contra){
  const a=user(u);need(a,'অ্যাকাউন্ট নেই।',404);const bal=a.balance+amt;need(bal>=0,'ব্যালেন্সে যথেষ্ট টাকা নেই।');
  run('UPDATE users SET balance=? WHERE u=?',bal,u);run('INSERT INTO ledger(at,u,amt,bal,note,by) VALUES(?,?,?,?,?,?)',Date.now(),u,amt,bal,note,by);
  post(note,by,[['wallet:'+u,-amt],[contra,amt]]);
}
if(!one('SELECT 1 FROM gl_tx')){db.exec('BEGIN');for(const a of q('SELECT u,balance FROM users WHERE balance<>0'))post('প্রারম্ভিক ব্যালেন্স: '+a.u,'system',[['wallet:'+a.u,-a.balance],['opening',a.balance]]);db.exec('COMMIT')}

/* ---- ছবি ---- */
function saveImg(data,priv){
  if(!data)return null;const m=/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(data));need(m,'ছবিটা JPG বা PNG হতে হবে।');
  const b=Buffer.from(m[2],'base64');need(b.length<=600000,'ছবিটা অনেক বড়।');
  need(m[1]==='png'?b.subarray(0,4).toString('hex')==='89504e47':b[0]===0xff&&b[1]===0xd8,'ছবির ফাইল ঠিক নেই।');
  return Number(run('INSERT INTO files(mime,data,private) VALUES(?,?,?)','image/'+m[1],b,priv?1:0).lastInsertRowid);
}

/* ---- API-র গোপন তথ্য: APP_SECRET দিলে ডাটাবেজে তালা দেওয়া অবস্থায় থাকে ---- */
const KEY=process.env.APP_SECRET?crypto.createHash('sha256').update(process.env.APP_SECRET).digest():null;
function seal(v){if(!v||!KEY)return v;const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',KEY,iv),e=Buffer.concat([c.update(v,'utf8'),c.final()]);return 'enc:'+Buffer.concat([iv,c.getAuthTag(),e]).toString('base64')}
function unseal(v){if(!v||!v.startsWith('enc:'))return v||'';if(!KEY)throw new Error('APP_SECRET নেই');const b=Buffer.from(v.slice(4),'base64'),d=crypto.createDecipheriv('aes-256-gcm',KEY,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString('utf8')}
const apiUrl=u=>/^https:\/\//.test(u)||/^http:\/\/127\.0\.0\.1[:/]/.test(u);
const headerJson=t=>{let h;try{h=JSON.parse(t)}catch{}need(h&&typeof h==='object'&&!Array.isArray(h),'API হেডার JSON আকারে দিন।')};

/* ---- অ্যাপের ভেতরের নোটিফিকেশন ---- */
const notify=(u,title,body,by='system')=>{const a=u&&user(u);if(a&&!LVL[a.role])run("INSERT INTO notes(at,u,target,title,body,by) VALUES(?,?,'',?,?,?)",Date.now(),u,title,body,by)};
const orderNotice=(o,st)=>notify(o.buyer,{ok:'টাকা পাওয়া গেছে',done:'অর্ডার সম্পন্ন',bad:'অর্ডার বাতিল'}[st],`অর্ডার #${o.id}: ${o.label}${st==='bad'&&o.paid?'। টাকা ব্যালেন্সে ফেরত গেছে।':''}`);

/* ---- টেলিগ্রাম গ্রুপ (ঐচ্ছিক) ---- */
const outbox=[];
function telegram(o){const s=settings();if(!s.tgToken||!s.tgChat)return;let tk;try{tk=unseal(s.tgToken)}catch{return console.error('টেলিগ্রাম টোকেন খোলা যায়নি')}
  outbox.push({url:`https://api.telegram.org/bot${tk}/sendMessage`,body:{chat_id:s.tgChat,text:`পরিশোধিত অর্ডার #${o.id}\nনম্বর: ${o.num}\n${o.label}\n${o.amt} টাকা${o.district?'\nজেলা: '+o.district:''}`}})}
function flush(){for(const m of outbox.splice(0))fetch(m.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(m.body),signal:AbortSignal.timeout(8000)}).catch(()=>console.error('টেলিগ্রামে পাঠানো যায়নি'))}

/* ---- অটো ডেলিভারি: রিচার্জ/প্যাকেজ সেটিংসের API দিয়ে, সার্ভিস তার নিজের প্রোভাইডার দিয়ে ---- */
const jobs=[];
/* এই অর্ডার কোন API-তে যাবে; না গেলে null */
function target(o){
  if(o.kind==='service'){const v=one('SELECT * FROM services WHERE id=?',o.service),p=v&&v.provider&&one('SELECT * FROM providers WHERE id=? AND active=1',v.provider);
    return p?{pid:p.id,url:p.url,method:p.method,headers:p.headers,body:p.body,success:p.success,result:p.result,val:{num:o.num,amt:String(o.val),op:'',code:v.code,id:String(o.id)}}:null}
  const s=settings();if(s.arOn!=='1'||!(o.kind==='recharge'||(o.kind==='pack'&&o.code)))return null;
  return {pid:0,url:s.arUrl,method:s.arMethod,headers:s.arHeaders,body:s.arBody,success:s.arSuccess,result:'',val:{num:o.num,amt:String(o.amt),op:s['arOp_'+o.op],code:o.code,id:String(o.id)}}}
function autoSend(id){const o=one('SELECT * FROM orders WHERE id=?',id);if(o.status!=='ok'||o.api)return false;const t=target(o);if(!t)return false;
  const fill=(x,enc)=>String(x||'').replace(/\{(num|amt|op|code|id)\}/g,(m,k)=>enc(t.val[k]));
  const json=v=>JSON.stringify(v).slice(1,-1);
  let headers;try{headers={'Content-Type':'application/json',...JSON.parse(unseal(t.headers)||'{}')}}catch{run("UPDATE orders SET api='check', apinote='API-র গোপন তথ্য খোলা যায়নি (APP_SECRET দেখুন)', provider=? WHERE id=?",t.pid,id);return true}
  run("UPDATE orders SET api='sending', provider=? WHERE id=?",t.pid,id);
  jobs.push({id,pid:t.pid,success:t.success,result:t.result,url:fill(t.url,encodeURIComponent),method:t.method,headers,body:t.method==='GET'?undefined:fill(t.body,json)});return true}
/* প্রোভাইডারের উত্তর থেকে কোড তুলে আনা, যেমন data.code */
function pickResult(text,path){try{let v=JSON.parse(text);for(const k of path.split('.'))v=v[k];return typeof v==='string'||typeof v==='number'?String(v).slice(0,500):''}catch{return ''}}
/* একবারই পাঠানো হয়। ফল নিশ্চিত না হলে নিজে থেকে আবার পাঠায় না, তাতে দুবার রিচার্জ হতে পারে */
async function sendJob(j){let ok=false,note='',got='';
  try{const r=await fetch(j.url,{method:j.method,headers:j.headers,body:j.body,redirect:'error',signal:AbortSignal.timeout(30000)});
    const t=await r.text();ok=r.ok&&t.includes(j.success);note=r.status+' '+t.slice(0,200);if(ok&&j.result)got=pickResult(t,j.result)}
  catch(e){note='উত্তর পাওয়া যায়নি'}
  db.exec('BEGIN IMMEDIATE');
  try{run('INSERT INTO api_log(at,ord,provider,ok,note) VALUES(?,?,?,?,?)',Date.now(),j.id,j.pid,ok?1:0,note);
    const o=one('SELECT * FROM orders WHERE id=?',j.id);
    if(o&&o.api==='sending'){const nocode=ok&&j.result&&!got;
      run('UPDATE orders SET api=?, apinote=?, note=? WHERE id=?',ok?'sent':'check',nocode?'সফল, কিন্তু কোড পাওয়া যায়নি। হাতে লিখে সম্পন্ন করুন। '+note:note,got||o.note,o.id);
      if(ok&&!nocode){run("UPDATE orders SET status='done' WHERE id=?",o.id);complete(o,'auto');orderNotice(o,'done')}
      audit('auto',`অর্ডার #${o.id}: অটো ডেলিভারি ${ok?'সফল':'হাতে মিলিয়ে দেখুন'}`)}
    db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');console.error(e)}}
/* অর্ডার সম্পন্ন হলে কমিশন ও রেফারেল */
function complete(o,by){
  if(o.cut&&user(o.agent))money(o.agent,o.cut,`অর্ডার #${o.id} কমিশন`,by,'commission');
  if(o.cost)post(`অর্ডার #${o.id} কেনা দাম`,by,[['cost',o.cost],['supplier',-o.cost]]);
  const c=o.buyer&&user(o.buyer),s=settings();
  if(c?.role==='customer'&&c.ref&&!c.refpaid&&user(c.ref)){const a=Number(s.refBonus),b=Number(s.refNew);if(a||b){
    if(a)money(c.ref,a,`রেফারেল বোনাস (${c.u})`,'system','referral');if(b)money(c.u,b,'রেফারেল বোনাস','system','referral');run('UPDATE users SET refpaid=1 WHERE u=?',c.u)}}
}

const hits=new Map();
function limited(key,max,ms){const now=Date.now(),a=(hits.get(key)||[]).filter(t=>now-t<ms);a.push(now);hits.set(key,a);return a.length>max}
setInterval(()=>{hits.clear();run('DELETE FROM sessions WHERE exp<?',Date.now())},36e5).unref();

const routes=[];
/* who: null = সবাই, 'in' = লগইন লাগবে, সংখ্যা = স্টাফ স্তর, 'agent' */
const on=(method,p,who,fn)=>routes.push({method,re:new RegExp('^/api/'+p+'$'),who,fn});
const profile=a=>a&&{mustpw:a.mustpw,uid:a.uid,perms:permsOf(a),u:a.u,role:a.role,name:a.name,balance:a.balance,logo:a.logo,status:a.status,comm:a.role==='shop'?commOf(a).c:a.role==='agent'?(a.rate??Number(settings().agentRate)):0};

const catalog=()=>{const services=q('SELECT s.id,s.cat,s.name,s.descr,s.price,s.minamt,s.maxamt,s.fee,s.field,s.comm,s.img FROM services s JOIN categories c ON c.id=s.cat WHERE s.active=1 AND c.active=1 ORDER BY s.name');
  return {services,cats:q('SELECT id,name,note FROM categories WHERE active=1 ORDER BY id').filter(c=>services.some(s=>s.cat===c.id))}};
const audience=me=>!me?'guest':LVL[me.role]>=1?'staff':me.role;
const adsFor=me=>q("SELECT id,company,title,descr,url,img FROM ads WHERE active=1 AND (start='' OR start<=?) AND (ends='' OR ends>=?) AND (target='all' OR target=?) ORDER BY sort,id DESC LIMIT 20",today(),today(),audience(me));
on('GET','public',null,({me,query})=>{const dist=LVL[me?.role]>=1?null:district(query.get('district'));return {...catalog(),ads:adsFor(me),districts:DISTRICTS,settings:publicSettings(),packs:dist===null?priced(dist):priced(dist).map(({code,buycost,...p})=>p),offers:offers().filter(o=>o.live&&(dist===null||!o.district||o.district===dist)),banners:q('SELECT * FROM banners'),me:profile(me)||null}});

/* ---- অ্যাকাউন্ট ---- */
function startSession(u,res,secure,remember){const t=crypto.randomBytes(32).toString('base64url');run('INSERT INTO sessions VALUES(?,?,?)',sha(t),u,Date.now()+(remember?30:1)*864e5);
  res.setHeader('Set-Cookie',`sid=${t}; HttpOnly; SameSite=Strict; Path=/${remember?'; Max-Age=2592000':''}${secure?'; Secure':''}`)}
on('POST','register',null,({body,ip,res,secure})=>{
  need(!limited('r'+ip,5,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);const u=phone(body.u);need(!user(u),'এই নম্বরে আগেই অ্যাকাউন্ট আছে।');
  const ref=body.ref?phone(body.ref):null;if(ref)need(ref!==u&&user(ref)?.role==='customer','রেফারেল নম্বরটা ঠিক নেই।');
  let shop=null;if(body.shop){const a=one("SELECT u FROM users WHERE role='shop' AND status='ok' AND uid=?",int(body.shop,500,1e9,'দোকানের আইডি ঠিক নেই।'));need(a,'এই আইডির কোনো দোকান নেই।');shop=a.u}
  run("INSERT INTO users(u,hash,role,name,ref,parent,creator,at) VALUES(?,?,'customer',?,?,?,?,?)",u,hashPw(password(body.pw,6)),str(body.name,60,'নাম দিন।'),ref,shop,u,Date.now());
  setUid(u,'customer');startSession(u,res,secure,true);return {};
});
function newShop(body,parent,creator){
  const u=phone(body.u);need(!user(u),'এই নম্বরে আগেই অ্যাকাউন্ট আছে।');const d=body.docs||{};
  need(['trade','shop','front','back','self'].every(k=>d[k]),'ট্রেড লাইসেন্স, দোকান, আইডি কার্ডের দুই পাশ আর নিজের ছবি দিন।');
  const docs=Object.fromEntries(['trade','shop','front','back','self'].map(k=>[k,saveImg(d[k],true)]));docs.owner=str(body.owner,60,'আপনার নাম দিন।');
  run("INSERT INTO users(u,hash,role,name,status,parent,logo,docs,creator,at) VALUES(?,?,'shop',?,'wait',?,?,?,?,?)",u,hashPw(password(body.pw,8)),str(body.name,60,'দোকানের নাম দিন।'),parent,saveImg(body.logo),JSON.stringify(docs),creator||u,Date.now());
  setUid(u,'shop');return {};
}
on('POST','apply',null,({body,ip})=>{need(!limited('a'+ip,3,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);return newShop(body,null)});
on('POST','login',null,({body,ip,res,secure})=>{
  const u=String(body.u||'').toLowerCase(),pw=String(body.pw||'');
  need(!limited('l'+ip,30,9e5)&&!limited('l'+ip+u,6,9e5),'অনেকবার ভুল হয়েছে। ১৫ মিনিট পরে চেষ্টা করুন।',429);
  const a=user(u);need(a&&pw.length<=200&&checkPw(pw,a.hash),'ইউজারনেম বা পাসওয়ার্ড ভুল।',401);need(!a.locked,'এই অ্যাকাউন্ট লক করা আছে।',403);
  need(a.status==='ok',a.status==='wait'?'আপনার আবেদন এখনো অনুমোদন হয়নি।':'আপনার আবেদন বাতিল হয়েছে।',403);
  startSession(u,res,secure,!!body.remember);return {};
});
on('POST','logout','in',({sid,res})=>{run('DELETE FROM sessions WHERE t=?',sha(sid));res.setHeader('Set-Cookie','sid=; Path=/; Max-Age=0');return {}});
on('POST','password','in',({body,me})=>{need(checkPw(String(body.old||''),me.hash),'পুরনো পাসওয়ার্ড ভুল।');run('UPDATE users SET hash=?, mustpw=0 WHERE u=?',hashPw(password(body.pw,LVL[me.role]?10:me.role==='customer'?6:8)),me.u);run('DELETE FROM sessions WHERE u=?',me.u);return {}});

/* ---- পাসওয়ার্ড রিকভারি: স্টাফ ফোনে যাচাই করে নতুন পাসওয়ার্ড দেয় ---- */
on('POST','recover',null,({body,ip})=>{need(!limited('p'+ip,3,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);const u=phone(body.u),a=user(u);
  if(a&&!LVL[a.role]&&!one('SELECT 1 FROM recover WHERE u=? AND done=0',u))run('INSERT INTO recover(u,at) VALUES(?,?)',u,Date.now());return {}});

/* ---- অর্ডার ---- */
const BILLS={electric:'বিদ্যুৎ বিল',gas:'গ্যাস বিল',dish:'ডিশ বিল'};
on('POST','orders',null,({body,ip,me})=>{
  need(me,'কিনতে হলে আগে লগইন করুন বা অ্যাকাউন্ট খুলুন।',401);need(me.role==='customer'||me.role==='shop','এই অ্যাকাউন্ট দিয়ে কেনা যায় না।',403);
  need(!limited('o'+(me?.u||ip),me?.role==='shop'?300:20,36e5),'অনেকবার অর্ডার হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।',429);
  let num,op='',label,amt,days=0,code='',buy=0,svc=null,val=0,kind=body.kind;const dist=district(body.district);
  if(kind==='pack'){num=phone(body.num);const p=priced(dist).find(p=>p.id===Number(body.pack));need(p,'এই প্যাকেজ আর নেই বা আপনার বেছে নেওয়া জেলার জন্য না।',404);({op,cost:amt,days,code}=p);buy=p.buycost||amt;label=p.name}
  else if(kind==='recharge'){num=phone(body.num);op=body.op;need(OPS.includes(op),'অপারেটর বেছে নিন।');amt=int(body.amt,20,5000,'রিচার্জ ২০ থেকে ৫০০০ টাকার মধ্যে দিন।');need(body.loanok===true,'লোনের সতর্কবার্তায় টিক দিন।');label='ব্যালেন্স রিচার্জ'}
  else if(kind==='bill'){need(settings().bills==='1','বিল সেবা এখন বন্ধ।');need(Object.hasOwn(BILLS,body.bill),'বিলের ধরন বেছে নিন।');num=str(body.num,40,'মিটার বা গ্রাহক নম্বর দিন।');amt=int(body.amt,20,50000,'টাকার অঙ্ক দিন।');label=BILLS[body.bill]}
  else if(kind==='service'){svc=one('SELECT s.* FROM services s JOIN categories c ON c.id=s.cat WHERE s.id=? AND s.active=1 AND c.active=1',Number(body.service)||0);need(svc,'এই সার্ভিস এখন বন্ধ।',404);
    num=str(body.num,100,svc.field+' দিন।');val=svc.price||int(body.amt,svc.minamt,svc.maxamt,`টাকা ${svc.minamt} থেকে ${svc.maxamt} এর মধ্যে দিন।`);amt=val+svc.fee;label=svc.name;buy=svc.price?(svc.buycost||svc.price):val}
  else need(false,'ভুল অনুরোধ।');
  const wallet=!!body.wallet;need(!wallet||!me.mustpw,'ব্যালেন্স ব্যবহারের আগে প্রোফাইল থেকে নিজের পাসওয়ার্ড বদলান।',403);need(!wallet||me,'ব্যালেন্স দিয়ে কিনতে লগইন করুন।',401);need(me?.role!=='shop'||wallet,'দোকানের অর্ডার ব্যালেন্স থেকে হবে।');
  let paid=0,agent=null,cut=0;
  if(wallet){paid=amt;if(me.role==='shop'&&kind==='pack'){const k=commOf(me);paid=Math.round(amt*(100-k.c)/100);if(k.agent){agent=k.agent.u;cut=Math.max(0,Math.round(amt*(k.arate-k.c)/100))}}
    if(me.role==='shop'&&svc){paid=amt-Math.round(val*svc.comm/100);const p=me.parent&&user(me.parent);if(p&&svc.acomm){agent=p.u;cut=Math.round(val*svc.acomm/100)}}}
  const token=crypto.randomBytes(18).toString('base64url');
  const id=Number(run('INSERT INTO orders(token,buyer,num,kind,op,label,amt,paid,agent,cut,days,remind,status,at,paid_at,district,code,cost) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',token,me?.u??null,num,kind,op,label,amt,paid,agent,cut,days,body.remind?1:0,wallet?'ok':'wait',Date.now(),wallet?Date.now():null,dist,code,kind==='pack'||kind==='service'?buy:kind==='recharge'?Math.round(amt*Number(settings().rechargeCost)/100):amt).lastInsertRowid);
  if(svc)run('UPDATE orders SET service=?, val=? WHERE id=?',svc.id,val,id);
  if(wallet){money(me.u,-paid,`অর্ডার #${id}: ${label}`,me.u,'sales');telegram({id,num,label,amt,district:dist});autoSend(id)}
  return {token};
});
const pubOrder='id,num,label,amt,paid,status,at,kind,op,days,district';
on('POST','track',null,({body,me})=>{const t=Array.isArray(body.tokens)?body.tokens.slice(0,30).map(String):[];
  const mine=me?q(`SELECT ${pubOrder},note FROM orders WHERE buyer=? ORDER BY id DESC LIMIT 100`,me.u):[];
  const extra=t.map(k=>one(`SELECT ${pubOrder} FROM orders WHERE token=?`,k)).filter(o=>o&&!mine.some(m=>m.id===o.id));
  return {orders:[...mine,...extra].sort((a,b)=>b.id-a.id),ledger:me?q('SELECT at,amt,bal,note FROM ledger WHERE u=? ORDER BY id DESC LIMIT 50',me.u):[],topups:me?q('SELECT amt,method,trx,status,at FROM topups WHERE u=? ORDER BY id DESC LIMIT 20',me.u):[]}});
const NEXT={wait:['ok','bad'],ok:['done','bad'],done:[],bad:[]};
on('POST','orders/(\\d+)','orders',({body,me,m})=>{
  const o=one('SELECT * FROM orders WHERE id=?',+m[1]);need(o,'অর্ডার নেই।',404);need(NEXT[o.status].includes(body.status),'এই অবস্থা থেকে এটা করা যায় না।',409);need(o.api!=='sending','অটো রিচার্জ চলছে। একটু পরে রিফ্রেশ করুন।',409);
  need(!(body.status==='bad'&&o.api==='sent'),'প্রোভাইডার সফল বলেছে, তাই বাতিল করা যাবে না।',409);
  if(body.status==='done'&&String(body.note||'').trim())run('UPDATE orders SET note=? WHERE id=?',str(body.note,500,'কোড বা তথ্য ৫০০ অক্ষরের মধ্যে দিন।'),o.id);
  run('UPDATE orders SET status=?,paid_at=COALESCE(paid_at,?) WHERE id=?',body.status,body.status==='ok'?Date.now():null,o.id);
  if(body.status==='ok'){telegram(o);autoSend(o.id)}
  if(body.status==='bad'&&o.paid&&user(o.buyer))money(o.buyer,o.paid,`অর্ডার #${o.id} বাতিল, টাকা ফেরত`,me.u,'sales');
  /* হাতে পাওয়া টাকা (ব্যালেন্স থেকে না) */
  if(!o.paid&&body.status==='ok')post(`অর্ডার #${o.id} টাকা পাওয়া`,me.u,[['cash',o.amt],['sales',-o.amt]]);
  if(!o.paid&&body.status==='bad'&&o.status==='ok')post(`অর্ডার #${o.id} বাতিল, হাতে ফেরত`,me.u,[['sales',o.amt],['cash',-o.amt]]);
  if(body.status==='done')complete(o,me.u);
  orderNotice(o,body.status);
  audit(me.u,`অর্ডার #${o.id}: ${o.status} → ${body.status}`);return {};
});

on('POST','orders/(\\d+)/retry','orders',({body,me,m})=>{need(LVL[me.role]>=3,'আবার পাঠাতে পারেন শুধু অ্যাডমিন বা ওনার।',403);
  const o=one('SELECT * FROM orders WHERE id=?',+m[1]);need(o&&o.status==='ok'&&o.api==='check','এই অর্ডার আবার পাঠানো যায় না।',409);need(body.checked===true,'আগে প্রোভাইডারের প্যানেলে মিলিয়ে দেখুন।');
  run("UPDATE orders SET api='' WHERE id=?",o.id);need(autoSend(o.id),'API এখন বন্ধ আছে।');audit(me.u,`অর্ডার #${o.id}: আবার API-তে পাঠিয়েছেন`);return {}});
on('POST','orders/(\\d+)/note','orders',({body,me,m})=>{const o=one('SELECT * FROM orders WHERE id=?',+m[1]);need(o&&o.status==='done','শুধু সম্পন্ন অর্ডারে।',409);
  run('UPDATE orders SET note=? WHERE id=?',str(body.note,500,'কোড বা তথ্য দিন।'),o.id);audit(me.u,`অর্ডার #${o.id}: কোড/তথ্য বদলেছেন`);return {}});

/* ---- বিজ্ঞাপন ---- */
const AUD=['all','guest','customer','shop','agent','staff'];
const date=v=>{const d=String(v||'');need(!d||/^\d{4}-\d\d-\d\d$/.test(d),'তারিখ ঠিক নেই।');return d};
on('POST','ads','packs',({body,me})=>{const old=body.id?one('SELECT * FROM ads WHERE id=?',+body.id):null;need(!body.id||old,'বিজ্ঞাপন নেই।',404);
  const company=str(body.company,60,'কোম্পানির নাম দিন।'),title=str(body.title,80,'শিরোনাম দিন।'),url=String(body.url||'').trim(),start=date(body.start),ends=date(body.ends);
  need(!url||(url.length<=500&&/^https?:\/\/[^\s"'<>]+$/i.test(url)),'লিংক http:// বা https:// দিয়ে শুরু হতে হবে।');need(!start||!ends||start<=ends,'শেষ তারিখ শুরুর আগে হতে পারে না।');need(AUD.includes(body.target),'কারা দেখবে বেছে নিন।');
  const d=[company,title,String(body.descr||'').trim().slice(0,200),url,saveImg(body.img)??old?.img??null,start,ends,int(body.sort||0,0,999,'ক্রম ০ থেকে ৯৯৯।'),body.target,body.active===false?0:1];
  if(old)run('UPDATE ads SET company=?,title=?,descr=?,url=?,img=?,start=?,ends=?,sort=?,target=?,active=? WHERE id=?',...d,old.id);else run('INSERT INTO ads(company,title,descr,url,img,start,ends,sort,target,active) VALUES(?,?,?,?,?,?,?,?,?,?)',...d);
  audit(me.u,`বিজ্ঞাপন সেভ: ${company}, ${title}`);return {}});
on('DELETE','ads/(\\d+)','packs',({me,m})=>{run('DELETE FROM ads WHERE id=?',+m[1]);audit(me.u,'বিজ্ঞাপন মুছেছেন #'+m[1]);return {}});
/* স্টাফের দেখা ও চাপ গোনা হয় না; একই জায়গা থেকে বারবার এলেও না */
on('POST','ads/view',null,({body,me,ip})=>{if(LVL[me?.role]>=1)return {};const ids=new Set(adsFor(me).map(a=>a.id));
  for(const id of (Array.isArray(body.ids)?body.ids:[]).slice(0,20).map(Number))if(ids.has(id)&&!limited(`av${ip}:${id}`,5,36e5))run('UPDATE ads SET views=views+1 WHERE id=?',id);return {}});
on('POST','ads/(\\d+)/click',null,({me,ip,m})=>{const id=+m[1];if(!(LVL[me?.role]>=1)&&adsFor(me).some(a=>a.id===id)&&!limited(`ac${ip}:${id}`,3,36e5))run('UPDATE ads SET clicks=clicks+1 WHERE id=?',id);return {}});

/* ---- নোটিফিকেশন ---- */
const MINE="FROM notes WHERE (u=? OR (u='' AND (target='all' OR target=?))) AND at>=?";
on('GET','notes','in',({me})=>({list:q(`SELECT id,at,title,body ${MINE} ORDER BY id DESC LIMIT 50`,me.u,me.role,me.at).map(n=>({...n,fresh:n.id>me.seen})),
  unread:one(`SELECT COUNT(*) n ${MINE} AND id>?`,me.u,me.role,me.at,me.seen).n}));
on('POST','notes/seen','in',({body,me})=>{run('UPDATE users SET seen=MAX(seen,?) WHERE u=?',int(body.id,0,1e12,'ভুল অনুরোধ।'),me.u);return {}});
on('POST','notes','offers',({body,me})=>{const title=str(body.title,80,'শিরোনাম দিন।'),text=str(body.body,500,'বার্তা লিখুন।'),to=String(body.to||'').trim();let u='',target='';
  if(to){const a=one("SELECT u FROM users WHERE role IN ('agent','shop','customer') AND (u=? OR CAST(uid AS TEXT)=?)",to,to);need(a,'এই নম্বর বা আইডির কেউ নেই।');u=a.u}
  else{need(['all','customer','shop','agent'].includes(body.target),'কারা পাবে বেছে নিন।');target=body.target}
  run('INSERT INTO notes(at,u,target,title,body,by) VALUES(?,?,?,?,?,?)',Date.now(),u,target,title,text,me.u);audit(me.u,`নোটিফিকেশন পাঠিয়েছেন (${u||target}): ${title}`);return {}});

/* ---- সাপোর্ট টিকিট ---- */
const isMember=a=>['agent','shop','customer'].includes(a.role);
on('GET','tickets','in',({me})=>{const staff=!isMember(me);if(staff)allow(me,'support');
  const rows=staff?q("SELECT t.*,a.name,a.uid,a.role FROM tickets t LEFT JOIN users a ON a.u=t.u ORDER BY t.status='closed', t.updated DESC LIMIT 200")
    :q('SELECT * FROM tickets WHERE u=? ORDER BY updated DESC LIMIT 50',me.u);
  return {tickets:rows.map(t=>({...t,msgs:q('SELECT at,by,staff,text FROM ticket_msgs WHERE tid=? ORDER BY id',t.id).map(m=>staff?m:{at:m.at,staff:m.staff,text:m.text})}))}});
const addMsg=(tid,me,text)=>run('INSERT INTO ticket_msgs(tid,at,by,staff,text) VALUES(?,?,?,?,?)',tid,Date.now(),me.u,isMember(me)?0:1,text);
on('POST','tickets','in',({body,me})=>{need(isMember(me),'এই অ্যাকাউন্ট দিয়ে টিকিট খোলা যায় না।',403);need(!limited('tk'+me.u,5,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);
  const subject=str(body.subject,80,'বিষয় লিখুন।'),text=str(body.text,1000,'সমস্যাটা লিখুন।');
  const ord=body.ord?int(body.ord,1,1e12,'অর্ডার নম্বর ঠিক নেই।'):null;need(!ord||one('SELECT 1 FROM orders WHERE id=? AND buyer=?',ord,me.u),'এই নম্বরের অর্ডার আপনার না।');
  const id=Number(run("INSERT INTO tickets(u,subject,ord,status,at,updated) VALUES(?,?,?,'open',?,?)",me.u,subject,ord,Date.now(),Date.now()).lastInsertRowid);addMsg(id,me,text);return {id}});
on('POST','tickets/(\\d+)','in',({body,me,m})=>{const staff=!isMember(me);if(staff)allow(me,'support');
  const t=one('SELECT * FROM tickets WHERE id=?',+m[1]);need(t&&(staff||t.u===me.u),'টিকিট পাওয়া যায়নি।',404);
  const text=String(body.text||'').trim();need(text.length<=1000,'লেখা ১০০০ অক্ষরের মধ্যে রাখুন।');need(text||body.close,'কিছু লিখুন।');need(!limited('tm'+me.u,staff?300:30,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);
  if(text){addMsg(t.id,me,text);if(staff)notify(t.u,'সাপোর্ট উত্তর দিয়েছে',`টিকিট #${t.id}: ${t.subject}`)}
  run('UPDATE tickets SET status=?, updated=? WHERE id=?',body.close?'closed':staff?'answered':'open',Date.now(),t.id);
  if(staff)audit(me.u,`টিকিট #${t.id}: ${body.close?'বন্ধ':'উত্তর'}`);return {}});

/* ---- সার্ভিস ও ক্যাটাগরি ---- */
on('POST','categories','packs',({body,me})=>{const name=str(body.name,40,'ক্যাটাগরির নাম দিন।'),d=[name,String(body.note||'').trim().slice(0,200),body.active===false?0:1];
  if(body.id){need(one('SELECT 1 FROM categories WHERE id=?',+body.id),'ক্যাটাগরি নেই।',404);run('UPDATE categories SET name=?,note=?,active=? WHERE id=?',...d,+body.id)}else run('INSERT INTO categories(name,note,active) VALUES(?,?,?)',...d);audit(me.u,'ক্যাটাগরি সেভ: '+name);return {}});
on('DELETE','categories/(\\d+)','packs',({m})=>{need(!one('SELECT 1 FROM services WHERE cat=?',+m[1]),'আগে ভেতরের সার্ভিসগুলো সরান, অথবা বন্ধ রাখুন।');run('DELETE FROM categories WHERE id=?',+m[1]);return {}});
on('POST','services','packs',({body,me})=>{const old=body.id?one('SELECT * FROM services WHERE id=?',+body.id):null;need(!body.id||old,'সার্ভিস নেই।',404);
  const cat=int(body.cat,1,1e9,'ক্যাটাগরি বেছে নিন।');need(one('SELECT 1 FROM categories WHERE id=?',cat),'ক্যাটাগরি নেই।');
  const name=str(body.name,80,'সার্ভিসের নাম দিন।'),price=int(body.price||0,0,100000,'দাম ভুল।'),lo=price?0:int(body.minamt,1,100000,'সর্বনিম্ন টাকা দিন।'),hi=price?0:int(body.maxamt,lo,100000,'সর্বোচ্চ টাকা দিন।');
  const pct=v=>{const n=Number(v||0);need(n>=0&&n<=20,'কমিশন ০ থেকে ২০% এর মধ্যে দিন।');return n};
  /* কোন প্রোভাইডারে যাবে সেটা শুধু ওনার ঠিক করেন */
  let provider=old?.provider||0,code=old?.code||'';
  if(me.role==='owner'){provider=int(body.provider||0,0,1e9,'প্রোভাইডার ভুল।');need(!provider||one('SELECT 1 FROM providers WHERE id=?',provider),'প্রোভাইডার নেই।');code=String(body.code||'').trim();need(/^[\w.-]{0,40}$/.test(code),'প্রোডাক্ট কোডে শুধু ইংরেজি অক্ষর, সংখ্যা, ডট বা ড্যাশ দিন।')}
  const d=[cat,name,String(body.descr||'').trim().slice(0,300),price,lo,hi,int(body.buycost||0,0,100000,'কেনা দাম ভুল।'),int(body.fee||0,0,10000,'সার্ভিস চার্জ ভুল।'),str(body.field,40,'গ্রাহক কী লিখবে সেটা দিন (যেমন প্লেয়ার আইডি)।'),pct(body.comm),pct(body.acomm),body.active===false?0:1,provider,code,saveImg(body.img)??old?.img??null];
  if(old)run('UPDATE services SET cat=?,name=?,descr=?,price=?,minamt=?,maxamt=?,buycost=?,fee=?,field=?,comm=?,acomm=?,active=?,provider=?,code=?,img=? WHERE id=?',...d,old.id);
  else run('INSERT INTO services(cat,name,descr,price,minamt,maxamt,buycost,fee,field,comm,acomm,active,provider,code,img) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',...d);
  audit(me.u,`সার্ভিস সেভ: ${name}, ${price?price+' টাকা':lo+'-'+hi+' টাকা'}`);return {}});
on('DELETE','services/(\\d+)','packs',({me,m})=>{run('DELETE FROM services WHERE id=?',+m[1]);audit(me.u,'সার্ভিস মুছেছেন #'+m[1]);return {}});

/* ---- API প্রোভাইডার (শুধু ওনার)। গোপন হেডার কখনো ফেরত পাঠানো হয় না ---- */
on('POST','providers','owner',({body,me})=>{const old=body.id?one('SELECT * FROM providers WHERE id=?',+body.id):null;need(!body.id||old,'প্রোভাইডার নেই।',404);
  const t=(v,max)=>{const x=String(v||'').trim();need(x.length<=max,'কোনো ঘরের লেখা বেশি বড়।');return x};
  const name=str(body.name,40,'প্রোভাইডারের নাম দিন।'),url=t(body.url,500),headers=t(body.headers,1000),success=t(body.success,100),result=t(body.result,60),active=body.active?1:0;
  need(apiUrl(url),'API ঠিকানা https:// দিয়ে শুরু হতে হবে।');need(!active||success,'সফল হলে উত্তরে যে লেখা থাকে সেটা দিন।');if(headers)headerJson(headers);
  const d=[name,url,body.method==='GET'?'GET':'POST',headers?seal(headers):old?.headers||'',t(body.body,2000),success,result,active];
  if(old)run('UPDATE providers SET name=?,url=?,method=?,headers=?,body=?,success=?,result=?,active=? WHERE id=?',...d,old.id);else run('INSERT INTO providers(name,url,method,headers,body,success,result,active) VALUES(?,?,?,?,?,?,?,?)',...d);
  audit(me.u,'প্রোভাইডার সেভ: '+name);return {}});
on('DELETE','providers/(\\d+)','owner',({me,m})=>{run('DELETE FROM providers WHERE id=?',+m[1]);run('UPDATE services SET provider=0 WHERE provider=?',+m[1]);audit(me.u,'প্রোভাইডার মুছেছেন #'+m[1]);return {}});

/* ---- ব্যালেন্স যোগের অনুরোধ (API না আসা পর্যন্ত হাতে যাচাই) ---- */
on('POST','topups','in',({body,me})=>{need(['customer','shop','agent'].includes(me.role),'ভুল অনুরোধ।');need(!limited('t'+me.u,10,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);
  need(PAYS.includes(body.method)&&settings()[body.method],'এই মাধ্যমটা এখন চালু নেই।');const amt=int(body.amt,20,50000,'২০ থেকে ৫০০০০ টাকার মধ্যে দিন।'),trx=str(body.trx,30,'ট্রানজেকশন আইডি দিন।').toUpperCase();
  need(/^[A-Z0-9]{6,30}$/.test(trx),'ট্রানজেকশন আইডি ঠিক নেই।');need(!one("SELECT 1 FROM topups WHERE method=? AND trx=? AND status<>'bad'",body.method,trx),'এই ট্রানজেকশন আইডি আগেই জমা হয়েছে।');
  run("INSERT INTO topups(u,amt,method,trx,status,at) VALUES(?,?,?,?,'wait',?)",me.u,amt,body.method,trx,Date.now());return {}});
/* সাব অ্যাডমিন দিনে একটা সীমার বেশি টাকা দিতে বা অনুমোদন করতে পারে না */
function spend(me,amt){if(me.role!=='sub')return;const max=Number(settings().subLimit),used=one('SELECT COALESCE(SUM(amt),0) s FROM staff_funds WHERE by=? AND day=?',me.u,today()).s;
  need(used+amt<=max,`আপনার আজকের সীমা ${max} টাকা, বাকি আছে ${Math.max(0,max-used)} টাকা।`,403);run('INSERT INTO staff_funds(by,day,amt) VALUES(?,?,?)',me.u,today(),amt)}
on('POST','topups/(\\d+)','funds',({body,me,m})=>{const t=one('SELECT * FROM topups WHERE id=?',+m[1]);need(t&&t.status==='wait','এটা আগেই শেষ হয়েছে।',409);need(['ok','bad'].includes(body.status),'ভুল অনুরোধ।');
  run('UPDATE topups SET status=?,by=? WHERE id=?',body.status,me.u,t.id);if(body.status==='ok')spend(me,t.amt),money(t.u,t.amt,`ব্যালেন্স যোগ (${t.method} ${t.trx})`,me.u,'cash');notify(t.u,body.status==='ok'?'ব্যালেন্স যোগ হয়েছে':'ব্যালেন্স অনুরোধ বাতিল',`${t.amt} টাকা, ট্রানজেকশন ${t.trx}`);audit(me.u,`টপ-আপ #${t.id}: ${body.status}`);return {}});

/* ---- স্টাফ ---- */
on('GET','admin','staff',({me})=>{const can=p=>has(me,p),wallet=['agent','shop','customer'];
  const all=(can('users')||can('funds'))?q('SELECT uid,u,role,name,locked,status,balance,parent,creator,rate,logo,docs,perms,at FROM users ORDER BY at DESC'):[];
  const own=me.role==='owner';
  return {offers:offers(),
  cats:can('packs')?q('SELECT * FROM categories ORDER BY id'):[],
  services:can('packs')?q('SELECT * FROM services ORDER BY cat,name'):[],
  ads:can('packs')?q('SELECT * FROM ads ORDER BY sort,id DESC'):[],
  sent:can('offers')?q("SELECT * FROM notes WHERE by<>'system' ORDER BY id DESC LIMIT 50"):[],
  providers:own?q('SELECT * FROM providers ORDER BY id').map(({headers,...p})=>({...p,hasHeaders:!!headers})):[],
  apilog:own?q('SELECT * FROM api_log ORDER BY id DESC LIMIT 50'):[],
  pstats:own?q("SELECT provider, COUNT(*) n, COALESCE(SUM(cost),0) cost FROM orders WHERE status='done' AND provider IS NOT NULL GROUP BY provider"):[],
  orders:can('orders')?q('SELECT * FROM orders ORDER BY id DESC LIMIT 500').map(({token,...o})=>o):[],
  users:can('users')?all.map(a=>({...a,perms:permsOf(a),docs:a.docs?JSON.parse(a.docs):null})):all.filter(a=>wallet.includes(a.role)).map(a=>({uid:a.uid,u:a.u,role:a.role,name:a.name,balance:a.balance,locked:a.locked,status:a.status})),
  topups:can('funds')?q('SELECT * FROM topups ORDER BY id DESC LIMIT 200'):[],
  ledger:can('reports')?q('SELECT * FROM ledger ORDER BY id DESC LIMIT 200'):[],
  log:can('reports')?q('SELECT * FROM log ORDER BY id DESC LIMIT 100'):[],
  recover:can('support')||can('users')?q('SELECT r.id,r.u,r.at,a.name,a.uid,a.role FROM recover r JOIN users a ON a.u=r.u WHERE r.done=0 ORDER BY r.id'):[],
  stats:LVL[me.role]>=3||can('reports')?{
    agents:one("SELECT COUNT(*) n FROM users WHERE role='agent'").n,shops:one("SELECT COUNT(*) n FROM users WHERE role='shop' AND status='ok'").n,customers:one("SELECT COUNT(*) n FROM users WHERE role='customer'").n,
    today:one("SELECT COUNT(*) n, COALESCE(SUM(amt),0) s FROM orders WHERE status<>'bad' AND date(at/1000+21600,'unixepoch')=?",today()),
    liability:one('SELECT COALESCE(SUM(balance),0) s FROM users').s}:null,
  netlog:can('users')?q('SELECT * FROM net_log ORDER BY id DESC LIMIT 100'):[],
  secret:own?Object.fromEntries(Object.entries(settings()).filter(([k])=>isSecret(k)).map(([k,v])=>k==='tgToken'||k==='arHeaders'?[k+'Set',!!v]:[k,v])):null}});
on('POST','search','support',({body})=>{const t=str(String(body.q??''),20,'আইডি বা মোবাইল নম্বর দিন।');
  const found=q("SELECT uid,u,role,name,status,locked FROM users WHERE role IN ('agent','shop','customer') AND (u=? OR CAST(uid AS TEXT)=?)",t,t);
  return {found:found.map(a=>({...a,orders:q('SELECT id,num,label,amt,status,at FROM orders WHERE buyer=? ORDER BY id DESC LIMIT 10',a.u)}))}});
on('POST','packs','packs',({body,me})=>{
  need(OPS.includes(body.op),'অপারেটর ভুল।');need(TYPES.includes(body.type),'ধরন ভুল।');
  const price=int(body.price,1,100000,'আসল দাম দিন।'),offer=int(body.offer||0,0,100000,'ছাড়ের দাম ভুল।');need(!offer||offer<price,'ছাড়ের দাম আসল দামের চেয়ে কম হতে হবে।');
  const hours=Number(body.hours)||0,old=body.id?one('SELECT * FROM packs WHERE id=?',+body.id):null;
  const d=[body.op,body.type,str(body.name,80,'নাম দিন।'),Math.min(10000,Math.max(0,Number(body.gb)||0)),int(body.min||0,0,100000,'মিনিট ভুল।'),int(body.days,1,3650,'মেয়াদ দিন।'),price,offer,
    hours>0?Date.now()+hours*36e5:(body.noend?0:old?.until||0),ANIMS.includes(body.anim)?body.anim:'',saveImg(body.img)??old?.img??null,district(body.district),String(body.code||'').trim(),int(body.buycost||0,0,100000,'কেনা দাম ভুল।')];
  need(/^[\w.-]{0,40}$/.test(d[12]),'API কোডে শুধু ইংরেজি অক্ষর, সংখ্যা, ডট বা ড্যাশ দিন।');
  if(old)run('UPDATE packs SET op=?,type=?,name=?,gb=?,min=?,days=?,price=?,offer=?,until=?,anim=?,img=?,district=?,code=?,buycost=? WHERE id=?',...d,old.id);
  else run('INSERT INTO packs(op,type,name,gb,min,days,price,offer,until,anim,img,district,code,buycost) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',...d);
  audit(me.u,`প্যাকেজ সেভ: ${d[2]}, ${price} টাকা`);return {}});
on('DELETE','packs/(\\d+)','packs',({me,m})=>{const id=+m[1];run('DELETE FROM packs WHERE id=?',id);
  for(const o of offers())if(o.ids.includes(id)){const ids=o.ids.filter(i=>i!==id);run('UPDATE offers SET ids=?,active=? WHERE id=?',JSON.stringify(ids),ids.length?o.active:0,o.id)}
  audit(me.u,'প্যাকেজ মুছেছেন #'+id);return {}});
on('POST','offers','offers',({body,me})=>{
  const name=str(body.name,60,'অফারের নাম দিন।'),pct=int(body.pct,1,50,'ছাড় ১ থেকে ৫০ এর মধ্যে দিন।'),op=body.op||'';need(!op||OPS.includes(op),'অপারেটর ভুল।');
  const ends=String(body.ends||''),ids=(Array.isArray(body.ids)?body.ids:[]).map(Number);need(!ends||(/^\d{4}-\d\d-\d\d$/.test(ends)&&ends>=today()),'শেষ তারিখ আজ বা পরের দিন দিন।');
  const dist=district(body.district),packs=q('SELECT id,op,district FROM packs');need(ids.every(i=>packs.some(p=>p.id===i&&(!op||p.op===op)&&(!dist||!p.district||p.district===dist))),'বেছে নেওয়া সিম বা জেলার বাইরের প্যাকেজে টিক আছে।');
  const old=body.id?one('SELECT * FROM offers WHERE id=?',+body.id):null;
  const d=[name,pct,op,ANIMS.includes(body.anim)?body.anim:'',ends,JSON.stringify(ids),body.active===false?0:1,saveImg(body.img)??old?.img??null,dist];
  if(old)run('UPDATE offers SET name=?,pct=?,op=?,anim=?,ends=?,ids=?,active=?,img=?,district=? WHERE id=?',...d,old.id);else run('INSERT INTO offers(name,pct,op,anim,ends,ids,active,img,district) VALUES(?,?,?,?,?,?,?,?,?)',...d);
  audit(me.u,`অফার সেভ: ${name}, ${pct}%`);return {}});
on('DELETE','offers/(\\d+)','offers',({me,m})=>{run('DELETE FROM offers WHERE id=?',+m[1]);audit(me.u,'অফার মুছেছেন #'+m[1]);return {}});
on('POST','banners','packs',({body,me})=>{const t=str(body.text,100,'ব্যানারের লেখা দিন।'),old=body.id?one('SELECT * FROM banners WHERE id=?',+body.id):null,img=saveImg(body.img)??old?.img??null,anim=ANIMS.includes(body.anim)?body.anim:'';
  if(old)run('UPDATE banners SET text=?,img=?,anim=? WHERE id=?',t,img,anim,old.id);else run('INSERT INTO banners(text,img,anim) VALUES(?,?,?)',t,img,anim);audit(me.u,'ব্যানার সেভ: '+t);return {}});
on('DELETE','banners/(\\d+)','packs',({m})=>{run('DELETE FROM banners WHERE id=?',+m[1]);return {}});

const below=(me,u)=>{const a=user(u);need(a,'অ্যাকাউন্ট নেই।',404);need(a.role!=='owner'&&(LVL[a.role]<LVL[me.role]),'এই ক্ষমতা আপনার নেই।',403);return a};
on('POST','users','users',({body,me})=>{const u=String(body.u||'').toLowerCase(),role=body.role;
  need(/^[a-z][a-z0-9]{2,19}$/.test(u),'ইউজারনেম ইংরেজি অক্ষর দিয়ে শুরু, ৩ থেকে ২০ অক্ষর।');need(!user(u),'এই নাম আগে থেকেই আছে।');
  need(['super','admin','sub','support','agent'].includes(role)&&LVL[role]<LVL[me.role],'এই পদ খোলার ক্ষমতা আপনার নেই।',403);
  const perms=LVL[role]?JSON.stringify(DEFPERMS[role].filter(p=>has(me,p))):null;
  run('INSERT INTO users(u,hash,role,name,perms,creator,at) VALUES(?,?,?,?,?,?,?)',u,hashPw(password(body.pw,10)),role,u,perms,me.u,Date.now());setUid(u,role);audit(me.u,`অ্যাকাউন্ট খুলেছেন: ${u} (${role})`);return {}});
on('POST','users/(\\w+)','staff',({body,me,m})=>{const act=body.act;
  allow(me,act==='money'?'funds':'users');const a=below(me,m[1]);
  if(act==='lock'){run('UPDATE users SET locked=? WHERE u=?',body.locked?1:0,a.u);run('DELETE FROM sessions WHERE u=?',a.u)}
  else if(act==='status'){need(a.role==='shop'&&['ok','bad'].includes(body.status),'ভুল অনুরোধ।');run('UPDATE users SET status=? WHERE u=?',body.status,a.u);
    if(body.as==='agent'&&body.status==='ok'){need(a.status==='wait'&&!a.parent,'এই আবেদন এজেন্ট করা যায় না।');run("UPDATE users SET role='agent', uid=NULL WHERE u=?",a.u);setUid(a.u,'agent')}}
  else if(act==='reset'){run('UPDATE users SET hash=? WHERE u=?',hashPw(password(body.pw,LVL[a.role]?10:8)),a.u);run('DELETE FROM sessions WHERE u=?',a.u);run('UPDATE recover SET done=1 WHERE u=?',a.u)}
  else if(act==='money'){need(['agent','shop','customer'].includes(a.role),'এই অ্যাকাউন্টে ব্যালেন্স রাখা হয় না।');const amt=int(body.amt,me.role==='owner'?-1000000:1,100000,'টাকার অঙ্ক ঠিক নেই।');need(amt!==0,'টাকার অঙ্ক দিন।');spend(me,amt);const cash=body.source==='cash';money(a.u,amt,(amt>0?'ব্যালেন্স দেওয়া হয়েছে':'ব্যালেন্স সংশোধন')+(cash?' (টাকা পেয়েছি)':' (টাকা ছাড়া)'),me.u,cash?'cash':'issued');notify(a.u,amt>0?'ব্যালেন্স পেয়েছেন':'ব্যালেন্স সংশোধন',`${amt} টাকা`)}
  else if(act==='rate'){need(me.role==='owner','কমিশন শুধু ওনার বদলাতে পারেন।',403);need(['agent','shop'].includes(a.role),'ভুল অনুরোধ।');const r=Number(body.rate);need(r>=0&&r<=20,'কমিশন ০ থেকে ২০% এর মধ্যে দিন।');run('UPDATE users SET rate=? WHERE u=?',r,a.u)}
  else if(act==='parent'){need(LVL[me.role]>=4,'নেটওয়ার্ক বদলাতে পারেন শুধু ওনার বা সুপার অ্যাডমিন।',403);need(['shop','customer'].includes(a.role),'এটা সরানো যায় না।');
    const want=a.role==='shop'?'agent':'shop';let p=null;if(String(body.parent||'').trim()){const x=one('SELECT u FROM users WHERE role=? AND uid=?',want,int(body.parent,1,1e9,'আইডি ঠিক নেই।'));need(x,'এই আইডিতে '+(want==='agent'?'কোনো এজেন্ট নেই।':'কোনো দোকান নেই।'));p=x.u}
    need(p!==a.parent,'আগে থেকেই এখানে আছে।');run('UPDATE users SET parent=? WHERE u=?',p,a.u);run('INSERT INTO net_log(at,u,old,new,by) VALUES(?,?,?,?,?)',Date.now(),a.u,a.parent,p,me.u)}
  else if(act==='perms'){need(LVL[a.role]>=2,'এই পদের অনুমতি বদলানো যায় না।');const want=Array.isArray(body.perms)?body.perms:[];
    /* যে অনুমতি নিজের নেই, সেটা দেওয়া বা কেড়ে নেওয়া যায় না */
    const next=PERMS.filter(p=>has(me,p)?want.includes(p):has(a,p));run('UPDATE users SET perms=? WHERE u=?',JSON.stringify(next),a.u)}
  else need(false,'ভুল অনুরোধ।');
  audit(me.u,`${a.u}: ${act}${act==='money'?' '+body.amt:''}`);return {}});
on('DELETE','users/(\\w+)','users',({me,m})=>{const a=below(me,m[1]);need(!a.balance,'ব্যালেন্স থাকা অ্যাকাউন্ট মোছা যায় না। লক করুন।');
  run('DELETE FROM users WHERE u=?',a.u);run('DELETE FROM sessions WHERE u=?',a.u);for(const c of q('SELECT u FROM users WHERE parent=?',a.u))run('INSERT INTO net_log(at,u,old,new,by) VALUES(?,?,?,NULL,?)',Date.now(),c.u,a.u,me.u);run('UPDATE users SET parent=NULL WHERE parent=?',a.u);audit(me.u,'অ্যাকাউন্ট মুছেছেন: '+a.u);return {}});
on('POST','settings','owner',({body,me})=>{
  const s=body,out={company:str(s.company,60,'নাম দিন।'),color:/^#[0-9a-f]{6}$/i.test(s.color)?s.color:need(false,'রঙ ভুল।'),paynote:String(s.paynote||'').slice(0,300),bills:s.bills?'1':'',
    refBonus:String(int(s.refBonus||0,0,10000,'রেফারেল বোনাস ভুল।')),refNew:String(int(s.refNew||0,0,10000,'রেফারেল বোনাস ভুল।')),tgToken:String(s.tgToken||'').trim(),tgChat:String(s.tgChat||'').trim()};
  need(!out.tgToken||/^\d+:[\w-]+$/.test(out.tgToken),'টেলিগ্রাম টোকেন ঠিক নেই।');
  const rc=Number(s.rechargeCost??100);need(rc>=50&&rc<=100,'রিচার্জের কেনা দাম ৫০ থেকে ১০০% এর মধ্যে দিন।');out.rechargeCost=String(rc);
  out.helpline=String(s.helpline||'').trim().slice(0,30);out.subLimit=String(int(s.subLimit??5000,0,1000000,'সাব অ্যাডমিনের সীমা ভুল।'));
  for(const k of PAYS){out[k]=String(s[k]||'').trim();need(!out[k]||isPhone(out[k]),'পেমেন্ট নম্বর ঠিক নেই।')}
  for(const k of ['shopComm','agentRate']){const n=Number(s[k]);need(n>=0&&n<=20,'কমিশন ০ থেকে ২০% এর মধ্যে দিন।');out[k]=String(n)}
  for(const k of ['loginimg','logo','logo_gp','logo_robi','logo_bl','logo_at']){const id=saveImg(s[k]);if(id)out[k]=String(id)}
  out.arOn=s.arOn?'1':'';out.arMethod=s.arMethod==='GET'?'GET':'POST';
  for(const [k,max] of [['arUrl',500],['arHeaders',1000],['arBody',2000],['arSuccess',100],...OPS.map(o=>['arOp_'+o,20])]){out[k]=String(s[k]||'').trim();need(out[k].length<=max,'API-এর কোনো ঘরের লেখা বেশি বড়।')}
  if(out.arHeaders)headerJson(out.arHeaders);
  /* খালি রাখলে আগের গোপন তথ্যই থাকবে */
  for(const k of ['arHeaders','tgToken'])if(out[k])out[k]=seal(out[k]);else delete out[k];
  if(out.arOn){need(apiUrl(out.arUrl),'API ঠিকানা https:// দিয়ে শুরু হতে হবে।');need(out.arSuccess,'সফল হলে উত্তরে যে লেখা থাকে সেটা দিন।')}
  for(const [k,v] of Object.entries(out))run('INSERT INTO settings VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v',k,v);audit(me.u,'সেটিংস বদলেছেন');return {}});

/* ---- এজেন্ট ---- */
const myShop=(me,u)=>{const s=user(u);need(s&&s.role==='shop'&&s.parent===me.u,'এই দোকান আপনার না।',403);return s};
on('GET','agent','agent',({me})=>({shops:q("SELECT uid,u,name,status,locked,balance,rate,(SELECT COUNT(*) FROM users c WHERE c.parent=users.u) customers FROM users WHERE parent=?",me.u).map(s=>({...s,comm:commOf(user(s.u)).c})),
  orders:q("SELECT o.id,o.num,o.label,o.amt,o.status,o.cut,o.at,u.name shop FROM orders o JOIN users u ON u.u=o.buyer WHERE o.agent=? OR u.parent=? ORDER BY o.id DESC LIMIT 200",me.u,me.u)}));
on('POST','agent/shops','agent',({body,me})=>newShop(body,me.u,me.u));
on('POST','agent/shops/(\\d+)','agent',({body,me,m})=>{const s=myShop(me,m[1]);need(s.status==='ok'&&!s.locked,'দোকানটা চালু নেই।');
  const max=me.rate??Number(settings().agentRate),rate=Number(body.rate);need(rate>=0&&rate<=max,`কমিশন ০ থেকে ${max}% এর মধ্যে রাখুন।`);run('UPDATE users SET rate=? WHERE u=?',rate,s.u);
  const amt=int(body.amt||0,0,100000,'টাকার অঙ্ক ঠিক নেই।');if(amt){money(me.u,-amt,'দোকানকে দিয়েছেন: '+s.name,me.u,'transfer');money(s.u,amt,'এজেন্ট থেকে ব্যালেন্স',me.u,'transfer');notify(s.u,'ব্যালেন্স পেয়েছেন',`এজেন্ট থেকে ${amt} টাকা`)}return {}});

/* ---- দোকানের গ্রাহক: দোকান শুধু নিজেরগুলো দেখে ---- */
const onlyShop=me=>need(me.role==='shop','এই ক্ষমতা আপনার নেই।',403);
on('GET','shop/customers','in',({me})=>{onlyShop(me);return {customers:q("SELECT uid,u,name,locked,at FROM users WHERE role='customer' AND parent=? ORDER BY at DESC",me.u)
  .map(c=>({...c,orders:q('SELECT label,amt,status,at FROM orders WHERE buyer=? ORDER BY id DESC LIMIT 5',c.u)}))}});
on('POST','shop/customers','in',({body,me})=>{onlyShop(me);need(!limited('c'+me.u,30,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);const u=phone(body.u);need(!user(u),'এই নম্বরে আগেই অ্যাকাউন্ট আছে।');
  /* দোকান পাসওয়ার্ডটা জানে, তাই গ্রাহক না বদলানো পর্যন্ত ওয়ালেট খরচ করা যায় না */
  run("INSERT INTO users(u,hash,role,name,parent,creator,mustpw,at) VALUES(?,?,'customer',?,?,?,1,?)",u,hashPw(password(body.pw,6)),str(body.name,60,'গ্রাহকের নাম দিন।'),me.u,me.u,Date.now());setUid(u,'customer');return {}});

/* ---- আর্থিক রিপোর্ট ---- */
on('GET','finance','reports',({query})=>{const p=query.get('period'),d=today();
  const from=p==='today'?Date.parse(d+'T00:00:00+06:00'):p==='month'?Date.parse(d.slice(0,8)+'01T00:00:00+06:00'):0;
  const t=Object.fromEntries(q('SELECT g.account a, SUM(g.amt) s FROM gl g JOIN gl_tx x ON x.id=g.tx WHERE x.at>=? GROUP BY g.account',from).map(r=>[r.a,r.s]));
  const v=a=>t[a]||0,sales=-v('sales'),cost=v('cost'),commission=v('commission'),referral=v('referral'),expense=v('expense');
  const liability=-one("SELECT COALESCE(SUM(amt),0) s FROM gl WHERE account LIKE 'wallet:%'").s;
  const paidOut=one("SELECT COALESCE(SUM(g.amt),0) s FROM gl g JOIN gl_tx x ON x.id=g.tx WHERE g.account='cash' AND x.at>=? AND EXISTS(SELECT 1 FROM gl e WHERE e.tx=g.tx AND e.account IN ('expense','supplier'))",from).s;
  return {received:v('cash')-paidOut,
    issued:v('issued'),sales,cost,commission,referral,expense,profit:sales-cost-commission-referral-expense,liability,
    balanced:one('SELECT COALESCE(SUM(amt),0) s FROM gl').s===0&&liability===one('SELECT COALESCE(SUM(balance),0) s FROM users').s,
    entries:q("SELECT x.id,x.at,x.note,x.by,x.reverses,(SELECT id FROM gl_tx y WHERE y.reverses=x.id) reversed,(SELECT SUM(amt) FROM gl WHERE tx=x.id AND amt>0) amt,EXISTS(SELECT 1 FROM gl e WHERE e.tx=x.id AND e.account IN ('expense','supplier') AND e.amt>0) manual FROM gl_tx x WHERE x.at>=? ORDER BY x.id DESC LIMIT 100",from)}});
on('POST','finance','reports',({body,me})=>{need(LVL[me.role]>=4,'খরচ লিখতে পারেন শুধু ওনার বা সুপার অ্যাডমিন।',403);
  if(body.reverse){const x=one('SELECT * FROM gl_tx WHERE id=?',+body.reverse);need(x&&x.note.startsWith('হাতে লেখা'),'এটা উল্টানো যায় না।');need(!one('SELECT 1 FROM gl_tx WHERE reverses=?',x.id),'আগেই উল্টানো হয়েছে।');
    post('সংশোধন: '+x.note,me.u,q('SELECT account,amt FROM gl WHERE tx=?',x.id).map(l=>[l.account,-l.amt]),x.id)}
  else{need(['expense','supplier'].includes(body.kind),'ধরন বেছে নিন।');const amt=int(body.amt,1,10000000,'টাকার অঙ্ক দিন।');
    post(`হাতে লেখা ${body.kind==='expense'?'খরচ':'প্রোভাইডারে জমা'}: ${str(body.note,100,'বিবরণ দিন।')}`,me.u,[[body.kind,amt],['cash',-amt]])}
  audit(me.u,'হিসাবের এন্ট্রি');return {}});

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
    if(req.method==='GET'&&m){const f=one('SELECT * FROM files WHERE id=?',+m[1]);need(f&&(!f.private||has(session(),'users')),'পাওয়া যায়নি।',404);
      res.writeHead(200,{'Content-Type':f.mime,'Cache-Control':f.private?'no-store':'public, max-age=86400'});return res.end(Buffer.from(f.data))}
    const r=routes.find(r=>r.method===req.method&&(m=url.match(r.re)));need(r,'পাওয়া যায়নি।',404);
    const ip=(process.env.TRUST_PROXY==='1'&&String(req.headers['x-forwarded-for']||'').split(',').pop().trim())||req.socket.remoteAddress;
    let body={};
    if(req.method!=='GET'){need(String(req.headers['content-type']).startsWith('application/json'),'ভুল অনুরোধ।',415);
      const me=session(),big=/^\/api\/(apply|agent\/shops|settings)$/.test(url)||LVL[me?.role]>=1;body=await readJson(req,big?5e6:2e4)}
    const me=session();
    if(r.who!==null){need(me,'আবার লগইন করুন।',401);if(r.who==='agent')need(me.role==='agent','এই ক্ষমতা আপনার নেই।',403);else if(r.who==='owner')need(me.role==='owner','এই ক্ষমতা আপনার নেই।',403);else if(r.who==='staff')need(LVL[me.role]>=1,'এই ক্ষমতা আপনার নেই।',403);else if(r.who!=='in')allow(me,r.who)}
    const ctx={query:new URLSearchParams(req.url.split('?')[1]||''),body,ip,res,sid,me,m,secure:process.env.INSECURE_COOKIE!=='1'};
    let out;
    if(req.method==='GET')out=r.fn(ctx);
    else{db.exec('BEGIN IMMEDIATE');const queued=outbox.length;try{out=r.fn(ctx);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');outbox.length=queued;jobs.length=0;throw e}flush();for(const j of jobs.splice(0))sendJob(j)}
    send(200,out);
  }catch(e){if(!(e instanceof Bad))console.error(e);if(res.headersSent)return res.end();send(e instanceof Bad?e.code:500,{error:e instanceof Bad?e.message:'সার্ভারে সমস্যা হয়েছে।'})}
}).listen(PORT,()=>console.log('চালু হয়েছে: http://localhost:'+PORT));
