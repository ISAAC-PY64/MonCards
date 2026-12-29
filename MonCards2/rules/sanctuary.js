// O Santuário: terreno, construções, enfeites, humor dos monstros e preços. As mesmas contas valem no servidor, na tela e no
// mundo em 3D (mundo/src/s*.js). Tudo aqui é aparência e carinho: nada muda lutas, XP, energia nem prêmios.
// Medidas em metros do mundo: x cresce para a direita, z cresce para perto da câmera. `turn`: oitavos de volta (0 a 7).
(function (root) {
  'use strict';

  const Rooms = root.MC2Rooms || require('./rooms.js');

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
  // A Casa de nível 1 já vem com o Santuário: dela, só se pagam os níveis 2 e 3.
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
  // `walking`: quantos monstros cabem no Santuário só com a Clareira; cada terreno liberado abre lugar para mais `walkingPerLand`.
  // Com todos os terrenos são 8, o máximo já testado nos aparelhos (cada espécie em 3D ocupa memória).
  const LIMITS = freeze({ decor: 60, roads: 600, walking: 4, walkingPerLand: 1, levels: 3 });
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

  // Tudo é colocado numa grade de 1 metro (a tela encaixa; aqui só se confere se cabe). A cerca vai de um ponto da grade a
  // outro: 2 metros reta e, na diagonal, o bastante para cruzar 2 quadrados. Por isso as pontas sempre se encontram.
  const GRID = 1;
  const FENCE = [[1, 0], [1, -1], [0, 1], [1, 1], [1, 0], [1, -1], [0, 1], [1, 1]];
  const fenceEnds = item => { const [x, z] = FENCE[item.turn]; return [[item.x - x, item.z - z], [item.x + x, item.z + z]]; };
  function toFence(item, x, z) {
    const [[ax, az], [bx, bz]] = fenceEnds(item);
    const along = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
    return Math.hypot(x - ax - (bx - ax) * along, z - az - (bz - az) * along);
  }
  // Duas cercas podem se tocar nas pontas, no meio ou se cruzar; só não podem ficar uma em cima da outra.
  function fencesOverlap(one, other) {
    const [[ax, az], [bx, bz]] = fenceEnds(one);
    return [0, .25, .5, .75, 1].filter(k => toFence(other, ax + (bx - ax) * k, az + (bz - az) * k) < .3).length > 1;
  }
  // O tamanho da copa: a árvore fica longe o bastante para não cobrir a construção, e mais ainda quando está na frente dela.
  const CROWN = freeze({ carvalho: 2.6, cerejeira: 2.9, pinheiro: 1.8 });
  function tooClose(one, other) {
    const [a, b] = [defOf(one.kind), defOf(other.kind)];
    const far = Math.hypot(one.x - other.x, one.z - other.z);
    if (one.kind === 'cerca' && other.kind === 'cerca') return fencesOverlap(one, other);
    if (one.kind === 'cerca') return toFence(one, other.x, other.z) < (isBuilding(other.kind) ? b.r * .95 : b.r * .7) + .2;
    if (other.kind === 'cerca') return tooClose(other, one);
    const [tree, building] = CROWN[one.kind] ? [one, other] : [other, one];
    if (CROWN[tree.kind] && isBuilding(building.kind)) return far < CROWN[tree.kind] + defOf(building.kind).r * .8 + Math.max(0, Math.min(3, tree.z - building.z));
    return far < (a.r + b.r) * .88;
  }

  // Por que um lugar não serve: 'mato', 'agua', 'portal', 'objeto', 'arvore', ou null se serve.
  function blockedBy(sanctuary, kind, x, z, ignoreId = null, turn = 0) {
    const { r } = defOf(kind);
    if (depth(sanctuary.lands, x, z) < r * .7 + (isBuilding(kind) ? 1.2 : .4)) return 'mato';
    if (inWater(x, z, r * .85 + .3)) return 'agua';
    if (Math.hypot(x - PORTAL.x, z - PORTAL.z) < PORTAL.r + r * .9) return 'portal';
    const near = sanctuary.items.find(item => item.placed && item.id !== ignoreId && tooClose({ kind, x, z, turn }, item));
    return near ? (CROWN[near.kind] && isBuilding(kind) || CROWN[kind] && isBuilding(near.kind) ? 'arvore' : 'objeto') : null;
  }
  // Onde a peça encaixa quando a pessoa a leva até (x, z): na ponta de outra cerca que esteja perto ou no ponto da grade.
  function snap(sanctuary, kind, x, z, turn = 0, ignoreId = null) {
    const grid = { x: Math.round(x / GRID) * GRID + 0, z: Math.round(z / GRID) * GRID + 0 };
    if (kind !== 'cerca') return grid;
    let best = null;
    const [dx, dz] = FENCE[turn];
    for (const item of sanctuary.items) if (item.placed && item.kind === 'cerca' && item.id !== ignoreId) for (const [endX, endZ] of fenceEnds(item)) for (const side of [-1, 1]) {
      const spot = { x: round(endX + dx * side), z: round(endZ + dz * side) };
      const far = Math.hypot(spot.x - x, spot.z - z);
      if (far < .9 && far < (best?.far ?? 1) && !blockedBy(sanctuary, kind, spot.x, spot.z, ignoreId, turn)) best = { ...spot, far };
    }
    return best ? { x: best.x, z: best.z } : grid;
  }
  // Estradas: blocos de 1 metro, entre as linhas da grade; "3,-2" é o que vai de 3 a 4 em x e de -2 a -1 em z. São de graça:
  // só desenho no chão, para a pessoa fazer e desfazer à vontade.
  const ROADS = freeze([{ id: 'terra', name: 'Terra' }, { id: 'pedra', name: 'Pedra' }, { id: 'tabua', name: 'Tábuas' }]);
  const roadFits = (sanctuary, x, z) => depth(sanctuary.lands, x + .5, z + .5) > .4 && !inWater(x + .5, z + .5, .7) && Math.hypot(x + .5 - PORTAL.x, z + .5 - PORTAL.z) > 3.4;
  // Lugar livre mais perto de um ponto, ou null.
  function freeSpot(sanctuary, kind, x = 0, z = 1, ignoreId = null, turn = 0) {
    for (let far = 0; far < 46; far += .8) for (let step = 0, count = Math.max(1, Math.round(far * 5)); step < count; step++) {
      const angle = step / count * 2 * Math.PI;
      const spot = snap(sanctuary, kind, x + Math.cos(angle) * far, z + Math.sin(angle) * far, turn, ignoreId);
      if (!blockedBy(sanctuary, kind, spot.x, spot.z, ignoreId, turn)) return spot;
    }
    return null;
  }
  const round = value => Math.round(value * 10) / 10;

  // ---------- estado ----------
  // No começo, só mato, o lago, uma árvore e a Casa mais simples, vazia (pedido do dono, 29/12/2026).
  const HOME = freeze({ x: 6, z: 3 });
  const create = () => settle({ lands: [], next: 2, items: [{ id: 1, kind: 'carvalho', x: -9, z: 2.5, turn: 0, placed: true }], mood: {}, roads: {} });
  // Todos têm uma Casa: quem ainda não tinha recebe a de nível 1, no lugar livre mais perto. Sem lugar, ela fica guardada.
  function settle(sanctuary) {
    delete sanctuary.walk; // a escolha de quem ia ao Santuário deixou de existir (29/12/2026)
    if (!sanctuary.items.some(item => item.kind === 'casa')) {
      const spot = freeSpot(sanctuary, 'casa', HOME.x, HOME.z);
      sanctuary.items.push({ id: sanctuary.next++, kind: 'casa', ...(spot || { x: 0, z: 0 }), turn: 0, placed: Boolean(spot), level: 1, styles: ['1'], look: { level: 1, style: '1' } });
    }
    return Rooms.furnish(sanctuary);
  }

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
  // Os monstros ficam no Santuário sem a pessoa escolher (pedido do dono): primeiro a equipe, depois os de nível mais alto, até
  // onde couber. O que fazer quando ele encher ainda vai ser decidido.
  function walkers(state) {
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
    const spotFor = (sanctuary, kind, x, z, turn, id = null) => {
      if (![x, z].every(value => Number.isFinite(value) && Math.abs(value) < 100) || !Number.isInteger(turn) || turn < 0 || turn > 7) fail('Escolha outro lugar.');
      const spot = { x: round(x), z: round(z) };
      if (blockedBy(sanctuary, kind, spot.x, spot.z, id, turn)) fail('Aqui não cabe. Escolha outro lugar.');
      return spot;
    };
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

      // Com `x`, `z` e `turn`, a compra já sai no lugar escolhido; sem eles, vai para os guardados.
      'sanctuary.buy'(state, { kind, x, z, turn }) {
        const { sanctuary } = state;
        const def = typeof kind === 'string' && defOf(kind);
        if (!def) fail('Isso não está à venda.');
        const item = { id: sanctuary.next, kind, x: 0, z: 0, turn: 0, placed: false };
        if (x !== undefined) Object.assign(item, spotFor(sanctuary, kind, x, z, turn), { turn, placed: true });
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
        Object.assign(item, spotFor(state.sanctuary, item.kind, x, z, turn, id), { turn, placed: true });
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

      // `cells`: [x, z, tipo], ou [x, z, null] para tirar. Os que não cabem são ignorados.
      'sanctuary.roads'(state, { cells }) {
        const { sanctuary } = state;
        if (!Array.isArray(cells) || !cells.length || cells.length > LIMITS.roads) fail('Escolha outro lugar.');
        const roads = { ...sanctuary.roads };
        for (const cell of cells) {
          if (!Array.isArray(cell) || !Number.isInteger(cell[0]) || !Number.isInteger(cell[1]) || Math.abs(cell[0]) > 60 || Math.abs(cell[1]) > 60 || cell[2] !== null && !ROADS.some(road => road.id === cell[2])) fail('Escolha outro lugar.');
          const [x, z, kind] = cell;
          if (kind === null) delete roads[`${x},${z}`]; else if (roadFits(sanctuary, x, z)) roads[`${x},${z}`] = kind;
        }
        if (Object.keys(roads).length > LIMITS.roads) fail(`O Santuário aceita até ${LIMITS.roads} blocos de estrada.`);
        sanctuary.roads = roads;
        return {};
      },
      ...Rooms.actions(fail, pay),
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

  const api = { PRICES, BUILDINGS, STYLES, DECOR, LIMITS, MOOD, MOODS, LANDS, WATERS, PORTAL, defOf, isBuilding, openLands, depth, inWater, GRID, fenceEnds, blockedBy, snap, freeSpot, ROADS, roadFits, create, settle, moodOf, moodName, petsLeft, walkers, walkingLimit, landPrice, upgradePrice, actions, focused };
  root.MC2Sanctuary = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
