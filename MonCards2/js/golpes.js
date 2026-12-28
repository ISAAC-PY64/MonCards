'use strict';
// Desenho próprio de cada poder. As peças pintadas (MonCards2/art/golpes/, feitas por scripts/golpes-pecas.py) são montadas em cenas: funções do tempo (t de 0 a 1),
// desenhadas em duas telas, atrás e na frente dos monstros. A arte do monstro nunca é mexida.
// A = quem usa, B = adversário: { x, y, r, feet } em pixels da arena.
const Golpes = (() => {
  const TAU = Math.PI * 2;
  const seg = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
  const out = t => 1 - (1 - t) ** 3;
  const back = t => (t <= 0 ? 0 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2); // passa um pouco do ponto e volta
  const hump = t => Math.sin(Math.max(0, Math.min(1, t)) * Math.PI);
  const mix = (a, b, t) => a + (b - a) * t;
  const rnd = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  const fade = (t, a = .8) => 1 - seg(t, a, 1);

  // ---------- peças ----------
  const NAMES = ['agua', 'aureola', 'casco', 'chama', 'corte', 'escudo', 'fenda', 'flor', 'folha', 'geada', 'pena', ...['bloco', 'cristal', 'lava', 'nevoa', 'pedra', 'pico', 'raiz', 'rocha'].flatMap(name => [0, 1, 2].map(i => `${name}-${i}`)), 'metal-0', 'metal-1', 'poeira-0', 'poeira-1'];
  // Só na primeira luta: quem não luta não baixa nada disso.
  const art = {};
  function load() { for (const name of NAMES) if (!art[name]) { const image = art[name] = new Image(); image.src = `../MonCards2/art/golpes/${name}.webp`; image.decode?.().catch(() => {}); } }
  // ax/ay: ponto da peça que fica em (x, y). show: quanto dela já saiu do chão. frame: quadro das chamas.
  function put(c, name, x, y, w, { rot = 0, ax = .5, ay = .5, flip = 1, alpha = 1, show = 1, frame = null, tall = 1 } = {}) {
    const image = art[name];
    if (!image?.naturalWidth || w <= 0 || alpha <= 0 || show <= 0) return;
    const cells = frame === null ? 1 : 10, sw = image.naturalWidth / cells, sh = image.naturalHeight, h = w * sh / sw * tall, k = Math.min(1, show);
    c.save(); c.globalAlpha *= Math.min(1, alpha); c.translate(x, y); c.rotate(rot); c.scale(flip, 1);
    c.drawImage(image, frame === null ? 0 : (Math.floor(frame) % 10) * sw, 0, sw, sh * k, -w * ax, -h * ay + h * (1 - k), w, h * k); c.restore();
  }
  function glow(c, x, y, r, color, alpha = 1) {
    if (r <= 0 || alpha <= 0) return;
    c.save(); c.globalAlpha *= Math.min(1, alpha); c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(.45, `${color}66`); g.addColorStop(1, `${color}00`);
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.restore();
  }
  // Escurece o chão em volta: dá peso à cena e destaca as peças claras.
  function shade(c, x, y, rx, ry, alpha, color = '#150a20') {
    if (alpha <= 0 || rx <= 0) return;
    c.save(); c.globalAlpha *= alpha; c.translate(x, y); c.scale(1, ry / rx); const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, color); g.addColorStop(.6, `${color}aa`); g.addColorStop(1, `${color}00`); c.fillStyle = g; c.fillRect(-rx, -rx, rx * 2, rx * 2); c.restore();
  }
  // Onda de choque: anel com brilho, mais grosso na frente.
  function wave(c, x, y, r, t, color, squash = .3) {
    if (t <= 0 || t >= 1) return;
    const R = r * out(t); c.save(); c.globalCompositeOperation = 'lighter';
    for (const [w, a] of [[.36, .16], [.16, .3], [.035, .8]]) { c.globalAlpha = a * (1 - t); c.strokeStyle = w < .05 ? '#ffffff' : color; c.lineWidth = r * w * (1 - t * .7); c.beginPath(); c.ellipse(x, y, R, R * squash, 0, 0, TAU); c.stroke(); }
    c.restore();
  }
  function spark(c, x, y, r, color = '#ffffff', turn = 0) {
    if (r <= .3) return;
    glow(c, x, y, r * 1.5, color, .8); c.save(); c.translate(x, y); c.rotate(turn); c.fillStyle = '#ffffff'; c.beginPath();
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; c.moveTo(Math.cos(a) * r, Math.sin(a) * r); c.quadraticCurveTo(0, 0, Math.cos(a + TAU / 4) * r, Math.sin(a + TAU / 4) * r); c.quadraticCurveTo(0, 0, Math.cos(a) * r, Math.sin(a) * r); }
    c.moveTo(r, 0); for (let i = 1; i <= 4; i++) { const a = i / 4 * TAU; c.quadraticCurveTo(0, 0, Math.cos(a) * r, Math.sin(a) * r); } c.fill(); c.restore();
  }
  function ember(c, x, y, r, alpha) { glow(c, x, y, r * 3.4, '#ff7a14', alpha); c.save(); c.globalAlpha *= alpha; c.fillStyle = '#fff3a6'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.restore(); }
  // Raio: quebra ao meio várias vezes, afina na ponta e tem brilho, contorno âmbar e miolo branco.
  function bolt(c, x1, y1, x2, y2, width, seed, rough = .2, forks = 0) {
    let points = [[x1, y1], [x2, y2]], jag = Math.hypot(x2 - x1, y2 - y1) * rough, n = seed;
    for (let level = 0; level < 5; level++, jag *= .52) points = points.flatMap((p, i) => { if (!i) return [p]; const q = points[i - 1], dx = p[0] - q[0], dy = p[1] - q[1], d = Math.hypot(dx, dy) || 1, o = (rnd(n++) - .5) * 2 * jag; return [[(p[0] + q[0]) / 2 - dy / d * o, (p[1] + q[1]) / 2 + dx / d * o], p]; });
    const last = points.length - 1, side = k => { const l = []; for (let i = 0; i <= last; i++) { const [ax, ay] = points[Math.max(0, i - 1)], [bx, by] = points[Math.min(last, i + 1)], d = Math.hypot(bx - ax, by - ay) || 1, w = k * width * (1 - .62 * i / last); l.push([points[i][0] - (by - ay) / d * w, points[i][1] + (bx - ax) / d * w, points[i][0] + (by - ay) / d * w, points[i][1] - (bx - ax) / d * w]); } return l; };
    const fill = (k, color) => { const l = side(k); c.fillStyle = color; c.beginPath(); l.forEach(p => c.lineTo(p[0], p[1])); l.reverse().forEach(p => c.lineTo(p[2], p[3])); c.closePath(); c.fill(); };
    c.save(); c.globalCompositeOperation = 'lighter'; const base = c.globalAlpha; c.globalAlpha = base * .2; fill(5, '#ffb300'); c.globalAlpha = base * .3; fill(2.8, '#ffc933'); c.restore();
    fill(1.5, '#c46a00'); fill(1.05, '#ffd930'); fill(.5, '#ffffff');
    for (let i = 1; i <= forks; i++) { const p = points[Math.floor(last * (.2 + i / (forks + 1) * .65))], a = Math.atan2(y2 - y1, x2 - x1) + (rnd(seed + i * 9) > .5 ? 1 : -1) * mix(.5, 1.2, rnd(seed + i * 5)), l = Math.hypot(x2 - x1, y2 - y1) * mix(.2, .36, rnd(seed + i)); bolt(c, p[0], p[1], p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l, width * .5, seed + i * 77, .24); }
  }
  const dust = (c, x, y, r, t, seed = 0, n = 8) => { if (t <= 0 || t >= 1) return; for (let i = 0; i < n; i++) { const a = i / n * TAU + rnd(seed + i); put(c, `poeira-${i % 2}`, x + Math.cos(a) * r * mix(.7, 1.9, out(t)), y + Math.sin(a) * r * .38 - t * r * .3, r * mix(.55, 1.15, t) * mix(.7, 1.1, rnd(seed + i * 3)), { alpha: (1 - t) * .95, flip: i % 3 ? 1 : -1 }); } };
  // Pedaços que voam para fora e caem.
  const chips = (c, names, x, y, r, t, n, size, seed = 0) => { if (t <= 0 || t >= 1) return; for (let i = 0; i < n; i++) { const a = -Math.PI * mix(.08, .92, rnd(seed + i)), v = mix(1, 2.1, rnd(seed + i * 7)); put(c, names[i % names.length], x + Math.cos(a) * r * v * t * 1.3, y + Math.sin(a) * r * v * t * 1.5 + t * t * r * 2.3, r * size * mix(.6, 1.2, rnd(seed + i * 3)), { rot: t * 9 * (rnd(i) - .5) + i, alpha: Math.min(1, (1 - t) * 3) }); } };
  const ground = (A, B, k) => ({ x: mix(A.x, B.x, k), y: mix(A.feet, B.feet, k) });
  // Peças em roda, das de trás para as da frente.
  const circle = (n, turn, front, draw) => Array.from({ length: n }, (_, i) => [i, i / n * TAU + turn]).filter(([, a]) => (Math.sin(a) > 0) === front).sort((p, q) => Math.sin(p[1]) - Math.sin(q[1])).forEach(([i, a]) => draw(i, a, Math.cos(a), Math.sin(a)));

  // ---------- os poderes: [duração em ms, desenho(c, t, front, A, B)] ----------
  const all = {
    // Ignis: brasas viram um círculo de fogo, que cresce em três tempos até explodir para cima.
    Ignis: [1300, (c, t, front, A) => {
      const r = A.r, step = [0, .18, .38].reduce((sum, s, i) => sum + back(seg(t, s, s + .16)) * [.38, .27, .5][i], 0), end = fade(t, .76);
      if (!front) { shade(c, A.x, A.feet, r * 2.3, r * .8, .75 * Math.min(1, step) * end, '#2b0608'); glow(c, A.x, A.y + r * .2, r * 2.5 * step, '#ff5a10', .85 * end); }
      circle(16, .1, front, (i, a, x, y) => put(c, 'chama', A.x + x * r * 1.14, A.feet + y * r * .34 + r * .06, r * (front ? .42 : .74) * step * mix(.8, 1.15, rnd(i)), { ay: .97, frame: t * 34 + i * 3, flip: i % 2 ? 1 : -1, tall: front ? .72 : 1.35, alpha: end * 1.2, rot: x * .16 }));
      if (front) { wave(c, A.x, A.feet, r * 2.4, seg(t, .38, .74), '#ff7a14'); for (let i = 0; i < 18; i++) { const k = seg(t, .2 + rnd(i) * .35, .7 + rnd(i) * .3); if (k > 0 && k < 1) ember(c, A.x + (rnd(i + 9) - .5) * r * 2.6 + Math.sin(k * 9 + i) * r * .12, A.feet - out(k) * r * 2.8, r * .035 * (1.5 - k), 1 - k); } }
    }],
    // Magmor: placas de rocha com lava nas frestas se encaixam numa couraça em arco.
    Magmor: [1300, (c, t, front, A) => {
      const r = A.r, end = fade(t, .82), beat = hump(seg(t, .46, .8));
      if (!front) { shade(c, A.x, A.feet, r * 2, r * .7, .7 * seg(t, .1, .4) * end, '#2b0608'); glow(c, A.x, A.y, r * (1.7 + beat * .7), '#ff4a0c', .85 * seg(t, .1, .5) * end); return; }
      for (let row = 1; row >= 0; row--) for (let i = 0; i < 9 - row; i++) {
        const n = 8 - row, a = -Math.PI * 1.14 + i / n * Math.PI * 1.28, k = back(seg(t, i * .024 + row * .05, .28 + i * .024 + row * .05)), d = mix(3, 1.17 + row * .36, k) * r;
        put(c, `lava-${(i + row) % 3}`, A.x + Math.cos(a) * d, A.y + Math.sin(a) * d + r * .08, r * (row ? .56 : .66), { rot: a + Math.PI / 2 + (1 - k) * 3, alpha: Math.min(1, k * 2) * end });
      }
      c.globalAlpha = end; for (let i = 0; i < 9; i++) { const a = -Math.PI * 1.14 + i / 8 * Math.PI * 1.28; glow(c, A.x + Math.cos(a) * r * 1.3, A.y + Math.sin(a) * r * 1.3, r * .62, '#ff7a14', beat * .75); }
      chips(c, ['lava-0', 'lava-2'], A.x, A.feet, r, seg(t, .3, .8), 9, .16, 4); dust(c, A.x, A.feet, r, seg(t, .28, .7), 3, 6);
    }],
    // Draquilo: duas fitas de maré sobem girando em volta do corpo, e a água cura.
    Aquilo: [1400, (c, t, front, A) => {
      const r = A.r, end = fade(t, .8), up = out(seg(t, 0, .7)), water = art.agua, w = water.naturalWidth, h = water.naturalHeight;
      if (!front) { shade(c, A.x, A.feet, r * 2, r * .7, .55 * up * end, '#04205a'); glow(c, A.x, A.y, r * 2.2, '#1f9df5', .8 * hump(t * 1.1)); }
      if (w) for (let band = 0; band < 2; band++) {
        const point = k => { const a = band * Math.PI + k * TAU * 1.2 + t * 6.5; return { a, x: A.x + Math.cos(a) * r * mix(1.5, 1, k), y: A.feet - k * r * 2.05 * up + Math.sin(a) * r * .32 }; };
        for (let i = 0; i < 64; i++) {
          const p = point(i / 64), q = point((i + 1) / 64); if ((Math.sin(p.a) > 0) !== front) continue;
          const thick = r * .46 * Math.sin((i + 3) / 70 * Math.PI) ** .7 * mix(.72, 1.1, (Math.sin(p.a) + 1) / 2), length = Math.hypot(q.x - p.x, q.y - p.y) + 1.2, sx = ((i * 9 + t * 900) % (w - 12));
          c.save(); c.globalAlpha = end * (front ? 1 : .85); c.translate(p.x, p.y); c.rotate(Math.atan2(q.y - p.y, q.x - p.x)); if (q.x < p.x) c.scale(1, -1); c.drawImage(water, sx, 0, 9, h, 0, -thick / 2, length, thick); c.restore();
        }
      }
      if (front) { wave(c, A.x, A.feet, r * 2.1, seg(t, 0, .4), '#39b6ff'); for (let i = 0; i < 14; i++) { const k = seg(t, .15 + rnd(i) * .4, .55 + rnd(i) * .4); if (k > 0 && k < 1) { const x = A.x + (rnd(i + 3) - .5) * r * 2.4, y = A.feet - k * r * 2.5; if (i % 3) { glow(c, x, y, r * .16, '#7fe0ff', hump(k)); c.save(); c.globalAlpha = hump(k); c.fillStyle = '#e9fbff'; c.beginPath(); c.arc(x, y, r * .045, 0, TAU); c.fill(); c.restore(); } else spark(c, x, y, r * .24 * hump(k), '#7dffc0', k * 2); } } }
    }],
    // Nebulus: a névoa chega dos dois lados e fecha um véu que gira.
    Nébulo: [1450, (c, t, front, A) => {
      const r = A.r, k = out(seg(t, 0, .4)), end = fade(t, .76);
      if (!front) { shade(c, A.x, A.y, r * 2.1 * k, r * 1.9 * k, .95 * end, '#122a66'); glow(c, A.x, A.y, r * 1.8 * k, '#5a8dff', .55 * end); }
      for (let row = 0; row < 3; row++) circle(8, t * (row % 2 ? -2.2 : 2.6) + row, front, (i, a, x, y) => {
        const side = x < 0 ? -1 : 1; if (front && row === 1 && Math.abs(x) < .55) return;
        put(c, `nevoa-${(i + row) % 3}`, A.x + mix(side * r * 3.6, x * r * 1.45, k), A.feet - row * r * .78 + y * r * .34, r * mix(1, 1.45, rnd(i + row * 9)), { flip: i % 2 ? 1 : -1, alpha: (front ? .8 : .95) * k * end });
      });
      if (front) for (let i = 0; i < 7; i++) spark(c, A.x + Math.cos(i * 2.4 + t * 3) * r * 1.5, A.y + Math.sin(i * 1.7) * r * 1.05, r * .2 * hump(seg(t, .3 + i * .05, .62 + i * .05)), '#9cc4ff');
    }],
    // Sylvi: raízes saem da terra, se enrolam dos lados e florescem.
    Sylvi: [1500, (c, t, front, A) => {
      const r = A.r, end = fade(t, .84);
      if (!front) { shade(c, A.x, A.feet, r * 2, r * .7, .6 * seg(t, 0, .3) * end, '#0d2b12'); glow(c, A.x, A.y + r * .3, r * 2.1, '#7ee04a', .7 * seg(t, .1, .5) * end); }
      [[-1.28, 0, .92, 1, 0], [1.3, 0, .96, -1, 1], [-.92, -.14, 1.05, 1, 2], [.95, -.14, 1.08, -1, 0], [-1.12, .3, .52, 1, 1], [1.1, .3, .5, -1, 2]].forEach(([dx, dy, size, flip, kind], i) => {
        if ((dy > 0) !== front) return; const grow = out(seg(t, i * .035, .42 + i * .035)), w = r * size, x = A.x + dx * r, y = A.feet + dy * r, high = w * 2.2;
        put(c, `raiz-${kind}`, x, y, w, { ay: 1, flip, show: grow, alpha: end });
        for (let j = 0; j < 5; j++) { const at = .22 + j * .14, open = back(seg(t, .2 + j * .05 + i * .02, .4 + j * .05 + i * .02)); if (grow > at) put(c, 'folha', x + flip * (at - .55) * w * .55 + (j % 2 ? 1 : -1) * w * .1, y - high * at * .92, w * .46 * open, { ax: .06, rot: (j % 2 ? -.6 : Math.PI + .6), alpha: end }); }
        const bloom = back(seg(t, .46 + i * .03, .64 + i * .03)); put(c, 'flor', x + flip * w * .1, y - high * .8, w * .46 * bloom, { rot: t * 1.2 + i, alpha: end }); if (i % 2) put(c, 'flor', x - flip * w * .2, y - high * .34, w * .34 * bloom, { rot: i, alpha: end });
      });
      if (front) { dust(c, A.x, A.feet + r * .1, r, seg(t, .02, .4), 7, 6); for (let i = 0; i < 12; i++) { const k = seg(t, .4 + rnd(i) * .2, .85 + rnd(i) * .15); if (k > 0 && k < 1) i % 3 ? put(c, 'folha', A.x + (rnd(i + 4) - .5) * r * 3 + Math.sin(k * 6 + i) * r * .2, A.feet - r * mix(.3, 2.3, k), r * .24, { rot: k * 7 + i, alpha: hump(k) }) : spark(c, A.x + (rnd(i) - .5) * r * 2.4, A.feet - r * 2 * k, r * .2 * hump(k), '#c8ff7a'); } }
    }],
    // Bronti: um casco enorme desce e cobre o monstro.
    Bronti: [1300, (c, t, front, A) => {
      const r = A.r, k = seg(t, 0, .26), land = seg(t, .24, .62), drop = (1 - k * k) * r * 2.4, end = fade(t, .82), punch = 1 + .07 * Math.sin(seg(t, .26, .5) * 9) * (1 - seg(t, .26, .5));
      if (!front) { shade(c, A.x, A.feet, r * 2.1, r * .7, .75 * k * end, '#0d2b12'); glow(c, A.x, A.y, r * 2.6, '#5fe04a', .8 * land * end); return; }
      put(c, 'casco', A.x, A.feet + r * .34 - drop, r * 3.05 * punch, { ay: .97, alpha: Math.min(1, k * 3) * end });
      wave(c, A.x, A.feet + r * .1, r * 2.8, land, '#9bff5a'); dust(c, A.x, A.feet + r * .2, r * 1.15, seg(t, .25, .7), 2, 9);
      for (let i = 0; i < 6; i++) spark(c, A.x + (rnd(i) - .5) * r * 2.2, A.y - r * mix(-.5, 1, rnd(i + 8)), r * .3 * hump(seg(t, .36 + i * .05, .6 + i * .05)), '#e6ff9a');
    }],
    // Voltik: junta uma bola de energia e solta um raio que se divide e prende o adversário.
    Voltik: [1150, (c, t, front, A, B) => {
      const r = A.r, charge = seg(t, 0, .28), hit = seg(t, .28, .36), end = fade(t, .76), beat = Math.floor(t * 24), d = Math.hypot(B.x - A.x, B.y - A.y) || 1, from = { x: A.x + (B.x - A.x) / d * r * .95, y: A.y + (B.y - A.y) / d * r * .75 };
      if (!front) { shade(c, A.x, A.feet, r * 2, r * .7, .6 * charge * (1 - hit), '#241a48'); shade(c, B.x, B.feet, B.r * 2.2, B.r * .8, .75 * hit * end, '#241a48'); glow(c, B.x, B.y, B.r * 2.4, '#ffb300', .85 * hit * end); circle(5, beat * .7, false, (i, a, x, y) => { if (hit) { c.globalAlpha = end; bolt(c, B.x + x * B.r * 1.3, B.y + y * B.r, B.x - x * B.r * 1.2, B.y + B.r * .8 * (rnd(beat + i) - .3), B.r * .03, beat * 11 + i * 31, .22); } }); return; }
      const ball = t < .36 ? out(charge) : 1 - seg(t, .36, .6);
      if (ball > 0) { glow(c, from.x, from.y, r * 1.5 * ball, '#ffb300', 1); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + beat * 1.3, l = r * mix(1.3, .8, charge); bolt(c, from.x + Math.cos(a) * l * ball, from.y + Math.sin(a) * l * ball, from.x, from.y, r * .026, beat * 7 + i * 20, .24); } glow(c, from.x, from.y, r * .55 * ball, '#ffffff', 1); }
      if (hit > 0 && t < .66) { c.save(); c.globalAlpha = 1 - seg(t, .54, .66); bolt(c, from.x, from.y, B.x, B.y, r * .085, beat * 13, .13, 4); c.restore(); }
      wave(c, B.x, B.y, B.r * 2.3, seg(t, .3, .6), '#ffd930', .8); glow(c, B.x, B.y, B.r * 1.5, '#ffffff', 1 - seg(t, .32, .46) - (t < .3 ? 1 : 0));
      if (hit > 0) { c.globalAlpha = end; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI + beat * .9; bolt(c, B.x + Math.cos(a) * B.r * 1.3, B.y + Math.sin(a) * B.r * .95 + B.r * .2, B.x + Math.cos(a + 2.2) * B.r * 1.25, B.y + Math.sin(a + 2.6) * B.r * .8, B.r * .036, beat * 5 + i * 19, .25); } for (let i = 0; i < 6; i++) spark(c, B.x + (rnd(beat + i) - .5) * B.r * 2.8, B.y + (rnd(beat * 3 + i) - .5) * B.r * 2.2, B.r * .22, '#ffd930', i); }
    }],
    // Zaptor: um campo de energia puxa pedaços de metal, que giram em volta dele.
    Zaptor: [1350, (c, t, front, A) => {
      const r = A.r, k = out(seg(t, 0, .34)), end = fade(t, .8), beat = Math.floor(t * 22);
      if (!front) { shade(c, A.x, A.feet, r * 2.2, r * .8, .7 * k * end, '#1b1648'); glow(c, A.x, A.y, r * 2.3 * k, '#ffb300', .7 * end); glow(c, A.x, A.y, r * 1.4 * k, '#5ad8ff', .6 * end); }
      // Arcos do campo: saem de cima, dão a volta e entram por baixo.
      c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI + t * 2.4, x = Math.cos(a), isFront = Math.sin(a * 2) > 0; if (isFront !== front) continue; for (const [w, alpha, color] of [[.2, .16, '#ffb300'], [.09, .4, i % 2 ? '#5ad8ff' : '#ffc933'], [.03, .95, '#ffffff']]) { c.globalAlpha = alpha * k * end; c.strokeStyle = color; c.lineWidth = r * w; c.beginPath(); c.ellipse(A.x, A.y + r * .05, Math.abs(x) * r * 1.75 * k, r * 1.4 * k, 0, x > 0 ? -Math.PI / 2 : Math.PI / 2, x > 0 ? Math.PI / 2 : Math.PI * 1.5); c.stroke(); } }
      c.restore();
      circle(14, t * 7, front, (i, a, x, y) => { const d = r * mix(3.4, 1.62, k); put(c, i % 2 ? 'metal-0' : 'metal-1', A.x + x * d, A.y + r * mix(-.5, .75, rnd(i)) + y * d * .3, r * mix(.2, .4, rnd(i + 5)) * (1 + y * .2), { rot: a * 2 + i, alpha: k * end }); });
      if (front) { for (const sign of [-1, 1]) { const y = A.y + r * .05 + sign * r * 1.4 * k; glow(c, A.x, y, r * .62, sign < 0 ? '#ff5a3c' : '#3c9bff', end); spark(c, A.x, y, r * .36 * k * end, sign < 0 ? '#ff8a5c' : '#6cc0ff', t * 3); } c.globalAlpha = end; for (let i = 0; i < 3; i++) { const a = beat * 1.9 + i * 2.1; bolt(c, A.x + Math.cos(a) * r * 1.6, A.y + Math.sin(a) * r * .8, A.x + Math.cos(a + 1) * r * 1.5, A.y + Math.sin(a + 1) * r * .9, r * .026 * k, beat * 5 + i * 17, .25); } }
    }],
    // Terrak: o chão se abre de um monstro até o outro, e pedras pontudas saltam em volta do adversário.
    Terrak: [1350, (c, t, front, A, B) => {
      const r = B.r, run = out(seg(t, .02, .36)), end = fade(t, .84), dx = B.x - A.x, dy = B.feet - A.feet, length = Math.hypot(dx, dy), rift = art.fenda;
      if (!front) {
        shade(c, B.x, B.feet, r * 2.3, r * .85, .75 * seg(t, .3, .45) * end, '#241008');
        if (rift.naturalWidth) { c.save(); c.globalAlpha = end; c.translate(A.x, A.feet); c.rotate(Math.atan2(dy, dx)); c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = .5 * end; const g = c.createLinearGradient(0, -r * .5, 0, r * .5); g.addColorStop(0, '#ff6a1400'); g.addColorStop(.5, '#ff6a14'); g.addColorStop(1, '#ff6a1400'); c.fillStyle = g; c.fillRect(r * .4, -r * .5, Math.max(0, length * run - r * .4), r); c.restore(); c.drawImage(rift, 0, 0, rift.naturalWidth * run, rift.naturalHeight, 0, -r * .34, length * run, r * .68); c.restore(); }
      }
      circle(11, .28, front, (i, a, x, y) => { const grow = back(seg(t, .3 + rnd(i) * .07, .42 + rnd(i) * .07)); put(c, `pico-${x < -.35 ? 2 : x > .35 ? 0 : 1}`, B.x + x * r * 1.18, B.feet + y * r * .36 + r * .1, r * (front ? .4 : .66) * mix(.8, 1.15, rnd(i + 3)), { ay: 1, show: Math.min(1, grow), tall: Math.max(1, grow) * (front ? .8 : 1.08), rot: x * .42, alpha: end }); });
      if (front) {
        circle(9, .6, true, (i, a, x, y) => put(c, `rocha-${i % 3}`, B.x + x * r * 1.32, B.feet + y * r * .46 + r * .06, r * .34 * back(seg(t, .34, .5)), { rot: i, alpha: end }));
        for (let i = 1; i < 7; i++) { const p = ground(A, B, i / 7.5), k = seg(t, i / 7 * .3, i / 7 * .3 + .32); chips(c, ['rocha-0', 'rocha-1', 'rocha-2'], p.x, p.y, r * .7, k, 4, .3, i * 11); if (k > 0 && k < 1) put(c, `poeira-${i % 2}`, p.x, p.y - k * r * .35, r * mix(.5, 1.1, k), { alpha: 1 - k }); }
        chips(c, ['rocha-0', 'rocha-1', 'rocha-2'], B.x, B.feet, r, seg(t, .34, .82), 12, .24, 50); dust(c, B.x, B.feet, r * 1.2, seg(t, .32, .78), 5, 10); wave(c, B.x, B.feet, r * 2.6, seg(t, .32, .6), '#ffb05a');
      }
    }],
    // Granoton: blocos de pedra caem e montam duas torres e uma muralha.
    Granito: [1450, (c, t, front, A) => {
      const r = A.r, end = fade(t, .86), s = r * .5, h = s * .69;
      const block = (x, y, order, w = s) => { const k = seg(t, order * .012, order * .012 + .16), drop = (1 - k * k) * r * 2.6; put(c, `bloco-${order % 3}`, x, y - drop, w * 1.04, { ay: .94, alpha: Math.min(1, k * 4) * end, flip: order % 2 ? 1 : -1 }); };
      if (!front) { shade(c, A.x, A.feet, r * 2.3, r * .8, .7 * seg(t, .1, .4) * end, '#241812'); glow(c, A.x, A.y, r * 2.2, '#ffd98a', .75 * seg(t, .45, .62) * end); for (const side of [-1, 1]) { for (let i = 0; i < 5; i++) block(A.x + side * r * 1.42, A.feet + r * .1 - i * h * 1.22, i * 2 + (side > 0), s * 1.22); for (const d of [-.42, .42]) block(A.x + side * r * 1.42 + d * s, A.feet + r * .1 - 5 * h * 1.22, 11 + (d > 0), s * .5); } return; }
      for (let row = 0; row < 2; row++) for (let i = 0; i < 7 - row; i++) block(A.x + (i - (6 - row) / 2) * s, A.feet + r * .42 - row * h, 13 + row * 7 + i);
      for (let i = 0; i < 4; i++) block(A.x + (i - 1.5) * s * 1.72, A.feet + r * .42 - h * 2, 27 + i, s * .52);
      dust(c, A.x, A.feet + r * .4, r * 1.3, seg(t, .22, .62), 1, 9); dust(c, A.x, A.feet + r * .4, r * 1.2, seg(t, .5, .85), 6, 7); wave(c, A.x, A.feet + r * .2, r * 2.6, seg(t, .6, .86), '#ffd98a');
    }],
    // Glacius: a geada corre pelo chão e prende os pés do adversário em cristais.
    Glacius: [1400, (c, t, front, A, B) => {
      const r = B.r, run = seg(t, 0, .34), end = fade(t, .84);
      if (!front) {
        shade(c, B.x, B.feet, r * 2.3, r * .85, .65 * seg(t, .3, .45) * end, '#0a2a66');
        for (let i = 1; i <= 9; i++) { const k = seg(run, i / 9 - .12, i / 9 + .08), p = ground(A, B, i / 9); put(c, 'geada', p.x, p.y, r * mix(.9, 1.5, i / 9) * out(k), { alpha: end, flip: i % 2 ? 1 : -1 }); }
        put(c, 'geada', B.x, B.feet, r * 3.3 * out(seg(t, .3, .5)), { alpha: end }); glow(c, B.x, B.y, r * 2.4, '#4ac8ff', .85 * seg(t, .3, .5) * end);
      }
      for (let i = 1; i < 8; i++) { const p = ground(A, B, i / 9), k = seg(t, i / 9 * .32, i / 9 * .32 + .34); if (!front) for (const s of [-1, 1]) put(c, `cristal-${(i + (s > 0)) % 3}`, p.x + s * r * .24, p.y + r * .05, r * .26, { ay: 1, show: hump(k), rot: s * .35, alpha: end }); }
      circle(13, .22, front, (i, a, x, y) => { const grow = back(seg(t, .32 + rnd(i) * .09, .46 + rnd(i) * .09)); put(c, `cristal-${i % 3}`, B.x + x * r * 1.1, B.feet + y * r * .34 + r * .1, r * (front ? .34 : .54) * mix(.75, 1.2, rnd(i)), { ay: 1, show: Math.min(1, grow), tall: front ? .8 : 1.05, rot: x * .55, alpha: end }); });
      if (front) { wave(c, B.x, B.feet, r * 2.6, seg(t, .32, .62), '#7fe0ff'); for (let i = 0; i < 6; i++) put(c, `nevoa-${i % 3}`, B.x + Math.cos(i * 1.05 + t) * r * 1.4, B.feet + r * .2 + Math.sin(i * 2) * r * .12, r * 1.1, { alpha: .55 * hump(seg(t, .34, .98)) }); for (let i = 0; i < 12; i++) spark(c, B.x + (rnd(i) - .5) * r * 3, B.y + (rnd(i + 6) - .55) * r * 2.4, r * .28 * hump(seg(t, .36 + rnd(i) * .3, .6 + rnd(i) * .3)), '#8fe8ff', i); }
    }],
    // Cryon: lascas de gelo se juntam num escudo lapidado, com um brilho que passa.
    Cryon: [1300, (c, t, front, A) => {
      const r = A.r, end = fade(t, .84), join = seg(t, .2, .32), size = r * 2.75, y = A.y + r * .02;
      if (!front) { shade(c, A.x, A.feet, r * 2, r * .7, .6 * join * end, '#0a2a66'); glow(c, A.x, A.y, r * 2.5, '#4ac8ff', .9 * seg(t, .1, .4) * end); return; }
      if (t < .34) for (let i = 0; i < 12; i++) { const k = seg(t, i * .008, .22 + i * .008), a = i / 12 * TAU, d = r * mix(3.2, .95, k * k); put(c, `cristal-${i % 3}`, A.x + Math.cos(a) * d, y + Math.sin(a) * d * 1.1, r * .3, { rot: a - Math.PI / 2, alpha: Math.min(1, k * 3) * (1 - join) }); }
      put(c, 'escudo', A.x, y, size * mix(1.25, 1, back(join)), { alpha: join * end });
      const sweep = seg(t, .42, .66); if (sweep > 0 && sweep < 1) { c.save(); c.beginPath(); [[0, -1.08], [.72, -.86], [.9, -.1], [.56, .62], [0, 1.1], [-.56, .62], [-.9, -.1], [-.72, -.86]].forEach(([px, py]) => c.lineTo(A.x + px * size / 2, y + py * size / 2)); c.clip(); c.globalCompositeOperation = 'lighter'; c.translate(A.x + mix(-1.6, 1.6, sweep) * r, y); c.rotate(.4); const g = c.createLinearGradient(-r * .45, 0, r * .45, 0); g.addColorStop(0, '#bff3ff00'); g.addColorStop(.5, '#ffffff'); g.addColorStop(1, '#bff3ff00'); c.globalAlpha = .9 * hump(sweep); c.fillStyle = g; c.fillRect(-r * .45, -r * 2, r * .9, r * 4); c.restore(); }
      wave(c, A.x, y, r * 2.3, seg(t, .28, .55), '#7fe0ff', 1); chips(c, ['cristal-0', 'cristal-1', 'cristal-2'], A.x, A.y, r, seg(t, .28, .75), 9, .13, 8);
      for (const [i, [x, yy, s]] of [[-.98, -1.05, .62], [1.12, .1, .4], [-.4, 1.05, .34]].entries()) spark(c, A.x + x * r, y + yy * r, r * s * hump(seg(t, .42 + i * .09, .72 + i * .09)), '#bff3ff');
    }],
    // Polektor: duas lâminas de fogo cruzam o adversário, e o corte fica em brasa.
    Polektor: [640, (c, t, front, A, B) => {
      const r = B.r;
      if (!front) { glow(c, B.x, B.y, r * 2, '#ff4a0c', .8 * hump(t * 1.2)); return; }
      [[-.72, 0, 1], [.72, .2, -1]].forEach(([turn, start, flip]) => { const k = out(seg(t, start, start + .24)), gone = seg(t, .52, 1); if (k <= 0) return; const image = art.corte, w = r * 3.2, h = w * .405; c.save(); c.translate(B.x, B.y); c.rotate(turn); c.scale(flip, 1); c.globalAlpha = 1 - gone; if (image.naturalWidth) c.drawImage(image, 0, 0, image.naturalWidth * k, image.naturalHeight, -w / 2, -h * .52, w * k, h * mix(1, .7, gone)); glow(c, -w / 2 + w * k, 0, r * .7, '#ffd36b', k < 1 ? 1 : 0); c.restore(); });
      for (let i = 0; i < 14; i++) { const k = seg(t, .2 + rnd(i) * .15, .95), a = rnd(i + 2) * TAU; if (k > 0 && k < 1) ember(c, B.x + Math.cos(a) * r * 1.7 * out(k), B.y + Math.sin(a) * r * 1.3 * out(k) + k * k * r * .6, r * .04 * (1.4 - k), 1 - k); }
    }],
    // Costantheon: uma coluna de luz desce, com auréola, raios e asas de luz.
    Costantheon: [1750, (c, t, front, A) => {
      const r = A.r, k = out(seg(t, .02, .24)), end = fade(t, .82);
      if (!front) {
        shade(c, A.x, A.feet, r * 2.6, r * .9, .7 * k * end, '#4a2606');
        for (const [w, alpha, color] of [[1.7, .55, '#ffb52e'], [1.05, .8, '#ffe59a'], [.5, .5, '#ffffff']]) { const g = c.createLinearGradient(A.x - r * w, 0, A.x + r * w, 0); g.addColorStop(0, `${color}00`); g.addColorStop(.5, color); g.addColorStop(1, `${color}00`); c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = alpha * end * k; c.fillStyle = g; c.beginPath(); c.moveTo(A.x - r * w, 0); c.lineTo(A.x - r * w, A.feet * k); c.ellipse(A.x, A.feet * k, r * w, r * w * .3, 0, Math.PI, 0, true); c.lineTo(A.x + r * w, 0); c.fill(); c.restore(); }
        c.save(); c.globalCompositeOperation = 'lighter'; c.translate(A.x, A.y - r * .2); c.rotate(t * .6); for (let i = 0; i < 18; i++) { c.rotate(TAU / 18); const L = r * (i % 2 ? 2 : 2.9) * k, g = c.createLinearGradient(0, 0, 0, -L); g.addColorStop(0, '#ffe59a'); g.addColorStop(1, '#ffb52e00'); c.globalAlpha = .55 * end; c.fillStyle = g; c.beginPath(); c.moveTo(-r * .03, 0); c.lineTo(-r * .16, -L); c.lineTo(r * .16, -L); c.lineTo(r * .03, 0); c.fill(); } c.restore();
        const wing = back(seg(t, .26, .5)), flap = Math.sin(t * 9) * .05;
        for (const side of [-1, 1]) for (let layer = 0; layer < 3; layer++) for (let i = 7 - layer; i >= 0; i--) { const open = mix(.32, 2.1, i / 7) * Math.min(1.08, wing) + flap; put(c, 'pena', A.x + side * r * .42, A.y + r * .1, r * mix(.56, .42, i / 7) * (1 - layer * .16), { ay: .98, rot: side * (open + layer * .06), tall: mix(1.18, .78, i / 7) * (1 - layer * .17), flip: side, alpha: Math.min(1, wing * 2) * end }); }
        return;
      }
      glow(c, A.x, A.y - r * 1.1, r * 1.2, '#ffc933', .8 * seg(t, .3, .5) * end); put(c, 'aureola', A.x, A.y - r * 1.1, r * 1.5 * back(seg(t, .3, .48)), { alpha: end });
      wave(c, A.x, A.feet, r * 3, seg(t, .26, .58), '#ffd35a'); glow(c, A.x, A.y, r * 2.4, '#fff3c4', .9 * hump(seg(t, .2, .42)));
      for (let i = 0; i < 16; i++) { const p = seg(t, .18 + rnd(i) * .35, .62 + rnd(i) * .35); if (p > 0 && p < 1) spark(c, A.x + (rnd(i + 5) - .5) * r * 3.2, A.feet - p * r * 2.7, r * .22 * hump(p), '#ffdc62', p); }
      for (let i = 0; i < 5; i++) { const p = seg(t, .46 + i * .05, 1); if (p > 0) put(c, 'pena', A.x + (i - 2) * r * .8 + Math.sin(p * 6 + i) * r * .3, A.y - r * mix(1.4, -.6, p), r * .15, { rot: Math.sin(p * 5 + i) * 1.1 + 1.3, alpha: hump(p) }); }
    }],
    // Granito: lascas de pedra sobem do chão e cobrem o corpo, menos o rosto.
    GranitoNormal: [1300, (c, t, front, A) => {
      const r = A.r, end = fade(t, .84), beat = hump(seg(t, .5, .78));
      if (!front) { shade(c, A.x, A.feet, r * 2, r * .7, .65 * seg(t, 0, .3) * end, '#141a2e'); glow(c, A.x, A.y, r * 2.1, '#a9c4ff', .7 * seg(t, .35, .55) * end); }
      for (let row = 0; row < 5; row++) circle(11, row * .29, front, (i, a, x, y) => {
        if (front && Math.abs(x) < .52 && row > 0) return; const s = .03 + row * .06 + rnd(i + row * 12) * .06, k = back(seg(t, s, s + .2)); if (k <= 0) return; const level = row / 4;
        put(c, `pedra-${(i + row) % 3}`, A.x + x * r * Math.sin(mix(1, 2.55, level)) * 1.3 * mix(1.8, 1, k), mix(A.feet + r * .5, A.feet + r * .08 - level * r * 1.95 + y * r * .28, k), r * mix(.56, .44, level) * (1 + beat * .06), { rot: rnd(i * 3 + row) * TAU + (1 - k) * 4, alpha: Math.min(1, k * 2) * end });
      });
      if (front) { dust(c, A.x, A.feet, r, seg(t, .02, .5), 4, 8); chips(c, ['pedra-0', 'pedra-1', 'pedra-2'], A.x, A.feet, r, seg(t, .05, .6), 8, .14, 3); wave(c, A.x, A.feet, r * 2.2, seg(t, .5, .8), '#a9c4ff'); for (let i = 0; i < 7; i++) spark(c, A.x + Math.cos(i * 2.1) * r * 1.2, A.y + Math.sin(i * 1.3) * r * .9, r * .3 * hump(seg(t, .5 + i * .03, .72 + i * .03)), '#d5e2ff'); }
    }]
  };

  // ---------- chefes ----------
  const TONES = { Fogo: ['#ff5a10', '#ffc533'], Água: ['#1f9df5', '#9be4ff'], Natureza: ['#5fe04a', '#e6ff9a'], Elétrico: ['#ffb300', '#5ad8ff'], Terra: ['#ff9a4a', '#ffe0a8'], Gelo: ['#4ac8ff', '#dff8ff'], Normal: ['#ffc933', '#fff3c4'] };
  // Aura que fica o tempo todo em volta do chefe: luz, anel no chão, pedras flutuando e a força do elemento. s = segundos de luta.
  function aura(c, s, front, A, element) {
    const [main, light] = TONES[element] || TONES.Normal, r = A.r, k = out(seg(s, .1, .9)), pulse = .5 + .5 * Math.sin(s * 2.6);
    if (!front) {
      shade(c, A.x, A.feet, r * 1.75, r * .5, .85 * k); glow(c, A.x, A.y, r * mix(1.45, 1.6, pulse) * k, main, .75);
      c.save(); c.globalCompositeOperation = 'lighter'; c.translate(A.x, A.y); c.rotate(s * .18);
      for (let i = 0; i < 14; i++) { c.rotate(TAU / 14); const L = r * (i % 2 ? 1.35 : 1.75) * k, g = c.createLinearGradient(0, 0, 0, -L); g.addColorStop(0, light); g.addColorStop(1, `${main}00`); c.globalAlpha = i % 2 ? .22 : .32; c.fillStyle = g; c.beginPath(); c.moveTo(-r * .02, 0); c.lineTo(-r * .13, -L); c.lineTo(r * .13, -L); c.lineTo(r * .02, 0); c.fill(); }
      c.restore();
    }
    // Anel de energia no chão, metade atrás e metade na frente.
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (const [w, a, color] of [[.13, .25, main], [.05, .6, light], [.016, 1, '#ffffff']]) { c.globalAlpha = a * k * mix(.7, 1, pulse); c.strokeStyle = color; c.lineWidth = r * w; c.beginPath(); c.ellipse(A.x, A.feet, r * 1.12 * k, r * .27 * k, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); c.stroke(); }
    c.restore();
    circle(12, s * .5, front, (i, a, x, y) => put(c, `rocha-${i % 3}`, A.x + x * r * 1.2 * k, A.feet + y * r * .3 - r * (.12 + rnd(i) * (front ? .12 : .5)) * k + Math.sin(s * 1.7 + i) * r * .03, r * mix(.09, .2, rnd(i + 4)) * (1 + y * .2), { rot: s * (rnd(i) - .5) * 1.6 + i, alpha: k }));
    if (element === 'Elétrico') { const beat = Math.floor(s * 14); c.save(); for (let i = 0; i < 3; i++) if (rnd(beat + i * 40) > .45) { const a = (front ? 0 : Math.PI) + rnd(beat * 3 + i) * Math.PI, b = a + mix(.4, .9, rnd(beat + i)); c.globalAlpha = k; bolt(c, A.x + Math.cos(a) * r * 1.12, A.feet + Math.sin(a) * r * .27, A.x + Math.cos(b) * r * 1.12, A.feet + Math.sin(b) * r * .27 - (front ? 0 : r * .5 * rnd(beat + i)), r * .014, beat * 7 + i * 29, .2, 1); } c.restore(); }
    else if (element === 'Fogo') circle(12, .2, front, (i, a, x, y) => put(c, 'chama', A.x + x * r * 1.12, A.feet + y * r * .27, r * .24 * k, { ay: .97, frame: s * 26 + i * 3, tall: front ? .7 : 1.2 }));
    for (let i = 0; i < 10; i++) { if ((i % 2 === 0) !== front) continue; const p = (s * mix(.35, .6, rnd(i)) + rnd(i + 3)) % 1; spark(c, A.x + (rnd(i + 7) - .5) * r * 2.3, A.feet - p * r * 1.7, r * .07 * hump(p) * k, light, p * 2); }
  }
  // Chegada do chefe: um raio enorme cai do céu, e o chão estremece.
  all.entrada = [1100, (c, t, front, A) => {
    const r = A.r, beat = Math.floor(t * 26);
    if (!front) { glow(c, A.x, A.y, r * 2.2, '#ffffff', hump(seg(t, 0, .45))); return; }
    if (t < .34) { c.save(); c.globalAlpha = 1 - seg(t, .2, .34); for (const side of [-1, 0, 1]) bolt(c, A.x + side * r * 1.1 + r * .3, -20, A.x + side * r * .75, A.feet, r * (side ? .035 : .07), beat * 9 + side * 50, .09, side ? 2 : 4); c.restore(); }
    wave(c, A.x, A.feet, r * 1.9, seg(t, .08, .5), '#ffd35a'); wave(c, A.x, A.feet, r * 2.4, seg(t, .24, .74), '#5ad8ff');
    dust(c, A.x, A.feet, r * .95, seg(t, .1, .8), 3, 12); chips(c, ['rocha-0', 'rocha-1', 'rocha-2'], A.x, A.feet, r * .8, seg(t, .08, .85), 14, .2, 9);
  }];

  // ---------- quem desenha ----------
  const bossOf = stage => stage && [...stage.units.values()].find(unit => unit.monster.boss);
  // Liga a aura e a entrada do chefe. Com movimento reduzido, a aura fica parada.
  function boss() {
    const stage = Battle.stage, unit = bossOf(stage);
    if (!unit) return;
    stage.scene.classList.add('lt-boss'); stage.bossTime = Anim.reduced() ? 1 : 0; stage.bossLast = performance.now(); stage.bossGone = 0;
    if (!Anim.reduced()) play('entrada', unit, unit);
    if (!frame) frame = requestAnimationFrame(tick);
  }
  let running = [];
  let frame = 0;
  function sheet(like, name) {
    let canvas = like.parentElement.querySelector(`.${name}`);
    if (!canvas) { canvas = document.createElement('canvas'); canvas.className = `${like.className} ${name}`; canvas.setAttribute('aria-hidden', 'true'); like.after(canvas); }
    const scale = Math.min(2, devicePixelRatio || 1), box = like.getBoundingClientRect(), w = Math.round(box.width * scale), h = Math.round(box.height * scale);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const c = canvas.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); c.setTransform(scale, 0, 0, scale, 0, 0);
    return c;
  }
  function paint(stage, list) {
    const chief = stage.bossTime === undefined ? null : bossOf(stage);
    const layers = [[sheet(stage.fx.back.canvas, 'golpe-back'), false], [sheet(stage.fx.front.canvas, 'golpe-front'), true]];
    if (chief && stage.bossGone < 1) { const A = spot(chief), motion = new DOMMatrix(getComputedStyle(chief.sprite.querySelector('.bf-motion')).transform); if (!chief.defeated) { A.x += motion.e * .5; A.y += motion.f * .5; A.feet += motion.f * .5; } for (const [c, front] of layers) { c.save(); c.globalAlpha = 1 - stage.bossGone; aura(c, stage.bossTime, front, A, chief.monster.element); c.restore(); } }
    for (const item of list) for (const [c, front] of layers) { c.save(); if (item.still) c.globalAlpha = 1 - item.t; all[item.id][1](c, item.still ? .55 : item.t, front, item.A, item.B); c.restore(); }
    // Nada passa por cima das placas: o nome e a vida ficam sempre legíveis.
    if (list.length || chief) { const box = stage.fx.front.canvas.getBoundingClientRect(); for (const plate of stage.scene.querySelectorAll('.bf-plate')) { const p = plate.getBoundingClientRect(); layers[1][0].clearRect(p.left - box.left, p.top - box.top, p.width, p.height); } }
  }
  function tick(now) {
    running = running.filter(item => item.stage === Battle.stage && item.stage.scene.isConnected);
    const stage = Battle.stage;
    for (const item of running) { item.t += Math.min(50, now - item.last) * (stage.fx.front.speed || 1) / all[item.id][0]; item.last = now; }
    running = running.filter(item => item.t < 1);
    running.forEach(follow);
    const chief = stage?.bossTime !== undefined && stage.scene.isConnected && bossOf(stage);
    if (chief && !Anim.reduced()) { const step = Math.min(50, now - stage.bossLast) * (stage.fx.front.speed || 1) / 1000; stage.bossTime += step; if (chief.defeated) stage.bossGone = Math.min(1, stage.bossGone + step * 1.4); }
    else if (chief?.defeated) stage.bossGone = 1;
    if (stage) stage.bossLast = now;
    // Só a aura: 30 desenhos por segundo bastam, e o aparelho gasta menos.
    if (stage && (running.length || !stage.bossSkip)) paint(stage, running);
    if (stage) stage.bossSkip = running.length ? false : !stage.bossSkip;
    frame = running.length || (chief && !Anim.reduced() && (stage.bossGone < 1 || stage.bossSkip === false)) ? requestAnimationFrame(tick) : 0;
  }
  const spot = unit => { const g = geometry(unit); return { x: g.center.x, y: g.center.y, r: g.radius, feet: g.feet.y }; };
  // Os golpes no próprio corpo acompanham o monstro quando ele avança para atacar.
  const CROSS = new Set(['Voltik', 'Terrak', 'Glacius', 'Polektor']);
  function follow(item) {
    item.A = spot(item.actor); item.B = spot(item.target);
    const motion = !CROSS.has(item.id) && item.actor.sprite.querySelector('.bf-motion');
    if (motion) { const { e, f } = new DOMMatrix(getComputedStyle(motion).transform); item.A.x += e; item.A.y += f; item.A.feet += f; }
  }
  // Com movimento reduzido, a cena aparece parada e some devagar.
  function play(id, actor, target) {
    if (!all[id] || !Battle.stage) return false;
    const now = performance.now();
    running = running.filter(item => !(item.id === id && item.actor === actor));
    running.push({ id, actor, target: target || actor, stage: Battle.stage, t: 0, last: now, still: Anim.reduced() });
    if (!frame) frame = requestAnimationFrame(tick);
    return true;
  }
  return { play, all, boss, load, clear() { running = []; } };
})();
