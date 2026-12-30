// Temas claro e cinza (pedido do dono, 29/12/2026): faz MonCards2/css/temas.css a partir de visual.css, mc2.css e azul.css.
// Repete só as declarações de cor, com os mesmos seletores, trocando cada cor pela do tema. A folha só é ligada nos temas "claro2" e
// "cinza" (js/tema.js), depois das outras: a ordem das regras continua a mesma. O que é à mão fica em css/temas-extra.css.
// Mudou uma dessas folhas: rode "node scripts/temas.mjs". Com --conferir, só avisa se está desatualizado.
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8').replace(/\r\n/g, '\n');
// Cartas, luta, a cena do foco e o que fica sobre uma arte têm as próprias cores, iguais em todos os temas.
const SAME = /monster-card|effect-card|metal|\.bf-|\.lt-|battle-stage|\.is-3d|camp-3d|\.focus\b|\.focus-(?!gain|gold)|\.rest-|portal-wipe|passage-|theme-pic|\.l3-|heal-|heart-button|count-badge|\.danger|\.hero|me-strip|cover-show|face-off|win-|chest-scene|trained-art|faint-tag|talk|tour|hero-pick|\.map|\.node|\.stop-|\.scenery|tier/;
const NAMES = /^(background|border|outline|color|fill|stroke|box-shadow|text-shadow|caret|accent|text-decoration|-webkit-text|column-rule|--)/;
function hsl(hex) {
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
}
const hex = (h, s, l) => { const f = n => { const q = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(q - 3, 9 - q, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
// Devolve [claro, cinza]. No cinza, o azul perde a cor e o resto fica. No claro, os fundos clareiam e as letras escurecem.
function pick(color, role) {
  const [h, s, l] = hsl(color);
  const blue = h >= 185 && h <= 250 && s > .12;
  const same = `#${color}`, gray = blue ? hex(210, Math.min(s, .07), l) : same;
  let light = same;
  if (role === 'text') { if (l > .5) light = h >= 28 && h < 62 && s > .5 && l < .93 ? '#855600' : h >= 80 && h < 170 && s > .2 ? '#1d6b39' : (h < 28 || h > 330) && s > .5 && l < .93 ? '#a3341f' : l > .88 ? '#0a2747' : '#46607e'; }
  else if (role === 'line') { if (blue) light = '#b3c6dc'; else if (l > .9) light = '#5b7492'; }
  else if (role === 'back') { if (blue && l < .6) light = l < .135 ? '#dfe8f3' : l < .23 ? '#f6f9fd' : l < .275 ? '#e9f0f9' : '#c9dbf0'; else if (h >= 80 && h < 185 && l < .4) light = '#d6eedb'; else if (h < 60 && l < .35) light = '#f4e3c0'; }
  return light === same && gray === same ? null : [light, gray];
}
const tokens = new Map();
function token(all, role) {
  let hex = all.slice(1).toLowerCase();
  if (hex.length < 5) hex = [...hex].map(c => c + c).join('');
  const alpha = hex.slice(6), found = pick(hex.slice(0, 6), role);
  if (!found) return all;
  const key = found.map(c => c + alpha).join('|');
  if (!tokens.has(key)) tokens.set(key, `--t${tokens.size}`);
  return `var(${tokens.get(key)})`;
}
const roleOf = name => (/^(color|fill|caret|-webkit-text|text-decoration)/.test(name) || /^--(gold|accent|gold-light|gold-text|cream|ink|muted)$/.test(name) ? 'text' : /^(border|outline|stroke|column)/.test(name) || /^--(edge|line|green-line)$/.test(name) ? 'line' : /shadow/.test(name) ? 'shadow' : 'back');
function declaration(text) {
  const at = text.indexOf(':'), name = text.slice(0, at).trim();
  if (at < 0 || !NAMES.test(name) || /radius|^--(action|body|heading|cut|slant|hud|tabs|gate|deco)/.test(name)) return null;
  const role = roleOf(name);
  const value = text.slice(at + 1).trim().replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)|#[0-9a-fA-F]{3,8}\b/g, all => (all[0] !== '#' ? all : role === 'shadow' ? token(all, 'line') : token(all, role)));
  return `${name}: ${value}`;
}
// Corta por `end` fora de aspas e parênteses.
function split(text, end) {
  const parts = []; let depth = 0, quote = '', from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c; else if (c === '(') depth++; else if (c === ')') depth--; else if (c === end && !depth) { parts.push(text.slice(from, i)); from = i + 1; }
  }
  return [...parts, text.slice(from)];
}
function rules(css) {
  let out = '', i = 0;
  while (i < css.length) {
    let open = i, quote = '';
    for (; open < css.length; open++) { const c = css[open]; if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c; else if (c === '{' || c === ';') break; }
    if (open >= css.length) break;
    if (css[open] === ';') { i = open + 1; continue; }
    let depth = 1, end = open + 1; quote = '';
    for (; end < css.length && depth; end++) { const c = css[end]; if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c; else if (c === '{') depth++; else if (c === '}') depth--; }
    const selector = css.slice(i, open).trim(), body = css.slice(open + 1, end - 1);
    i = end;
    if (/^@(font-face|keyframes|-webkit-keyframes)/.test(selector)) continue;
    if (selector[0] === '@') { const inner = rules(body); if (inner) out += `${selector} {\n${inner}}\n`; continue; }
    const kept = split(selector, ',').filter(part => !SAME.test(part)).join(',').trim();
    if (!kept) continue;
    const list = split(body, ';').map(declaration).filter(Boolean);
    if (list.length) out += `${kept} { ${list.join('; ')}; }\n`;
  }
  return out;
}
const body = rules([read('MonCards/visual.css').replaceAll('url("Assets/', 'url("../../MonCards/Assets/'), read('MonCards2/css/mc2.css'), read('MonCards2/css/azul.css')].join('\n').replace(/\/\*[\s\S]*?\*\//g, ''));
const palette = i => [...tokens].map(([key, name]) => `${name}: ${key.split('|')[i]};`).join(' ');
const out = `/* Gerado por scripts/temas.mjs. Não edite aqui: o que é à mão fica em temas-extra.css. */\nhtml { color-scheme: light; ${palette(0)} }\nhtml[data-tema="cinza"] { color-scheme: dark; ${palette(1)} }\n${body}`;
const target = new URL('MonCards2/css/temas.css', root);
if (process.argv.includes('--conferir')) { if (!fs.existsSync(target) || read('MonCards2/css/temas.css') !== out) { console.error('temas.css está desatualizado: rode "node scripts/temas.mjs".'); process.exit(1); } }
else { fs.writeFileSync(target, out); console.log('temas.css:', out.length, 'cores:', tokens.size); }
