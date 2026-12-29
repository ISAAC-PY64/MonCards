// Visual "Manhã": refaz MonCards2/css/manha-base.css a partir de MonCards/visual.css e MonCards2/css/mc2.css,
// trocando só cores, letras e degradês. Os cantos cortados e as placas inclinadas são os de sempre. As medidas e a disposição continuam vindo dos dois arquivos de sempre.
// Cartas de monstro, cartas de efeito e a luta não são trocadas. O que é escrito à mão fica em css/manha.css.
// Mudou visual.css ou mc2.css: rode "node scripts/visual-manha.mjs". Com --conferir, só avisa se está desatualizado.
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), 'utf8').replace(/\r\n/g, '\n');
const T = { scale: .8, ramp: [[.13, '#e9d7ae'], [.17, '#f5e8cb'], [.262, '#fff9ec'], [.5, '#f3dfb3']], ink: '#123049', soft: '#3b566a', gold: '#ffc53a', goldText: '#0d5599', onGold: '#402600', green: '#1d6b39', red: '#a32a22', greenFill: '#dcebc4', redFill: '#f8d8cb', orange: '#8a4300' };
// Partes que ficam com o visual de sempre.
const KEEP = /monster-card|effect-card|bf-(?!result|end|prize|again|more|surv)|lt-|cup-side|battle-stage/;

function hsl(hex) {
  let h = hex.slice(1);
  if (h.length < 5) h = [...h].map(c => c + c).join('');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const hue = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { H: hue * 60, S: d ? d / (1 - Math.abs(2 * l - 1)) : 0, L: l, alpha: h.slice(6) };
}
function color(hex, text) {
  const { H, S, L, alpha } = hsl(hex);
  const blue = H >= 195 && H <= 230 && S > .2;
  if (text) {
    if (L < .35) return blue ? T.onGold : hex;
    if (S < .12 || L > .93) return T.ink;
    if (blue) return L > .88 ? T.ink : T.soft;
    if (H > 38 && H < 62) return T.goldText;
    if (H >= 15 && H <= 38) return T.orange;
    return H >= 80 && H < 195 ? T.green : T.red;
  }
  if (blue && L < .46) return (T.ramp.find(([limit]) => L < limit)?.[1] || hex) + alpha;
  if (H > 36 && H < 50 && S > .6 && L > .45 && L < .72) return T.gold + alpha;
  if (H >= 130 && H < 195 && L < .28) return T.greenFill + alpha;
  if ((H > 325 || H < 16) && S > .3 && L < .33) return T.redFill + alpha;
  return hex;
}
const shrink = (value, k) => value.replace(/(\d*\.?\d+)(px|vw|svh)/g, (all, n, unit) => (unit !== 'px' || +n >= 20 ? +(n * k).toFixed(2) + unit : all));

// Título é em Sansita; o resto do que usa a letra de ação fica com a letra das cartas, no tamanho de sempre.
const TITLE = /(^|[\s,>(])h[1-4]\b|title/;

// Degradê de cores cheias, na última camada, vira a cor em que ele termina. Os transparentes ficam: são sombras sobre a arte.
function flatten(value) {
  const at = value.lastIndexOf('linear-gradient(');
  if (at < 0) return value;
  let depth = 0, end = at;
  for (; end < value.length; end++) { if (value[end] === '(') depth++; if (value[end] === ')' && !--depth) break; }
  const inside = value.slice(at, end + 1);
  if (value.slice(end + 1).trim() || /transparent|rgba|#[0-9a-f]{4}\b(?![0-9a-f])|#[0-9a-f]{8}\b|var\(/i.test(inside)) return value;
  return value.slice(0, at) + inside.match(/#[0-9a-f]{3,6}\b/gi).at(-1);
}

function declaration(text, selector) {
  const at = text.indexOf(':');
  if (at < 0) return text;
  const name = text.slice(0, at).trim();
  let value = text.slice(at + 1).trim();
  if (name === 'text-transform' && value === 'uppercase') value = 'none';
  if (name === 'background') value = /radial-gradient\(closest-side/.test(value) && !/egg-tap/.test(selector) ? 'none' : flatten(value);
  if (TITLE.test(selector)) {
    if (name === 'font-style' && value === 'italic') value = 'normal';
    if (/^font/.test(name) && /italic/.test(value) && /--action/.test(value)) value = shrink(value, T.scale).replace('italic ', '').replace('--action', '--heading');
    else if (name === 'font-size' && /^(clamp|min|max|\d)/.test(value) && !/em/.test(value)) value = shrink(value, T.scale + .04);
  }
  if (!name.startsWith('--')) {
    const text = /^(color|fill|stroke)$/.test(name);
    const drawn = name === 'stroke' && /dial|ring/.test(selector);
    if (!/url\("data:/.test(value)) value = value.replace(/#[0-9a-fA-F]{3,8}\b/g, hex => color(hex, text && !drawn));
    if (text && !drawn) value = value.replace(/var\(--gold(-light)?\)/, 'var(--gold-text)').replace(/var\(--deep\)/, 'var(--on-gold)');
  }
  return `${name}: ${value}`;
}

let out = '/* Gerado por scripts/visual-manha.mjs a partir de visual.css e mc2.css. Não edite aqui: o que é próprio da Manhã fica em manha.css. */\n';
for (const [file, up] of [['MonCards/visual.css', '../../MonCards/'], ['MonCards2/css/mc2.css', '']]) {
  out += read(file).replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/([^{};]*)\{([^{}]*)\}/g, (all, selector, body) => (/@font-face|:root/.test(selector) || KEEP.test(selector) ? all : `${selector}{${body.split(/;(?![^(]*\))/).map(item => declaration(item, selector)).join('; ')}}`))
    .replace(/url\("(?!data:|http|\.\.\/)([^"]+)"\)/g, (all, path) => `url("${up}${path}")`).replace(/\n{2,}/g, '\n');
}
const target = new URL('MonCards2/css/manha-base.css', root);
if (process.argv.includes('--conferir')) { if (!fs.existsSync(target) || read('MonCards2/css/manha-base.css') !== out) { console.error('manha-base.css está desatualizado: rode node scripts/visual-manha.mjs'); process.exit(1); } }
else { fs.writeFileSync(target, out); console.log('manha-base.css:', out.length); }
