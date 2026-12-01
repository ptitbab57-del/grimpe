// Service worker : tout le code de l'appli en cache pour marcher sans réseau.
// Le nom du cache est remplacé à chaque publication (voir .github/workflows/pages.yml) :
// c'est ce qui fait arriver les mises à jour sur le téléphone. La nouvelle version
// prend le relais quand l'appli est fermée puis rouverte (pas de mélange de versions).
const CACHE = 'grimpe-v1';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './src/app.js',
  './src/core/backup.js',
  './src/core/colors.js',
  './src/core/gemini.js',
  './src/core/grades.js',
  './src/core/holds.js',
  './src/core/path.js',
  './src/core/recognize.js',
  './src/core/stats.js',
  './src/core/suggest.js',
  './src/db/store.js',
  './src/media/image.js',
  './src/media/video.js',
  './src/ui/attempt.js',
  './src/ui/backup-panel.js',
  './src/ui/capture.js',
  './src/ui/components.js',
  './src/ui/home.js',
  './src/ui/route.js',
  './src/ui/settings.js',
  './src/ui/stats.js',
  './src/ui/suggest-panel.js',
  './src/ui/video-input.js',
  './src/ui/video-view.js',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' : on ignore le cache HTTP pour ne pas enregistrer d'anciens fichiers.
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('grimpe-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)),
  );
});
