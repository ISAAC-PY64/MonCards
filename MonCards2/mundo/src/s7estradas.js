/* ===== S7. SANTUÁRIO: estradas =====
   Blocos de 1 metro que se juntam: os lados com vizinho continuam, os soltos ganham borda e canto redondo. O desenho é feito
   em pedaços de 8 × 8, para só o pedaço em que a pessoa está mexendo ser refeito enquanto ela arrasta o dedo. */
const PEDACO = 8, estradas = new THREE.Group(), pedacos = new Map(); cena.add(estradas);
const COR_ESTRADA = { terra: ['#dcb57c', '#c89c62', '#a97b48'], pedra: ['#e9dfcd', '#d3c7b2', '#a39783'], tabua: ['#c58f55', '#a97445', '#7b4a2c'] };
/* o bloco que fica inteiro no piso de uma construção não é desenhado: furaria o piso. Ele continua lá, e volta se ela sair */
let cobertas = new Set();
const temEstrada = (x, z) => { const k = x + ',' + z; return cobertas.has(k) ? null : san.roads?.[k]; };
function cobrirEstradas() {
  const antes = cobertas, l = []; cobertas = new Set();
  for (const k in san.roads) { const [x, z] = k.split(',').map(Number); if ([[.5, .5], [.04, .04], [.96, .04], [.04, .96], [.96, .96]].every(([a, b]) => pisoDaObra(x + a, z + b))) cobertas.add(k); }
  for (const k of new Set([...antes, ...cobertas])) if (antes.has(k) !== cobertas.has(k)) l.push(k.split(',').map(Number)); if (l.length) refazerEstradas(l);
}
const estradaEm = (x, z) => temEstrada(Math.floor(x), Math.floor(z));
function pedacoDe(px, pz) {
  const chave = px + ',' + pz, velho = pedacos.get(chave); if (velho) { descarta(velho); pedacos.delete(chave); }
  const por = { terra: null, pedra: null, tabua: null }, a = new THREE.Color(), b = new THREE.Color(), c = new THREE.Color(), lote = new Lote(), p = lote.em(null); lote.semRegiao = 1; let algum = false;
  for (let i = px * PEDACO; i < (px + 1) * PEDACO; i++) for (let j = pz * PEDACO; j < (pz + 1) * PEDACO; j++) {
    const tipo = temEstrada(i, j); if (!tipo) continue; algum = true; const D = por[tipo] ||= { pos: [], nor: [], uv: [], cor: [] }, cores = COR_ESTRADA[tipo], viz = { e: temEstrada(i - 1, j), d: temEstrada(i + 1, j), n: temEstrada(i, j - 1), s: temEstrada(i, j + 1) }, B = .05;
    a.set(cores[0]); b.set(cores[1]);
    const U = [viz.e ? 0 : B, .24, .5, .76, viz.d ? 1 : 1 - B], V = [viz.n ? 0 : B, .24, .5, .76, viz.s ? 1 : 1 - B];
    const canto = (u, v) => { let x = U[u], z = V[v]; const lx = u === 0 && !viz.e ? 1 : u === 4 && !viz.d ? -1 : 0, lz = v === 0 && !viz.n ? 1 : v === 4 && !viz.s ? -1 : 0; if (lx && lz) { x += lx * .085; z += lz * .085; } return [i + x, j + z]; };
    const alto = .085, ponto = (x, y, z, n, escuro) => { D.pos.push(x, y, z); D.nor.push(...n); D.uv.push(x / 2, z / 2); const k = noise(x * 1.3 + 5, z * 1.3); c.copy(a).lerp(b, smooth(.35, .75, k)); if (escuro) c.set(cores[2]); D.cor.push(c.r, c.g, c.b); };
    const quad = (P, n, escuro) => { for (const k of [0, 1, 2, 0, 2, 3]) ponto(...P[k], n, escuro); };
    for (let u = 0; u < 4; u++) for (let v = 0; v < 4; v++) quad([canto(u, v), canto(u, v + 1), canto(u + 1, v + 1), canto(u + 1, v)].map(([x, z]) => [x, H(x, z) + alto, z]), [0, 1, 0]);
    const borda = (l, n) => { for (let k = 0; k < 4; k++) { const [q, r] = [l(k), l(k + 1)]; quad([[q[0], H(...q) + alto, q[1]], [q[0], H(...q) - .12, q[1]], [r[0], H(...r) - .12, r[1]], [r[0], H(...r) + alto, r[1]]], n, true); } };
    if (!viz.s) borda(k => canto(k, 4), [0, 0, 1]); if (!viz.n) borda(k => canto(4 - k, 0), [0, 0, -1]); if (!viz.e) borda(k => canto(0, k), [-1, 0, 0]); if (!viz.d) borda(k => canto(4, 4 - k), [1, 0, 0]);
    /* detalhes por cima, sempre os mesmos em cada bloco */ const h = k => hash(i * 7 + k, j * 13 + k);
    if (tipo === 'terra') { if (h(1) > .45) p(M.facetado, rocha(.07 + h(2) * .05, i + j, '#bdb3a6', 1), i + .2 + h(3) * .6, H(i + .5, j + .5) + alto + .01, j + .2 + h(4) * .6, '#fff', [0, h(5) * 6, 0], [1.2, .6, 1]); }
    if (tipo === 'pedra') for (const [x, z, k] of [[.27, .27, 0], [.74, .3, 1], [.3, .75, 2], [.75, .74, 3]]) { const X = i + x + (h(k) - .5) * .06, Z = j + z + (h(k + 9) - .5) * .06; p(M.liso, cil(.18 + h(k + 4) * .035, .2 + h(k + 4) * .035, .06, 9), X, H(X, Z) + alto + .012, Z, ['#f4ecdd', '#d9cdb8', '#c9bda9', '#e6d8bf'][Math.floor(h(k + 20) * 4)], [0, h(k + 7) * 6, 0]); }
    if (tipo === 'tabua') for (let k = 0; k < 3; k++) { const deitada = (viz.n || viz.s) && !(viz.e || viz.d), w = .3, q = .17 + k * .33, X = i + (deitada ? .5 : q), Z = j + (deitada ? q : .5); p(M.tabua, deitada ? caixa(.94, .07, w) : caixa(w, .07, .94), X, H(X, Z) + alto + .03, Z, ['#d29a62', '#c08550', '#b97a45'][Math.floor(h(k + 3) * 3)]); }
  }
  if (!algum) return; const g = new THREE.Group();
  for (const [tipo, D] of Object.entries(por)) if (D) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(D.pos, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(D.nor, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(D.uv, 2)); q.setAttribute('color', new THREE.Float32BufferAttribute(D.cor, 3)); const m = new THREE.Mesh(q, tipo === 'tabua' ? M.tabua : M.liso); m.receiveShadow = true; g.add(m); }
  lote.fechar(g, null, false); g.updateMatrixWorld(true); estradas.add(g); pedacos.set(chave, g);
}
/* refaz só os pedaços tocados e os vizinhos de borda */
function refazerEstradas(celulas = null) {
  const l = new Set(); if (celulas) for (const [x, z] of celulas) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) l.add(Math.floor((x + a) / PEDACO) + ',' + Math.floor((z + b) / PEDACO)); else { for (const k of pedacos.keys()) l.add(k); for (const k in san.roads) { const [x, z] = k.split(',').map(Number); l.add(Math.floor(x / PEDACO) + ',' + Math.floor(z / PEDACO)); } }
  for (const k of l) pedacoDe(...k.split(',').map(Number));
}
/* --- fazer a estrada com o dedo. "pincel": null, ou { tipo } (null apaga) --- */
let pincel = null, traco = null;
const alvoEstrada = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7dff8a', transparent: true, opacity: .4, depthWrite: false, depthTest: false })); alvoEstrada.renderOrder = 27; alvoEstrada.visible = false; cena.add(alvoEstrada);
function escolherPincel(o) { pincel = o; traco = null; grade.visible = Boolean(o); alvoEstrada.visible = false; if (o) { grade.scale.setScalar(1); grade.position.set(Math.round(estado.x), H(estado.x, estado.z) + .1, Math.round(estado.z)); } }
function pintar(p) {
  const x = Math.floor(p.x), z = Math.floor(p.z); grade.position.set(x, H(p.x, p.z) + .1, z); const cabe = !pincel.tipo || S.roadFits(san, x, z); alvoEstrada.visible = true; alvoEstrada.position.set(x + .5, H(x + .5, z + .5) + .14, z + .5); alvoEstrada.material.color.set(cabe ? '#7dff8a' : '#ff6a5a');
  if (!traco) traco = { x, z, feitas: new Map() }; const n = Math.max(Math.abs(x - traco.x), Math.abs(z - traco.z), 1), novas = []; let ax = traco.x, az = traco.z;
  const uma = (i, j) => { const k = i + ',' + j; if (pincel.tipo ? !S.roadFits(san, i, j) || san.roads[k] === pincel.tipo : !san.roads[k]) return; if (pincel.tipo && !san.roads[k] && Object.keys(san.roads).length >= S.LIMITS.roads) { if (!traco.cheio) avisar('estradaCheia'); traco.cheio = true; return; } if (pincel.tipo) san.roads[k] = pincel.tipo; else delete san.roads[k]; traco.feitas.set(k, [i, j, pincel.tipo]); novas.push([i, j]); };
  /* um passo de cada vez, sem pular na diagonal, para a estrada nunca ficar com buracos */
  for (let k = 0; k <= n; k++) { const i = Math.round(mix(traco.x, x, k / n)), j = Math.round(mix(traco.z, z, k / n)); if (i !== ax && j !== az) uma(i, az); uma(i, j); ax = i; az = j; } traco.x = x; traco.z = z; if (novas.length) { refazerEstradas(novas); avisar('passo'); }
}
function acabarTraco() { alvoEstrada.visible = false; if (!traco) return; const l = [...traco.feitas.values()]; traco = null; if (l.length) { dispor(); avisar('estrada', l); } }
/* perto da beirada da tela, a vista anda junto com o dedo */
function pintarNoDedo(x, y) { const m = 46, vx = x < m ? -1 : x > innerWidth - m ? 1 : 0, vz = y < espaco.cima + m ? -1 : y > innerHeight - espaco.baixo - 20 ? 1 : 0; if (vx || vz) olharPara(estado.x + vx * .12, estado.z + vz * .12); pintar(chao(x, y)); }
