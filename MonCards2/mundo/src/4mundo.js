/* ===== 4. MUNDO ===== */
const cena = new THREE.Scene(); cena.fog = new THREE.Fog('#bfe3f5', 70, 480);
const tempo = { value: 0 }, heroPos = { value: V3() };
const luzCeu = new THREE.HemisphereLight('#d6ecff', '#a9b86a', 1.75), sol = new THREE.DirectionalLight('#fff0cc', 2.7), SOLDIR = V3(-.55, .82, .42).normalize();
sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); Object.assign(sol.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 190 }); sol.shadow.bias = -.0006; sol.shadow.normalBias = .05;
const sombraMeia = () => LEVE ? 22 : 34, sombraPx = () => LEVE ? 1024 : 2048;
function ajustarSombra() { const m = sombraMeia(), c = sol.shadow.camera; c.left = c.bottom = -m; c.right = c.top = m; c.updateProjectionMatrix(); sol.shadow.mapSize.set(sombraPx(), sombraPx()); /* sem isto, o chão faz sombra em si mesmo, em riscos */ sol.shadow.bias = -.0012; sol.shadow.normalBias = m * 2 / sombraPx() * 3.2; if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; } }
ajustarSombra();
cena.add(luzCeu, sol, sol.target);
const contMundo = matContorno(.028); let animar = [], mundo = new THREE.Group(), aguas = [], fumaca = []; cena.add(mundo);

/* A câmera olha sempre de cima e nunca mostra o céu: o fundo é só a cor da neblina */
cena.background = new THREE.Color('#bfe3f5');

const txFumo = tela(128, 128, g => { const q = g.createRadialGradient(54, 50, 6, 64, 64, 58); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.6, 'rgba(246,248,255,.8)'); q.addColorStop(1, 'rgba(235,240,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }, false);
/* --- terreno --- */
const matChao = new THREE.MeshLambertMaterial({ vertexColors: true, map: TX.grama });
/* duas amostras em tamanhos diferentes, trocadas em manchas largas, para a repetição não aparecer; na neve, na areia e na rocha, sem capim */
matChao.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec2 q=vMapUv;float o=sin(q.x*2.7+sin(q.y*2.1)*1.6)+sin(q.y*2.3+sin(q.x*1.7+2.)*1.8);
  vec3 ca=mix(texture2D(map,q).rgb,texture2D(map,vec2(-q.x,q.y)*.83+vec2(.37,.61)).rgb,smoothstep(-.3,.3,o));diffuseColor.rgb*=mix(vec3(.77),ca,smoothstep(0.,.16,vColor.g-max(vColor.r,vColor.b)))*1.06;`); };
async function terreno(ini, fim) {
  const off = [0, .8, 1.7, 2.6, 3.6, 4.8, 6.2, 8, 10, 12.5, 15.5, 19, 23, 27.5, 32.5, 38, 45, 53, 63, 75, 90, 110, 135, 165, 210, 280], cols = [...off.slice(1).reverse().map(v => -v), ...off], passo = 1.6; let nc = cols.length;
  const mat = matChao;
  if (ini > 700) { cols.length = 0; for (let v = -62; v <= 62; v += v > -44 && v < 44 ? 1.7 : 4) cols.push(v); for (const v of [70, 82, 98, 120, 160, 220]) { cols.push(v); cols.unshift(-v); } nc = cols.length; }
  for (let u0 = ini; u0 < fim; u0 += 85) {
    await folga(); const nr = Math.ceil(85 / passo), pos = [], col = [], uv = [], idx = [], nor = [], c = new THREE.Color();
    for (let j = 0; j <= nr; j++) { if (j % 12 === 0) await folga(); const u = u0 + 85 * j / nr; for (let i = 0; i < nc; i++) { const x = rx(u) + cols[i], z = -u, y = H(x, z); pos.push(x, y, z); uv.push(x / 9, -z / 9); corChao(x, z, c); const n = V3(H(x - .5, z) - H(x + .5, z), 1, H(x, z - .5) - H(x, z + .5)).normalize(); nor.push(n.x, n.y, n.z); if (u > 1040) { const ro = (1 - smooth(.72, .9, n.y + (noise(x * .3, z * .3) - .5) * .14)) * smooth(1040, 1070, u); c.lerp(noise(x * .16, z * .16 + y * .2) > .5 ? cRo : cRo2, ro); } col.push(c.r, c.g, c.b); } }
    for (let j = 0; j < nr; j++) for (let i = 0; i < nc - 1; i++) { const a = j * nc + i, b = a + nc; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; mundo.add(m);
  }
}
/* faixas que seguem o chão: estrada, praça, terra arada */
let ordem = 1;
/* "sobre": caminhos que passam por baixo. A borda desta faixa some dentro deles, para não haver emenda nas saídas */
function faixa(tx, u0, u1, larg, rep, r = 'p', sobre = [], pontas = 0) {
  const pos = [], uv = [], nor = [], idx = [], cor = [], n = Math.ceil((u1 - u0) / .8), k = 12; let s = 0;
  for (let j = 0; j <= n; j++) { const u = mix(u0, u1, j / n); if (j) s += Math.hypot(1, rdx(u, r)) * (u1 - u0) / n; for (let i = 0; i <= k; i++) { const p = lado(u, (i / k * 2 - 1) * larg, r); pos.push(p.x, H(p.x, p.z) + .045, p.z); uv.push(i / k, s / rep); nor.push(0, 1, 0); const bo = (noise(i * .9, u) - .5) * 2.4; let al = tx === TX.pedraEstrada ? smooth(0, 1.6, Math.min(u - u0 - 1.2, u1 - u - 1.2) + bo) : pontas ? smooth(0, pontas, Math.min(u - u0, u1 - u)) : 1; for (const s of sobre) al = Math.min(al, Math.max(smooth(1.2, 2.3, Math.abs(p.x - px(-p.z, s))), 0)); cor.push(1, 1, 1, al); } }
  for (let j = 0; j < n; j++) for (let i = 0; i < k; i++) { const a = j * (k + 1) + i, b = a + k + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 4)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tx, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); m.receiveShadow = true; m.renderOrder = ordem++; mundo.add(m);
}
function remendo(cx, cz, w, d, ang, mat, dy = .06, nx = 10, nz = 10, circ = false) {
  const g = new THREE.PlaneGeometry(w, d, nx, nz); g.rotateX(-Math.PI / 2); g.rotateY(ang); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + cx, z = p.getZ(i) + cz; p.setXYZ(i, x, H(x, z) + dy, z); } g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = ordem++; mundo.add(m); return m;
}
const praca = fileiras => tela(1024, 1024, (g, w) => { g.beginPath(); for (let a = 0; a < 6.3; a += .03) { const r = 484 + 12 * Math.sin(a * 9) + 8 * Math.sin(a * 23); g.lineTo(512 + Math.cos(a) * r, 512 + Math.sin(a) * r); } g.closePath(); g.save(); g.clip(); pedras(g, w, w, fileiras, 37, 38, 78, '#c2a673'); g.restore(); g.strokeStyle = 'rgba(120,150,50,.6)'; g.lineWidth = 12; g.stroke(); }, false), txPraca = praca(15), txPracaG = praca(24); gastar(5118);
const matDecalque = (map, cor) => new THREE.MeshLambertMaterial({ map, color: cor || '#fff', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });

/* --- água --- */
function matAgua(corR, corF, fluxo) {
  return new THREE.ShaderMaterial({ transparent: true, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 }, a: { value: C(corR) }, b: { value: C(corF) }, fl: { value: new THREE.Vector2(...fluxo) } }]),
    vertexShader: `attribute float margem; varying float mg; varying vec3 w;
    #include <fog_pars_vertex>
    void main(){mg=margem;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;vec4 mvPosition=viewMatrix*q;gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
    }`,
    fragmentShader: `uniform float t;uniform vec3 a,b;uniform vec2 fl;varying float mg;varying vec3 w;
    #include <fog_pars_fragment>
    vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
    float cel(vec2 p){vec2 i=floor(p),f=fract(p);float d=1.,e=1.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=h2(i+g);o=.5+.4*sin(t*.9+6.28*o);float k=length(g+o-f);if(k<d){e=d;d=k;}else if(k<e)e=k;}return e-d;}
    void main(){vec2 p=w.xz+fl*t;vec3 v=normalize(cameraPosition-w);float fr=pow(1.-max(v.y,0.),3.);
      vec2 q=p+vec2(sin(p.y*.9+t*.6),sin(p.x*.7-t*.5))*.45;float falha=smoothstep(.35,.75,.5+.5*sin(p.x*.31+t*.2)*sin(p.y*.43-t*.15)+.2*sin(p.x*1.3+p.y));float c1=(1.-smoothstep(.015,.07,cel(q*vec2(.55,.95))))*falha;float c2=1.-smoothstep(.0,.35,cel(q*vec2(.2,.34)+7.));
      vec3 k=mix(b,a,smoothstep(.0,.75,mg));k=mix(k,vec3(.66,.88,1.),fr*.55);k+=c2*.045;k=mix(k,vec3(.93,1.,1.),c1*(.55-.3*fr));
      float o=sin((w.x+w.z)*1.7+t)*.02+sin((w.x-w.z)*3.1-t*1.4)*.018;float esp=1.-smoothstep(.10,.13,mg+o);float ln=smoothstep(.19,.2,mg+o+.03*sin(t*.8))*(1.-smoothstep(.215,.23,mg+o+.03*sin(t*.8)));
      k=mix(k,vec3(1.),max(esp*.9,ln*.55));gl_FragColor=vec4(k,mix(.94,.86,smoothstep(0.,.3,mg)));
    #include <colorspace_fragment>
    #include <fog_fragment>
    }` });
}
function fitaAgua(zf, xa, xb, y, meia, mat) {
  const n = 160, k = 8, pos = [], mg = [], idx = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= k; j++) { const x = mix(xa, xb, i / n), v = j / k * 2 - 1; pos.push(x, y, zf(x) + v * meia); mg.push(1 - Math.abs(v)); }
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = i * (k + 1) + j, b = a + k + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('margem', new THREE.Float32BufferAttribute(mg, 1)); g.setIndex(idx); const m = new THREE.Mesh(g, mat); mundo.add(m); aguas.push(mat); return m;
}
function lagoAgua(LG) { const mat = matAgua('#1c86d8', '#46c3ea', [.15, .1]); aguas.push(mat); const g = new THREE.BufferGeometry(), pos = [LG.x, LG.y, LG.z], mg = [1], idx = []; for (let r = 1; r <= 5; r++) for (let i = 0; i < 64; i++) { const a = i / 64 * 6.28318, k = r / 5 * 1.1; pos.push(LG.x + Math.cos(a) * LG.a * k, LG.y, LG.z + Math.sin(a) * LG.b * k); mg.push(1 - r / 5 + (r === 5 ? 0 : .12)); } for (let i = 0; i < 64; i++) { idx.push(0, 1 + (i + 1) % 64, 1 + i); for (let r = 0; r < 4; r++) { const a = 1 + r * 64 + i, b = 1 + r * 64 + (i + 1) % 64; idx.push(a, b, a + 64, b, b + 64, a + 64); } } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('margem', new THREE.Float32BufferAttribute(mg, 1)); g.setIndex(idx); mundo.add(new THREE.Mesh(g, mat)); }
const RX = rx(RIACHO_U);
/* --- casas --- */
const L = new Lote(), madeira = '#7b4a2c', madEsc = '#5d3622', marrom = '#a86c3f', cinza = '#cfc8bb', LARANJA = ['#e0703a', '#d65f34', '#e88645', '#c9552f'], AZUL = '#3f6fc4';
function telhado(p, w, d, rh, y, cor, beiral = .55, dz = 0, rz0 = 0) {
  const W = w / 2 + beiral, D = d + beiral * 1.5, n = 7, m = 6, f = t => rh * (1 - t * (1 + beiral / (w / 2) * .75)) + Math.pow(t, 3) * rh * .2, flecha = z => -Math.pow(Math.cos(z * Math.PI), 2) * .13 * Math.min(1, d / 6);
  for (const s of [-1, 1]) for (const baixo of [0, 1]) {
    const pos = [], uv = [], idx = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const t = i / n, z = (j / m - .5); pos.push(s * t * W, f(t) + flecha(z) + (baixo ? -.05 : .15), z * D); uv.push(z * D / 2.4, -t * Math.hypot(W, rh) / 2.4); }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; (s > 0) !== !!baixo ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); p(baixo ? M.liso : M.telha, g, 0, y, dz, baixo ? '#8a5b3c' : cor);
  }
  for (const zz of [-.5, .5]) for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, x1 = s * a * W, x2 = s * b * W, y1 = f(a) + .05, y2 = f(b) + .05, l = Math.hypot(x2 - x1, y2 - y1); p(M.tabua, caixa(l + .06, .24, .1), (x1 + x2) / 2, y + (y1 + y2) / 2 + flecha(.5), dz + zz * D, madeira, [0, 0, Math.atan2(y2 - y1, x2 - x1)]); }
  for (let i = 0; i < 6; i++) { const z = (i + .5) / 6 - .5; p(M.liso, cil(.14, .14, D / 6 + .05, 8), 0, y + rh + .16 + flecha(z), dz + z * D, C(cor).multiplyScalar(.82), [Math.PI / 2, 0, 0]); }
  for (const s of [-1, 1]) p(M.tabua, caixa(.1, .13, D), s * W, y + f(1) + .04 + flecha(.25), dz, madeira);
  return x => f(Math.abs(x) / W) - .06;
}
function janela(p, x, y, z, ang = 0, w = .8, h = 1, flor = true, ven = '#4d7f9c') {
  const c = Math.cos(ang), s = Math.sin(ang), q = (mat, g, a, b, d, cor, r) => p(mat, g, x + a * c + d * s, y + b, z - a * s + d * c, cor, [r ? r[0] : 0, ang + (r ? r[1] : 0), 0]);
  q(M.vidro, caixa(w, h, .05).toNonIndexed ? new THREE.BoxGeometry(w, h, .05) : 0, 0, 0, .02, '#fff');
  for (const k of [-1, 1]) { q(M.tabua, caixa(.11, h + .2, .12), k * (w / 2 + .03), 0, .06, madEsc); q(M.tabua, caixa(w + .3, .11, .14), 0, k * (h / 2 + .04), .07, madEsc); if (ven) { q(M.tabua, caixa(w * .48, h + .02, .06), k * (w / 2 + .1 + w * .24), 0, .06, ven, [0, k * -.18]); for (const v of [-.3, .3]) q(M.liso, caixa(w * .44, .06, .04), k * (w / 2 + .1 + w * .24), v * h, .11, C(ven).multiplyScalar(.7), [0, k * -.18]); } }
  q(M.liso, caixa(.05, h, .06), 0, 0, .05, madEsc);
  if (flor) { q(M.tabua, caixa(w + .3, .2, .26), 0, -h / 2 - .18, .2, marrom); for (let i = 0; i < 7; i++) { q(M.liso, bola(.1, 6), (i / 6 - .5) * (w + .15), -h / 2 - .06, .2 + rr(-.05, .06), '#5ea52f'); if (i % 1 === 0) q(M.liso, bola(.066, 6), (i / 6 - .5) * (w + .15) + rr(-.04, .04), -h / 2 + rr(.0, .07), .25 + rr(-.05, .08), pick(['#ff5d6c', '#ffd34d', '#ff8fc0', '#fff4ef'])); } }
}
function porta(p, x, z, w = 1.05, h = 2.05, cor = '#9a5f34', ang = 0, y0 = 0) {
  const c = Math.cos(ang), s = Math.sin(ang), q = (mat, g, a, b, d, cr, r) => p(mat, g, x + a * c + d * s, y0 + b, z - a * s + d * c, cr, [r ? r[0] : 0, ang, r ? r[2] : 0]);
  const forma = (a, b) => { const f = new THREE.Shape(); f.moveTo(-a, 0); f.lineTo(a, 0); f.lineTo(a, b - a); f.absarc(0, b - a, a, 0, Math.PI); f.lineTo(-a, 0); const g = new THREE.ExtrudeGeometry(f, { depth: .1, bevelEnabled: false, curveSegments: 10 }), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.3, uv.getY(i) / 2); return g; };
  q(M.tabua, forma(w / 2, h), 0, .1, .02, cor);
  const n = 7; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI, R = w / 2 + .1; q(M.liso, caixa(.27, .25, .24), Math.cos(a) * R, .1 + h - w / 2 + Math.sin(a) * R, .05, i % 2 ? '#d9d0bf' : '#bfb5a4', [0, 0, a]); }
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) q(M.liso, caixa(i % 2 ? .24 : .32, (h - w / 2) / 4 - .02, .24), k * (w / 2 + .12), .1 + (i + .5) * (h - w / 2) / 4, .05, i % 2 ? '#d9d0bf' : '#bfb5a4');
  for (const b of [.5, 1.35]) q(M.liso, caixa(w * .8, .08, .05), 0, .1 + b, .14, '#43384a'); q(M.liso, bola(.055, 8), w * .32, 1.05, .16, '#f2bd45');
  q(M.pedra, caixa(w + .8, .16, .6), 0, .04, .32, cinza);
}
const lampada = (p, x, y, z, s = 1) => { p(M.luz, cil(.1 * s, .08 * s, .22 * s, 6), x, y, z, '#ffe08a'); p(M.liso, new THREE.ConeGeometry(.17 * s, .13 * s, 6), x, y + .17 * s, z, '#3f3444'); p(M.liso, cil(.12 * s, .12 * s, .04 * s, 6), x, y - .12 * s, z, '#3f3444'); };
const barril = (p, x, y, z, s = 1) => { p(M.tabua, torno([[0, 0], [.26, 0], [.33, .3], [.34, .45], [.33, .6], [.26, .9], [0, .9]], 14), x, y, z, '#b97a45', [0, rnd() * 6, 0], s); for (const h of [.14, .45, .76]) p(M.liso, cil(.345 - Math.abs(h - .45) * .14, .345 - Math.abs(h - .45) * .14, .07, 14), x, y + h * s, z, '#4b4250', null, s); };
const caixote = (p, x, y, z, s = .7, a = 0) => { p(M.tabua, caixa(s, s, s), x, y + s / 2, z, '#c58f55', [0, a, 0]); for (const k of [-1, 1]) for (const v of [-1, 1]) p(M.liso, caixa(s * 1.05, .08, s * 1.05), x, y + s / 2 + v * (s / 2 - .04), z, '#8b5a34', [0, a, 0]); };
function casa(u, d, o = {}) {
  o = Object.assign({ w: 5.4, d: 6, h1: 2.6, h2: 2.4, rh: 3, telha: pick(LARANJA), reb: '#fff3dc', giro: 0, ven: pick(['#4d7f9c', '#5b8c4e', '#b5523f']), fumo: rnd() < .7, plano: false }, o);
  const P = lado(u, d, o.r), a = olharEstrada(u, d, o.r) + o.giro, y = o.y ?? Math.min(...[-1, 1].flatMap(s => [-1, 1].map(t => H(P.x + s * o.w / 2, P.z + t * o.d / 2)))) + .12, p = L.em(base(P.x, y, P.z, a)); bloquear(P.x, P.z, Math.max(o.w, o.d) * .72);
  const { w, d: dd, h1, h2, rh } = o, j = o.h2 ? .28 : 0;
  p(M.pedra, caixa(w + .24, .9 + .5, dd + .24), 0, -.2, 0, cinza);
  p(o.pedra1 ? M.pedra : M.reboco, caixa(w, h1, dd), 0, h1 / 2, 0, o.pedra1 ? '#eee4d2' : o.reb);
  const W2 = w + j * 2, D2 = dd + j * 2, top = h1 + h2;
  if (h2) p(M.reboco, caixa(W2, h2, D2), 0, h1 + h2 / 2, 0, o.reb);
  const V = (x, y0, y1, z, l = .2, e = .16) => p(M.tabua, caixa(l, y1 - y0, e), x, (y0 + y1) / 2, z, madeira), Hh = (yy, z, W, e = .16) => p(M.tabua, caixa(W, .2, e), 0, yy, z, madeira);
  const inc = (x1, y1, x2, y2, z) => { const l = Math.hypot(x2 - x1, y2 - y1); p(M.tabua, caixa(l, .16, .1), (x1 + x2) / 2, (y1 + y2) / 2, z, madeira, [0, 0, Math.atan2(y2 - y1, x2 - x1)]); };
  for (const s of [-1, 1]) for (const t of [-1, 1]) { p(M.tabua, caixa(.26, h1, .26), s * w / 2, h1 / 2, t * dd / 2, madeira); if (h2) p(M.tabua, caixa(.26, h2, .26), s * W2 / 2, h1 + h2 / 2, t * D2 / 2, madeira); }
  if (h2) { for (const t of [-1, 1]) { Hh(h1 + .08, t * D2 / 2, W2 + .1, .24); p(M.tabua, caixa(.24, .2, D2), t * W2 / 2, h1 + .08, 0, madeira); for (let i = 0; i < 5; i++) p(M.tabua, caixa(.16, .18, .4), (i / 4 - .5) * w, h1 - .1, t * (dd / 2 + .16), madEsc); } }
  for (const t of [-1, 1]) { const z = t * (D2 / 2 + .02); Hh(top - .02, z, W2, .2); if (h2) { V(-W2 * .2, h1, top, z); V(W2 * .2, h1, top, z); inc(-W2 / 2, h1 + .15, -W2 * .2, top - .15, z); inc(W2 / 2, h1 + .15, W2 * .2, top - .15, z); } p(M.tabua, caixa(.24, .2, D2), t * W2 / 2, top - .04, 0, madeira); for (let i = 1; i < 4; i++) p(M.tabua, caixa(.12, h2 || h1, .18), t * W2 / 2, h2 ? h1 + h2 / 2 : h1 / 2, (i / 4 - .5) * D2, madeira); }
  // empena (triângulo da frente)
  const cobre = telhado(p, W2, D2, rh, top, o.telha), f = new THREE.Shape(); f.moveTo(-W2 / 2, 0); f.lineTo(W2 / 2, 0); for (let i = 8; i >= -8; i--) f.lineTo(i / 8 * W2 / 2, Math.max(0, cobre(i / 8 * W2 / 2))); const eg = new THREE.ExtrudeGeometry(f, { depth: D2 - .02, bevelEnabled: false }), eu = eg.attributes.uv; for (let i = 0; i < eu.count; i++) eu.setXY(i, eu.getX(i) / 2, eu.getY(i) / 2); p(M.reboco, eg, 0, top, -D2 / 2 + .01, o.reb);
  for (const t of [-1, 1]) { const z = t * (D2 / 2 + .02); V(0, top, top + cobre(0), z); for (const s of [-1, 1]) { V(s * W2 * .23, top, top + cobre(W2 * .23), z, .16); inc(s * W2 * .23, top + .1, 0, top + rh * .5, z); } }
  porta(p, o.portaX ?? -w * .18, dd / 2, 1.05, 2.0, o.porta || pick(['#9a5f34', '#3f7a86', '#a8483a', '#5d7d3e']));
  janela(p, w * .24, 1.55, dd / 2, 0, .8, .9, true, o.ven);
  if (h2) { janela(p, 0, h1 + h2 * .5, D2 / 2, 0, .9, 1, true, null); for (const s of [-1, 1]) for (const z of [-.24, .24]) janela(p, s * W2 / 2, h1 + h2 * .52, z * D2 * .5 * 2 * .5, s * Math.PI / 2, .7, .85, false, null); }
  for (const s of [-1, 1]) janela(p, s * w / 2, 1.5, 0, s * Math.PI / 2, .8, .9, true, o.ven);
  if (rh > 2.4) p(M.vidro, new THREE.CircleGeometry(.26, 12), 0, top + rh * .32, D2 / 2 + .13, '#fff');
  // chaminé
  const cx = W2 * .27, cz = -D2 * .2, ct = top + rh + .5; p(M.pedra, caixa(.7, ct - top + 1, .7), cx, (ct + top - 1) / 2 + .5, cz, '#d8cfc0'); p(M.pedra, caixa(.9, .2, .9), cx, ct + .5, cz, '#b7ada0'); for (const k of [-.15, .15]) p(M.liso, cil(.11, .13, .3, 8), cx + k, ct + .72, cz, '#c4683e');
  if (o.fumo) { const c = Math.cos(a), s = Math.sin(a); fumaca.push(V3(P.x + cx * c + cz * s, y + ct + .9, P.z - cx * s + cz * c)); }
  if (o.extra) o.extra(p, o, D2, W2, top);
  return p;
}
/* --- tavernas --- */
const txPlaca = (t1, t2, des) => tela(512, 384, (g, w, h) => { g.fillStyle = '#7a4a2b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#8a5733' : '#80502f'; g.fillRect(0, i * 77, w, 74); } g.strokeStyle = '#f2bd45'; g.lineWidth = 14; g.strokeRect(18, 18, w - 36, h - 36); des(g); g.fillStyle = '#ffe9b5'; g.textAlign = 'center'; g.font = '800 62px "Nunito", Impact, sans-serif'; g.fillText(t1, w / 2, 290); g.fillText(t2, w / 2, 346); }, false);
const caneca = g => { g.fillStyle = '#f2bd45'; g.fillRect(196, 96, 104, 126); g.strokeStyle = '#f2bd45'; g.lineWidth = 18; g.beginPath(); g.arc(306, 158, 34, -1.4, 1.4); g.stroke(); g.fillStyle = '#c98a22'; for (const x of [216, 244, 272]) g.fillRect(x, 120, 10, 88); g.fillStyle = '#fff8e6'; for (const [x, y, r] of [[200, 92, 22], [230, 78, 27], [266, 82, 26], [296, 94, 21]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } };
const lua = g => { g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(256, 146, 76, 0, 7); g.fill(); g.fillStyle = '#80502f'; g.beginPath(); g.arc(290, 128, 64, 0, 7); g.fill(); g.fillStyle = '#ffe08a'; for (const [x, y] of [[310, 100], [340, 160], [296, 176]]) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * .628 - 1.57, r = i % 2 ? 7 : 17; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); } };
function taverna(u, d, placa, o = {}) {
  const w = 8, dd = 8.6, P = lado(u, d), a = olharEstrada(u, d) + (o.giro || 0), y = H(P.x, P.z) + .1, B = base(P.x, y, P.z, a);
  casa(u, d, Object.assign({ w, d: dd, h1: 3, h2: 2.8, rh: 4.2, pedra1: true, telha: '#d8623a', portaX: 0, giro: o.giro || 0, fumo: true, y, ven: '#3f7a56', porta: '#a4552c' }, o));
  const p = L.em(B); janela(p, -2.6, 1.6, dd / 2, 0, 1.1, 1.1, true, '#3f7a56'); janela(p, 2.6, 1.6, dd / 2, 0, 1.1, 1.1, true, '#3f7a56'); for (const k of [-2.5, 2.5]) janela(p, k, 4.4, dd / 2 + .28, 0, .9, 1, true, null);
  // anexo e varanda
  p(M.pedra, caixa(4, 2.6, 5), w / 2 + 1.9, 1.3, -.8, '#e6dccb'); { const q = L.em(B.clone().multiply(base(w / 2 + 1.9, 0, -.8, 0))); telhado(q, 4, 5, 2, 2.6, '#e07a42', .45); porta(q, 0, 2.5, 1, 1.9, '#7d4c2b'); }
  for (const s of [-1, 1]) { p(M.tabua, caixa(.2, 2.6, .2), s * 1.5, 1.3, dd / 2 + 1.7, madeira); lampada(p, s * 1.5, 2.05, dd / 2 + 1.95, 1.3); }
  p(M.telha, caixa(3.8, .14, 2.1), 0, 2.85, dd / 2 + 1, '#e07a42', [.3, 0, 0]); p(M.tabua, caixa(3.6, .16, .16), 0, 2.58, dd / 2 + 1.75, madeira);
  // placa pendurada
  p(M.tabua, caixa(.2, 4.4, .2), -4.9, 2.2, dd / 2 + 2, madEsc); p(M.tabua, caixa(1.9, .16, .16), -4.1, 4.1, dd / 2 + 2, madEsc); p(M.tabua, caixa(1, .1, .1), -4.5, 3.75, dd / 2 + 2, madEsc, [0, 0, .75]); lampada(p, -4.9, 4.6, dd / 2 + 2, 1.5);
  const pl = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.12, .1), [0, 0, 0, 0, 1, 1].map(k => new THREE.MeshToonMaterial(k ? { map: placa, gradientMap: degrau } : { color: '#5d3622', gradientMap: degrau }))), pv = new THREE.Group(); pl.position.y = -.72; pl.castShadow = true; pv.add(pl); pv.applyMatrix4(B.clone().multiply(base(-3.95, 4.0, dd / 2 + 2, 0))); mundo.add(pv); const r0 = pv.rotation.y; pv.rotation.set(0, r0, 0); animar.push(t => { pl.rotation.x = Math.sin(t * 1.4) * .07; pl.position.y = -.72; });
  for (const s of [-.5, .5]) p(M.liso, cil(.02, .02, .24, 5), -3.95 + s, 3.95, dd / 2 + 2, '#3f3444');
  // mesas, bancos e barris
  for (const [mx, mz] of [[3.4, dd / 2 + 2.3], [5.9, dd / 2 + 1.3]]) { p(M.tabua, cil(.75, .75, .1, 14), mx, .85, mz, '#c58c52'); p(M.tabua, cil(.13, .22, .85, 8), mx, .42, mz, madeira); for (const k of [0, 2.1, 4.2]) { p(M.tabua, cil(.24, .2, .46, 10), mx + Math.cos(k) * 1.15, .23, mz + Math.sin(k) * 1.15, '#a26a3d'); p(M.liso, cil(.08, .075, .17, 8), mx + Math.cos(k + .4) * .4, .98, mz + Math.sin(k + .4) * .4, '#e2a93b'); p(M.liso, bola(.082, 7), mx + Math.cos(k + .4) * .4, 1.07, mz + Math.sin(k + .4) * .4, '#fff8e8', null, [1, .6, 1]); } }
  barril(p, -2.2, 0, dd / 2 + .7); barril(p, -3, 0, dd / 2 + .7); barril(p, -2.6, .9, dd / 2 + .7); barril(p, 2.1, 0, dd / 2 + .6); caixote(p, -3.9, 0, dd / 2 + .6, .75, .2);
  bloquear(P.x, P.z, 9.5); const f = lado(u, d - Math.sign(d) * 6); bloquear(f.x, f.z, 5); const f2 = lado(u + 5, d - Math.sign(d) * 5); bloquear(f2.x, f2.z, 4); const f3 = lado(u - 5, d - Math.sign(d) * 5); bloquear(f3.x, f3.z, 4);
}
