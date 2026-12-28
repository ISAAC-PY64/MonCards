/* ===== 6. ÁRVORES, GRAMA E FLORES (instâncias com vento) ===== */
function comVento(mat, forca, grama) {
  mat.onBeforeCompile = s => {
    s.uniforms.uT = tempo; s.uniforms.uH = heroPos;
    s.vertexShader = 'uniform float uT;uniform vec3 uH;\n' + s.vertexShader.replace('#include <project_vertex>', `vec4 wp=vec4(transformed,1.);vec4 ip=vec4(0.,0.,0.,1.);
      #ifdef USE_INSTANCING
      wp=instanceMatrix*wp;ip=instanceMatrix*ip;
      #endif
      wp=modelMatrix*wp;ip=modelMatrix*ip;float alt=${grama ? 'uv.y*uv.y' : 'smoothstep(1.,7.,position.y)'};
      float on=sin(uT*1.5+wp.x*.22+wp.z*.17)+.5*sin(uT*3.4+wp.x*.9+wp.z*.7);wp.x+=on*alt*${forca.toFixed(3)};wp.z+=on*alt*${(forca * .5).toFixed(3)};
      ${grama ? `vec2 dv=ip.xz-uH.xz;float di=length(dv);wp.xz+=normalize(dv+.001)*smoothstep(.95,.1,di)*uv.y*.32;wp.y-=smoothstep(.8,.1,di)*uv.y*.16;float lg=distance(ip.xyz,cameraPosition);wp.y-=smoothstep(95.,130.,lg)*1.3;` : `wp.xyz+=.05*sin(uT*2.6+position.x*3.+position.y*4.+ip.x)*vec3(1.,.6,1.)*alt;`}
      vec4 mvPosition=viewMatrix*wp;gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');
  }; return mat;
}
function copa(bolhas, tam, dens, achat = 1) { // cartões de folha em volta de várias bolhas
  const pos = [], nor = [], uv = [], col = [], topo = Math.max(...bolhas.map(b => b[1] + b[3])), chao = Math.min(...bolhas.map(b => b[1] - b[3])), cx = 0, cy = (topo + chao) / 2;
  for (const [bx, by, bz, r] of bolhas) {
    const n = Math.round(dens * r * r); for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + .5) / n, a = i * 2.39996 + bx, q = Math.sqrt(1 - y * y), d = V3(Math.cos(a) * q, y, Math.sin(a) * q); if (y < -.72) continue; const c = V3(bx + d.x * r * .9, by + d.y * r * .86 * achat, bz + d.z * r * .9);
      let dentro = false; for (const [x2, y2, z2, r2] of bolhas) if ((c.x - x2) ** 2 + (c.y - y2) ** 2 + (c.z - z2) ** 2 < (r2 * .7) ** 2) dentro = true; if (dentro) continue;
      const f = d.clone().add(V3(rr(-.45, .45), rr(-.2, .5), rr(-.45, .45))).normalize(), t = V3(0, 1, 0).cross(f).normalize(), b = f.clone().cross(t), k = rnd() * 6.283, T = t.clone().multiplyScalar(Math.cos(k)).addScaledVector(b, Math.sin(k)), Bq = f.clone().cross(T), s = tam * rr(.8, 1.25), nn = d.clone().multiplyScalar(.75).add(c.clone().sub(V3(cx, cy, 0)).normalize().multiplyScalar(.5)).normalize(), l = mix(.62, 1.12, smooth(chao, topo, c.y)) * mix(.8, 1.08, smooth(-.7, .6, d.y));
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const p = c.clone().addScaledVector(T, (u - .5) * s).addScaledVector(Bq, (v - .5) * s); pos.push(p.x, p.y, p.z); nor.push(nn.x, nn.y, nn.z); uv.push(u, v); col.push(l * mix(.84, 1.05, l), l, l * .92); }
    }
  }
  const nq = pos.length / 18, ord = Array.from({ length: nq }, (_, i) => i).sort(() => rnd() - .5), emb = (a, t) => ord.flatMap(i => a.slice(i * 6 * t, i * 6 * t + 6 * t));
  const g = new THREE.BufferGeometry(); for (const [k, a, t] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(emb(a, t), t)); return g;
}
function tronco(ramos, bolhas, cor, miolo, leve) { if (!leve) { const g = tronco(ramos, bolhas, cor, miolo, 1), h = tronco(ramos.slice(0, 1), bolhas.length > 12 ? bolhas.filter((b, i) => i % 2 === 0).map(b => [b[0], b[1], b[2], b[3] * 1.35]) : bolhas, cor, miolo, 2); g.userData.longe = h; return g; } const l = new Lote(); l.semRegiao = 1; const p = l.em(null); for (const [pts, r0, r1] of ramos) p(M.liso, tubo(pts, t => mix(r0, r1, t) * (1 + .7 * Math.pow(1 - t, 9)), leve > 1 ? 4 : r0 > .3 ? 7 : 4, leve > 1 ? 5 : r0 > .3 ? 9 : 6), 0, 0, 0, cor); for (const [x, y, z, r] of bolhas) p(M.liso, new THREE.IcosahedronGeometry(r * .68, leve > 1 ? 0 : 1), x, y, z, miolo); const g = new THREE.Group(); l.fechar(g); return g.children[0].geometry; }
const raizes = r => [0, 1, 2, 3, 4].map(i => { const a = i * 1.257 + .4; return [[[Math.cos(a) * r * 2.6, -.15, Math.sin(a) * r * 2.6], [Math.cos(a) * r * 1.3, .12, Math.sin(a) * r * 1.3], [0, .9, 0]], r * .3, r * .5]; });
const matF = (tipo) => comVento(new THREE.MeshToonMaterial({ map: folhas(tipo), alphaTest: .27, side: THREE.DoubleSide, gradientMap: degrau, vertexColors: true }), .11);
const mFolha = matF('folha'), mFlor = matF('flor'), mPinho = matF('pinho');
const ESP = (() => {
  const b1 = [[0, 5.6, 0, 1.9], [1.7, 4.7, .5, 1.5], [-1.7, 4.8, .3, 1.55], [.3, 4.6, 1.6, 1.4], [-.3, 4.7, -1.6, 1.5], [.9, 6.3, -.6, 1.3], [-.9, 6.4, .5, 1.25], [2.5, 4.1, -.5, .95], [-2.4, 4.1, -.7, 1]],
    b2 = [[0, 7.6, 0, 1.9], [1.5, 6.4, .6, 1.6], [-1.5, 6.7, -.4, 1.6], [.2, 5.8, 1.5, 1.35], [-.4, 5.9, -1.5, 1.4], [.4, 9, .2, 1.35], [2.2, 5.3, -.6, 1], [-2.1, 5.3, .7, 1.05]],
    b3 = [[0, 4.6, 0, 1.5], [1.9, 4.1, .4, 1.25], [-1.9, 4.2, -.2, 1.3], [.5, 4.1, 1.7, 1.15], [-.6, 4.2, -1.7, 1.2], [2.9, 3.5, -.5, .8], [-3, 3.5, .5, .85], [.8, 5.4, -.5, 1]], ab = [[0, .5, 0, .72], [.6, .4, .2, .52], [-.6, .42, -.1, .55], [.1, .4, .55, .48]];
  const pin = []; for (let i = 0; i < 6; i++) { const r = 1.75 - i * .26, y = 1.9 + i * 1.12; for (let k = 0; k < 7 - i * .7; k++) { const a = k / (7 - i * .7) * 6.283 + i; pin.push([Math.cos(a) * r * .62, y, Math.sin(a) * r * .62, r * .5]); } } pin.push([0, 8.5, 0, .42]);
  return {
    carvalho: { g: copa(b1, 1.35, 13), m: mFolha, t: tronco([[[[0, -.3, 0], [.12, 1.6, .05], [-.08, 3, 0], [.05, 5, 0]], .42, .16], [[[0, 2.4, 0], [.9, 3.5, .3], [1.8, 4.6, .5]], .2, .08], [[[-.05, 2.7, 0], [-.8, 3.7, .2], [-1.7, 4.8, .3]], .2, .08], [[[0, 2.9, 0], [.1, 3.8, .8], [.3, 4.6, 1.5]], .15, .07], ...raizes(.42)], b1, '#85583a', '#5a9e2c'), c: ['#a2e23c', '#b9ea4a', '#8dd63a', '#c8ee58'], r: 1.4 },
    alta: { g: copa(b2, 1.4, 13), m: mFolha, t: tronco([[[[0, -.3, 0], [-.1, 2, .05], [.1, 4, 0], [0, 7, 0]], .42, .15], [[[0, 3.6, 0], [.8, 4.8, .3], [1.5, 6.2, .6]], .18, .07], [[[0, 4, 0], [-.8, 5.2, -.2], [-1.5, 6.5, -.4]], .18, .07], ...raizes(.42)], b2, '#7b5138', '#2f7a2a'), c: ['#84d23a', '#9adb42', '#70c23a', '#aee04c'], r: 1.4 },
    cerejeira: { g: copa(b3, 1.25, 15), m: mFlor, t: tronco([[[[0, -.3, 0], [.2, 1.1, 0], [-.1, 2.1, .1], [.1, 4, 0]], .34, .14], [[[.1, 1.7, 0], [1, 2.6, .2], [2, 3.9, .4]], .18, .07], [[[0, 1.9, 0], [-1, 2.8, 0], [-2.1, 4, -.1]], .18, .07], [[[0, 2, 0], [.1, 2.9, 1], [.5, 4, 1.6]], .13, .06], ...raizes(.34)], b3, '#6d4437', '#f59ab9'), c: ['#ffa6c4', '#ffb7d0', '#ff94b8', '#ffc6d8'], r: 1.2 },
    pinheiro: { g: copa(pin, 1.05, 30, .7), m: mPinho, t: tronco([[[[0, -.3, 0], [0, 3, 0], [0, 8.4, 0]], .3, .05]], pin.map(p => [p[0], p[1], p[2], p[3] * .8]), '#6f4a35', '#1f6a3f'), c: ['#4c9f52', '#3f9350', '#5daf58'], r: 1.2 },
    arbusto: { g: copa(ab, .72, 62), m: mFolha, t: tronco([], ab, '#000', '#5a9e2c'), c: ['#a2e23c', '#8bd638', '#bbe94f', '#7cc83a'], r: .7 }
  };
})();
let copas = [], listaArv = {}, grupoPerto = [];
for (const t in ESP) ESP[t].g.userData.fixa = ESP[t].t.userData.fixa = ESP[t].t.userData.longe.userData.fixa = true;
const _o = new THREE.Object3D(), _c = new THREE.Color();
function plantar(tipo, x, z, s, cor) { listaArv[tipo].push([x, H(x, z) - .08, z, s, rnd() * 6.283, cor || pick(ESP[tipo].c)]); }
function tentar(tipo, u, d, s, m = 0, rt = 'p') { if (u < RG.de || u > RG.ate) return false; const P = lado(u, d, rt), r = ESP[tipo].r * s, pe = perto(P.x, -P.z); if (pe > 54 || pe < (tipo === 'arbusto' ? 4.2 : 5.6)) return false; if (naAgua(P.x, P.z, .5) || !livre(P.x, P.z, r * .8 + m)) return false; plantar(tipo, P.x, P.z, s); bloquear(P.x, P.z, r * (tipo === 'arbusto' ? .8 : 1.15)); return true; }
/* tufos */
function tufo(n, h, l, abre, espiga) {
  const pos = [], uv = [], col = [], nor = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rr(-.4, .4), r = rr(0, abre), x = Math.cos(a) * r, z = Math.sin(a) * r, hh = h * rr(.65, 1.1), dx = Math.cos(a) * hh * .32, dz = Math.sin(a) * hh * .32, px = -Math.sin(a) * l, pz = Math.cos(a) * l, A = [[x - px, 0, z - pz, 0], [x + px, 0, z + pz, 0], [x - px * .75 + dx * .3, hh * .55, z - pz * .75 + dz * .3, .55], [x + px * .75 + dx * .3, hh * .55, z + pz * .75 + dz * .3, .55], [x + dx, hh, z + dz, 1]]; for (const k of [0, 1, 2, 2, 1, 3, 2, 3, 4]) { const q = A[k]; pos.push(q[0], q[1], q[2]); uv.push(.5, q[3]); const c = mix(.78, 1.28, q[3]); col.push(c * (1 + q[3] * .06), c, c * .9); nor.push(0, 1, 0); }
    if (espiga) for (const s of [0, 1.57]) { const ex = Math.cos(s) * .055, ez = Math.sin(s) * .055, y0 = hh * .8, y1 = hh * 1.3; for (const [a1, b1] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { pos.push(x + dx + ex * a1 * (b1 ? .5 : 1), b1 ? y1 : y0, z + dz + ez * a1 * (b1 ? .5 : 1)); uv.push(.5, 1); col.push(1.2, 1.08, .85); nor.push(0, 1, 0); } } }
  const g = new THREE.BufferGeometry(); for (const [k, a, t] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, t)); return g;
}
const mGrama = comVento(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), .1, true);
function espalhar(geo, mat, pts, tam, corF, sombra = false) { const reg = new Map(); for (const p of pts) { const k = Math.floor(p[1] / 32); if (!reg.has(k)) reg.set(k, []); reg.get(k).push(p); } for (const l of reg.values()) { const m = new THREE.InstancedMesh(geo, mat, l.length); l.forEach((p, i) => { _o.position.set(p[0], H(p[0], p[1]) - .02, p[1]); _o.rotation.set(0, rnd() * 6.283, 0); const s = tam(); _o.scale.set(s, s * rr(.85, 1.2), s); _o.updateMatrix(); m.setMatrixAt(i, _o.matrix); m.setColorAt(i, corF(p[0], p[1])); }); m.receiveShadow = true; m.castShadow = sombra; m.userData.perto = 80; mundo.add(m); grupoPerto.push(m); } }
const rotasEm = u => { for (const [a, b, r1, r2] of GARFOS) if (u > a && u < b) return [r1, r2]; const l = ['p']; for (const r of ['dv1', 'dv2', 'dv3']) if (u > ROTAS[r].a && u < ROTAS[r].b) l.push(r); return l; };
/* a câmera é fixa, então uma árvore ao sul de uma curva taparia a estrada: essas não são plantadas */
function tapaEstrada(tipo, t) {
  if (tipo === 'arbusto') return false; const g = ESP[tipo].g; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, s = t[3], alto = b.max.y * s, baixo = Math.max(0, b.min.y * s), r = Math.min(b.max.x, -b.min.x, b.max.z) * s * .8;
  for (let k = Math.max(1, (baixo - 2.7) / .7); k < alto / .7; k += 1) if (perto(t[0], -(t[2] - k)) < r + .7) return true; return false;
}
async function arvores() {
for (const tipo in ESP) { await folga(); listaArv[tipo] = listaArv[tipo].filter(t => !tapaEstrada(tipo, t)); }
for (const tipo in ESP) {
  await folga(); const reg = new Map(); for (const t of listaArv[tipo]) { const q = perto(t[0], -t[2]), k = Math.floor(t[2] / 34) + (t[0] < rx(-t[2]) ? 'e' : 'd') + (q > 30 ? 'l' : ''); if (!reg.has(k)) reg.set(k, []); reg.get(k).push(t); }
  const eg = ESP[tipo].g, menos = f => { const q = new THREE.BufferGeometry(); for (const k in eg.attributes) q.setAttribute(k, eg.attributes[k]); q.setDrawRange(0, Math.floor(eg.attributes.position.count / 6 * f) * 6); return q; }, nivel = [eg, menos(.68), menos(.42)], longe = nivel[1];
  for (const [kk, l] of reg) { if (LEVE && String(kk).endsWith('l')) { const q = l.filter((t, i) => hash(i, 7) < .5); l.length = 0; l.push(...q); if (!l.length) continue; } const e = ESP[tipo], a = new THREE.InstancedMesh(String(kk).endsWith('l') ? longe : e.g, e.m, l.length), b = new THREE.InstancedMesh(e.t, M.tronco, l.length); l.forEach((t, i) => { _o.position.set(t[0], t[1], t[2]); _o.rotation.set(0, t[4], 0); _o.scale.setScalar(t[3]); _o.updateMatrix(); a.setMatrixAt(i, _o.matrix); b.setMatrixAt(i, _o.matrix); a.setColorAt(i, _c.set(t[5])); }); a.userData = { g: nivel, l: String(kk).endsWith('l'), z: l[0][2] }; a.computeBoundingSphere(); b.computeBoundingSphere(); b.userData = { g: [LEVE ? e.t.userData.longe : e.t, e.t.userData.longe, e.t.userData.longe], l: a.userData.l, z: a.userData.z }; copas.push(a, b); a.castShadow = b.castShadow = !LEVE; b.receiveShadow = true; if (LEVE && !a.userData.l) manchas(tipo, l); mundo.add(a, b); }
}
}
/* modo leve: a sombra das árvores é uma mancha pintada no chão */
const txMancha = tela(128, 128, g => { const q = g.createRadialGradient(64, 64, 8, 64, 64, 62); q.addColorStop(0, 'rgba(38,58,20,.5)'); q.addColorStop(.7, 'rgba(38,58,20,.36)'); q.addColorStop(1, 'rgba(38,58,20,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }, false), geoMancha = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), matMancha = new THREE.MeshBasicMaterial({ map: txMancha, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); geoMancha.userData.fixa = true;
function manchas(tipo, l) { const m = new THREE.InstancedMesh(geoMancha, matMancha, l.length), n = V3(), cima = V3(0, 1, 0), R = tipo === 'arbusto' ? 1.7 : tipo === 'pinheiro' ? 4 : 5.6; l.forEach((t, i) => { const x = t[0] + (tipo === 'arbusto' ? .2 : .7), z = t[2] - (tipo === 'arbusto' ? .15 : .5); n.set(H(x - 1, z) - H(x + 1, z), 2, H(x, z - 1) - H(x, z + 1)).normalize(); _o.position.set(x, H(x, z) + .07, z); _o.quaternion.setFromUnitVectors(cima, n); _o.scale.setScalar(R * t[3]); _o.updateMatrix(); m.setMatrixAt(i, _o.matrix); }); m.computeBoundingSphere(); m.userData.perto = 80; mundo.add(m); grupoPerto.push(m); }
/* flor vista de cima: n pétalas de raio r */
const florGeo = (n, r) => { const pos = [], uv = [], col = [], nor = [], tri = (a, b, c, k, w) => { for (const q of [a, b, c]) { pos.push(...q); uv.push(.5, w); col.push(...k); nor.push(0, 1, 0); } }; for (let f = 0; f < 4; f++) { const a = f * 1.7, x = Math.cos(a) * .15, z = Math.sin(a) * .15, h = .13 + f * .035; tri([x - .012, 0, z], [x + .012, 0, z], [x, h, z], [.3, .55, .15], .5); for (let i = 0; i < n; i++) { const p = i / n * 6.283, q = 2.6 / n; tri([x, h, z], [x + Math.cos(p - q) * r, h + .03, z + Math.sin(p - q) * r], [x + Math.cos(p + q) * r, h + .03, z + Math.sin(p + q) * r], [1, 1, 1], .7); } for (let i = 0; i < 5; i++) { const p = i / 5 * 6.283; tri([x, h + .045, z], [x + Math.cos(p) * r * .34, h + .035, z + Math.sin(p) * r * .34], [x + Math.cos(p + 1.257) * r * .34, h + .035, z + Math.sin(p + 1.257) * r * .34], [1.1, .8, .25], .7); } } const g = new THREE.BufferGeometry(); for (const [k, a, t] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, t)); return g; };
async function relva(ua, ub) {
  const flor = [[], [], [], []];
  const denso = (x, z) => { const u = -z, a = perto(x, u); if (u > 1322) return false; if (a < ((u > 150 && u < 234) || (u > 492 && u < 674) ? 3.75 : 2.55) + noise(x * .8, z * .8) * .5) return false; if (naAgua(x, z, -.4)) return false; return livre(x, z, -.4); };
  /* visto de cima, o mato é só a pintura do chão: ficam as flores e o trigo */
  const cc = new THREE.Color();
  espalhar(tufo(5, .95, .02, .16, true), mGrama, LEVE ? TRIGO.filter((p, i) => i % 5 < 2) : TRIGO, () => rr(.9, 1.2), () => cc.set(pick(['#f0c04a', '#f7d060', '#e5ae3a'])));
  // flores em manchas
  for (let i = 0; i < .6 * (ub - ua); i++) { if (i % 10 === 0) await folga(); const u = rr(ua, ub), rt = pick(rotasEm(u)), d = (rnd() < .5 ? -1 : 1) * (3.1 + Math.pow(rnd(), 1.4) * 14), k = Math.floor(rnd() * 4), n = rr(6, 22); for (let j = 0; j < n; j++) { const P = lado(u + rr(-1.5, 1.5) * rnd() * 2, d + rr(-1.3, 1.3), rt); if (denso(P.x, P.z)) flor[k].push([P.x, P.z]); } }
  const gf = florGeo(5, .068); ['#fffaf2', '#ffd33d', '#ff7fae', '#8f9dff'].forEach((c, i) => espalhar(gf, mGrama, flor[i], () => rr(.85, 1.35), () => cc.set(c)));
}
async function arvoresCampina() {
// árvores escolhidas a dedo, para emoldurar o caminho
for (const [t, u, d, s] of [['carvalho', 12, -8.5, 1.25], ['carvalho', 14, 10, 1.1], ['carvalho', 77, -9, 1.3], ['carvalho', 104, 9, 1.2], ['alta', 113, 13, 1.1], ['carvalho', 146, 10, 1.15], ['carvalho', 148, -11, 1.1], ['cerejeira', 182.5, -5.6, .85], ['cerejeira', 201.5, -5.8, .85],
  ['cerejeira', 236, 8, 1.2], ['cerejeira', 243, -7.6, 1.15], ['cerejeira', 252, 7.6, 1.1], ['cerejeira', 259, -8.4, 1.25], ['cerejeira', 270, 7.4, 1.2], ['cerejeira', 276, -7.8, 1.1], ['carvalho', 371, 8, 1.2], ['carvalho', 401, -11, 1.1], ['carvalho', 377, -9, 1.15], ['carvalho', 397, 11, 1.2], ['carvalho', 424, 9, 1.25], ['alta', 428, -9, 1.1], ['carvalho', 462, 8, 1.2], ['cerejeira', 474, -8, 1.1], ['carvalho', 480, 9, 1.25], ['pinheiro', 492, -11, 1.2], ['pinheiro', 497, 12, 1.3], ['pinheiro', 506, -13, 1.35], ['pinheiro', 512, 14, 1.2]]) tentar(t, u, d, s, -.6);
for (let i = 0; i < 820; i++) { if (i % 60 === 0) await folga(); const u = rr(283, 380), d = (rnd() < .5 ? -1 : 1) * (6.2 + Math.pow(rnd(), 1.25) * 48); tentar(rnd() < .62 ? 'alta' : rnd() < .7 ? 'carvalho' : 'pinheiro', u, d, rr(.95, 1.55), -.35); }
for (let i = 0; i < 1900; i++) { if (i % 60 === 0) await folga(); const u = rr(-70, 755), d = (rnd() < .5 ? -1 : 1) * rr(12, 130), P = lado(u, d); if (u < 690 && fbm(P.x * .025 + 30, P.z * .025) < .5) continue; tentar(u > 410 && rnd() < .5 ? 'pinheiro' : rnd() < .6 ? 'carvalho' : 'alta', u, d, rr(.9, 1.5), .1); }
for (let i = 0; i < 640; i++) { if (i % 60 === 0) await folga(); const u = rr(-30, 750), d = (rnd() < .5 ? -1 : 1) * rr(4.7, 26); tentar('arbusto', u, d, rr(.6, 1.35), .1); }
}
