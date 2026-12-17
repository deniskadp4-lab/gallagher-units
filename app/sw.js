/* Service worker: the app works offline and updates itself.
   RELEASE: change VERSION on every publish. The browser sees the new sw.js, downloads all
   files again in the background, and the app switches to the new version (with an
   "Updated to ..." message). */
const VERSION = 'v1.0.43';
const CACHE = 'gallagher-' + VERSION;
const FILES = [
  './', './index.html', './app.js', './units.js', './units-data.js', './oven-data.js', './doors-data.js', './gl3d.js', './vendor/three/three.module.js', './vendor/three/three.core.js',
  './vendor/three/addons/environments/RoomEnvironment.js', './vendor/three/addons/math/SimplexNoise.js', './vendor/three/addons/postprocessing/EffectComposer.js', './vendor/three/addons/postprocessing/GTAOPass.js', './vendor/three/addons/postprocessing/MaskPass.js', './vendor/three/addons/postprocessing/OutputPass.js', './vendor/three/addons/postprocessing/Pass.js', './vendor/three/addons/postprocessing/RenderPass.js', './vendor/three/addons/postprocessing/ShaderPass.js', './vendor/three/addons/shaders/CopyShader.js', './vendor/three/addons/shaders/GTAOShader.js', './vendor/three/addons/shaders/OutputShader.js', './vendor/three/addons/shaders/PoissonDenoiseShader.js', 
  './oven-units.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  '../assets/gallagher-logo-copper.png'
];

self.addEventListener('install', e => {
  // cache: 'reload' so a new version never picks up old files from the browser's HTTP cache
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(f => new Request(f, {cache:'reload'}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('gallagher-') && k != CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', e => {
  if (e.data == 'version' && e.source) e.source.postMessage({version:VERSION});
});

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method != 'GET') return;
  const url = new URL(req.url);
  // fonts from Google: keep a copy so the app looks the same offline
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)){
    e.respondWith(caches.open(CACHE).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(r => { if (r.ok || r.type == 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    })));
    return;
  }
  if (url.origin != location.origin) return;
  // the app's own files: from the cache (fast, offline), network if something is missing
  e.respondWith(caches.match(req, {ignoreSearch:true}).then(hit => hit || fetch(req)));
});
