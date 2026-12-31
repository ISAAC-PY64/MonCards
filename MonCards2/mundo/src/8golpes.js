/* ===== 8g. O JEITO DE CADA MONSTRO ATACAR (pedido do dono, 31/12/2026) =====
   Só o desenho: dano, críticos e poderes continuam vindo das regras. Um golpe tem preparo (p), ataque (b) e volta; o contato é no meio.
   GOLPE3D e PODER3D mexem no corpo, MARCA3D é o que fica no adversário, TIRO3D é o que voa de quem ataca de longe.
   s(osso, x, y, z) soma um giro; a(osso, x, y, z) soma um passo; Giro x para menos levanta a frente.
   Espécie nova: ponha o golpe aqui, com o nome da escultura (um teste confere). Sem ele, vale o golpe simples de 8monstros.js. */
const PATAS = ['FE', 'FD', 'TE', 'TD'];
/* entra no casco: só passos, porque encolher um osso estragaria o contorno */
const encolhe = (q, a) => { for (const l of PATAS) a('c' + l, (l[1] === 'E' ? -1 : 1) * q * .16, q * .34, (l[0] === 'F' ? -1 : 1) * q * .2); a('cabeca', 0, q * .04, -q * .5); a('cauda0', 0, 0, q * .3); };
const empina = (q, s) => { s('corpo', -q); for (const l of ['TE', 'TD']) s('c' + l, q * .9); };
const GOLPE3D = {
  /* puxa o ar com a cabeça para trás e solta fogo, de asas abertas */
  Ignis(p, b, s) { s('corpo', -p * .2 + b * .12); s('cabeca', -p * .75 + b * .32); s('cFE', b * .35); s('cFD', b * .35); for (const [q, k] of [['asaE', 1], ['asaD', -1]]) s(q, 0, -k * (p * .4 + b * .2), k * (p * .9 + b * .55)); s('cauda0', -p * .35 + b * .3); },
  /* ergue o corpo pesado e desaba com as duas patas */
  Magmor(p, b, s, a) { empina(p * .62 - b * .1, s); s('cFE', -p * .9 + b * .25); s('cFD', -p * .9 + b * .25); s('kFE', p * .7); s('kFD', p * .7); s('cabeca', -p * .2 + b * .4); a('corpo', 0, p * .16 - b * .08, 0); },
  /* gira o corpo inteiro e bate com a cauda */
  Draquilo(p, b, s, a, k) { const g = smooth(.22, .66, k) * Math.PI * 2, f = Math.sin(clamp((k - .2) / .5) * Math.PI); s('corpo', f * .22, g + -p * .5, f * -.18); a('corpo', 0, f * .18, 0); s('cabeca', 0, -f * .5, 0); for (let i = 0; i < 5; i++) s('cauda' + i, -f * .26, f * .2, 0); for (const [q, l] of [['bracoE', 1], ['bracoD', -1]]) s(q, -f * .5, 0, l * f * 1.1); },
  /* recolhe os tentáculos e chicoteia todos para a frente */
  Nebulus(p, b, s, a) { s('corpo', -p * .3 + b * .35); a('corpo', 0, p * .22, 0); for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) s(`t${i}_${j}`, p * (j ? .3 : .55) - b * (j ? .38 : .95), 0, Math.sin(i * 1.7) * p * .2); },
  /* abaixa a galhada e a joga para cima, soltando folhas */
  Sylvi(p, b, s, a) { s('corpo', p * .2 - b * .22, p * .25 - b * .25, 0); s('cabeca', p * .6 - b * .7, 0, b * .2); for (const l of ['FE', 'FD']) { s('c' + l, -p * .4 - b * .55); s('k' + l, p * .8 + b * .7); } a('corpo', 0, -p * .06 + b * .12, 0); s('cauda0', b * .5); },
  /* entra no casco e vai girando */
  Bronti(p, b, s, a, k) { const q = smooth(.04, .24, k) * (1 - smooth(.72, .96, k)); encolhe(q, a); s('corpo', 0, smooth(.12, .84, k) * Math.PI * 6, 0); a('corpo', 0, -q * .16, 0); },
  /* agacha, dispara e arranha torcendo o corpo */
  Voltik(p, b, s, a) { a('corpo', 0, -p * .14 + b * .1, 0); s('corpo', p * .16 - b * .3, b * .55, -b * .3); s('cFD', p * .5 - b * 1.7, 0, b * .5); s('kFD', p * .4 - b * .2); s('cFE', -b * .3); s('cTE', b * .5); s('cTD', b * .5); s('cabeca', -p * .25 + b * .2, -b * .4, 0); s('cauda0', -p * .7 + b * .3); },
  /* sobe, fecha as asas no mergulho e agarra com as garras */
  Zaptor(p, b, s, a, k) { const m = Math.sin(clamp((k - .24) / .24) * Math.PI); s('corpo', -p * .35 + m * .75 - b * .7); s('cabeca', p * .2 - m * .3 + b * .55); for (const [q, l] of [['asaE', 1], ['asaD', -1]]) { s(q, 0, l * m * .8, l * (p * .7 - m * .3 + b * .75)); s(q + '2', 0, 0, l * (m * -.5 + b * .3)); } s('cE', -b * 1.5); s('cD', -b * 1.5); s('cauda0', b * .5); },
  /* cava o chão, investe de cabeça baixa e joga as presas para cima */
  Terrak(p, b, s, a, k) { const c = smooth(.08, .28, k) * (1 - smooth(.44, .54, k)); s('cabeca', c * .62 - b * .85); s('corpo', c * .14 - b * .24, 0, b * .1); s('cFD', -p * (.35 + .55 * Math.sin(k * 60))); for (const [i, l] of PATAS.entries()) s('c' + l, c * Math.sin(k * 38 + i * 1.7) * .6); s('cTE', b * .22); s('cTD', b * .22); a('corpo', 0, b * .08, 0); },
  /* levanta os dois punhos e esmaga */
  Granito(p, b, s, a) { for (const [q, l] of [['bracoE', 1], ['bracoD', -1]]) { s(q, -p * 2.9 - b * 1.15, 0, -l * (p * .25 + b * .3)); s(q + '2', -p * .5 - b * .1); } s('tronco', -p * .34 + b * .62); s('cabeca', -p * .1 - b * .25); a('corpo', 0, p * .06 - b * .1, 0); s('cE', -b * .3); s('cD', b * .3); },
  /* arma o braço com o tronco torcido e solta um soco reto */
  Granoton(p, b, s, a) { s('tronco', b * .28, -p * .85 + b * .9, 0); s('cabeca', 0, p * .7 - b * .75, 0); s('bracoD', p * .75 - b * 1.65, 0, -p * .25); s('bracoD2', -p * 1.7 + b * .1); s('bracoE', -p * .9 + b * .7); s('bracoE2', -p * .6 - b * 1.1); s('cE', -b * .4); s('cD', b * .4); a('corpo', 0, -p * .05, b * .1); },
  /* salta com as duas patas abertas e morde */
  Glacius(p, b, s, a, k) { const v = Math.sin(clamp((k - .2) / .34) * Math.PI); a('corpo', 0, -p * .16, 0); s('corpo', p * .16 - v * .42 + b * .16); for (const [l, q] of [['FE', 1], ['FD', -1]]) { s('c' + l, p * .3 - v * .7 - b * .95, 0, q * b * .22); s('k' + l, v * .5); } s('cTE', v * .75); s('cTD', v * .75); s('cabeca', p * .1 - v * .25 + b * .5); for (const i of [0, 1, 2]) s('cauda' + i, -v * .2); },
  /* ergue a frente e bate no chão: o gelo corre até o adversário */
  Cryon(p, b, s, a) { empina(p * .5 - b * .12, s); s('cFE', -p * .7 + b * .2); s('cFD', -p * .7 + b * .2); s('cabeca', -p * .35 + b * .35); a('corpo', 0, p * .12 - b * .1, 0); },
  /* voa batendo as asas e chuta com as duas esporas */
  Polektor(p, b, s, a, k) { s('corpo', p * .3 - b * .85); s('cabeca', b * .6); s('cE', p * .5 - b * 1.55); s('cD', p * .5 - smooth(.4, .56, k) * (1 - smooth(.66, 1, k)) * 1.7); for (const [q, l] of [['asaE', 1], ['asaD', -1]]) s(q, 0, l * b * .3, l * (p * .5 + b * 1.1 + Math.sin(k * 44) * .35 * (p + b))); s('cauda0', b * .5); },
  /* o pégaso avança a galope e a espada desce num corte largo */
  Costantheon(p, b, s, a, k) { const g = smooth(.05, .3, k) * (1 - smooth(.46, .6, k)); empina(p * .24, s); PATAS.forEach((l, i) => s('c' + l, g * Math.sin(k * 40 + (i % 2) * .5 + (i > 1 ? 3.1 : 0)) * .65)); s('cavaleiro', -p * .18 + b * .34, -p * .45 + b * .6, 0); s('bracoArma', -p * 1.1 + b * 1.5, 0, p * .3 - b * .5); s('cabeca2', 0, p * .35 - b * .4, 0); s('cabeca', b * .15); for (const [q, l] of [['asaE', 1], ['asaD', -1]]) s(q, 0, 0, l * (p * .6 + b * .3)); s('capa', p * .2 + b * .5); }
};
/* o corpo durante o poder: q sobe e desce uma vez; k é o tempo de 0 a 1 */
const PODER3D = {
  Ignis(q, k, s, a) { s('cabeca', -q * .6); s('corpo', -q * .22); for (const [n, l] of [['asaE', 1], ['asaD', -1]]) s(n, 0, -l * q * .4, l * q * (.95 + .25 * Math.sin(k * 26))); a('corpo', 0, q * .1, 0); },
  Magmor(q, k, s, a) { a('corpo', 0, -q * .18, 0); for (const l of PATAS) s('k' + l, q * (l[0] === 'F' ? .6 : -.6)); s('cabeca', q * .55); s('corpo', 0, 0, Math.sin(k * 50) * .03 * q); },
  Draquilo(q, k, s, a) { a('corpo', 0, q * .32, 0); s('corpo', 0, smooth(.1, .9, k) * Math.PI * 2, 0); for (const [n, l] of [['bracoE', 1], ['bracoD', -1]]) s(n, -q * 1.1, 0, l * q * .7); s('cabeca', -q * .4); for (let i = 0; i < 5; i++) s('cauda' + i, -q * .16); },
  Nebulus(q, k, s, a) { a('corpo', 0, q * .28, 0); s('corpo', 0, smooth(0, 1, k) * Math.PI * 2, 0); for (let i = 0; i < 9; i++) { s(`t${i}_0`, Math.cos(i * .7) * -q * .8, 0, Math.sin(i * .7) * q * .8); s(`t${i}_1`, 0, 0, Math.sin(k * 14 + i) * .2 * q); } },
  Sylvi(q, k, s, a) { const d = Math.sin(clamp(k / .45) * Math.PI), u = Math.sin(clamp((k - .35) / .65) * Math.PI); s('corpo', d * .22 - u * .16); s('cabeca', d * .55 - u * .65); s('cFE', -d * .35); s('cFD', -d * .35); s('kFE', d * .6); s('kFD', d * .6); a('corpo', 0, -d * .08, 0); s('cauda0', u * .5); },
  Bronti(q, k, s, a) { const c = smooth(.04, .24, k) * (1 - smooth(.8, 1, k)); encolhe(c, a); a('corpo', 0, -c * .16, 0); },
  Voltik(q, k, s, a) { const d = Math.sin(clamp(k / .34) * Math.PI), u = Math.sin(clamp((k - .26) / .6) * Math.PI); a('corpo', 0, -d * .15 + u * .22, 0); s('corpo', d * .15 - u * .35, 0, Math.sin(k * 80) * .05 * q); s('cabeca', d * .2 - u * .3); s('cFE', -u * .7); s('cFD', -u * .7); s('kFE', u * .8); s('kFD', u * .8); s('cauda0', -u * .8); },
  Zaptor(q, k, s, a) { a('corpo', 0, q * .4, 0); s('corpo', -q * .45); s('cabeca', q * .2); for (const [n, l] of [['asaE', 1], ['asaD', -1]]) { s(n, 0, 0, l * q * (.55 + .2 * Math.sin(k * 30))); s(n + '2', 0, 0, l * q * .4); } },
  Terrak(q, k, s, a) { const u = Math.sin(clamp(k / .42) * Math.PI), d = Math.sin(clamp((k - .32) / .5) * Math.PI); empina(u * .6, s); s('cFE', -u * .8 + d * .2); s('cFD', -u * .8 + d * .2); s('kFE', u * .7); s('kFD', u * .7); s('cabeca', -u * .3 + d * .5); a('corpo', 0, u * .15 - d * .1, 0); },
  Granito(q, k, s, a) { for (const [n, l] of [['bracoE', 1], ['bracoD', -1]]) { s(n, -q * 1.05, 0, -l * q * .55); s(n + '2', -q * 1.5); } s('tronco', q * .16); a('corpo', 0, -q * .1, 0); },
  Granoton(q, k, s, a) { const u = Math.sin(clamp(k / .5) * Math.PI), d = Math.sin(clamp((k - .4) / .6) * Math.PI); for (const [n, l] of [['bracoE', 1], ['bracoD', -1]]) { s(n, -u * 1.7 - d * .8, 0, l * u * .45 - l * d * .45); s(n + '2', -d * 1.3); } s('tronco', -u * .2 + d * .22); s('cabeca', -u * .25); a('corpo', 0, -d * .06, 0); },
  Glacius(q, k, s, a) { const u = Math.sin(clamp(k / .5) * Math.PI), d = Math.sin(clamp((k - .36) / .6) * Math.PI); s('cabeca', -u * .85 + d * .35); s('corpo', -u * .2 + d * .12); s('cFE', -u * .3 + d * .2); s('cFD', -u * .3 + d * .2); a('corpo', 0, -d * .08, 0); for (const i of [0, 1, 2]) s('cauda' + i, -u * .25); },
  Cryon(q, k, s, a) { a('corpo', 0, -q * .1, 0); s('corpo', q * .14); s('cabeca', q * .3); s('cFE', -q * .4, 0, q * .15); s('cFD', -q * .4, 0, -q * .15); },
  Polektor(q, k, s, a) { const c = k < .42 ? smooth(0, .3, k) : 1 - smooth(.42, .8, k); a('corpo', 0, q * .3, 0); s('corpo', -q * .3, Math.sin(k * 12.5) * .45 * q, 0); s('cabeca', -q * .3); for (const [n, l] of [['asaE', 1], ['asaD', -1]]) s(n, 0, l * (1 - c) * -q * .9, l * (c * 1.5 - q * .3)); s('cE', -q * .5); },
  Costantheon(q, k, s, a) { empina(q * .42, s); s('cFE', -q * .7); s('cFD', -q * .5); s('kFE', q * 1); s('kFD', q * .8); s('cavaleiro', q * .3); s('bracoArma', -q * .85); s('cabeca2', -q * .3); for (const [n, l] of [['asaE', 1], ['asaD', -1]]) s(n, 0, -l * q * .4, l * q * (.95 + .2 * Math.sin(k * 20))); }
};
/* chamado por criarMonstro no fim de cada quadro: soma o golpe ou o poder à pose de sempre */
function poseDeGolpe(o, n) {
  const f = o.ac === 'atacar' ? GOLPE3D[o.especie] : o.ac === 'poder' ? PODER3D[o.especie] : null;
  if (!f) return;
  /* o que foi mexido volta ao lugar no quadro seguinte; sem isso, os passos se somariam */
  const k = clamp(o.ta / o.dur), m = o.mexeu = new Set(), s = (q, x = 0, y = 0, z = 0) => { const r = n[q]?.rotation; if (r) { m.add(q); r.set(r.x + x, r.y + y, r.z + z); } }, a = (q, x, y, z) => { const p = n[q]?.position; if (p) { m.add(q); p.set(p.x + x, p.y + y, p.z + z); } };
  if (o.ac === 'atacar') f(smooth(0, .24, k) * (1 - smooth(.3, .46, k)), smooth(.32, .5, k) * (1 - smooth(.62, 1, k)), s, a, k); else f(Math.sin(Math.min(1, k * 1.08) * Math.PI), k, s, a);
}

/* --- o que o golpe deixa no adversário --- */
const _desenho = (w, h, f) => [1, .45].map(fino => tela(w, h, g => { g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; f(g, fino); }, false)), _risco = (g, x0, y0, x1, y1, gordo, curva) => { const n = 24, A = [], B = []; for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(t * Math.PI) * gordo, dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l, c = Math.sin(t * Math.PI) * curva, x = x0 + dx * t + nx * c, y = y0 + dy * t + ny * c; A.push([x + nx * w * .5, y + ny * w * .5]); B.unshift([x - nx * w * .5, y - ny * w * .5]); } g.beginPath(); [...A, ...B].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.fill(); };
let _marcas = null; const marcas = () => _marcas ||= {
  garras: _desenho(256, 256, (g, f) => { for (const d of [-58, 0, 58]) _risco(g, 170 + d, 20 + Math.abs(d) * .3, 86 + d, 236 - Math.abs(d) * .3, 26 * f, 16); }),
  corte: _desenho(256, 256, (g, f) => _risco(g, 10, 104, 246, 184, 34 * f, -52)),
  chama: _desenho(64, 64, g => { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, r = 25 + Math.sin(a * 5) * 4; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.fill(); }),
  raio: _desenho(128, 256, (g, f) => { g.translate(64 * (1 - f), 128 * (1 - f)); g.scale(f, f); g.beginPath(); [[78, 0], [22, 138], [58, 132], [34, 256], [112, 96], [70, 104], [104, 0]].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.fill(); })
};
/* cor forte com um miolo claro, que some rápido */
function carimbo(nome, p, cor, tam, o = {}) {
  const giro = o.giro ?? rr(-.35, .35), l = [cor, '#ffffff'].map((c, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: marcas()[nome][i], color: c, transparent: true, depthWrite: false, depthTest: false, rotation: giro, fog: false })); s.renderOrder = 24 + i; s.position.copy(p); s.visible = false; cena.add(s); return s; }), L = o.largo || 1;
  fx((o.dura || .34) + (o.espera || 0), k => { const T = (o.dura || .34) + (o.espera || 0), q = clamp((k * T - (o.espera || 0)) / (o.dura || .34)); for (const s of l) { s.visible = q > 0; s.scale.set(tam * L * mix(.55, 1.1, smooth(0, .35, q)), tam * mix(.55, 1.1, smooth(0, .35, q)), 1); s.material.opacity = 1 - smooth(.45, 1, q); } }, () => { for (const s of l) { cena.remove(s); s.material.dispose(); } });
}
const geoOnda = new THREE.RingGeometry(.8, 1, 36).rotateX(-Math.PI / 2);
function onda(p, cor, raio, dura = .42) { const m = new THREE.Mesh(geoOnda, new THREE.MeshBasicMaterial({ color: cor, transparent: true, depthWrite: false, fog: false })); m.position.copy(p); m.position.y += .07; cena.add(m); fx(dura, k => { m.scale.setScalar(.05 + raio * (1 - (1 - k) ** 2)); m.material.opacity = .95 * (1 - k * k); }, () => { cena.remove(m); m.material.dispose(); }); }
/* pontas que saem do chão e voltam: gelo, pedra, cristal */
function pontas(l, cores, liso) { const g = new THREE.Group(), q = l.map(([p, h, at, inc]) => { const m = new THREE.Mesh(liso ? gema(h, h * .4, cores[0], cores[1]) : new THREE.ConeGeometry(h * .24, h, 5).translate(0, h * .5, 0), liso ? M.liso : new THREE.MeshToonMaterial({ color: pick(cores), gradientMap: degrau })); m.position.copy(p); m.rotation.set(rr(-.2, .2) + (inc ? inc.z * .4 : 0), rnd() * 6, rr(-.2, .2) - (inc ? inc.x * .4 : 0)); m.scale.setScalar(.001); g.add(m); return [m, at]; }); cena.add(g); fx(.75, k => { for (const [m, at] of q) m.scale.setScalar(Math.max(.001, smooth(at, at + .1, k) * (1 - smooth(.72, 1, k)))); }, () => { if (!liso) for (const [m] of q) m.material.dispose(); some(g); }); }
const emVolta = (pe, r, n, f) => Array.from({ length: n }, (_, i) => { const a = i / n * 6.283 + rnd() * .4, d = V3(Math.cos(a), 0, Math.sin(a)); return f(pe.clone().addScaledVector(d, r), d, i); });
/* p: ponto do contato; al: { pe, alt } de quem levou; d: para onde o golpe foi; F: 1 no golpe comum, 1.35 no crítico ou no reforçado */
const MARCA3D = {
  Ignis(p, al, d, F) { jato(p, 14 * F, ['#ff7a1c', '#ffd23a', '#ff4a1c'], 3.4, { g: 3, tam: .1, vida: .6 }); onda(al.pe, '#ff9a2e', al.alt * .75 * F); },
  Magmor(p, al, d, F) { onda(al.pe, '#ff8a2e', al.alt * 1.1 * F, .5); pontas(emVolta(al.pe, al.alt * .5, 6, (q, o) => [q, rr(.35, .6) * F, rr(0, .12), o]), ['#7a5a62', '#ff8a2e', '#6a4c55']); jato(al.pe, 12, ['#ff9a22', '#ffd23a', '#7a5a62'], 4.4, { g: -8, tam: .09 }); if (!reduz) tremor = Math.max(tremor, .5); },
  Draquilo(p, al, d, F) { carimbo('corte', p, '#3fa8f5', al.alt * 1.15 * F, { giro: -.55, largo: 1.1 }); jato(p, 16 * F, ['#9fe6ff', '#ffffff', '#4fc0ff'], 4.6, { g: -9, tam: .08 }); },
  Nebulus(p, al, d, F) { for (const i of [0, 1, 2]) carimbo('corte', p.clone().add(V3(0, (i - 1) * .22, 0)), '#a9d4ff', al.alt * .85 * F, { giro: i * 2.1, espera: i * .06, dura: .26 }); jato(p, 12, ['#ffffff', '#cfe6ff', '#a9d4ff'], 2.2, { g: .4, tam: .13, vida: .7 }); },
  Sylvi(p, al, d, F) { for (const i of [0, 1]) carimbo('corte', p, '#8fd43a', al.alt * .8 * F, { giro: i ? 1.1 : -.6, espera: i * .07, dura: .26 }); jato(p, 14, ['#a5e04a', '#6cc23a', '#ff9fc0'], 3.2, { g: -1.5, tam: .1, vida: .8 }); },
  Bronti(p, al, d, F) { onda(al.pe, '#a9d84a', al.alt * .95 * F); jato(al.pe, 12, ['#8cc63c', '#d8c9a8', '#6cc23a'], 4.2, { g: -5, tam: .1 }); if (!reduz) tremor = Math.max(tremor, .35); },
  Voltik(p, al, d, F) { carimbo('garras', p, '#ffc21f', al.alt * .95 * F, { giro: -.25 }); carimbo('raio', p.clone().add(V3(0, al.alt * .55, 0)), '#ffd84a', al.alt * 1.15 * F, { largo: .5, giro: 0, dura: .24, espera: .05 }); },
  Zaptor(p, al, d, F) { carimbo('garras', p, '#6fd8ff', al.alt * 1.05 * F, { giro: .35 }); jato(p, 10, ['#ffe36a', '#8adcff', '#ffffff'], 6, { g: 0, tam: .06, lon: 3, vida: .3 }); jato(p, 5, ['#ffd23a', '#8c8fa6'], 2, { g: -1.2, tam: .13, vida: .9 }); },
  Terrak(p, al, d, F) { jato(al.pe, 18 * F, ['#d8c9a8', '#a5826a', '#8a6650'], 5.2, { g: -9, tam: .11 }); pontas(emVolta(al.pe.clone().addScaledVector(d, -.15), al.alt * .4, 5, (q, o) => [q, rr(.35, .65) * F, rr(0, .1), o]), ['#c9ac98', '#a5826a', '#8a6650']); if (!reduz) tremor = Math.max(tremor, .5); },
  Granito(p, al, d, F) { onda(al.pe, '#d8d6e2', al.alt * 1.15 * F, .46); jato(al.pe, 16, ['#b9b7c8', '#8d8ba2', '#d8c9a8'], 5, { g: -9, tam: .12 }); if (!reduz) tremor = Math.max(tremor, .6); },
  Granoton(p, al, d, F) { estrela(p, '#c9d6f6', al.alt * 1.5 * F); jato(p.clone().addScaledVector(d, .2), 16 * F, ['#8fe0ff', '#c9d6f6', '#8ea2d4'], 6, { g: -6, tam: .12 }); if (!reduz) tremor = Math.max(tremor, .5); },
  Glacius(p, al, d, F) { carimbo('garras', p, '#4fa8f5', al.alt * F, { giro: -.3, dura: .3 }); carimbo('garras', p, '#9fe6ff', al.alt * .9 * F, { giro: .55, espera: .09 }); jato(p, 10, ['#ffffff', '#9fe6ff'], 4, { g: -4, tam: .09 }); },
  Cryon(p, al, d, F) { pontas(emVolta(al.pe, al.alt * .38, 6, (q, o) => [q, rr(.55, .95) * F, rr(0, .1), o]), ['#2f95f2', '#d6f6ff'], true); jato(al.pe, 10, ['#ffffff', '#8fe0ff'], 3.6, { g: -4, tam: .08 }); },
  Polektor(p, al, d, F) { carimbo('corte', p, '#ff3a12', al.alt * 1.1 * F, { giro: -.2, dura: .28 }); carimbo('corte', p, '#ff8a1c', al.alt * 1.1 * F, { giro: 2.0, dura: .28, espera: .08 }); jato(p, 8, ['#ff4a1c', '#ffd23a'], 4.4, { g: 1, tam: .07, lon: 2 }); },
  Costantheon(p, al, d, F) { carimbo('corte', p, '#ffc62e', al.alt * 1.3 * F, { giro: -.75, largo: 1.1, dura: .4 }); jato(p, 12, ['#ffdc62', '#ffffff'], 4.6, { g: -1, tam: .08, lon: 2 }); }
};
const marcarGolpe = (esp, p, al, d, forte) => { const f = MARCA3D[esp]; if (f && !reduz) f(p, al, d, forte ? 1.35 : 1); return Boolean(f) && !reduz; };

/* --- o que sai de quem ataca sem encostar: de e ate são funções, porque os dois se mexem; T é o tempo até o contato --- */
const TIRO3D = {
  Ignis(de, ate, T) { const g = new THREE.Group(), N = 14, l = Array.from({ length: N }, (_, i) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: marcas().chama[0], transparent: true, depthWrite: false, fog: false })); m.visible = false; m.renderOrder = 22; g.add(m); return [m, i / N, rr(-1, 1), rr(-1, 1)]; }); cena.add(g); fx(T * 1.6, k => { const A = de(), B = ate(), D = B.clone().sub(A), L = V3(D.z, 0, -D.x).normalize(), abre = smooth(.26, .5, k), some2 = 1 - smooth(.8, 1, k); for (const [m, at, x, y] of l) { const q = (k * 3.4 + at) % 1; m.visible = q < abre && some2 > 0; m.position.copy(A).addScaledVector(D, q).addScaledVector(L, x * q * .24); m.position.y += y * q * .16; m.scale.setScalar(mix(.24, 1, q) * mix(.5, 1, some2)); m.material.rotation = x * 3 + k * 5; m.material.color.set(q < .22 ? '#fff3b0' : q < .5 ? '#ffc52e' : q < .8 ? '#ff8a1c' : '#ff4f1a'); m.material.opacity = (1 - q * q * .4) * some2; } }, () => { cena.remove(g); for (const [m] of l) m.material.dispose(); }); },
  Sylvi(de, ate, T) { const g = new THREE.Group(), l = [-1, 0, 1].map((s, i) => { const m = new THREE.Mesh(lam(.62, .26, .04, .25, ['#4f9a2a', '#a5e04a', '#e6ffb0']), M.liso); m.visible = false; g.add(m); return [m, s, i * .07]; }); cena.add(g); fx(T, k => { const A = de(), B = ate(), D = B.clone().sub(A), L = V3(D.z, 0, -D.x).normalize(); for (const [m, s, at] of l) { const q = clamp((k - .42 - at) / (.58 - at)); m.visible = q > 0 && q < 1; m.position.copy(A).addScaledVector(D, q).addScaledVector(L, s * Math.sin(q * Math.PI) * .7); m.position.y += Math.sin(q * Math.PI) * .25; m.rotation.set(k * 26, Math.atan2(D.x, D.z), k * 19 + s); if (m.visible && rnd() < .35) particulas.solta(m.position.clone(), V3(0, .2, 0), pick(['#a5e04a', '#6cc23a']), { g: -.6, tam: .06, vida: .4 }); } }, () => some(g)); },
  Nebulus(de, ate, T) { fx(T, k => { if (k < .3) return; const A = de(), B = ate(), q = (k - .3) / .7, D = B.clone().sub(A), L = V3(D.z, 0, -D.x).normalize(); for (const s of [-1, 0, 1]) { const a = q * 9 + s * 2.1, p = A.clone().addScaledVector(D, q).addScaledVector(L, Math.cos(a) * .28 * (1.3 - q)); p.y += Math.sin(a) * .28 * (1.3 - q); particulas.solta(p, V3(rr(-.2, .2), rr(-.1, .4), rr(-.2, .2)), pick(['#ffffff', '#cfe6ff', '#a9d4ff']), { g: 0, tam: rr(.13, .24), vida: .32 }); } }); },
  Cryon(de, ate, T, a, b) { daqui(T * .5, () => { const A = a(), B = b(), D = B.clone().sub(A), n = 6; pontas(Array.from({ length: n }, (_, i) => { const t = (i + 1) / (n + 1); return [A.clone().addScaledVector(D, t).add(V3(rr(-.1, .1), 0, rr(-.1, .1))), mix(.5, .95, t), t * .28, null]; }), ['#2f95f2', '#d6f6ff'], true); }); }
};
/* antes do poder: a cor do elemento se junta em quem vai usar, e um aro se abre no chão */
function juntarPoder(c, cores) { if (reduz) return; onda(c.pe, cores[0], c.alt * 1.05, .55); fx(.34, () => { for (let i = 0; i < 2; i++) { const a = rnd() * 6.283, r = c.alt * rr(.8, 1.2), d = V3(Math.cos(a) * r, rr(-.3, .6) * c.alt, Math.sin(a) * r); particulas.solta(c.meio.clone().add(d), d.multiplyScalar(-3.2), pick(cores), { g: 0, tam: .07, vida: .3, lon: 2 }); } }); }
