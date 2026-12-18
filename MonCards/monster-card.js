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
    Gelo: 'gelo'
  };
  const rarityClasses = { Bronze: 'bronze', Prata: 'prata', Ouro: 'ouro' };
  const cardSizes = ['large', 'medium', 'small', 'mini'];
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
  const percent = value => `${Math.round(value * 100)}%`;
  const formatStat = value => Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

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
      default:
        return ability.trigger || 'Ativação automática.';
    }
  }

  function render(model, size = 'medium') {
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
    const image = escapeHtml(monster.image || `./Assets/Monsters/${definition.id}.webp`);
    const speciesId = escapeHtml(definition.id);
    const description = escapeHtml(model.description);
    const rarity = escapeHtml(definition.cardRarity);
    const level = Number(monster.level);
    const abilityName = escapeHtml(ability.name);
    const effect = escapeHtml(abilityDescription(ability, level));
    const statEntries = [
      ['HP', stats.hp],
      ['ATQ', stats.attack],
      ['DEF', stats.defense],
      ['VEL', stats.speed]
    ];

    return `<article class="monster-card-design monster-card-design--${size} monster-element--${elementClass} monster-rarity--${rarityClass}" data-monster-card data-card-size="${size}">
      <header class="monster-card-header" data-card-section="header">
        <div class="monster-card-title">
          <span class="monster-card-element-icon" role="img" aria-label="Elemento ${element}">${emoji}</span>
          <div class="monster-card-title-copy">
            <p class="monster-card-kicker">MONCARDS · ${element.toUpperCase()}</p>
            <h2>${name}</h2>
          </div>
        </div>
        <div class="monster-card-badges">
          <span class="monster-card-level" aria-label="Nível ${level}">N${level}</span>
          <span class="monster-card-rarity">${rarity}</span>
        </div>
      </header>
      <div class="monster-card-illustration" data-card-section="art">
        <img data-monster-illustration src="${image}" alt="Ilustração de ${name}" decoding="async">
        <span class="monster-card-image-placeholder" aria-hidden="true">${emoji}</span>
      </div>
      <section class="monster-card-stats" aria-label="Atributos" data-card-section="stats">
        ${statEntries.map(([label, value]) => `<div class="monster-card-stat"><span>${label}</span><strong>${formatStat(value)}</strong></div>`).join('')}
      </section>
      <section class="monster-card-ability" data-card-section="ability">
        <p class="monster-card-section-label">HABILIDADE</p>
        <h3>${abilityName}</h3>
        <p>${effect}</p>
      </section>
      <section class="monster-card-description" data-card-section="description">
        <p class="monster-card-section-label">ESPÉCIE</p>
        <p>${description}</p>
      </section>
      <footer class="monster-card-footer" data-card-section="footer">
        <span>IDENTIFICAÇÃO OFICIAL</span>
        <strong>${speciesId}</strong>
      </footer>
    </article>`;
  }

  return { abilityDescription, render };
});
