/* ===== 2. ARTE: texturas pintadas, materiais e peças ===== */
function tela(w, h, f, rep = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
/* Texturas de desenho (pedido do dono, 29/12/2026): cores chapadas, poucas linhas e formas grandes e redondas, sem grão nem mancha miúda.
   "gastar(n)": avança o sorteio o mesmo tanto que a pintura antiga gastava, para as árvores, as pedras e as flores não mudarem de lugar. */
const gastar = n => { _s = _s + Math.imul(n, 0x6D2B79F5) | 0; };
const pintura = (n, f) => { const antes = _s, t = f(); _s = antes; gastar(n); return t; };
function pedras(g, W, Hh, rows, hue, sat, lum, mort) {
  g.fillStyle = mort; g.fillRect(0, 0, W, Hh); const rh = Hh / rows;
  for (let j = 0; j < rows; j++) {
    const n = Math.max(2, Math.round(W / rh / 1.6)), w = W / n, fora = j % 2 ? w / 2 : 0;
    for (let i = -1; i <= n; i++) { const l = lum + (hash((i + n) % n, j) - .5) * 9, x = i * w + fora, m = Math.min(rh * .26, 18); if (x > W) continue;
      g.fillStyle = hsl(hue, sat, l - 9); rrect(g, x + 3, j * rh + 3, w - 6, rh - 6, m); g.fill();
      g.fillStyle = hsl(hue, sat, l + 2); rrect(g, x + 3, j * rh + 3, w - 6, rh - 6 - rh * .13, m); g.fill(); }
  }
}
const TX = {
  pedra: pintura(1634, () => tela(512, 512, (g, w, h) => pedras(g, w, h, 6, 41, 26, 86, '#bdb09a'))),
  calcada: pintura(1011, () => tela(512, 512, (g, w, h) => pedras(g, w, h, 5, 36, 42, 77, '#bd9f70'))),
  telha: tela(512, 512, (g, w, h) => {
    g.fillStyle = '#8d8380'; g.fillRect(0, 0, w, h); const n = 6, r = 6, tw = w / n, th = h / r;
    for (let j = 0; j < r + 1; j++) for (let i = -1; i <= n; i++) {
      const x = i * tw + (j % 2) * tw / 2, y = h - (j + 1) * th, l = 90 + (hash((i + n) % n, j % r) - .5) * 9;
      g.fillStyle = hsl(24, 12, 60); rrect(g, x + 1, y - 6, tw - 2, th * 1.5 + 8, 34); g.fill();
      g.fillStyle = hsl(34, 14, l); rrect(g, x + 3, y - 8, tw - 6, th * 1.42, 32); g.fill();
    }
  }),
  tabua: pintura(426, () => tela(512, 512, (g, w, h) => {
    const n = 4, t = w / n; for (let i = 0; i < n; i++) {
      const l = 78 + (i % 2 ? 3 : -2), x = i * t; g.fillStyle = hsl(31, 32, l); g.fillRect(x, 0, t, h);
      g.strokeStyle = hsl(27, 30, l - 9); g.lineWidth = 5; g.lineCap = 'round'; for (const [q, a, b] of [[.34, .12, .46], [.66, .56, .9]]) { g.beginPath(); g.moveTo(x + t * q, h * a); g.quadraticCurveTo(x + t * q + 9, h * (a + b) / 2, x + t * q, h * b); g.stroke(); }
      g.fillStyle = hsl(24, 34, 50); g.fillRect(x, 0, 6, h);
    }
  })),
  reboco: pintura(420, () => tela(64, 64, (g, w, h) => { g.fillStyle = '#f8f1e2'; g.fillRect(0, 0, w, h); })),
  vidro: tela(128, 128, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#ffdf82'); q.addColorStop(1, '#ff9e3d'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,225,.6)'; g.beginPath(); g.ellipse(64, 74, 34, 40, 0, 0, 7); g.fill();
    g.strokeStyle = '#5a3a28'; g.lineWidth = 5; for (let i = -4; i < 5; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 128, 128); g.moveTo(i * 32 + 128, 0); g.lineTo(i * 32, 128); g.stroke(); }
  }),
  /* o gramado da Jornada: verde quase liso, com poucas manchas bem largas e raras moitinhas de três folhas. Quase branco: a cor vem do chão (corChao) */
  grama: pintura(18200, () => tela(1024, 1024, (g, w) => gramaDesenho(g, w, 13)))

};
function gramaDesenho(g, w, moitas) {
  g.fillStyle = '#eef0e8'; g.fillRect(0, 0, w, w); const volta = (x, y, m, f) => { for (const a of [0, w, -w]) for (const b of [0, w, -w]) if (x + a > -m && x + a < w + m && y + b > -m && y + b < w + m) f(x + a, y + b); };
  /* manchas de borda definida e só um tom de diferença, como sombra de desenho */
  for (let i = 0; i < 9; i++) { const x = rr(0, w), y = rr(0, w), r = rr(70, 130), k = rnd() * 6; volta(x, y, r * 2, (X, Y) => { g.fillStyle = i % 2 ? '#f6f8ea' : '#e3e9da'; g.beginPath(); for (let a = 0; a < 6.3; a += .1) { const q = r * (1 + .16 * Math.sin(a * 3 + k) + .08 * Math.sin(a * 5 + k)); g.lineTo(X + Math.cos(a) * q * 1.5, Y + Math.sin(a) * q * .8); } g.fill(); }); }
  const folha = (x, y, l, e, cai) => { g.beginPath(); g.moveTo(x - e, y); g.quadraticCurveTo(x - e * .5 + cai * .2, y - l * .6, x + cai, y - l); g.quadraticCurveTo(x + e * 1.2 + cai * .2, y - l * .5, x + e, y); g.fill(); }, postas = [];
  for (let i = 0; i < 900 && postas.length < moitas; i++) { const x = rr(0, w), y = rr(0, w); if (postas.some(([a, b]) => Math.hypot(Math.min(Math.abs(a - x), w - Math.abs(a - x)), Math.min(Math.abs(b - y), w - Math.abs(b - y))) < 190)) continue; postas.push([x, y, rr(1.5, 2)]); }
  for (const [x, y, t] of postas) volta(x, y, 60, (X, Y) => { g.fillStyle = '#c3d5b6'; folha(X - 8 * t, Y, 16 * t, 4.4 * t, -8 * t); folha(X + 8 * t, Y, 16 * t, 4.4 * t, 8 * t); folha(X, Y + 1, 23 * t, 4.8 * t, 0); });
}
function faixaEstrada(pedra) {
  return tela(512, 1024, (g, w, h) => {
    const borda = (y, s) => { let v = 0; for (const [f, a] of [[1, 9], [3, 9], [5, 5]]) v += a * Math.sin(y / h * 6.2832 * f + f * 1.7 + s * 2.3); return 46 + v; };
    const forma = e => { g.beginPath(); for (let y = 0; y <= h; y += 8) g.lineTo(borda(y, 0) - e, y); for (let y = h; y >= 0; y -= 8) g.lineTo(w - borda(y, 1) + e, y); g.closePath(); };
    g.fillStyle = '#c79f5e'; forma(8); g.fill(); g.save(); forma(0); g.clip();
    if (pedra) pedras(g, w, h, 10, 37, 40, 78, '#c2a673');
    else {
      g.fillStyle = '#ecce92'; g.fillRect(0, 0, w, h); g.fillStyle = '#e4c283'; for (const c of [.33, .67]) { g.beginPath(); for (let y = -20; y <= h + 20; y += 16) g.lineTo(w * c - 20 + 6 * Math.sin(y / h * 12.566), y); for (let y = h + 20; y >= -20; y -= 16) g.lineTo(w * c + 20 + 6 * Math.sin(y / h * 12.566), y); g.fill(); }
      for (let i = 0; i < 9; i++) { const x = rr(90, w - 90), y = (i + rr(.2, .8)) * h / 9, a = rr(8, 13); g.fillStyle = '#c9a469'; g.beginPath(); g.ellipse(x, y + 4, a, a * .7, 0, 0, 7); g.fill(); g.fillStyle = '#f3e6c6'; g.beginPath(); g.ellipse(x, y, a, a * .68, 0, 0, 7); g.fill(); }
    }
    g.restore();
  });
}
TX.terra = pintura(3100, () => faixaEstrada(false)); TX.pedraEstrada = pintura(2612, () => faixaEstrada(true));
/* maço de folhas, usado em árvores e arbustos */
/* cada cartão da copa é um tufo de bordas redondas e cor chapada: juntos, viram uma copa de desenho, em vez de centenas de folhinhas */
function folhas(tipo) {
  return pintura(tipo === 'pinho' ? 240 : tipo === 'flor' ? 232 : 184, () => tela(256, 256, g => {
    const pinho = tipo === 'pinho', flor = tipo === 'flor', n = pinho ? 11 : 8, tufo = (R, r, cor) => { g.fillStyle = cor; g.beginPath(); g.arc(128, 128, R, 0, 7); g.fill(); for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + .3; g.beginPath(); if (pinho) { g.moveTo(128 + Math.cos(a - .3) * R, 128 + Math.sin(a - .3) * R); g.lineTo(128 + Math.cos(a) * (R + r), 128 + Math.sin(a) * (R + r)); g.lineTo(128 + Math.cos(a + .3) * R, 128 + Math.sin(a + .3) * R); } else g.ellipse(128 + Math.cos(a) * R, 128 + Math.sin(a) * R, r, r * .86, a, 0, 7); g.fill(); } };
    tufo(pinho ? 84 : 80, pinho ? 36 : 36, flor ? hsl(345, 30, 86) : hsl(78, 20, 82)); tufo(pinho ? 74 : 72, pinho ? 32 : 34, flor ? hsl(345, 40, 95) : hsl(74, 26, 93));
    /* três marquinhas de folha (ou de pétala), e mais nada */
    for (const [x, y, a] of [[96, 100, -.5], [156, 118, .4], [116, 164, .1]]) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = flor ? '#ffffff' : hsl(80, 24, 84); if (flor) for (let k = 0; k < 5; k++) { g.rotate(1.2566); g.beginPath(); g.ellipse(9, 0, 9, 6, 0, 0, 7); g.fill(); } else { g.beginPath(); g.moveTo(-17, 0); g.quadraticCurveTo(0, -13, 18, 0); g.quadraticCurveTo(0, 13, -17, 0); g.fill(); } g.restore(); }
  }, false));
}
/* iluminação de desenho: sombra, meio-tom e luz, com a passagem bem marcada */
const degrau = (() => { const n = 64, d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; const v = .36 + .3 * smooth(-.04, .04, x) + .34 * smooth(.3, .37, x); d.set([v * 255, v * 255, v * 255, 255], i * 4); } const t = new THREE.DataTexture(d, n, 1); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
const toon = o => new THREE.MeshToonMaterial(Object.assign({ gradientMap: degrau, vertexColors: true }, o));
const M = {
  liso: toon({}), pedra: toon({ map: TX.pedra }), telha: toon({ map: TX.telha }), tabua: toon({ map: TX.tabua }), reboco: toon({ map: TX.reboco }), calcada: toon({ map: TX.calcada }),
  facetado: toon({}),
  vidro: new THREE.MeshBasicMaterial({ map: TX.vidro, vertexColors: true }),
  luz: new THREE.MeshBasicMaterial({ vertexColors: true }),
  pano: toon({ side: THREE.DoubleSide }), tronco: toon({})
};
/* casa, bandeira ou poste que cobre o personagem fica em trama de pontos, só em cima do corpo dele. Árvores não entram nisso */
const verHeroi = { value: new THREE.Vector4(0, 0, -1000, 3.2) }, TRAMA = 'vec3 qh=-vViewPosition;float kh=dot(qh,hv.xyz)/dot(hv.xyz,hv.xyz);if(hv.w>0.&&kh<.945&&kh>0.){vec2 eh=(qh-hv.xyz*kh).xy/vec2(1.05,1.75);float rh=length(eh);if(rh<1.){vec2 ph=mod(floor(gl_FragCoord.xy),2.);if(rh<.8?(ph.x+ph.y>0.):(ph.x!=ph.y))discard;}}';
function vazado(m) { const antes = m.onBeforeCompile, chave = antes.toString(), n = vazado.n = (vazado.n || 0) + 1; m.onBeforeCompile = s => { antes(s); s.uniforms.hv = verHeroi; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec4 hv;\nvoid main() {' + TRAMA); }; m.customProgramCacheKey = () => chave + 'hv' + (m.alphaTest ? n : ''); return m; }
for (const k of ['liso', 'pedra', 'telha', 'tabua', 'reboco', 'calcada', 'facetado', 'pano']) vazado(M[k]);
/* contorno escuro (casca invertida) */
const matContorno = (esp, cor = '#3a2430') => new THREE.ShaderMaterial({
  side: THREE.BackSide, fog: true,
  uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { esp: { value: esp }, cor: { value: C(cor) } }]), { hv: verHeroi }),
  vertexShader: `attribute vec3 sn; uniform float esp; varying vec3 vViewPosition;
    #include <fog_pars_vertex>
    void main(){ vec4 mvPosition=modelViewMatrix*vec4(position,1.); float k=clamp(-mvPosition.z*.12,.6,2.6);
      if(-mvPosition.z>70.)k*=max(0.,1.-(-mvPosition.z-70.)/40.);
      mvPosition.xyz+=normalize(normalMatrix*sn)*esp*k; gl_Position=projectionMatrix*mvPosition;
    vViewPosition=-mvPosition.xyz;
    #include <fog_vertex>
    }`,
  fragmentShader: `uniform vec3 cor; uniform vec4 hv; varying vec3 vViewPosition;
    #include <fog_pars_fragment>
    void main(){ ${TRAMA} gl_FragColor=vec4(cor,1.);
    #include <colorspace_fragment>
    #include <fog_fragment>
    }`
});
/* peças com UV em metros */
function caixa(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, s = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, uv.getX(i) * s[f][0] / 2, uv.getY(i) * s[f][1] / 2); return g;
}
const LV0 = .55; let LV = LV0; /* detalhe das peças redondas: 1 é o máximo */ const sg = (n, m = 4) => LV < 1 ? Math.max(m, Math.round(n * LV)) : n;
const cil = (a, b, h, n = 12, aberto = false) => { const g = new THREE.CylinderGeometry(a, b, h, sg(n), 1, aberto), uv = g.attributes.uv; const c = Math.max(1, Math.round((a + b) * 3.14 / 2)); if (a + b > .6) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * c, uv.getY(i) * h / 2); return g; };
const bola = (r, n = 12) => new THREE.SphereGeometry(r, sg(n, 5), Math.max(LV < 1 ? 4 : 6, sg(n) * .7 | 0));
function rocha(r, sem, topo = '#8bb545', det = 2) {
  const g = new THREE.IcosahedronGeometry(r, det), p = g.attributes.position, c = [], a = C('#a9a6a0'), b = C('#77737c'), m = C(topo), q = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const v = V3().fromBufferAttribute(p, i), n = v.clone().normalize(), k = .72 + .5 * noise(n.x * 1.9 + sem, n.y * 1.9 + n.z * 1.7 + sem) + (det > 2 ? .22 * Math.abs(noise(n.x * 6 + n.z * 5 + sem, n.y * 2.2) - .5) + .1 * noise(n.x * 13 + n.z * 11, n.y * 9 + sem) : 0); v.multiplyScalar(k); v.y *= .8; p.setXYZ(i, v.x, v.y, v.z); q.copy(b).lerp(a, clamp(n.y * .6 + .55)).lerp(m, smooth(.62, .72, n.y + noise(n.x * 1.6 + sem, n.z * 1.6) * .3)); c.push(q.r, q.g, q.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
/* junta muitas peças em poucas malhas */
const _nm = new THREE.Matrix3();
class Lote {
  constructor() { this.m = new Map(); }
  add(mat, geo, mtx, cor) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); if (mat === M.facetado) g.computeVertexNormals();
    const p = g.attributes.position.array, nn = g.attributes.normal.array, n = p.length / 3, sn = new Float32Array(n * 3), col = new Float32Array(n * 3), c = C(cor || '#fff'), o = g.attributes.color;
    /* contorno: soma as normais diferentes de cada canto, para a casca não abrir nas quinas */
    const cantos = new Map(), dono = new Int32Array(n), soma = [], vistas = [];
    for (let i = 0; i < n; i++) {
      const a = i * 3, k = (Math.round(p[a] * 500) + 50000) * 1e10 + (Math.round(p[a + 1] * 500) + 50000) * 1e5 + Math.round(p[a + 2] * 500) + 50000, x = nn[a], y = nn[a + 1], z = nn[a + 2], id = (Math.round(x * 9) + 16) * 1024 + (Math.round(y * 9) + 16) * 32 + Math.round(z * 9) + 16;
      let s = cantos.get(k); if (s === undefined) { cantos.set(k, s = vistas.length); soma.push(0, 0, 0); vistas.push([]); } dono[i] = s; if (!vistas[s].includes(id)) { vistas[s].push(id); soma[s * 3] += x; soma[s * 3 + 1] += y; soma[s * 3 + 2] += z; }
    }
    for (let i = 0; i < n; i++) { const s = dono[i] * 3, a = i * 3; sn[a] = soma[s]; sn[a + 1] = soma[s + 1]; sn[a + 2] = soma[s + 2]; col[a] = c.r * (o ? o.getX(i) : 1); col[a + 1] = c.g * (o ? o.getY(i) : 1); col[a + 2] = c.b * (o ? o.getZ(i) : 1); }
    if (mtx) { const e = mtx.elements; for (let a = 0; a < p.length; a += 3) { const x = p[a], y = p[a + 1], z = p[a + 2]; p[a] = e[0] * x + e[4] * y + e[8] * z + e[12]; p[a + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p[a + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; } }
    const nm = mtx ? _nm.getNormalMatrix(mtx).elements : null;
    for (const v of [nn, sn]) for (let a = 0; a < v.length; a += 3) { let x = v[a], y = v[a + 1], z = v[a + 2]; if (nm) { const q = nm[0] * x + nm[3] * y + nm[6] * z, r = nm[1] * x + nm[4] * y + nm[7] * z; z = nm[2] * x + nm[5] * y + nm[8] * z; x = q; y = r; } const l = Math.sqrt(x * x + y * y + z * z) || 1; v[a] = x / l; v[a + 1] = y / l; v[a + 2] = z / l; }
    g.setAttribute('sn', new THREE.BufferAttribute(sn, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const reg = this.semRegiao ? 0 : Math.floor((mtx ? mtx.elements[14] : 0) / 40), key = reg + '|' + mat.uuid;
    if (!this.m.has(key)) this.m.set(key, { mat, l: [] }); this.m.get(key).l.push(g);
  }
  em(base) { // devolve um "colocador" relativo a uma base
    const o = new THREE.Object3D(); o.rotation.order = 'YXZ'; return (mat, geo, x, y, z, cor, r, s) => { o.position.set(x, y, z); o.rotation.set(...(r || [0, 0, 0])); if (typeof s === 'number') o.scale.setScalar(s); else o.scale.set(...(s || [1, 1, 1])); o.updateMatrix(); this.add(mat, geo, base ? base.clone().multiply(o.matrix) : o.matrix.clone(), cor); };
  }
  fechar(pai, contorno, sombra = true) {
    for (const { mat, l } of this.m.values()) {
      const n = l.reduce((a, g) => a + g.attributes.position.count, 0), G = new THREE.BufferGeometry();
      for (const [k, t] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['sn', 3]]) { const a = new Float32Array(n * t); let o = 0; for (const g of l) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } G.setAttribute(k, new THREE.BufferAttribute(a, t)); }
      const me = new THREE.Mesh(G, mat); me.castShadow = sombra && mat !== M.luz && mat !== M.vidro; me.receiveShadow = true; me.userData.lote = 1; pai.add(me);
      if (contorno && mat !== M.luz && mat !== M.vidro && mat !== M.pano) pai.add(new THREE.Mesh(G, contorno));
    }
    this.m.clear();
  }
}
const base = (x, y, z, ang = 0, s = 1) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), ang), V3(s, s, s));
/* tubo que afina: galhos, mechas de cabelo, etc. */
function tubo(pts, raio, n = 8, lados = 7, achat = 1) { n = sg(n, 3); lados = sg(lados);
  const c = new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), pos = [], nor = [], uv = [], idx = [], fr = c.computeFrenetFrames(n);
  for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPoint(t), r = Math.max(.0008, raio(t)); for (let j = 0; j <= lados; j++) { const a = j / lados * 6.28318, q = fr.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a) * achat); pos.push(p.x + q.x * r, p.y + q.y * r, p.z + q.z * r); q.normalize(); nor.push(q.x, q.y, q.z); uv.push(j / lados, t); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < lados; j++) { const a = i * (lados + 1) + j, b = a + lados + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const torno = (pts, n = 18) => { let s = 0; for (let i = 1; i < pts.length; i++) s += (pts[i][0] + pts[i - 1][0]) ** 2 * (pts[i][1] - pts[i - 1][1]); if (s < 0) pts = pts.slice().reverse(); return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), sg(n, 6)); };
