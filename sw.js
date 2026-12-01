// Service worker for the installed app. build-pages.ps1 replaces 5860009644 with a hash of index.html,
// so every upload is a new version: the browser installs it in the background and the page shows
// "App updated. Tap here to reload." Data calls (POST to Apps Script) never touch the cache.
var BUILD = '5860009644';
var SHELL = 'cc-shell-' + BUILD;
var EXT = 'cc-ext';
var FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-512-maskable.png', './icon-180.png'];

self.addEventListener('install', function (e) {
  // cache:'reload' skips the browser's HTTP cache, so a new build never picks up a stale index.html from the host.
  e.waitUntil(caches.open(SHELL).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    var old = keys.filter(function (k) { return k.indexOf('cc-shell-') === 0 && k !== SHELL; });
    return Promise.all(old.map(function (k) { return caches.delete(k); })).then(function () { return self.clients.claim(); }).then(function () {
      if (!old.length) return;
      return self.clients.matchAll({ type: 'window' }).then(function (cs) { cs.forEach(function (c) { c.postMessage('updated'); }); });
    });
  }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;                       // API calls go straight to Apps Script
  var url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // App shell: instant from the cache; the browser checks sw.js for a newer build on each open.
    var key = (req.mode === 'navigate') ? './index.html' : req;
    e.respondWith(caches.match(key, { ignoreSearch: true }).then(function (r) { return r || fetch(req); }));
    return;
  }
  if (/fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com/.test(url.host)) {
    // Fonts and the Excel library: serve what we have, refresh in the background.
    e.respondWith(caches.open(EXT).then(function (c) {
      return c.match(req).then(function (hit) {
        var net = fetch(req).then(function (res) { if (res && res.ok) c.put(req, res.clone()); return res; }).catch(function () { return hit; });
        return hit || net;
      });
    }));
  }
});
