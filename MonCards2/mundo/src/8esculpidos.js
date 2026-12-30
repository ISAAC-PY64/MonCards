/* ===== 8b. MONSTROS ESCULPIDOS: malha única com ossos e pintura própria ===== */
const b64 = (s, T) => { const q = atob(s), a = new Uint8Array(q.length); for (let i = 0; i < q.length; i++) a[i] = q.charCodeAt(i); return new T(a.buffer); };
const contPele = matContorno(.0092, '#241826');
contPele.vertexShader = contPele.vertexShader.replace('void main(){ vec4 mvPosition=modelViewMatrix*vec4(position,1.);', `#include <common>
#include <skinning_pars_vertex>
void main(){ vec3 objectNormal=sn;
#include <skinbase_vertex>
#include <skinnormal_vertex>
vec3 transformed=position;
#include <skinning_vertex>
vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);`).replace('normalize(normalMatrix*sn)', 'normalize(normalMatrix*objectNormal)');
function matPele(tx) { const m = new THREE.MeshToonMaterial({ map: tx, gradientMap: degrau, vertexColors: true }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 tpele=texture2D(map,vMapUv);float brilhoP=clamp((tpele.a-.502)*2.02,0.,1.);diffuseColor.rgb*=tpele.rgb;').replace('#include <opaque_fragment>', `float rimP=pow(1.-clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),3.);vec3 lz=outgoingLight/max(diffuseColor.rgb,vec3(.004));float cz=dot(lz,vec3(.33,.4,.27));lz=mix(lz,vec3(cz)*mix(vec3(.93,.95,1.1),vec3(1.03,1.,.95),smoothstep(.45,1.1,cz)),.8);outgoingLight=diffuseColor.rgb*(lz*1.03+rimP*.26+.09);outgoingLight=mix(outgoingLight,tpele.rgb*1.04,brilhoP);
#include <opaque_fragment>`); }; return m; }
const PELES = {};
function pele(d) {
  if (PELES[d.nome]) return PELES[d.nome]; const nm = d.ossos.map(o => o[0]), esp = nm.map(n => { const o = n.endsWith('E') ? n.slice(0, -1) + 'D' : n.endsWith('E2') ? n.slice(0, -2) + 'D2' : n; return Math.max(0, nm.indexOf(o)); });
  const P = [], N = [], U = [], Cr = [], B = [], W = [], F = []; let o = 0;
  const junta = (q, lado) => { const p = b64(q.p, Int16Array), r = b64(q.r, Int8Array), u = b64(q.u, Uint16Array), a = b64(q.a, Uint8Array), b = b64(q.b, Uint8Array), w = b64(q.w, Uint8Array), f = b64(q.f, Uint16Array); for (let i = 0; i < q.n; i++) { P.push(p[i * 3] / 8000 * lado, p[i * 3 + 1] / 8000, p[i * 3 + 2] / 8000); N.push(r[i * 3] / 127 * lado, r[i * 3 + 1] / 127, r[i * 3 + 2] / 127); U.push(u[i * 2] / 65535, u[i * 2 + 1] / 65535); const c = a[i] / 255, k = 1 - c; Cr.push(1 - k * .5, 1 - k * .58, 1 - k * .42); /* sombra dos cantos pela metade: cor mais limpa */ for (let j = 0; j < 4; j++) { const x = b[i * 4 + j]; B.push(lado < 0 ? esp[x] : x); W.push(w[i * 4 + j] / 255); } } for (let i = 0; i < f.length; i += 3) lado > 0 ? F.push(f[i] + o, f[i + 1] + o, f[i + 2] + o) : F.push(f[i] + o, f[i + 2] + o, f[i + 1] + o); o += q.n; };
  if (d.m) { junta(d.m, 1); junta(d.m, -1); } if (d.c) junta(d.c, 1);
  const g = new THREE.BufferGeometry(), A = (k, a, t, T = THREE.Float32BufferAttribute) => g.setAttribute(k, new T(a, t)); A('position', P, 3); A('normal', N, 3); A('uv', U, 2); A('color', Cr, 3); A('skinIndex', B, 4, THREE.Uint16BufferAttribute); A('skinWeight', W, 4); g.setIndex(F);
  const chave = i => ((Math.round(P[i] * 700) + 65536) * 131072 + Math.round(P[i + 1] * 700) + 65536) * 131072 + Math.round(P[i + 2] * 700) + 65536; const sm = new Map(), sn = new Float32Array(P.length); for (let i = 0; i < P.length; i += 3) { const k = chave(i); let q = sm.get(k); if (!q) sm.set(k, q = V3()); q.add(V3(N[i], N[i + 1], N[i + 2])); } for (let i = 0; i < P.length; i += 3) { const q = sm.get(chave(i)), l = q.length() || 1; sn[i] = q.x / l; sn[i + 1] = q.y / l; sn[i + 2] = q.z / l; } g.setAttribute('sn', new THREE.BufferAttribute(sn, 3)); g.userData.fixa = true; g.computeBoundingSphere();
  const im = new Image(), tx = new THREE.Texture(im); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; tx.premultiplyAlpha = false; im.onload = () => { const cores = AJUSTAR.de('monstros', d.nome)?.cores; if (cores?.length) { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0); AJUSTAR.tela(c, cores); c.decode = async () => { }; tx.image = c; } tx.needsUpdate = true; pele.prontas++; }; im.src = d.tx; const abs = {}; for (const [n, p, q] of d.ossos) abs[n] = V3(...q);
  return PELES[d.nome] = { g, m: matPele(tx), d, abs, inv: d.ossos.map(([n]) => new THREE.Matrix4().makeTranslation(-abs[n].x, -abs[n].y, -abs[n].z)) };
}
pele.prontas = 0;
/* devolve um "Bicho" com os mesmos nomes de juntas que as animações usam */
function esculpido(nome, tipo, o) { const d = ESCULT[nome], K = pele(d); return { tipo, esculpido: K, base: Object.fromEntries(d.ossos.map(([n, p]) => { const q = K.abs[n].clone(); if (p) q.sub(K.abs[p]); return [n, [q, new THREE.Euler(), V3(1, 1, 1)]]; })), ...o, escala: o.escala * AJUSTAR.tamanho('monstros', nome) }; }
function instanciar(P) { const K = P.esculpido, g = new THREE.Group(), n = {}, ossos = K.d.ossos.map(([nm, p]) => { const b = new THREE.Bone(); b.name = nm; b.position.copy(P.base[nm][0]); n[nm] = b; if (nm === 'cabeca' && P.cabeca) b.scale.setScalar(P.cabeca); (p ? n[p] : g).add(b); return b; }), sk = new THREE.Skeleton(ossos, K.inv); for (const [mt, s] of [[K.m, 1], [contPele, 0]]) { const m = new THREE.SkinnedMesh(K.g, mt); m.bind(sk, new THREE.Matrix4()); m.castShadow = !!s; m.receiveShadow = !!s; m.frustumCulled = false; g.add(m); } return g; }
