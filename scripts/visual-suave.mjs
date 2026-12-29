// Visual "Suave" (referências do dono, 29/12/2026): refaz MonCards2/css/suave-base.css a partir de manha-base.css e manha.css,
// trocando letras (Nunito, sem itálico), cantos cortados por cantos redondos e as cores. As medidas e a disposição são as de lá.
// O que é próprio do Suave é escrito à mão em css/suave.css. Cartas de monstro e de efeito ficam com o desenho de sempre.
// Mudou manha-base.css ou manha.css: rode "node scripts/visual-suave.mjs". Com --conferir, só avisa se está desatualizado.
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8').replace(/\r\n/g, '\n');
const CARD = /monster-card|effect-card|monster-open|\.mo-|metal/;
const DARK = /battle-stage|\.bf-(?!result|end|prize|again|more|surv)|\.lt-/;
const COLORS = { 'ffc53a': 'b9dc94', 'ffdf94': 'dcebc8', '402600': '1f5a37', '123049': '214e5f', '3b566a': '56705f', '0d5599': '22697f', '1a62ad': '3d7f50', 'fff9ec': 'fff9ee', 'f3dfb3': 'e6efd8', 'f5e8cb': 'f1f4e4', 'e9d7ae': 'e0ead2', 'ecdcb8': 'e0ead2', 'dcc28c': 'cfdcc0', 'ead6a8': 'e2e9d6', 'fff3d8': 'fff9ee', 'fff3d6': 'fff9ee', 'eee0bf': 'e2e9d6', 'e3d3ab': 'e4e9da', '6b5c3e': '56705f', '7a4a2b': '3d7f50', '5b3319': '2a5c3d', '8a4300': '8a4a12', '2b1a08': '214e5f', 'd9b878': 'e2e9d6' };

const scale = (value, k, from) => value.replace(/(\d*\.?\d+)(px|vw|svh)/g, (all, n, unit) => (unit !== 'px' ? +(n * k).toFixed(2) + unit : +n >= from ? Math.max(from, +(n * k).toFixed(1)) + unit : all));
// Placa inclinada vira pílula; canto cortado vira canto redondo. O recorte continua igual: o que passava da borda segue cortado.
function round(value) {
  if (!value.startsWith('polygon')) return value;
  const points = value.slice(8, -1).split(/,(?![^(]*\))/).length;
  return points > 4 ? 'inset(0 round 18px)' : 'inset(0 round 999px)';
}
function declaration(text, selector) {
  const at = text.indexOf(':');
  if (at < 0) return text;
  const name = text.slice(0, at).trim();
  let value = text.slice(at + 1).trim();
  if (name === 'clip-path') value = round(value);
  if (name === 'border-radius' && /^0( !important)?$/.test(value)) return '';
  if (name === 'font') {
    if (/--action/.test(value)) value = scale(value, .8, 14);
    else if (/--heading/.test(value)) value = scale(value, .88, 14);
    value = value.replace('italic ', '');
  }
  if (name === 'font-size') value = scale(value, .84, 16);
  if (name === 'font-style' && value === 'italic') value = 'normal';
  if (name === 'text-transform' && value === 'uppercase') value = 'none';
  if (!DARK.test(selector) && !/url\("data:/.test(value)) value = value.replace(/#([0-9a-f]{6})([0-9a-f]{2})?\b/gi, (all, base, alpha = '') => (COLORS[base.toLowerCase()] ? `#${COLORS[base.toLowerCase()]}${alpha}` : all));
  return `${name}: ${value}`;
}

let out = '/* Gerado por scripts/visual-suave.mjs a partir de manha-base.css e manha.css. Não edite aqui: o que é próprio do Suave fica em suave.css. */\n';
for (const file of ['MonCards2/css/manha-base.css', 'MonCards2/css/manha.css']) {
  out += read(file).replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/([^{};]*)\{([^{}]*)\}/g, (all, selector, body) => (/@font-face/.test(selector) ? '' : CARD.test(selector) && !/battle-stage/.test(selector) ? all : `${selector}{${body.split(/;(?![^(]*\))/).map(item => declaration(item, selector)).filter(item => item.trim()).join('; ')}}`))
    .replace(/\n{2,}/g, '\n');
}
const target = new URL('MonCards2/css/suave-base.css', root);
if (process.argv.includes('--conferir')) { if (!fs.existsSync(target) || read('MonCards2/css/suave-base.css') !== out) { console.error('suave-base.css está desatualizado: rode node scripts/visual-suave.mjs'); process.exit(1); } }
else { fs.writeFileSync(target, out); console.log('suave-base.css:', out.length); }
