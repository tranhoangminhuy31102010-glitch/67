'use strict';

var CACHE_NAME = 'quizflow-shell-v1';
var SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/app-icon.svg',
  './css/tokens.css',
  './css/layout.css',
  './css/components.css',
  './js/seed.js',
  './js/store.js',
  './js/auth.js',
  './js/user-views.js',
  './js/file-import.js',
  './js/dev-views.js',
  './js/app.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(SHELL_ASSETS).catch(function () {});
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) {
          return caches.delete(k);
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // Never intercept cross-origin APIs (Supabase, GitHub, Google Fonts) or dynamic data configs
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/data/') !== -1 || url.pathname.indexOf('/api/') !== -1) return;

  // Network-first for shell files so updates on GitHub Pages arrive promptly
  event.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(req, copy);
        });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (cached) {
        return cached || caches.match('./index.html');
      });
    })
  );
});
