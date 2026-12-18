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

test('as 12 espécies compartilham a mesma estrutura visual e indicam raridade somente pela borda', () => {
  const sections = ['header', 'art', 'stats', 'ability', 'description'];

  for (const definition of monsters) {
    const html = renderFor(definition);
    const actualSections = [...html.matchAll(/data-card-section="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(actualSections, sections, definition.name);
    assert.match(html, /monster-card-design--medium/);
    assert.match(html, /monster-rarity--bronze/);
    assert.doesNotMatch(html, />Bronze</);
    assert.doesNotMatch(html, /MONCARDS ·/);
    assert.doesNotMatch(html, />HABILIDADE</);
    assert.doesNotMatch(html, />ESPÉCIE</);
    assert.doesNotMatch(html, /IDENTIFICAÇÃO OFICIAL/);
    assert.match(html, new RegExp(`alt="Ilustração de ${definition.name}"`));
  }
});

test('cartas compactas mostram imagem, nome e atributos; detalhes aparecem no tamanho completo', () => {
  const definition = monsters[0];
  const sectionList = size => [...renderFor(definition, size).matchAll(/data-card-section="([^"]+)"/g)]
    .map(match => match[1]);

  assert.deepEqual(sectionList('small'), ['header', 'art', 'stats']);
  assert.deepEqual(sectionList('mini'), ['header', 'art', 'stats']);
  assert.deepEqual(sectionList('large'), ['header', 'art', 'stats', 'ability', 'description']);
  assert.deepEqual(sectionList('medium'), sectionList('large'));
  assert.match(renderFor(definition, 'large'), /monster-card-design--large/);
  assert.match(renderFor(definition, 'mini'), /monster-card-design--mini/);
  assert.throws(() => renderFor(definition, 'extra-large'), /Tamanho de carta inválido/);
});

test('cartas selecionáveis expõem estado e identificador acessíveis', () => {
  const html = MonsterCard.render({
    monster: { id: monsters[0].id, level: 1 },
    definition: monsters[0],
    ability: abilities.find(item => item.monsterId === monsters[0].id),
    stats: { hp: 100, attack: 20, defense: 15, speed: 10 },
    description: 'Descrição de teste.'
  }, 'large', {
    selectionId: 'instance-1',
    expanded: true,
    selectionScope: 'active-team'
  });

  assert.match(html, /role="button"/);
  assert.match(html, /aria-label="Recolher carta de Ignis"/);
  assert.match(html, /aria-expanded="true"/);
  assert.match(html, /data-monster-select="instance-1"/);
  assert.match(html, /data-monster-select-scope="active-team"/);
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
