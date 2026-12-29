// Temas escuros (pedido do dono, 29/12/2026): faz MonCards2/css/temas.css a partir de suave-base.css e suave.css.
// Repete só as declarações de cor, com os mesmos seletores, trocando cada cor pela do tema. A folha só é ligada nos temas "escuro" (azul) e
// "cinza" (js/tema.js), depois das outras: a ordem das regras continua a mesma. O que é à mão fica em css/temas-extra.css.
// Mudou suave-base.css ou suave.css: rode "node scripts/temas.mjs". Com --conferir, só avisa se está desatualizado.
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8').replace(/\r\n/g, '\n');
// Cartas, luta e a cena do foco têm as próprias cores, iguais em todos os temas.
const SAME = /monster-card|effect-card|monster-open|\.mo-|metal|\.bf-(?!end|result|prize|again|more|surv)|\.lt-|\.is-3d|camp-3d|\.focus\b|\.focus-|\.rest-|portal-wipe|passage-|world-cover|start-focus|study-dial|dial-|theme-pic|\.l3-/;
const NAMES = /^(background|border|outline|color|fill|stroke|box-shadow|text-shadow|caret|accent|text-decoration|-webkit-text|column-rule|--)/;
// Superfícies e letras de cada tema: [azul, cinza].
const P = { page: ['#041a35', '#1b1d1f'], panel: ['#0c2d55', '#2a2d30'], field: ['#123a69', '#363a3e'], chosen: ['#1c5288', '#4a5055'], line: ['#2b5688', '#50565b'], text: ['#eef5ff', '#f1f2f2'], muted: ['#b3c8e2', '#bec4c7'], green: ['#a9dca0', '#b4d8a8'], red: ['#ffb1a6', '#ffb1a6'], amber: ['#ffcf8a', '#f5cc92'], edge: ['#7fb58a', '#8fb492'] };

function hsl(hex) {
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
}
function pick(hex, role) {
  const [h, s, l] = hsl(hex);
  if (role === 'text') {
    if (l > .55) return null;
    if (s > .3 && (h < 18 || h > 340)) return P.red;
    if (h >= 18 && h < 55 && s > .3) return P.amber;
    if (h >= 80 && h < 165) return ['56705f', '3f5f4c', '3f5f55', '4d6354', '5d6f62'].includes(hex) ? P.muted : P.green;
    return P.text;
  }
  if (role === 'line') {
    if (l < .45 && !(h >= 80 && h < 165)) return null;
    if (hex === '5f8f5f') return P.edge;
    return l > .55 && s < .75 || l > .85 ? P.line : null;
  }
  if (l < .62 || hex === '5fe08d') return null; // 5fe08d: a bolinha de quem está online
  if (h < 58 && s > .75 && l < .88) return null; // dourados
  if (h < 20 && l < .92) return ['#5a2a2c', '#4d3233']; // avisos
  if (l > .955) return P.panel;
  if (h >= 60 && h < 130 && s > .35 && l < .87) return P.chosen;
  return l > .9 ? P.field : ['e0ead2', 'cfdfc2', 'e0ebd2'].includes(hex) ? P.page : P.chosen;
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
const roleOf = name => (/^(color|fill|caret|-webkit-text|text-decoration)/.test(name) || /^--(gold-light|gold-text|on-gold|cream|ink|muted)$/.test(name) ? 'text' : /^(border|outline|stroke|column)/.test(name) || /^--(edge|line|green-line)$/.test(name) ? 'line' : /shadow/.test(name) ? 'shadow' : 'back');
function declaration(text) {
  const at = text.indexOf(':'), name = text.slice(0, at).trim();
  if (at < 0 || !NAMES.test(name) || /radius|^--(action|body|heading|cut|slant|hud|tabs|gate|deco)/.test(name)) return null;
  const role = roleOf(name);
  const value = text.slice(at + 1).trim().replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)|#[0-9a-fA-F]{3,8}\b/g, all => (all[0] !== '#' ? all : role === 'shadow' ? (hsl(all.length < 6 ? [...all.slice(1, 4)].map(c => c + c).join('') : all.slice(1, 7))[2] > .7 && name === 'text-shadow' ? '#0000' : token(all, 'line')) : token(all, role)));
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
const body = rules(['MonCards2/css/suave-base.css', 'MonCards2/css/suave.css'].map(read).join('\n').replace(/\/\*[\s\S]*?\*\//g, ''));
const palette = i => `${Object.entries(P).map(([name, pair]) => `--${name}-t: ${pair[i]};`).join(' ')} ${[...tokens].map(([key, name]) => `${name}: ${key.split('|')[i]};`).join(' ')}`;
const out = `/* Gerado por scripts/temas.mjs. Não edite aqui: o que é à mão fica em temas-extra.css. */\nhtml { color-scheme: dark; ${palette(0)} }\nhtml[data-tema="cinza"] { ${palette(1)} }\n${body}`;
const target = new URL('MonCards2/css/temas.css', root);
if (process.argv.includes('--conferir')) { if (!fs.existsSync(target) || read('MonCards2/css/temas.css') !== out) { console.error('temas.css está desatualizado: rode "node scripts/temas.mjs".'); process.exit(1); } }
else { fs.writeFileSync(target, out); console.log('temas.css:', out.length, 'cores:', tokens.size); }
