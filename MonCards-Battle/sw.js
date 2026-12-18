const CACHE = 'moncards-battle-v6.0.3';
const FILES = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './app-ui.js',
  './battle-effects.css',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './Assets/Monsters/Ignis.webp',
  './Assets/Monsters/Magmor.webp',
  './Assets/Monsters/Aquilo.webp',
  './Assets/Monsters/Nébulo.webp',
  './Assets/Monsters/Sylvi.webp',
  './Assets/Monsters/Bronti.webp',
  './Assets/Monsters/Voltik.webp',
  './Assets/Monsters/Zaptor.webp',
  './Assets/Monsters/Terrak.webp',
  './Assets/Monsters/Granito.webp',
  './Assets/Monsters/Glacius.webp',
  './Assets/Monsters/Cryon.webp',
  './Assets/Cards/Icons/attack.svg',
  './Assets/Cards/Icons/defense.svg',
  './Assets/Cards/Icons/hp.svg',
  './Assets/Cards/Icons/speed.svg',
  './Assets/Cards/Icons/elemental.svg',
  './Assets/Cards/Icons/resistance.svg',
  './Assets/Cards/Elements/fire.svg',
  './Assets/Cards/Elements/water.svg',
  './Assets/Cards/Elements/nature.svg',
  './Assets/Cards/Elements/electric.svg',
  './Assets/Cards/Elements/earth.svg',
  './Assets/Cards/Elements/ice.svg',
  './Assets/Items/potion.svg',
  './Assets/Items/fusion-dust.svg',
  './Assets/Items/arena-ticket.svg',
  './Assets/Items/training-essence.svg',
  './Assets/Items/frame-pigment.svg',
  './Assets/Backgrounds/arena.svg',
  './Assets/Effects/impact.svg',
  './shared/team-transfer.js',
  './shared/engine.js',
  './shared/match-flow.js',
  './shared/data-store.js',
  './shared/betting.js',
  './data/monsters.json',
  './data/cards.json',
  './data/elements.json',
  './data/version.json',
  './data/protocol.json',
  './data/battle_effects.json',
  './data/abilities.json',
  './data/combat_rules.json'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => Promise.all(FILES.map(async file => {
    const request = new Request(new URL(file, self.registration.scope), { cache: 'reload' });
    const response = await fetch(request);
    if (!response.ok) throw new Error(`Failed to precache ${file}: ${response.status}`);
    await cache.put(request, response);
  }))));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('moncards-battle-') && key !== CACHE)
      .map(key => caches.delete(key))
  )));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const isAsset = new URL(event.request.url).pathname.includes('/Assets/');
  if (isAsset) {
    event.respondWith(fetch(event.request).then(response => {
      if (response.ok) {
        caches.open(CACHE).then(cache => cache.put(event.request, response.clone()));
        return response;
      }
      return caches.match(event.request).then(cached => cached || response);
    }).catch(() => caches.match(event.request)));
    return;
  }

  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request)
    .then(response => {
      if (response.ok) caches.open(CACHE).then(cache => cache.put(event.request, response.clone()));
      return response;
    })
    .catch(() => caches.match('./index.html'))));
});
