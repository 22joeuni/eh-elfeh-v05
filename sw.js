const CACHE = 'eh-elfeh-v0.5-c2';
const ASSETS = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/content.js?v=2', 'js/remote.js', 'js/sound.js', 'js/account.js',
  'js/voice.js?v=17', 'js/ar-match.js?v=2', 'js/gate.js?v=1',
  'js/install.js', 'js/stats.js', 'manifest.webmanifest',
  'fonts/baloo-ar.woff2', 'fonts/cairo-ar.woff2',
  'icons/logo.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
  'media/m1-q.jpg', 'media/m2-q.jpg', 'media/m3-q.jpg', 'media/m4-q.jpg', 'media/m5-q.jpg', 'media/m6-q.jpg', 'media/m7-q.jpg',
  'media/m1-a.jpg', 'media/m2-a.jpg', 'media/m3-a.jpg', 'media/m4-a.jpg', 'media/m5-a.jpg',
  'media/m6-poster.jpg', 'media/m7-poster.jpg', 'media/m8-q.jpg', 'media/m9-q3.jpg', 'media/m10-q.jpg', 'media/m11-q.jpg', 'media/m12-q.jpg', 'media/menu.mp3'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (k.indexOf('eh-elfeh-v0.4-') === 0) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/* الشبكة الأول، والكاش لو مفيش نت: التحديثات توصل فورًا واللعبة تفضل شغالة أوفلاين */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match(req).then(hit => hit || caches.match('index.html')))
  );
});
