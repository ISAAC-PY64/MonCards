'use strict';
// Levanta os textos visíveis do site (código e dados) para conferir se todos têm tradução.
// Cada ${...} de um template vira {}. Os textos entre tags e os atributos lidos pelo jogador saem separados.
const fs = require('node:fs');
const path = require('node:path');
const acorn = require('acorn');

const ROOT = path.join(__dirname, '..', '..');
const ATTRIBUTES = 'title|aria-label|placeholder|alt|aria-valuetext|label';
const HOLE = '\u0001';

const tidy = text => text.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

function segments(raw) {
  const found = [];
  if (/<\/?[a-z][^]*>|="/i.test(raw)) {
    for (const match of raw.matchAll(new RegExp(`(?:^|[\\s])(?:${ATTRIBUTES})="([^"]*)"`, 'g'))) found.push(match[1]);
    // Pedaço que começa ou termina no meio de uma tag não é texto.
    found.push(...raw.replace(/<style[^]*?<\/style>/g, '').replace(/<[^>]*(>|$)/g, '\u0002').replace(/^[^<>\u0002]*"\s*>/, '\u0002').split('\u0002'));
  } else found.push(raw);
  return found.map(tidy).filter(text => /\p{L}{2}/u.test(text.replaceAll(HOLE, ' ')));
}

function walk(node, visit, parent = null, key = null) {
  if (!node || typeof node.type !== 'string') return;
  visit(node, parent, key);
  for (const [name, value] of Object.entries(node)) {
    if (Array.isArray(value)) value.forEach(item => walk(item, visit, node, name));
    else if (value && typeof value.type === 'string') walk(value, visit, node, name);
  }
}

function fromCode(file) {
  const tree = acorn.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'), { ecmaVersion: 'latest', sourceType: 'script' });
  const found = new Set();
  walk(tree, (node, parent, key) => {
    if (node.type === 'TemplateLiteral') {
      for (const text of segments(node.quasis.map(part => part.value.cooked).join(HOLE))) found.add(text.replaceAll(HOLE, '{}'));
    } else if (node.type === 'Literal' && typeof node.value === 'string') {
      if (parent?.type === 'Property' && key === 'key') return;
      if (parent?.type === 'BinaryExpression' && ['===', '!=='].includes(parent.operator)) return;
      if (parent?.type === 'CallExpression' && parent.callee.type === 'MemberExpression' && /^(querySelector|querySelectorAll|closest|matches|addEventListener|getItem|setItem|getAttribute|hasAttribute|removeAttribute)$/.test(parent.callee.property.name || '')) return;
      if (parent?.type === 'CallExpression' && parent.callee.name === '$') return;
      for (const text of segments(node.value)) {
        // Identificadores (ids, classes, ações) não são texto de tela.
        if (/^[a-z0-9_.:#/\-[\]=,?&]+$/.test(text) && !/[À-ÿ]/.test(text)) continue;
        found.add(text);
      }
    }
  });
  return found;
}

module.exports = { ROOT, fromCode, segments };
