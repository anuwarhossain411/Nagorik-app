/* অফলাইনে শুধু অ্যাপের পাতা দেখায়; টাকা, ব্যালেন্স বা অর্ডারের কোনো তথ্য জমা রাখে না */
const C='nagorik-v1',SHELL=['/','/app.js','/style.css','/icon-192.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(l=>Promise.all(l.filter(k=>k!==C).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!SHELL.includes(u.pathname))return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const x=r.clone();caches.open(C).then(c=>c.put(u.pathname,x))}return r}).catch(()=>caches.match(u.pathname)))});
