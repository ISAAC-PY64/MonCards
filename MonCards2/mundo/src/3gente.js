/* ===== 3. PERSONAGENS =====
   As 51 pessoas são esculturas do dono (gente3d.js, na pasta acima). Aqui fica só o encaixe no mundo. */
/* cria uma pessoa. op: as opções de GENTE3D.pessoa. Quem é "leve" (moradores) não faz sombra de verdade no modo leve: usa a mancha no chão */
function criarPessoa(nome, op = {}) {
  const g = GENTE3D.pessoa(nome, op), u = g.userData, leve = LEVE && op.leve, semSombra1 = () => { if (leve) u.pessoa.raiz.traverse(o => { if (o.isMesh) o.castShadow = false; }); };
  if (leve) { const s = new THREE.Mesh(geoMancha, matMancha); s.position.y = .05; s.scale.setScalar(1.15); g.add(s); }
  if (op.depois) { const faz = u.nasce; u.nasce = () => { if (u.pessoa) return; faz(); semSombra1(); }; } else semSombra1();
  return g;
}
/* Quem mora longe (op.depois) ganha corpo aos poucos, o mais perto primeiro: a Jornada abre sem esperar por quem ainda não aparece.
   nascer(alcance) faz um só, se houver alguém a essa distância, e diz se fez; nascerPerto faz todos os que já vão aparecer */
function nascer(alcance) { let q = null, md = alcance; for (const l of [gente, povo]) for (const n of l) if (!n.fora && n.g.userData.nasce && !n.g.userData.pessoa) { const d = Math.abs(n.u - estado.u - 5); if (d < md) { md = d; q = n; } } if (q) q.g.userData.nasce(); return !!q; }
async function nascerPerto() { while (nascer(48)) await folga(); }
/* anda, corre ou para, com o passo no ritmo do chão. v: metros por segundo. Devolve a passada (cada PI, um pé no chão) */
function passada(g, dt, t, v) { g.userData.nasce?.(); const p = g.userData.pessoa, s = g.scale.x * (p.b.dimensao || 1), corre = v > 2.2 * s ? 1 : 0; p.vel = v / s; return g.userData.anim(dt, t, v < .3 ? 0 : Math.max(.6, v / ((corre ? 4 : 1.5) * s)), corre); }
/* --- quem está longe pesa menos, sem mudar o que se vê ---
   A cada quadro, depois da câmera (aliviarGente): quem está fora da tela não é desenhado; quem está pequeno na tela perde o contorno, que ali já é
   mais fino que um ponto, e se mexe menos vezes por segundo; quem está menor ainda usa um corpo com menos triângulos e a mesma pintura.
   Os tamanhos são a altura da pessoa, em pontos da tela. Herói, companheiro e quem está lutando ficam sempre completos. */
const SEM_CONTORNO = 78, SIMPLES = 66, _vista = new THREE.Frustum(), _mv = new THREE.Matrix4(), _bola = new THREE.Sphere();
/* o mesmo corpo com menos triângulos: junta os pontos vizinhos que olham para o mesmo lado. A posição é a média, igual para os dois lados de uma emenda da pintura */
function corpoSimples(g, passo) {
  const A = g.attributes, P = A.position.array, N = A.normal.array, U = A.uv.array, n = A.position.count, I = g.index.array, lugar = new Map(), grupo = new Map(), de = new Int32Array(n), rep = [], onde = [], som = [];
  for (let i = 0; i < n; i++) {
    const x = Math.round(P[i * 3] / passo), y = Math.round(P[i * 3 + 1] / passo), z = Math.round(P[i * 3 + 2] / passo), o = (N[i * 3] > 0) + 2 * (N[i * 3 + 2] > 0), k = ((x + 200) * 400 + y + 100) * 400 + z + 200;
    const kl = k * 4 + o; let l = lugar.get(kl); if (l === undefined) { l = som.length / 4; lugar.set(kl, l); som.push(0, 0, 0, 0); } som[l * 4] += P[i * 3]; som[l * 4 + 1] += P[i * 3 + 1]; som[l * 4 + 2] += P[i * 3 + 2]; som[l * 4 + 3]++;
    const kg = l + ':' + Math.floor(U[i * 2] * 24) + ':' + Math.floor(U[i * 2 + 1] * 24); let q = grupo.get(kg); if (q === undefined) { q = rep.length; grupo.set(kg, q); rep.push(i); onde.push(l); } de[i] = q;
  }
  const F = []; for (let i = 0; i < I.length; i += 3) { const a = de[I[i]], b = de[I[i + 1]], c = de[I[i + 2]]; if (onde[a] !== onde[b] && onde[b] !== onde[c] && onde[a] !== onde[c]) F.push(a, b, c); }
  const r = new THREE.BufferGeometry(); for (const nome in A) { const t = A[nome], k = t.itemSize, d = new t.array.constructor(rep.length * k); rep.forEach((v, j) => { for (let e = 0; e < k; e++) d[j * k + e] = t.array[v * k + e]; }); r.setAttribute(nome, new THREE.BufferAttribute(d, k, t.normalized)); }
  const p = r.attributes.position.array; onde.forEach((l, j) => { for (let e = 0; e < 3; e++) p[j * 3 + e] = som[l * 4 + e] / som[l * 4 + 3]; }); r.setIndex(F); return r;
}
let _feitas = 0;
function aliviarUm(g, alto, sombra) {
  const u = g.userData; if (!g.visible) return; const v = u.vista || (u.vista = { malhas: [], cada: 0, junta: 0 }); if (!v.malhas.length) { const l = []; g.traverse(o => { if (o.isSkinnedMesh) l.push(o); }); for (const m of l) v.malhas.push({ m, linha: m.material.isShaderMaterial, cheia: m.geometry }); }
  _bola.center.copy(g.position); _bola.center.y += alto * .5; _bola.radius = alto * .5 + 1.2 + (sombra ? 4 : 0); const dentro = _vista.intersectsSphere(_bola), px = alto * innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360) * Math.max(1, camera.position.distanceTo(g.position)));
  v.dentro = dentro; v.semLinha = px < SEM_CONTORNO * (v.semLinha ? 1.06 : 1); const simples = u.pessoa && px < SIMPLES * (v.simples ? 1.06 : 1); v.cada = !dentro ? 9 : px < SIMPLES ? .06 : v.semLinha ? .045 : 0;
  if (simples && !v.menor && dentro && !_feitas) { _feitas = 1; v.menor = v.malhas.map(k => k.linha ? null : corpoSimples(k.cheia, k.cheia.index.count > 6000 ? .03 : .022)); const fim = u.pessoa.fim; u.pessoa.fim = (...a) => { for (const k of v.malhas) k.m.geometry = k.cheia; for (const s of v.menor) s?.dispose(); fim(...a); }; }
  v.simples = !!(simples && v.menor); v.malhas.forEach((k, i) => { k.m.visible = dentro && !(k.linha && v.semLinha); if (!k.linha) k.m.geometry = v.simples ? v.menor[i] : k.cheia; });
}
function aliviarGente(menos) {
  camera.updateMatrixWorld(); _vista.setFromProjectionMatrix(_mv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); _feitas = 0;
  for (const l of [gente, povo]) for (const n of l) if (n !== menos && n.g.userData.pessoa) aliviarUm(n.g, 1.8 * n.g.scale.y, !LEVE || l === gente);
  if (!luta) for (const id in marcos) { const m = marcos[id].guarda; if (m) aliviarUm(m.g, m.altura || 3, true); }
}
/* o movimento de quem está longe: junta o tempo e mexe de uma vez. Fora da tela, espera voltar */
function aosPoucos(g, dt, f) { const v = g.userData.vista; if (!v) return f(dt); v.junta += dt; if (v.junta < v.cada - .004) { if (v.junta > 1) v.junta = 1; if (v.cada > 1 || v.junta < v.cada - .004) return; } const d = Math.min(.2, v.junta); v.junta = 0; return f(d); }
function manchaEm(g) { if (!g || g.userData.mancha) return; const s = g.userData.mancha = new THREE.Mesh(geoMancha, matMancha); s.position.y = .05; s.scale.setScalar(1.15); g.add(s); }
