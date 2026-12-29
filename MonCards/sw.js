// O site precisa de internet (login e servidor). Arquivos do site: rede primeiro, cache como reserva.
// Imagens em Assets/: cache primeiro. Pedidos a outros domínios (Supabase) não passam por aqui.
const CACHE = 'moncards-suite-v2.40.0';
// Sem './': um servidor que não entrega a página pela pasta (404) impediria a instalação inteira.
// Offline, esse endereço cai no index.html.
const FILES = [
  './index.html',
  './privacidade.html',
  './privacidade-en.html',
  './style.css',
  './monster-cards.css',
  './battle.css',
  './visual.css',
  './acesso-manha.css',
  './acesso-suave.css',
  './config.js',
  './vendor/supabase.js',
  './monster-card.js',
  './js/i18n-en.js',
  './js/i18n.js',
  './js/backend.js',
  './js/avisos.js',
  './js/sanctuary.js',
  './js/ligas.js',
  './js/amigos.js',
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
  './shared/ranking.js',
  './shared/notifications.js',
  './shared/game-actions.js',
  './shared/game-server.js',
  './shared/missions.js',
  './shared/memory-store.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './Assets/Fonts/nunito-latin.woff2',
  './Assets/Fonts/nunito-latin-ext.woff2',
  './Assets/Fonts/sansita-700-latin.woff2',
  './Assets/Fonts/sansita-700-latin-ext.woff2',
  './Assets/Fonts/sansita-800-latin.woff2',
  './Assets/Fonts/sansita-800-latin-ext.woff2',
  './Assets/Fonts/sansita-900-latin.woff2',
  './Assets/Fonts/sansita-900-latin-ext.woff2',
  './Assets/Fonts/barlow-500-latin.woff2',
  './Assets/Fonts/barlow-500-latin-ext.woff2',
  './Assets/Fonts/barlow-700-latin.woff2',
  './Assets/Fonts/barlow-700-latin-ext.woff2',
  './Assets/Fonts/barlow-condensed-800-italic-latin.woff2',
  './Assets/Fonts/barlow-condensed-800-italic-latin-ext.woff2',
  './Assets/UI/moeda.webp',
  './Assets/UI/brilhos.webp',
  './Assets/UI/medalha.webp',
  './Assets/UI/boneco-treino.webp',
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
  './Assets/Backgrounds/santuario.webp',
  './Assets/Backgrounds/arena-batalha.webp',
  './Assets/Backgrounds/fundo-desktop.webp',
  './Assets/Backgrounds/fundo-ipad.webp',
  './Assets/Backgrounds/fundo-celular.webp',
  './Assets/Characters/toby.webp',
  './Assets/Characters/toby-rosto.webp',
  './Assets/Characters/lina.webp',
  './Assets/Characters/lina-rosto.webp',
  './Assets/Characters/bento.webp',
  './Assets/Characters/bento-rosto.webp',
  './Assets/Characters/faisca.webp',
  './Assets/Characters/faisca-rosto.webp',
  './Assets/Eggs/basico.webp',
  './Assets/Eggs/basico-quebrado.webp',
  './Assets/Eggs/costantheon.webp',
  './Assets/Eggs/costantheon-quebrado.webp',
  './Assets/Eggs/cavalo.webp',
  './Assets/Eggs/cavalo-quebrado.webp',
  './Assets/Ornaments/flores.webp',
  './Assets/Ornaments/cogumelos.webp',
  './Assets/Ornaments/cerejeira.webp',
  './Assets/Ornaments/cristais.webp',
  './Assets/Ornaments/fogueira.webp',
  './Assets/Ornaments/fonte.webp',
  './Assets/Chests/basico.webp',
  './Assets/Chests/intermediario.webp',
  './Assets/Chests/avancado.webp',
  './Assets/Monsters/Terrak.webp',
  './Assets/Monsters/Granito.webp',
  './Assets/Monsters/Glacius.webp',
  './Assets/Monsters/Cryon.webp',
  './Assets/Cards/Effects/attack.webp',
  './Assets/Cards/Effects/fire.webp',
  './Assets/Cards/Effects/water.webp',
  './Assets/Cards/Effects/nature.webp',
  './Assets/Cards/Effects/electric.webp',
  './Assets/Cards/Effects/earth.webp',
  './Assets/Cards/Effects/ice.webp',
  './Assets/Cards/Effects/normal.webp',
  './Assets/Cards/Effects/defense.webp',
  './Assets/Cards/Effects/hp.webp',
  './Assets/Cards/Effects/speed.webp',
  './Assets/Cards/Effects/elemental.webp',
  './Assets/Cards/Effects/resistance.webp',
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
  './data/missions.json',
  './data/characters.json'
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

  // no-cache: sempre pergunta ao servidor se o arquivo mudou. Sem isso, o navegador podia juntar uma
  // página antiga, guardada por ele, com arquivos novos (o GitHub Pages manda guardar por 10 minutos).
  event.respondWith(fetch(new Request(event.request, event.request.cache === 'default' || event.request.mode === 'navigate' ? { cache: 'no-cache' } : {})).then(store).catch(() =>
    caches.match(event.request).then(cached => cached ||
      (event.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});

// Notificação enviada pelo servidor (supabase/functions/game/push.ts). O iOS cancela a inscrição de
// quem recebe e não mostra nada, então sempre aparece alguma coisa.
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data?.json() || {}; } catch { /* conteúdo inesperado: mostra o aviso genérico */ }
  event.waitUntil(self.registration.showNotification(data.title || 'MonCards', {
    body: data.body || 'Você tem uma novidade no MonCards.',
    tag: data.tag,
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    data: { url: `../MonCards2/index.html?secao=${encodeURIComponent(data.section || 'inicio')}` }
  }));
});

// Toque numa notificação: volta para o MonCards aberto ou abre na seção indicada.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '../MonCards2/index.html', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    const open = windows.find(client => client.url.startsWith(new URL('./', target).href));
    if (open) {
      open.postMessage({ type: 'moncards-open-section', section: new URL(target).searchParams.get('secao') || 'inicio' });
      return open.focus();
    }
    return self.clients.openWindow(target);
  }));
});
