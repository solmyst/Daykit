const VERSION='daykit-v3',MAX_ENTRIES=150;
const trim=cache=>cache.keys().then(keys=>{const root=new URL('./',location.href).href,old=keys.filter(k=>k.url!==root);return Promise.all(old.slice(0,Math.max(0,old.length-MAX_ENTRIES)).map(k=>cache.delete(k)));});
const sameOrigin=url=>{try{return new URL(url).origin===location.origin;}catch{return false;}};
self.addEventListener('install',event=>event.waitUntil(caches.open(VERSION).then(cache=>cache.addAll(['./','./manifest.webmanifest','./favicon.svg'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==VERSION).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
// The page that registered us lists what it already loaded; the worker missed those requests, so cache them now for offline use.
self.addEventListener('message',event=>{const urls=(event.data?.urls||[]).filter(sameOrigin).slice(0,100);event.waitUntil(caches.open(VERSION).then(cache=>Promise.all(urls.map(u=>cache.add(u).catch(()=>{})))).then(()=>caches.open(VERSION)).then(trim));});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||!sameOrigin(request.url))return;
  event.respondWith(fetch(request).then(response=>{
    if(response.ok&&response.status===200){const copy=response.clone();event.waitUntil(caches.open(VERSION).then(cache=>cache.put(request,copy).then(()=>trim(cache))));}
    return response;
  }).catch(()=>caches.match(request).then(cached=>cached||caches.match(new URL('./',location.href)))));
});
