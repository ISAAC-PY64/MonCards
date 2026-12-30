/* O estúdio do editor: um monstro ou uma pessoa de cada vez, com o original para comparar, o pincel em 3D e as peças.
   Roda dentro da página do mundo, só neste computador. Mostra e mede; quem guarda os dados é o painel. */
const EST = (() => {
  const avisa = (nome, ...d) => { try { return window.parent.Painel?.[nome]?.(...d); } catch (e) { console.error(e); } };
  const cenaE = new THREE.Scene(), camE = new THREE.PerspectiveCamera(30, 1, .1, 60), raioE = new THREE.Raycaster(), PASSO = .06;
  const E = { tipo: null, nome: null, novo: null, velho: null, vez: 0, ver: 'novo', corte: .5, giro: .35, alto: .16, dist: 6, px: 0, py: 0, alvoY: .9, rodando: false, acao: 'parado', modo: 'girar', peca: -1, porTipo: null, parado: null, id: null };
  const pincel = { modo: 'pintar', cor: '#e8435a', raio: .1, forca: 1, suave: .5, espelho: true };
  let dados = null, tx = null, txO = null, tela = null, ctx = null, orig = null, base = null, imagem = null, mapa = null; const pinturas = {}, originais = {};
  // ---------- cenário ----------
  cenaE.background = new THREE.Color('#20303f'); cenaE.add(new THREE.HemisphereLight('#ffffff', '#b9c3a0', 1.9));
  const luz = new THREE.DirectionalLight('#fff0d8', 2.6); luz.position.set(-3, 6, 5); luz.castShadow = true; luz.shadow.mapSize.set(2048, 2048); Object.assign(luz.shadow.camera, { left: -3, right: 3, top: 4, bottom: -3 }); luz.shadow.normalBias = .03; cenaE.add(luz);
  const chao = new THREE.Mesh(new THREE.CircleGeometry(2.4, 72).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#7fb548' })); chao.receiveShadow = true; cenaE.add(chao);
  const mira = new THREE.Mesh(new THREE.RingGeometry(.94, 1, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true, side: THREE.DoubleSide })), aroPeca = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f2bd45', depthTest: false, transparent: true, side: THREE.DoubleSide })); mira.renderOrder = aroPeca.renderOrder = 99; mira.visible = false; cenaE.add(mira);
  const ajusteDe = () => dados?.[E.tipo]?.[E.nome] || null, monstro = () => E.tipo === 'monstros';
  const malhas = m => { const l = []; (m?.g || m)?.traverse(o => { if (o.isSkinnedMesh && o.material.map) l.push(o); }); return l; };
  const pontos = im => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
  const texturaDe = c => { const t = new THREE.Texture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.premultiplyAlpha = false; t.needsUpdate = true; return t; };
  const abrirImagem = src => new Promise((ok, erro) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => erro(new Error(src.slice(0, 60))); im.src = src; });
  async function escultura(nome) { if (!ESCULT[nome]) { const r = await fetch('esculturas/' + nome + '.json'); if (!r.ok) throw new Error('sem escultura'); ESCULT[nome] = await r.json(); } return ESCULT[nome]; }
  const pinturaOriginal = async nome => (originais[nome] ||= pontos(await abrirImagem((await escultura(nome)).tx)));

  // ---------- camadas da pintura: cor, tinta (muda a cor e guarda a sombra) e brilho ----------
  const vazia = (o, rev) => ({ w: o.width, h: o.height, cam: [0, 1, 2].map(() => new Uint8ClampedArray(o.width * o.height * 4)), rev, pilha: [] });
  async function lerPintura(nome, rev) {
    const o = await pinturaOriginal(nome), p = vazia(o, rev); if (!rev) return p; const im = await abrirImagem(`/editor/pintura/${nome}-${rev}.png`), d = pontos(im).data, n = o.width * o.height * 4; for (let i = 0; i < 3; i++) p.cam[i].set(d.subarray(n * i, n * (i + 1))); return p;
  }
  function andarNaPilha(p, rev) { /* desfazer e refazer da pintura */
    if (p.rev === rev) return true; const passos = p.pilha.length ? [p.pilha[0].de, ...p.pilha.map(q => q.para)] : [], de = passos.indexOf(p.rev), ate = passos.indexOf(rev); if (de < 0 || ate < 0) return false;
    const poe = (q, lista) => { for (let k = 0; k < 3; k++) { const c = p.cam[k]; for (let i = 0; i < q.idx.length; i++) { const a = q.idx[i] * 4, b = (i * 3 + k) * 4; c[a] = lista[b]; c[a + 1] = lista[b + 1]; c[a + 2] = lista[b + 2]; c[a + 3] = lista[b + 3]; } } };
    for (let i = de; i > ate; i--) poe(p.pilha[i - 1], p.pilha[i - 1].antes); for (let i = de; i < ate; i++) poe(p.pilha[i], p.pilha[i].depois); p.rev = rev; return true;
  }
  async function pinturaEm(nome, rev = 0) { let p = pinturas[nome]; if (p && andarNaPilha(p, rev)) return p; return pinturas[nome] = await lerPintura(nome, rev).catch(e => { console.error(e); avisa('erro', 'Não encontrei a pintura guardada deste monstro. Mostrando sem ela.'); return lerPintura(nome, 0); }); }
  const _o = [0, 0, 0];
  function compor(de, para, cam, i) { /* um ponto: pintura de baixo, tinta, cor e brilho */
    const [C1, T1, B1] = cam; let r = de[i], g = de[i + 1], b = de[i + 2], a = de[i + 3]; const t = T1[i + 3] / 255, c = C1[i + 3] / 255, q = B1[i + 3] / 255;
    if (t) { const [, , l] = AJUSTAR.hsl(r / 255, g / 255, b / 255), [h2, s2, l2] = AJUSTAR.hsl(T1[i] / 255, T1[i + 1] / 255, T1[i + 2] / 255); AJUSTAR.volta(h2, s2, Math.min(1, Math.max(0, l + (l2 - .5) * .55)), _o, 0); r += (_o[0] - r) * t; g += (_o[1] - g) * t; b += (_o[2] - b) * t; }
    if (c) { r += (C1[i] - r) * c; g += (C1[i + 1] - g) * c; b += (C1[i + 2] - b) * c; } if (q) a += (128 + B1[i] * .498 - a) * q; para[i] = r; para[i + 1] = g; para[i + 2] = b; para[i + 3] = a;
  }
  function fazerBase(o, a) { const d = new Uint8ClampedArray(o.data); AJUSTAR.pintar(d, a?.cores); AJUSTAR.tom(d, a?.tom); return d; }
  function comporTudo(de, p) { const s = new Uint8ClampedArray(de.length); s.set(de); const [a, b, c] = p.cam; for (let i = 0; i < de.length; i += 4) if (a[i + 3] || b[i + 3] || c[i + 3]) compor(de, s, p.cam, i); return s; }
  const naTela = d => { imagem = new ImageData(d, orig.width, orig.height); ctx.putImageData(imagem, 0, 0); tx.needsUpdate = true; };
  /* a pintura pronta de um monstro, para o jogo carregar uma imagem só */
  async function assar(nome, a) { const o = await pinturaOriginal(nome), p = a.pintura ? (E.nome === nome || pinturas[nome]?.rev === a.pintura ? pinturas[nome] : await lerPintura(nome, a.pintura)) : vazia(o, 0), c = document.createElement('canvas'); c.width = o.width; c.height = o.height; c.getContext('2d').putImageData(new ImageData(comporTudo(fazerBase(o, a), p), o.width, o.height), 0, 0); const url = c.toDataURL('image/webp', .93); if (!url.startsWith('data:image/webp')) throw new Error('Este navegador não grava em WebP. Abra o editor no Chrome ou no Edge.'); return url; }
  function guardarPintura(nome) { const p = pinturas[nome]; if (!p) return null; const c = document.createElement('canvas'); c.width = p.w; c.height = p.h * 3; const g = c.getContext('2d'); p.cam.forEach((q, i) => g.putImageData(new ImageData(new Uint8ClampedArray(q), p.w, p.h), 0, p.h * i)); return c.toDataURL('image/png'); }

  // ---------- montar o modelo ----------
  function soltarModelo(m, tipo) { if (!m) return; cenaE.remove(m.g); if (tipo === 'monstros') { m.K?.g.dispose(); m.K?.m.dispose(); } else m.g.userData.fim?.(); }
  function nascerMonstro(nome, cru, textura) {
    const antesK = PELES[nome], antesP = PROTO[nome], valida = AJUSTAR.peleValida; delete PELES[nome]; delete PROTO[nome]; AJUSTAR.cru = cru; AJUSTAR.peleValida = null; pele.tinta = textura;
    try { const b = criarMonstro(nome); b.K = PELES[nome]; b.P = PROTO[nome]; b.g.traverse(o => { o.frustumCulled = false; }); return b; } finally { AJUSTAR.cru = false; AJUSTAR.peleValida = valida; pele.tinta = null; delete PELES[nome]; delete PROTO[nome]; if (antesK) { PELES[nome] = antesK; PROTO[nome] = antesP; } }
  }
  function nascerPessoa(nome, cru) { AJUSTAR.cru = cru; try { return { g: GENTE3D.pessoa(nome, { trabalha: true }) }; } finally { AJUSTAR.cru = false; } }
  function refazer() { /* o modelo de novo, com as medidas e as peças de agora */
    if (!E.nome || !E.velho) return; const era = E.novo; if (monstro()) { const m = nascerMonstro(E.nome, false, tx); if (era) { for (const k of ['f', 'v', 'ac', 'ta', 'dur', 'caido']) m[k] = era[k]; } E.novo = m; } else E.novo = nascerPessoa(E.nome, false);
    cenaE.add(E.novo.g); soltarModelo(era, E.tipo); if (!era || !monstro()) acao(E.acao); posar(); marcarPeca();
  }
  let marcado = 0; const refazerLogo = () => { if (!marcado) marcado = requestAnimationFrame(() => { marcado = 0; refazer(); }); };
  function repintar() { if (!monstro()) return refazerLogo(); if (!orig) return; base = fazerBase(orig, ajusteDe()); naTela(comporTudo(base, pinturas[E.nome])); }
  let espera = 0; const repintarLogo = () => { clearTimeout(espera); espera = setTimeout(repintar, monstro() ? 40 : 120); };
  async function abrir(tipo, nome) {
    const vez = ++E.vez, outro = E.tipo !== tipo || E.nome !== nome; if (outro) { E.acao = 'parado'; E.peca = -1; E.porTipo = null; fechar(); E.px = E.py = 0; } if (!nome) return false;
    if (tipo === 'monstros') { const o = await pinturaOriginal(nome), a = dados[tipo]?.[nome]; await pinturaEm(nome, a?.pintura || 0); if (vez !== E.vez) return null;
      if (outro) { E.tipo = tipo; E.nome = nome; orig = o; tela = document.createElement('canvas'); tela.width = o.width; tela.height = o.height; ctx = tela.getContext('2d', { willReadFrequently: true }); tx = texturaDe(tela); const co = document.createElement('canvas'); co.width = o.width; co.height = o.height; co.getContext('2d').putImageData(o, 0, 0); txO = texturaDe(co); mapa = null; E.velho = nascerMonstro(nome, true, txO); cenaE.add(E.velho.g); }
      repintar();
    } else if (outro) { E.tipo = tipo; E.nome = nome; E.velho = nascerPessoa(nome, true); cenaE.add(E.velho.g); }
    refazer(); return true;
  }
  function fechar() { for (const m of [E.novo, E.velho]) soltarModelo(m, E.tipo); tx?.dispose(); txO?.dispose(); mira.visible = false; Object.assign(E, { novo: null, velho: null, tipo: null, nome: null }); tx = txO = orig = null; }
  function acao(nome) { E.acao = nome; for (const m of [E.novo, E.velho]) { if (!m) continue; if (monstro()) { m.limpa?.(); m.v = nome === 'andar' ? 1 : 0; if (!['parado', 'andar'].includes(nome)) m.acao(nome); } else m.g.userData.acao = nome === 'trabalhar' ? 'imagem' : nome; } if (nome !== 'parado' && parou()) modo('girar'); }

  // ---------- pose parada, para pintar e pôr peças com precisão ----------
  const parou = () => monstro() && ['pincel', 'peca'].includes(E.modo);
  function posar() {
    E.parado?.geometry.dispose(); E.parado = null; if (!parou() || !E.novo) return; for (const m of [E.novo, E.velho]) { m.limpa(); m.v = 0; m.anima(0, 0); m.g.updateMatrixWorld(true); }
    const s = malhas(E.novo)[0], n = s.geometry.attributes.position.count, P = new Float32Array(n * 3), v = V3(); s.skeleton.update(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(s.geometry.attributes.position, i); (s.applyBoneTransform || s.boneTransform).call(s, i, v); v.applyMatrix4(s.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', s.geometry.attributes.uv.clone()); g.setIndex(s.geometry.index.clone()); g.computeBoundingSphere(); E.parado = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  }
  function modo(m) { const era = parou(); E.modo = m; mira.visible = false; if (parou()) E.acao = 'parado'; if (era !== parou()) posar(); marcarPeca(); avisa('modoEstudio', m); }

  // ---------- quadros: onde cada modelo aparece ----------
  function quadros() { const w = innerWidth, h = innerHeight, c = Math.round(w * E.corte), dois = E.velho && E.novo; if (dois && E.ver === 'lado') return [[E.velho, 0, 0, c, h, 0, c], [E.novo, c, 0, w - c, h, c, w - c]]; if (dois && E.ver === 'cortina') return [[E.velho, 0, 0, w, h, 0, c], [E.novo, 0, 0, w, h, c, w - c]]; return [[E.ver === 'original' ? E.velho : E.novo, 0, 0, w, h, 0, w]]; }
  function mirar(w, h) { const q = Math.max(1, .82 / (w / h)), d = E.dist * q, y = E.alvoY + E.py; camE.aspect = w / h; const dx = Math.cos(E.giro) * E.px, dz = -Math.sin(E.giro) * E.px; camE.position.set(dx + Math.sin(E.giro) * Math.cos(E.alto) * d, y + Math.sin(E.alto) * d, dz + Math.cos(E.giro) * Math.cos(E.alto) * d); camE.lookAt(dx, y, dz); camE.updateProjectionMatrix(); camE.updateMatrixWorld(); }
  function apontar(x, y) { const q = quadros().find(k => x >= k[5] && x < k[5] + k[6]) || quadros()[0]; mirar(q[3], q[4]); raioE.setFromCamera(new THREE.Vector2((x - q[1]) / q[3] * 2 - 1, 1 - y / q[4] * 2), camE); return q[0]; }
  let foto = null;
  function quadro(dt, t) {
    const m = E.novo; if (m) { const a = monstro() ? E.novo.altura / 2 : .9 * (ajusteDe()?.tam || 1) * (ajusteDe()?.alt || 1); E.alvoY += (a - E.alvoY) * .2; } if (E.rodando && !arrasto) E.giro += dt * .6;
    for (const q of [E.novo, E.velho]) if (q) { if (monstro()) { if (!parou()) { q.anima(dt, t); if (E.acao === 'andar' ? false : E.acao !== 'parado' && !q.ac && !q.caido) { q.limpa(); if (q === E.novo) E.acao = 'parado'; } } } else q.g.userData.anim(dt, t, E.acao === 'andar' ? 1.4 : E.acao === 'correr' ? 4 : 0, E.acao === 'correr' ? 1 : 0); }
    const H = innerHeight; for (const [q, x, , w, h, cx, cw] of quadros()) { if (cw < 2) continue; for (const k of [E.novo, E.velho]) if (k) k.g.visible = k === q; const eu = q === E.novo; const v = mira.visible, a = aroPeca.visible; if (!eu) mira.visible = false; mirar(w, h); Rz.setViewport(x, 0, w, H); Rz.setScissor(cx, 0, cw, H); Rz.setScissorTest(true); Rz.render(cenaE, camE); mira.visible = v; aroPeca.visible = a; }
    Rz.setScissorTest(false); Rz.setViewport(0, 0, innerWidth, H); if (foto) { const f = foto; foto = null; f(telaEl.toDataURL('image/png')); }
  }
  const tirarFoto = () => new Promise(ok => { const a = [mira.visible, aroPeca.visible]; mira.visible = aroPeca.visible = false; foto = u => { [mira.visible, aroPeca.visible] = a; ok(u); }; });

  // ---------- onde o mouse toca ----------
  function tocar(x, y, soCorpo) { /* o ponto na pele, na pose de descanso da escultura original */
    if (apontar(x, y) !== E.novo || !E.parado) return null; const hs = raioE.intersectObject(E.parado, false), K = E.novo.K, h = hs.find(q => !soCorpo || q.faceIndex * 3 < K.f0); if (!h) return null; const { a, b, c } = h.face, g = E.parado.geometry.attributes.position, A = V3().fromBufferAttribute(g, a), B = V3().fromBufferAttribute(g, b), C1 = V3().fromBufferAttribute(g, c), n = V3().crossVectors(B.clone().sub(A), C1.clone().sub(A)).normalize();
    if (h.faceIndex * 3 >= K.f0) return { peca: K.faixas.find(f => h.faceIndex * 3 >= f[1] && h.faceIndex * 3 < f[2])?.[0] ?? -1, ponto: h.point, normal: n };
    const w = THREE.Triangle.getBarycoord(h.point, A, B, C1, V3()), q = K.d.bruto, mistura = (L, k) => V3(...[0, 1, 2].map(e => L[a * 3 + e] * k.x + L[b * 3 + e] * k.y + L[c * 3 + e] * k.z)), pesos = {}; for (const [v, k] of [[a, w.x], [b, w.y], [c, w.z]]) for (let j = 0; j < 4; j++) pesos[q.B[v * 4 + j]] = (pesos[q.B[v * 4 + j]] || 0) + q.W[v * 4 + j] * k;
    return { ponto: h.point, normal: n, p: mistura(q.P, w), n: mistura(q.N, w).normalize(), uv: h.uv, meio: a >= q.meio * 2, osso: q.nm[+Object.keys(pesos).sort((i, j) => pesos[j] - pesos[i])[0]] };
  }
  const corEm = (d, uv) => { const x = Math.floor(clamp(uv.x) * (orig.width - 1)), y = Math.floor(clamp(1 - uv.y) * (orig.height - 1)); let s = [0, 0, 0], n = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const k = (clamp(y + j, 0, orig.height - 1) * orig.width + clamp(x + i, 0, orig.width - 1)) * 4; for (let q = 0; q < 3; q++) s[q] += d[k + q]; n++; } return '#' + s.map(v => Math.round(v / n).toString(16).padStart(2, '0')).join(''); };
  function corDoModelo(x, y) { /* a cor original embaixo do mouse, para trocar por outra */
    const m = apontar(x, y), l = malhas(m), h = raioE.intersectObjects(l, false).find(q => q.uv); if (!h) return null; if (monstro()) { if (h.uv.x > 1.5) return null; return corEm(orig.data, h.uv); }
    const o = malhas(E.velho)[l.indexOf(h.object)]?.material.map.image; if (!o) return null; const d = pontos(o), X = Math.floor(clamp(h.uv.x) * (d.width - 1)), Y = Math.floor(clamp(1 - h.uv.y) * (d.height - 1)), k = (Y * d.width + X) * 4; return '#' + [0, 1, 2].map(i => d.data[k + i].toString(16).padStart(2, '0')).join('');
  }

  // ---------- pincel: pinta por distância no corpo, então não aparece emenda, e os dois lados mudam juntos ----------
  function mapear() { /* para cada ponto da pintura, onde ele fica no corpo */
    if (mapa) return mapa; const q = ESCULT[E.nome].bruto, w = orig.width, h = orig.height, n = w * h, pos = new Float32Array(n * 3), nor = new Int8Array(n * 3), lado = new Uint8Array(n), F = q.F, U = q.U;
    for (let f = 0; f < F.length; f += 3) { const a = F[f], b = F[f + 1], c = F[f + 2]; if (a >= q.meio && a < q.meio * 2) continue; const x0 = U[a * 2] * w - .5, y0 = (1 - U[a * 2 + 1]) * h - .5, x1 = U[b * 2] * w - .5, y1 = (1 - U[b * 2 + 1]) * h - .5, x2 = U[c * 2] * w - .5, y2 = (1 - U[c * 2 + 1]) * h - .5, D = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2); if (!D) continue; const eu = a < q.meio ? 1 : 2;
      for (let y = Math.max(0, Math.floor(Math.min(y0, y1, y2))); y <= Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2))); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x1, x2))); x <= Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2))); x++) { let i = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / D, j = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / D, k = 1 - i - j; const dentro = i >= -.001 && j >= -.001 && k >= -.001, t = y * w + x; if (!dentro && (lado[t] || i < -.6 || j < -.6 || k < -.6)) continue; i = clamp(i); j = clamp(j); k = clamp(k); const s = i + j + k; for (let e = 0; e < 3; e++) { pos[t * 3 + e] = (q.P[a * 3 + e] * i + q.P[b * 3 + e] * j + q.P[c * 3 + e] * k) / s; nor[t * 3 + e] = (q.N[a * 3 + e] * i + q.N[b * 3 + e] * j + q.N[c * 3 + e] * k) / s * 127; } lado[t] = eu; } }
    for (let vez = 0; vez < 3; vez++) { const novos = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const t = y * w + x; if (lado[t]) continue; const v = lado[t - 1] ? t - 1 : lado[t + 1] ? t + 1 : lado[t - w] ? t - w : lado[t + w] ? t + w : -1; if (v >= 0) novos.push(t, v); } for (let i = 0; i < novos.length; i += 2) { const t = novos[i], v = novos[i + 1]; lado[t] = lado[v]; for (let e = 0; e < 3; e++) { pos[t * 3 + e] = pos[v * 3 + e]; nor[t * 3 + e] = nor[v * 3 + e]; } } }
    const cx = new Map(); for (let t = 0; t < n; t++) if (lado[t]) { const k = celula(pos[t * 3], pos[t * 3 + 1], pos[t * 3 + 2]); let l = cx.get(k); if (!l) cx.set(k, l = []); l.push(t); } return mapa = { pos, nor, lado, cx, mascara: new Float32Array(n) };
  }
  const celula = (x, y, z) => ((Math.floor(x / PASSO) + 100) * 200 + Math.floor(y / PASSO) + 100) * 200 + Math.floor(z / PASSO) + 100;
  let traco = null;
  const raioNaPele = () => pincel.raio;
  function toque(h) {
    const M = mapear(), r = raioNaPele(), [px, py, pz] = h.p.toArray(), dureza = 1 - pincel.suave, vistos = new Set(), P = pinturas[E.nome], centros = [[px, h.n.x]]; if (pincel.espelho || !h.meio) centros.push([-px, -h.n.x]); const cor = [1, 3, 5].map(i => parseInt(pincel.cor.slice(i, i + 2), 16));
    for (const [X, NX] of centros) for (let a = Math.floor((X - r) / PASSO); a <= Math.floor((X + r) / PASSO); a++) for (let b = Math.floor((py - r) / PASSO); b <= Math.floor((py + r) / PASSO); b++) for (let c = Math.floor((pz - r) / PASSO); c <= Math.floor((pz + r) / PASSO); c++) for (const t of M.cx.get(((a + 100) * 200 + b + 100) * 200 + c + 100) || []) {
      const d = Math.hypot(M.pos[t * 3] - X, M.pos[t * 3 + 1] - py, M.pos[t * 3 + 2] - pz) / r; if (d >= 1 || M.nor[t * 3] * NX + M.nor[t * 3 + 1] * h.n.y + M.nor[t * 3 + 2] * h.n.z < -25) continue; const f = 1 - smooth(Math.min(.98, dureza), 1, d); if (f > M.mascara[t]) { if (!M.mascara[t]) traco.idx.push(t); M.mascara[t] = f; vistos.add(t); }
    }
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; const W = orig.width, modoP = pincel.modo;
    for (const t of vistos) { const f = M.mascara[t] * pincel.forca, i = t * 4;
      if (modoP === 'borracha') for (let k = 0; k < 3; k++) P.cam[k][i + 3] = traco.antes[k][i + 3] * (1 - f); else { const k = modoP === 'tingir' ? 1 : modoP === 'brilho' || modoP === 'semBrilho' ? 2 : 0, v = modoP === 'brilho' ? [255, 255, 255] : modoP === 'semBrilho' ? [0, 0, 0] : modoP === 'clarear' ? [255, 255, 255] : modoP === 'escurecer' ? [16, 10, 24] : cor, m = modoP === 'clarear' || modoP === 'escurecer' ? f * .35 : f, C1 = P.cam[k], A = traco.antes[k], a0 = A[i + 3] / 255, a1 = m + a0 * (1 - m); if (a1) for (let e = 0; e < 3; e++) C1[i + e] = (v[e] * m + A[i + e] * a0 * (1 - m)) / a1; C1[i + 3] = a1 * 255; }
      compor(base, imagem.data, P.cam, i); const x = t % W, y = (t / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 >= 0) { ctx.putImageData(imagem, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1); tx.needsUpdate = true; }
  }
  function comecarTraco() { const P = pinturas[E.nome]; traco = { idx: [], antes: P.cam.map(c => c.slice()) }; }
  function fimDoTraco() { const T = traco; traco = null; if (!T?.idx.length) return; const P = pinturas[E.nome], n = T.idx.length, idx = Int32Array.from(T.idx), antes = new Uint8Array(n * 12), depois = new Uint8Array(n * 12); for (let i = 0; i < n; i++) { if (mapa) mapa.mascara[idx[i]] = 0; for (let k = 0; k < 3; k++) for (let e = 0; e < 4; e++) { antes[(i * 3 + k) * 4 + e] = T.antes[k][idx[i] * 4 + e]; depois[(i * 3 + k) * 4 + e] = P.cam[k][idx[i] * 4 + e]; } } empilhar(P, { idx, antes, depois }); }
  function empilhar(P, q) { const passos = P.pilha.length ? [P.pilha[0].de, ...P.pilha.map(k => k.para)] : [P.rev]; P.pilha.length = Math.max(0, passos.indexOf(P.rev)); q.de = P.rev; q.para = Math.max(Date.now(), P.rev + 1); P.pilha.push(q); if (P.pilha.length > 80) P.pilha.shift(); P.rev = q.para; avisa('pintou', E.nome, vaziaAgora(P) ? 0 : q.para, q.para); }
  const vaziaAgora = () => false;
  function limparPintura() { const P = pinturas[E.nome]; if (!P) return; const idx = []; for (let t = 0; t < P.w * P.h; t++) if (P.cam.some(c => c[t * 4 + 3])) idx.push(t); if (!idx.length) return; traco = { idx, antes: P.cam.map(c => c.slice()) }; for (const c of P.cam) c.fill(0); fimDoTraco(); repintar(); }
  const temPintura = () => { const P = pinturas[E.nome]; return !!P && P.cam.some(c => { for (let i = 3; i < c.length; i += 4) if (c[i]) return true; return false; }); };

  // ---------- peças ----------
  function marcarPeca() { aroPeca.removeFromParent(); const c = ajusteDe()?.pecas?.[E.peca], m = E.novo; if (!c || E.modo !== 'peca' || !m?.K) return; const osso = m.n[c.osso]; if (!osso) return; const M = lugarDaPeca(c, m.K.molde), p = V3().setFromMatrixPosition(M), q = new THREE.Quaternion().setFromRotationMatrix(M); osso.add(aroPeca); aroPeca.position.copy(p).sub(m.K.abs[c.osso]); aroPeca.quaternion.copy(q); aroPeca.scale.setScalar(.2 * (c.esc || 1) * Math.max(1, c.larg || 1)); aroPeca.visible = true; }
  const r3 = v => Math.round(v * 1000) / 1000, lugar = h => ({ osso: h.osso, p: h.p.toArray().map(r3), n: h.n.toArray().map(r3) });

  // ---------- mouse ----------
  let arrasto = null;
  function baixo(e) {
    const x = e.clientX, y = e.clientY, livre = e.button !== 0 || e.altKey; arrasto = { x, y, ux: x, uy: y, andou: 0, faz: e.button === 1 || e.shiftKey || (e.button === 2 && e.shiftKey) ? 'levar' : 'girar', clica: !livre }; if (livre) return;
    if (E.modo === 'pincel') { const h = tocar(x, y, true); if (h) { if (e.ctrlKey) { avisa('contaGotas', corEm(imagem.data, h.uv)); arrasto = null; return; } arrasto.faz = 'pintar'; comecarTraco(); toque(h); } }
    if (E.modo === 'peca' && !E.porTipo) { const h = tocar(x, y); if (h?.peca >= 0) { E.peca = h.peca; marcarPeca(); avisa('peca', E.peca); arrasto.faz = 'peca'; } }
  }
  function mexe(e) {
    const x = e.clientX, y = e.clientY; if (!arrasto) { if (E.modo === 'pincel' || (E.modo === 'peca' && E.porTipo)) seguirMira(x, y); return; } const a = arrasto, dx = x - a.ux, dy = y - a.uy; a.andou = Math.max(a.andou, Math.hypot(x - a.x, y - a.y));
    if (a.faz === 'pintar') { const n = Math.min(14, Math.max(1, Math.ceil(Math.hypot(dx, dy) / 7))); for (let i = 1; i <= n; i++) { const h = tocar(a.ux + dx * i / n, a.uy + dy * i / n, true); if (h) toque(h); } seguirMira(x, y); }
    else if (a.faz === 'peca') { if (a.andou > 4) { const h = tocar(x, y, true); if (h) { if (!a.guardou) { a.guardou = 1; avisa('antes'); } avisa('moverPeca', E.peca, lugar(h)); refazerLogo(); } } }
    else if (a.faz === 'levar') { const k = 2 * Math.tan(Math.PI / 12) * E.dist / innerHeight; E.px = clamp(E.px - dx * k, -2, 2); E.py = clamp(E.py + dy * k, -2, 2); avisa('camera'); } else { E.giro -= dx * .01; E.alto = clamp(E.alto + dy * .007, -1.2, 1.5); }
    a.ux = x; a.uy = y;
  }
  function solta(e) {
    const a = arrasto; arrasto = null; if (!a) return; if (a.faz === 'pintar') return fimDoTraco(); if (a.faz === 'peca') { if (a.guardou) avisa('mudouEstudio'); return; } if (a.andou > 4 || !a.clica || e.type === 'pointercancel') return;
    if (E.modo === 'peca' && E.porTipo) { const h = tocar(e.clientX, e.clientY, true); if (h) { const chapeu = ['coroa', 'cartola', 'gorro', 'chapeu', 'bruxo'].includes(E.porTipo), unica = chapeu || ['colar', 'oculos', 'mochila', 'crista'].includes(E.porTipo), meio = Math.abs(h.p.x) < (unica ? .22 : .035); if (meio) { h.p.x = 0; h.n.x = 0; if (chapeu) h.n.lerp(V3(0, 1, 0), .75); h.n.normalize(); } avisa('novaPeca', { tipo: E.porTipo, ...lugar(h), esc: 1, par: !meio && !unica }); } return; }
    if (E.modo === 'peca') { E.peca = -1; marcarPeca(); avisa('peca', -1); return; } if (E.modo === 'cor') { const c = corDoModelo(e.clientX, e.clientY); if (c) avisa('cor', c); }
  }
  function seguirMira(x, y) { const h = tocar(x, y, true); mira.visible = !!h; if (!h) return; const s = E.novo.P.escala * (parteDoOsso(h.osso) === 'cabeca' ? E.novo.P.cabeca || 1 : 1); mira.position.copy(h.ponto).addScaledVector(h.normal, .01); mira.quaternion.setFromUnitVectors(V3(0, 0, 1), h.normal); mira.scale.setScalar(E.modo === 'pincel' ? raioNaPele() * s : .07); mira.material.color.set(E.modo === 'pincel' && ['pintar', 'tingir'].includes(pincel.modo) ? pincel.cor : '#ffffff'); }
  function roda(d) { E.dist = clamp(E.dist * Math.exp(clamp(d, -240, 240) * .0012), .8, 16); avisa('camera'); }
  const VISTAS = { frente: [0, .1], lado: [Math.PI / 2, .1], costas: [Math.PI, .1], cima: [0, 1.45], tres: [.55, .22], rosto: [.25, .06] };
  return {
    E, pincel, cena: cenaE, abrir, fechar, acao, modo, quadro, baixo, mexe, solta, roda, repintarLogo, refazerLogo, assar, guardarPintura, limparPintura, temPintura, tirarFoto,
    /* um monstro criado no editor vira uma escultura como as do jogo, com o nome da criação */
    registrar(nome, d) { if (E.nome === nome) { E.vez++; fechar(); } delete originais[nome]; delete pinturas[nome]; ESCULT[nome] = { ...d, nome, bruto: undefined }; }, tem: nome => !!ESCULT[nome],
    /* fotos paradas, de ângulos fixos, para comparar com a imagem de referência */
    async retratos(vistas, lado = 512, fundo = '#dfe6ee') {
      const era = { giro: E.giro, alto: E.alto, dist: E.dist, px: E.px, py: E.py, rodando: E.rodando, ver: E.ver }, bg = cenaE.background, ch = chao.visible, c = document.createElement('canvas'), n = vistas.length, col = n > 3 ? Math.ceil(n / 2) : n; c.width = lado * col; c.height = lado * Math.ceil(n / col); const g = c.getContext('2d'), m = E.novo; if (!m) return null; const cx = new THREE.Box3().setFromObject(m.g), R0 = Math.max(...cx.getSize(V3()).toArray()) * .6, centro = cx.getCenter(V3()), alvo = new THREE.WebGLRenderTarget(lado, lado, { colorSpace: THREE.SRGBColorSpace, samples: 4 }), cam = new THREE.PerspectiveCamera(20, 1, .1, 60);
      cenaE.background = new THREE.Color(fundo); chao.visible = mira.visible = aroPeca.visible = false; if (E.velho) E.velho.g.visible = false; m.g.visible = true; m.limpa(); m.v = 0; m.anima(0, 0); m.g.updateMatrixWorld(true);
      vistas.forEach(([giro, alto, nome, perto], i) => { const a = giro * Math.PI / 180, b = alto * Math.PI / 180, R = perto ? perto.raio : R0, d = R / Math.sin(10 * Math.PI / 180), meio = perto?.osso && m.n[perto.osso] ? m.n[perto.osso].getWorldPosition(V3()).add(V3(0, perto.sobe || 0, 0)) : centro; cam.position.set(meio.x + Math.sin(a) * Math.cos(b) * d, meio.y + Math.sin(b) * d, meio.z + Math.cos(a) * Math.cos(b) * d); cam.lookAt(meio); cam.updateMatrixWorld(); Rz.setScissorTest(false); Rz.setRenderTarget(alvo); Rz.clear(); Rz.render(cenaE, cam); const px = new Uint8Array(lado * lado * 4); Rz.readRenderTargetPixels(alvo, 0, 0, lado, lado, px); const im = g.createImageData(lado, lado); for (let y = 0; y < lado; y++) im.data.set(px.subarray((lado - 1 - y) * lado * 4, (lado - y) * lado * 4), y * lado * 4); for (let k = 3; k < im.data.length; k += 4) im.data[k] = 255; const x = i % col * lado, y = Math.floor(i / col) * lado; g.putImageData(im, x, y); if (!nome) return; g.fillStyle = '#10233d'; g.font = 'bold 20px sans-serif'; g.fillText(nome, x + 12, y + 28); });
      Rz.setRenderTarget(null); alvo.dispose(); cenaE.background = bg; chao.visible = ch; Object.assign(E, era); return c.toDataURL('image/jpeg', .9);
    },
    usar(d) { dados = d; }, ocupado: () => !!arrasto, sair() { mira.visible = false; },
    vista(n) { const v = VISTAS[n]; if (!v) return; E.giro = v[0]; E.alto = v[1]; E.px = E.py = 0; if (n === 'rosto') { E.dist = 2.6; E.py = monstro() ? (E.novo?.altura || 1.6) * .22 : .62; } avisa('camera'); },
    fundo(cor, comChao) { cenaE.background.set(cor); chao.visible = comChao; }, zoom(v) { E.dist = clamp(6 / v, .8, 16); }, zoomAtual: () => 6 / E.dist,
    escolherPeca(i) { E.peca = i; E.porTipo = null; marcarPeca(); }, porPeca(t) { E.porTipo = t; if (t) { E.peca = -1; marcarPeca(); } else mira.visible = false; },
    partes: () => { const l = []; for (const [n] of ESCULT[E.nome]?.ossos || []) { const p = parteDoOsso(n); if (!l.includes(p)) l.push(p); } return l; }, pecas: () => Object.fromEntries(Object.entries(PECAS_EXTRA).map(([k, v]) => [k, [v[0], v[2], v[3]]])),
    async retratoPeca(tipo) { const c = new THREE.Scene(); c.background = null; c.add(new THREE.HemisphereLight('#ffffff', '#c9c3b0', 2.2)); const s = new THREE.DirectionalLight('#fff0d8', 2.4); s.position.set(-2, 3, 4); c.add(s); const G = new THREE.Group(); for (const [g, q, b] of PECAS_EXTRA[tipo][1]()) G.add(new THREE.Mesh(g, b ? new THREE.MeshBasicMaterial({ color: PECAS_EXTRA[tipo][q ? 3 : 2] }) : new THREE.MeshToonMaterial({ color: PECAS_EXTRA[tipo][q ? 3 : 2], gradientMap: degrau, side: THREE.DoubleSide }))); const B = new THREE.Box3().setFromObject(G), m = B.getCenter(V3()), r = B.getSize(V3()).length() / 2; c.add(G); const cam = new THREE.PerspectiveCamera(24, 1, .01, 20), d = r / Math.sin(.21); cam.position.set(m.x + d * .3, m.y + d * .42, m.z + d * .86); cam.lookAt(m); const R = new THREE.WebGLRenderer({ alpha: true, antialias: true }); R.setSize(160, 160, false); R.render(c, cam); const u = R.domElement.toDataURL('image/webp', .9); R.dispose(); R.forceContextLoss(); return u; }
  };
})();
