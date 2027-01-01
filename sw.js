
const CACHE = "poker-dados-v15";

const FILES = [
  "./",
  "./index.html",
  "./5000.html",
  "./kiriki.html",
  "./kiriki.js",
  "./kiriki.css",
  "./mentiroso.html",
  "./mentiroso.js",
  "./mentiroso.css",
  "./dice-engine.js",
  "./dice-style.css",
  "./5000.js",
  "./manifest.json",
  "./icon.svg",
  "./audio/roll-one.mp3",
  "./audio/roll-few.mp3",
  "./audio/roll-many.mp3",
  "./audio/roll-many-alt.mp3",
  "./audio/button.mp3",
  "./audio/hold.mp3",
  "./audio/release.mp3",
  "./audio/win.mp3",
  "./audio/lose.mp3"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE).then(cache =>
      cache.addAll(FILES.map(file => new Request(file, {cache: "reload"})))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key.startsWith("poker-dados-") && key !== CACHE)
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// Los cuatro modos tienen copia offline. No esperar indefinidamente una conexión
// caída: tras unos segundos se devuelve la versión local del modo solicitado.
async function navigationResponse(request){
  const cache=await caches.open(CACHE);
  const fallback=await cache.match(request,{ignoreSearch:true}) ||
    await cache.match(new URL(request.url).pathname.endsWith("/kiriki.html")?"./kiriki.html":new URL(request.url).pathname.endsWith("/mentiroso.html")?"./mentiroso.html":new URL(request.url).pathname.endsWith("/5000.html")?"./5000.html":"./index.html");
  if(fallback&&self.navigator.onLine===false)return fallback;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),3500);
  try{
    const response=await fetch(request,{signal:controller.signal});
    return response.ok||!fallback?response:fallback;
  }catch(error){
    if(fallback)return fallback;
    throw error;
  }finally{clearTimeout(timer);}
}
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  if (event.request.mode === "navigate") {
    event.respondWith(navigationResponse(event.request));
    return;
  }
  event.respondWith(
    caches.match(event.request).then(cached =>
      cached || fetch(event.request)
    )
  );
});
