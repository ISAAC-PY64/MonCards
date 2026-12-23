// O site precisa de internet (login e servidor). Arquivos do site: rede primeiro, cache como reserva.
// Imagens em Assets/: cache primeiro. Pedidos a outros domínios (Supabase) não passam por aqui.
const CACHE = 'moncards-suite-v2.9.2';
const FILES = [
  './',
  './index.html',
  './privacidade.html',
  './style.css',
  './monster-cards.css',
  './battle.css',
  './config.js',
  './vendor/supabase.js',
  './monster-card.js',
  './js/backend.js',
  './js/app.js',
  './js/battle-particles.js',
  './js/battle-effects.js',
  './js/battle-animator.js',
  './js/battle.js',
  './js/dev-tools.js',
  './shared/economy.js',
  './shared/engine.js',
  './shared/progression.js',
  './shared/study-rewards.js',
  './shared/identity.js',
  './shared/discovery.js',
  './shared/game-actions.js',
  './shared/game-server.js',
  './shared/missions.js',
  './shared/memory-store.js',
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
  './Assets/Monsters/Polektor.webp',
  './Assets/Monsters/Costantheon.webp',
  './Assets/Monsters/Ignis-adulto.webp',
  './Assets/Cards/Monsters/Aquilo-1.webp',
  './Assets/Cards/Monsters/Nébulo-1.webp',
  './Assets/Cards/Monsters/Polektor-1.webp',
  './Assets/Cards/Monsters/Zaptor-1.webp',
  './Assets/Cards/Monsters/Aquilo-2.webp',
  './Assets/Cards/Monsters/Aquilo-3.webp',
  './Assets/Cards/Monsters/Nébulo-2.webp',
  './Assets/Cards/Monsters/Sylvi-1.webp',
  './Assets/Cards/Monsters/Bronti-1.webp',
  './Assets/Cards/Monsters/Ignis-1.webp',
  './Assets/Cards/Monsters/Magmor-1.webp',
  './Assets/Cards/Monsters/Terrak-1.webp',
  './Assets/Cards/Monsters/Glacius-1.webp',
  './Assets/Cards/Monsters/Granito-1.webp',
  './Assets/Cards/Monsters/Cryon-1.webp',
  './Assets/Cards/Monsters/Voltik-1.webp',
  './Assets/Cards/Monsters/Costantheon-1.webp',
  './Assets/Cards/Monsters/Costantheon-2.webp',
  './Assets/Cards/Monsters/Costantheon-3.webp',
  './Assets/Cards/Monsters/Ignis-2.webp',
  './Assets/Cards/Monsters/Magmor-2.webp',
  './Assets/Cards/Monsters/Sylvi-2.webp',
  './Assets/Cards/Monsters/Bronti-2.webp',
  './Assets/Cards/Monsters/Voltik-2.webp',
  './Assets/Cards/Monsters/Zaptor-2.webp',
  './Assets/Cards/Monsters/Terrak-2.webp',
  './Assets/Cards/Monsters/Granito-2.webp',
  './Assets/Cards/Monsters/Glacius-2.webp',
  './Assets/Cards/Monsters/Cryon-2.webp',
  './Assets/Cards/Monsters/Polektor-2.webp',
  './Assets/Cards/Monsters/Ignis-3.webp',
  './Assets/Cards/Monsters/Magmor-3.webp',
  './Assets/Cards/Monsters/Nébulo-3.webp',
  './Assets/Cards/Monsters/Sylvi-3.webp',
  './Assets/Cards/Monsters/Voltik-3.webp',
  './Assets/Cards/Monsters/Zaptor-3.webp',
  './Assets/Cards/Monsters/Terrak-3.webp',
  './Assets/Cards/Monsters/Granito-3.webp',
  './Assets/Cards/Monsters/Glacius-3.webp',
  './Assets/Cards/Monsters/Polektor-3.webp',
  './Assets/Cards/Monsters/Bronti-3.webp',
  './Assets/Cards/Monsters/Cryon-3.webp',
  './Assets/Backgrounds/campo-treino.webp',
  './Assets/Chests/basico.webp',
  './Assets/Chests/intermediario.webp',
  './Assets/Chests/avancado.webp',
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
  './Assets/Cards/Elements/normal.svg',
  './Assets/Effects/impact.svg',
  './data/monsters.json',
  './data/cards.json',
  './data/elements.json',
  './data/combat_rules.json',
  './data/abilities.json',
  './data/battle_effects.json',
  './data/discovery.json',
  './data/card_layout.json',
  './data/missions.json'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE)
    .then(cache => Promise.all(FILES.map(async file => {
      const request = new Request(new URL(file, self.registration.scope), { cache: 'reload' });
      const response = await fetch(request);
      if (!response.ok) throw new Error(`Failed to precache ${file}: ${response.status}`);
      await cache.put(request, response);
    })))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(
      keys.filter(key => key.startsWith('moncards-suite-') && key !== CACHE)
        .map(key => caches.delete(key))
    ))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== new URL(self.registration.scope).origin) return;

  const store = response => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(event.request, copy));
    }
    return response;
  };

  // Imagens: cache primeiro (a nova tentativa do site, com ?tentativa=N, também acha a cópia do
  // cache) e, se a rede falhar, mais uma tentativa antes de desistir.
  if (url.pathname.includes('/Assets/')) {
    event.respondWith(caches.match(event.request, { ignoreSearch: true }).then(cached => cached ||
      fetch(event.request).then(store).catch(() => fetch(event.request, { cache: 'reload' }).then(store))));
    return;
  }

  event.respondWith(fetch(event.request).then(store).catch(() =>
    caches.match(event.request).then(cached => cached ||
      (event.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});

// Toque numa notificação de desafio: volta para o MonCards aberto ou abre na seção Batalha.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './index.html', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    const open = windows.find(client => client.url.startsWith(self.registration.scope));
    if (open) {
      open.postMessage({ type: 'moncards-open-section', section: new URL(target).searchParams.get('secao') || 'inicio' });
      return open.focus();
    }
    return self.clients.openWindow(target);
  }));
});
