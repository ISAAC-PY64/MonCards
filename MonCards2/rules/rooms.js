// Os interiores do Santuário: cômodos, móveis, preços e onde cada coisa cabe. As mesmas contas valem no servidor, na tela e no
// mundo em 3D (mundo/src/s6comodos.js). É só aparência: nada muda lutas, XP, energia nem prêmios.
// Medidas em metros, com o zero no meio do cômodo: x para a direita, z para perto da câmera. `turn`: oitavos de volta, só pares.
(function (root) {
  'use strict';

  const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };

  // Um por construção que tem lado de dentro. `level`: nível em que dá para entrar (a tenda só existe no 2 do Acampamento).
  // `windows`: o que já faz parte da parede do fundo [centro, largura]; ali não cabe quadro. `first`: o que já está lá no começo
  // (a Casa, que todos têm desde o início, começa vazia: pedido do dono).
  const ROOMS = freeze([
    { id: 'casa', name: 'Sala da Casa', level: 1, w: 12, d: 10, windows: [[-3, 2], [3, 2]] },
    { id: 'moinho', name: 'Sala do Moinho', level: 1, w: 11, d: 10, windows: [[0, 2]], first: { kind: 'm-sacos', x: 4.25, z: -4 } },
    { id: 'treino', name: 'Salão de Treino', level: 1, w: 14, d: 11, windows: [[-4, 2.5], [4, 2.5]], first: { kind: 'm-tatame', x: 0, z: -.5 } },
    { id: 'acampamento', name: 'Dentro da Tenda', level: 2, w: 10, d: 9, windows: [], first: { kind: 'm-dormir', x: -3.75, z: -2.75 } }
  ]);

  // Móveis: quantos a pessoa quiser, até o limite, em qualquer cômodo. `room`: de que cômodo é o tema (sem ele, combina com todos).
  // `layer`: 'tapete' fica embaixo dos outros; 'parede', na parede do fundo; sem nada, no chão. `soft`: dá para pisar em cima.
  // Preços na mesma conta do Santuário (rules/sanctuary.js): o menor cabe num dia, e Brilhos só nos especiais, 1 para 10 de ouro.
  const FURNITURE = freeze([
    { id: 'm-tapete', name: 'Tapete redondo', w: 3, d: 3, layer: 'tapete', gold: 15 }, { id: 'm-passadeira', name: 'Tapete comprido', w: 4, d: 2, layer: 'tapete', gold: 15 },
    { id: 'm-vaso', name: 'Planta', w: 1, d: 1, gold: 10 }, { id: 'm-luminaria', name: 'Luminária', w: 1, d: 1, gold: 20 }, { id: 'm-mesa', name: 'Mesa', w: 2.5, d: 1.5, gold: 25 },
    { id: 'm-cadeira', name: 'Cadeira', w: 1, d: 1, gold: 10 }, { id: 'm-estante', name: 'Estante de livros', w: 2, d: 1, gold: 40 }, { id: 'm-bau', name: 'Baú de madeira', w: 1.5, d: 1, gold: 20 },
    { id: 'm-ninho', name: 'Cama de monstro', w: 2, d: 2, soft: true, gold: 25 }, { id: 'm-caixote', name: 'Caixote', w: 1, d: 1, gold: 5 }, { id: 'm-quadro', name: 'Quadro', w: 1.5, layer: 'parede', gold: 20 },
    { id: 'm-aquario', name: 'Aquário', w: 1.5, d: 1, brilhos: 5 }, { id: 'm-cristais', name: 'Luminária de cristal', w: 1, d: 1, brilhos: 4 },

    { id: 'm-cama', room: 'casa', name: 'Cama', w: 2, d: 3, gold: 50 }, { id: 'm-sofa', room: 'casa', name: 'Sofá', w: 3, d: 1.5, gold: 45 }, { id: 'm-lareira', room: 'casa', name: 'Lareira', w: 2.5, d: 1, gold: 90 },
    { id: 'm-armario', room: 'casa', name: 'Guarda-roupa', w: 2, d: 1, gold: 40 }, { id: 'm-fogao', room: 'casa', name: 'Fogão a lenha', w: 2, d: 1, gold: 50 }, { id: 'm-relogio', room: 'casa', name: 'Relógio de pêndulo', w: 1, d: 1, gold: 30 },
    { id: 'm-piano', room: 'casa', name: 'Piano', w: 2.5, d: 1.5, brilhos: 12 },

    { id: 'm-mo', room: 'moinho', name: 'Pedra de moer', w: 2.5, d: 2.5, gold: 90 }, { id: 'm-forno', room: 'moinho', name: 'Forno de pão', w: 2.5, d: 2, gold: 70 }, { id: 'm-bancada', room: 'moinho', name: 'Bancada de massas', w: 2.5, d: 1, gold: 30 },
    { id: 'm-sacos', room: 'moinho', name: 'Sacos de farinha', w: 1.5, d: 1, gold: 10 }, { id: 'm-barris', room: 'moinho', name: 'Barris', w: 1.5, d: 1, gold: 15 },
    { id: 'm-paes', room: 'moinho', name: 'Prateleira de pães', w: 2, layer: 'parede', gold: 25 }, { id: 'm-engrenagem', room: 'moinho', name: 'Engrenagens', w: 2, layer: 'parede', gold: 30 },

    { id: 'm-tatame', room: 'treino', name: 'Tatame', w: 4, d: 3, layer: 'tapete', gold: 20 }, { id: 'm-pancada', room: 'treino', name: 'Saco de pancada', w: 1.5, d: 1.5, gold: 35 }, { id: 'm-armas', room: 'treino', name: 'Suporte de armas', w: 2, d: 1, gold: 30 },
    { id: 'm-boneco', room: 'treino', name: 'Boneco de treino', w: 1.5, d: 1.5, gold: 25 }, { id: 'm-halteres', room: 'treino', name: 'Halteres', w: 1.5, d: 1, gold: 20 }, { id: 'm-gongo', room: 'treino', name: 'Gongo', w: 2, d: 1, gold: 60 },
    { id: 'm-flamula', room: 'treino', name: 'Flâmula', w: 1, layer: 'parede', gold: 15 }, { id: 'm-escudo', room: 'treino', name: 'Escudo e espadas', w: 1.5, layer: 'parede', gold: 25 }, { id: 'm-trofeu', room: 'treino', name: 'Troféu gigante', w: 1.5, d: 1.5, brilhos: 10 },

    { id: 'm-dormir', room: 'acampamento', name: 'Saco de dormir', w: 1.5, d: 2.5, gold: 15 }, { id: 'm-fogareiro', room: 'acampamento', name: 'Fogareiro', w: 1, d: 1, gold: 25 }, { id: 'm-mapa', room: 'acampamento', name: 'Mesa do mapa', w: 2, d: 1.5, gold: 35 },
    { id: 'm-mochila', room: 'acampamento', name: 'Mochila', w: 1, d: 1, gold: 10 }, { id: 'm-telescopio', room: 'acampamento', name: 'Telescópio', w: 1.5, d: 1.5, gold: 50 }, { id: 'm-violao', room: 'acampamento', name: 'Violão', w: 1, d: 1, gold: 25 },
    { id: 'm-luzinhas', room: 'acampamento', name: 'Cordão de luzes', w: 3, layer: 'parede', gold: 20 }, { id: 'm-globo', room: 'acampamento', name: 'Globo de estrelas', w: 1, d: 1, brilhos: 8 }
  ]);
  const LIMIT = 100;
  const STEP = .5;
  const DOOR = freeze({ w: 2.5, d: 1.5 }); // o chão da frente da porta, no meio da parede da câmera, fica livre

  const roomOf = id => ROOMS.find(room => room.id === id) || null;
  const pieceOf = kind => FURNITURE.find(item => item.id === kind) || null;
  const sizeOf = (kind, turn = 0) => { const { w, d = 0 } = pieceOf(kind); return turn % 4 ? { w: d, d: w } : { w, d }; };
  // Dá para entrar? Precisa ter a construção, colocada, no nível certo.
  const isOpen = (sanctuary, id) => { const room = roomOf(id); const item = sanctuary.items.find(other => other.kind === id); return Boolean(room && item?.placed && item.level >= room.level); };
  const inRoom = (sanctuary, id) => sanctuary.furniture.filter(item => item.room === id);

  // Por que um lugar não serve: 'parede', 'porta', 'janela', 'objeto', ou null se serve.
  function blockedBy(sanctuary, id, kind, x, z, ignoreId = null, turn = 0) {
    const room = roomOf(id);
    const { layer } = pieceOf(kind);
    const { w, d } = sizeOf(kind, turn);
    const over = (centerX, centerZ, otherW, otherD) => Math.abs(x - centerX) < (w + otherW) / 2 - .01 && Math.abs(z - centerZ) < (d + otherD) / 2 - .01;
    if (Math.abs(x) + w / 2 > room.w / 2 + .01 || layer !== 'parede' && Math.abs(z) + d / 2 > room.d / 2 + .01) return 'parede';
    if (layer === 'parede') { if (room.windows.some(([center, wide]) => Math.abs(x - center) < (w + wide) / 2 - .01)) return 'janela'; }
    else if (!layer && over(0, (room.d - DOOR.d) / 2, DOOR.w, DOOR.d)) return 'porta';
    const taken = inRoom(sanctuary, id).some(item => {
      if (item.id === ignoreId || pieceOf(item.kind).layer !== layer) return false;
      const size = sizeOf(item.kind, item.turn);
      return layer === 'parede' ? Math.abs(x - item.x) < (w + size.w) / 2 - .01 : over(item.x, item.z, size.w, size.d);
    });
    return taken ? 'objeto' : null;
  }
  // As bordas do móvel caem na grade de meio metro, e ele nunca sai do cômodo.
  function snap(id, kind, x, z, turn = 0) {
    const room = roomOf(id);
    const { w, d } = sizeOf(kind, turn);
    const fit = (value, size, total) => Math.max((size - total) / 2, Math.min((total - size) / 2, Math.round((value - size / 2) / STEP) * STEP + size / 2)) + 0;
    return { x: fit(x, w, room.w), z: pieceOf(kind).layer === 'parede' ? -room.d / 2 : fit(z, d, room.d) };
  }
  function freeSpot(sanctuary, id, kind, x = 0, z = 0, ignoreId = null, turn = 0) {
    for (let far = 0; far < 16; far += STEP) for (let step = 0, count = Math.max(1, Math.round(far * 8)); step < count; step++) {
      const angle = step / count * 2 * Math.PI;
      const spot = snap(id, kind, x + Math.cos(angle) * far, z + Math.sin(angle) * far, turn);
      if (!blockedBy(sanctuary, id, kind, spot.x, spot.z, ignoreId, turn)) return spot;
    }
    return null;
  }

  // Cada cômodo, menos a Casa, já vem com uma coisa só. Contas antigas recebem o mesmo, uma vez.
  // `shut`: os cômodos com a porta fechada; neles nenhum monstro entra.
  function furnish(sanctuary) {
    sanctuary.roads ||= {};
    sanctuary.shut ||= [];
    if (sanctuary.furniture) return sanctuary;
    sanctuary.furniture = ROOMS.filter(room => room.first).map(({ id, first }) => ({ id: sanctuary.next++, ...first, turn: 0, room: id }));
    return sanctuary;
  }

  function actions(fail, pay) {
    const pieceIn = (state, id) => state.sanctuary.furniture.find(item => item.id === id) || fail('Não encontramos isso nos seus móveis.');
    const spotFor = (state, kind, room, x, z, turn, id = null) => {
      if (typeof room !== 'string' || !isOpen(state.sanctuary, room)) fail('Este interior ainda não está aberto.');
      if (![x, z].every(value => Number.isFinite(value) && Math.abs(value) < 100) || ![0, 2, 4, 6].includes(turn) || pieceOf(kind).layer === 'parede' && turn) fail('Escolha outro lugar.');
      const spot = snap(room, kind, x, z, turn);
      if (blockedBy(state.sanctuary, room, kind, spot.x, spot.z, id, turn)) fail('Aqui não cabe. Escolha outro lugar.');
      return { ...spot, turn, room };
    };
    return {
      // Com `room`, a compra já sai no lugar escolhido; sem ele, vai para os guardados.
      'room.buy'(state, { kind, room, x, z, turn }) {
        const { sanctuary } = state;
        const def = typeof kind === 'string' && pieceOf(kind);
        if (!def) fail('Isso não está à venda.');
        if (!ROOMS.some(room => isOpen(sanctuary, room.id))) fail('Coloque uma construção com interior primeiro.');
        if (sanctuary.furniture.length >= LIMIT) fail(`Você pode ter até ${LIMIT} móveis.`);
        const place = room === undefined ? { x: 0, z: 0, turn: 0, room: null } : spotFor(state, kind, room, x, z, turn);
        pay(state, def.gold ?? def.brilhos, def.gold ? 'gold' : 'brilhos');
        const item = { id: sanctuary.next++, kind, ...place };
        sanctuary.furniture.push(item);
        return { id: item.id };
      },
      'room.place'(state, { id, room, x, z, turn }) {
        const item = pieceIn(state, id);
        Object.assign(item, spotFor(state, item.kind, room, x, z, turn, id));
        return { id };
      },
      'room.door'(state, { room, shut }) {
        const { sanctuary } = state;
        if (typeof room !== 'string' || !isOpen(sanctuary, room) || typeof shut !== 'boolean') fail('Este interior ainda não está aberto.');
        sanctuary.shut = [...sanctuary.shut.filter(id => id !== room), ...(shut ? [room] : [])];
        return { shut };
      },
      'room.store'(state, { id }) { pieceIn(state, id).room = null; return { id }; }
    };
  }

  const api = { ROOMS, FURNITURE, LIMIT, STEP, DOOR, roomOf, pieceOf, sizeOf, isOpen, inRoom, blockedBy, snap, freeSpot, furnish, actions };
  root.MC2Rooms = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
