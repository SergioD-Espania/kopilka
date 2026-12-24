// Копилка: работа без интернета и приём «Поделиться».
const CACHE='kopilka-v2',SHARE='kopilka-share';
const FILES=['./','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys()
  .then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!==SHARE).map(k=>caches.delete(k))))
  .then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method==='POST'&&u.pathname.endsWith('/share-target')){
    e.respondWith((async()=>{
      const back=new URL('./?share=1',self.registration.scope).href;
      try{
        const f=await r.formData(),files=f.getAll('files').filter(x=>x&&x.size),c=await caches.open(SHARE);
        await c.put('share-data',new Response(JSON.stringify({title:f.get('title')||'',text:f.get('text')||'',url:f.get('url')||'',n:files.length})));
        for(let k=0;k<files.length;k++)await c.put('share-file-'+k,new Response(files[k]));
      }catch(err){}
      return Response.redirect(back,303);
    })());
    return;
  }
  if(r.method!=='GET'||u.origin!==self.location.origin)return;
  // сама Копилка: сначала свежая с сайта; нет интернета или он медленный (дольше 3 секунд) — из памяти телефона
  if(r.mode==='navigate'){
    const net=caches.open(CACHE).then(c=>fetch('./',{cache:'no-cache'}).then(async res=>{
      if(!res.ok||res.type!=='basic')throw Error('нет страницы');await c.put('./',res.clone());return res}));
    e.waitUntil(net.catch(()=>{}));
    e.respondWith((async()=>{
      const hit=await (await caches.open(CACHE)).match('./');
      if(!hit)return net;
      return Promise.race([net.catch(()=>hit),new Promise(ok=>setTimeout(()=>ok(hit),3000))])})());
    return;
  }
  // остальное — сначала из памяти телефона (быстро и без интернета), в фоне — проверить обновление
  e.respondWith(caches.open(CACHE).then(async c=>{
    const key=r,hit=await c.match(key,{ignoreSearch:true});
    const net=fetch(r).then(res=>{if(res.ok&&res.type==='basic')c.put(key,res.clone());return res}).catch(()=>hit);
    if(hit){e.waitUntil(net);return hit}
    return net;
  }));
});
