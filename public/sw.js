const PREFIX='streamlane-' + self.registration.scope;
const CACHE=PREFIX+'v1';
const OFFLINE=new URL('offline.html',self.registration.scope).href;
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll([OFFLINE])).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{if(event.request.method!=='GET'||event.request.mode!=='navigate'||!event.request.url.startsWith(self.registration.scope))return;event.respondWith(fetch(event.request).catch(()=>caches.match(OFFLINE)));});
