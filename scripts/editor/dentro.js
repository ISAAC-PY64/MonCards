/* Parte do editor que roda dentro da página do mundo (MonCards2/mundo/), só neste computador. Ela mostra e mexe; quem guarda é o painel. */
const ED = (() => {
  const pai = window.parent, avisa = (nome, ...d) => { try { pai.Painel?.[nome]?.(...d); } catch (e) { console.error(e); } };
  const vista = { x: 0, z: -30, dist: 52 }, CAMADAS = { construcoes: 'Construções', arvores: 'Árvores', plantas: 'Flores e plantas', enfeites: 'Enfeites', pessoas: 'Pessoas', bichos: 'Bichos', placas: 'Placas das paradas' }, camadas = Object.fromEntries(Object.keys(CAMADAS).map(k => [k, { ver: true, trava: false }]));
  let modo = 'mundo', regiao = -1, dados = null, coisas = new Map(), sel = null, grupo = [], pondo = null, ferramenta = 'mover', grade = 0, pincel = { tipo: 'carvalho', raio: 4, quanto: 3 }, soVer = null, antesDeVer = [], guardado = [], mouse = null, montando = Promise.resolve(), antesDe = 0, refazer = false;
  const reg = () => { const k = String(regiao); dados.jornada ||= {}; const r = dados.jornada[k] ||= {}; r.mexidos ||= {}; r.novos ||= []; return r; };
  const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000, volta = a => Math.atan2(Math.sin(a), Math.cos(a));
  AJ.longe = 2.6;
  /* a câmera é a do jogo (mesma inclinação, sem girar), mas anda livre */
  posicionarCamera = () => {
    const a = 36 * Math.PI / 180, y = H(vista.x, vista.z) + 1; cAlvo.set(vista.x, y, vista.z); camera.fov = 36; camera.far = 1200; camera.clearViewOffset(); camera.position.set(vista.x, y + Math.sin(a) * vista.dist, vista.z + Math.cos(a) * vista.dist); camera.lookAt(cAlvo); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); verHeroi.value.set(0, 0, -1000, 0);
  };
  { const clima0 = clima, sol0 = seguirSol; clima = () => { clima0(); cena.fog.near = 260; cena.fog.far = 900; }; seguirSol = () => sol0(cAlvo.x, cAlvo.y, cAlvo.z - 6); }
  falasPasso = () => { }; heroi.visible = false; Object.assign(sol.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60 }); sol.shadow.camera.updateProjectionMatrix();
  /* --- marca da seleção --- */
  const marca = new THREE.Group(), matLinha = new THREE.LineBasicMaterial({ color: '#f2bd45', depthTest: false, transparent: true }), linhas = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), matLinha), matAnel = new THREE.MeshBasicMaterial({ color: '#f2bd45', depthTest: false, transparent: true, opacity: .9, side: THREE.DoubleSide }), anel = new THREE.Mesh(new THREE.RingGeometry(.92, 1, 48).rotateX(-Math.PI / 2), matAnel);
  linhas.renderOrder = anel.renderOrder = 999; linhas.frustumCulled = false; marca.add(linhas, anel); marca.visible = false; cena.add(marca); const aneis = [];
  /* --- as coisas do mundo --- */
  const raio = new THREE.Raycaster(), _inv = new THREE.Matrix4(), _p = V3(), _q = V3();
  const chaoPintado = m => m.transparent && m.polygonOffset;
  function caixaDe(it) { const c = new THREE.Box3(), um = new THREE.Box3(); it.grupo?.updateMatrixWorld(true); it.grupo?.traverse(o => { if (!o.isMesh || chaoPintado(o.material) || o.isInstancedMesh && !o.count) return; if (o.isInstancedMesh) { o.computeBoundingBox(); um.copy(o.boundingBox); } else { o.geometry.computeBoundingBox(); um.copy(o.geometry.boundingBox); } if (o.matrixWorld) um.applyMatrix4(_inv.copy(it.grupo.matrixWorld).invert().multiply(o.matrixWorld)); c.union(um); }); if (c.isEmpty()) c.set(V3(it.x - 1, H(it.x, it.z), it.z - 1), V3(it.x + 1, H(it.x, it.z) + 1, it.z + 1)); return c; }
  const solo = it => it && SOLO.has(it.tipo);
  function daPeca(it) {
    const c = { id: it.id, nome: it.novo ? CATALOGO[it.novo.tipo][0] : it.tipo, tipo: 'peca', it, ox: it.x, oz: it.z, novo: it.novo || null, solo: solo(it) }, a = it.a;
    if (c.solo && it.A) { /* a caixa de uma cerca já mudada é medida no lugar de origem */ assentar(it, { x: it.x, z: it.z }); }
    c.caixa = caixaDe(it); if (c.solo && it.A) { assentar(it, a); it.A0 = it.A.clone(); } c.A = it.A ? it.A.clone() : new THREE.Matrix4(); c.estado = lerEstado(c, a); return c;
  }
  const lerEstado = (c, a) => ({ x: a?.x ?? c.ox, z: a?.z ?? c.oz, giro: a?.giro || 0, esc: a?.esc || 1, fora: !!a?.fora, cor: a?.cor, cores: a?.cores && { ...a.cores } });
  const GRANDES = /^(Casa|Taverna|Moinho|Mina|Celeiro|Ferraria|Montanha|Barraca|Ruína|Tenda|Muro)/, VERDES = /^(Flores|Cogumelos|Plantação|Horta|Jardineira)/;
  const camadaDe = c => c.camada ||= c.tipo === 'arvore' ? 'arvores' : c.tipo === 'gente' ? (c.bicho ? 'bichos' : 'pessoas') : GRANDES.test(c.nome) ? 'construcoes' : VERDES.test(c.nome) ? 'plantas' : 'enfeites';
  const livre = c => camadas[camadaDe(c)].ver && !camadas[camadaDe(c)].trava, flores = c => !!c.novo?.tipo.startsWith('flores');
  function indexar() {
    coisas = new Map(); const chave = (x, z) => x.toFixed(2) + ',' + z.toFixed(2), m = new THREE.Matrix4(), arv = new Map();
    for (const it of AJ.itens) if (!it.gente) coisas.set(it.id, daPeca(it)); else if (!it.preso && it.id && !(it.gente === 'bicho' && it.novo === undefined)) coisas.set(it.novo?.id || it.id, daGente(it));
    for (const tipo in listaArv) for (const t of listaArv[tipo]) { const novo = reg().novos.find(n => n.id === t[6]) || null, o = t[8] || [t[0], t[2], t[3], t[4]], a = novo || reg().mexidos[t[6]]; const c = { id: t[6], nome: ARVORES[tipo], tipo: 'arvore', especie: tipo, ox: novo ? novo.x : o[0], oz: novo ? novo.z : o[1], s0: novo ? 1 : o[2], g0: novo ? 0 : o[3], novo, lugar: [], cor: t[5] }; c.estado = lerEstado(c, a && (novo || Math.hypot(a.de[0] - o[0], a.de[1] - o[1]) < 1.5) ? a : null); coisas.set(c.id, c); const k = chave(t[0], t[2]); (arv.get(k) || arv.set(k, []).get(k)).push(c); }
    for (const q of copas) for (let i = 0; i < q.count; i++) { q.getMatrixAt(i, m); for (const c of arv.get(chave(m.elements[12], m.elements[14])) || []) if (!c.lugar.some(l => l[0] === q)) { c.lugar.push([q, i]); break; } }
    for (const c of coisas.values()) if (c.tipo === 'arvore' && c.estado.fora) mover(c, c.estado);
  }
  function daGente(it) { const n = it.novo, c = { id: n?.id || it.id, tipo: 'gente', it, bicho: it.gente === 'bicho', pessoa: it.nome, nome: it.gente === 'bicho' ? BICHOS_NOVOS[n?.tipo] || 'Bicho ou enfeite' : it.nome, ox: n ? it.g.position.x : it.x, oz: n ? it.g.position.z : it.z, novo: n || null, voltou: !!it.a?.volta }, a = n || it.a; c.estado = n ? { x: n.x, z: n.z, giro: n.giro || 0, esc: n.esc || 1, fora: false } : lerEstado(c, a); c.g0 = it.g.rotation.y - c.estado.giro; c.e0 = it.a?.fora && it.gente === 'bicho' ? 1.3 : it.g.scale.x / c.estado.esc; if (it.n) { c.g0 = (it.n.ry ?? it.n.ry0) - c.estado.giro; c.rota = it.n.rota; const [u, d] = naEstrada(c.estado.x, c.estado.z); c.ud = [u, d]; } return c; }
  /* põe a coisa num estado { x, z, giro, esc, fora }. "solta": fim do arrasto, quando o que é pesado se ajeita */
  function mover(c, e, solta = true) {
    const tinta = JSON.stringify([e.cor, e.cores]); if ((c.tinta ||= '[null,null]') !== tinta) { c.tinta = tinta; if (c.tipo === 'peca') AJ.recolorir(c.it, e.cores || {}); else if (c.tipo === 'arvore') for (const [q, i] of c.lugar) if (q.instanceColor) { q.setColorAt(i, _c.set(e.cor || c.cor)); q.instanceColor.needsUpdate = true; } }
    c.estado = { ...e };
    if (c.tipo === 'peca') {
      const A = AJ.matriz({ x: c.ox, z: c.oz }, e), it = c.it; if (!it.grupo) return; it.grupo.visible = !e.fora;
      if (c.solo && solta) assentar(it, e); else if (c.solo) { const m = A.clone(); if (it.A0) m.multiply(_inv.copy(it.A0).invert()); it.grupo.matrix.copy(m); it.grupo.matrixWorldNeedsUpdate = true; } else { it.grupo.matrix.copy(A); it.grupo.matrixWorldNeedsUpdate = true; }
      if (solta) { if (c.solo) it.A0 = A.clone(); if (it.extras.length) { const D = A.clone().multiply(_inv.copy(c.A).invert()); for (const o of it.extras) { if (o.length === 2 && !o[0]?.isVector3) { refazer = true; break; } const p = o.isVector3 ? o : o[0]; if (p?.isVector3) { const v = mundo.children.find(q => q.isSprite && !o.isVector3 && q.position.distanceTo(p) < .01); levar(o, D); v?.position.copy(p); } } } c.A = A; }
      it.grupo.updateMatrixWorld(true);
    } else if (c.tipo === 'arvore') {
      _o.position.set(e.x, H(e.x, e.z) - .08, e.z); _o.rotation.set(0, c.g0 + e.giro, 0); _o.scale.setScalar(e.fora ? 1e-4 : c.s0 * e.esc); _o.updateMatrix(); for (const [q, i] of c.lugar) { q.setMatrixAt(i, _o.matrix); q.instanceMatrix.needsUpdate = true; if (solta) { q.computeBoundingSphere(); q.frustumCulled = false; const l = longes.find(k => k.o === q); if (l) l.s = q.boundingSphere; } }
    } else {
      const { g, n } = c.it, [u, d] = naEstrada(e.x, e.z); g.position.set(e.x, H(e.x, e.z) + .04, e.z); g.rotation.y = c.g0 + e.giro; g.scale.setScalar(e.fora && c.bicho ? 0 : c.e0 * e.esc);
      if (n) { n.fora = e.fora; n.ry = n.ry0 = g.rotation.y; n.u = u; n.d = d; if (c.rota) { const [u0, d0] = c.ud; n.rota = c.rota.map(([a, b]) => [a + u - u0, b + d - d0]); } } else { const b = povo.find(q => q.g === g); if (b) { b.casa = null; b.u = u; b.d = d; } }
    }
  }
  /* --- guardar o estado nos dados --- */
  const igual = (c, e) => !e.fora && Math.hypot(e.x - c.ox, e.z - c.oz) < .02 && Math.abs(volta(e.giro)) < .005 && Math.abs(e.esc - 1) < .005 && !e.cor && !e.cores;
  const tintas = (alvo, e) => { for (const k of ['cor', 'cores']) if (e[k] && (k === 'cor' || Object.keys(e[k]).length)) alvo[k] = e[k]; else delete alvo[k]; };
  function gravar(c, por) {
    const e = c.estado, R = reg(); if (c.novo) { Object.assign(c.novo, { x: r2(e.x), z: r2(e.z), giro: r3(volta(e.giro)), esc: r2(e.esc) }); tintas(c.novo, e); return; }
    if (igual(c, e) && !c.voltou) { delete R.mexidos[c.id]; return; } const a = { de: [r2(c.ox), r2(c.oz)] }; if (e.fora) a.fora = 1; else Object.assign(a, { x: r2(e.x), z: r2(e.z), giro: r3(volta(e.giro)), esc: r2(e.esc) }); if (!e.fora) tintas(a, e); if (c.voltou) a.volta = 1; if (por) a.por = por; R.mexidos[c.id] = a;
  }
  /* árvore embaixo do que foi posto ou levado sai sozinha, e volta se a peça sair dali */
  const _b = V3();
  function dentroDe(c, x, z, m) { if (c.tipo !== 'peca' || c.estado.fora) return false; _b.set(x, 0, z).applyMatrix4(_inv.copy(AJ.matriz({ x: c.ox, z: c.oz }, c.estado)).invert()); const k = m / c.estado.esc; return _b.x > c.caixa.min.x - k && _b.x < c.caixa.max.x + k && _b.z > c.caixa.min.z - k && _b.z < c.caixa.max.z + k; }
  function arrumarArvores(c) {
    const R = reg(), pequena = c.tipo !== 'peca' || c.novo?.tipo.startsWith('flores'); for (const t of coisas.values()) { if (t.tipo !== 'arvore' || t.novo) continue; const por = R.mexidos[t.id]?.por; if (por === c.id && (pequena || !dentroDe(c, t.estado.x, t.estado.z, 1.1))) { mover(t, { x: t.ox, z: t.oz, giro: 0, esc: 1, fora: false }); gravar(t); } else if (!pequena && !t.estado.fora && (c.novo || !igual(c, c.estado)) && dentroDe(c, t.estado.x, t.estado.z, t.especie === 'arbusto' ? .4 : 1.1)) { mover(t, { ...t.estado, fora: true }); gravar(t, c.id); } }
  }
  /* o que convém avisar sobre o lugar */
  function aviso(c) {
    const { x, z, fora } = c.estado, u = -z; if (fora || c.novo?.tipo.startsWith('flores')) return ''; if (u < RG.de + 4 || u > RG.ate - 4) return 'Está fora desta região: não vai aparecer no jogo.';
    const meia = c.tipo === 'peca' ? Math.min(c.caixa.max.x - c.caixa.min.x, c.caixa.max.z - c.caixa.min.z) * .42 * c.estado.esc : c.tipo === 'arvore' ? 1 : .5; const mudou = c.novo || !igual(c, c.estado); if (!mudou) return '';
    for (const e of ETAPAS) if (regiaoDe(e.id) === regiao) { const P = lado(e.u, 0, e.r), q = Math.hypot(P.x - x, P.z - z); if (temLuta(e.id) && q < 6.4 + meia) return 'Está dentro de uma arena de luta: vai atrapalhar a luta.'; } if (perto(x, u) < 2.6 + meia) return 'Está em cima do caminho: o herói vai atravessar isto.'; if (naAgua(x, z, -.5) && c.tipo !== 'gente') return 'Está na água.'; if (c.tipo === 'arvore' && tapaAgora(c)) return 'Aqui a árvore fica entre a câmera e o caminho, e tapa o herói.'; return '';
  }
  const tapaAgora = c => tapaEstrada(c.especie, [c.estado.x, 0, c.estado.z, c.s0 * c.estado.esc]);
  function descrever(c) { return c && { id: c.id, nome: c.nome, tipo: c.tipo, pessoa: c.pessoa, novo: !!c.novo, dados: c.novo ? { ...c.novo } : null, estado: { ...c.estado }, original: !c.novo && igual(c, c.estado), voltou: !!c.voltou, aviso: aviso(c), diz: c.it?.n?.diz || '', camada: camadaDe(c), quantos: grupo.length, papeis: papeisDe(c) }; }
  const papeisDe = c => c.tipo === 'arvore' ? { folhas: c.cor } : flores(c) ? { flores: '#ff9ec0' } : c.tipo === 'peca' ? AJ.papeis(c.it) : {};
  /* argolas de quem está escolhido junto */
  function argolas() { const l = modo === 'mundo' && grupo.length > 1 ? grupo.filter(c => !c.estado.fora) : []; while (aneis.length < l.length) { const a = new THREE.Mesh(anel.geometry, new THREE.MeshBasicMaterial({ color: '#7fd4ff', depthTest: false, transparent: true, side: THREE.DoubleSide })); a.renderOrder = 998; cena.add(a); aneis.push(a); } aneis.forEach((a, i) => { const c = l[i]; a.visible = !!c; if (!c) return; const e = c.estado; a.position.set(e.x, H(e.x, e.z) + .15, e.z); a.scale.setScalar(tamanhoDe(c)); }); }
  const tamanhoDe = c => { if (c.tipo === 'peca') { const s = c.caixa.getSize(_p); return Math.max(1, Math.hypot(s.x, s.z) / 2 * c.estado.esc); } return c.tipo === 'arvore' ? 1.7 * c.s0 * c.estado.esc : 1.1 * c.estado.esc; };
  function marcar() {
    argolas();
    marca.visible = !!sel && modo === 'mundo' && !(sel.estado.fora); if (!marca.visible) return; const c = sel, e = c.estado, cor = aviso(c) ? '#ff5a4a' : '#f2bd45'; matLinha.color.set(cor); matAnel.color.set(cor); let r = 1;
    linhas.visible = true; linhas.matrixAutoUpdate = false; if (c.tipo === 'peca') { const s = c.caixa.getSize(_p), m = c.caixa.getCenter(_q); linhas.matrix.copy(AJ.matriz({ x: c.ox, z: c.oz }, e)).multiply(new THREE.Matrix4().makeTranslation(m.x, m.y, m.z).scale(V3(s.x, s.y, s.z))); r = Math.max(1, Math.hypot(s.x, s.z) / 2 * e.esc); } else { linhas.visible = false; r = c.tipo === 'arvore' ? 1.7 * c.s0 * e.esc : 1.1 * e.esc; } linhas.matrixWorldNeedsUpdate = true;
    const q = c.tipo === 'gente' ? c.it.g.position : e; anel.position.set(q.x, H(q.x, q.z) + .15, q.z); anel.scale.setScalar(r);
  }
  /* --- o que está embaixo do mouse --- */
  const aponta = (x, y) => raio.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
  function chaoEmbaixo(x, y) { aponta(x, y); const o = raio.ray.origin, d = raio.ray.direction; let t = 0; for (let i = 0; i < 900; i++) { _p.copy(o).addScaledVector(d, t); const h = _p.y - H(_p.x, _p.z); if (h < .03) break; t += Math.max(.05, h * .45); if (t > 900) return null; } return { x: _p.x, z: _p.z }; }
  function pegar(x, y) {
    aponta(x, y); let melhor = null, md = 1e9; const cx = new THREE.Box3(), alvo = V3(), R0 = raio.ray.clone(), loc = new THREE.Ray();
    for (const c of coisas.values()) {
      const e = c.estado; if (e.fora || !livre(c)) continue; if (c.tipo === 'peca') { if (!c.it.grupo) continue; loc.copy(R0).applyMatrix4(_inv.copy(AJ.matriz({ x: c.ox, z: c.oz }, e)).invert()); if (!loc.intersectBox(c.caixa, alvo)) continue; for (const h of raio.intersectObject(c.it.grupo, true)) if (!chaoPintado(h.object.material) && h.distance < md) { md = h.distance; melhor = c; break; } continue; }
      if (c.tipo === 'arvore') { const b = ESP[c.especie].g.boundingBox || (ESP[c.especie].g.computeBoundingBox(), ESP[c.especie].g.boundingBox), s = c.s0 * e.esc, y0 = H(e.x, e.z), w = b.max.x * s * .78; cx.set(V3(e.x - w, y0 + Math.max(0, b.min.y * s), e.z - w), V3(e.x + w, y0 + b.max.y * s * .95, e.z + w)); let p = R0.intersectBox(cx, alvo); if (!p) { cx.set(V3(e.x - .5, y0, e.z - .5), V3(e.x + .5, y0 + b.max.y * s * .5, e.z + .5)); p = R0.intersectBox(cx, alvo); } if (p) { const d = p.distanceTo(R0.origin) + w * .5; if (d < md) { md = d; melhor = c; } } continue; }
      const g = c.it.g; if (!g.visible) continue; const l = (c.bicho ? .8 : .6) * e.esc, al = (c.bicho ? 1.6 : 2.9) * e.esc; cx.set(V3(g.position.x - l, g.position.y - .2, g.position.z - l), V3(g.position.x + l, g.position.y + al, g.position.z + l)); const p = R0.intersectBox(cx, alvo); if (p) { const d = p.distanceTo(R0.origin) - .5; if (d < md) { md = d; melhor = c; } }
    }
    return melhor;
  }
  function escolher(c, junto) { /* "junto": Shift soma ou tira do conjunto */
    if (junto && c) { if (grupo.includes(c)) { grupo = grupo.filter(q => q !== c); c = grupo.at(-1) || null; } else grupo = [...grupo, c]; } else if (!junto) grupo = c ? [c] : []; else c = sel; sel = c; marcar(); avisa('escolheu', descrever(c)); }
  function escolherVarios(l) { grupo = l.filter(c => !c.estado.fora); sel = grupo.at(-1) || null; marcar(); avisa('escolheu', descrever(sel)); }
  const naGrade = v => (grade ? Math.round(v / grade) * grade : v);
  /* o conjunto inteiro anda, gira ou cresce em volta do próprio meio */
  function mudarGrupo({ dx = 0, dz = 0, gira = 0, cresce = 1 }, de, solta) { const l = grupo.map(c => [c, de?.get(c) || c.estado]), mx = l.reduce((n, [, e]) => n + e.x, 0) / l.length, mz = l.reduce((n, [, e]) => n + e.z, 0) / l.length, co = Math.cos(gira), se = Math.sin(gira); for (const [c, e] of l) { const x = (e.x - mx) * cresce, z = (e.z - mz) * cresce; mover(c, { ...e, x: mx + x * co + z * se + dx, z: mz - x * se + z * co + dz, giro: e.giro + gira, esc: clamp(e.esc * cresce, .3, 3) }, solta); } }
  function mudouGrupo() { for (const c of grupo) { gravar(c); arrumarArvores(c); } marcar(); avisa('mudou', descrever(sel)); if (refazer) { refazer = false; montar(regiao, sel?.id); } }
  /* toda mudança: guarda como estava, para o desfazer, e avisa o painel */
  function mudou(c) { gravar(c); arrumarArvores(c); marcar(); avisa('mudou', descrever(sel)); if (refazer) { refazer = false; montar(regiao, sel?.id); } }
  /* --- mouse e teclado --- */
  let arrasto = null; const ponteiros = new Map();
  telaEl.style.touchAction = 'none'; telaEl.addEventListener('contextmenu', e => e.preventDefault());
  telaEl.addEventListener('click', e => e.stopImmediatePropagation(), true);
  telaEl.addEventListener('pointerdown', e => {
    window.focus(); telaEl.setPointerCapture(e.pointerId); ponteiros.set(e.pointerId, [e.clientX, e.clientY]); if (modo !== 'mundo') return EST.baixo(e); if (ocupado || regiaoPronta < 0) return;
    const usa = e.button === 0 && !pondo && !soVer ? ferramenta : 'mao', c = usa === 'mover' ? pegar(e.clientX, e.clientY) : null, P = chaoEmbaixo(e.clientX, e.clientY); arrasto = { x: e.clientX, y: e.clientY, andou: 0, c, usa, leva: c && !e.shiftKey && grupo.includes(c), P, de: c && { ...c.estado }, todos: new Map(grupo.map(q => [q, { ...q.estado }])), vista: { ...vista }, junto: e.shiftKey, area: usa === 'area' || (usa === 'mover' && e.shiftKey && !c) };
    if (['plantar', 'limpar'].includes(usa) && P) { avisa('antes'); arrasto.pinta = 1; pincelar(P); }
  });
  telaEl.addEventListener('pointermove', e => {
    mouse = [e.clientX, e.clientY]; if (modo !== 'mundo') return EST.mexe(e); const usaPincel = ['plantar', 'limpar'].includes(ferramenta) && !pondo && !soVer; if (usaPincel && !(arrasto && !arrasto.pinta)) { const P = chaoEmbaixo(e.clientX, e.clientY); if (P) { marca.visible = true; linhas.visible = false; matAnel.color.set(ferramenta === 'plantar' ? '#7fe08f' : '#ff7a6a'); anel.position.set(P.x, H(P.x, P.z) + .15, P.z); anel.scale.setScalar(pincel.raio); if (arrasto) pincelar(P); } return; }
    if (!arrasto) { if (pondo) { const P = chaoEmbaixo(e.clientX, e.clientY); if (P) { marca.visible = true; linhas.visible = false; matAnel.color.set('#7fe08f'); anel.position.set(P.x, H(P.x, P.z) + .15, P.z); anel.scale.setScalar(1.6); } } return; }
    const dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y; arrasto.andou = Math.max(arrasto.andou, Math.hypot(dx, dy));
    if (arrasto.andou < 5) return; if (arrasto.area) { Object.assign(caixaEl.style, { display: 'block', left: Math.min(e.clientX, arrasto.x) + 'px', top: Math.min(e.clientY, arrasto.y) + 'px', width: Math.abs(dx) + 'px', height: Math.abs(dy) + 'px' }); return; }
    if (arrasto.leva) { const P = chaoEmbaixo(e.clientX, e.clientY); if (P && arrasto.P) { const d = arrasto.de, dx1 = naGrade(d.x + P.x - arrasto.P.x) - d.x, dz1 = naGrade(d.z + P.z - arrasto.P.z) - d.z; if (grupo.length > 1) mudarGrupo({ dx: dx1, dz: dz1 }, arrasto.todos, false); else mover(sel, { ...d, x: d.x + dx1, z: d.z + dz1 }, false); marcar(); } return; }
    const k = 2 * Math.tan(18 * Math.PI / 180) * vista.dist / innerHeight; vista.x = clamp(arrasto.vista.x - dx * k, -170, 170); vista.z = arrasto.vista.z - dy * k * 1.65; limites();
  });
  const caixaEl = document.createElement('div'); caixaEl.style.cssText = 'position:fixed;display:none;z-index:9;border:1.5px solid #7fd4ff;background:#7fd4ff22;pointer-events:none'; document.body.append(caixaEl);
  const soltar = e => {
    ponteiros.delete(e.pointerId); if (modo !== 'mundo') return EST.solta(e); const a = arrasto; arrasto = null; caixaEl.style.display = 'none'; if (!a) return; if (a.pinta) { avisa('mudou', descrever(sel)); return; }
    if (a.andou >= 5) { if (a.area) { const x0 = Math.min(a.x, e.clientX), x1 = Math.max(a.x, e.clientX), y0 = Math.min(a.y, e.clientY), y1 = Math.max(a.y, e.clientY); escolherVarios([...(a.junto && ferramenta === 'area' ? grupo : []), ...[...coisas.values()].filter(c => { if (c.estado.fora || !livre(c)) return false; _p.set(c.estado.x, H(c.estado.x, c.estado.z) + .6, c.estado.z).project(camera); const x = (_p.x + 1) / 2 * innerWidth, y = (1 - _p.y) / 2 * innerHeight; return _p.z < 1 && x > x0 && x < x1 && y > y0 && y < y1; })]); return; }
      if (a.leva) { avisa('antes'); if (grupo.length > 1) { for (const c of grupo) mover(c, c.estado); mudouGrupo(); } else { mover(sel, sel.estado); mudou(sel); } } return; } if (e.button !== 0 || soVer) return;
    if (pondo) { const P = chaoEmbaixo(e.clientX, e.clientY); if (P) por(P, e.shiftKey); return; } if (a.usa === 'mover' || a.usa === 'area') escolher(a.usa === 'area' ? pegar(e.clientX, e.clientY) : a.c, a.junto);
  };
  /* pincéis do mundo: plantar e limpar */
  let ultimo = null;
  function pincelar(P) {
    if (ultimo && arrasto.andou > 0 && Math.hypot(P.x - ultimo.x, P.z - ultimo.z) < pincel.raio * .7) return; ultimo = P; const R = pincel.raio;
    if (ferramenta === 'limpar') { for (const c of [...coisas.values()]) if ((c.tipo === 'arvore' || camadaDe(c) === 'plantas') && !c.estado.fora && livre(c) && Math.hypot(c.estado.x - P.x, c.estado.z - P.z) < R) tirar(c); return; }
    const folga = pincel.tipo.startsWith('flores') || pincel.tipo === 'cogumelos' ? 1.6 : pincel.tipo === 'arbusto' ? 1.1 : 2.6; for (let i = 0; i < pincel.quanto; i++) { if (reg().novos.length >= 600) return avisa('erro', 'Chegou a 600 itens novos nesta região. Mais do que isso deixa o jogo lento no celular.'); const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * R, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r; if (perto(x, -z) < 4 || naAgua(x, z, -.5) || [...coisas.values()].some(c => !c.estado.fora && (c.tipo === 'peca' && !flores(c) ? dentroDe(c, x, z, .8) : Math.hypot(c.estado.x - x, c.estado.z - z) < folga))) continue; acrescentar({ tipo: pincel.tipo, esc: r2(.8 + Math.random() * .5), giro: r3(Math.random() * 6.28), ...(pincel.cor ? { cor: pincel.cor } : {}) }, x, z); }
  }
  function tirar(c) { if (c.novo) { const R = reg(); R.novos.splice(R.novos.findIndex(n => n.id === c.id), 1); mover(c, { ...c.estado, fora: true }); arrumarArvores(c); apagarDoMundo(c); } else { mover(c, { x: c.ox, z: c.oz, giro: 0, esc: 1, fora: true }); gravar(c); arrumarArvores(c); } }
  telaEl.addEventListener('pointerup', soltar); telaEl.addEventListener('pointercancel', () => { if (modo !== 'mundo') return EST.solta({ type: 'pointercancel' }); if (arrasto?.leva) for (const [c, e] of arrasto.todos) mover(c, e); arrasto = null; caixaEl.style.display = 'none'; });
  telaEl.addEventListener('wheel', e => { e.preventDefault(); const k = Math.exp(clamp(e.deltaY, -240, 240) * .0012); if (modo === 'mundo') vista.dist = clamp(vista.dist * k, 14, 170); else EST.roda(e.deltaY); }, { passive: false });
  function limites() { if (regiao < 0) return; const R = REGIOES[regiao]; vista.z = clamp(vista.z, -R.ate + 20, -R.de - 40 < -R.ate + 20 ? 0 : Math.min(10, -R.de)); }
  addEventListener('keyup', e => avisa('teclaSolta', e.key)); addEventListener('keydown', e => avisa('tecla', { key: e.key, ctrlKey: e.ctrlKey || e.metaKey, shiftKey: e.shiftKey, repeat: e.repeat, preventDefault: () => e.preventDefault() }));
  /* --- pôr coisa nova --- */
  const numeroNovo = () => { let i = 1; while (reg().novos.some(n => n.id === 'novo:' + i)) i++; return 'novo:' + i; };
  function nascerNovo(n) {
    if (CATALOGO[n.tipo]) { AJ.ativo = true; let it; try { AJ.dentro = null; it = AJ.criar(n); } finally { AJ.ativo = false; } AJ.fecharPeca(it); it.grupo.traverse(o => { if (o.isMesh && !o.isInstancedMesh) o.geometry.computeBoundingSphere(); }); const c = daPeca(it); coisas.set(n.id, c); return c; }
    if (ESP[n.tipo]) { const l = [], cor = ESP[n.tipo].c[n.s % ESP[n.tipo].c.length]; for (const [geo, mat] of [[ESP[n.tipo].g, ESP[n.tipo].m], [ESP[n.tipo].t, M.tronco]]) { const q = new THREE.InstancedMesh(geo, mat, 1); if (mat !== M.tronco) q.setColorAt(0, _c.set(cor)); q.castShadow = true; q.frustumCulled = false; q.userData.novo = n.id; mundo.add(q); l.push([q, 0]); } const c = { id: n.id, nome: ARVORES[n.tipo], tipo: 'arvore', especie: n.tipo, ox: n.x, oz: n.z, s0: 1, g0: 0, novo: n, lugar: l, cor, estado: lerEstado({ ox: n.x, oz: n.z }, n) }; coisas.set(n.id, c); mover(c, c.estado); return c; }
    const antes = AJ.itens.length; AJ.criarPessoa(n); const it = AJ.itens.slice(antes).find(q => q.novo === n); if (!it) return null; const c = daGente(it); coisas.set(n.id, c); return c;
  }
  function acrescentar(o, x, z) { const n = { id: numeroNovo(), giro: 0, esc: 1, s: 1 + Math.floor(Math.random() * 1e6), ...o, x: r2(x), z: r2(z) }; if (CATALOGO[n.tipo]) Object.assign(n, { ox: n.x, oz: n.z }); reg().novos.push(n); const c = nascerNovo(n); if (c) arrumarArvores(c); return c; }
  function por(P, outra) { /* Shift: continua com o mesmo item na mão */
    avisa('antes'); const x = naGrade(P.x), z = naGrade(P.z), c = acrescentar({ ...pondo, ...(pondo.tipo === 'pessoa' ? { giro: r3(Math.atan2(rx(-z) - x, .001)) } : {}) }, x, z); if (!outra) { pondo = null; avisa('pos'); } if (!c) return; escolher(c); avisa('mudou', descrever(c));
  }
  /* como refazer isto em outro lugar (copiar, colar e duplicar) */
  function receita(c) { const e = c.estado, tipo = c.novo?.tipo || (c.tipo === 'arvore' ? c.especie : c.pessoa && !c.bicho ? 'pessoa' : Object.keys(CATALOGO).find(k => CATALOGO[k][0] === c.nome)); if (!tipo) return null; const n = { tipo, giro: r3(!c.novo && c.tipo === 'gente' ? c.g0 + e.giro : e.giro), esc: r2(c.tipo === 'arvore' ? c.s0 * e.esc : e.esc), x: e.x, z: e.z }; if (c.novo) n.s = c.novo.s; if (tipo === 'pessoa') Object.assign(n, { nome: c.pessoa, diz: c.novo?.diz }); if (e.cor || c.tipo === 'arvore') n.cor = e.cor || c.cor; if (e.cores) n.cores = { ...e.cores }; return n; }
  function porReceitas(l, x, z) { if (!l.length) return avisa('erro', 'Isto não dá para copiar. Escolha um item da lista “Acrescentar”.'); avisa('antes'); const mx = l.reduce((n, q) => n + q.x, 0) / l.length, mz = l.reduce((n, q) => n + q.z, 0) / l.length; escolherVarios(l.map(q => acrescentar(q, x + q.x - mx, z + q.z - mz)).filter(Boolean)); avisa('mudou', descrever(sel)); }
  function apagarDoMundo(c) { coisas.delete(c.id); grupo = grupo.filter(q => q !== c); if (sel === c) { sel = null; marcar(); } if (c.tipo === 'peca') { mundo.remove(c.it.grupo); AJ.itens.splice(AJ.itens.indexOf(c.it), 1); } else if (c.tipo === 'arvore') { for (const [q, i] of c.lugar) if (q.userData.novo) mundo.remove(q); else { _o.scale.setScalar(1e-4); _o.updateMatrix(); q.setMatrixAt(i, _o.matrix); q.instanceMatrix.needsUpdate = true; } } else { mundo.remove(c.it.g); const i = povo.findIndex(q => q.g === c.it.g); if (i >= 0) povo.splice(i, 1); AJ.itens.splice(AJ.itens.indexOf(c.it), 1); } }
  /* --- abrir uma região e comparar o que está na tela com os dados (desfazer e refazer) --- */
  const roupas = () => JSON.stringify([dados.pessoas, dados.monstros]); let aparencia = ''; // cores mudadas no estúdio: o mundo é montado de novo com elas
  function montar(k, voltarA) {
    return montando = montando.then(async () => {
      const outra = k !== regiao; regiao = k; aparencia = roupas(); reg(); AJ.dados = dados.jornada; avisa('carregando', true); sel = null; grupo = []; marca.visible = false; coisas = new Map(); regiaoPronta = regiaoPronta < 0 ? -1 : 99; ocupado = true; estado.rota = [];
      try { if (regiaoPronta === 99) { descarta(mundo); regiaoPronta = -1; } await montarRegiao(k); jogo.atual = REGIOES[k].ids[0]; if (outra) { const e = E(REGIOES[k].ids[0]), P = lado(e.u + 6, 0, e.r); Object.assign(vista, { x: P.x, z: P.z, dist: 52 }); } indexar(); } finally { ocupado = false; veuEl.classList.add('pronto'); } if (voltarA && coisas.has(voltarA)) { sel = coisas.get(voltarA); grupo = [sel]; } limites(); marcar(); avisa('carregando', false); avisa('escolheu', descrever(sel)); avisa('regiao', { k, emCasa: AJ.emCasa.map(p => ({ id: p.id, nome: p.nome })) });
    }).catch(erro => { console.error(erro); ocupado = false; avisa('carregando', false); avisa('erro', 'Não consegui montar esta região: ' + erro.message); });
  }
  function sincronizar(novos) {
    if (ocupado) return montando.then(() => sincronizar(novos));
    dados = novos; window.AJUSTES = dados; AJ.dados = dados.jornada ||= {}; if (regiao < 0) return; const R = reg(), pessoas = Object.keys(R.mexidos).filter(id => R.mexidos[id].volta).sort().join(), tinha = [...coisas.values()].filter(c => c.voltou).map(c => c.id).sort().join(); AJ.reg = R;
    if (pessoas !== tinha) return montar(regiao);
    for (const c of [...coisas.values()]) { if (c.novo) { const n = R.novos.find(q => q.id === c.id); if (!n || n.tipo !== c.novo.tipo || n.nome !== c.novo.nome || n.s !== c.novo.s || n.diz !== c.novo.diz || (flores(c) && n.cor !== c.estado.cor)) apagarDoMundo(c); else { if (c.it) c.it.novo = n; c.novo = n; const e = lerEstado(c, n); if (JSON.stringify(e) !== JSON.stringify(c.estado)) mover(c, e); } } else { const e = lerEstado(c, R.mexidos[c.id]); if (['x', 'z', 'giro', 'esc'].some(k => Math.abs(e[k] - c.estado[k]) > .004) || e.fora !== c.estado.fora || JSON.stringify([e.cor, e.cores]) !== JSON.stringify([c.estado.cor, c.estado.cores])) mover(c, e); } }
    for (const n of R.novos) if (!coisas.has(n.id)) nascerNovo(n); grupo = grupo.map(c => coisas.get(c.id)).filter(Boolean); sel = sel && coisas.get(sel.id) || null; if (sel && !grupo.includes(sel)) grupo = [sel]; marcar(); avisa('escolheu', descrever(sel)); if (refazer) { refazer = false; return montar(regiao, sel?.id); }
  }
  const marcasEl = document.getElementById('marcas');
  function laco(ms) { marcasEl.hidden = modo !== 'mundo' || !camadas.placas.ver; requestAnimationFrame(laco); if (document.hidden || ms - antesDe < 30) return; const dt = Math.min(.05, (ms - antesDe) / 1000); antesDe = ms; if (modo !== 'mundo') { EST.quadro(dt, ms / 1000); return; } if (ocupado || regiaoPronta < 0) return; estado.u = -vista.z; estado.d = 700; estado.v = 0; estado.rota = []; passo(dt); if (sel?.tipo === 'gente' && !arrasto?.leva && ferramenta === 'mover' && !pondo) marcar(); esconder(); Rz.shadowMap.needsUpdate = true; Rz.render(cena, camera); }
  /* camadas escondidas: o jogo mostra e esconde coisas a cada quadro, então isto vem por último */
  let havia = false; function esconder() { const some = Object.keys(CAMADAS).filter(k => k !== 'placas' && !camadas[k].ver); if (!some.length && !havia) return; havia = some.length > 0; if (camadas.arvores.ver) for (const q of copas) q.visible = true; else for (const q of copas) q.visible = false; for (const c of coisas.values()) { const v = camadas[camadaDe(c)].ver; if (c.tipo === 'peca') { if (c.it.grupo) c.it.grupo.visible = v && !c.estado.fora; } else if (c.tipo === 'arvore') { if (c.novo) for (const [q] of c.lugar) q.visible = v; } else if (!v) c.it.g.visible = false; else if (!some.length && c.bicho) c.it.g.visible = true; } }
  requestAnimationFrame(laco); telaEl.style.imageRendering = 'auto'; for (const e of ETAPAS) jogo.abertas.add(e.id);
  avisa('pronto', {
    catalogo: Object.fromEntries(Object.entries(CATALOGO).map(([k, v]) => [k, v[0]])), arvores: ARVORES, bichos: BICHOS_NOVOS, pessoas: GENTE3D.nomes, emSculturas: EM_3D
  });
  const muda = f => { if (!sel || soVer) return; avisa('antes'); f(); };
  AJUSTAR.peleValida = a => a.pele === window.parent.selo?.(a);
  return {
    est: EST, CAMADAS, camadas, vista,
    iniciar(d, tipos, nomes) { dados = d; window.AJUSTES = d; EST.usar(d); Object.assign(jogo, { tipos, nomes }); },
    usar(d) { dados = d; window.AJUSTES = d; AJ.dados = d.jornada ||= {}; EST.usar(d); },
    abrir(k) { modo = 'mundo'; EST.fechar(); if (k === regiaoPronta && k === regiao && aparencia === roupas()) { marcar(); return Promise.resolve(); } return montar(k, sel?.id); },
    estudio() { modo = 'estudio'; marca.visible = false; argolas(); }, sincronizar, montar: () => montar(regiao, sel?.id),
    por(o) { pondo = o; if (o) escolher(null); else marcar(); }, ferramenta(f) { ferramenta = f; pondo = null; ultimo = null; marcar(); }, pincel(o) { Object.assign(pincel, o); }, grade(v) { grade = v; },
    escolherId(id, vai = true) { const c = coisas.get(id); if (!c) return; escolher(c); if (vai && !c.estado.fora) { Object.assign(vista, { x: c.estado.x, z: c.estado.z }); if (vista.dist > 60) vista.dist = 40; } limites(); },
    escolherTodos(camada) { escolherVarios([...coisas.values()].filter(c => livre(c) && (!camada || camadaDe(c) === camada))); }, nao() { escolher(null); },
    mudar(o, fim) { if (!sel || soVer) return; mover(sel, { ...sel.estado, ...o }, fim); if (fim) mudou(sel); else marcar(); },
    grupoMuda(o) { muda(() => { mudarGrupo(o, null, true); mudouGrupo(); }); }, alinhar(eixo) { muda(() => { const m = grupo.reduce((n, c) => n + c.estado[eixo], 0) / grupo.length; for (const c of grupo) mover(c, { ...c.estado, [eixo]: naGrade(m) }); mudouGrupo(); }); },
    distribuir() { if (grupo.length < 3) return; muda(() => { const p = k => { const v = grupo.map(c => c.estado[k]); return Math.max(...v) - Math.min(...v); }, k = p('x') > p('z') ? 'x' : 'z', l = [...grupo].sort((a, b) => a.estado[k] - b.estado[k]), a = l[0].estado[k], b = l.at(-1).estado[k]; l.forEach((c, i) => mover(c, { ...c.estado, [k]: a + (b - a) * i / (l.length - 1) })); mudouGrupo(); }); },
    pintar(papel, cor, fim) { if (!sel || soVer) return; for (const c of grupo) { const e = { ...c.estado }; if (papel === 'folhas' || papel === 'flores') { if (c.tipo !== 'arvore' && !flores(c)) continue; if (cor) e.cor = cor; else delete e.cor; } else { if (c.tipo !== 'peca') continue; e.cores = { ...e.cores }; if (cor) e.cores[papel] = cor; else delete e.cores[papel]; if (!Object.keys(e.cores).length) delete e.cores; } if (flores(c)) { if (!fim) continue; Object.assign(c.novo, { cor: e.cor }); if (!e.cor) delete c.novo.cor; const n = c.novo, i = grupo.indexOf(c); apagarDoMundo(c); const q = nascerNovo(n); grupo.splice(i < 0 ? 0 : i, 0, q); sel = q; continue; } mover(c, e); gravar(c); } marcar(); if (fim) avisa('mudou', descrever(sel)); },
    apagar() { muda(() => { let refaz = false; const l = grupo.length ? grupo : [sel], um = l.length === 1 ? l[0] : null; for (const c of [...l]) if (c.voltou) { delete reg().mexidos[c.id]; refaz = true; } else tirar(c); if (refaz) montar(regiao); else escolher(um && coisas.has(um.id) ? um : null); avisa('mudou', descrever(sel)); }); },
    original() { muda(() => { for (const c of [...grupo]) if (!c.novo) { mover(c, { x: c.ox, z: c.oz, giro: 0, esc: 1, fora: false }); gravar(c); arrumarArvores(c); } mudouGrupo(); }); },
    copiar() { guardado = (grupo.length ? grupo : sel ? [sel] : []).map(receita).filter(Boolean); return guardado.length; },
    colar() { if (soVer || !guardado.length) return; const P = (mouse && chaoEmbaixo(...mouse)) || vista; porReceitas(guardado, naGrade(P.x), naGrade(P.z)); }, duplicar() { if (!sel || soVer) return; const l = grupo.map(receita).filter(Boolean); porReceitas(l, l.reduce((n, q) => n + q.x, 0) / l.length + 2.5, l.reduce((n, q) => n + q.z, 0) / l.length + 1.5); },
    ajustar(o) { if (!sel?.novo) return; avisa('antes'); const id = sel.id, n = reg().novos.find(q => q.id === id); Object.assign(n, o); apagarDoMundo(sel); escolher(nascerNovo(n)); avisa('mudou', descrever(sel)); },
    trazer(id) { const p = AJ.emCasa.find(q => q.id === id); if (!p) return; avisa('antes'); reg().mexidos[id] = { de: [r2(p.x), r2(p.z)], volta: 1 }; avisa('mudou', null); return montar(regiao, id); },
    foras: () => [...coisas.values()].filter(c => c.estado.fora && !reg().mexidos[c.id]?.por).map(c => ({ id: c.id, nome: c.nome, camada: camadaDe(c) })),
    listar: () => [...coisas.values()].map(c => ({ id: c.id, nome: c.tipo === 'gente' && !c.bicho ? c.pessoa : c.nome, camada: camadaDe(c), novo: !!c.novo, mexido: !c.novo && !igual(c, c.estado), fora: c.estado.fora, gente: c.tipo === 'gente' && !c.bicho })), limiteDeNovos: () => reg().novos.length,
    /* o original da região, só para olhar */
    async original3d(sim) { if (sim === !!soVer) return; if (sim) { antesDeVer = grupo.map(c => c.id); escolher(null); soVer = dados; await sincronizar({ ...dados, jornada: {} }); } else { const d = soVer; soVer = null; await sincronizar(d); escolherVarios(antesDeVer.map(id => coisas.get(id)).filter(Boolean)); } },
    zoom(k) { vista.dist = clamp(vista.dist * k, 14, 170); }, enquadrar() { if (sel && !sel.estado.fora) { vista.x = sel.estado.x; vista.z = sel.estado.z; vista.dist = clamp(tamanhoDe(sel) * 7, 16, 60); } else vista.dist = 110; limites(); }, ir(x, z) { vista.x = clamp(x, -170, 170); vista.z = z; limites(); },
    mapa() { if (regiao < 0 || ocupado) return null; const R = REGIOES[regiao], estrada = {}; for (let u = R.de; u <= R.ate; u += 5) for (const r of rotasEm(u)) { const P = lado(u, 0, r); (estrada[r] ||= []).push([P.x, P.z]); } return { de: -R.ate, ate: -R.de, estradas: Object.values(estrada), pontos: [...coisas.values()].filter(c => !c.estado.fora).map(c => [c.estado.x, c.estado.z, camadaDe(c), grupo.includes(c)]), vista: { ...vista, w: vista.dist * .65 * innerWidth / innerHeight, h: vista.dist * 1.05 } }; },
    foto: () => { Rz.render(cena, camera); return telaEl.toDataURL('image/png'); }, ver: () => ({ sel: descrever(sel), coisas, modo, regiao, grupo }), pegar, chaoEmbaixo, escolher, mover, coisas: () => coisas
  };
})();
window.ED = ED; parent.Painel?.dentro?.(ED);
