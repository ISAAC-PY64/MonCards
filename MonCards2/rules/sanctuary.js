// O Santuário: terreno, construções, enfeites, humor dos monstros e preços. As mesmas contas valem no servidor, na tela e no
// mundo em 3D (mundo/src/s*.js). Tudo aqui é aparência e carinho: nada muda lutas, XP, energia nem prêmios.
// Medidas em metros do mundo: x cresce para a direita, z cresce para perto da câmera. `turn`: oitavos de volta (0 a 7).
(function (root) {
  'use strict';

  const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };

  // ---------- PREÇOS (o dono deixou a escolha com o Claude em 28/12/2026) ----------
  // Ouro para o que se constrói; Brilhos só para o que é pura aparência (outras versões e enfeites especiais), perto de 1 para 10.
  // A conta: 30 minutos de foco num dia dão 15 de ouro, mais 10 da missão. Assim, a primeira construção sai em 1 ou 2 dias, há
  // sempre algo pequeno ao alcance, e tudo leva perto de 3 meses para quem foca 1 hora por dia (gastando 70% do ouro aqui).
  const PRICES = freeze({
    // Cada terreno novo custa mais que o anterior, em qualquer ordem.
    lands: [80, 120, 160, 200],
    // Outra versão de uma construção, em Brilhos.
    style: 15
  });
  // Construções: uma de cada. `price`: ouro para comprar (nível 1) e para chegar aos níveis 2 e 3. `r`: raio que ocupam.
  const BUILDINGS = freeze([
    { id: 'poco', name: 'Poço', r: 1.9, price: [50, 80, 120] },
    { id: 'horta', name: 'Horta', r: 3, price: [60, 100, 150] },
    { id: 'acampamento', name: 'Acampamento', r: 3.1, price: [60, 100, 150] },
    { id: 'fonte', name: 'Fonte', r: 2.7, price: [80, 130, 200] },
    { id: 'treino', name: 'Centro de treinamento', r: 3.7, price: [100, 150, 220] },
    { id: 'casa', name: 'Casa', r: 3.8, price: [120, 180, 250] },
    { id: 'moinho', name: 'Moinho', r: 3.3, price: [140, 200, 280] }
  ]);
  const STYLES = freeze([{ id: '1', name: 'Clássica' }, { id: '2', name: 'Real' }, { id: '3', name: 'Encantada' }]);
  // Enfeites: quantos a pessoa quiser, até o limite. Preço em ouro (`gold`) ou em Brilhos (`brilhos`).
  const DECOR = freeze([
    { id: 'arbusto', name: 'Arbusto', r: .8, gold: 10 }, { id: 'flores', name: 'Canteiro de flores', r: 1, gold: 10 }, { id: 'pedras', name: 'Pedras', r: .9, gold: 5 },
    { id: 'cerca', name: 'Cerca', r: 1.1, gold: 5 }, { id: 'cogumelos', name: 'Cogumelos', r: .8, gold: 10 }, { id: 'carvalho', name: 'Carvalho', r: 1.2, gold: 20 },
    { id: 'pinheiro', name: 'Pinheiro', r: 1.1, gold: 20 }, { id: 'banco', name: 'Banco', r: 1, gold: 20 }, { id: 'poste', name: 'Poste de luz', r: .5, gold: 20 },
    { id: 'cerejeira', name: 'Cerejeira', r: 1.2, brilhos: 4 }, { id: 'bandeira', name: 'Bandeira', r: .5, brilhos: 3 }, { id: 'cristal', name: 'Cristal', r: .8, brilhos: 5 }
  ]);
  // `walking`: quantos monstros passeiam ao mesmo tempo só com a Clareira; cada terreno liberado leva mais `walkingPerLand`.
  // Com todos os terrenos são 8, o máximo já testado nos aparelhos (cada espécie em 3D ocupa memória).
  const LIMITS = freeze({ decor: 60, walking: 4, walkingPerLand: 1, levels: 3 });
  // Humor de 0 a 100. Nunca fica triste: sem visitas, só volta devagar até a saudade (`floor`).
  const MOOD = freeze({ start: 60, floor: 30, perDay: 10, pet: 8, petsPerDay: 3, focusMinutes: 5 });
  const MOODS = freeze([{ id: 'radiante', name: 'Radiante', from: 85 }, { id: 'feliz', name: 'Feliz', from: 65 }, { id: 'tranquilo', name: 'Tranquilo', from: 45 }, { id: 'saudade', name: 'Com saudade', from: 0 }]);

  // ---------- terreno ----------
  const LANDS = freeze([
    { id: 'inicio', name: 'Clareira', x: 0, z: 0, r: 15 },
    { id: 'campo', name: 'Campo Florido', x: 24, z: -3, r: 13 },
    { id: 'bosque', name: 'Bosque Sombreado', x: -24, z: -4, r: 13 },
    { id: 'cachoeira', name: 'Vale da Cachoeira', x: 0, z: -25, r: 13 },
    { id: 'jardim', name: 'Jardim das Cerejeiras', x: 0, z: 25, r: 13 }
  ]);
  const WATERS = freeze([{ land: 'inicio', x: 7.4, z: -5.6, a: 5, b: 3.9 }, { land: 'cachoeira', x: 0, z: -32.5, a: 5.4, b: 3.4 }]);
  const PORTAL = freeze({ x: -4.6, z: -9.4, r: 3 });

  const defOf = kind => BUILDINGS.find(item => item.id === kind) || DECOR.find(item => item.id === kind) || null;
  const isBuilding = kind => BUILDINGS.some(item => item.id === kind);
  const openLands = lands => LANDS.filter(land => land.id === 'inicio' || lands.includes(land.id));
  // Quantos metros faltam até o mato, contando todos os terrenos abertos (negativo: está fora).
  const depth = (lands, x, z) => Math.max(...openLands(lands).map(land => land.r - Math.hypot(x - land.x, z - land.z)));
  const inWater = (x, z, margin = 0) => WATERS.some(water => Math.hypot((x - water.x) / (water.a + margin), (z - water.z) / (water.b + margin)) < 1);

  // Por que um lugar não serve: 'mato', 'agua', 'portal', 'objeto', ou null se serve.
  function blockedBy(sanctuary, kind, x, z, ignoreId = null) {
    const { r } = defOf(kind);
    if (depth(sanctuary.lands, x, z) < r * .7 + .4) return 'mato';
    if (inWater(x, z, r * .85 + .3)) return 'agua';
    if (Math.hypot(x - PORTAL.x, z - PORTAL.z) < PORTAL.r + r * .9) return 'portal';
    if (sanctuary.items.some(item => item.placed && item.id !== ignoreId && Math.hypot(x - item.x, z - item.z) < (defOf(item.kind).r + r) * .88)) return 'objeto';
    return null;
  }
  // Lugar livre mais perto de um ponto, ou null.
  function freeSpot(sanctuary, kind, x = 0, z = 1, ignoreId = null) {
    for (let far = 0; far < 46; far += .8) for (let step = 0, count = Math.max(1, Math.round(far * 5)); step < count; step++) {
      const angle = step / count * 2 * Math.PI;
      const spot = { x: round(x + Math.cos(angle) * far), z: round(z + Math.sin(angle) * far) };
      if (!blockedBy(sanctuary, kind, spot.x, spot.z, ignoreId)) return spot;
    }
    return null;
  }
  const round = value => Math.round(value * 10) / 10;

  // ---------- estado ----------
  // No começo, só mato, o lago e uma árvore.
  const create = () => ({ lands: [], next: 2, items: [{ id: 1, kind: 'carvalho', x: -9, z: 2.5, turn: 0, placed: true }], walk: null, mood: {} });

  const daysBetween = (from, to) => Math.max(0, Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000));
  function moodOf(sanctuary, instanceId, today) {
    const saved = sanctuary.mood[instanceId];
    if (!saved) return MOOD.start;
    return Math.max(Math.min(saved.v, MOOD.floor), saved.v - MOOD.perDay * daysBetween(saved.day, today));
  }
  const moodName = value => MOODS.find(mood => value >= mood.from);
  function addMood(sanctuary, instanceId, amount, today, pets = 0) {
    const saved = sanctuary.mood[instanceId];
    const used = saved?.day === today ? saved.pets : 0;
    sanctuary.mood[instanceId] = { v: Math.min(100, moodOf(sanctuary, instanceId, today) + amount), day: today, pets: used + pets };
  }
  const petsLeft = (sanctuary, instanceId, today) => { const saved = sanctuary.mood[instanceId]; return MOOD.petsPerDay - (saved?.day === today ? saved.pets : 0); };
  const walkingLimit = sanctuary => LIMITS.walking + LIMITS.walkingPerLand * sanctuary.lands.length;
  // Quem passeia: os escolhidos ou, sem escolha, a equipe e depois os de nível mais alto. Quem passa do limite espera na
  // lista e volta quando um terreno novo é liberado.
  function walkers(state) {
    const { walk } = state.sanctuary;
    if (walk) return walk.map(id => state.monsters.find(monster => monster.instanceId === id)).filter(Boolean).slice(0, walkingLimit(state.sanctuary));
    const inTeam = monster => state.team.includes(monster.instanceId);
    return [...state.monsters].sort((a, b) => inTeam(b) - inTeam(a) || b.level - a.level).slice(0, walkingLimit(state.sanctuary));
  }
  const landPrice = sanctuary => PRICES.lands[sanctuary.lands.length] ?? null;
  const upgradePrice = item => BUILDINGS.find(entry => entry.id === item.kind)?.price[item.level] ?? null;

  // ---------- ações (rules/game.js as junta às outras) ----------
  function actions(fail) {
    const pay = (state, amount, currency) => {
      const missing = amount - state[currency];
      if (missing > 0) fail(currency === 'gold' ? `Faltam ${missing} de ouro para isso.` : `Faltam ${missing} Brilhos para isso.`);
      state[currency] -= amount;
    };
    const itemOf = (state, id) => state.sanctuary.items.find(item => item.id === id) || fail('Não encontramos isso no seu Santuário.');
    const buildingOf = (state, id) => { const item = itemOf(state, id); if (!isBuilding(item.kind)) fail('Só as construções podem ser aprimoradas.'); return item; };
    const monsterOf = (state, id) => state.monsters.find(monster => monster.instanceId === id) || fail('Monstro não encontrado.');
    return {
      'sanctuary.land'(state, { id }) {
        const { sanctuary } = state;
        const land = LANDS.find(item => item.id === id && item.id !== 'inicio');
        if (!land) fail('Terreno não encontrado.');
        if (sanctuary.lands.includes(id)) fail('Este terreno já é seu.');
        pay(state, landPrice(sanctuary), 'gold');
        sanctuary.lands.push(id);
        return { land: id };
      },

      // O que é comprado vai para os guardados; a pessoa escolhe o lugar em seguida.
      'sanctuary.buy'(state, { kind }) {
        const { sanctuary } = state;
        const def = typeof kind === 'string' && defOf(kind);
        if (!def) fail('Isso não está à venda.');
        const item = { id: sanctuary.next, kind, x: 0, z: 0, turn: 0, placed: false };
        if (isBuilding(kind)) {
          if (sanctuary.items.some(other => other.kind === kind)) fail('Você já tem esta construção.');
          pay(state, def.price[0], 'gold');
          Object.assign(item, { level: 1, styles: ['1'], look: { level: 1, style: '1' } });
        } else {
          if (sanctuary.items.filter(other => !isBuilding(other.kind)).length >= LIMITS.decor) fail(`O Santuário aceita até ${LIMITS.decor} enfeites.`);
          pay(state, def.gold ?? def.brilhos, def.gold ? 'gold' : 'brilhos');
        }
        sanctuary.next++;
        sanctuary.items.push(item);
        return { id: item.id };
      },

      'sanctuary.place'(state, { id, x, z, turn }) {
        const item = itemOf(state, id);
        if (![x, z].every(value => Number.isFinite(value) && Math.abs(value) < 100) || !Number.isInteger(turn) || turn < 0 || turn > 7) fail('Escolha outro lugar.');
        const spot = { x: round(x), z: round(z) };
        if (blockedBy(state.sanctuary, item.kind, spot.x, spot.z, id)) fail('Aqui não cabe. Escolha outro lugar.');
        Object.assign(item, spot, { turn, placed: true });
        return { id };
      },
      'sanctuary.store'(state, { id }) { itemOf(state, id).placed = false; return { id }; },

      'sanctuary.upgrade'(state, { id }) {
        const item = buildingOf(state, id);
        const price = upgradePrice(item);
        if (price === null) fail('Esta construção já está no nível máximo.');
        pay(state, price, 'gold');
        item.level++;
        item.look = { ...item.look, level: item.level };
        return { id, level: item.level };
      },
      'sanctuary.style'(state, { id, style }) {
        const item = buildingOf(state, id);
        if (!STYLES.some(other => other.id === style)) fail('Versão não encontrada.');
        if (item.styles.includes(style)) fail('Você já tem esta versão.');
        pay(state, PRICES.style, 'brilhos');
        item.styles.push(style);
        item.look = { ...item.look, style };
        return { id, style };
      },
      // Qualquer nível já alcançado e qualquer versão já comprada podem ser usados, quando a pessoa quiser.
      'sanctuary.look'(state, { id, level, style }) {
        const item = buildingOf(state, id);
        if (!Number.isInteger(level) || level < 1 || level > item.level || !item.styles.includes(style)) fail('Você ainda não tem esta aparência.');
        item.look = { level, style };
        return { id };
      },

      'sanctuary.walk'(state, { ids }) {
        const limit = walkingLimit(state.sanctuary);
        if (!Array.isArray(ids) || ids.length > limit || new Set(ids).size !== ids.length) fail(`Até ${limit} monstros passeiam ao mesmo tempo.`);
        ids.forEach(id => monsterOf(state, id));
        state.sanctuary.walk = [...ids];
        return {};
      },
      // Carinho não tem limite; só os primeiros do dia melhoram o humor.
      'sanctuary.pet'(state, { id }, ctx) {
        monsterOf(state, id);
        const counts = petsLeft(state.sanctuary, id, ctx.today) > 0;
        if (counts) addMood(state.sanctuary, id, MOOD.pet, ctx.today, 1);
        return { id, counts, mood: moodOf(state.sanctuary, id, ctx.today) };
      }
    };
  }
  // Focar deixa todos mais felizes.
  function focused(state, minutes, today) {
    const amount = Math.floor(minutes / MOOD.focusMinutes);
    if (amount) for (const monster of state.monsters) addMood(state.sanctuary, monster.instanceId, amount, today);
  }

  const api = { PRICES, BUILDINGS, STYLES, DECOR, LIMITS, MOOD, MOODS, LANDS, WATERS, PORTAL, defOf, isBuilding, openLands, depth, inWater, blockedBy, freeSpot, create, moodOf, moodName, petsLeft, walkers, walkingLimit, landPrice, upgradePrice, actions, focused };
  root.MC2Sanctuary = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
