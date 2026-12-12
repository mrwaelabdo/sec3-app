/* Offline support — Mr. Wael Abdo, Secondary 3 */
var BUILD = '2026-12-12-1';
var CACHE = 'sec3-app-' + BUILD;
var SHELL = ['./', './index.html', './manifest.json',
             './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    var c = await caches.open(CACHE);
    await Promise.all(SHELL.map(function (u) {
      return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    var keys = await caches.keys();
    await Promise.all(keys.map(function (k) {
      if (k.indexOf('sec3-app-') === 0 && k !== CACHE) return caches.delete(k);
    }));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  var scopePath = self.registration.scope.replace(self.location.origin, '');
  if (url.pathname.indexOf(scopePath) !== 0) return;

  var isPage = req.mode === 'navigate' ||
               (req.headers.get('accept') || '').indexOf('text/html') !== -1;

  if (isPage) {
    /* Online: always take the fresh deploy. Offline or slow: use the saved copy. */
    e.respondWith((async function () {
      var cache = await caches.open(CACHE);
      var cached = (await cache.match('./index.html')) || (await cache.match('./'));
      var net = fetch(req).then(async function (r) {
        if (r && r.ok) { try { await cache.put('./index.html', r.clone()); } catch (err) {} }
        return r;
      }).catch(function () { return null; });

      if (!cached) {
        var first = await net;
        return first || Response.error();
      }
      var winner = await new Promise(function (resolve) {
        var settled = false;
        var timer = setTimeout(function () { if (!settled) { settled = true; resolve(null); } }, 4000);
        net.then(function (r) { if (!settled) { settled = true; clearTimeout(timer); resolve(r); } });
      });
      if (winner) return winner;
      e.waitUntil(net.then(function () {}).catch(function () {}));
      return cached;
    })());
    return;
  }

  /* Everything else: cache first, refresh quietly in the background. */
  e.respondWith((async function () {
    var cache = await caches.open(CACHE);
    var hit = await cache.match(req, { ignoreSearch: true });
    if (hit) {
      e.waitUntil(fetch(req).then(function (r) {
        if (r && r.ok) return cache.put(req, r.clone());
      }).catch(function () {}));
      return hit;
    }
    try {
      var r = await fetch(req);
      if (r && r.ok) { try { await cache.put(req, r.clone()); } catch (err) {} }
      return r;
    } catch (err) {
      return Response.error();
    }
  })());
});
