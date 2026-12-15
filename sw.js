const CACHE = 'styrkeplan-v85';
const MEDIA_EXT = /\.(mp4|png|svg|jpg|jpeg|webp|ico|woff2?)$/i;
const CORE_ASSETS = [
  './',
  './index.html?v=85',
  './style.css?v=85',
  './app.js?v=85',
  './manifest.json?v=85',
  './icon-180.png?v=85',
  './icon-512.png?v=85',
  './icon.svg?v=85',
  './bg-loop.mp4?v=85'
];

self.addEventListener('install', function(event){
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then(function(cache){
      return Promise.all(CORE_ASSETS.map(function(url){
        return cache.add(url).catch(function(){ return null; });
      }));
    })
  );
});

self.addEventListener('activate', function(event){
  event.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(key){
        if(key !== CACHE) return caches.delete(key);
      }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function(event){
  var req = event.request;
  if(req.method !== 'GET') return;

  var url;
  try {
    url = new URL(req.url);
  } catch(e) {
    return;
  }

  if(url.origin !== self.location.origin) return;

  var isMedia = MEDIA_EXT.test(url.pathname);

  if(isMedia){
    event.respondWith(
      caches.match(req, { ignoreSearch: false }).then(function(hit){
        if(hit) return hit;
        return fetch(req).then(function(res){
          if(res && res.ok){
            var copy = res.clone();
            caches.open(CACHE).then(function(cache){ cache.put(req, copy); });
          }
          return res;
        }).catch(function(){
          return caches.match(req, { ignoreSearch: true });
        });
      })
    );
  } else {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).then(function(res){
        if(res && res.ok){
          var copy = res.clone();
          caches.open(CACHE).then(function(cache){ cache.put(req, copy); });
        }
        return res;
      }).catch(function(){
        return caches.match(req, { ignoreSearch: true }).then(function(hit){
          return hit || caches.match('./index.html?v=85');
        });
      })
    );
  }
});
