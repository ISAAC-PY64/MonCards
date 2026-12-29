/* ===== 1. BASE: sorteio, ruído, estrada e terreno ===== */
/* Nitidez: quantos pixels tem o lado menor da tela, na Jornada, nas lutas e no Santuário. 'pixel' é o visual antigo (380, ampliado em
   quadradinhos); os outros são lisos. A escolha só existe na versão de teste. No aparelho com dificuldade, aliviar() desce até 560.
   LENTO: milésimos por quadro. O iPhone com pouca bateria mostra 30 quadros por segundo (33 ms) de propósito: isso não é dificuldade. */
const LENTO = 38;
const NITIDEZ = (() => { try { return localStorage.getItem('moncards2-nitidez') || 'nitido'; } catch { return 'nitido'; } })(), LISO = NITIDEZ !== 'pixel';
const LADO = !LISO ? 380 : NITIDEZ === 'medio' ? 560 : Math.max(380, Math.min(LEVE ? 760 : 1080, Math.min(screen.width, screen.height) * devicePixelRatio)), MINIMO = (LISO ? Math.min(LADO, 560) : 380 * .72) / LADO;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
let _s = 20261228;
const rnd = () => { _s |= 0; _s = _s + 0x6D2B79F5 | 0; let t = Math.imul(_s ^ _s >>> 15, 1 | _s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rr = (a, b) => a + rnd() * (b - a);
const pick = a => a[Math.floor(rnd() * a.length)];
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 7, y * 2.1) * .3 + noise(x * 4.3, y * 4.3 + 3) * .15;

/* A estrada: "u" é a distância para a frente (z = -u). Bifurcações e desvios são caminhos com afastamento lateral. */
const RIO_U = 125, LAGO_U = 262, RIACHO_U = 405, CIDADE_U = 540, ABISMO_U = 1392;
const ROTAS = { p: {}, at1: { a: 722, b: 846, A: 25 }, lg1: { a: 722, b: 846, A: -27 }, dv1: { a: 934, b: 1003, A: -36, solto: 1 }, at2: { a: 1098, b: 1238, A: 27 }, lg2: { a: 1098, b: 1238, A: -30 }, dv2: { a: 1246, b: 1298, A: 33, solto: 1 }, dv3: { a: 1306, b: 1378, A: -36, solto: 1 } };
const GARFOS = [[722, 846, 'at1', 'lg1'], [1098, 1238, 'at2', 'lg2']];
const desl = (r, u) => { const R = ROTAS[r]; if (!R.A || u <= R.a) return 0; return R.solto ? R.A * smooth(R.a, R.a + 32, u) : R.A * smooth(R.a, R.a + 38, u) * (1 - smooth(R.b - 38, R.b, u)); };
const rx = u => { const t = smooth(-40, 40, u); let v = 0; if (u < 520) v = (9 * Math.sin(u * .021) + 4.5 * Math.sin(u * .047 + 1)) * (1 - smooth(450, 520, u)); if (u > 664) v += (7 * Math.sin((u - 664) * .023) + 4 * Math.sin((u - 664) * .049)) * smooth(664, 730, u) * (1 - smooth(1385, 1425, u)); return v * t; };
const ry = u => 1.3 * Math.pow(Math.sin(Math.PI * clamp((u - 12) / 88)), 2) + 5 * smooth(275, 360, u) + smooth(360, 392, u) + 8 * smooth(422, 522, u) + 4 * smooth(690, 900, u) + 3 * smooth(900, 1020, u) + (u > 1030 ? 44 * (.5 * smooth(1030, 1440, u) + .5 * clamp((u - 1030) / 400)) - 2.2 * 0 : 0);
const px = (u, r = 'p') => rx(u) + (r === 'p' ? 0 : desl(r, u));
const rdx = (u, r = 'p') => px(u + .5, r) - px(u - .5, r);
/* distância até a estrada mais próxima */
function perto(x, u) { let m = Math.abs(x - rx(u)); if (u < 700) return m; for (const [a, b, r1, r2] of GARFOS) if (u > a && u < b) return Math.min(Math.abs(x - px(u, r1)), Math.abs(x - px(u, r2))) * .85; for (const r of ['dv1', 'dv2', 'dv3']) { const R = ROTAS[r]; if (u > R.a && u < R.b + 8) { const d = Math.abs(x - px(u, r)); m = Math.min(m, u > R.b ? Math.hypot(d, u - R.b) : d); } } return m * (u > 930 ? .85 : 1); }
const rioZ = x => -RIO_U + 5 * Math.sin(x * .035);
const riachoZ = x => -RIACHO_U + 3 * Math.sin(x * .06);
const abismoZ = x => -ABISMO_U + 4 * Math.sin(x * .05 + 1);
const LAGO = { x: rx(LAGO_U) + 43, z: -LAGO_U, a: 32, b: 25, y: -.7 };
const LAGOS = [LAGO, { x: rx(784), z: -784, a: 13.5, b: 21, y: ry(784) - .75 }, { x: rx(1000) + 34, z: -1000, a: 15, b: 13, y: ry(1000) - .8 }];
const lagoDe = z => z > -500 ? LAGOS[0] : z > -900 ? LAGOS[1] : LAGOS[2];
const lagoE = (x, z) => { const L = lagoDe(z); return Math.abs(z - L.z) > 90 ? 9 : Math.hypot((x - L.x) / L.a, (z - L.z) / L.b) + (noise(x * .12, z * .12) - .5) * .16; };
const AGUA_RIO = -.95, AGUA_LAGO = -.7, AGUA_RIACHO = 4.9, CASTELO = { d: 50, u: 632 };
// clareiras planas onde ficam as construções: [u, desvio, raio]
const PLANOS = [[50, 28, 24], [58, -26, 22], [86, 15, 16], [192, 0, 34], [447, -14, 15], [340, -10, 9], [592, 0, 36], [560, 0, 34], [630, 0, 30], [898, 14, 14], [975, 0, 16], [1080, 0, 30], [1440, 0, 25], [1472, 0, 14], [1320, 17, 11]];
function H(x, z) {
  const u = -z, d = x - rx(u), b = ry(u), a = perto(x, u);
  let flat = 0;
  for (const p of PLANOS) if (Math.abs(u - p[0]) < p[2] * 1.5) flat = Math.max(flat, 1 - smooth(p[2] * .75, p[2] * 1.5, Math.hypot(u - p[0], d - p[1])));
  const mt = smooth(1045, 1110, u), topo = smooth(1280, 1335, u);
  let hill = smooth(9, 60, a) * (fbm(x * .02 + 5, z * .02) * 20 - 4) + smooth(60, 160, a) * (10 + 14 * noise(x * .012, z * .012 + 4));
  if (mt > 0) hill = mix(hill, smooth(7, 34, a) * (4 + 26 * Math.pow(fbm(x * .035, z * .035), 1.4)) + smooth(40, 130, a) * 26, mt);
  if (topo > 0) hill = mix(hill, smooth(6, 15, a) * (noise(x * .1, z * .1) * 5 - 3) - smooth(11, 52, a) * (46 + 16 * noise(x * .05, z * .05)), topo);
  hill += smooth(3.2, 9, a) * (noise(x * .16, z * .16) - .45) * .9;
  hill *= 1 - flat;
  const rd = Math.abs(z - rioZ(x)), cd = Math.abs(z - riachoZ(x)), le = lagoE(x, z), LG = lagoDe(z);
  hill *= smooth(7, 42, rd) * smooth(4, 26, cd) * smooth(1, 1.9, le);
  let h = b + hill;
  if (u > 545 && u < 760) h += 23 * (1 - smooth(13, 44, Math.hypot(d - CASTELO.d, u - CASTELO.u)));
  h = mix(-2.6, h, smooth(2.6, 7.6, rd));
  h = mix(b - 2.7, h, smooth(1.6, 5.2, cd));
  h = mix(LG.y - 1.9, h, smooth(.82, 1.12, le));
  if (u > 1370 && u < 1415) h = mix(b - 34, h, smooth(4, 8.5, Math.abs(z - abismoZ(x))));
  return h;
}
/* Pontes: a altura em que o personagem pisa */
const PONTES = [
  { base: RIO_U, z: rioZ, meio: 9.2, alto: 1.25 }, { base: RIACHO_U, z: riachoZ, meio: 7, alto: 1.1 }, { base: ABISMO_U, z: abismoZ, meio: 11, alto: .9, inclina: 1 }
].map(p => { let u = p.base; for (let i = 0; i < 8; i++) u = -p.z(rx(u)); p.u = u; p.y0 = ry(u); return p; });
function pisar(u) {
  let y = ry(u);
  for (const p of PONTES) { const t = (u - p.u) / p.meio; if (Math.abs(t) < 1) y = Math.max(y, (p.inclina ? ry(u) : p.y0) + .12 + p.alto * Math.pow(Math.cos(t * Math.PI / 2), 1.5)); }
  return y;
}
/* ponto ao lado da estrada: u para a frente, d para o lado (+ direita), r = caminho */
function lado(u, d, r = 'p') {
  const t = rdx(u, r), n = Math.hypot(1, t);            // direção (t,-1)/n ; direita = (1, t)/n
  return { x: px(u, r) + d / n, z: -u + d * t / n, frente: Math.atan2(t, -1), n };
}
const olharEstrada = (u, d, r = 'p') => { const t = rdx(u, r); return Math.atan2(-Math.sign(d), -Math.sign(d) * t); };

/* zonas proibidas para mato e árvores */
/* guardadas numa grade de 12 em 12, já com folga de até 10, para a conta ser rápida */
let BLOQ = new Map();
const casaG = (i, j) => i * 4096 + j;
const bloquear = (x, z, r) => { const b = [x, z, r], k = r + 10; for (let i = Math.floor((x - k) / 12); i <= Math.floor((x + k) / 12); i++) for (let j = Math.floor((z - k) / 12); j <= Math.floor((z + k) / 12); j++) { const c = casaG(i, j), l = BLOQ.get(c); if (l) l.push(b); else BLOQ.set(c, [b]); } };
const livre = (x, z, m = 0) => { const l = BLOQ.get(casaG(Math.floor(x / 12), Math.floor(z / 12))); if (l) for (const b of l) if ((x - b[0]) ** 2 + (z - b[1]) ** 2 <= (b[2] + m) ** 2) return false; return true; };
const naAgua = (x, z, m = 0) => Math.abs(z - rioZ(x)) < 6.2 + m || Math.abs(z - riachoZ(x)) < 4 + m || lagoE(x, z) < 1.08 + m * .03 || Math.abs(z - abismoZ(x)) < 9 + m;

/* cor do chão */
const C = (h) => new THREE.Color(h);
const cMt = C('#8aa84a'), cNv = C('#ffffff').multiplyScalar(1.18), cRo = C('#a39e9c'), cRo2 = C('#7f7b86'), cG1 = C('#86c23a'), cG2 = C('#6fb035'), cG3 = C('#a3cf4e'), cGF = C('#4f9636'), cT = C('#d9b06a'), cA = C('#e3cb8e'), cR = C('#9aa08c');
function corChao(x, z, out = new THREE.Color()) {
  const u = -z, n = fbm(x * .05, z * .05), m = noise(x * .12 + 9, z * .12);
  /* só dois verdes, em manchas largas */ out.copy(cG1).lerp(cG2, smooth(.46, .62, n) * .55);
  const fl = smooth(282, 312, u) * (1 - smooth(384, 402, u)); out.lerp(cGF, Math.max(fl, smooth(715, 745, u) * (1 - smooth(1015, 1040, u)) * .9) * .62);
  if (u > 1040) { out.lerp(cMt, smooth(1040, 1120, u) * .5 * (.6 + n * .6)); out.lerp(cNv, smooth(1322, 1378, u + (n - .5) * 40)); }
  const w = Math.min(Math.abs(z - rioZ(x)) - 5.6, Math.abs(z - riachoZ(x)) - 3.4, (lagoE(x, z) - 1.02) * (u > 500 ? 15 : 28));
  if (u < 1030) out.lerp(cA, 1 - smooth(-.4, 1.3 + m, w));
  return out;
}
