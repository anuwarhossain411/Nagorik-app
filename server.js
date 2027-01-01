'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const zlib=require('node:zlib');
const PORT=process.env.PORT||3000, DIR=process.env.DATA_DIR||dataDir();
fs.mkdirSync(DIR,{recursive:true});
const db=new DatabaseSync(path.join(DIR,'data.db'));
backupBeforeUpdate();
/* DATA_DIR না দিলে ডাটা অ্যাপ ফোল্ডারের বাইরে থাকে, যাতে ফোল্ডার মুছে নতুন ফাইল তুললেও হিসাব থাকে।
   আগের data ফোল্ডারে ডাটা থাকলে একবার সেখান থেকে কপি করে নেয়। বাইরে লেখা না গেলে আগের জায়গাই থাকে। */
function dataDir(){const inside=path.join(__dirname,'data'),outside=path.join(__dirname,'..','nagorik-data'),has=d=>fs.existsSync(path.join(d,'data.db'));
  if(has(outside))return outside;
  try{fs.mkdirSync(outside,{recursive:true});fs.accessSync(outside,fs.constants.W_OK);
    if(has(inside)){const old=new DatabaseSync(path.join(inside,'data.db'));old.exec(`VACUUM INTO '${path.join(outside,'data.db').replace(/'/g,"''")}'`);old.close()}
    return outside}catch(e){console.error('অ্যাপের বাইরে ডাটা রাখা গেল না, data ফোল্ডারেই থাকছে:',e.message);return inside}}
/* কোড বদলালে, ডাটাবেজে হাত দেওয়ার আগে একটা কপি রাখে (শেষ ৫টা) */
function backupBeforeUpdate(){if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='users'").get())return;
  const ver=crypto.createHash('sha256').update(fs.readFileSync(__filename)).digest('hex'),mark=path.join(DIR,'version.txt'),dir=path.join(DIR,'backups');
  if(fs.existsSync(mark)&&fs.readFileSync(mark,'utf8')===ver)return;
  fs.mkdirSync(dir,{recursive:true});db.exec(`VACUUM INTO '${path.join(dir,'before-update-'+Date.now()+'.db').replace(/'/g,"''")}'`);
  for(const f of fs.readdirSync(dir).filter(f=>f.startsWith('before-update-')).sort().slice(0,-5))fs.unlinkSync(path.join(dir,f));
  fs.writeFileSync(mark,ver)}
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
for(const [t,c,d] of [['sessions','seen','INTEGER NOT NULL DEFAULT 0'],['users','device','TEXT'],['topups','shot','INTEGER']])if(!db.prepare(`PRAGMA table_info(${t})`).all().some(x=>x.name===c))db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${d}`);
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
for(const [t,c,d] of [['users','cwallet','INTEGER NOT NULL DEFAULT 0'],['users','pin','TEXT'],['packs','tag',"TEXT NOT NULL DEFAULT ''"],['packs','cashback','INTEGER NOT NULL DEFAULT 0'],['packs','hidden','INTEGER NOT NULL DEFAULT 0'],['orders','cashback','INTEGER NOT NULL DEFAULT 0'],['orders','postpaid','INTEGER NOT NULL DEFAULT 0'],['banners','until','INTEGER NOT NULL DEFAULT 0'],['banners','active','INTEGER NOT NULL DEFAULT 1'],['ticket_msgs','file','INTEGER'],['ticket_msgs','ftype','TEXT'],['files','ticket','INTEGER']])if(!db.prepare(`PRAGMA table_info(${t})`).all().some(x=>x.name===c))db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${d}`);
db.exec(`CREATE TABLE IF NOT EXISTS login_log(id INTEGER PRIMARY KEY, at INTEGER, u TEXT, ok INTEGER, ip TEXT, device TEXT);
CREATE TABLE IF NOT EXISTS alerts(id INTEGER PRIMARY KEY, at INTEGER, u TEXT, detail TEXT, seen INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS approvals(id INTEGER PRIMARY KEY, at INTEGER, by TEXT, kind TEXT, target TEXT, amt INTEGER, data TEXT, status TEXT, decided_by TEXT, decided_at INTEGER);`);
for(const [c,d] of [['totp','TEXT'],['totp_on','INTEGER NOT NULL DEFAULT 0'],['totp_last','INTEGER NOT NULL DEFAULT 0'],['backup','TEXT']])if(!db.prepare('PRAGMA table_info(users)').all().some(x=>x.name===c))db.exec(`ALTER TABLE users ADD COLUMN ${c} ${d}`);
const q=(s,...a)=>db.prepare(s).all(...a), one=(s,...a)=>db.prepare(s).get(...a), run=(s,...a)=>db.prepare(s).run(...a);

const OPS=['gp','robi','bl','at','tt','sk'], TYPES=['এমবি','মিনিট','বান্ডেল'], ANIMS=['','ball','kick','rain','storm','fire','gift'], PAYS=['bkash','nagad','rocket','upay','trustmoney','bank'];
const DISTRICTS='বাগেরহাট বান্দরবান বরগুনা বরিশাল ভোলা বগুড়া ব্রাহ্মণবাড়িয়া চাঁদপুর চট্টগ্রাম চুয়াডাঙ্গা কক্সবাজার কুমিল্লা ঢাকা দিনাজপুর ফরিদপুর ফেনী গাইবান্ধা গাজীপুর গোপালগঞ্জ হবিগঞ্জ জামালপুর যশোর ঝালকাঠি ঝিনাইদহ জয়পুরহাট খাগড়াছড়ি খুলনা কিশোরগঞ্জ কুড়িগ্রাম কুষ্টিয়া লক্ষ্মীপুর লালমনিরহাট মাদারীপুর মাগুরা মানিকগঞ্জ মেহেরপুর মৌলভীবাজার মুন্সিগঞ্জ ময়মনসিংহ নওগাঁ নড়াইল নারায়ণগঞ্জ নরসিংদী নাটোর চাঁপাইনবাবগঞ্জ নেত্রকোনা নীলফামারী নোয়াখালী পাবনা পঞ্চগড় পটুয়াখালী পিরোজপুর রাজবাড়ী রাজশাহী রাঙামাটি রংপুর সাতক্ষীরা শরীয়তপুর শেরপুর সিরাজগঞ্জ সুনামগঞ্জ সিলেট টাঙ্গাইল ঠাকুরগাঁও'.split(' ');
const DIVISIONS=Object.fromEntries(Object.entries({'ঢাকা':'ঢাকা ফরিদপুর গাজীপুর গোপালগঞ্জ কিশোরগঞ্জ মাদারীপুর মানিকগঞ্জ মুন্সিগঞ্জ নারায়ণগঞ্জ নরসিংদী রাজবাড়ী শরীয়তপুর টাঙ্গাইল','চট্টগ্রাম':'বান্দরবান ব্রাহ্মণবাড়িয়া চাঁদপুর চট্টগ্রাম কক্সবাজার কুমিল্লা ফেনী খাগড়াছড়ি লক্ষ্মীপুর নোয়াখালী রাঙামাটি','রাজশাহী':'বগুড়া জয়পুরহাট নওগাঁ নাটোর চাঁপাইনবাবগঞ্জ পাবনা রাজশাহী সিরাজগঞ্জ','খুলনা':'বাগেরহাট চুয়াডাঙ্গা যশোর ঝিনাইদহ খুলনা কুষ্টিয়া মাগুরা মেহেরপুর নড়াইল সাতক্ষীরা','বরিশাল':'বরগুনা বরিশাল ভোলা ঝালকাঠি পটুয়াখালী পিরোজপুর','সিলেট':'হবিগঞ্জ মৌলভীবাজার সুনামগঞ্জ সিলেট','রংপুর':'দিনাজপুর গাইবান্ধা কুড়িগ্রাম লালমনিরহাট নীলফামারী পঞ্চগড় রংপুর ঠাকুরগাঁও','ময়মনসিংহ':'জামালপুর ময়মনসিংহ নেত্রকোনা শেরপুর'}).map(([k,v])=>[k+' বিভাগ',v.split(' ')]));
const inArea=(area,d)=>!area||area===d||!!DIVISIONS[area]?.includes(d);
const district=v=>{const d=String(v||'');need(!d||DISTRICTS.includes(d),'জেলা ঠিক নেই।');return d};
/* প্যাকেজ বা অফার জেলা অথবা পুরো বিভাগের জন্য হতে পারে */
const area=v=>{const d=String(v||'');need(!d||DISTRICTS.includes(d)||Object.hasOwn(DIVISIONS,d),'জেলা বা বিভাগ ঠিক নেই।');return d};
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
/* রিসেটের পর খরচ আটকে রাখা, একই অনুরোধ দুবার না হওয়া, ইতিহাস মোছা বন্ধ */
if(!db.prepare('PRAGMA table_info(users)').all().some(x=>x.name==='hold_until'))db.exec('ALTER TABLE users ADD COLUMN hold_until INTEGER NOT NULL DEFAULT 0');
db.exec('CREATE TABLE IF NOT EXISTS idem(u TEXT, k TEXT, sig TEXT, at INTEGER, out TEXT, PRIMARY KEY(u,k))');
for(const t of ['log','net_log','login_log'])for(const op of ['UPDATE','DELETE'])db.exec(`CREATE TRIGGER IF NOT EXISTS keep_${t}_${op} BEFORE ${op} ON ${t} BEGIN SELECT RAISE(ABORT,'history is append only'); END`);
/* আগের ভার্সনে মোছা নম্বরের পুরনো হিসাব যাতে নতুন কেউ না পায় */
db.exec("INSERT OR IGNORE INTO users(u,role,name,locked,status,at) SELECT x.u,'customer','বন্ধ অ্যাকাউন্ট',1,'closed',0 FROM (SELECT u FROM ledger UNION SELECT buyer FROM orders) x WHERE x.u IS NOT NULL AND x.u NOT IN (SELECT u FROM users)");
const live_=u=>{const a=u&&user(u);return !!a&&a.status!=='closed'};
/* প্রিয় তালিকা, গ্রাহকের জেলা, দিনের ক্লোজিং */
for(const t of ['users','orders'])if(!db.prepare(`PRAGMA table_info(${t})`).all().some(x=>x.name==='area'))db.exec(`ALTER TABLE ${t} ADD COLUMN area TEXT NOT NULL DEFAULT ''`);
db.exec('CREATE TABLE IF NOT EXISTS favs(id INTEGER PRIMARY KEY, u TEXT, kind TEXT, bill TEXT, val TEXT, label TEXT, UNIQUE(u,kind,bill,val)); CREATE TABLE IF NOT EXISTS closes(day TEXT PRIMARY KEY, at INTEGER, by TEXT, data TEXT)');
for(const op of ['UPDATE','DELETE'])db.exec(`CREATE TRIGGER IF NOT EXISTS keep_closes_${op} BEFORE ${op} ON closes BEGIN SELECT RAISE(ABORT,'history is append only'); END`);
/* ব্যানারের লিংক ও চাপ গোনা */
for(const [c,d] of [['link',"TEXT NOT NULL DEFAULT ''"],['clicks','INTEGER NOT NULL DEFAULT 0']])if(!db.prepare('PRAGMA table_info(banners)').all().some(x=>x.name===c))db.exec(`ALTER TABLE banners ADD COLUMN ${c} ${d}`);
if(!one("SELECT 1 FROM users WHERE role='owner'")){
  const pw=process.env.OWNER_PASSWORD||'';
  if(pw.length<10){console.error('প্রথমবার চালাতে OWNER_PASSWORD (কমপক্ষে ১০ অক্ষর) দিন।');process.exit(1)}
  run("INSERT INTO users(u,hash,role,name,at) VALUES('owner',?,'owner','ওনার',?)",hashPw(pw),Date.now());
}
for(const a of q('SELECT u,role FROM users WHERE uid IS NULL ORDER BY at'))setUid(a.u,a.role);

/* ---- সেটিংস, দাম ---- */
const DEF={notifySms:'',smsMode:'',smsDevice:'',smsKey:'',smsUrl:'',smsMethod:'POST',smsHeaders:'',smsBody:'',smsSuccess:'',smsLast:'',idleMember:'15',idleStaff:'120',deviceLock:'',upay:'',trustmoney:'',bank:'',...Object.fromEntries(PAYS.flatMap(m=>[['ptype_'+m,''],['paylogo_'+m,'']])),company:'নাগরিক রিচার্জ অ্যাপ',arOn:'',arUrl:'',arMethod:'POST',arHeaders:'',arBody:'',arSuccess:'',arOp_gp:'GP',arOp_robi:'ROBI',arOp_bl:'BL',arOp_at:'AIRTEL',color:'#12852f',tiles:'',th_bg:'#070d1a',th_surface:'#16213a',th_accent:'#12b76a',th_accent2:'#7c5cff',th_text:'#eef3ff',th_glow:'#3ee6b0',suppicon:'',logo_tt:'',arOp_tt:'TELETALK',logo_sk:'',arOp_sk:'SKITTO',rechargeCost:'100',helpline:'01777-735884',subLimit:'5000',loginimg:'',paynote:'',bkash:'',nagad:'',rocket:'',refBonus:'0',refNew:'0',shopComm:'2',agentRate:'3',bills:'1',logo:'',logo_gp:'',logo_robi:'',logo_bl:'',logo_at:'',tgToken:'',tgChat:'',approveOver:'0'};
const settings=()=>({...DEF,...Object.fromEntries(q('SELECT * FROM settings').map(r=>[r.k,r.v]))});
const isSecret=k=>k.startsWith('tg')||k.startsWith('ar')||k.startsWith('sms');
const FILE_VER=Date.now().toString(36);
const publicSettings=()=>({...Object.fromEntries(Object.entries(settings()).filter(([k])=>!isSecret(k))),fv:FILE_VER});
/* নতুন লোগো দিলে হোম বাটনের আগের ছবি সরে যায়, যাতে সব জায়গায় একই লোগো দেখায় */
function dropTileImg(ops){let all={};try{all=JSON.parse(settings().tiles||'{}')}catch{}let hit=0;for(const o of ops)if(all[o]?.img){delete all[o].img;all[o].full=0;hit=1}if(hit)run('INSERT INTO settings VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v','tiles',JSON.stringify(all))}
const offers=()=>q('SELECT * FROM offers').map(o=>({...o,ids:JSON.parse(o.ids),live:!!o.active&&(!o.ends||o.ends>=today())}));
/* dist: গ্রাহকের বেছে নেওয়া জেলা; null হলে স্টাফের জন্য সব প্যাকেজ */
function priced(dist){const live=offers().filter(o=>o.live),now=Date.now(),all=dist===null;
  return q('SELECT * FROM packs').filter(p=>all||!p.hidden&&inArea(p.district,dist)).map(p=>{const d=live.filter(o=>(!o.district||inArea(o.district,all?p.district:dist)||o.district===p.district&&all)&&(!o.op||o.op===p.op)&&(!o.ids.length||o.ids.includes(p.id))).sort((a,b)=>b.pct-a.pct)[0];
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
/* কমিশন ওয়ালেট: কমিশন, রেফারেল আর ক্যাশব্যাক এখানে জমে; শুধু মেইন ব্যালেন্সে নেওয়া যায় */
function earn(u,amt,note,by,contra){
  const a=user(u);need(a,'অ্যাকাউন্ট নেই।',404);const bal=a.cwallet+amt;need(bal>=0,'কমিশন ওয়ালেটে যথেষ্ট টাকা নেই।');
  run('UPDATE users SET cwallet=? WHERE u=?',bal,u);run('INSERT INTO ledger(at,u,amt,bal,note,by) VALUES(?,?,?,?,?,?)',Date.now(),u,amt,bal,'কমিশন ওয়ালেট: '+note,by);
  post(note,by,[['cwallet:'+u,-amt],[contra,amt]]);
}
if(!one('SELECT 1 FROM gl_tx')){db.exec('BEGIN');for(const a of q('SELECT u,balance FROM users WHERE balance<>0'))post('প্রারম্ভিক ব্যালেন্স: '+a.u,'system',[['wallet:'+a.u,-a.balance],['opening',a.balance]]);db.exec('COMMIT')}

/* ---- ছবি ---- */
function saveImg(data,priv){
  if(!data)return null;const m=/^data:image\/(jpeg|png|gif);base64,([A-Za-z0-9+/=]+)$/.exec(String(data));need(m,'ছবিটা JPG, PNG বা GIF হতে হবে।');
  const b=Buffer.from(m[2],'base64');need(b.length<=(m[1]==='gif'?1500000:600000),'ছবিটা অনেক বড়।');
  need(m[1]==='gif'?b.subarray(0,4).toString()==='GIF8':m[1]==='png'?b.subarray(0,4).toString('hex')==='89504e47':b[0]===0xff&&b[1]===0xd8,'ছবির ফাইল ঠিক নেই।');
  return Number(run('INSERT INTO files(mime,data,private) VALUES(?,?,?)','image/'+m[1],b,priv?1:0).lastInsertRowid);
}

/* ---- API-র গোপন তথ্য: APP_SECRET দিলে ডাটাবেজে তালা দেওয়া অবস্থায় থাকে ---- */
const KEY=process.env.APP_SECRET?crypto.createHash('sha256').update(process.env.APP_SECRET).digest():null;
function seal(v){if(!v||!KEY)return v;const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',KEY,iv),e=Buffer.concat([c.update(v,'utf8'),c.final()]);return 'enc:'+Buffer.concat([iv,c.getAuthTag(),e]).toString('base64')}
function unseal(v){if(!v||!v.startsWith('enc:'))return v||'';if(!KEY)throw new Error('APP_SECRET নেই');const b=Buffer.from(v.slice(4),'base64'),d=crypto.createDecipheriv('aes-256-gcm',KEY,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString('utf8')}
const apiUrl=u=>/^https:\/\//.test(u)||/^http:\/\/127\.0\.0\.1[:/]/.test(u);
const headerJson=t=>{let h;try{h=JSON.parse(t)}catch{}need(h&&typeof h==='object'&&!Array.isArray(h),'API হেডার JSON আকারে দিন।')};

/* ---- SMS: নিজের অ্যান্ড্রয়েড ফোন (textbee) বা যেকোনো কেনা গেটওয়ে ---- */
/* লেখা বা পাসওয়ার্ড কোথাও জমা রাখা হয় না, শুধু গেল কি না */
function sms(num,text,by){const s=settings();if(!s.smsMode||!isPhone(num))return false;
  try{let url,method='POST',headers={'Content-Type':'application/json'},body,success='';
    if(s.smsMode==='textbee'){url=`https://api.textbee.dev/api/v1/gateway/devices/${s.smsDevice}/send-sms`;headers['x-api-key']=unseal(s.smsKey);body=JSON.stringify({recipients:['+88'+num],message:text})}
    else{const val={num,num880:'88'+num,msg:text},fill=(x,enc)=>String(x||'').replace(/\{(num|num880|msg)\}/g,(m,k)=>enc(val[k]));
      method=s.smsMethod;url=fill(s.smsUrl,encodeURIComponent);Object.assign(headers,JSON.parse(unseal(s.smsHeaders)||'{}'));success=s.smsSuccess;
      if(method==='POST')body=fill(s.smsBody,/x-www-form-urlencoded/i.test(JSON.stringify(headers))?encodeURIComponent:v=>JSON.stringify(v).slice(1,-1))}
    outbox.push({sms:true,url,method,headers,body,success,num,by});return true}
  catch{console.error('SMS-এর গোপন তথ্য খোলা যায়নি (APP_SECRET দেখুন)');return false}}
async function sendSms(m){let ok=false,code='উত্তর পাওয়া যায়নি';
  try{const r=await fetch(m.url,{method:m.method,headers:m.headers,body:m.body,redirect:'error',signal:AbortSignal.timeout(15000)}),t=await r.text();ok=r.ok&&(!m.success||t.includes(m.success));code=String(r.status)}catch{}
  try{const line=`${ok?'গেটওয়েতে জমা হয়েছে':'যায়নি ('+code+')'} · …${m.num.slice(-4)}`;
    run('INSERT INTO settings VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v','smsLast',Date.now()+'|'+line);audit(m.by,'SMS '+line)}catch(e){console.error(e)}}

/* ---- অ্যাপের ভেতরের নোটিফিকেশন ---- */
const notify=(u,title,body,by='system')=>{const a=u&&user(u);if(a&&!LVL[a.role])run("INSERT INTO notes(at,u,target,title,body,by) VALUES(?,?,'',?,?,?)",Date.now(),u,title,body,by)};
const orderNotice=(o,st)=>notify(o.buyer,{ok:'টাকা পাওয়া গেছে',done:'অর্ডার সম্পন্ন',bad:'অর্ডার বাতিল'}[st],`অর্ডার #${o.id}: ${o.label}${st==='bad'&&o.paid?'। টাকা ব্যালেন্সে ফেরত গেছে।':''}`);

/* ---- টেলিগ্রাম গ্রুপ (ঐচ্ছিক) ---- */
const outbox=[];
function telegram(o){const s=settings();if(!s.tgToken||!s.tgChat)return;let tk;try{tk=unseal(s.tgToken)}catch{return console.error('টেলিগ্রাম টোকেন খোলা যায়নি')}
  outbox.push({url:`https://api.telegram.org/bot${tk}/sendMessage`,body:{chat_id:s.tgChat,text:`${o.unpaid?'নতুন অর্ডার (পেমেন্ট বাকি)':'পরিশোধিত অর্ডার'} #${o.id}\nনম্বর: ${o.num}\n${o.label}\n${o.amt} টাকা${o.district?'\nজেলা: '+o.district:''}`}})}
function flush(){for(const m of outbox.splice(0))if(m.sms)sendSms(m);else fetch(m.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(m.body),signal:AbortSignal.timeout(8000)}).catch(()=>console.error('টেলিগ্রামে পাঠানো যায়নি'))}

/* ---- অটো ডেলিভারি: রিচার্জ/প্যাকেজ সেটিংসের API দিয়ে, সার্ভিস তার নিজের প্রোভাইডার দিয়ে ---- */
const jobs=[];
/* এই অর্ডার কোন API-তে যাবে; না গেলে null */
function target(o){
  if(o.kind==='service'){const v=one('SELECT * FROM services WHERE id=?',o.service),p=v&&v.provider&&one('SELECT * FROM providers WHERE id=? AND active=1',v.provider);
    return p?{pid:p.id,url:p.url,method:p.method,headers:p.headers,body:p.body,success:p.success,result:p.result,val:{num:o.num,amt:String(o.val),op:'',code:v.code,id:String(o.id)}}:null}
  const s=settings();if(s.arOn!=='1'||!(o.kind==='recharge'||(o.kind==='pack'&&o.code))||o.postpaid&&!String(s.arUrl+s.arBody).includes('{type}'))return null;
  return {pid:0,url:s.arUrl,method:s.arMethod,headers:s.arHeaders,body:s.arBody,success:s.arSuccess,result:'',val:{num:o.num,amt:String(o.amt),op:s['arOp_'+o.op],type:o.postpaid?'postpaid':'prepaid',code:o.code,id:String(o.id)}}}
function autoSend(id){const o=one('SELECT * FROM orders WHERE id=?',id);if(o.status!=='ok'||o.api)return false;const t=target(o);if(!t)return false;
  const fill=(x,enc)=>String(x||'').replace(/\{(num|amt|op|code|id|type)\}/g,(m,k)=>enc(t.val[k]));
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
    db.exec('COMMIT');changed()}catch(e){db.exec('ROLLBACK');console.error(e)}}
/* অর্ডার সম্পন্ন হলে কমিশন ও রেফারেল */
function complete(o,by){
  if(o.cut&&live_(o.agent))earn(o.agent,o.cut,`অর্ডার #${o.id} কমিশন`,by,'commission');
  if(o.cashback&&live_(o.buyer))earn(o.buyer,o.cashback,`অর্ডার #${o.id} ক্যাশব্যাক`,by,'commission');
  if(o.cost)post(`অর্ডার #${o.id} কেনা দাম`,by,[['cost',o.cost],['supplier',-o.cost]]);
  const c=o.buyer&&user(o.buyer),s=settings();
  if(c?.role==='customer'&&c.ref&&!c.refpaid&&live_(c.ref)){const a=Number(s.refBonus),b=Number(s.refNew);if(a||b){
    if(a)earn(c.ref,a,`রেফারেল বোনাস (${c.u})`,'system','referral');if(b)earn(c.u,b,'রেফারেল বোনাস','system','referral');run('UPDATE users SET refpaid=1 WHERE u=?',c.u)}}
}

/* অনুরোধ বাতিল (rollback) হলেও যা লিখে রাখতে হবে */
const deferred=[];
const alert_=(u,detail)=>deferred.push(()=>{if(!one('SELECT 1 FROM alerts WHERE u=? AND detail=? AND at>?',u,detail,Date.now()-36e5))run('INSERT INTO alerts(at,u,detail) VALUES(?,?,?)',Date.now(),u,detail)});
/* ---- দুই ধাপে লগইন (TOTP, RFC 6238) ---- */
const B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32=buf=>{let bits=0,v=0,o='';for(const x of buf){v=(v<<8)|x;bits+=8;while(bits>=5){bits-=5;o+=B32[(v>>bits)&31]}v&=(1<<bits)-1}if(bits)o+=B32[(v<<(5-bits))&31];return o};
const unb32=t=>{let bits=0,v=0;const o=[];for(const ch of t){v=(v<<5)|B32.indexOf(ch);bits+=5;if(bits>=8){bits-=8;o.push((v>>bits)&255);v&=(1<<bits)-1}}return Buffer.from(o)};
function totpAt(secret,step){const m=Buffer.alloc(8);m.writeBigUInt64BE(BigInt(step));const h=crypto.createHmac('sha1',unb32(secret)).update(m).digest(),i=h[h.length-1]&15;return String((h.readUInt32BE(i)&0x7fffffff)%1e6).padStart(6,'0')}
/* একই কোড দুবার চলে না */
function useCode(a,code){code=String(code||'').replace(/\s/g,'').toLowerCase();const now=Math.floor(Date.now()/3e4);
  if(/^\d{6}$/.test(code)){const sec=unseal(a.totp);for(const step of [now,now-1,now+1])if(step>a.totp_last&&totpAt(sec,step)===code){run('UPDATE users SET totp_last=? WHERE u=?',step,a.u);return true}return false}
  const list=JSON.parse(a.backup||'[]'),h=sha(a.u+':'+code),i=list.indexOf(h);if(i<0)return false;list.splice(i,1);run('UPDATE users SET backup=? WHERE u=?',JSON.stringify(list),a.u);return true}
if(process.env.RESET_OWNER_2FA==='1'){run("UPDATE users SET totp=NULL, totp_on=0, backup=NULL WHERE role='owner'");console.log('ওনারের দুই ধাপে লগইন বন্ধ করা হয়েছে। RESET_OWNER_2FA সরিয়ে ফেলুন।')}

const hits=new Map();
function limited(key,max,ms){const now=Date.now(),a=(hits.get(key)||[]).filter(t=>now-t<ms);a.push(now);hits.set(key,a);return a.length>max}
setInterval(()=>{hits.clear();run('DELETE FROM sessions WHERE exp<?',Date.now())},36e5).unref();

const routes=[];
/* who: null = সবাই, 'in' = লগইন লাগবে, সংখ্যা = স্টাফ স্তর, 'agent' */
const on=(method,p,who,fn)=>routes.push({method,re:new RegExp('^/api/'+p+'$'),who,fn});
const favsOf=u=>q('SELECT id,kind,bill,val,label FROM favs WHERE u=? ORDER BY id',u);
const profile=a=>a&&{area:a.area||'',favs:favsOf(a.u),mustpw:a.mustpw,uid:a.uid,perms:permsOf(a),u:a.u,role:a.role,name:a.name,balance:a.balance,cwallet:a.cwallet,hasPin:!!a.pin,logo:a.logo,status:a.status,comm:a.role==='shop'?commOf(a).c:a.role==='agent'?(a.rate??Number(settings().agentRate)):0};

const catalog=()=>{const services=q('SELECT s.id,s.cat,s.name,s.descr,s.price,s.minamt,s.maxamt,s.fee,s.field,s.comm,s.img FROM services s JOIN categories c ON c.id=s.cat WHERE s.active=1 AND c.active=1 ORDER BY s.name');
  return {services,cats:q('SELECT id,name,note FROM categories WHERE active=1 ORDER BY id').filter(c=>services.some(s=>s.cat===c.id))}};
const strip=({code,buycost,hidden,...p})=>p;
const audience=me=>!me?'guest':LVL[me.role]>=1?'staff':me.role;
const adsFor=me=>q("SELECT id,company,title,descr,url,img FROM ads WHERE active=1 AND (start='' OR start<=?) AND (ends='' OR ends>=?) AND (target='all' OR target=?) ORDER BY sort,id DESC LIMIT 20",today(),today(),audience(me));
on('GET','public',null,({me,query})=>{const dist=LVL[me?.role]>=1?null:district(query.get('district'));return {...catalog(),ads:adsFor(me),districts:DISTRICTS,settings:publicSettings(),divisions:DIVISIONS,packs:dist===null?priced(dist):priced(dist).map(strip),
  areaPacks:q("SELECT DISTINCT district FROM packs WHERE district<>'' AND hidden=0").flatMap(r=>priced(DIVISIONS[r.district]?DIVISIONS[r.district][0]:r.district).filter(p=>p.district===r.district).map(strip)),
  offers:offers().filter(o=>o.live&&(dist===null||inArea(o.district,dist))),banners:q('SELECT * FROM banners WHERE active=1 AND (until=0 OR until>?) ORDER BY id DESC',LVL[me?.role]>=1?0:Date.now()),allBanners:LVL[me?.role]>=1?q('SELECT * FROM banners ORDER BY id DESC'):[],me:profile(me)||null}});

/* ---- অ্যাকাউন্ট ---- */
/* চালু থাকলে প্রথম লগইনের ডিভাইসেই অ্যাকাউন্ট বাঁধা থাকে। ওনার এর বাইরে, যাতে নিজে আটকে না যান */
function checkDevice(a,id){if(settings().deviceLock!=='1'||a.role==='owner')return;const d=String(id||'');need(/^[a-f0-9]{32}$/.test(d),'এই ডিভাইস চেনা যায়নি। পাতাটা নতুন করে খুলুন।',403);
  if(!a.device)run('UPDATE users SET device=? WHERE u=?',sha(d),a.u);else need(a.device===sha(d),'এই অ্যাকাউন্ট অন্য ডিভাইসে বাঁধা। নতুন ফোনে ঢুকতে সাপোর্টে জানান।',403)}
function startSession(u,res,secure,remember){const t=crypto.randomBytes(32).toString('base64url');run('INSERT INTO sessions(t,u,exp,seen) VALUES(?,?,?,?)',sha(t),u,Date.now()+(remember?30:1)*864e5,Date.now());
  res.setHeader('Set-Cookie',`sid=${t}; HttpOnly; SameSite=Strict; Path=/${remember?'; Max-Age=2592000':''}${secure?'; Secure':''}`)}
on('POST','register',null,({body,ip,res,secure})=>{
  need(!limited('r'+ip,5,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);const u=phone(body.u);need(!user(u),'এই নম্বরে আগেই অ্যাকাউন্ট আছে।');
  const ref=body.ref?phone(body.ref):null;if(ref)need(ref!==u&&user(ref)?.role==='customer','রেফারেল নম্বরটা ঠিক নেই।');
  let shop=null;if(body.shop){const a=one("SELECT u FROM users WHERE role='shop' AND status='ok' AND uid=?",int(body.shop,500,1e9,'দোকানের আইডি ঠিক নেই।'));need(a,'এই আইডির কোনো দোকান নেই।');shop=a.u}
  run("INSERT INTO users(u,hash,role,name,ref,parent,creator,at) VALUES(?,?,'customer',?,?,?,?,?)",u,hashPw(password(body.pw,6)),str(body.name,60,'নাম দিন।'),ref,shop,u,Date.now());
  setUid(u,'customer');checkDevice(user(u),body.device);startSession(u,res,secure,true);return {};
});
function newShop(body,parent,creator){
  const u=phone(body.u);need(!user(u),'এই নম্বরে আগেই অ্যাকাউন্ট আছে।');const d=body.docs||{};
  need(['trade','shop','front','back','self'].every(k=>d[k]),'ট্রেড লাইসেন্স, দোকান, আইডি কার্ডের দুই পাশ আর নিজের ছবি দিন।');
  const docs=Object.fromEntries(['trade','shop','front','back','self'].map(k=>[k,saveImg(d[k],true)]));docs.owner=str(body.owner,60,'আপনার নাম দিন।');
  run("INSERT INTO users(u,hash,role,name,status,parent,logo,docs,creator,at) VALUES(?,?,'shop',?,'wait',?,?,?,?,?)",u,hashPw(password(body.pw,8)),str(body.name,60,'দোকানের নাম দিন।'),parent,saveImg(body.logo),JSON.stringify(docs),creator||u,Date.now());
  setUid(u,'shop');return {};
}
on('POST','apply',null,({body,ip})=>{need(!limited('a'+ip,3,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);return newShop(body,null)});
on('POST','login',null,({body,ip,res,secure,ua})=>{
  const u=String(body.u||'').toLowerCase(),pw=String(body.pw||'');
  need(!limited('l'+ip,30,9e5)&&!limited('l'+ip+u,6,9e5),'অনেকবার ভুল হয়েছে। ১৫ মিনিট পরে চেষ্টা করুন।',429);
  const a=user(u),device=String(ua||'').slice(0,150),note=ok=>deferred.push(()=>run('INSERT INTO login_log(at,u,ok,ip,device) VALUES(?,?,?,?,?)',Date.now(),a.u,ok,ip,device));
  if(!(a&&pw.length<=200&&checkPw(pw,a.hash))){if(a){note(0);if(one('SELECT COUNT(*) n FROM login_log WHERE u=? AND ok=0 AND at>?',a.u,Date.now()-9e5).n>=4)alert_(a.u,'১৫ মিনিটে বারবার ভুল পাসওয়ার্ড')}need(false,'ইউজারনেম বা পাসওয়ার্ড ভুল।',401)}
  need(!a.locked,'এই অ্যাকাউন্ট লক করা আছে।',403);
  need(a.status==='ok',a.status==='wait'?'আপনার আবেদন এখনো অনুমোদন হয়নি।':'আপনার আবেদন বাতিল হয়েছে।',403);
  if(a.totp_on){if(!body.code)return {need2fa:true};if(!useCode(a,body.code)){note(0);alert_(a.u,'দুই ধাপের ভুল কোড');need(false,'৬ সংখ্যার কোড ভুল বা পুরনো।',401)}}
  if(LVL[a.role]&&one('SELECT 1 FROM login_log WHERE u=? AND ok=1',a.u)&&!one('SELECT 1 FROM login_log WHERE u=? AND ok=1 AND ip=?',a.u,ip))alert_(a.u,'স্টাফ অ্যাকাউন্টে নতুন জায়গা থেকে লগইন: '+ip);
  checkDevice(a,body.device);
  note(1);startSession(u,res,secure,!!body.remember);return {};
});
on('POST','logout','in',({sid,res})=>{run('DELETE FROM sessions WHERE t=?',sha(sid));res.setHeader('Set-Cookie','sid=; Path=/; Max-Age=0');return {}});
on('POST','password','in',({body,me})=>{need(checkPw(String(body.old||''),me.hash),'পুরনো পাসওয়ার্ড ভুল।');run('UPDATE users SET hash=?, mustpw=0 WHERE u=?',hashPw(password(body.pw,LVL[me.role]?10:me.role==='customer'?6:8)),me.u);run('DELETE FROM sessions WHERE u=?',me.u);return {}});

/* ---- লেনদেনের PIN ---- */
const pinFails=new Map();
function checkPin(me,pin){need(!(me.hold_until>Date.now()),'পাসওয়ার্ড রিসেট হয়েছে, তাই ২৪ ঘণ্টা ব্যালেন্স খরচ বন্ধ। জরুরি হলে সাপোর্টে জানান।',403);need(me.pin,'আগে লেনদেনের PIN সেট করুন।',403);const now=Date.now(),f=(pinFails.get(me.u)||[]).filter(t=>now-t<9e5);
  need(f.length<5,'অনেকবার ভুল PIN। ১৫ মিনিট পরে চেষ্টা করুন।',429);
  if(!(typeof pin==='string'&&/^\d{4,6}$/.test(pin)&&checkPw(pin,me.pin))){f.push(now);pinFails.set(me.u,f);if(f.length>=5)alert_(me.u,'বারবার ভুল PIN, ১৫ মিনিট বন্ধ');need(false,'PIN ভুল।',403)}pinFails.delete(me.u)}
on('POST','pin','in',({body,me})=>{need(!LVL[me.role],'স্টাফ অ্যাকাউন্টে PIN লাগে না।');need(!limited('pw'+me.u,6,9e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);need(checkPw(String(body.pw||''),me.hash),'পাসওয়ার্ড ভুল।',403);
  need(!me.mustpw,'আগে নিজের পাসওয়ার্ড বদলান।',403);const pin=String(body.pin||'');need(/^\d{4,6}$/.test(pin),'PIN ৪ থেকে ৬ সংখ্যার দিন।');need(!/^(\d)\1+$/.test(pin)&&!['1234','12345','123456'].includes(pin),'সহজ PIN দেবেন না।');
  run('UPDATE users SET pin=? WHERE u=?',hashPw(pin),me.u);pinFails.delete(me.u);return {}});
on('POST','wallet/move','in',({body,me})=>{need(!LVL[me.role],'ভুল অনুরোধ।');checkPin(me,body.pin);const amt=int(body.amt,1,1000000,'টাকার অঙ্ক দিন।');
  earn(me.u,-amt,'মেইন ব্যালেন্সে নেওয়া',me.u,'transfer');money(me.u,amt,'কমিশন ওয়ালেট থেকে',me.u,'transfer');return {}});

/* ---- পাসওয়ার্ড রিকভারি: স্টাফ ফোনে যাচাই করে নতুন পাসওয়ার্ড দেয় ---- */
on('POST','favs','in',({body,me})=>{need(me.role==='customer'||me.role==='shop','ভুল অনুরোধ।');const kind=body.kind==='bill'?'bill':'num',label=String(body.label||'').trim().slice(0,30);let bill='',val;
  if(kind==='num')val=phone(body.val);else{bill=String(body.bill);need(Object.hasOwn(BILLS,bill),'বিলের ধরন বেছে নিন।');val=String(body.val||'').trim();need(/^[A-Za-z0-9\/-]{4,40}$/.test(val),'গ্রাহক নম্বর ঠিক নেই।')}
  if(!one('SELECT 1 FROM favs WHERE u=? AND kind=? AND bill=? AND val=?',me.u,kind,bill,val)){const max=kind==='num'?5:10;need(one('SELECT COUNT(*) n FROM favs WHERE u=? AND kind=?',me.u,kind).n<max,`সবচেয়ে বেশি ${max}টা প্রিয় রাখা যায়। একটা সরান।`);run('INSERT INTO favs(u,kind,bill,val,label) VALUES(?,?,?,?,?)',me.u,kind,bill,val,label)}
  return {favs:favsOf(me.u)}});
on('DELETE','favs/(\\d+)','in',({me,m})=>{run('DELETE FROM favs WHERE id=? AND u=?',+m[1],me.u);return {favs:favsOf(me.u)}});
on('POST','me/area','in',({body,me})=>{run('UPDATE users SET area=? WHERE u=?',district(body.area),me.u);return {}});
/* দোকানের লাভ: গ্রাহকের কাছ থেকে পুরো দাম নেওয়া হয়েছে ধরে */
const dayFrom=d=>Date.parse(d+'T00:00:00+06:00');
on('GET','shop/earnings','in',({me})=>{onlyShop(me);const d=today(),sum=from=>{const r=one("SELECT COUNT(*) n, COALESCE(SUM(amt),0) sales, COALESCE(SUM(paid),0) cost, COALESCE(SUM(cashback),0) cashback FROM orders WHERE buyer=? AND status='done' AND at>=?",me.u,from);return {...r,profit:r.sales-r.cost+r.cashback}};
  return {today:sum(dayFrom(d)),month:sum(dayFrom(d.slice(0,8)+'01')),all:sum(0)}});
/* দিনের ক্লোজিং: একবার বন্ধ হলে আর বদলায় না */
function daySum(day){const from=dayFrom(day),to=from+864e5;
  const o=one("SELECT COUNT(*) n, COALESCE(SUM(COALESCE(NULLIF(paid,0),amt)),0) sales FROM orders WHERE status='done' AND at>=? AND at<?",from,to);
  const g=Object.fromEntries(q('SELECT g.account a, SUM(g.amt) s FROM gl g JOIN gl_tx x ON x.id=g.tx WHERE x.at>=? AND x.at<? GROUP BY g.account',from,to).map(r=>[r.a,r.s])),v=a=>g[a]||0;
  const owed=-one("SELECT COALESCE(SUM(amt),0) s FROM gl WHERE account LIKE 'wallet:%' OR account LIKE 'cwallet:%'").s;
  return {orders:o.n,sales:o.sales,cash:v('cash'),cost:v('cost'),commission:v('commission')+v('referral'),expense:v('expense'),
    pendingOrders:one("SELECT COUNT(*) n FROM orders WHERE status IN ('wait','ok') AND at<?",to).n,pendingTopups:one("SELECT COUNT(*) n FROM topups WHERE status='wait' AND at<?",to).n,
    owed,balanced:one('SELECT COALESCE(SUM(amt),0) s FROM gl').s===0&&owed===one('SELECT COALESCE(SUM(balance+cwallet),0) s FROM users').s}}
const closer=me=>need(LVL[me.role]>=3,'দিন ক্লোজ করতে পারেন শুধু অ্যাডমিন বা তার ওপরের পদ।',403);
const closeDay=d=>{const day=/^\d{4}-\d\d-\d\d$/.test(d||'')&&!isNaN(dayFrom(d))?d:today();need(day<=today(),'সামনের দিন ক্লোজ করা যায় না।');return day};
on('GET','close','reports',({me,query})=>{closer(me);const day=closeDay(query.get('day'));return {day,now:daySum(day),past:q('SELECT day,at,by,data FROM closes ORDER BY day DESC LIMIT 31').map(c=>({...c,data:JSON.parse(c.data)}))}});
on('POST','close','reports',({body,me})=>{closer(me);const day=closeDay(body.day);need(!one('SELECT 1 FROM closes WHERE day=?',day),'এই দিন আগেই ক্লোজ হয়েছে।',409);
  const d=daySum(day);d.counted=body.counted===''||body.counted==null?null:int(body.counted,-100000000,100000000,'গোনা টাকার অঙ্ক ঠিক নেই।');d.note=String(body.note||'').trim().slice(0,200);
  need(d.counted===null||d.counted===d.cash||d.note,'টাকা মিলছে না। কারণ লিখুন।');
  run('INSERT INTO closes VALUES(?,?,?,?)',day,Date.now(),me.u,JSON.stringify(d));audit(me.u,'দিন ক্লোজ করেছেন: '+day);return {}});
on('POST','recover',null,({body,ip})=>{need(!limited('p'+ip,3,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);const u=phone(body.u),a=user(u);
  if(a&&!LVL[a.role]&&!one('SELECT 1 FROM recover WHERE u=? AND done=0',u))run('INSERT INTO recover(u,at) VALUES(?,?)',u,Date.now());return {}});

/* ---- অর্ডার ---- */
const BILLS={electric:'বিদ্যুৎ বিল',gas:'গ্যাস বিল',water:'পানি বিল',dish:'ইন্টারনেট ও টিভি বিল',phone:'টেলিফোন বিল',other:'অন্যান্য বিল'};
on('POST','orders',null,({body,ip,me})=>{
  need(me,'কিনতে হলে আগে লগইন করুন বা অ্যাকাউন্ট খুলুন।',401);need(me.role==='customer'||me.role==='shop','এই অ্যাকাউন্ট দিয়ে কেনা যায় না।',403);
  need(!limited('o'+(me?.u||ip),me?.role==='shop'?300:20,36e5),'অনেকবার অর্ডার হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।',429);
  let num,op='',label,amt,days=0,code='',buy=0,svc=null,val=0,kind=body.kind;const dist=district(body.district);
  if(kind==='pack'){num=phone(body.num);const p=priced(dist).find(p=>p.id===Number(body.pack));need(p,'এই প্যাকেজ আর নেই বা আপনার বেছে নেওয়া জেলার জন্য না।',404);({op,cost:amt,days,code}=p);buy=p.buycost||amt;label=p.name}
  else if(kind==='recharge'){num=phone(body.num);op=body.op;need(OPS.includes(op),'অপারেটর বেছে নিন।');amt=int(body.amt,20,5000,'রিচার্জ ২০ থেকে ৫০০০ টাকার মধ্যে দিন।');need(body.loanok===true,'লোনের সতর্কবার্তায় টিক দিন।');label=body.postpaid?'পোস্টপেইড রিচার্জ':'ব্যালেন্স রিচার্জ'}
  else if(kind==='bill'){need(settings().bills==='1','বিল সেবা এখন বন্ধ।');need(Object.hasOwn(BILLS,body.bill),'বিলের ধরন বেছে নিন।');num=str(body.num,40,'মিটার বা গ্রাহক নম্বর দিন।');need(/^[A-Za-z0-9\/-]{4,40}$/.test(num),'গ্রাহক নম্বরে ইংরেজি অক্ষর ও সংখ্যা দিন (কমপক্ষে ৪টা)।');amt=int(body.amt,20,50000,'টাকার অঙ্ক দিন।');label=BILLS[body.bill]}
  else if(kind==='service'){svc=one('SELECT s.* FROM services s JOIN categories c ON c.id=s.cat WHERE s.id=? AND s.active=1 AND c.active=1',Number(body.service)||0);need(svc,'এই সার্ভিস এখন বন্ধ।',404);
    num=str(body.num,100,svc.field+' দিন।');val=svc.price||int(body.amt,svc.minamt,svc.maxamt,`টাকা ${svc.minamt} থেকে ${svc.maxamt} এর মধ্যে দিন।`);amt=val+svc.fee;label=svc.name;buy=svc.price?(svc.buycost||svc.price):val}
  else need(false,'ভুল অনুরোধ।');
  /* পর্দায় যে দাম দেখেছেন তার সাথে না মিললে টাকা কাটা হয় না */
  need(body.price===undefined||Number(body.price)===amt,'দাম বদলে গেছে বা অফার শেষ হয়েছে। নতুন দাম দেখে আবার কিনুন।',409);
  const wallet=!!body.wallet;need(!wallet||!me.mustpw,'ব্যালেন্স ব্যবহারের আগে প্রোফাইল থেকে নিজের পাসওয়ার্ড বদলান।',403);need(!wallet||me,'ব্যালেন্স দিয়ে কিনতে লগইন করুন।',401);need(me?.role!=='shop'||wallet,'দোকানের অর্ডার ব্যালেন্স থেকে হবে।');
  let paid=0,agent=null,cut=0;
  if(wallet)checkPin(me,body.pin);
  if(wallet){paid=amt;if(me.role==='shop'&&kind==='pack'){const k=commOf(me);paid=Math.round(amt*(100-k.c)/100);if(k.agent){agent=k.agent.u;cut=Math.max(0,Math.round(amt*(k.arate-k.c)/100))}}
    if(me.role==='shop'&&svc){paid=amt-Math.round(val*svc.comm/100);const p=me.parent&&user(me.parent);if(p&&svc.acomm){agent=p.u;cut=Math.round(val*svc.acomm/100)}}}
  const token=crypto.randomBytes(18).toString('base64url');
  if(one('SELECT COUNT(*) n FROM orders WHERE buyer=? AND at>?',me.u,Date.now()-6e5).n>=(me.role==='shop'?50:8))alert_(me.u,'১০ মিনিটে অস্বাভাবিক বেশি অর্ডার');
  const id=Number(run('INSERT INTO orders(token,buyer,num,kind,op,label,amt,paid,agent,cut,days,remind,status,at,paid_at,district,code,cost) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',token,me?.u??null,num,kind,op,label,amt,paid,agent,cut,days,body.remind?1:0,wallet?'ok':'wait',Date.now(),wallet?Date.now():null,dist,code,kind==='pack'||kind==='service'?buy:kind==='recharge'?Math.round(amt*Number(settings().rechargeCost)/100):amt).lastInsertRowid);
  if(svc)run('UPDATE orders SET service=?, val=? WHERE id=?',svc.id,val,id);
  if(kind==='pack')run('UPDATE orders SET cashback=? WHERE id=?',one('SELECT cashback FROM packs WHERE id=?',+body.pack).cashback,id);
  if(kind==='recharge'&&body.postpaid)run('UPDATE orders SET postpaid=1 WHERE id=?',id);
  run('UPDATE orders SET area=? WHERE id=?',dist||me.area||'',id);
  if(wallet){money(me.u,-paid,`অর্ডার #${id}: ${label}`,me.u,'sales');telegram({id,num,label,amt,district:dist});autoSend(id)}
  else telegram({id,num,label,amt,district:dist,unpaid:true});
  return {token,id};
});
const pubOrder='id,num,label,amt,paid,status,at,kind,op,days,district,cashback';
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
  return {tickets:rows.map(t=>({...t,msgs:q('SELECT at,by,staff,text,file,ftype FROM ticket_msgs WHERE tid=? ORDER BY id',t.id).map(m=>staff?m:{at:m.at,staff:m.staff,text:m.text,file:m.file,ftype:m.ftype})}))}});
function saveAttach(data,me,tid){
  const m=/^data:(image\/jpeg|image\/png|video\/mp4);base64,([A-Za-z0-9+/=]+)$/.exec(String(data));need(m,'শুধু JPG, PNG ছবি বা MP4 ভিডিও দেওয়া যায়।');
  const b=Buffer.from(m[2],'base64'),t=m[1];need(b.length<=(t==='video/mp4'?8e6:900000),t==='video/mp4'?'ভিডিও ৮ এমবির মধ্যে দিন।':'ছবিটা অনেক বড়।');
  need(t==='video/mp4'?b.subarray(4,8).toString()==='ftyp':t==='image/png'?b.subarray(0,4).toString('hex')==='89504e47':b[0]===0xff&&b[1]===0xd8,'ফাইলটা ঠিক নেই।');
  need(!limited('up'+me.u,isMember(me)?10:100,864e5),'আজ আর ফাইল পাঠানো যাবে না।',429);
  return [Number(run('INSERT INTO files(mime,data,private,ticket) VALUES(?,?,1,?)',t,b,tid).lastInsertRowid),t]}
const addMsg=(tid,me,text,data)=>{const [file,ftype]=data?saveAttach(data,me,tid):[null,null];run('INSERT INTO ticket_msgs(tid,at,by,staff,text,file,ftype) VALUES(?,?,?,?,?,?,?)',tid,Date.now(),me.u,isMember(me)?0:1,text,file,ftype)};
on('POST','tickets','in',({body,me})=>{need(isMember(me),'এই অ্যাকাউন্ট দিয়ে টিকিট খোলা যায় না।',403);need(!limited('tk'+me.u,5,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);
  const subject=str(body.subject,80,'বিষয় লিখুন।'),text=body.file?String(body.text||'').trim().slice(0,1000):str(body.text,1000,'সমস্যাটা লিখুন।');
  const ord=body.ord?int(body.ord,1,1e12,'অর্ডার নম্বর ঠিক নেই।'):null;need(!ord||one('SELECT 1 FROM orders WHERE id=? AND buyer=?',ord,me.u),'এই নম্বরের অর্ডার আপনার না।');
  const id=Number(run("INSERT INTO tickets(u,subject,ord,status,at,updated) VALUES(?,?,?,'open',?,?)",me.u,subject,ord,Date.now(),Date.now()).lastInsertRowid);addMsg(id,me,text,body.file);return {id}});
on('POST','tickets/(\\d+)','in',({body,me,m})=>{const staff=!isMember(me);if(staff)allow(me,'support');
  const t=one('SELECT * FROM tickets WHERE id=?',+m[1]);need(t&&(staff||t.u===me.u),'টিকিট পাওয়া যায়নি।',404);
  const text=String(body.text||'').trim();need(text.length<=1000,'লেখা ১০০০ অক্ষরের মধ্যে রাখুন।');need(text||body.close||body.file,'কিছু লিখুন।');need(!limited('tm'+me.u,staff?300:30,36e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);
  if(text||body.file){addMsg(t.id,me,text,body.file);if(staff)notify(t.u,'সাপোর্ট উত্তর দিয়েছে',`টিকিট #${t.id}: ${t.subject}`)}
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
  need(PAYS.includes(body.method)&&settings()[body.method],'এই মাধ্যমটা এখন চালু নেই।');const amt=int(body.amt,20,50000,'২০ থেকে ৫০০০০ টাকার মধ্যে দিন।'),trx=str(body.trx,30,'ট্রানজেকশন আইডি দিন।').toUpperCase();const shot=body.shot?saveImg(body.shot,true):null;
  need(/^[A-Z0-9]{6,30}$/.test(trx),'ট্রানজেকশন আইডি ঠিক নেই।');need(!one("SELECT 1 FROM topups WHERE method=? AND trx=? AND status<>'bad'",body.method,trx),'এই ট্রানজেকশন আইডি আগেই জমা হয়েছে।');
  run("INSERT INTO topups(u,amt,method,trx,status,at,shot) VALUES(?,?,?,?,'wait',?,?)",me.u,amt,body.method,trx,Date.now(),shot??null);return {}});
/* সাব অ্যাডমিন দিনে একটা সীমার বেশি টাকা দিতে বা অনুমোদন করতে পারে না */
function spend(me,amt){if(me.role!=='sub')return;const max=Number(settings().subLimit),used=one('SELECT COALESCE(SUM(amt),0) s FROM staff_funds WHERE by=? AND day=?',me.u,today()).s;
  need(used+amt<=max,`আপনার আজকের সীমা ${max} টাকা, বাকি আছে ${Math.max(0,max-used)} টাকা।`,403);run('INSERT INTO staff_funds(by,day,amt) VALUES(?,?,?)',me.u,today(),amt)}
/* ---- দুজনের অনুমোদন ---- */
function applyReset(u,hash){run('UPDATE users SET device=NULL, hash=?, mustpw=1, hold_until=?, pin=NULL, totp=NULL, totp_on=0, backup=NULL WHERE u=?',hash,Date.now()+864e5,u);run('DELETE FROM sessions WHERE u=?',u);run('UPDATE recover SET done=1 WHERE u=?',u);
  const a=user(u);if(!LVL[a.role]){notify(u,'পাসওয়ার্ড বদলানো হয়েছে','স্টাফ আপনার পাসওয়ার্ড রিসেট করেছেন। ২৪ ঘণ্টা ব্যালেন্স খরচ বন্ধ থাকবে। আপনি না চাইলে এখনই সাপোর্টে জানান।');if(a.balance+a.cwallet>0)alert_(u,'ব্যালেন্স থাকা অ্যাকাউন্টের পাসওয়ার্ড রিসেট হয়েছে')}}
const bigLimit=()=>Number(settings().approveOver)||0;
const approvers=except=>q("SELECT * FROM users WHERE locked=0 AND role IN ('owner','super','admin') AND u<>?",except).filter(a=>has(a,'funds'));
function hold(me,kind,target,amt,data){need(!one("SELECT 1 FROM approvals WHERE kind=? AND target=? AND status='wait'",kind,target),'এটার অনুমোদন আগে থেকেই অপেক্ষায় আছে।',409);
  run("INSERT INTO approvals(at,by,kind,target,amt,data,status) VALUES(?,?,?,?,?,?,'wait')",Date.now(),me.u,kind,target,amt,JSON.stringify(data));
  alert_(me.u,`বড় লেনদেনের অনুমোদন চাওয়া হয়েছে: ${amt} টাকা`);audit(me.u,`অনুমোদন চেয়েছেন: ${amt} টাকা (${target})`);return {held:true}}
function giveMoney(by,u,amt,cash){spend(by,amt);money(u,amt,(amt>0?'ব্যালেন্স দেওয়া হয়েছে':'ব্যালেন্স সংশোধন')+(cash?' (টাকা পেয়েছি)':' (টাকা ছাড়া)'),by.u,cash?'cash':'issued');notify(u,amt>0?'ব্যালেন্স পেয়েছেন':'ব্যালেন্স সংশোধন',`${amt} টাকা`)}
function finishTopup(t,status,by){run('UPDATE topups SET status=?,by=? WHERE id=?',status,by.u,t.id);
  if(status==='ok'){spend(by,t.amt);money(t.u,t.amt,`ব্যালেন্স যোগ (${t.method} ${t.trx})`,by.u,'cash')}
  notify(t.u,status==='ok'?'ব্যালেন্স যোগ হয়েছে':'ব্যালেন্স অনুরোধ বাতিল',`${t.amt} টাকা, ট্রানজেকশন ${t.trx}`);audit(by.u,`টপ-আপ #${t.id}: ${status}`)}
on('POST','topups/(\\d+)','funds',({body,me,m})=>{const t=one('SELECT * FROM topups WHERE id=?',+m[1]);need(t&&t.status==='wait','এটা আগেই শেষ হয়েছে।',409);need(['ok','bad'].includes(body.status),'ভুল অনুরোধ।');
  if(body.status==='ok'&&bigLimit()&&t.amt>bigLimit())return hold(me,'topup',String(t.id),t.amt,{});
  if(body.status==='bad')run("UPDATE approvals SET status='bad',decided_by=?,decided_at=? WHERE kind='topup' AND target=? AND status='wait'",me.u,Date.now(),String(t.id));
  finishTopup(t,body.status,me);return {}});
on('POST','approvals/(\\d+)','funds',({body,me,m})=>{const r=one('SELECT * FROM approvals WHERE id=?',+m[1]);need(r&&r.status==='wait','এটা আগেই শেষ হয়েছে।',409);need(['ok','bad'].includes(body.status),'ভুল অনুরোধ।');
  if(!(r.by===me.u&&body.status==='bad')){need(r.by!==me.u,'নিজের অনুরোধ নিজে অনুমোদন করা যায় না।',403);need(LVL[me.role]>=3,'অনুমোদন দিতে পারেন শুধু অ্যাডমিন বা তার ওপরের পদ।',403)}
  if(body.status==='ok'){const by=user(r.by);need(by&&!by.locked&&has(by,r.kind==='reset'?'users':'funds'),'অনুরোধকারীর আর এই ক্ষমতা নেই।',409);
    if(r.kind==='topup'){const t=one('SELECT * FROM topups WHERE id=?',+r.target);need(t&&t.status==='wait','টাকা জমার অনুরোধটা আর অপেক্ষায় নেই।',409);finishTopup(t,'ok',by)}
    else{need(live_(r.target),'অ্যাকাউন্টটা আর চালু নেই।',409);if(r.kind==='reset'){applyReset(r.target,JSON.parse(r.data).hash);sms(r.target,`পাসওয়ার্ড বদলানো হয়েছে। নতুনটা জানতে সাপোর্টে যোগাযোগ করুন। - ${settings().company}`,me.u)}else giveMoney(by,r.target,r.amt,!!JSON.parse(r.data).cash)}}
  run('UPDATE approvals SET status=?,decided_by=?,decided_at=? WHERE id=?',body.status,me.u,Date.now(),r.id);audit(me.u,`অনুমোদন #${r.id}: ${body.status} (${r.amt} টাকা, চেয়েছেন ${r.by})`);return {}});

/* ---- স্টাফ ---- */
on('GET','admin','staff',({me})=>{const can=p=>has(me,p),wallet=['agent','shop','customer'];
  const all=(can('users')||can('funds'))?q("SELECT uid,u,role,name,locked,status,balance,parent,creator,rate,logo,docs,perms,at,hold_until,device IS NOT NULL AS bound FROM users WHERE status<>'closed' ORDER BY at DESC"):[];
  const own=me.role==='owner';
  return {offers:offers(),
  cats:can('packs')?q('SELECT * FROM categories ORDER BY id'):[],
  services:can('packs')?q('SELECT * FROM services ORDER BY cat,name'):[],
  approvals:can('funds')?q("SELECT id,at,by,kind,target,amt,status,decided_by,decided_at FROM approvals ORDER BY status<>'wait', id DESC LIMIT 50"):[],
  alerts:LVL[me.role]>=3?q('SELECT * FROM alerts ORDER BY seen, id DESC LIMIT 50'):[],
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
    agents:one("SELECT COUNT(*) n FROM users WHERE role='agent' AND status<>'closed'").n,shops:one("SELECT COUNT(*) n FROM users WHERE role='shop' AND status='ok'").n,customers:one("SELECT COUNT(*) n FROM users WHERE role='customer' AND status<>'closed'").n,
    today:one("SELECT COUNT(*) n, COALESCE(SUM(amt),0) s FROM orders WHERE status<>'bad' AND date(at/1000+21600,'unixepoch')=?",today()),
    liability:one('SELECT COALESCE(SUM(balance+cwallet),0) s FROM users').s}:null,
  netlog:can('users')?q('SELECT * FROM net_log ORDER BY id DESC LIMIT 100'):[],
  secret:own?Object.fromEntries(Object.entries(settings()).filter(([k])=>isSecret(k)).map(([k,v])=>k==='tgToken'||k==='arHeaders'||k==='smsKey'||k==='smsHeaders'?[k+'Set',!!v]:[k,v])):null}});
on('POST','search','support',({body})=>{const t=str(String(body.q??''),20,'আইডি বা মোবাইল নম্বর দিন।');
  const found=q("SELECT uid,u,role,name,status,locked FROM users WHERE role IN ('agent','shop','customer') AND (u=? OR CAST(uid AS TEXT)=?)",t,t);
  return {found:found.map(a=>({...a,orders:q('SELECT id,num,label,amt,status,at FROM orders WHERE buyer=? ORDER BY id DESC LIMIT 10',a.u)}))}});
/* শেষ হওয়ার সময়: তারিখ-সময় বদলালে সেটা, নইলে ঘণ্টা, নইলে আগেরটা */
function endTime(at,hours,old){if(at&&at!==Math.floor((old?.until||0)/6e4)*6e4){need(at>Date.now(),'শেষ সময় এখনকার পরে দিন।');return at}return hours>0?Date.now()+hours*36e5:old?.until||0}
on('POST','packs','packs',({body,me})=>{
  need(OPS.includes(body.op),'অপারেটর ভুল।');need(TYPES.includes(body.type),'ধরন ভুল।');
  const price=int(body.price,1,100000,'আসল দাম দিন।'),offer=int(body.offer||0,0,100000,'ছাড়ের দাম ভুল।');need(!offer||offer<price,'ছাড়ের দাম আসল দামের চেয়ে কম হতে হবে।');
  const hours=Number(body.hours)||0,endAt=Number(body.untilAt)||0,old=body.id?one('SELECT * FROM packs WHERE id=?',+body.id):null;
  const d=[body.op,body.type,str(body.name,80,'নাম দিন।'),Math.min(10000,Math.max(0,Number(body.gb)||0)),int(body.min||0,0,100000,'মিনিট ভুল।'),int(body.days,1,3650,'মেয়াদ দিন।'),price,offer,
    body.noend?0:endTime(endAt,hours,old),ANIMS.includes(body.anim)?body.anim:'',saveImg(body.img)??old?.img??null,area(body.district),String(body.code||'').trim(),int(body.buycost||0,0,100000,'কেনা দাম ভুল।')];
  const tag=['','dhamaka','cashback','special'].includes(body.tag)?body.tag:'',cashback=int(body.cashback||0,0,10000,'ক্যাশব্যাক ভুল।');need(cashback<price/2,'ক্যাশব্যাক দামের অর্ধেকের কম হতে হবে।');
  need(/^[\w.-]{0,40}$/.test(d[12]),'API কোডে শুধু ইংরেজি অক্ষর, সংখ্যা, ডট বা ড্যাশ দিন।');
  if(old)run('UPDATE packs SET op=?,type=?,name=?,gb=?,min=?,days=?,price=?,offer=?,until=?,anim=?,img=?,district=?,code=?,buycost=? WHERE id=?',...d,old.id);
  else run('INSERT INTO packs(op,type,name,gb,min,days,price,offer,until,anim,img,district,code,buycost) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',...d);
  run('UPDATE packs SET tag=?, cashback=?, hidden=? WHERE id=?',tag,cashback,body.hidden?1:0,old?old.id:one('SELECT MAX(id) i FROM packs').i);
  audit(me.u,`প্যাকেজ সেভ: ${d[2]}, ${price} টাকা`);return {}});
on('DELETE','packs/(\\d+)','packs',({me,m})=>{const id=+m[1];run('DELETE FROM packs WHERE id=?',id);
  for(const o of offers())if(o.ids.includes(id)){const ids=o.ids.filter(i=>i!==id);run('UPDATE offers SET ids=?,active=? WHERE id=?',JSON.stringify(ids),ids.length?o.active:0,o.id)}
  audit(me.u,'প্যাকেজ মুছেছেন #'+id);return {}});
on('POST','offers','offers',({body,me})=>{
  const name=str(body.name,60,'অফারের নাম দিন।'),pct=int(body.pct,1,50,'ছাড় ১ থেকে ৫০ এর মধ্যে দিন।'),op=body.op||'';need(!op||OPS.includes(op),'অপারেটর ভুল।');
  const ends=String(body.ends||''),ids=(Array.isArray(body.ids)?body.ids:[]).map(Number);need(!ends||(/^\d{4}-\d\d-\d\d$/.test(ends)&&ends>=today()),'শেষ তারিখ আজ বা পরের দিন দিন।');
  const dist=area(body.district),packs=q('SELECT id,op,district FROM packs');need(ids.every(i=>packs.some(p=>p.id===i&&(!op||p.op===op)&&(!dist||!p.district||p.district===dist||inArea(dist,p.district)||inArea(p.district,dist)))),'বেছে নেওয়া সিম বা জেলার বাইরের প্যাকেজে টিক আছে।');
  const old=body.id?one('SELECT * FROM offers WHERE id=?',+body.id):null;
  const d=[name,pct,op,ANIMS.includes(body.anim)?body.anim:'',ends,JSON.stringify(ids),body.active===false?0:1,saveImg(body.img)??old?.img??null,dist];
  if(old)run('UPDATE offers SET name=?,pct=?,op=?,anim=?,ends=?,ids=?,active=?,img=?,district=? WHERE id=?',...d,old.id);else run('INSERT INTO offers(name,pct,op,anim,ends,ids,active,img,district) VALUES(?,?,?,?,?,?,?,?,?)',...d);
  audit(me.u,`অফার সেভ: ${name}, ${pct}%`);return {}});
on('DELETE','offers/(\\d+)','offers',({me,m})=>{run('DELETE FROM offers WHERE id=?',+m[1]);audit(me.u,'অফার মুছেছেন #'+m[1]);return {}});
const BLINKS=['offers','divisional','recharge','services','best'];
const TILE_KEYS=['recharge','bill','ff','pubg','all',...OPS.map(o=>Array.isArray(o)?o[0]:o),'divisional','offers'];
on('POST','banners/(\\d+)/click',null,({m})=>{run('UPDATE banners SET clicks=clicks+1 WHERE id=?',+m[1]);return {}});
/* একটা অপারেটরের লোগো আলাদা করে সেভ বা সরানো */
on('POST','oplogo','owner',({body,me})=>{const o=String(body.op);need(OPS.includes(o),'অপারেটর ভুল।');
  const id=body.remove?'':saveImg(body.img);need(body.remove||id,'আগে ছবি বাছুন।');
  run('INSERT INTO settings VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v','logo_'+o,String(id));dropTileImg([o]);audit(me.u,'অপারেটর লোগো বদলেছেন: '+o);return {}});
/* হোম পেজের বাটনের রং, ছবি ও অ্যানিমেশন */
on('POST','tiles','owner',({body,me})=>{const key=String(body.key);need(TILE_KEYS.includes(key),'কোন বাটন বেছে নিন।');
  let all={};try{all=JSON.parse(settings().tiles||'{}')}catch{}
  if(body.reset)delete all[key];else{const t={...all[key]};
    for(const k of ['bg','lc'])if(body[k]!==undefined){need(body[k]===''||/^#[0-9a-f]{6}$/i.test(body[k]),'রঙ ভুল।');if(body[k])t[k]=body[k];else delete t[k]}
    const id=saveImg(body.img);if(id)t.img=id;if(body.noimg)delete t.img;
    t.anim=ANIMS.includes(body.anim)?body.anim:'';t.full=body.full?1:0;all[key]=t}
  run('INSERT INTO settings VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v','tiles',JSON.stringify(all));audit(me.u,'হোম বাটন বদলেছেন: '+key);return {}});
on('POST','banners','packs',({body,me})=>{const old=body.id?one('SELECT * FROM banners WHERE id=?',+body.id):null;
  need(old||one('SELECT COUNT(*) n FROM banners').n<24,'ব্যানার সর্বোচ্চ ২৪টি। নতুন দিতে আগে একটা ডিলিট করুন।');
  const img=saveImg(body.img)??old?.img??null,raw=String(body.text??old?.text??'').trim(),t=raw||!img?str(raw,100,'ব্যানারের লেখা বা ছবি দিন।'):'',anim=body.anim===undefined?old?.anim||'':ANIMS.includes(body.anim)?body.anim:'',link=String(body.link??old?.link??'').trim();
  need(!link||BLINKS.includes(link)||/^https:\/\/[^\s"'<>]{4,300}$/.test(link),'লিংক https:// দিয়ে শুরু হতে হবে।');
  const hours=Number(body.hours)||0,until=body.noend?0:endTime(Number(body.untilAt)||0,hours,old),active=body.active===undefined&&old?old.active:body.active===false?0:1;
  if(old)run('UPDATE banners SET text=?,img=?,anim=?,until=?,active=?,link=? WHERE id=?',t,img,anim,until,active,link,old.id);else run('INSERT INTO banners(text,img,anim,until,active,link) VALUES(?,?,?,?,?,?)',t,img,anim,until,active,link);audit(me.u,'ব্যানার সেভ: '+t);return {}});
on('DELETE','banners/(\\d+)','packs',({m})=>{run('DELETE FROM banners WHERE id=?',+m[1]);return {}});

const below=(me,u)=>{const a=user(u);need(a,'অ্যাকাউন্ট নেই।',404);need(a.role!=='owner'&&(LVL[a.role]<LVL[me.role]),'এই ক্ষমতা আপনার নেই।',403);need(a.status!=='closed','এই অ্যাকাউন্ট বন্ধ করা হয়েছে।',409);return a};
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
  else if(act==='reset'){const hash=hashPw(password(body.pw,LVL[a.role]?10:8));
    if(!LVL[a.role]&&me.role!=='owner'&&bigLimit()&&a.balance+a.cwallet>bigLimit())return hold(me,'reset',a.u,a.balance+a.cwallet,{hash});
    applyReset(a.u,hash);sms(a.u,`নতুন পাসওয়ার্ড: ${body.pw}\nঢুকে বদলে নিন। - ${settings().company}`,me.u)}
  else if(act==='devreset'){run('UPDATE users SET device=NULL WHERE u=?',a.u);run('DELETE FROM sessions WHERE u=?',a.u);audit(me.u,'ডিভাইস বাঁধন খুলেছেন: '+a.u)}
  else if(act==='unhold'){need(me.role==='owner','আটকানো তুলতে পারেন শুধু ওনার।',403);run('UPDATE users SET hold_until=0 WHERE u=?',a.u)}
  else if(act==='money'){need(['agent','shop','customer'].includes(a.role),'এই অ্যাকাউন্টে ব্যালেন্স রাখা হয় না।');const amt=int(body.amt,me.role==='owner'?-1000000:1,100000,'টাকার অঙ্ক ঠিক নেই।');need(amt!==0,'টাকার অঙ্ক দিন।');const cash=body.source==='cash';
    /* ভাগ করে দিয়ে সীমা এড়ানো ঠেকাতে আজকের মোট ধরা হয় */
    const today_=one('SELECT COALESCE(SUM(ABS(amt)),0) s FROM ledger WHERE u=? AND by=? AND at>=?',a.u,me.u,Date.parse(today()+'T00:00:00+06:00')).s;
    if(bigLimit()&&Math.abs(amt)+today_>bigLimit())return hold(me,'money',a.u,amt,{cash});
    giveMoney(me,a.u,amt,cash)}
  else if(act==='rate'){need(me.role==='owner','কমিশন শুধু ওনার বদলাতে পারেন।',403);need(['agent','shop'].includes(a.role),'ভুল অনুরোধ।');const r=Number(body.rate);need(r>=0&&r<=20,'কমিশন ০ থেকে ২০% এর মধ্যে দিন।');run('UPDATE users SET rate=? WHERE u=?',r,a.u)}
  else if(act==='parent'){need(LVL[me.role]>=4,'নেটওয়ার্ক বদলাতে পারেন শুধু ওনার বা সুপার অ্যাডমিন।',403);need(['shop','customer'].includes(a.role),'এটা সরানো যায় না।');
    const want=a.role==='shop'?'agent':'shop';let p=null;if(String(body.parent||'').trim()){const x=one('SELECT u FROM users WHERE role=? AND uid=?',want,int(body.parent,1,1e9,'আইডি ঠিক নেই।'));need(x,'এই আইডিতে '+(want==='agent'?'কোনো এজেন্ট নেই।':'কোনো দোকান নেই।'));p=x.u}
    need(p!==a.parent,'আগে থেকেই এখানে আছে।');run('UPDATE users SET parent=? WHERE u=?',p,a.u);run('INSERT INTO net_log(at,u,old,new,by) VALUES(?,?,?,?,?)',Date.now(),a.u,a.parent,p,me.u)}
  else if(act==='perms'){need(me.role==='owner','অনুমতি বদলাতে পারেন শুধু ওনার।',403);need(LVL[a.role]>=2,'এই পদের অনুমতি বদলানো যায় না।');const want=Array.isArray(body.perms)?body.perms:[];
    /* যে অনুমতি নিজের নেই, সেটা দেওয়া বা কেড়ে নেওয়া যায় না */
    const next=PERMS.filter(p=>has(me,p)?want.includes(p):has(a,p));run('UPDATE users SET perms=? WHERE u=?',JSON.stringify(next),a.u)}
  else need(false,'ভুল অনুরোধ।');
  audit(me.u,`${a.u}: ${act}${act==='money'?' '+body.amt:''}`);return {}});
on('DELETE','users/(\\w+)','users',({me,m})=>{const a=below(me,m[1]);need(!a.balance&&!a.cwallet,'ব্যালেন্স থাকা অ্যাকাউন্ট বন্ধ করা যায় না। লক করুন।');
  need(!one("SELECT 1 FROM orders WHERE (buyer=? OR agent=?) AND status IN ('wait','ok')",a.u,a.u),'এই অ্যাকাউন্টের অর্ডার এখনো চলছে। আগে শেষ বা বাতিল করুন।',409);
  need(!one("SELECT 1 FROM topups WHERE u=? AND status='wait'",a.u),'টাকা জমার অনুরোধ অপেক্ষায় আছে।',409);
  /* মোছা হয় না, বন্ধ থাকে: নম্বর আর কেউ নিতে পারে না */
  run("UPDATE users SET status='closed', locked=1, parent=NULL, pin=NULL, totp=NULL, totp_on=0, backup=NULL WHERE u=?",a.u);run('DELETE FROM sessions WHERE u=?',a.u);run('UPDATE recover SET done=1 WHERE u=?',a.u);for(const c of q('SELECT u FROM users WHERE parent=?',a.u))run('INSERT INTO net_log(at,u,old,new,by) VALUES(?,?,?,NULL,?)',Date.now(),c.u,a.u,me.u);run('UPDATE users SET parent=NULL WHERE parent=?',a.u);audit(me.u,'অ্যাকাউন্ট বন্ধ করেছেন: '+a.u);return {}});
on('POST','sms/test','owner',({body,me})=>{need(!limited('st'+me.u,5,36e5),'ঘণ্টায় ৫টার বেশি পরীক্ষা SMS পাঠানো যাবে না।',429);const num=phone(body.num);
  need(sms(num,`পরীক্ষা SMS - ${settings().company}`,me.u),'আগে SMS চালু করে সেভ করুন।');return {}});
on('POST','settings','owner',({body,me})=>{
  const s=body,out={company:str(s.company,60,'নাম দিন।'),color:/^#[0-9a-f]{6}$/i.test(s.color)?s.color:need(false,'রঙ ভুল।'),paynote:String(s.paynote||'').slice(0,300),bills:s.bills?'1':'',
    refBonus:String(int(s.refBonus||0,0,10000,'রেফারেল বোনাস ভুল।')),refNew:String(int(s.refNew||0,0,10000,'রেফারেল বোনাস ভুল।')),tgToken:String(s.tgToken||'').trim(),tgChat:String(s.tgChat||'').trim()};
  need(!out.tgToken||/^\d+:[\w-]+$/.test(out.tgToken),'টেলিগ্রাম টোকেন ঠিক নেই।');
  const rc=Number(s.rechargeCost??100);need(rc>=50&&rc<=100,'রিচার্জের কেনা দাম ৫০ থেকে ১০০% এর মধ্যে দিন।');out.rechargeCost=String(rc);
  out.helpline=String(s.helpline||'').trim().slice(0,30);out.subLimit=String(int(s.subLimit??5000,0,1000000,'সাব অ্যাডমিনের সীমা ভুল।'));
  for(const k of PAYS){if(s[k]===undefined)continue;out[k]=String(s[k]).trim();need(k==='bank'?out[k].length<=300:!out[k]||isPhone(out[k]),'পেমেন্ট নম্বর ঠিক নেই।')}
  for(const k of PAYS){if(s['ptype_'+k]!==undefined)out['ptype_'+k]=['merchant','agent','personal'].includes(s['ptype_'+k])?s['ptype_'+k]:'';const id=saveImg(s['paylogo_'+k]);if(id)out['paylogo_'+k]=String(id)}
  for(const k of ['idleMember','idleStaff'])if(s[k]!==undefined)out[k]=String(int(s[k]||0,0,1440,'অটো লগ-আউটের সময় ০ থেকে ১৪৪০ মিনিটের মধ্যে দিন।'));
  if(s.deviceLock!==undefined)out.deviceLock=s.deviceLock?'1':'';
  for(const k of ['shopComm','agentRate']){const n=Number(s[k]);need(n>=0&&n<=20,'কমিশন ০ থেকে ২০% এর মধ্যে দিন।');out[k]=String(n)}
  for(const k of ['loginimg','suppicon','logo','logo_gp','logo_robi','logo_bl','logo_at','logo_tt','logo_sk']){const id=saveImg(s[k]);if(id)out[k]=String(id)}
  dropTileImg(OPS.filter(o=>out['logo_'+o]));
  for(const k of ['th_bg','th_surface','th_accent','th_accent2','th_text','th_glow'])if(s[k]!==undefined){need(/^#[0-9a-f]{6}$/i.test(s[k]),'রঙ ভুল।');out[k]=s[k]}
  if(s.suppiconOff)out.suppicon='';
  if(s.approveOver!==undefined){out.approveOver=String(int(s.approveOver||0,0,10000000,'অনুমোদনের সীমা ভুল।'));need(out.approveOver==='0'||approvers('').length>=2,'দুজনের অনুমোদন চালু করতে আগে টাকা লেনদেনের অনুমতিসহ অন্তত একজন অ্যাডমিন যোগ করুন।')}
  out.arOn=s.arOn?'1':'';out.arMethod=s.arMethod==='GET'?'GET':'POST';
  for(const [k,max] of [['arUrl',500],['arHeaders',1000],['arBody',2000],['arSuccess',100],...OPS.map(o=>['arOp_'+o,20])]){out[k]=String(s[k]||'').trim();need(out[k].length<=max,'API-এর কোনো ঘরের লেখা বেশি বড়।')}
  if(out.arHeaders)headerJson(out.arHeaders);
  if(s.smsMode!==undefined){out.smsMode=['textbee','custom'].includes(s.smsMode)?s.smsMode:'';out.notifySms=out.smsMode?'1':'';out.smsMethod=s.smsMethod==='GET'?'GET':'POST';
    for(const [k,max] of [['smsDevice',80],['smsKey',200],['smsUrl',500],['smsHeaders',1000],['smsBody',1000],['smsSuccess',100]]){out[k]=String(s[k]||'').trim();need(out[k].length<=max,'SMS-এর কোনো ঘরের লেখা বেশি বড়।')}
    if(out.smsHeaders)headerJson(out.smsHeaders);const had=settings();
    if(out.smsMode==='textbee')need(/^[\w-]+$/.test(out.smsDevice)&&(out.smsKey||had.smsKey),'textbee-র Device ID আর API key দিন।');
    if(out.smsMode==='custom')need(apiUrl(out.smsUrl)&&/\{num(880)?\}/.test(out.smsUrl+out.smsBody)&&/\{msg\}/.test(out.smsUrl+out.smsBody),'SMS API ঠিকানা https:// হতে হবে, আর ঠিকানা বা বডিতে {num} ও {msg} থাকতে হবে।')}
  for(const k of ['smsKey','smsHeaders'])if(out[k])out[k]=seal(out[k]);else delete out[k];
  /* খালি রাখলে আগের গোপন তথ্যই থাকবে */
  for(const k of ['arHeaders','tgToken'])if(out[k])out[k]=seal(out[k]);else delete out[k];
  if(out.arOn){need(apiUrl(out.arUrl),'API ঠিকানা https:// দিয়ে শুরু হতে হবে।');need(out.arSuccess,'সফল হলে উত্তরে যে লেখা থাকে সেটা দিন।')}
  for(const [k,v] of Object.entries(out))run('INSERT INTO settings VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v',k,v);audit(me.u,'সেটিংস বদলেছেন');return {}});

on('POST','settings/theme-reset','owner',({me})=>{run("DELETE FROM settings WHERE k LIKE 'th\\_%' ESCAPE '\\'");audit(me.u,'থিম ডিফল্টে ফিরিয়েছেন');return {}});

/* ---- এজেন্ট ---- */
const myShop=(me,u)=>{const s=user(u);need(s&&s.role==='shop'&&s.parent===me.u,'এই দোকান আপনার না।',403);return s};
on('GET','agent','agent',({me})=>({shops:q("SELECT uid,u,name,status,locked,balance,rate,(SELECT COUNT(*) FROM users c WHERE c.parent=users.u) customers FROM users WHERE parent=?",me.u).map(s=>({...s,comm:commOf(user(s.u)).c})),
  orders:q("SELECT o.id,o.num,o.label,o.amt,o.status,o.cut,o.at,u.name shop FROM orders o JOIN users u ON u.u=o.buyer WHERE o.agent=? OR u.parent=? ORDER BY o.id DESC LIMIT 200",me.u,me.u)}));
on('POST','agent/shops','agent',({body,me})=>newShop(body,me.u,me.u));
on('POST','agent/shops/(\\d+)','agent',({body,me,m})=>{const s=myShop(me,m[1]);need(s.status==='ok'&&!s.locked,'দোকানটা চালু নেই।');
  const max=me.rate??Number(settings().agentRate),rate=Number(body.rate);need(rate>=0&&rate<=max,`কমিশন ০ থেকে ${max}% এর মধ্যে রাখুন।`);run('UPDATE users SET rate=? WHERE u=?',rate,s.u);
  const amt=int(body.amt||0,0,100000,'টাকার অঙ্ক ঠিক নেই।');if(amt){checkPin(me,body.pin);money(me.u,-amt,'দোকানকে দিয়েছেন: '+s.name,me.u,'transfer');money(s.u,amt,'এজেন্ট থেকে ব্যালেন্স',me.u,'transfer');notify(s.u,'ব্যালেন্স পেয়েছেন',`এজেন্ট থেকে ${amt} টাকা`)}return {}});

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
  const liability=-one("SELECT COALESCE(SUM(amt),0) s FROM gl WHERE account LIKE 'wallet:%' OR account LIKE 'cwallet:%'").s;
  const paidOut=one("SELECT COALESCE(SUM(g.amt),0) s FROM gl g JOIN gl_tx x ON x.id=g.tx WHERE g.account='cash' AND x.at>=? AND EXISTS(SELECT 1 FROM gl e WHERE e.tx=g.tx AND e.account IN ('expense','supplier'))",from).s;
  return {received:v('cash')-paidOut,
    issued:v('issued'),sales,cost,commission,referral,expense,profit:sales-cost-commission-referral-expense,liability,
    balanced:one('SELECT COALESCE(SUM(amt),0) s FROM gl').s===0&&liability===one('SELECT COALESCE(SUM(balance+cwallet),0) s FROM users').s,
    entries:q("SELECT x.id,x.at,x.note,x.by,x.reverses,(SELECT id FROM gl_tx y WHERE y.reverses=x.id) reversed,(SELECT SUM(amt) FROM gl WHERE tx=x.id AND amt>0) amt,EXISTS(SELECT 1 FROM gl e WHERE e.tx=x.id AND e.account IN ('expense','supplier') AND e.amt>0) manual FROM gl_tx x WHERE x.at>=? ORDER BY x.id DESC LIMIT 100",from)}});
on('POST','finance','reports',({body,me})=>{need(LVL[me.role]>=4,'খরচ লিখতে পারেন শুধু ওনার বা সুপার অ্যাডমিন।',403);
  if(body.reverse){const x=one('SELECT * FROM gl_tx WHERE id=?',+body.reverse);need(x&&x.note.startsWith('হাতে লেখা'),'এটা উল্টানো যায় না।');need(!one('SELECT 1 FROM gl_tx WHERE reverses=?',x.id),'আগেই উল্টানো হয়েছে।');
    post('সংশোধন: '+x.note,me.u,q('SELECT account,amt FROM gl WHERE tx=?',x.id).map(l=>[l.account,-l.amt]),x.id)}
  else{need(['expense','supplier'].includes(body.kind),'ধরন বেছে নিন।');const amt=int(body.amt,1,10000000,'টাকার অঙ্ক দিন।');
    post(`হাতে লেখা ${body.kind==='expense'?'খরচ':'প্রোভাইডারে জমা'}: ${str(body.note,100,'বিবরণ দিন।')}`,me.u,[[body.kind,amt],['cash',-amt]])}
  audit(me.u,'হিসাবের এন্ট্রি');return {}});

/* ---- নিজের নিরাপত্তা ---- */
on('GET','security','in',({me,sid})=>({...(me.role==='owner'?{dataDir:path.resolve(DIR),dataSince:one('SELECT MIN(at) a FROM users').a,accounts:one('SELECT COUNT(*) n FROM users').n}:{}),noSecret:me.role==='owner'&&!process.env.APP_SECRET,twofa:!!me.totp_on,backupLeft:JSON.parse(me.backup||'[]').length,sessions:one('SELECT COUNT(*) n FROM sessions WHERE u=? AND exp>?',me.u,Date.now()).n,
  logins:q('SELECT at,ok,ip,device FROM login_log WHERE u=? ORDER BY id DESC LIMIT 20',me.u)}));
on('POST','ping','in',({sid})=>{run('UPDATE sessions SET seen=? WHERE t=?',Date.now(),sha(sid));return {}});
on('POST','logout-all','in',({me,res})=>{run('DELETE FROM sessions WHERE u=?',me.u);res.setHeader('Set-Cookie','sid=; Path=/; Max-Age=0');return {}});
const staffPw=(me,body)=>{need(LVL[me.role]>=1,'শুধু স্টাফ অ্যাকাউন্টের জন্য।',403);need(!limited('2f'+me.u,8,9e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);need(checkPw(String(body.pw||''),me.hash),'পাসওয়ার্ড ভুল।',403)};
/* ডাটার ব্যাকআপ: পাসওয়ার্ড দিলে ১ মিনিটের একবার ব্যবহারযোগ্য লিংক */
const tickets_=new Map();
on('POST','backup','owner',({body,me,sid})=>{staffPw(me,body);need(!me.totp_on||useCode(me,body.code),'৬ সংখ্যার কোড বা ব্যাকআপ কোড ভুল।',403);const t=crypto.randomBytes(24).toString('base64url');tickets_.set(t,{sid:sha(sid),exp:Date.now()+6e4});audit(me.u,'ডাটার ব্যাকআপ নামিয়েছেন');return {t}});
on('POST','2fa/start','in',({body,me})=>{staffPw(me,body);need(!me.totp_on,'আগে থেকেই চালু আছে।');const secret=b32(crypto.randomBytes(20));run('UPDATE users SET totp_last=0, totp=? WHERE u=?',seal(secret),me.u);
  return {secret,uri:`otpauth://totp/${encodeURIComponent('Nagorik:'+me.u)}?secret=${secret}&issuer=Nagorik`}});
on('POST','2fa/enable','in',({body,me,sid})=>{need(LVL[me.role]>=1&&me.totp&&!me.totp_on,'আগে শুরু করুন।');need(!limited('2f'+me.u,8,9e5),'কিছুক্ষণ পরে চেষ্টা করুন।',429);
  need(/^\d{6}$/.test(String(body.code||''))&&useCode(me,body.code),'কোড মেলেনি। ফোনের সময় ঠিক আছে কি না দেখুন।',403);
  const codes=Array.from({length:8},()=>crypto.randomBytes(5).toString('hex'));run('UPDATE users SET totp_on=1, backup=? WHERE u=?',JSON.stringify(codes.map(c=>sha(me.u+':'+c))),me.u);
  run('DELETE FROM sessions WHERE u=? AND t<>?',me.u,sha(sid));audit(me.u,'দুই ধাপে লগইন চালু করেছেন');return {codes}});
on('POST','2fa/disable','in',({body,me})=>{staffPw(me,body);need(me.totp_on&&useCode(me,body.code),'৬ সংখ্যার কোড বা ব্যাকআপ কোড ভুল।',403);run('UPDATE users SET totp=NULL, totp_on=0, backup=NULL WHERE u=?',me.u);audit(me.u,'দুই ধাপে লগইন বন্ধ করেছেন');return {}});
on('POST','alerts/seen','staff',({me})=>{need(LVL[me.role]>=3,'এই ক্ষমতা আপনার নেই।',403);run('UPDATE alerts SET seen=1');return {}});

/* ---- রিপোর্ট ---- */
const dayStart=(d,f)=>/^\d{4}-\d\d-\d\d$/.test(d||'')?Date.parse(d+'T00:00:00+06:00'):f;
function report(query){
  const from=dayStart(query.get('from'),0),to=dayStart(query.get('to'),Date.now())+864e5,op=query.get('op')||'',status=query.get('status')||'',place=query.get('area')||'',who=(query.get('who')||'').trim();
  const where=['o.at>=?','o.at<?'],args=[from,to];
  if(OPS.includes(op)){where.push('o.op=?');args.push(op)}
  if(place){need(DISTRICTS.includes(place)||Object.hasOwn(DIVISIONS,place),'জেলা বা বিভাগ ঠিক নেই।');const l=DIVISIONS[place]||[place];where.push(`COALESCE(NULLIF(o.area,''),o.district) IN (${l.map(()=>'?')})`);args.push(...l)}
  if(['wait','ok','done','bad'].includes(status)){where.push('o.status=?');args.push(status)}
  /* এজেন্ট বা দোকানের আইডি বা নম্বর: তার নিজের আর তার অধীনের অর্ডার */
  if(who){const a=one("SELECT u FROM users WHERE role IN ('agent','shop') AND (u=? OR CAST(uid AS TEXT)=?)",who,who);need(a,'এই আইডি বা নম্বরের এজেন্ট বা দোকান নেই।',404);
    where.push('(o.buyer=? OR o.agent=? OR u.parent=? OR u.parent IN (SELECT u FROM users WHERE parent=?))');args.push(a.u,a.u,a.u,a.u)}
  const rows=q(`SELECT o.id,o.at,o.num,o.kind,o.op,o.label,o.amt,o.paid,o.status,o.cut,o.cashback,o.cost,o.buyer,u.name,COALESCE(NULLIF(o.area,''),o.district) area FROM orders o LEFT JOIN users u ON u.u=o.buyer WHERE ${where.join(' AND ')} ORDER BY o.id DESC LIMIT 20000`,...args);
  const done=rows.filter(r=>r.status==='done'),sum=k=>done.reduce((n,r)=>n+(r[k]||0),0),sales=done.reduce((n,r)=>n+(r.paid||r.amt),0);
  const g=Object.fromEntries(q('SELECT g.account a, SUM(g.amt) s FROM gl g JOIN gl_tx x ON x.id=g.tx WHERE x.at>=? AND x.at<? GROUP BY g.account',from,to).map(r=>[r.a,r.s])),v=a=>g[a]||0;
  const places={};for(const o of done){const k=o.area||'জানা নেই',x=places[k]||={area:k,done:0,sales:0,profit:0};const paid=o.paid||o.amt;x.done++;x.sales+=paid;x.profit+=paid-o.cost-o.cut-o.cashback}
  return {areas:Object.values(places).sort((a,b)=>b.sales-a.sales),rows,total:{count:rows.length,done:done.length,sales,cost:sum('cost'),commission:sum('cut'),cashback:sum('cashback'),profit:sales-sum('cost')-sum('cut')-sum('cashback')},
    company:{sales:-v('sales'),cost:v('cost'),commission:v('commission'),referral:v('referral'),expense:v('expense'),profit:-v('sales')-v('cost')-v('commission')-v('referral')-v('expense')}}}
const STATUS_BN={wait:'পেন্ডিং',ok:'পরিশোধিত',done:'সম্পন্ন',bad:'বাতিল'};
function sheets(r){
  const orders=[['অর্ডার','তারিখ','নম্বর','অপারেটর','বিবরণ','দাম','পরিশোধ','অবস্থা','এজেন্ট কমিশন','ক্যাশব্যাক','কেনা দাম','ক্রেতার নম্বর','ক্রেতার নাম','এলাকা'],
    ...r.rows.map(o=>[o.id,new Date(o.at+6*36e5).toISOString().slice(0,16).replace('T',' '),o.num,o.op.toUpperCase(),o.label,o.amt,o.paid,STATUS_BN[o.status],o.cut,o.cashback,o.cost,o.buyer||'',o.name||'',o.area||''])];
  const t=r.total,c=r.company;
  return {orders,summary:[['বাছাই করা অর্ডার',''],['মোট অর্ডার',t.count],['সম্পন্ন',t.done],['বিক্রি',t.sales],['কেনা দাম',t.cost],['এজেন্ট কমিশন',t.commission],['ক্যাশব্যাক',t.cashback],['লাভ',t.profit],['',''],['পুরো কোম্পানির হিসাবের খাতা (এই তারিখে)',''],['বিক্রি',c.sales],['কেনা দাম',c.cost],['কমিশন ও ক্যাশব্যাক',c.commission],['রেফারেল',c.referral],['খরচ',c.expense],['আসল লাভ',c.profit]]}}
/* লেখা যেন স্প্রেডশিটে সূত্র হয়ে না চলে */
const csv=rows=>'\ufeff'+rows.map(r=>r.map(x=>{let t=String(x??'');if(typeof x==='string'&&/^[=+\-@\t\r]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"'}).join(',')).join('\r\n');
function zip(files){const parts=[],dir=[];let off=0;
  for(const [name,text] of files){const n=Buffer.from(name),d=Buffer.from(text),crc=zlib.crc32(d),h=Buffer.alloc(30),c=Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(20,4);h.writeUInt16LE(0x800,6);h.writeUInt16LE(33,12);h.writeUInt32LE(crc,14);h.writeUInt32LE(d.length,18);h.writeUInt32LE(d.length,22);h.writeUInt16LE(n.length,26);
    c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt16LE(33,14);c.writeUInt32LE(crc,16);c.writeUInt32LE(d.length,20);c.writeUInt32LE(d.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(off,42);
    parts.push(h,n,d);dir.push(c,n);off+=30+n.length+d.length}
  const cd=Buffer.concat(dir),e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50,0);e.writeUInt16LE(files.length,8);e.writeUInt16LE(files.length,10);e.writeUInt32LE(cd.length,12);e.writeUInt32LE(off,16);return Buffer.concat([...parts,cd,e])}
function xlsx(tabs){const x=t=>String(t).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';'),H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',NS='http://schemas.openxmlformats.org',SM=NS+'/spreadsheetml/2006/main',OR=NS+'/officeDocument/2006/relationships';
  const sheet=rows=>H+`<worksheet xmlns="${SM}"><sheetData>${rows.map(r=>'<row>'+r.map(v=>typeof v==='number'?`<c><v>${v}</v></c>`:`<c t="inlineStr"><is><t xml:space="preserve">${x(v??'')}</t></is></c>`).join('')+'</row>').join('')}</sheetData></worksheet>`;
  return zip([['[Content_Types].xml',H+`<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${tabs.map((t,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels',H+`<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${OR}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml',H+`<workbook xmlns="${SM}" xmlns:r="${OR}"><sheets>${tabs.map((t,i)=>`<sheet name="${x(t[0])}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels',H+`<Relationships xmlns="${NS}/package/2006/relationships">${tabs.map((t,i)=>`<Relationship Id="rId${i+1}" Type="${OR}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}</Relationships>`],
    ...tabs.map((t,i)=>[`xl/worksheets/sheet${i+1}.xml`,sheet(t[1])])])}
on('GET','report','reports',({query})=>report(query));
on('GET','audit','reports',({query})=>{const t='%'+String(query.get('q')||'').slice(0,50)+'%',from=dayStart(query.get('from'),0),to=dayStart(query.get('to'),Date.now())+864e5;
  return {log:q('SELECT at,by,what FROM log WHERE at>=? AND at<? AND (by LIKE ? OR what LIKE ?) ORDER BY id DESC LIMIT 200',from,to,t,t)}});

/* ---- সার্ভার ---- */
const FILES={'/sw.js':['sw.js','text/javascript'],'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']};
/* public ফোল্ডারে খোঁজে; আপলোডের সময় ফোল্ডার ভেঙে গেলে server.js-এর পাশ থেকেও নেয় */
const findPage=f=>[path.join(__dirname,'public',f),path.join(__dirname,f)].find(p=>fs.existsSync(p));
for(const [f] of Object.values(FILES))if(!findPage(f))console.error('ফাইল পাওয়া যায়নি: public/'+f+' আপলোড করুন।');
async function readJson(req,max){let n=0;const c=[];for await(const d of req){n+=d.length;need(n<=max,'ছবি বা তথ্য অনেক বড়।',413);c.push(d)}
  let v;try{v=JSON.parse(Buffer.concat(c).toString()||'{}')}catch{need(false,'ভুল অনুরোধ।')}need(v&&typeof v==='object','ভুল অনুরোধ।');return v}
const clientIp=req=>(process.env.TRUST_PROXY==='1'&&String(req.headers['x-forwarded-for']||'').split(',').pop().trim())||req.socket.remoteAddress;
/* লাইভ সিঙ্ক: কিছু বদলালে খোলা অ্যাপগুলোকে শুধু "বদলেছে" জানানো হয়, কোনো তথ্য যায় না */
const live=new Set(),QUIET=/^\/api\/(track|search|login|logout|ads\/view|ads\/\d+\/click|notes\/seen|recover|pin|logout-all|2fa\/\w+|favs|favs\/\d+|me\/area|banners\/\d+\/click|ping)$/;
let pending=null;
function changed(){if(!pending)pending=setTimeout(()=>{pending=null;for(const c of live)c.res.write('data: change\n\n')},400)}
setInterval(()=>{for(const c of live)c.res.write(': ping\n\n')},25000).unref();
/* সার্চ ইঞ্জিন ও শেয়ারের জন্য পুরো ঠিকানা: SITE_URL, না থাকলে অনুরোধের হোস্ট */
const baseUrl=req=>{const h=String(req.headers.host||'');return /^https:\/\/[\w.-]+$/.test(process.env.SITE_URL||'')?process.env.SITE_URL:/^[\w.-]+(:\d+)?$/.test(h)?(process.env.INSECURE_COOKIE==='1'?'http://':'https://')+h:''};
const ONCE=/^\/api\/(orders|wallet\/move|topups|finance|users\/\w+|agent\/shops\/\d+)$/;
http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','same-origin');if(process.env.INSECURE_COOKIE!=='1')res.setHeader('Strict-Transport-Security','max-age=15552000');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; base-uri 'none'; form-action 'self'");
  const send=(c,o)=>{res.writeHead(c,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(o))};
  try{
    const url=req.url.split('?')[0];
    if(req.method==='GET'&&Object.hasOwn(FILES,url)){const[f,t]=FILES[url],p=findPage(f);need(p,'public/'+f+' ফাইলটা সার্ভারে নেই। আপলোড করুন।',500);let data=fs.readFileSync(p);if(url==='/')data=data.toString().replaceAll('{{BASE}}',baseUrl(req));res.writeHead(200,{'Content-Type':t+'; charset=utf-8','Cache-Control':'no-cache'});return res.end(data)}
    const icon=req.method==='GET'&&/^\/icon-(192|512)\.png$/.exec(url);
    if(icon){const p=findPage('icon-'+icon[1]+'.png');need(p,'আইকন নেই।',404);res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'public, max-age=86400'});return res.end(fs.readFileSync(p))}
    if(req.method==='GET'&&url==='/manifest.webmanifest'){const c=settings();res.writeHead(200,{'Content-Type':'application/manifest+json; charset=utf-8','Cache-Control':'no-cache'});
      return res.end(JSON.stringify({name:c.company,short_name:c.company.slice(0,14),lang:'bn',start_url:'/',scope:'/',display:'standalone',background_color:c.th_bg,theme_color:c.th_bg,icons:[192,512].map(n=>({src:`/icon-${n}.png`,sizes:`${n}x${n}`,type:'image/png',purpose:'any maskable'}))}))}
    if(req.method==='GET'&&url==='/robots.txt'){res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'});return res.end(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${baseUrl(req)}/sitemap.xml\n`)}
    if(req.method==='GET'&&url==='/sitemap.xml'){res.writeHead(200,{'Content-Type':'application/xml; charset=utf-8'});return res.end(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${baseUrl(req)}/</loc></url></urlset>`)}
    const sid=/(?:^|; )sid=([\w-]+)/.exec(req.headers.cookie||'')?.[1];
    const session=()=>{if(!sid)return;const a=one("SELECT users.*,sessions.seen AS last_seen FROM sessions JOIN users USING(u) WHERE t=? AND exp>? AND locked=0 AND status='ok'",sha(sid),Date.now());
      if(!a)return;const idle=Number(settings()[LVL[a.role]?'idleStaff':'idleMember']);if(idle&&a.last_seen&&Date.now()-a.last_seen>idle*6e4){run('DELETE FROM sessions WHERE t=?',sha(sid));return}return a};
    let m=/^\/files\/(\d+)$/.exec(url);
    if(req.method==='GET'&&m){const f=one('SELECT * FROM files WHERE id=?',+m[1]);let ok=f&&!f.private;if(f&&f.private){const a=session();ok=f.ticket?!!a&&(has(a,'support')||one('SELECT u FROM tickets WHERE id=?',f.ticket)?.u===a.u):has(a,'users')||has(a,'funds')&&!!one('SELECT 1 FROM topups WHERE shot=?',f.id)}need(ok,'পাওয়া যায়নি।',404);
      const rg=f.mime==='video/mp4'&&/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'');
      if(rg){const all=Buffer.from(f.data),from=rg[1]?+rg[1]:0,to=Math.min(all.length-1,rg[2]?+rg[2]:all.length-1);if(from<=to){res.writeHead(206,{'Content-Type':f.mime,'Accept-Ranges':'bytes','Content-Range':`bytes ${from}-${to}/${all.length}`,'Cache-Control':'no-store'});return res.end(all.subarray(from,to+1))}}
      res.writeHead(200,{'Content-Type':f.mime,'Cache-Control':f.private?'no-store':'public, max-age=86400'});return res.end(Buffer.from(f.data))}
    if(req.method==='GET'&&url==='/api/events'){const ip=clientIp(req);need(live.size<1000&&[...live].filter(c=>c.ip===ip).length<20,'অনেক বেশি সংযোগ।',429);
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','X-Accel-Buffering':'no'});res.write('retry: 5000\n\n');const c={res,ip};live.add(c);req.on('close',()=>live.delete(c));return}
    if(req.method==='GET'&&(url==='/api/report.csv'||url==='/api/report.xlsx')){const a=session();need(a&&has(a,'reports'),'এই ক্ষমতা আপনার নেই।',403);
      const data=sheets(report(new URLSearchParams(req.url.split('?')[1]||''))),x=url.endsWith('xlsx');audit(a.u,'রিপোর্ট ডাউনলোড করেছেন');
      res.writeHead(200,{'Content-Type':x?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="report-${today()}.${x?'xlsx':'csv'}"`,'Cache-Control':'no-store'});
      return res.end(x?xlsx([['Orders',data.orders],['Summary',data.summary]]):csv(data.orders))}
    if(req.method==='GET'&&url==='/api/backup'){const a=session(),k=new URLSearchParams(req.url.split('?')[1]||'').get('t'),tk=tickets_.get(k);tickets_.delete(k);need(a?.role==='owner'&&tk&&tk.exp>Date.now()&&tk.sid===sha(sid),'লিংকটা আর চলবে না। আবার পাসওয়ার্ড দিন।',403);
      const tmp=path.join(DIR,'backup-'+crypto.randomBytes(8).toString('hex')+'.tmp');db.exec(`VACUUM INTO '${tmp.replace(/'/g,"''")}'`);
      res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="nagorik-backup-${today()}.db"`,'Content-Length':fs.statSync(tmp).size,'Cache-Control':'no-store'});
      const done=()=>fs.rm(tmp,{force:true},()=>{});return fs.createReadStream(tmp).on('error',done).pipe(res).on('close',done)}
    const r=routes.find(r=>r.method===req.method&&(m=url.match(r.re)));need(r,'পাওয়া যায়নি।',404);
    let body={};const ip=clientIp(req);need(!url.startsWith('/api/')||!limited('g'+ip,900,6e4),'অনেক বেশি অনুরোধ। একটু পরে চেষ্টা করুন।',429);
    if(req.method!=='GET'){need(String(req.headers['content-type']).startsWith('application/json'),'ভুল অনুরোধ।',415);
      const me=session(),big=/^\/api\/(apply|agent\/shops|settings)$/.test(url)||LVL[me?.role]>=1,chat=me&&/^\/api\/tickets(\/\d+)?$/.test(url);body=await readJson(req,chat?115e5:big?5e6:me&&url==='/api/topups'?15e5:2e4)}
    const me=session();
    if(r.who!==null){need(me,'আবার লগইন করুন।',401);if(r.who==='agent')need(me.role==='agent','এই ক্ষমতা আপনার নেই।',403);else if(r.who==='owner')need(me.role==='owner','এই ক্ষমতা আপনার নেই।',403);else if(r.who==='staff')need(LVL[me.role]>=1,'এই ক্ষমতা আপনার নেই।',403);else if(r.who!=='in')allow(me,r.who)}
    const ctx={query:new URLSearchParams(req.url.split('?')[1]||''),body,ip,res,sid,me,m,secure:process.env.INSECURE_COOKIE!=='1',ua:req.headers['user-agent']};
    let out;
    if(req.method==='GET')out=r.fn(ctx);
    else{const key=me&&ONCE.test(url)&&/^[\w-]{16,64}$/.test(req.headers['idempotency-key']||'')?req.headers['idempotency-key']:null,sig=key&&sha(url+JSON.stringify(body));
      db.exec('BEGIN IMMEDIATE');const queued=outbox.length;try{const old=key&&one('SELECT sig,out FROM idem WHERE u=? AND k=? AND at>?',me.u,key,Date.now()-864e5);
        if(old){need(old.sig===sig,'ভুল অনুরোধ। পাতাটা রিফ্রেশ করুন।',409);out=JSON.parse(old.out)}else{out=r.fn(ctx);if(key){run('DELETE FROM idem WHERE at<?',Date.now()-864e5);run('INSERT INTO idem VALUES(?,?,?,?,?)',me.u,key,sig,Date.now(),JSON.stringify(out))}}db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');outbox.length=queued;jobs.length=0;throw e}finally{for(const f of deferred.splice(0))f()}flush();for(const j of jobs.splice(0))sendJob(j);if(!QUIET.test(url))changed()}
    send(200,out);
  }catch(e){if(!(e instanceof Bad))console.error(e);if(res.headersSent)return res.end();send(e instanceof Bad?e.code:500,{error:e instanceof Bad?e.message:'সার্ভারে সমস্যা হয়েছে।'})}
}).listen(PORT,()=>console.log('চালু হয়েছে: http://localhost:'+PORT));
