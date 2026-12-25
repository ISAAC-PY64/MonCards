(function (root, factory) {
  'use strict';

  const api = factory();
  root.MonCardsMonsterCard = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const elementClasses = {
    Fogo: 'fogo',
    Água: 'agua',
    Natureza: 'natureza',
    Elétrico: 'eletrico',
    Terra: 'terra',
    Gelo: 'gelo',
    Normal: 'normal'
  };
  // Raridade do monstro (Comum, Raro, Lendário) define o metal da moldura.
  // Bronze/Prata/Ouro continuam aceitos para catálogos antigos.
  const rarityClasses = { Comum: 'comum', Raro: 'raro', Lendário: 'lendario', Bronze: 'bronze', Prata: 'prata', Ouro: 'ouro' };
  const rarityLabels = { Raro: 'Raro', Lendário: 'Lendário' };
  // Cartas raras e lendárias usam a própria arte, esmaecida, como fundo da carta inteira.
  const backdropRarities = new Set(['Raro', 'Lendário']);
  const cardSizes = ['large', 'medium', 'small', 'mini'];
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
  const numberLocale = () => (typeof MonCardsI18n === 'undefined' ? 'pt-BR' : MonCardsI18n.locale);
  const percent = value => `${Math.round(value * 100)}%`;
  // Na carta, números inteiros (como na arena); o valor exato, com a diferença individual do
  // exemplar, fica no título do atributo.
  const formatStat = value => Math.round(Number(value) || 0).toLocaleString(numberLocale());
  const exactStat = value => Number(value).toLocaleString(numberLocale(), { maximumFractionDigits: 2 });

  function abilityDescription(ability, level) {
    const tier = level >= 50 ? 4 : level >= 35 ? 3 : level >= 20 ? 2 : level >= 10 ? 1 : 0;
    const value = Number(ability.values?.[tier]);
    if (!Number.isFinite(value)) return ability.trigger || 'Ativação automática.';

    switch (ability.type) {
      case 'firstDamage':
        return `O primeiro ataque causa ${percent(value)} de dano adicional.`;
      case 'firstReduce':
        return `Reduz em ${percent(value)} o primeiro dano recebido.`;
      case 'healAtHalf':
        return `Ao chegar a 50% de HP ou menos, recupera até ${percent(value)} do HP máximo.`;
      case 'reduceNext':
        return `Após receber um ataque, reduz em ${percent(value)} o próximo dano recebido.`;
      case 'regen': {
        const turns = level >= 50 ? 5 : level >= 35 ? 4 : 3;
        return `Recupera ${percent(value)} do HP máximo no fim dos próprios turnos por ${turns} turnos.`;
      }
      case 'shieldLow':
        return `Ao chegar a 30% de HP ou menos, recebe um escudo de ${percent(value)} do HP máximo.`;
      case 'stun':
        return `O primeiro ataque tem ${percent(value)} de chance de atordoar o alvo.`;
      case 'counterBoost':
        return `Depois de receber dano, fortalece o próximo ataque em ${percent(value)}.`;
      case 'quake':
        return `O primeiro ataque causa ${percent(value)} de dano adicional e reduz a DEF adversária em ${percent(Number(ability.secondary?.[tier]) || 0)} por 2 turnos.`;
      case 'guard':
        return `Ao chegar a 40% de HP ou menos, reduz o dano recebido em ${percent(value)} por 2 turnos.`;
      case 'slow':
        return `O primeiro ataque reduz a VEL adversária em ${percent(value)} por 2 turnos.`;
      case 'shield':
        return `Começa cada duelo com um escudo de ${percent(value)} do HP máximo.`;
      case 'bleed':
        return `Todo ataque deixa o alvo sangrando: ele perde ${percent(value)} do HP máximo no fim de cada turno, por 2 turnos.`;
      case 'lastStand':
        return `Uma vez por duelo, resiste a um golpe fatal e fica com ${percent(value)} do HP máximo.`;
      default:
        return ability.trigger || 'Ativação automática.';
    }
  }

  // Imagem de um estágio de evolução. Se o catálogo ainda não tiver a arte desse estágio,
  // usa a do estágio mais próximo que existir (preferindo o jovem, a arte original).
  const stageOrder = ['inicial', 'jovem', 'adulto'];
  const fallbackOrder = {
    inicial: ['inicial', 'jovem', 'adulto'],
    jovem: ['jovem', 'inicial', 'adulto'],
    adulto: ['adulto', 'jovem', 'inicial']
  };

  function stageImage(images, stageId) {
    if (!images || typeof images !== 'object') return null;
    const order = fallbackOrder[stageId] || stageOrder;
    const found = order.find(id => typeof images[id] === 'string' && images[id]);
    return found ? `./Assets/${images[found]}` : null;
  }

  // Arte base da espécie (a de batalha). Sem nada no catálogo, usa Monsters/<id>.webp.
  function imageFor(definition, stageId = 'jovem') {
    return stageImage(definition?.images, stageId) || `./Assets/Monsters/${definition?.id}.webp`;
  }

  // Variações de carta (só estética). Espécie sem `variants` tem uma variação implícita, '1'.
  // Monstro sem `variant` (ou com uma que saiu do catálogo) é da primeira.
  function variantsOf(definition) {
    const list = Array.isArray(definition?.variants)
      ? definition.variants.filter(item => item && typeof item.id === 'string' && item.id)
      : [];
    return list.length ? list : [{ id: '1' }];
  }

  function variantFor(definition, variantId) {
    const list = variantsOf(definition);
    const index = Math.max(0, list.findIndex(item => item.id === variantId));
    return { ...list[index], number: index + 1, total: list.length };
  }

  // Arte da carta: a da variação (por estágio), senão a arte base da espécie.
  function cardImageFor(definition, stageId = 'jovem', variantId = null) {
    return stageImage(variantFor(definition, variantId).card, stageId) || imageFor(definition, stageId);
  }

  // Arte de batalha: a da variação, se um dia existir, senão a arte base da espécie.
  function battleImageFor(definition, stageId = 'jovem', variantId = null) {
    return stageImage(variantFor(definition, variantId).battle, stageId) || imageFor(definition, stageId);
  }

  function render(model, size = 'medium', { selectionId = null } = {}) {
    if (!cardSizes.includes(size)) throw new Error(`Tamanho de carta inválido: ${size}`);
    const { monster, definition, ability, stats } = model;
    if (!monster || !definition || !ability || !stats) {
      throw new Error('Dados incompletos para renderizar a carta do monstro.');
    }
    const elementClass = elementClasses[definition.element];
    if (!elementClass) throw new Error(`Elemento sem paleta de carta: ${definition.element}`);
    const rarityClass = rarityClasses[definition.cardRarity];
    if (!rarityClass) throw new Error(`Raridade de carta inválida: ${definition.cardRarity}`);

    const name = escapeHtml(definition.name);
    const element = escapeHtml(definition.element);
    const emoji = escapeHtml(definition.emoji || '◈');
    const stage = model.stage || null;
    const variant = variantFor(definition, monster.variant);
    const image = escapeHtml(monster.image || cardImageFor(definition, stage?.id, variant.id));
    const description = escapeHtml(variant.description || model.description);
    const level = Number(monster.level);
    const abilityName = escapeHtml(ability.name);
    const effect = escapeHtml(abilityDescription(ability, level));
    const selectionAttributes = selectionId === null
      ? ''
      : `role="button" tabindex="0" aria-label="Ampliar carta de ${name}" aria-haspopup="dialog" data-monster-select="${escapeHtml(selectionId)}"`;
    const detailSections = size === 'small' || size === 'mini'
      ? ''
      : `<section class="monster-card-ability" data-card-section="ability">
          <h3>${abilityName}</h3>
          <p>${effect}</p>
        </section>
        <section class="monster-card-description" data-card-section="description">
          <p>${description}</p>
        </section>`;
    const backdrop = backdropRarities.has(definition.cardRarity);
    const statEntries = [
      ['HP', stats.hp],
      ['ATQ', stats.attack],
      ['DEF', stats.defense],
      ['VEL', stats.speed]
    ];

    const shine = monster.shine === true;
    return `<article class="monster-card-design${shine ? ' is-shiny' : ''} monster-card-design--${size} monster-element--${elementClass} monster-rarity--${rarityClass}${backdrop ? ' monster-card-design--backdrop' : ''}" ${selectionAttributes} data-monster-card data-card-size="${size}"${stage ? ` data-stage="${escapeHtml(stage.id)}"` : ''}>
      ${backdrop ? `<span class="monster-card-art-backdrop" aria-hidden="true"><img src="${image}" alt="" decoding="async"></span>` : ''}
      <header class="monster-card-header" data-card-section="header">
        <div class="monster-card-title">
          <span class="monster-card-element-icon" role="img" aria-label="Elemento ${element}">${emoji}</span>
          <div class="monster-card-title-copy">
            <h2>${name}</h2>
          </div>
        </div>
        <div class="monster-card-badges">
          <span class="monster-card-level" aria-label="Nível ${level}">N${level}</span>
          ${stage ? `<span class="monster-card-stage monster-stage--${escapeHtml(stage.id)}">${escapeHtml(stage.name)}</span>` : ''}
          ${rarityLabels[definition.cardRarity] ? `<span class="monster-card-rarity">${escapeHtml(rarityLabels[definition.cardRarity])}</span>` : ''}
        </div>
      </header>
      <div class="monster-card-illustration${variant.fit === 'cover' ? ' monster-card-illustration--cover' : ''}" data-card-section="art">
        <img data-monster-illustration src="${image}" alt="Ilustração de ${name}" decoding="async">
        <span class="monster-card-image-placeholder" aria-hidden="true">${emoji}</span>
      </div>
      <section class="monster-card-stats" aria-label="Atributos" data-card-section="stats">
        ${statEntries.map(([label, value]) => `<div class="monster-card-stat" title="${label}: ${exactStat(value)}"><span>${label}</span><strong>${formatStat(value)}</strong></div>`).join('')}
      </section>
      ${detailSections}
      ${shine ? '<span class="monster-card-shine" aria-hidden="true"></span>' : ''}
    </article>`;
  }

  // Ajusta o texto da habilidade e da descrição: começa em TEXT_MAX (em relação à fonte da carta)
  // e só diminui, até TEXT_MIN, quando o texto inteiro não cabe na área. Se nem no mínimo couber,
  // corta com reticências nas linhas que cabem.
  const TEXT_MAX = 1;
  const TEXT_MIN = 0.72;

  function fitSection(section) {
    const text = section.querySelector(':scope > p');
    if (!text || !section.clientHeight) return;
    const fits = () => section.scrollHeight <= section.clientHeight + 1;
    text.classList.remove('is-clamped');
    text.style.fontSize = `${TEXT_MAX}em`;
    if (fits()) return;
    let low = TEXT_MIN;
    let high = TEXT_MAX;
    text.style.fontSize = `${low}em`;
    if (fits()) {
      for (let step = 0; step < 6; step++) {
        const middle = (low + high) / 2;
        text.style.fontSize = `${middle}em`;
        if (fits()) low = middle; else high = middle;
      }
      text.style.fontSize = `${low.toFixed(3)}em`;
      return;
    }
    const lineHeight = parseFloat(getComputedStyle(text).lineHeight) || 1;
    const available = text.clientHeight - (section.scrollHeight - section.clientHeight);
    text.style.setProperty('--fit-lines', String(Math.max(1, Math.floor(available / lineHeight))));
    text.classList.add('is-clamped');
  }

  // O nome fica numa linha: começa em 1,05em e diminui até 0,72em se não couber (sem quebrar a palavra).
  function fitTitle(card) {
    const title = card.querySelector('.monster-card-title h2');
    if (!title || !title.clientWidth) return;
    const range = document.createRange();
    range.selectNodeContents(title);
    // Largura exata do texto (com frações de pixel) contra a largura disponível.
    const overflows = () => range.getBoundingClientRect().width > title.getBoundingClientRect().width;
    let size = 1.05;
    title.style.fontSize = `${size}em`;
    // Nomes longos (ex.: Costantheon) em cartas pequenas podem ir até 0.58em.
    while (overflows() && size > 0.58) {
      size = Math.max(0.58, size - 0.04);
      title.style.fontSize = `${size.toFixed(2)}em`;
    }
  }

  // Se nem no tamanho mínimo o texto couber, a carta dá mais espaço ao texto e menos à imagem.
  function fitCard(card) {
    card.setAttribute('data-text-fit', '');
    fitTitle(card);
    const sections = [...card.querySelectorAll('.monster-card-ability, .monster-card-description')];
    card.classList.remove('is-text-roomy');
    sections.forEach(fitSection);
    if (!sections.some(section => section.querySelector(':scope > p.is-clamped'))) return;
    card.classList.add('is-text-roomy');
    sections.forEach(fitSection);
  }

  // Liga o ajuste para todas as cartas do documento, inclusive as que aparecerem depois,
  // e refaz quando a carta muda de tamanho (giro da tela, janela, zoom) ou a fonte carrega.
  function fitCardText(doc) {
    if (!doc || fitCardText.started || typeof ResizeObserver === 'undefined' || typeof MutationObserver === 'undefined') return;
    fitCardText.started = true;
    const pending = new Set();
    let frame = 0;
    const schedule = card => {
      pending.add(card);
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        const cards = [...pending];
        pending.clear();
        cards.forEach(item => { if (item.isConnected) fitCard(item); });
      });
    };
    const widths = new WeakMap();
    const resize = new ResizeObserver(entries => {
      for (const entry of entries) {
        const size = `${Math.round(entry.contentRect.width)}x${Math.round(entry.contentRect.height)}`;
        if (widths.get(entry.target) === size) continue;
        widths.set(entry.target, size);
        schedule(entry.target);
      }
    });
    const watch = root => {
      const cards = root.matches?.('[data-monster-card]') ? [root] : [...(root.querySelectorAll?.('[data-monster-card]') || [])];
      cards.forEach(card => { resize.observe(card); schedule(card); });
    };
    new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => { if (node.nodeType === 1) watch(node); })))
      .observe(doc.body, { childList: true, subtree: true });
    watch(doc.body);
    doc.fonts?.ready?.then(() => doc.querySelectorAll('[data-monster-card][data-text-fit]').forEach(schedule));
  }

  return { abilityDescription, imageFor, cardImageFor, battleImageFor, variantFor, variantsOf, render, fitCardText };
});
