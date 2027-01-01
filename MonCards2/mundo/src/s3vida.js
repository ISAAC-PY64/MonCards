/* ===== S3. SANTUÁRIO: o que a pessoa colocou, o herói andando livre, os monstros passeando e a câmera ===== */
const _mao = new THREE.Quaternion(), _dobra = new THREE.Euler();
const estado = { t: 0, x: 0, z: 4.2, v: 0, alvo: null, dir: null, chegar: null, parado: 0, desvio: 1 }, semMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;
let arranjo = null, animaA = [], aguasA = [], mao = null, arrumando = false, quadro = 0, primeira = true, monta = 0, pronto = false;
const matrizDe = i => base(i.x, H(i.x, i.z) - (ARVORES.includes(i.kind) ? .08 : .02), i.z, i.turn * Math.PI / 4);
function descarta(g) { g.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.geometry.userData.fixa && !o.isSprite) o.geometry.dispose(); }); g.clear(); if (g.parent) g.parent.remove(g); }
/* brilhos e fumaça */
const txHalo = tela(128, 128, g => { const q = g.createRadialGradient(64, 64, 2, 64, 64, 62); q.addColorStop(0, 'rgba(255,255,255,.95)'); q.addColorStop(.3, 'rgba(200,235,255,.42)'); q.addColorStop(1, 'rgba(200,235,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }, false);
const matBrilho = { frio: new THREE.SpriteMaterial({ map: txHalo, color: '#a8e4ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .75 }), quente: new THREE.SpriteMaterial({ map: txHalo, color: '#ffb45a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .7 }) };
function luzes(brilhos, fumos, pai, lista) {
  for (const [p, s, quente] of brilhos) { const m = new THREE.Sprite(quente ? matBrilho.quente : matBrilho.frio); m.position.copy(p); m.scale.setScalar(s); m.renderOrder = 20; pai.add(m); lista.push(t => m.scale.setScalar(s * (1 + .1 * Math.sin(t * 2 + p.x)))); }
  for (const f of fumos) for (let i = 0; i < 4; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: txFumo, transparent: true, depthWrite: false, opacity: 0 })), k = i / 4; m.renderOrder = 20; pai.add(m); lista.push(t => { const q = (t * (f.nevoa ? .3 : .15) + k) % 1; if (f.nevoa) { m.position.set(f.x + Math.sin(k * 9 + q * 3) * 1.6, f.y + q * 1.8, f.z + q * 2.2); m.scale.setScalar(2 + q * 3); m.material.opacity = .5 * Math.sin(q * 3.14); } else { m.position.set(f.x + q * 1.2 + Math.sin(t + k * 9) * .1, f.y + q * 2.8, f.z + q * .4); m.scale.setScalar(.35 + q * 1.2); m.material.opacity = .55 * Math.sin(Math.min(1, q * 1.25 + .06) * 3.14); } }); }
}
/* onde a peça passa da beira do lago e ficaria no ar: círculos para a base de pedra. Na cerca, um em cada estaca */
const basesDe = i => { if (!S.WATERS.some(w => Math.hypot(w.x - i.x, w.z - i.z) < 11)) return []; const l = rasoDe(i).pes.map(([x, z]) => girado(i, x, z)).filter(([x, z]) => H(x, z) < -.04); return i.kind === 'cerca' ? l.map(([x, z]) => [x, z, .17]) : l.length ? [[i.x, i.z, Math.max(...l.map(([x, z]) => Math.hypot(x - i.x, z - i.z))) + .06]] : []; };
/* refaz tudo o que a pessoa colocou, menos o que está na mão dela */
function dispor() {
  if (comodo) return disporComodo();
  if (arranjo) descarta(arranjo); arranjo = new THREE.Group(); cena.add(arranjo); animaA = []; aguasA = []; obst = [...troncos]; const lotes = [], plantas = nova();
  for (const i of san.items) {
    if (!i.placed || i.id === mao?.id) continue; obst.push(...pisoDe(i)); if (ARVORES.includes(i.kind)) { plantas[i.kind].push([i.x, H(i.x, i.z) - .08, i.z, i.kind === 'arbusto' ? 1.05 : .98, i.id * 1.7, ESP[i.kind].c[i.id % ESP[i.kind].c.length]]); continue; }
    const m = molde(i), mx = matrizDe(i); lotes.push([m, mx]); for (const [x, z, r] of basesDe(i)) lotes.push([molde({ kind: 'alicerce' }), base(x, 0, z, 0).scale(_w.set(r, 1, r))]); const g = m.vivo; if (g.children.length) { g.matrixAutoUpdate = false; g.matrix.copy(mx); arranjo.add(g); animaA.push(...m.animar); aguasA.push(...m.aguas); } luzes(m.brilho.map(([p, s, q]) => [p.clone().applyMatrix4(mx), s, q]), m.fumaca.map(p => p.clone().applyMatrix4(mx)), arranjo, animaA);
  }
  juntar(lotes, arranjo); if (typeof cobrirEstradas === 'function') cobrirEstradas(); /* a cena do foco não tem estradas */ podasPostas = []; plantarTudo(plantas, arranjo, undefined, podasPostas); verde(arranjo); arranjo.updateMatrixWorld(true); refazerMalha(); if (!arrumando) soltar(estado, .5, false, true); replanejar(); for (const b of bichos) if (b.g) { soltar(b, b.raio, b.nada); b.alvo = b.rota = null; b.espera = Math.min(b.espera, 1.5); }
}
/* monta o terreno inteiro: ao abrir e quando um terreno novo é liberado */
function montar() {
  descarta(mundo); _s = 20261228; mundo = new THREE.Group(); cena.add(mundo); animar = []; aguas = []; fumaca = []; BRILHO = []; ordem = 1; L.semRegiao = 1;
  terra(); porCachoeira(); natureza(); porPortal(); porPlacas(); mata(); L.fechar(mundo, contMundo); luzes(BRILHO, fumaca, mundo, animar); petalas(); borboletas(); mundo.traverse(o => { if (o.isPoints) o.renderOrder = 20; }); mundo.updateMatrixWorld(true); dispor(); primeira = true;
}
function petalas() { const tem = id => san.lands.includes(id), l = [...(tem('jardim') ? [[0, 25, 13, '#ffb3cd', 70, .17]] : []), ...(tem('bosque') ? [[-24, -4, 13, '#fdf7a0', 50, .15]] : [])]; for (const [cx, cz, r, cor, n, tam] of l) { const a = Array.from({ length: n }, () => [cx + rr(-r, r), cz + rr(-r, r), rnd() * 6, rr(.6, 5)]), arr = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ map: txFumo, color: cor, size: tam, transparent: true, depthWrite: false })); m.frustumCulled = false; mundo.add(m); animar.push(t => { for (let i = 0; i < n; i++) { const [x, z, k, h] = a[i], q = (t * .08 + k) % 1; arr[i * 3] = x + q * 5 + Math.sin(t * 1.3 + k * 5) * .4; arr[i * 3 + 1] = cor === '#ffb3cd' ? 5.5 * (1 - q) + .1 : h * .6 + Math.sin(t + k * 7) * .4 + .3; arr[i * 3 + 2] = z + Math.sin(t * .9 + k * 3) * .7; } g.attributes.position.needsUpdate = true; }); } }
function borboletas() { const asa = new THREE.BufferGeometry(); asa.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.07, .1, 0, -.08, .08, 0, 0, 0, 0, -.07, .08, 0, 0, 0, 0, .03, 0, 0, .03, .08, 0, 0, .07, 0, .07, 0, 0, .03, .07, 0, .07, 0, 0, .07], 3)); for (const l of S.openLands(san.lands)) for (let i = 0; i < (l.id === 'campo' ? 6 : 3); i++) { const mt = new THREE.MeshBasicMaterial({ color: pick(['#ffd23f', '#6db7ff', '#ff8d5c', '#ffffff']), side: THREE.DoubleSide }), g = new THREE.Group(), a = new THREE.Mesh(asa, mt), b = new THREE.Mesh(asa, mt), x = l.x + rr(-8, 8), z = l.z + rr(-8, 8), k = rnd() * 9, f = 14 + i; b.scale.x = -1; g.scale.setScalar(1.7); g.add(a, b); mundo.add(g); animar.push(t => { const q = Math.sin(t * f + k) * 1.05, w = t * .5 + k; a.rotation.z = q; b.rotation.z = -q; g.position.set(x + Math.sin(w) * 2.4, 1.3 + Math.sin(t * 1.7 + k) * .4, z + Math.sin(w * 1.4) * 2.4); g.rotation.y = w * 1.3; }); } }

/* --- andar (o caminho e as paredes estão em s3caminho.js) --- */
/* no modo de arrumar, o ponto que a câmera olha */
function olharPara(x, z) { if (comodo) { estado.x = clamp(x, -comodo.w / 2, comodo.w / 2); estado.z = clamp(z, -comodo.d / 2, comodo.d / 2); } else if (dentro(x, z) > 0) { estado.x = x; estado.z = z; } else if (dentro(x, estado.z) > 0) estado.x = x; else if (dentro(estado.x, z) > 0) estado.z = z; }
/* lá fora o herói é menor e a câmera fica mais perto na mesma medida: na tela ele tem o mesmo tamanho, e o Santuário parece
   maior (pedido do dono). Dentro das construções, o tamanho de sempre */
const MENOR = .8, HEROI_CHEIO = heroi.scale.x;
const VEL = 6.6, virarPara = (g, alvo, k) => { g.rotation.y += Math.atan2(Math.sin(alvo - g.rotation.y), Math.cos(alvo - g.rotation.y)) * k; };
/* vai até lá, contornando o que houver; devolve onde o caminho termina */
function irAte(x, z, perto1 = .25, chegar = null) { Object.assign(estado, { alvo: { x, z, perto: perto1 }, chegar, parado: 0, refez: 0 }); replanejar(); const r = estado.rota; return r?.length ? { x: r[r.length - 1][0], z: r[r.length - 1][1] } : { x: estado.x, z: estado.z }; }
function replanejar() { const e = estado; e.rota = e.alvo && malha.terra ? caminhoAte(e, e.alvo.x, e.alvo.z, e.alvo.perto, .5)?.pontos || null : null; }
function andar(dt) {
  const e = estado, ritmo = comodo ? VEL : VEL * .88; heroi.scale.setScalar(comodo ? HEROI_CHEIO : HEROI_CHEIO * MENOR); let dx = 0, dz = 0, quer = 0; if (e.dir) { e.rota = null; dx = e.dir[0]; dz = e.dir[1]; quer = ritmo; }
  else if (e.alvo) {
    const falta = Math.hypot(e.alvo.x - e.x, e.alvo.z - e.z) - e.alvo.perto; if (e.parado > .5 && e.refez < 3) { e.refez++; e.parado = 0; replanejar(); } const r = falta > .02 && e.parado < 1 ? rumoDaRota(e, .5) : null;
    if (!r) { const f = falta < 2.4 ? e.chegar : null; e.alvo = e.chegar = e.rota = null; f?.(); } else { dx = r.dx; dz = r.dz; quer = Math.min(ritmo, Math.max(1.6, r.falta * 4)); }
  }
  e.v += (quer - e.v) * (1 - Math.exp(-dt * (quer > e.v ? 6 : 12))); if (e.v < .05) e.v = 0; if (quer) { const x0 = e.x, z0 = e.z, f = caminhar(e, dx, dz, e.v * dt, .5); e.parado = e.alvo && f < e.v * dt * .3 ? e.parado + dt : 0; if (f > .004) e.rumo = Math.atan2(e.x - x0, e.z - z0); if (f < e.v * dt * .2) e.v *= .8; }
  if (e.olhar && !quer) e.rumo = Math.atan2(e.olhar.x - e.x, e.olhar.z - e.z); if (quer) e.olhar = null; virarPara(heroi, e.rumo ?? .35, 1 - Math.exp(-dt * 11));
  heroi.position.set(e.x, chaoEm(e.x, e.z) + .03, e.z); heroPos.value.copy(heroi.position); const va = clamp(e.v / 3.3), f = passada(heroi, dt, e.t, e.v), pe = Math.floor(f / Math.PI);
  if (va > .4 && pe !== ultPasso) { ultPasso = pe; avisar('passo', pisoEm(e.x, e.z)); const q = pos[iPo++ % pos.length]; q.v = 0; q.s.position.copy(heroi.position).add(_v.set(rr(-.1, .1), .06, 0)); } for (const q of pos) { q.v = Math.min(1, q.v + dt * 1.7); q.s.visible = q.v < 1; q.s.material.opacity = .4 * (1 - q.v); q.s.scale.setScalar(.18 + q.v * .55); q.s.position.y += dt * .22; }
}
/* o piso do portal, das construções e das estradas é mais alto que a grama */
/* o que o herói pisa, para o som do passo */
function pisoEm(x, z) { return comodo ? 'madeira' : san.roads[Math.floor(x) + ',' + Math.floor(z)] || Math.hypot(x - S.PORTAL.x, z - S.PORTAL.z) < 3.3 ? 'pedra' : 'grama'; }
function chaoEm(x, z) { if (comodo) return 0; let y = H(x, z); const d = Math.hypot(x - S.PORTAL.x, z - S.PORTAL.z); if (d < 3.3) y += d < 2.7 ? .42 : .25; else { const o = pisoDaObra(x, z); y += Math.max(o && o - .02, san.roads[Math.floor(x) + ',' + Math.floor(z)] ? .1 : 0); } return y; }

/* --- monstros: passeiam, visitam as construções, chegam perto de quem gostam --- */
let bichos = [], aves = null /* os passarinhos, de s8passaros.js */; const PASSEIO = { radiante: [2.7, 3.2], feliz: [2.2, 4], tranquilo: [1.7, 5.5], saudade: [1.4, 6] };
async function trazerBichos() {
  const vez = ++monta, quer = san.bichos; for (const b of bichos.filter(b => !quer.some(q => q.id === b.id && q.arte === b.o.arte))) { if (b.g) cena.remove(b.g); bichos.splice(bichos.indexOf(b), 1); }
  for (const o of quer) { let b = bichos.find(q => q.id === o.id); if (b) { b.humor = o.humor; b.o = o; continue; }
    b = { id: o.id, o, humor: o.humor, nada: Boolean(o.nada), espera: rr(.5, 3), v: 0 }; bichos.push(b); const m = await criarBicho({ ...o, id: o.especie }).catch(() => null); if (!m || !bichos.includes(b)) { if (!m) bichos.splice(bichos.indexOf(b), 1); if (vez !== monta) return; continue; }
    b.raio = Math.min(1.1, (m.largo || 1.6) * .36); const s = pontoLivre(estado.x, estado.z, 9, b.raio, false) || { x: estado.x, z: estado.z }; Object.assign(b, { m, g: m.g, x: s.x, z: s.z, rumo: rnd() * 6 }); soltar(b, b.raio, b.nada); m.g.rotation.y = b.rumo; m.g.position.set(s.x, H(s.x, s.z), s.z); cena.add(m.g); if (vez !== monta) return; await folga(); }
  /* quem saiu do passeio solta a memória da pintura */
  const usa = new Set(bichos.map(b => EM_3D[b.o.especie])); for (const n in PELES) if (!usa.has(n)) { const K = PELES[n]; K.g.dispose(); K.m.map.dispose(); K.m.dispose(); delete PELES[n]; delete PROTO[n]; delete ESCULT[n]; }
}
/* um lugar sorteado com espaço de sobra; com "de", só onde ele consegue chegar */
function pontoLivre(x, z, r, raio, nada, de = null) { const I = ilhasDe(raio, nada), n = de ? ilhaEm(de, raio, nada) : I.maior, f = folgas(nada); for (let i = 0; i < 24; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, c = Math.round((z + Math.sin(a) * d - MZ) / CEL) * MC + clamp(Math.round((x + Math.cos(a) * d - MX) / CEL), 0, MC - 1); if (n && I.de[c] === n && f[c] > raio + (i < 16 ? .3 : 0) && (nada || comodo || !S.inWater(celX(c), celZ(c), 1.4))) return { x: celX(c), z: celZ(c) }; } return null; }
/* manda o monstro para lá, se houver caminho que termine perto o bastante */
function mandar(b, x, z, fazer = null, fim = undefined, folga1 = .9) { const r = caminhoAte(b, x, z, .1, b.raio, b.nada); if (!r?.pontos.length || r.resto > folga1) return false; const u = r.pontos[r.pontos.length - 1]; Object.assign(b, { alvo: { x: u[0], z: u[1] }, rota: r.pontos, fazer, fim, preso: 0, menor: undefined }); return true; }
const coisas = () => (comodo ? comodo.coisas : san.items.filter(i => i.placed));
const lagos = () => S.WATERS.filter(w => w.land === 'inicio' || san.lands.includes(w.land));
function decidir(b) {
  const d = Math.hypot(b.x - estado.x, b.z - estado.z), k = rnd(); b.fazer = null; b.espera = 1;
  if (b.humor === 'saudade' && d < 16 && d > 3.4 || b.humor === 'radiante' && k < .22 && d < 14 && d > 4) { if (mandar(b, estado.x + rr(-1.8, 1.8), estado.z + rr(1.2, 2.4), 'chamar')) return; }
  /* os de Água entram no lago e ficam um tempo nadando */
  if (!comodo && b.nada && rnd() < (b.nadando ? .74 : .5)) { const l = lagos().sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z)), w = b.nadando || rnd() < .7 ? l[0] : pick(l), a = rnd() * 6.283, r = .8 * Math.sqrt(rnd()); if (mandar(b, w.x + Math.cos(a) * w.a * r, w.z + Math.sin(a) * w.b * r, 'nadar')) return; }
  const visitas = coisas().filter(i => PONTOS[i.kind] && i.id !== mao?.id); if (k > .55 && visitas.length) { const i = pick(visitas), [px, pz, a, f] = pick(PONTOS[i.kind]), [x, z] = girado(i, px, pz); if (!bichos.some(o => o !== b && o.g && Math.hypot((o.alvo || o).x - x, (o.alvo || o).z - z) < 1.6) && mandar(b, x, z, f, a + i.turn * Math.PI / 4, 1.5)) return; }
  if (!comodo && k > .46 && !b.nada) { const w = pick(lagos()), a = rnd() * 6.283, x = w.x + Math.cos(a) * (w.a + 1.9), z = w.z + Math.sin(a) * (w.b + 1.9); if (mandar(b, x, z, 'olhar', Math.atan2(w.x - x, w.z - z))) return; }
  const p = pontoLivre(b.x, b.z, 11, b.raio, b.nada, b); if (p) mandar(b, p.x, p.z);
}
function viver(dt, t) {
  if (comodo) cuidarDaPorta(dt);
  for (const b of bichos) {
    if (!b.g) continue; if (comodo && !b.entrou) { b.g.visible = false; continue; } if (b.passa?.k >= 0) { atravessar(b, dt, t); continue; } const [vel, pausa] = PASSEIO[b.humor] || PASSEIO.tranquilo; let v = 0;
    const anda = r => { v = Math.min(vel, r.falta * 2 + .5); const x0 = b.x, z0 = b.z, f = caminhar(b, r.dx, r.dz, v * dt, b.raio, b.nada); if (r.falta < (b.menor ?? 1e9) - .05) { b.menor = r.falta; b.preso = 0; } else b.preso = (b.preso || 0) + dt; /* alguém parado no caminho também conta como preso */ if (f > .002) b.rumo = Math.atan2(b.x - x0, b.z - z0); };
    if (b.carinho) { const r = b.vem && !semMovimento ? rumoDaRota(b, b.raio, b.nada) : null; if (r) anda(r); else { b.vem = false; b.rumo = Math.atan2(estado.x - b.x, estado.z - b.z); } b.carinho -= dt; if (b.carinho <= 0 || b.chamado && !estado.alvo) { b.carinho = 0; b.vem = b.chamado = false; b.rota = null; b.espera = 1.5; } }
    else if (b.alvo && !semMovimento) {
      const r = b.preso > 1.2 ? null : rumoDaRota(b, b.raio, b.nada); if (r) anda(r);
      else { const ok = Math.hypot(b.alvo.x - b.x, b.alvo.z - b.z) < 1; b.alvo = b.rota = null; b.preso = 0; b.espera = pausa * rr(.6, 1.5) * (b.fazer === 'nadar' ? .5 : 1); if (ok && b.fazer) { if (b.fazer === 'atacar') { b.golpes = 3; b.espera = 4.2; } if (b.fazer === 'chamar') { b.fim = Math.atan2(estado.x - b.x, estado.z - b.z); if (b.humor === 'radiante') b.m.acao?.('vencer'); } b.rumo = b.fim ?? b.rumo; if (b.fazer === 'descansar') b.espera = 7; } }
    }
    else { b.espera -= dt; if (b.golpes && !b.m.ac && b.espera < 3.6) { b.golpes--; b.m.acao?.('atacar'); } else if (b.humor === 'radiante' && !b.m.ac && rnd() < dt * .07) b.m.acao?.('vencer'); if (b.espera <= 0 && !b.passa) decidir(b); }
    /* ninguém fica dentro de ninguém */
    const sai = (o, m, k) => { const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz) || .01; if (d >= m) return; const x0 = b.x, z0 = b.z, antes = espacoEm(x0, z0, b.nada); b.x += dx / d * (m - d) * k; b.z += dz / d * (m - d) * k; empurrar(b, b.raio, b.nada); if (espacoEm(b.x, b.z, b.nada) < Math.min(b.raio - .03, antes)) { b.x = x0; b.z = z0; } };
    for (const o of bichos) if (o !== b && o.g && (!comodo || o.entrou)) sai(o, b.raio + o.raio + .25, .5); sai(estado, b.raio + .75, 1);
    b.v += (clamp(v / 2.6) - b.v) * (1 - Math.exp(-dt * 7)); b.m.v = b.v; virarPara(b.g, b.rumo, 1 - Math.exp(-dt * 6)); b.g.position.set(b.x, alturaDe(b, dt, t), b.z); const longe = Math.abs(b.z - estado.z) > 46 || Math.abs(b.x - estado.x) > 40; b.g.visible = !longe; if (!longe) b.m.anima(dt, t);
  }
}
/* quem nada: na água funda o corpo boia, com um pedaço embaixo da água, e deixa ondas */
const ondas = Array.from({ length: 14 }, () => { const s = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#eafaff', transparent: true, depthWrite: false })); s.visible = false; s.renderOrder = 19; cena.add(s); return { s, v: 1 }; }); let iOn = 0;
function alturaDe(b, dt, t) {
  const y = chaoEm(b.x, b.z) + .02; if (!b.nada || comodo) return y; const boia = NIVEL - Math.min(1.05, (b.m.altura || 2) * .3), antes = b.nadando; b.nadando = y < boia + .04;
  if (b.nadando !== Boolean(antes)) { const n = NIVEL + .1; if (b.nadando) jorro(V3(b.x, n, b.z), 12, ['#ffffff', '#bfeaff', '#7fd0f5'], 2.4, { g: -6, tam: .08, vida: .7 }); b.onda = 0; }
  b.fundo = (b.fundo || 0) + ((b.nadando ? 1 : 0) - (b.fundo || 0)) * (1 - Math.exp(-dt * 5)); if (!b.nadando) return y;
  b.onda = (b.onda || 0) - dt * (.6 + b.v * 1.8); if (b.onda <= 0) { b.onda = 1; const o = ondas[iOn++ % ondas.length]; o.v = 0; o.r = b.raio; o.s.position.set(b.x, NIVEL + .05, b.z); }
  return Math.max(y, boia + Math.sin(t * 1.9 + b.raio * 9) * .06 * b.fundo);
}
function ondular(dt) { for (const o of ondas) { if (o.v >= 1) { o.s.visible = false; continue; } o.v += dt * .7; o.s.visible = true; o.s.scale.setScalar(o.r * (.9 + o.v * 1.3)); o.s.material.opacity = .55 * (1 - o.v); } }
/* carinho: o herói chega perto, os dois se olham e saem corações */
const txCoracao = tela(96, 96, g => { const f = (k, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(48, 84 * k + 48 * (1 - k)); g.bezierCurveTo(48 - 58 * k, 48 + 2 * k, 48 - 36 * k, 48 - 40 * k, 48, 48 - 14 * k); g.bezierCurveTo(48 + 36 * k, 48 - 40 * k, 48 + 58 * k, 48 + 2 * k, 48, 48 + 36 * k); g.fill(); }; f(1.06, '#7a1238'); f(.86, '#ff5a86'); g.fillStyle = '#ffd0de'; g.beginPath(); g.ellipse(34, 36, 7, 10, .6, 0, 7); g.fill(); }, false), coracoes = Array.from({ length: 14 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: txCoracao, transparent: true, depthWrite: false, fog: false })); s.visible = false; s.renderOrder = 25; cena.add(s); return { s, v: 1 }; }); let iCo = 0;
function soltarCoracoes(b, n = 6) { for (let i = 0; i < n; i++) { const c = coracoes[iCo++ % coracoes.length]; c.v = -i * .12; c.p = V3(b.x + rr(-.6, .6), b.g.position.y + (b.m.altura || 2) * .9, b.z + .3); c.k = rnd() * 6; } }
function acariciar(b) { if (!b?.g || comodo && (!b.entrou || b.passa)) return; b.alvo = b.rota = null; b.vem = false; b.carinho = 14; b.chamado = true; let p = b;
  /* quem está nadando vem até a margem mais perto do herói */
  if (b.nada && espacoEm(b.x, b.z, false) < b.raio) { const c = celulaPerto(b.x + (estado.x - b.x) * .3, b.z + (estado.z - b.z) * .3, b.raio, false, ilhasDe(b.raio, false).maior), r = c < 0 ? null : caminhoAte(b, celX(c), celZ(c), .1, b.raio, true); if (r) { b.rota = r.pontos; b.vem = true; b.menor = undefined; b.preso = 0; p = { x: celX(c), z: celZ(c) }; } }
  irAte(p.x, p.z, b.raio + 1.15, () => { b.chamado = false; estado.olhar = b; b.carinho = b.vem ? 4 : 2.6; b.m.acao?.('vencer', 2.2); soltarCoracoes(b); heroi.userData.gesto = 1.6; estado.nome = { b, ate: estado.t + 5 }; avisar('carinho', b.id); }); }

/* --- câmera: fixa, como a da Jornada, ou livre, que gira em volta do herói (a pessoa escolhe). O zoom vale nas duas --- */
/* "giro" e "inc": para onde a pessoa levou a câmera livre; "g", "i" e "z": onde a vista está agora, atrás delas com suavidade */
const cam = { livre: false, giro: 0, inc: 34, zoom: 1, sala: 1, vel: 0, g: 0, i: 0, z: 1, perto: 1 }, ZOOM = [.5, 1.45], INCLINA = [24, 66], GRAU = Math.PI / 180;
const girando = () => cam.livre && !arrumando, zoomQuer = () => (!comodo ? cam.zoom : arrumando ? 1 : cam.sala); /* dentro das construções o zoom é outro: começa na sala inteira, que também é a vista de Arrumar */
function girarCamera(dx, dy) { cam.giro -= dx * .0062; cam.inc = clamp(cam.inc + dy * .16, ...INCLINA); }
function darZoom(k) { const n = comodo ? 'sala' : 'zoom'; cam[n] = clamp(cam[n] * k, ...ZOOM); }
/* leva a vista para onde a pessoa pediu; "inc": a inclinação da câmera fixa */
function seguirVista(dt, livre1, inc, ir) {
  if (livre1 && !dedo && cam.vel) { cam.giro += cam.vel * dt; cam.vel *= Math.exp(-dt * 5); if (Math.abs(cam.vel) < .02 || semMovimento) cam.vel = 0; }
  /* de volta à câmera fixa, a vista gira pelo lado mais curto */
  if (!livre1) { const v = Math.round(cam.g / (Math.PI * 2)) * Math.PI * 2; cam.g -= v; cam.giro = Math.atan2(Math.sin(cam.giro), Math.cos(cam.giro)); if (!cam.livre) { cam.giro = 0; cam.inc = inc; } cam.vel = 0; } cam.g += ((livre1 ? cam.giro : 0) - cam.g) * ir(livre1 ? 18 : 6); cam.i += ((livre1 ? cam.inc : inc) - cam.i) * ir(livre1 ? 14 : 6); cam.z += (zoomQuer() - cam.z) * ir(12);
}
/* até onde a câmera livre pode se afastar sem entrar num morro, na cachoeira ou numa construção (1: a distância toda) */
function recuo(D, a) {
  const px = Math.sin(cam.g) * Math.cos(a), pz = Math.cos(cam.g) * Math.cos(a), py = Math.sin(a), bate = k => { const x = cAlvo.x + px * D * k, y = cAlvo.y + py * D * k, z = cAlvo.z + pz * D * k; return y < H(x, z) + 1.4 || z < -36.5 && Math.abs(x) < 15 && y < 15 || san.items.some(i => i.placed && i.look && y < (ALTURA[i.kind] || 3) + 1.5 && Math.hypot(x - i.x, z - i.z) < S.defOf(i.kind).r + .6 && k > .5); };
  let k = 1; for (let q = .25; q <= 1.001; q += .05) if (bate(q)) { k = q - .05; break; } return Math.max(.25, k);
}
const camera = new THREE.PerspectiveCamera(52, 1, 1, 400), espaco = { cima: 58, baixo: 64, lado: 0 }, cAlvo = V3(), VISTA = { pe: { fov: 44, inc: 35, dist: 36 }, deitada: { fov: 36, inc: 36, dist: 33 }, frente: 3.4 }; let sobeTela = 0, afasta = 1;
function posicionarCamera(dt) {
  if (comodo) return camaraDoComodo(dt);
  const V = camera.aspect < .8 ? VISTA.pe : VISTA.deitada, P = estado, livre1 = girando(), ir = k => (primeira ? 1 : 1 - Math.exp(-dt * k)); afasta += ((arrumando ? 1.18 : MENOR) - afasta) * ir(5);
  const nova1 = primeira; seguirVista(dt, livre1, V.inc, ir);
  const inc = cam.i * GRAU, sg = Math.sin(cam.g), cg = Math.cos(cam.g), fr = VISTA.frente * Math.min(1, afasta * cam.z) * (livre1 ? .5 : 1); let D = V.dist * afasta * cam.z; cAlvo.lerp(_w.set(P.x - sg * fr, 1 + H(P.x, P.z) * .5, P.z - cg * fr), ir(6)); if (livre1) { const k = recuo(D, inc); cam.perto += (k - cam.perto) * ir(k < cam.perto ? 14 : 3); } else cam.perto += (1 - cam.perto) * ir(6); D *= cam.perto;
  camera.fov = V.fov; camera.position.set(cAlvo.x + sg * Math.cos(inc) * D, cAlvo.y + Math.sin(inc) * D, cAlvo.z + cg * Math.cos(inc) * D); camera.lookAt(cAlvo); abrirVista(nova1 ? 0 : dt, livre1, P, camera.position);
  const al = clamp((espaco.baixo - espaco.cima) / 2 / innerHeight, 0, .24); sobeTela += (al - sobeTela) * (primeira ? 1 : 1 - Math.exp(-dt * 5)); camera.setViewOffset(innerWidth, innerHeight, -espaco.lado / 2, innerHeight * sobeTela, innerWidth, innerHeight); primeira = false; camera.updateMatrixWorld();
  _w.copy(heroi.position); _w.y += 1.5; _w.applyMatrix4(camera.matrixWorldInverse); verHeroi.value.set(_w.x, _w.y, _w.z, arrumando ? 0 : 1);
}
cena.fog.color.set('#c6eaf2'); cena.background.set('#c6eaf2'); cena.fog.near = LEVE ? 62 : 72; cena.fog.far = LEVE ? 150 : 210; luzCeu.intensity = 1.75; Object.assign(estado, { rumo: .35 });
function passo(dt) {
  estado.t += dt; const t = tempo.value = estado.t; for (const m of aguas) m.uniforms.t.value = t; for (const m of aguasA) m.uniforms.t.value = t; if (arrumando) { /* só o lugar aparece: a vista anda sozinha, por cima de tudo */ heroi.visible = false; for (const b of bichos) if (b.g) b.g.visible = false; for (const q of pos) q.s.visible = false; if (estado.dir) olharPara(estado.x + estado.dir[0] * 9 * dt, estado.z + estado.dir[1] * 9 * dt); } else { heroi.visible = true; andar(dt); verPortas(); viver(dt, t); } ondular(dt); aves?.(dt, t); if (!comodo) for (const f of animar) f(t, dt); for (const f of animaA) f(t, dt);
  if (heroi.userData.gesto > 0) { heroi.userData.gesto -= dt; const { J } = heroi.userData.pessoa, w = Math.min(1, heroi.userData.gesto * 3); J.bracoD.quaternion.slerp(_mao.setFromEuler(_dobra.set(-1.25 + Math.sin(t * 9) * .16, 0, 0)), w); J.anteD.quaternion.slerp(_mao.setFromEuler(_dobra.set(-.25, 0, 0)), w); J.tronco.rotation.x += .16 * w; }
  for (const c of coracoes) { if (c.v >= 1) { c.s.visible = false; continue; } c.v += dt * .62; c.s.visible = c.v > 0; if (c.v > 0) { c.s.position.set(c.p.x + Math.sin(t * 3 + c.k) * .18, c.p.y + c.v * 1.7, c.p.z); c.s.scale.setScalar(.62 * Math.min(1, c.v * 6)); c.s.material.opacity = 1 - smooth(.6, 1, c.v); } }
  if (mao) { moverMao(dt); mostrarMao(dt); } posicionarCamera(dt); rotulos(); particulas.passo(dt);
  const adiante = cam.g, c = _w.set(cAlvo.x - Math.sin(adiante) * (LEVE ? 3 : 6), 0, cAlvo.z - Math.cos(adiante) * (LEVE ? 3 : 6)), g = sombraMeia() * 2 / sombraPx() * 4; c.set(Math.round(c.x / g) * g, 0, Math.round(c.z / g) * g); sol.target.position.copy(c); sol.position.copy(c).addScaledVector(SOLDIR, 95);
}

/* --- arrumar: o que está na mão segue o dedo, com um círculo verde (cabe) ou vermelho (não cabe) --- */
const roda = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7dff8a', transparent: true, opacity: .95, depthTest: false, side: THREE.DoubleSide })), fundoRoda = new THREE.Mesh(new THREE.CircleGeometry(.9, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7dff8a', transparent: true, opacity: .24, depthWrite: false, depthTest: false })); roda.renderOrder = 28; fundoRoda.renderOrder = 27; roda.visible = fundoRoda.visible = false; cena.add(fundoRoda, roda);
/* a grade de 1 metro aparece em volta da peça que está na mão */
const grade = new THREE.Mesh(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tela(1024, 1024, g => { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 16; i++) { g.moveTo(i * 64, 0); g.lineTo(i * 64, 1024); g.moveTo(0, i * 64); g.lineTo(1024, i * 64); } g.stroke(); const q = g.createRadialGradient(512, 512, 120, 512, 512, 500); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.globalCompositeOperation = 'destination-in'; g.fillStyle = q; g.fillRect(0, 0, 1024, 1024); }, false), transparent: true, opacity: .85, depthWrite: false, depthTest: false })); /* dentro dos cômodos, o lugar do móvel é um retângulo */
const placaMao = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#7dff8a', transparent: true, opacity: .4, depthWrite: false, depthTest: false, side: THREE.DoubleSide })); placaMao.renderOrder = 27; placaMao.visible = false; cena.add(placaMao);
grade.renderOrder = 26; grade.visible = false; cena.add(grade);
/* "o": o id do que já é da pessoa, ou { kind, look } para experimentar algo antes de comprar (id 0).
   "junto": o igual que acabou de ser colocado; a cerca seguinte já continua a linha, na ponta que está livre */
const experimentar = (o, junto) => pegar({ id: 0, x: 0, z: 0, turn: 0, placed: false, room: null, ...o }, junto);
const encosta = ([a, b], i) => S.fenceEnds(i).some(([c, d]) => Math.hypot(a - c, b - d) < .05);
function pegar(o, junto = null) {
  if (comodo) return pegarMovel(o, junto);
  const i = typeof o === 'object' ? o : san.items.find(q => q.id === o); if (!i) return false; if (mao) largar(); const { id } = i, giro = junto && !i.placed ? junto.turn : i.turn; let perto1 = junto || { x: estado.x, z: estado.z - 2 };
  if (junto && i.kind === 'cerca') { const outras = san.items.filter(q => q.placed && q.kind === 'cerca' && (q.x !== junto.x || q.z !== junto.z)), pontas = S.fenceEnds(junto).reverse(), f = pontas.find(p => !outras.some(q => encosta(p, q))) || pontas[0]; perto1 = { x: junto.x + (f[0] - junto.x) * 2, z: junto.z + (f[1] - junto.z) * 2 }; }
  const s = i.placed ? i : S.freeSpot(san, i.kind, perto1.x, perto1.z, id, giro) || { x: estado.x, z: estado.z }; mao = { id, i, x: s.x, z: s.z, turn: giro, g: new THREE.Group() }; estado.alvo = estado.dir = null;
  moldarMao(); dispor(); cena.add(mao.g); const r = i.kind === 'cerca' ? 1.3 : S.defOf(i.kind).r; roda.scale.setScalar(r); fundoRoda.scale.setScalar(r); grade.scale.setScalar(1); roda.visible = fundoRoda.visible = grade.visible = true; mao.motivo = undefined; moverMao(0); return true;
}
/* o desenho da peça na mão; a cerca muda de comprimento na diagonal, então é refeita ao girar */
function moldarMao() {
  const { g, i, turn } = mao; if (mao.vivo) g.remove(mao.vivo); mao.vivo = null; for (const o of [...g.children]) { g.remove(o); if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.geometry.userData.fixa) o.geometry.dispose(); }
  PLANO = true; if (ARVORES.includes(i.kind)) plantarTudo({ [i.kind]: [[0, 0, 0, i.kind === 'arbusto' ? 1.05 : .98, i.id * 1.7, ESP[i.kind].c[i.id % ESP[i.kind].c.length]]] }, g); else { const m = molde({ ...i, x: 0, z: 0, turn: i.kind === 'cerca' ? turn : 0 }); juntar([[m, base(0, 0, 0)]], g); m.vivo.matrixAutoUpdate = false; m.vivo.matrix.identity(); mao.vivo = m.vivo; g.add(m.vivo); } PLANO = false;
}
/* a cerca encaixada gira em volta da ponta que encosta na outra, para fazer a curva sem soltar */
function girarCerca() {
  const { x, z } = mao.em, outras = san.items.filter(i => i.placed && i.kind === 'cerca' && i.id !== mao.id), p = S.fenceEnds({ x, z, turn: mao.turn }).find(q => outras.some(i => encosta(q, i))); if (!p) return false; const a = Math.round(Math.atan2(p[1] - z, x - p[0]) / (Math.PI / 4));
  for (let k = 1; k < 8; k++) { const t = (a + k + 16) % 8, X = p[0] + Math.round(Math.cos(t * Math.PI / 4)), Z = p[1] - Math.round(Math.sin(t * Math.PI / 4)); if (!S.blockedBy(san, 'cerca', X, Z, mao.id, t)) { Object.assign(mao, { x: X, z: Z, turn: t }); moldarMao(); return true; } } return false;
}
function girarMao() { if (!mao) return; if (comodo) return girarMovel(); if (mao.i.kind === 'cerca' && girarCerca()) return; mao.turn = (mao.turn + 1) % 8; if (mao.i.kind === 'cerca') moldarMao(); }
function largar() { if (!mao) return; const g = mao.g; if (mao.vivo) g.remove(mao.vivo); mao = null; descarta(g); roda.visible = fundoRoda.visible = grade.visible = placaMao.visible = false; dispor(); }
function moverMao(dt) {
  if (comodo) return moverMovel(dt);
  const m = mao, c = S.snap(san, m.i.kind, m.x, m.z, m.turn, m.id), k = dt ? 1 - Math.exp(-dt * 26) : 1; if (m.em && (m.em.x !== c.x || m.em.z !== c.z)) avisar('encaixou'); m.em = c; m.vx = mix(m.vx ?? c.x, c.x, k); m.vz = mix(m.vz ?? c.z, c.z, k); const y = H(m.vx, m.vz);
  m.giro = m.giro === undefined ? m.turn * Math.PI / 4 : m.giro + Math.atan2(Math.sin(m.turn * Math.PI / 4 - m.giro), Math.cos(m.turn * Math.PI / 4 - m.giro)) * (1 - Math.exp(-dt * 14)); m.g.position.set(m.vx, y + .1, m.vz); m.g.rotation.y = m.giro; for (const o of [roda, fundoRoda]) o.position.set(m.vx, y + .12, m.vz); grade.position.set(Math.round(m.vx), y + .1, Math.round(m.vz));
  const motivo = motivoDaMao(); if (motivo !== m.motivo) { m.motivo = motivo; for (const o of [roda, fundoRoda]) o.material.color.set(motivo ? '#ff6a5a' : '#7dff8a'); avisar('lugar', motivo); }
}
/* a vista fica parada enquanto a pessoa arruma; só anda se a peça sair do que se vê */
function mostrarMao(dt) { if (dedo) return; const { x, z } = mao.em || mao; _w.set(x, alturaDoChao(x, z) + .5, z).project(camera); const px = (_w.x + 1) / 2 * innerWidth, py = (1 - _w.y) / 2 * innerHeight; if (px < 50 || px > innerWidth - 50 || py < espaco.cima + 60 || py > innerHeight - espaco.baixo - 30) { const k = 1 - Math.exp(-dt * 4); olharPara(estado.x + (x - estado.x) * k, estado.z + (z + 2 - estado.z) * k); } }
const motivoDaMao = () => comodo ? CM.blockedBy({ furniture: comodo.todos }, comodo.id, mao.i.kind, mao.em.x, mao.em.z, mao.id, mao.turn) : S.blockedBy(san, mao.i.kind, mao.em.x, mao.em.z, mao.id, mao.turn);
