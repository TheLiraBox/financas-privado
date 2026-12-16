/* Finance Book · service worker: app offline, comprovantes compartilhados. Nunca guarda dados do banco. */
const V='fb-v19';
const SHELL=['/','/index.html','/app.js?v=19','/fb-cloud.js?v=19','/theme.js?v=19','/config.js?v=19','/fonts.css','/manifest.webmanifest','/vendor/supabase.js','/vendor/phosphor/style.css','/vendor/phosphor/Phosphor.woff2','/img/casal-onb.jpg','/icon-192.png','/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).catch(()=>{}));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('fb-v')&&k!==V)await caches.delete(k);await self.clients.claim()})())});
self.addEventListener('fetch',e=>{
  const req=e.request,u=new URL(req.url);
  if(req.method==='POST'&&u.origin===location.origin&&u.pathname==='/share'){
    e.respondWith((async()=>{
      try{const fd=await req.formData(),c=await caches.open('fb-share');let i=0;
        for(const f of fd.getAll('files')){if(!(f instanceof File)||f.size>20e6)continue;await c.put('/shared/'+Date.now()+'-'+(i++)+'?name='+encodeURIComponent(f.name||'arquivo'),new Response(f,{headers:{'content-type':f.type||'application/octet-stream'}}))}
      }catch(err){}
      return Response.redirect('/?share=1',303)})());
    return;
  }
  if(req.method!=='GET'||u.origin!==location.origin)return;
  if(req.mode==='navigate'||/\.(js|css|webmanifest)$/.test(u.pathname)){
    e.respondWith(fetch(req,{cache:'no-cache'}).then(r=>{if(r.ok){const cp=r.clone();caches.open(V).then(c=>c.put(req,cp))}return r}).catch(()=>caches.match(req).then(r=>r||caches.match('/index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then(r=>r||fetch(req).then(n=>{if(n.ok){const cp=n.clone();caches.open(V).then(c=>c.put(req,cp))}return n})));
});
