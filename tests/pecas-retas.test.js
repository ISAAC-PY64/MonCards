'use strict';

// Os móveis e as construções do Santuário ficam numa grade reta. Uma caixa grande com um giro pequeno (o caixote tinha 7 graus)
// parece mal colocada. Aqui o desenho de cada peça roda de verdade, sem o 3D, e cada caixa precisa estar na direção da grade.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = path.join(__dirname, '..', 'MonCards2', 'mundo', 'src');
const read = name => fs.readFileSync(path.join(src, `${name}.js`), 'utf8');
// Inclinadas de propósito, acompanhando a barraca em que estão: os colchonetes do Acampamento.
const ALLOWED = [['acampamento', 1.5, 2.2]];

// Tudo o que não é caixa (THREE, materiais, texturas) vira um substituto que aceita qualquer uso.
const stub = () => new Proxy(function () {}, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === Symbol.iterator ? () => [][Symbol.iterator]() : key === 'length' ? 0 : stub()),
  apply: () => stub(), construct: () => stub(), set: () => true
});
function load() {
  const known = {
    Math, Object, Array, Number, String, Boolean, Map, Set, BRILHO: [], animar: [], caixa: (w, h, d) => ({ box: [w, h, d] }),
    hash: (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return x - Math.floor(x); }, mix: (a, b, t) => a + (b - a) * t, rnd: () => .5, rr: (a, b) => (a + b) / 2, pick: list => list[0]
  };
  const scope = new Proxy(known, { has: () => true, get: (own, key) => (key === Symbol.unscopables ? undefined : key in own ? own[key] : (own[key] = stub())) });
  const crate = read('4mundo').split('\n').filter(line => /^const caixote\b/.test(line)).join('\n');
  assert.ok(crate, 'o desenho do caixote mudou de lugar');
  const code = `${crate}\n${read('s2pecas').split('const PONTOS')[0]}\n${read('s6moveis').replace('Object.assign(PECAS, MOVEIS);', '')}\nreturn { ...PECAS, ...MOVEIS };`;
  return new Function('scope', `with (scope) { return (function () { ${code} })(); }`)(scope);
}
const tilt = angle => { const step = Math.PI / 4; return Math.abs(angle - Math.round(angle / step) * step); };

test('Santuário: nenhuma caixa grande fica meio virada nos móveis e nas construções', () => {
  const pieces = load();
  assert.ok(Object.keys(pieces).length > 50);
  let seen = 0;
  for (const [name, draw] of Object.entries(pieces)) for (const level of [1, 2, 3]) for (const style of ['1', '2', '3']) {
    draw((material, shape, x, y, z, color, turn) => {
      if (!Array.isArray(shape?.box)) return;
      seen++;
      const [w, , d] = shape.box;
      if (Math.min(w, d) <= .3 || ALLOWED.some(([piece, aw, ad]) => piece === name && aw === w && ad === d)) return;
      assert.ok(tilt(turn?.[1] || 0) < .01, `${name}, nível ${level}: caixa de ${w} × ${d} girada ${Math.round((turn?.[1] || 0) * 180 / Math.PI)}°`);
    }, level, style);
  }
  assert.ok(seen > 300, `só ${seen} caixas conferidas`);
});

test('Santuário: todo móvel e toda construção só giram em ângulos da grade', () => {
  const Rooms = require('../MonCards2/rules/rooms.js');
  for (const { id, first } of Rooms.ROOMS) if (first) {
    const spot = Rooms.snap(id, first.kind, first.x, first.z, 0);
    assert.deepEqual([spot.x, spot.z], [first.x, first.z], `${first.kind} começa fora da grade`);
    assert.equal(Rooms.blockedBy({ furniture: [] }, id, first.kind, first.x, first.z), null, first.kind);
  }
  assert.ok(Rooms.furnish({ next: 1 }).furniture.every(item => item.turn % 2 === 0));
});
