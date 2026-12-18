'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const MonsterCard = require('../monster-card.js');
const monsters = require('../data/monsters.json').monsters;
const abilities = require('../data/abilities.json').abilities;

function renderFor(definition, size = 'medium') {
  const ability = abilities.find(item => item.monsterId === definition.id);
  return MonsterCard.render({
    monster: { id: definition.id, level: 1, image: null },
    definition,
    ability,
    stats: { hp: 100, attack: 20, defense: 15, speed: 10 },
    description: `Espécie do elemento ${definition.element} com função ${definition.role}.`
  }, size);
}

test('as 12 espécies compartilham a mesma estrutura de carta e exibem raridade Bronze', () => {
  const sections = ['header', 'art', 'stats', 'ability', 'description', 'footer'];

  for (const definition of monsters) {
    const html = renderFor(definition);
    const actualSections = [...html.matchAll(/data-card-section="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(actualSections, sections, definition.name);
    assert.match(html, /monster-card-design--medium/);
    assert.match(html, /monster-rarity--bronze/);
    assert.match(html, new RegExp(`>${definition.cardRarity}<`));
    assert.match(html, new RegExp(`alt="Ilustração de ${definition.name}"`));
    assert.match(html, new RegExp(`>${definition.id}<`));
  }
});

test('os tamanhos mantêm o mesmo componente e a mesma hierarquia de conteúdo', () => {
  const definition = monsters[0];
  const sectionList = size => [...renderFor(definition, size).matchAll(/data-card-section="([^"]+)"/g)]
    .map(match => match[1]);

  assert.deepEqual(sectionList('large'), sectionList('medium'));
  assert.deepEqual(sectionList('medium'), sectionList('small'));
  assert.deepEqual(sectionList('small'), sectionList('mini'));
  assert.match(renderFor(definition, 'large'), /monster-card-design--large/);
  assert.match(renderFor(definition, 'mini'), /monster-card-design--mini/);
  assert.throws(() => renderFor(definition, 'extra-large'), /Tamanho de carta inválido/);
});

test('a descrição da habilidade usa os valores reais do nível e inclui os efeitos compostos', () => {
  const ignis = abilities.find(item => item.monsterId === 'Ignis');
  const terrak = abilities.find(item => item.monsterId === 'Terrak');

  assert.equal(MonsterCard.abilityDescription(ignis, 35), 'O primeiro ataque causa 40% de dano adicional.');
  assert.match(MonsterCard.abilityDescription(terrak, 1), /15% de dano adicional e reduz a DEF adversária em 15% por 2 turnos/);
});

test('os dados dinâmicos são escapados antes de entrar no HTML', () => {
  const definition = { ...monsters[0], name: '<img src=x onerror=alert(1)>' };
  const html = renderFor(definition);

  assert.doesNotMatch(html, /<img src=x onerror/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});
