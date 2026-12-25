'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ROOT, fromCode } = require('./helpers/ui-strings.js');

const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const data = name => JSON.parse(read(`data/${name}.json`));
const IGNORED = new Set(JSON.parse(read('tests/fixtures/i18n-ignored.json')).texts);

function load(storage = { 'moncards-lang': 'en' }, languages = ['en-US']) {
  const keys = Object.keys(storage);
  const context = {
    localStorage: { getItem: key => storage[key] ?? null, setItem() {}, key: index => keys[index], length: keys.length },
    navigator: { languages },
    document: { documentElement: { nodeType: 0 } },
    MutationObserver: class { observe() {} },
    window: { confirm() {}, prompt() {} }
  };
  return vm.runInNewContext(`${read('MonCards/js/i18n-en.js')}\n${read('MonCards/js/i18n.js')}\nMonCardsI18n`, context);
}

const english = load();
// Partes de um texto que ficaram sem tradução (Xy é o exemplo de trecho variável).
function untranslated(text) {
  let best = null;
  for (const sample of ['1', 'Xy']) {
    const fresh = load();
    fresh.tr(text.replaceAll('{}', sample));
    const missing = [...fresh.missing].filter(item => item !== 'Xy');
    if (!missing.length) return [];
    if (!best || missing.length < best.length) best = missing;
  }
  return best;
}

const CODE = [
  ...['app', 'avisos', 'backend', 'battle', 'battle-effects', 'ligas', 'amigos', 'sanctuary'].map(name => `MonCards/js/${name}.js`), 'MonCards/monster-card.js',
  ...['discovery', 'economy', 'engine', 'game-actions', 'game-server', 'missions', 'notifications', 'ranking'].map(name => `shared/${name}.js`)
];
const codeTexts = () => CODE.flatMap(file => [...fromCode(file)].map(text => ({ file, text })));

test('todo texto do site e do servidor tem tradução em inglês', () => {
  const failures = codeTexts().filter(({ text }) => !IGNORED.has(text) && untranslated(text).length).map(({ file, text }) => `${file}: ${text}`);
  assert.deepEqual(failures, [], 'traduza em MonCards/js/i18n-en.js ou, se não for texto de tela, acrescente a tests/fixtures/i18n-ignored.json');
});

test('todo texto do catálogo e das missões tem tradução em inglês', () => {
  const texts = [
    ...data('monsters').monsters.flatMap(item => [item.role, item.role.toLowerCase(), item.element, item.cardRarity, item.ability.name, ...(item.variants || []).map(variant => variant.description)]),
    ...data('cards').cards.flatMap(card => [card.name, card.name.replace(` ${card.rarity}`, ''), card.category, card.rarity]),
    ...data('missions').missions.map(mission => mission.title),
    ...Object.values(data('discovery').eggs).map(egg => egg.name).filter(Boolean)
  ];
  const fresh = load();
  texts.forEach(text => fresh.tr(text));
  assert.deepEqual([...fresh.missing], []);
});

test('frases montadas na tela: números, plurais, listas e trechos do jogador', () => {
  const cases = {
    '1 cartão(ões)': '1 flashcard',
    '3 cartão(ões)': '3 flashcards',
    ' · até 29/12': ' · until 29/12',
    'Aposta: 10 moedas · Arena Equilibrada (nível 25) · 20/12/2026 · Expirado': 'Bet: 10 coins · Balanced (level 25) arena · 20/12/2026 · Expired',
    'Cartas recebidas: Ataque Prata, Essência Fogo Ouro': 'Cards received: Silver Attack, Gold Fire Essence',
    'Ação 3 · Ignis atacou Magmor: 20 de dano · crítico': 'Action 3 · Ignis attacked Magmor: 20 damage · critical',
    'Sylvi: Raízes Vivas — cura de 5 HP': 'Sylvi: Living Roots — healed 5 HP',
    // Um jogador chamado "Fogo" continua "Fogo".
    'Você desafiou Fogo': 'You challenged Fogo',
    'Fogo · good · próxima revisão em 1 dia(s)': 'Fogo · good · next review in 1 day'
  };
  for (const [text, expected] of Object.entries(cases)) assert.equal(english.tr(text), expected);
});

test('em português nada muda; o idioma inicial segue a escolha, o uso anterior e o aparelho', () => {
  const portuguese = load({}, ['pt-BR']);
  assert.equal(portuguese.lang, 'pt');
  assert.equal(portuguese.tr('Estudar'), 'Estudar');
  assert.equal(load({}, ['it-IT', 'en-US']).lang, 'en');
  assert.equal(load({ 'sb-projeto-auth-token': 'x' }, ['en-US']).lang, 'pt', 'quem já usava o site continua em português');
  assert.equal(load({ 'moncards-lang': 'en' }, ['pt-BR']).lang, 'en');
  // Quem começou em inglês continua em inglês depois de entrar na conta.
  assert.equal(load({ 'sb-projeto-auth-token': 'x', 'moncards-lang-auto': 'en' }, ['en-US']).lang, 'en');
});

test('as chaves e os trechos das traduções combinam', () => {
  const dictionary = vm.runInNewContext(`${read('MonCards/js/i18n-en.js')}\nMonCardsEnglish`);
  for (const [key, value] of Object.entries(dictionary)) {
    const holes = [...key.matchAll(/\{(raw|n|d|list|)\}/g)].length;
    for (const [, index] of value.matchAll(/\{(\d)/g)) assert.ok(Number(index) >= 1 && Number(index) <= holes, `${key} → ${value}`);
    assert.doesNotMatch(value, /\{(raw|n|d|list|)\}/, key);
  }
});
