'use strict';

let generatedTeamCode = '';
let selectedMonsterInstanceId = null;

function specimenById(id) {
  return S.monsters.find(monster => monster.instanceId === id) ||
    S.monsters.find(monster => (monster.monsterId || monster.id) === id);
}

function monsterCardByInstance(monster, size = 'medium', options = {}) {
  const speciesId = monster.monsterId || monster.id;
  const definition = def(speciesId);
  const ability = C.abilities.find(item => item.monsterId === speciesId) || definition.ability;
  return MonCardsMonsterCard.render({
    monster,
    definition,
    ability,
    stats: stats(monster),
    description: `${definition.name} é uma espécie do elemento ${definition.element}, com função ${definition.role.toLowerCase()}.`
  }, size, options);
}

function monsterCollectionEntry(monster) {
  const slots = monster.level >= 30 ? 3 : monster.level >= 15 ? 2 : monster.level >= 5 ? 1 : 0;
  const requiredXp = xpNeed(monster.level);
  const progress = monster.level >= 50
    ? 100
    : Math.max(0, Math.min(100, monster.xp / requiredXp * 100));
  const progressLabel = monster.level >= 50 ? 'Nível máximo' : `${monster.xp}/${requiredXp} XP`;
  return `<div class="monster-collection-entry ${cosmeticClass()}">
    <div class="collection-monster-card">
      ${monsterCardByInstance(monster, 'small', { selectionId: monster.instanceId })}
      <span class="equipped-card-count">Cartas equipadas: ${(monster.equipment || []).length}/${slots}</span>
    </div>
    <div class="panel monster-entry-actions">
      <label><input style="width:auto" type="checkbox" data-active="${esc(monster.instanceId)}" ${monster.active ? 'checked' : ''}> Equipe ativa</label>
      <div class="monster-progression">
        <div class="bar" role="progressbar" aria-label="Progresso para o próximo nível" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><i style="width:${progress}%"></i></div>
        <small>${esc(progressLabel)}</small>
      </div>
      <small>${slots} espaço(s) para cartas</small>
    </div>
  </div>`;
}

function renderMonstersAndEggs() {
  const egg = C.discovery.eggs.basic;
  const active = S.monsters.filter(monster => monster.active);
  const activeTeamCards = active.map(monster => monsterCardByInstance(
    monster,
    'small',
    { selectionId: monster.instanceId }
  )).join('');
  return `<h1>Monstros e descobertas</h1>
    <div class="panel"><h2>Equipe ativa (${active.length}/3)</h2><p>Ative até três exemplares distintos para exportar uma equipe ao MonCards Battle.</p>
      <div class="monster-active-team-grid">${activeTeamCards || '<p class="muted">Nenhum monstro ativo.</p>'}</div>
      <button class="btn gold" data-export-team ${active.length === 3 ? '' : 'disabled'}>Gerar código da equipe</button>
      <textarea id="teamCodeOutput" rows="5" readonly aria-label="Código da equipe" placeholder="O código aparecerá aqui após gerar a equipe." ${generatedTeamCode ? '' : 'hidden'}>${esc(generatedTeamCode)}</textarea>
      <button class="btn alt" id="copyTeamCode" ${generatedTeamCode ? '' : 'hidden'}>Copiar código</button>
    </div>
    <h2>Minha coleção de monstros</h2>
    <div class="monster-collection-grid">${S.monsters.map(monsterCollectionEntry).join('') || '<p class="panel">Nenhum monstro descoberto.</p>'}</div>
    <div class="panel"><h2>Loja de ovos</h2><p>Ovo básico: ${egg.price} moedas.</p>
      <p>Ovos básicos: <b>${S.eggs.basic || 0}</b></p>
      <div class="row"><button class="btn" data-buy-egg="basic" ${S.profile.coins < egg.price ? 'disabled' : ''}>Comprar ovo</button>
      <button class="btn alt" data-open-egg="basic" ${!S.eggs.basic || S.pendingDiscovery ? 'disabled' : ''}>Abrir ovo</button></div>
      <label>Tratamento de duplicatas</label><select id="duplicatePolicy"><option value="keep" ${(S.settings.duplicatePolicy || egg.duplicatePolicy) === 'keep' ? 'selected' : ''}>Manter outro exemplar</option><option value="coins" ${(S.settings.duplicatePolicy || egg.duplicatePolicy) === 'coins' ? 'selected' : ''}>Converter em moedas (${egg.duplicateCoins})</option></select>
    </div>
    <div class="panel"><h2>Histórico de descobertas</h2>${S.discoveryHistory.map(item => `<p><b>${esc(item.speciesId)}</b> · ${new Date(item.createdAt).toLocaleString('pt-BR')} · ${item.duplicateConverted ? 'duplicata convertida' : 'exemplar recebido'}</p>`).join('') || '<small>Nenhuma descoberta ainda.</small>'}</div>`;
}

function visibleCollectionCards() {
  const rarities = ['Todos', 'Bronze', 'Prata', 'Ouro'];
  const categories = ['Todos', ...new Set(C.cards.map(card => card.category))];
  const elements = ['Todos', 'Universal', ...new Set(C.cards.filter(card => card.compatibility !== 'universal').map(card => card.compatibility))];
  const visible = S.collection.map((id, index) => ({ card: cardDef(id), index }))
    .filter(item => item.card &&
      (cardFilter.rarity === 'Todos' || item.card.rarity === cardFilter.rarity) &&
      (cardFilter.category === 'Todos' || item.card.category === cardFilter.category) &&
      (cardFilter.element === 'Todos' || (cardFilter.element === 'Universal'
        ? item.card.compatibility === 'universal'
        : item.card.compatibility === cardFilter.element)));
  return { rarities, categories, elements, visible };
}

function renderCardsWithSpecimens() {
  const { rarities, categories, elements, visible } = visibleCollectionCards();
  return `<h1>Coleção</h1>
    <h2>Monstros</h2>
    <div class="monster-collection-grid">${S.monsters.map(monsterCollectionEntry).join('') || '<p class="panel">Nenhum monstro na coleção.</p>'}</div>
    <div class="collection-effect-cards">
      <h2>Cartas de efeito</h2>
      <p class="muted">Toque em um monstro para ver a carta e escolher quais efeitos equipar.</p>
    <div class="panel"><h2>Filtros</h2><div class="row">
      <div><label>Raridade</label><select id="cardRarity">${rarities.map(value => `<option ${cardFilter.rarity === value ? 'selected' : ''}>${value}</option>`).join('')}</select></div>
      <div><label>Categoria</label><select id="cardCategory">${categories.map(value => `<option ${cardFilter.category === value ? 'selected' : ''}>${value}</option>`).join('')}</select></div>
      <div><label>Elemento</label><select id="cardElement">${elements.map(value => `<option ${cardFilter.element === value ? 'selected' : ''}>${value}</option>`).join('')}</select></div>
    </div></div>
    <div class="effect-card-collection-grid">${visible.map(item => cardVisual(item.card, item.index)).join('') || '<p class="panel">Nenhuma carta corresponde aos filtros atuais.</p>'}</div>
    </div>`;
}

function equipmentCardChoice(card, actionAttributes, buttonLabel) {
  const bonus = Object.entries(card.bonus || {}).map(([key, value]) =>
    `+${value} ${({ attack: 'ATQ', defense: 'DEF', hp: 'HP', speed: 'VEL', elementDamage: 'Dano elemental', resistance: 'Resistência' })[key] || key}`
  ).join(' · ');
  return `<article class="card ${esc(card.rarity)} equipment-card-choice">
    <div class="card-head"><span>${esc(card.category)}</span><small>${esc(card.rarity)}</small></div>
    <div class="card-art"><img src="./Assets/${esc(card.image)}" alt=""></div>
    <h3>${esc(card.name)}</h3><div class="card-bonus">${esc(bonus)}</div>
    <p>${esc(card.description)}</p><button class="btn alt" type="button" ${actionAttributes}>${buttonLabel}</button>
  </article>`;
}

function monsterEquipmentOptions(monster) {
  const slots = monster.level >= 30 ? 3 : monster.level >= 15 ? 2 : monster.level >= 5 ? 1 : 0;
  const equipped = monster.equipment || [];
  const compatible = (card) => card.compatibility === 'universal' ||
    card.compatibility === def(monster.monsterId || monster.id).element;
  // Os filtros da aba Coleção não se aplicam aqui: o modal mostra todas as cartas compatíveis.
  const available = S.collection
    .map((id, index) => ({ card: cardDef(id), index }))
    .filter(item => item.card && compatible(item.card));
  const canEquip = equipped.length < slots;
  return `<section class="monster-equipment-options" aria-label="Cartas de efeito">
    <h2>Cartas de efeito</h2>
    <p>Cartas equipadas: ${equipped.length}/${slots}</p>
    ${!slots ? '<p class="muted">O primeiro espaço é liberado no nível 5.</p>' : ''}
    <div class="equipment-card-grid">${available.map(item => equipmentCardChoice(
      item.card,
      `data-equip-card-index="${item.index}" data-monster-instance="${esc(monster.instanceId)}" ${canEquip ? '' : 'disabled'}`,
      'Equipar'
    )).join('') || '<p class="panel">Não há cartas compatíveis disponíveis.</p>'}</div>
    ${equipped.length ? `<h3>Equipadas</h3><div class="equipment-card-grid">${equipped.map((id, index) => {
      const card = cardDef(id);
      return card ? equipmentCardChoice(card,
        `data-unequip-card-index="${index}" data-monster-instance="${esc(monster.instanceId)}"`,
        'Desequipar'
      ) : '';
    }).join('')}</div>` : ''}
  </section>`;
}

function equipCollectionCard(instanceId, index) {
  const monster = specimenById(instanceId);
  const cardId = S.collection[index];
  const card = cardDef(cardId);
  if (!monster || !card) return toast('Esta carta não está mais disponível.');
  const slots = monster.level >= 30 ? 3 : monster.level >= 15 ? 2 : monster.level >= 5 ? 1 : 0;
  if ((monster.equipment || []).length >= slots) return toast('Não há espaço livre neste monstro.');
  if (card.compatibility !== 'universal' &&
    card.compatibility !== def(monster.monsterId || monster.id).element) {
    return toast('Esta carta não combina com o elemento do monstro.');
  }
  monster.equipment = monster.equipment || [];
  monster.equipment.push(cardId);
  S.collection.splice(index, 1);
  generatedTeamCode = '';
  log('Carta equipada', `${card.name} em ${def(monster.monsterId || monster.id).name}`);
  save();
  render();
}

function renderDecksWithEditing() {
  return `<h1>Baralhos e cartões</h1><div class="two">
    <form class="panel" id="deckForm"><h2>Novo baralho</h2><label>Nome</label><input name="name" required maxlength="60"><label>Categoria</label><select name="category"><option>Idioma</option><option>Estudo geral</option><option>Ciências</option><option>História</option><option>Matemática</option><option>Outro</option></select><button class="btn">Criar baralho</button></form>
    <form class="panel" id="cardForm"><h2>Novo cartão</h2><label>Baralho</label><select name="deckId" required>${S.decks.map(deck => `<option value="${esc(deck.id)}">${esc(deck.name)}</option>`).join('')}</select><label>Frente / termo</label><textarea name="front" required></textarea><label>Verso / resposta</label><textarea name="back" required></textarea><button class="btn">Adicionar cartão</button></form>
    </div><div class="grid">${S.decks.map(deck => `<article class="panel"><h3>${esc(deck.name)}</h3><small>${esc(deck.category)} · ${S.flashcards.filter(card => card.deckId === deck.id).length} cartões</small><div class="row"><button class="btn alt" data-study-deck="${esc(deck.id)}">Estudar</button><button class="btn alt" data-edit-deck="${esc(deck.id)}">Editar</button><button class="btn danger" data-delete-deck="${esc(deck.id)}">Excluir</button></div></article>`).join('') || '<p class="panel">Nenhum baralho cadastrado.</p>'}</div>
    <div class="panel"><h2>Gerenciar cartões</h2>${S.flashcards.map(card => `<div class="row"><div><b>${esc(card.front)}</b><small> — ${esc(card.back)}</small></div><button class="btn alt" data-edit-card="${esc(card.id)}">Editar</button><button class="btn danger" data-delete-card="${esc(card.id)}">Excluir</button></div>`).join('') || '<small>Nenhum cartão cadastrado.</small>'}</div>`;
}

function removeEquipment(instanceId, cardId) {
  const monster = specimenById(instanceId);
  if (!monster) return;
  generatedTeamCode = '';
  const index = (monster.equipment || []).indexOf(cardId);
  if (index < 0) return;
  monster.equipment.splice(index, 1);
  S.collection.push(cardId);
  log('Carta removida', `${cardDef(cardId)?.name || cardId} de ${def(monster.monsterId || monster.id).name}`);
  save();
  render();
}

function buyEgg(type) {
  try {
    const price = MonCardsDiscovery.buyEgg(S, type, C.discovery);
    log('Ovo comprado', `${type} · ${price} moedas`);
    save();
    render();
    toast('Ovo adicionado ao inventário.');
  } catch (error) {
    toast(error.message);
  }
}

function persistDiscoveryState() {
  let localStorageError = null;
  try {
    localStorage.setItem('moncards-save', JSON.stringify(S));
  } catch (error) {
    localStorageError = error;
  }

  if (!('indexedDB' in window)) {
    if (localStorageError) throw localStorageError;
    return Promise.resolve(null);
  }

  return new Promise((resolve, reject) => {
    let request;
    try {
      request = indexedDB.open('MonCardsDB', 1);
    } catch (error) {
      reject(error);
      return;
    }

    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('save')) request.result.createObjectStore('save');
    };
    request.onerror = () => reject(request.error || new Error('Falha ao abrir o armazenamento IndexedDB.'));
    request.onblocked = () => reject(new Error('O armazenamento IndexedDB está bloqueado por outra aba.'));
    request.onsuccess = () => {
      const database = request.result;
      let transaction;
      try {
        transaction = database.transaction('save', 'readwrite');
        transaction.objectStore('save').put(S, 'main');
      } catch (error) {
        database.close();
        reject(error);
        return;
      }
      transaction.oncomplete = () => {
        database.close();
        resolve(localStorageError
          ? 'A descoberta foi salva no IndexedDB, mas a cópia de contingência do navegador não pôde ser atualizada.'
          : null);
      };
      transaction.onerror = () => {
        database.close();
        reject(transaction.error || new Error('Falha ao salvar a descoberta no IndexedDB.'));
      };
      transaction.onabort = () => {
        database.close();
        reject(transaction.error || new Error('O salvamento da descoberta foi cancelado.'));
      };
    };
  });
}

async function openEgg(type) {
  const previousState = JSON.stringify(S);
  const previousTeamCode = generatedTeamCode;
  let persisted = false;
  try {
    const result = MonCardsDiscovery.openEgg(S, type, { ...C.discovery, monsters: C.monsters });
    S.pendingDiscovery = { ...S.pendingDiscovery, returnView: view };
    generatedTeamCode = '';
    log('Espécie descoberta', `${result.speciesId}${result.duplicateConverted ? ' · duplicata convertida' : ''}`);
    save();
    const warning = await persistDiscoveryState();
    persisted = true;
    render();
    if (warning) toast(warning);
  } catch (error) {
    if (!persisted) {
      S = JSON.parse(previousState);
      generatedTeamCode = previousTeamCode;
      save();
    }
    toast(`O ovo não pôde ser aberto: ${error.message}`);
  }
}

async function exportActiveTeam() {
  const team = S.monsters.filter(monster => monster.active);
  try {
    generatedTeamCode = await MonCardsTeamTransfer.createTeamCode(
      team.map(monster => ({
        instanceId: monster.instanceId,
        monsterId: monster.monsterId || monster.id,
        level: monster.level,
        xp: monster.xp,
        individualModifiers: monster.individualModifiers,
        cardIds: [...(monster.equipment || [])]
      })),
      S.profile.id,
      C.catalogVersion,
      { monsters: C.monsters, cards: C.cards, xpForNext: MonCardsEngine.xpForNext }
    );
    render();
    $('#teamCodeOutput').focus();
    toast('Código da equipe gerado. Copie e cole no MonCards Battle.');
  } catch (error) {
    toast(`Equipe não exportada: ${error.message}`);
  }
}

window.owned = specimenById;
window.monsterCard = monsterCardByInstance;
window.monsters = renderMonstersAndEggs;
window.cards = renderCardsWithSpecimens;
window.decks = renderDecksWithEditing;
window.unequip = removeEquipment;

let renderedDiscoveryKey = null;

function toggleMonsterSelection(card) {
  selectedMonsterInstanceId = card.dataset.monsterSelect;
  render();
}

function initializeServiceWorkerUpdates() {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;

  let lastUpdateCheck = 0;
  let reloadPending = false;
  let reloading = false;

  const reloadWhenSafe = () => {
    if (!reloadPending || reloading) return;
    const activeElement = document.activeElement;
    if (activeElement instanceof HTMLElement &&
      activeElement.matches('input:not([readonly]):not([disabled]), textarea:not([readonly]):not([disabled]), select:not([disabled])')) {
      return;
    }
    reloading = true;
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    reloadPending = true;
    reloadWhenSafe();
  });
  document.addEventListener('focusout', () => requestAnimationFrame(reloadWhenSafe));

  navigator.serviceWorker.ready.then(registration => {
    const checkForUpdates = () => {
      reloadWhenSafe();
      if (document.visibilityState !== 'visible' || Date.now() - lastUpdateCheck < 60000) return;
      lastUpdateCheck = Date.now();
      registration.update().catch(error => {
        console.warn('MonCards: não foi possível verificar atualizações.', error);
      });
    };

    checkForUpdates();
    document.addEventListener('visibilitychange', checkForUpdates);
    window.addEventListener('focus', checkForUpdates);
  }).catch(error => {
    console.warn('MonCards: não foi possível inicializar as atualizações automáticas.', error);
  });
}

function renderDiscoveryOverlay() {
  const root = document.querySelector('#monster-reveal-root');
  if (!root) throw new Error('Contêiner da revelação de monstros ausente.');
  const discovery = S?.pendingDiscovery;
  if (!discovery) {
    const monster = selectedMonsterInstanceId
      ? specimenById(selectedMonsterInstanceId)
      : null;
    if (monster) {
      document.body.classList.add('monster-reveal-open');
      const key = `card:${monster.instanceId}:${JSON.stringify({
        equipment: monster.equipment || [],
        collection: S.collection,
        active: monster.active
      })}`;
      if (renderedDiscoveryKey === key) return;
      const name = definitionName(monster.monsterId || monster.id);
      root.innerHTML = `<div class="monster-reveal-backdrop monster-card-backdrop" data-monster-card-backdrop>
        <section class="monster-card-modal-dialog equipment-modal-dialog" role="dialog" tabindex="-1" aria-modal="true" aria-label="Carta e equipamentos de ${esc(name)}">
          <div class="equipment-modal-heading"><h2>${esc(name)}</h2><button class="btn alt" type="button" data-close-monster-card>Fechar</button></div>
          <div class="monster-reveal-card">${monsterCardByInstance(monster, 'large')}</div>
          ${monsterEquipmentOptions(monster)}
        </section>
      </div>`;
      renderedDiscoveryKey = key;
      requestAnimationFrame(() => root.querySelector('.monster-card-modal-dialog')?.focus());
      return;
    }

    selectedMonsterInstanceId = null;
    root.innerHTML = '';
    document.body.classList.remove('monster-reveal-open');
    renderedDiscoveryKey = null;
    return;
  }

  document.body.classList.add('monster-reveal-open');
  const key = `${discovery.instanceId}:${discovery.createdAt}`;
  if (renderedDiscoveryKey === key) return;

  const monster = discovery.duplicateConverted
    ? null
    : S.monsters.find(item => item.instanceId === discovery.instanceId);
  const rewardContent = discovery.duplicateConverted
    ? `<p class="monster-reveal-message">Duplicata convertida em ${C.discovery.eggs.basic.duplicateCoins} moedas.</p>`
    : monster
      ? `<div class="monster-reveal-card">${monsterCardByInstance(monster, 'large')}</div>`
      : `<p class="monster-reveal-message" role="alert">A descoberta ${esc(discovery.speciesId)} foi registrada, mas o exemplar não foi encontrado nos dados salvos.</p>`;
  root.innerHTML = `<div class="monster-reveal-backdrop">
    <section class="monster-reveal-dialog" role="dialog" aria-modal="true" aria-labelledby="monster-reveal-title">
      <h2 class="monster-reveal-heading" id="monster-reveal-title">${discovery.duplicateConverted ? 'RECOMPENSA DO OVO' : 'NOVO MONSTRO OBTIDO!'}</h2>
      ${rewardContent}
      <button class="btn" type="button" data-dismiss-discovery>CONTINUAR</button>
    </section>
  </div>`;
  renderedDiscoveryKey = key;
  requestAnimationFrame(() => root.querySelector('[data-dismiss-discovery]')?.focus());
}

function definitionName(speciesId) {
  const definition = def(speciesId);
  return definition ? definition.name : speciesId;
}

const originalRender = window.render;
const validDiscoveryViews = ['inicio', 'estudar', 'baralhos', 'monstros', 'cartas', 'baus', 'historico', 'config'];
window.render = function renderWithDiscovery() {
  if (S?.pendingDiscovery) {
    const returnView = validDiscoveryViews.includes(S.pendingDiscovery.returnView)
      ? S.pendingDiscovery.returnView
      : 'monstros';
    if (S.pendingDiscovery.returnView !== returnView) {
      S.pendingDiscovery = { ...S.pendingDiscovery, returnView };
      save();
    }
    view = returnView;
  }
  originalRender();
  renderDiscoveryOverlay();
};

document.addEventListener('error', event => {
  if (event.target instanceof HTMLImageElement && event.target.matches('[data-monster-illustration]')) {
    event.target.closest('.monster-card-illustration')?.classList.add('image-missing');
  }
}, true);

document.querySelector('#app').addEventListener('click', event => {
  const card = event.target.closest('[data-monster-select]');
  if (card) {
    toggleMonsterSelection(card);
    return;
  }

  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.buyEgg) buyEgg(button.dataset.buyEgg);
  if (button.dataset.openEgg) openEgg(button.dataset.openEgg);
  if (button.dataset.editDeck) {
    const deck = S.decks.find(item => item.id === button.dataset.editDeck);
    if (deck) {
      const name = prompt('Nome do baralho:', deck.name);
      if (name === null || !name.trim()) return;
      const category = prompt('Categoria:', deck.category);
      if (category === null || !category.trim()) return;
      deck.name = name.trim();
      deck.category = category.trim();
      log('Baralho editado', deck.name);
      save();
      render();
    }
  }
  if (button.hasAttribute('data-export-team')) exportActiveTeam();
  if (button.id === 'copyTeamCode') {
    const output = document.querySelector('#teamCodeOutput');
    if (!output || !generatedTeamCode) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(generatedTeamCode)
        .then(() => toast('Código copiado. Cole-o no MonCards Battle.'))
        .catch(() => {
          output.select();
          toast('Código pronto. Selecione e copie o texto.');
        });
    } else {
      output.select();
      toast('Código pronto. Selecione e copie o texto.');
    }
  }
});

document.querySelector('#app').addEventListener('keydown', event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const card = event.target.closest('[data-monster-select]');
  if (!card) return;
  event.preventDefault();
  toggleMonsterSelection(card);
});

document.querySelector('#monster-reveal-root').addEventListener('click', event => {
  const equipButton = event.target.closest('[data-equip-card-index]');
  if (equipButton) {
    equipCollectionCard(equipButton.dataset.monsterInstance, Number(equipButton.dataset.equipCardIndex));
    return;
  }

  const unequipButton = event.target.closest('[data-unequip-card-index]');
  if (unequipButton) {
    const monster = specimenById(unequipButton.dataset.monsterInstance);
    const cardId = monster?.equipment?.[Number(unequipButton.dataset.unequipCardIndex)];
    if (monster && cardId) removeEquipment(monster.instanceId, cardId);
    return;
  }

  const closeButton = event.target.closest('[data-close-monster-card]');
  if (closeButton) {
    selectedMonsterInstanceId = null;
    render();
    return;
  }

  const button = event.target.closest('[data-dismiss-discovery]');
  if (button && S.pendingDiscovery) {
    view = validDiscoveryViews.includes(S.pendingDiscovery.returnView)
      ? S.pendingDiscovery.returnView
      : 'monstros';
    S.pendingDiscovery = null;
    selectedMonsterInstanceId = null;
    save();
    render();
    return;
  }

  const backdrop = event.target.closest('[data-monster-card-backdrop]');
  if (!S.pendingDiscovery && backdrop && event.target === backdrop) {
    selectedMonsterInstanceId = null;
    render();
    return;
  }
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !selectedMonsterInstanceId || S?.pendingDiscovery) return;
  selectedMonsterInstanceId = null;
  render();
});

document.querySelector('#app').addEventListener('change', event => {
  if (event.target.id === 'duplicatePolicy') {
    S.settings.duplicatePolicy = event.target.value;
    save();
    toast('Preferência de duplicatas salva.');
  }
});

initializeServiceWorkerUpdates();
