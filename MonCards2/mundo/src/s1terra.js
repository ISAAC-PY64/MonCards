/* ===== S1. SANTUÁRIO: terreno, água, mato em volta e o portal =====
   Usa as mesmas peças, luz e árvores da Jornada. Os terrenos e os lugares proibidos são os de rules/sanctuary.js.
   Aqui a posição é livre (x, z): as funções da estrada (lado, perto, H, corChao) são trocadas por estas. */
const S = MC2Sanctuary, FORA_DA_ESTRADA = -60; let PLANO = false;
const san = { lands: [], items: [], bichos: [], textos: {}, roads: {} };
/* metros até o terreno mais próximo, aberto ou não (positivo: fora de todos) */
const longeDe = (x, z) => { let m = 1e9; for (const l of S.LANDS) m = Math.min(m, Math.hypot(x - l.x, z - l.z) - l.r); return m; };
const dentro = (x, z) => S.depth(san.lands, x, z);
const NIVEL = -.62, aguaE = (w, x, z) => Math.hypot((x - w.x) / w.a, (z - w.z) / w.b) + (noise(x * .35 + 4, z * .35) - .5) * .12;
/* enquanto uma construção é montada, o chão é plano e o centro é o zero */
function lado(u, d) { return PLANO ? { x: 0, z: 0, frente: 0, n: 1 } : { x: d, z: -u, frente: Math.PI, n: 1 }; }
function perto(x, u) { return Math.max(0, -dentro(x, -u)); }
function H(x, z) {
  if (PLANO) return 0;
  const e = longeDe(x, z), sul = smooth(-14, 12, z); let h = (noise(x * .1 + 3, z * .1) - .45) * .55;
  h += smooth(1.5, 28, e) * (fbm(x * .03 + 5, z * .03) * 15 + 2) * (1 - .88 * sul) + smooth(30, 80, e) * 8 * (1 - sul);
  for (const w of S.WATERS) if (Math.abs(x - w.x) < 12 && Math.abs(z - w.z) < 12) { const k = aguaE(w, x, z); h = mix(-1.9, mix(Math.min(h, .02), h, smooth(1.1, 1.7, k)), smooth(.84, 1.14, k)); }
  return h;
}
/* --- o gramado, pintado à mão como as copas das árvores: moitas de capim com a base escura e as pontas claras, e respiros de
   grama baixa entre elas. A câmera nunca gira, então o capim é desenhado em pé. Só do Santuário; a Jornada tem o dela --- */
const TILE = 9, txGramado = tela(1024, 1024, (g, w) => {
  g.fillStyle = '#c3cbb2'; g.fillRect(0, 0, w, w); const volta = (x, y, m, f) => { for (const a of [0, w, -w]) for (const b of [0, w, -w]) if (x + a > -m && x + a < w + m && y + b > -m && y + b < w + m) f(x + a, y + b); };
  /* onda(x, y): repete nas bordas, para o desenho não mostrar emenda */ const onda = (x, y) => { const a = x / w * 6.2832, b = y / w * 6.2832; return .5 + .2 * Math.sin(a * 2 + Math.sin(b * 2) * 1.4) + .18 * Math.sin(b * 3 + Math.cos(a * 2 + 1) * 1.5) + .12 * Math.sin(a * 5 - b * 4); };
  for (let i = 0; i < 520; i++) { const x = rr(0, w), y = rr(0, w), a = rr(22, 80), c = onda(x, y) > .5 ? 'rgba(128,150,112,.10)' : 'rgba(238,240,206,.13)'; volta(x, y, 90, (X, Y) => { g.fillStyle = c; g.beginPath(); g.ellipse(X, Y, a, a * rr(.4, .7), 0, 0, 7); g.fill(); }); }
  const folha = (x, y, l, larg, cai, cor) => { g.fillStyle = cor; g.beginPath(); g.moveTo(x - larg, y); g.quadraticCurveTo(x - larg * .4 + cai * .25, y - l * .6, x + cai, y - l); g.quadraticCurveTo(x + larg * 1.2 + cai * .25, y - l * .5, x + larg, y); g.fill(); };
  /* grama baixa, por toda parte */ const curtas = Array.from({ length: 5200 }, () => [rr(0, w), rr(0, w), rr(9, 20), rr(1.6, 3), rr(-7, 7), pick(['rgba(150,172,128,.5)', 'rgba(165,186,138,.5)', 'rgba(232,240,196,.42)', 'rgba(214,226,178,.45)'])]).sort((a, b) => a[1] - b[1]); for (const [x, y, l, la, c, cor] of curtas) volta(x, y, 24, (X, Y) => folha(X, Y, l, la, c, cor));
  /* as moitas, de trás para a frente */ const moitas = Array.from({ length: 900 }, () => [rr(0, w), rr(0, w)]).filter(([x, y]) => onda(x, y) + rr(-.12, .12) > .52).sort((a, b) => a[1] - b[1]);
  for (const [x, y] of moitas) { const t = rr(.7, 1.25), n = Math.round(rr(6, 10)), ls = Array.from({ length: n }, (_, i) => { const k = (i / (n - 1) - .5) * 2; return [k * 13 * t, (34 - Math.abs(k) * 12 + rr(-5, 5)) * t, rr(2.6, 4) * t, k * 17 * t + rr(-4, 4)]; }).sort(() => rnd() - .5), cs = ls.map((_, i) => i < n * .45 ? 'rgba(134,160,112,.85)' : i < n * .8 ? 'rgba(186,206,150,.9)' : 'rgba(240,246,204,.92)');
    volta(x, y, 60, (X, Y) => { g.fillStyle = 'rgba(92,118,78,.28)'; g.beginPath(); g.ellipse(X + 3, Y - 1, 21 * t, 8 * t, 0, 0, 7); g.fill(); ls.forEach(([a, l, la, c], i) => folha(X + a, Y, l, la, c, cs[i])); }); }
});
/* duas amostras em tamanhos diferentes, trocadas em manchas: a repetição não aparece */
const matGramado = new THREE.MeshLambertMaterial({ vertexColors: true, map: txGramado });
matGramado.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec2 q=vMapUv;float o=sin(q.x*3.1+sin(q.y*2.3)*1.7)+sin(q.y*2.7+sin(q.x*1.9+2.)*1.9);
  vec3 a=texture2D(map,q).rgb,b=texture2D(map,vec2(-q.x,q.y)*.79+vec2(.37,.61)).rgb;diffuseColor.rgb*=mix(a,b,smoothstep(-.35,.35,o))*1.12;`); };
const cV1 = C('#84bd36'), cV2 = C('#5f9f2f'), cV3 = C('#abc84c'), cBarro = C('#b99a5e');
const cSombra = C('#4f8a30'), cClaro = C('#a3cc42'), cPetala = C('#bfcf6c'), cMata = C('#467c2b');
function corChao(x, z, out = new THREE.Color()) {
  const n = fbm(x * .06, z * .06), m = noise(x * .24 + 9, z * .24); out.copy(cV1).lerp(cV2, smooth(.4, .68, n)).lerp(cV3, smooth(.55, .8, m) * .5);
  /* manchas pequenas de sol e de verde mais fechado, para o gramado não ser uma cor só */ const p = noise(x * .7 + 31, z * .7) * .6 + noise(x * 1.7, z * 1.7 + 8) * .4; out.lerp(cSombra, smooth(.56, .8, p) * .34).lerp(cClaro, smooth(.5, .22, p) * .30);
  const de = id => { const l = S.LANDS.find(q => q.id === id); return 1 - smooth(l.r - 4, l.r + 5, Math.hypot(x - l.x, z - l.z)); };
  out.lerp(cSombra, de('bosque') * .6); out.lerp(cClaro, de('campo') * .55); out.lerp(cPetala, de('jardim') * .35);
  out.lerp(cMata, smooth(-1.6, 2.4, -dentro(x, z) + (m - .5) * 2) * .62);
  /* na frente do portal, onde todos passam, a grama é rala */ out.lerp(cBarro, (1 - smooth(2.6, 5.4 + m * 1.6, Math.hypot(x - S.PORTAL.x, (z - S.PORTAL.z - 1.6) * 1.1))) * .75);
  for (const w of S.WATERS) if (Math.abs(x - w.x) < 12 && Math.abs(z - w.z) < 12) out.lerp(cA, 1 - smooth(1.12, 1.32 + m * .12, aguaE(w, x, z)));
  return out;
}
function terra() {
  const eixo = (a, b, m) => { const l = []; let v = -44; while (v <= 44) { l.push(v); v += Math.abs(v) < 20 ? .7 : 1.4; } let p = 2; v = 44; while (v < Math.max(-a, b)) { v += p; p *= 1.28; l.push(v); l.unshift(-v); } return l.filter(q => q >= a - m && q <= b + m); };
  const X = eixo(-120, 120, 24), Z = eixo(-130, 62, 14), nc = X.length, pos = [], nor = [], uv = [], col = [], idx = [], c = new THREE.Color();
  for (const z of Z) for (const x of X) { pos.push(x, H(x, z), z); uv.push(x / TILE, -z / TILE); corChao(x, z, c); const n = _v.set(H(x - .5, z) - H(x + .5, z), 1, H(x, z - .5) - H(x, z + .5)).normalize(); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); }
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < nc - 1; i++) { const a = j * nc + i, b = a + nc; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); for (const [k, a, t] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, t)); g.setIndex(idx); const m = new THREE.Mesh(g, matGramado); m.receiveShadow = true; mundo.add(m);
  for (const w of S.WATERS) lagoAgua({ x: w.x, y: NIVEL, z: w.z, a: w.a, b: w.b });
}
/* --- plantas --- */
const _v = V3(), _w = V3(); let troncos = [];
/* planta uma lista { tipo: [[x, y, z, tamanho, giro, cor]] }; "longe" usa menos folhas */
function plantarTudo(lista, pai, longe = () => false) {
  for (const tipo in lista) for (const l of [lista[tipo].filter(t => !longe(t)), lista[tipo].filter(longe)]) {
    if (!l.length) continue; const e = ESP[tipo], fim = longe(l[0]); let g = e.g; if (fim || LEVE) { g = new THREE.BufferGeometry(); for (const k in e.g.attributes) g.setAttribute(k, e.g.attributes[k]); g.setDrawRange(0, Math.floor(e.g.attributes.position.count / 6 * (fim ? .42 : .72)) * 6); g.userData.fixa = true; }
    const a = new THREE.InstancedMesh(g, e.m, l.length), b = new THREE.InstancedMesh(fim || LEVE ? e.t.userData.longe : e.t, M.tronco, l.length);
    l.forEach((t, i) => { _o.position.set(t[0], t[1], t[2]); _o.rotation.set(0, t[4], 0); _o.scale.setScalar(t[3]); _o.updateMatrix(); a.setMatrixAt(i, _o.matrix); b.setMatrixAt(i, _o.matrix); a.setColorAt(i, _c.set(t[5])); });
    a.castShadow = b.castShadow = !LEVE && !fim; b.receiveShadow = true; if (LEVE && !fim) sombraPintada(tipo, l, pai); a.computeBoundingSphere(); b.computeBoundingSphere(); pai.add(a, b);
  }
}
function sombraPintada(tipo, l, pai) { const m = new THREE.InstancedMesh(geoMancha, matMancha, l.length), n = V3(), R = tipo === 'arbusto' ? 1.7 : tipo === 'pinheiro' ? 4 : 5.6; l.forEach((t, i) => { const x = t[0] + (tipo === 'arbusto' ? .2 : .7), z = t[2] - (tipo === 'arbusto' ? .15 : .5); n.set(H(x - 1, z) - H(x + 1, z), 2, H(x, z - 1) - H(x, z + 1)).normalize(); _o.position.set(x, H(x, z) + .07, z); _o.quaternion.setFromUnitVectors(CIMA, n); _o.scale.setScalar(R * t[3]); _o.updateMatrix(); m.setMatrixAt(i, _o.matrix); }); m.computeBoundingSphere(); pai.add(m); }
const nova = () => Object.fromEntries(Object.keys(ESP).map(t => [t, []])), por = (l, tipo, x, z, s, cor) => l[tipo].push([x, H(x, z) - .08, z, s, rnd() * 6.283, cor || pick(ESP[tipo].c)]);
/* a câmera é fixa: árvore alta ao sul de um terreno aberto taparia o herói, então ali só cresce arbusto */
function tapaTerreno(tipo, x, z, s) { if (tipo === 'arbusto') return false; const alto = ({ pinheiro: 9.6, alta: 10.6, carvalho: 7.8, cerejeira: 6.4 }[tipo]) * s; for (let k = 1; k < alto / .66; k += 1) if (dentro(x, z - k) > -1.6) return true; return false; }
function mata() {
  const lista = nova(), ocup = [], cabe = (x, z, r) => ocup.every(o => (x - o[0]) ** 2 + (z - o[1]) ** 2 > (r + o[2]) ** 2);
  const zona = (x, z) => z > 13 && Math.abs(x) < 22 ? 'jardim' : x < -13 ? 'bosque' : z < -16 ? 'serra' : 'campo';
  const tipos = { jardim: ['cerejeira', 'cerejeira', 'carvalho'], bosque: ['pinheiro', 'alta', 'alta'], serra: ['pinheiro', 'pinheiro', 'alta'], campo: ['carvalho', 'carvalho', 'alta', 'cerejeira'] };
  for (const f of trancados()) ocup.push([f.x, f.z, 2.2]); ocup.push([0, -45, 13]);
  const tenta = (tipo, x, z, s) => { const r = ESP[tipo].r * s; if (dentro(x, z) > -(tipo === 'arbusto' ? .5 : 1.3)) return; for (const w of S.WATERS) if (aguaE(w, x, z) < 1.45) return; if (tapaTerreno(tipo, x, z, s)) return tipo === 'arbusto' ? 0 : tenta('arbusto', x, z, rr(.7, 1.3)); if (!cabe(x, z, r * (tipo === 'arbusto' ? .7 : 1.05))) return; por(lista, tipo, x, z, s); ocup.push([x, z, r]); };
  /* a borda dos terrenos abertos: cheia, para o mato parecer mato */
  for (const l of S.openLands(san.lands)) for (let i = 0; i < 74; i++) { const a = rnd() * 6.283, d = l.r + rr(.6, 7), x = l.x + Math.cos(a) * d, z = l.z + Math.sin(a) * d; tenta(rnd() < .5 ? 'arbusto' : pick(tipos[zona(x, z)]), x, z, rr(.75, 1.25)); }
  for (let i = 0; i < (LEVE ? 900 : 1700); i++) { const x = rr(-78, 78), z = rr(-86, 46); if (longeDe(x, z) > 34 && rnd() < .45) continue; const t = rnd() < .16 ? 'arbusto' : pick(tipos[zona(x, z)]); tenta(t, x, z, rr(.95, 1.5)); }
  plantarTudo(lista, mundo, t => -dentro(t[0], t[2]) > (LEVE ? 9 : 17));
}
/* o que já vem com cada terreno, sempre na beirada, para sobrar espaço no meio */
function natureza() {
  const lista = nova(), flores = [[], [], [], []], tem = id => san.lands.includes(id), l = id => S.LANDS.find(q => q.id === id); troncos = [];
  const beira = (id, tipo, n, s0, s1, de, ate) => { for (let i = 0; i < n; i++) { const L0 = l(id), a = de + (i + rr(.25, .75)) / n * (ate - de), d = L0.r - rr(.2, 1), x = L0.x + Math.cos(a) * d, z = L0.z + Math.sin(a) * d; if (dentro(x, z) > 1.4 || S.inWater(x, z, 1.4) || Math.hypot(x - S.PORTAL.x, z - S.PORTAL.z) < 4.5) continue; const s = rr(s0, s1), t = tapaTerreno(tipo, x, z + 1.7, s) && z > L0.z + 3 ? 'arbusto' : tipo; por(lista, t, x, z, s); troncos.push([x, z, t === 'arbusto' ? .75 : .6]); } };
  if (tem('bosque')) { beira('bosque', 'pinheiro', 9, .8, 1.05, 2.2, 5.9); for (let i = 0; i < 4; i++) { const a = 2.4 + i * .95, x = l('bosque').x + Math.cos(a) * 10.4, z = l('bosque').z + Math.sin(a) * 10.4; cogumelo(L.em(base(x, H(x, z), z, i, .8)), i); troncos.push([x, z, .9]); } }
  if (tem('jardim')) beira('jardim', 'cerejeira', 9, .85, 1.1, -.9, Math.PI + .9);
  if (tem('campo')) beira('campo', 'carvalho', 4, .85, 1, -1.9, .4);
  if (tem('cachoeira')) for (let i = 0; i < 9; i++) { const a = Math.PI + .35 + i / 8 * (Math.PI - .7), r = rr(.6, 1.4), x = Math.cos(a) * 12.2, z = -25 + Math.sin(a) * 12.2; if (S.inWater(x, z, .6)) continue; L.em(null)(M.facetado, rocha(1, i * 7.7), x, H(x, z) + r * .15, z, '#fff', [0, i, 0], [r * 1.2, r, r]); troncos.push([x, z, r]); }
  plantarTudo(lista, mundo);
  /* flores e capim */
  const livreAqui = (x, z) => dentro(x, z) > .3 && !S.inWater(x, z, .7) && Math.hypot(x - S.PORTAL.x, z - S.PORTAL.z) > 3.4;
  for (const t of S.openLands(san.lands)) for (let i = 0; i < ({ campo: 74, jardim: 22, inicio: 17, bosque: 12, cachoeira: 12 }[t.id]); i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * t.r, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d, k = Math.floor(rnd() * 4); for (let j = 0; j < rr(6, 18); j++) { const X = x + rr(-1.3, 1.3), Z = z + rr(-1.3, 1.3); if (livreAqui(X, Z)) flores[k].push([X, Z]); } }
  capins = []; for (const t of S.openLands(san.lands)) for (let i = 0; i < (LEVE ? 150 : 230); i++) { const a = rnd() * 6.283, d = (.12 + .88 * Math.sqrt(rnd())) * t.r, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d; if (noise(x * .28 + 40, z * .28) < .42) continue; for (let j = 0; j < rr(4, 11); j++) { const X = x + rr(-.9, .9), Z = z + rr(-.9, .9); if (livreAqui(X, Z)) capins.push([X, Z]); } }
  floradas = flores;
}
let capins = [], floradas = [];
const GEO_FLOR = florGeo(5, .085), GEO_CAPIM = tufo(7, .46, .045, .22); GEO_FLOR.userData.fixa = GEO_CAPIM.userData.fixa = true;
/* terra batida em volta das construções e das árvores, com a beira irregular: nada parece só encostado na grama */
const txBarro = tela(256, 256, (g, w) => { const im = g.createImageData(w, w), d = im.data; for (let y = 0, i = 0; y < w; y++) for (let x = 0; x < w; x++, i += 4) { const u = x / w * 2 - 1, v = y / w * 2 - 1, k = Math.hypot(u, v), r = noise(u * 3.4 + 7, v * 3.4 + 7) * .3 + noise(u * 11 + 3, v * 11 + 9) * .16, l = .86 + noise(x * .09, y * .09) * .2 + noise(x * .4, y * .4) * .08; d[i] = 176 * l; d[i + 1] = 145 * l; d[i + 2] = 90 * l; d[i + 3] = 255 * (1 - smooth(.5, .68, k + r - .16)); } g.putImageData(im, 0, 0); }, false);
const matBarro = new THREE.MeshLambertMaterial({ map: txBarro, transparent: true, depthWrite: false, opacity: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
function barro(pai) {
  const pos = [], nor = [], uv = [], idx = [], N = 10; for (const i of san.items) { if (!i.placed || i.id === mao?.id) continue; const R = S.isBuilding(i.kind) ? S.defOf(i.kind).r * 1.5 : { carvalho: 1.9, cerejeira: 1.8, pinheiro: 1.6, banco: 1.3 }[i.kind]; if (!R) continue; const b = pos.length / 3, ca = Math.cos(i.id * 1.7), sa = Math.sin(i.id * 1.7);
    for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) { const u = k / N * 2 - 1, v = j / N * 2 - 1, x = i.x + u * R, z = i.z + v * R; pos.push(x, H(x, z) + .025, z); nor.push(0, 1, 0); uv.push((u * ca - v * sa) * .5 + .5, (u * sa + v * ca) * .5 + .5); if (j < N && k < N) { const a = b + j * (N + 1) + k, c = a + N + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); } } }
  if (!idx.length) return; const g = new THREE.BufferGeometry(); for (const [k, a, t] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, t)); g.setIndex(idx); const m = new THREE.Mesh(g, matBarro); m.receiveShadow = true; m.renderOrder = 1; pai.add(m);
}
/* capim e flores somem embaixo do que a pessoa coloca */
function verde(pai) {
  const solto = p => san.items.every(i => !i.placed || Math.hypot(p[0] - i.x, p[1] - i.z) > S.defOf(i.kind).r * .95) && [-.3, .3].every(a => [-.12, .3].every(b => !san.roads[Math.floor(p[0] + a) + ',' + Math.floor(p[1] + b)])), cc = new THREE.Color();
  const por1 = (geo, l, tam, cor) => { l = l.filter(solto); if (!l.length) return; const m = new THREE.InstancedMesh(geo, mGrama, l.length); l.forEach((p, i) => { _o.position.set(p[0], H(p[0], p[1]) - .02, p[1]); _o.rotation.set(0, hash(i, 3) * 6.283, 0); const s = mix(tam[0], tam[1], hash(i, 9)); _o.scale.set(s, s, s); _o.updateMatrix(); m.setMatrixAt(i, _o.matrix); m.setColorAt(i, cor(p)); }); m.receiveShadow = true; m.frustumCulled = false; pai.add(m); };
  barro(pai);
  /* capim crescendo na beira das construções e no pé das árvores, menos na frente, onde fica a porta */ const beira = []; for (const i of san.items) { if (!i.placed || i.kind === 'cerca' || i.kind === 'flores') continue; const r = S.defOf(i.kind).r, n = Math.round(r * 5); for (let k = 0; k < n; k++) { const a = (k + hash(k, i.id)) / n * 6.283, f = Math.cos(a - i.turn * Math.PI / 4); if (i.look && f > .55) continue; const d = r * (.98 + hash(k, i.id + 5) * .22); const x = i.x + Math.sin(a) * d, z = i.z + Math.cos(a) * d; if (dentro(x, z) > .3 && !S.inWater(x, z, .7)) beira.push([x, z]); } }
  ['#fffaf2', '#ffd33d', '#ff7fae', '#8f9dff'].forEach((c, i) => por1(GEO_FLOR, floradas[i] || [], [.95, 1.5], () => cc.set(c))); por1(GEO_CAPIM, [...capins, ...beira], [.7, 1.45], p => corChao(p[0], p[1], cc).multiplyScalar(.82 + .3 * hash(Math.round(p[0] * 9), Math.round(p[1] * 9))));
}
/* --- placas dos terrenos ainda fechados: na beirada, no caminho para eles --- */
function trancados() { return S.LANDS.filter(l => l.id !== 'inicio' && !san.lands.includes(l.id)).map(l => { const d = Math.hypot(l.x, l.z), k = 14.1 / d; return { id: l.id, x: l.x * k + (l.id === 'cachoeira' ? 2.6 : l.id === 'jardim' ? -2.4 : 0), z: l.z * k + (l.z ? 0 : 0) }; }); }
let placas = [];
function porPlacas() {
  placas = trancados(); for (const q of placas) { const p = L.em(base(q.x, H(q.x, q.z), q.z, q.id === 'campo' ? -.35 : q.id === 'bosque' ? .35 : 0)); p(M.tabua, cil(.11, .14, 2.2, 8), 0, 1, 0, madeira); p(M.tabua, caixa(1.9, 1.05, .14), 0, 1.75, .1, '#c98d50'); for (const s of [-1, 1]) p(M.tabua, caixa(2.05, .13, .2), 0, 1.75 + s * .52, .1, madEsc); p(M.liso, cil(.2, .2, .1, 14), 0, 1.72, .2, '#f2bd45', [Math.PI / 2, 0, 0]); p(M.liso, new THREE.TorusGeometry(.14, .045, 6, 14, Math.PI), 0, 1.86, .2, '#6b5a4a'); p(M.facetado, rocha(.3, q.x), .35, .05, .1); troncos.push([q.x, q.z, .7]); }
}
/* --- o portal para a Jornada --- */
let portalEm = null;
function porPortal() {
  const { x, z } = S.PORTAL, y = H(x, z), p = L.em(base(x, y, z, .12)), s = .78;
  p(M.pedra, cil(3.1, 3.35, .3, 26), 0, .1, 0, '#e4dac8'); p(M.calcada, cil(2.6, 2.75, .24, 26), 0, .3, 0, '#fff2dc'); p(M.pedra, caixa(2.6, .2, .9), 0, .06, 3.2, '#d8cdb9');
  const q = L.em(base(x, y + .36, z, .12)); arco(q, s); q(M.liso, new THREE.TorusGeometry(.62, .1, 6, 4), 0, 6, .05, '#f2bd45', null, [.9, 1.4, 1]); q(M.liso, new THREE.OctahedronGeometry(.5), 0, 6, .05, '#2fb4ff', null, [.95, 1.5, .8]);
  for (const k of [-1, 1]) { const e = 2.75 * k; p(M.pedra, caixa(.7, .5, .7), e, .5, 1.9, p2c); cristal(p, e, 1.1, 1.9, .55, '#6fe0ff'); BRILHO.push([V3(x + e, y + 1.4, z + 1.9), 2]); }
  const m = discoPortal(), d = new THREE.Mesh(new THREE.CircleGeometry(2.05, 40), m); aguas.push(m); d.position.set(x, y + 2.95, z); d.scale.set(1.02, 1.22, 1); d.rotation.y = .12; mundo.add(d); BRILHO.push([V3(x, y + 6.4, z), 3.6]); portalEm = V3(x, y + 3, z);
  for (const [a, b] of [[-2.2, -.2], [2.2, -.2], [0, -.6]]) troncos.push([x + a, z + b, 1.15]);
}
/* a cachoeira, no fundo do vale: já se vê de longe */
function porCachoeira() { const g = new THREE.Group(), fora = mundo, f0 = fumaca; fumaca = []; mundo = g; PLANO = true; L.semRegiao = 1; cachoeira(0, 0, 0); L.fechar(g, contMundo); PLANO = false; mundo = fora; g.position.set(0, NIVEL - .1, -41.6); g.rotation.y = -Math.PI / 2; g.scale.setScalar(.8); g.updateMatrixWorld(true); for (const p of fumaca) f0.push(Object.assign(p.clone().applyMatrix4(g.matrixWorld), { nevoa: 1 })); fumaca = f0; mundo.add(g); }
