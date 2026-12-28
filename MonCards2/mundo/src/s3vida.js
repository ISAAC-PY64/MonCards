/* ===== S3. SANTUÁRIO: o que a pessoa colocou, o herói andando livre, os monstros passeando e a câmera ===== */
const _mao = new THREE.Quaternion(), _dobra = new THREE.Euler();
const estado = { t: 0, x: 0, z: 4.2, v: 0, alvo: null, dir: null, chegar: null, parado: 0, desvio: 1 }, semMovimento = matchMedia('(prefers-reduced-motion: reduce)').matches;
let arranjo = null, obst = [], animaA = [], aguasA = [], mao = null, arrumando = false, quadro = 0, primeira = true, monta = 0, pronto = false;
const matrizDe = i => base(i.x, H(i.x, i.z) - (ARVORES.includes(i.kind) ? .08 : .02), i.z, i.turn * Math.PI / 4), girado = (i, x, z) => { const a = i.turn * Math.PI / 4, c = Math.cos(a), s = Math.sin(a); return [i.x + x * c + z * s, i.z - x * s + z * c]; };
function descarta(g) { g.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.geometry.userData.fixa && !o.isSprite) o.geometry.dispose(); }); g.clear(); if (g.parent) g.parent.remove(g); }
/* brilhos e fumaça */
const txHalo = tela(128, 128, g => { const q = g.createRadialGradient(64, 64, 2, 64, 64, 62); q.addColorStop(0, 'rgba(255,255,255,.95)'); q.addColorStop(.3, 'rgba(200,235,255,.42)'); q.addColorStop(1, 'rgba(200,235,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }, false);
const matBrilho = { frio: new THREE.SpriteMaterial({ map: txHalo, color: '#a8e4ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .75 }), quente: new THREE.SpriteMaterial({ map: txHalo, color: '#ffb45a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .7 }) };
function luzes(brilhos, fumos, pai, lista) {
  for (const [p, s, quente] of brilhos) { const m = new THREE.Sprite(quente ? matBrilho.quente : matBrilho.frio); m.position.copy(p); m.scale.setScalar(s); m.renderOrder = 20; pai.add(m); lista.push(t => m.scale.setScalar(s * (1 + .1 * Math.sin(t * 2 + p.x)))); }
  for (const f of fumos) for (let i = 0; i < 4; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: txFumo, transparent: true, depthWrite: false, opacity: 0 })), k = i / 4; m.renderOrder = 20; pai.add(m); lista.push(t => { const q = (t * (f.nevoa ? .3 : .15) + k) % 1; if (f.nevoa) { m.position.set(f.x + Math.sin(k * 9 + q * 3) * 1.6, f.y + q * 1.8, f.z + q * 2.2); m.scale.setScalar(2 + q * 3); m.material.opacity = .5 * Math.sin(q * 3.14); } else { m.position.set(f.x + q * 1.2 + Math.sin(t + k * 9) * .1, f.y + q * 2.8, f.z + q * .4); m.scale.setScalar(.35 + q * 1.2); m.material.opacity = .55 * Math.sin(Math.min(1, q * 1.25 + .06) * 3.14); } }); }
}
/* onde não dá para pisar em cada peça: [x, z, raio] */
const PISO = { treino: [[-1.3, -1.5, 1.1], [1.3, -1.5, 1.1], [-2.6, .4, .7], [2.6, .3, .7]], acampamento: [[.8, .7, 1], [-1.3, -1, 1.5]], horta: [[-1.3, .2, 1.4], [1.3, .2, 1.4], [0, -1.2, 1.5]], cerca: [[-.85, 0, .35], [0, 0, .35], [.85, 0, .35]], flores: [], poste: [[0, 0, .3]], bandeira: [[0, 0, .35]], banco: [[-.5, 0, .45], [.5, 0, .45]], carvalho: [[0, 0, .6]], cerejeira: [[0, 0, .55]], pinheiro: [[0, 0, .5]] };
const pisoDe = i => (i.kind === 'acampamento' && i.look.level === 1 ? [[0, 0, 1.1]] : i.kind === 'treino' && i.look.level === 1 ? [[0, -1, .9]] : PISO[i.kind] || [[0, 0, S.defOf(i.kind).r * .86]]).map(([x, z, r]) => [...girado(i, x, z), r]);
/* refaz tudo o que a pessoa colocou, menos o que está na mão dela */
function dispor() {
  if (arranjo) descarta(arranjo); arranjo = new THREE.Group(); cena.add(arranjo); animaA = []; aguasA = []; obst = [...troncos]; const lotes = [], plantas = nova();
  for (const i of san.items) {
    if (!i.placed || i.id === mao?.id) continue; obst.push(...pisoDe(i)); if (ARVORES.includes(i.kind)) { plantas[i.kind].push([i.x, H(i.x, i.z) - .08, i.z, i.kind === 'arbusto' ? 1.05 : .98, i.id * 1.7, ESP[i.kind].c[i.id % ESP[i.kind].c.length]]); continue; }
    const m = molde(i), mx = matrizDe(i); lotes.push([m, mx]); const g = m.vivo; if (g.children.length) { g.matrixAutoUpdate = false; g.matrix.copy(mx); arranjo.add(g); animaA.push(...m.animar); aguasA.push(...m.aguas); } luzes(m.brilho.map(([p, s, q]) => [p.clone().applyMatrix4(mx), s, q]), m.fumaca.map(p => p.clone().applyMatrix4(mx)), arranjo, animaA);
  }
  juntar(lotes, arranjo); plantarTudo(plantas, arranjo); verde(arranjo); arranjo.updateMatrixWorld(true); for (const b of bichos) if (b.g) empurrar(b, .5);
}
/* monta o terreno inteiro: ao abrir e quando um terreno novo é liberado */
function montar() {
  descarta(mundo); _s = 20261228; mundo = new THREE.Group(); cena.add(mundo); animar = []; aguas = []; fumaca = []; BRILHO = []; ordem = 1; L.semRegiao = 1;
  terra(); porCachoeira(); natureza(); porPortal(); porPlacas(); mata(); L.fechar(mundo, contMundo); luzes(BRILHO, fumaca, mundo, animar); petalas(); borboletas(); mundo.traverse(o => { if (o.isPoints) o.renderOrder = 20; }); mundo.updateMatrixWorld(true); dispor(); primeira = true;
}
function petalas() { const tem = id => san.lands.includes(id), l = [...(tem('jardim') ? [[0, 25, 13, '#ffb3cd', 70, .17]] : []), ...(tem('bosque') ? [[-24, -4, 13, '#fdf7a0', 50, .15]] : [])]; for (const [cx, cz, r, cor, n, tam] of l) { const a = Array.from({ length: n }, () => [cx + rr(-r, r), cz + rr(-r, r), rnd() * 6, rr(.6, 5)]), arr = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ map: txFumo, color: cor, size: tam, transparent: true, depthWrite: false })); m.frustumCulled = false; mundo.add(m); animar.push(t => { for (let i = 0; i < n; i++) { const [x, z, k, h] = a[i], q = (t * .08 + k) % 1; arr[i * 3] = x + q * 5 + Math.sin(t * 1.3 + k * 5) * .4; arr[i * 3 + 1] = cor === '#ffb3cd' ? 5.5 * (1 - q) + .1 : h * .6 + Math.sin(t + k * 7) * .4 + .3; arr[i * 3 + 2] = z + Math.sin(t * .9 + k * 3) * .7; } g.attributes.position.needsUpdate = true; }); } }
function borboletas() { const asa = new THREE.BufferGeometry(); asa.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.07, .1, 0, -.08, .08, 0, 0, 0, 0, -.07, .08, 0, 0, 0, 0, .03, 0, 0, .03, .08, 0, 0, .07, 0, .07, 0, 0, .03, .07, 0, .07, 0, 0, .07], 3)); for (const l of S.openLands(san.lands)) for (let i = 0; i < (l.id === 'campo' ? 6 : 3); i++) { const mt = new THREE.MeshBasicMaterial({ color: pick(['#ffd23f', '#6db7ff', '#ff8d5c', '#ffffff']), side: THREE.DoubleSide }), g = new THREE.Group(), a = new THREE.Mesh(asa, mt), b = new THREE.Mesh(asa, mt), x = l.x + rr(-8, 8), z = l.z + rr(-8, 8), k = rnd() * 9, f = 14 + i; b.scale.x = -1; g.scale.setScalar(1.7); g.add(a, b); mundo.add(g); animar.push(t => { const q = Math.sin(t * f + k) * 1.05, w = t * .5 + k; a.rotation.z = q; b.rotation.z = -q; g.position.set(x + Math.sin(w) * 2.4, 1.3 + Math.sin(t * 1.7 + k) * .4, z + Math.sin(w * 1.4) * 2.4); g.rotation.y = w * 1.3; }); } }

/* --- andar: ninguém entra na água, no mato nem nas construções. Devolve a direção da última parede, se bateu --- */
function empurrar(q, raio) {
  let bx = 0, bz = 0; const sai = (nx, nz, d) => { q.x += nx * d; q.z += nz * d; bx += nx; bz += nz; };
  for (let volta = 0; volta < 2; volta++) {
    for (const [x, z, r] of obst) { const dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz), m = r + raio; if (d < m) sai(d ? dx / d : 1, d ? dz / d : 0, m - d); }
    for (const w of S.WATERS) { const k = aguaE(w, q.x, q.z), lim = 1.16 + raio * .1; if (k < lim) { const dx = (q.x - w.x) / w.a, dz = (q.z - w.z) / w.b, d = Math.hypot(dx, dz) || 1; sai(dx / d, dz / d, (lim - k) * Math.min(w.a, w.b)); } }
    const m = .55 + raio * .4, d = dentro(q.x, q.z); if (d < m) { const l = S.openLands(san.lands).reduce((a, b) => b.r - Math.hypot(q.x - b.x, q.z - b.z) > a.r - Math.hypot(q.x - a.x, q.z - a.z) ? b : a), e = Math.hypot(q.x - l.x, q.z - l.z) || 1; sai((l.x - q.x) / e, (l.z - q.z) / e, m - d); }
  }
  const n = Math.hypot(bx, bz); return n ? [bx / n, bz / n] : null;
}
/* um passo em direção a (dx, dz), contornando o que estiver na frente */
function caminhar(q, dx, dz, dist, raio) {
  const x0 = q.x, z0 = q.z; q.x += dx * dist; q.z += dz * dist; const p = empurrar(q, raio);
  if (p && Math.hypot(q.x - x0, q.z - z0) < dist * .7) { let tx = -p[1], tz = p[0]; const k = tx * dx + tz * dz; if (Math.abs(k) > .25) q.desvio = Math.sign(k); q.x = x0 + (tx * (q.desvio || 1) * .95 + p[0] * .12) * dist; q.z = z0 + (tz * (q.desvio || 1) * .95 + p[1] * .12) * dist; empurrar(q, raio); }
  return Math.hypot(q.x - x0, q.z - z0);
}
const VEL = 6.6, virarPara = (g, alvo, k) => { g.rotation.y += Math.atan2(Math.sin(alvo - g.rotation.y), Math.cos(alvo - g.rotation.y)) * k; };
function irAte(x, z, perto1 = .25, chegar = null) { Object.assign(estado, { alvo: { x, z, perto: perto1 }, chegar, parado: 0, menor: 1e9 }); }
function andar(dt) {
  const e = estado; let dx = 0, dz = 0, quer = 0; if (e.dir) { dx = e.dir[0]; dz = e.dir[1]; quer = VEL; }
  else if (e.alvo) { dx = e.alvo.x - e.x; dz = e.alvo.z - e.z; const d = Math.hypot(dx, dz), falta = d - e.alvo.perto; e.parado = d < e.menor - .02 ? 0 : e.parado + dt; e.menor = Math.min(e.menor, d); if (falta <= .02 || e.parado > 1.6) { const f = falta < 2.4 ? e.chegar : null; e.alvo = e.chegar = null; f?.(); } else { dx /= d; dz /= d; quer = Math.min(VEL, Math.max(1.6, falta * 4)); } }
  e.v += (quer - e.v) * (1 - Math.exp(-dt * (quer > e.v ? 6 : 12))); if (e.v < .05) e.v = 0; if (quer) { const x0 = e.x, z0 = e.z, f = caminhar(e, dx, dz, e.v * dt, .5); if (f > .004) e.rumo = Math.atan2(e.x - x0, e.z - z0); if (f < e.v * dt * .2) e.v *= .8; }
  if (e.olhar && !quer) e.rumo = Math.atan2(e.olhar.x - e.x, e.olhar.z - e.z); if (quer) e.olhar = null; virarPara(heroi, e.rumo ?? .35, 1 - Math.exp(-dt * 11));
  heroi.position.set(e.x, chaoEm(e.x, e.z) + .03, e.z); heroPos.value.copy(heroi.position); const va = clamp(e.v / 3.3), f = passada(heroi, dt, e.t, e.v), pe = Math.floor(f / Math.PI);
  if (va > .4 && pe !== ultPasso) { ultPasso = pe; avisar('passo'); const q = pos[iPo++ % pos.length]; q.v = 0; q.s.position.copy(heroi.position).add(_v.set(rr(-.1, .1), .06, 0)); } for (const q of pos) { q.v = Math.min(1, q.v + dt * 1.7); q.s.visible = q.v < 1; q.s.material.opacity = .4 * (1 - q.v); q.s.scale.setScalar(.18 + q.v * .55); q.s.position.y += dt * .22; }
}
/* o piso de pedra do portal e do centro de treinamento é mais alto que a grama */
function chaoEm(x, z) { let y = H(x, z); const d = Math.hypot(x - S.PORTAL.x, z - S.PORTAL.z); if (d < 3.3) y += d < 2.7 ? .42 : .25; for (const i of san.items) if (i.placed && i.kind === 'treino' && i.id !== mao?.id) { const k = Math.hypot(x - i.x, z - i.z); if (k < 3.6) y = H(i.x, i.z) + (i.look.level > 2 ? .36 : .05); } return y; }

/* --- monstros: passeiam, visitam as construções, chegam perto de quem gostam --- */
let bichos = []; const PASSEIO = { radiante: [2.7, 3.2], feliz: [2.2, 4], tranquilo: [1.7, 5.5], saudade: [1.4, 6] };
async function trazerBichos() {
  const vez = ++monta, quer = san.bichos; for (const b of bichos.filter(b => !quer.some(q => q.id === b.id && q.arte === b.o.arte))) { if (b.g) cena.remove(b.g); bichos.splice(bichos.indexOf(b), 1); }
  for (const o of quer) { let b = bichos.find(q => q.id === o.id); if (b) { b.humor = o.humor; b.o = o; continue; }
    b = { id: o.id, o, humor: o.humor, espera: rr(.5, 3), v: 0 }; bichos.push(b); const m = await criarBicho({ ...o, id: o.especie }).catch(() => null); if (!m || !bichos.includes(b)) { if (!m) bichos.splice(bichos.indexOf(b), 1); if (vez !== monta) return; continue; }
    const s = pontoLivre(estado.x, estado.z, 9) || { x: 0, z: 0 }; Object.assign(b, { m, g: m.g, x: s.x, z: s.z, raio: Math.min(1.1, (m.largo || 1.6) * .36), rumo: rnd() * 6 }); m.g.rotation.y = b.rumo; m.g.position.set(s.x, H(s.x, s.z), s.z); cena.add(m.g); if (vez !== monta) return; await folga(); }
  /* quem saiu do passeio solta a memória da pintura */
  const usa = new Set(bichos.map(b => EM_3D[b.o.especie])); for (const n in PELES) if (!usa.has(n)) { const K = PELES[n]; K.g.dispose(); K.m.map.dispose(); K.m.dispose(); delete PELES[n]; delete PROTO[n]; delete ESCULT[n]; }
}
function pontoLivre(x, z, r) { for (let i = 0; i < 14; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, q = { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }; if (dentro(q.x, q.z) < 1.6 || S.inWater(q.x, q.z, 1.4) || obst.some(o => Math.hypot(q.x - o[0], q.z - o[1]) < o[2] + 1.1)) continue; return q; } return null; }
function decidir(b) {
  const d = Math.hypot(b.x - estado.x, b.z - estado.z), k = rnd(); b.fazer = null;
  if (b.humor === 'saudade' && d < 16 && d > 3.4 || b.humor === 'radiante' && k < .22 && d < 14 && d > 4) { b.alvo = { x: estado.x + rr(-1.8, 1.8), z: estado.z + rr(1.2, 2.4) }; b.fazer = 'chamar'; return; }
  const visitas = san.items.filter(i => i.placed && PONTOS[i.kind] && i.id !== mao?.id); if (k > .55 && visitas.length) { const i = pick(visitas), [px, pz, a, f] = pick(PONTOS[i.kind]), [x, z] = girado(i, px, pz); if (!bichos.some(o => o !== b && o.alvo && Math.hypot(o.alvo.x - x, o.alvo.z - z) < 1.2)) { b.alvo = { x, z }; b.fazer = f; b.fim = a + i.turn * Math.PI / 4; return; } }
  if (k > .46) { const w = S.WATERS[0], a = rnd() * 6.283, x = w.x + Math.cos(a) * (w.a + 1.9), z = w.z + Math.sin(a) * (w.b + 1.9); if (dentro(x, z) > 1.4) { b.alvo = { x, z }; b.fazer = 'olhar'; b.fim = Math.atan2(w.x - x, w.z - z); return; } }
  b.alvo = pontoLivre(b.x, b.z, 11);
}
function viver(dt, t) {
  for (const b of bichos) {
    if (!b.g) continue; const [vel, pausa] = PASSEIO[b.humor] || PASSEIO.tranquilo; let v = 0;
    if (b.carinho) { b.rumo = Math.atan2(estado.x - b.x, estado.z - b.z); b.carinho -= dt; if (b.carinho <= 0) { b.carinho = 0; b.espera = 1.5; } }
    else if (b.alvo && !semMovimento) { const dx = b.alvo.x - b.x, dz = b.alvo.z - b.z, d = Math.hypot(dx, dz); b.menor = Math.min(b.menor ?? 1e9, d); b.preso = d > b.menor + .01 || b.andou < .2 ? (b.preso || 0) + dt : 0; if (d < .3 || b.preso > 1.4) { const ok = d < 1.4; b.alvo = null; b.menor = undefined; b.preso = 0; b.espera = pausa * rr(.6, 1.5); if (ok && b.fazer) { if (b.fazer === 'atacar') { b.golpes = 3; b.espera = 4.2; } if (b.fazer === 'chamar') { b.fim = Math.atan2(estado.x - b.x, estado.z - b.z); if (b.humor === 'radiante') b.m.acao?.('vencer'); } if (b.fazer !== 'andar') b.rumo = b.fim ?? b.rumo; if (b.fazer === 'descansar') b.espera = 7; } } else { v = Math.min(vel, d * 2 + .5); const x0 = b.x, z0 = b.z, f = caminhar(b, dx / d, dz / d, v * dt, b.raio); b.andou = f / Math.max(1e-6, v * dt); if (f > .002) b.rumo = Math.atan2(b.x - x0, b.z - z0); } }
    else { b.espera -= dt; if (b.golpes && !b.m.ac && b.espera < 3.6) { b.golpes--; b.m.acao?.('atacar'); } else if (b.humor === 'radiante' && !b.m.ac && rnd() < dt * .07) b.m.acao?.('vencer'); if (b.espera <= 0) decidir(b); }
    /* ninguém fica dentro de ninguém */
    for (const o of bichos) if (o !== b && o.g) { const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz) || .01, m = b.raio + o.raio + .25; if (d < m) { b.x += dx / d * (m - d) * .5; b.z += dz / d * (m - d) * .5; } } { const dx = b.x - estado.x, dz = b.z - estado.z, d = Math.hypot(dx, dz) || .01, m = b.raio + .75; if (d < m) { b.x += dx / d * (m - d); b.z += dz / d * (m - d); empurrar(b, b.raio); } }
    b.v += (clamp(v / 2.6) - b.v) * (1 - Math.exp(-dt * 7)); b.m.v = b.v; virarPara(b.g, b.rumo, 1 - Math.exp(-dt * 6)); b.g.position.set(b.x, chaoEm(b.x, b.z) + .02, b.z); const longe = Math.abs(b.z - estado.z) > 46 || Math.abs(b.x - estado.x) > 40; b.g.visible = !longe; if (!longe) b.m.anima(dt, t);
  }
}
/* carinho: o herói chega perto, os dois se olham e saem corações */
const txCoracao = tela(96, 96, g => { const f = (k, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(48, 84 * k + 48 * (1 - k)); g.bezierCurveTo(48 - 58 * k, 48 + 2 * k, 48 - 36 * k, 48 - 40 * k, 48, 48 - 14 * k); g.bezierCurveTo(48 + 36 * k, 48 - 40 * k, 48 + 58 * k, 48 + 2 * k, 48, 48 + 36 * k); g.fill(); }; f(1.06, '#7a1238'); f(.86, '#ff5a86'); g.fillStyle = '#ffd0de'; g.beginPath(); g.ellipse(34, 36, 7, 10, .6, 0, 7); g.fill(); }, false), coracoes = Array.from({ length: 14 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: txCoracao, transparent: true, depthWrite: false, fog: false })); s.visible = false; s.renderOrder = 25; cena.add(s); return { s, v: 1 }; }); let iCo = 0;
function soltarCoracoes(b, n = 6) { for (let i = 0; i < n; i++) { const c = coracoes[iCo++ % coracoes.length]; c.v = -i * .12; c.p = V3(b.x + rr(-.6, .6), b.g.position.y + (b.m.altura || 2) * .9, b.z + .3); c.k = rnd() * 6; } }
function acariciar(b) { if (!b?.g) return; b.alvo = null; b.carinho = 6; irAte(b.x, b.z, b.raio + 1.15, () => { estado.olhar = b; b.carinho = 2.6; b.m.acao?.('vencer', 2.2); soltarCoracoes(b); heroi.userData.gesto = 1.6; estado.nome = { b, ate: estado.t + 5 }; avisar('carinho', b.id); }); }

/* --- câmera: a mesma da Jornada, fixa, que só acompanha --- */
const camera = new THREE.PerspectiveCamera(52, 1, 1, 400), espaco = { cima: 58, baixo: 64, lado: 0 }, cAlvo = V3(), VISTA = { pe: { fov: 44, inc: 35, dist: 36 }, deitada: { fov: 36, inc: 36, dist: 33 }, frente: 3.4 }; let sobeTela = 0, afasta = 1;
function posicionarCamera(dt) {
  const V = camera.aspect < .8 ? VISTA.pe : VISTA.deitada, a = V.inc * Math.PI / 180, P = mao || estado; afasta += ((arrumando ? 1.18 : 1) - afasta) * (primeira ? 1 : 1 - Math.exp(-dt * 5)); const D = V.dist * afasta; cAlvo.lerp(_w.set(P.x, 1 + H(P.x, P.z) * .5, P.z - (mao ? 1 : VISTA.frente)), primeira ? 1 : 1 - Math.exp(-dt * (mao ? 3 : 6))); camera.fov = V.fov; camera.position.set(cAlvo.x, cAlvo.y + Math.sin(a) * D, cAlvo.z + Math.cos(a) * D); camera.lookAt(cAlvo);
  const al = clamp((espaco.baixo - espaco.cima) / 2 / innerHeight, 0, .24); sobeTela += (al - sobeTela) * (primeira ? 1 : 1 - Math.exp(-dt * 5)); camera.setViewOffset(innerWidth, innerHeight, -espaco.lado / 2, innerHeight * sobeTela, innerWidth, innerHeight); primeira = false; camera.updateMatrixWorld();
  _w.copy(heroi.position); _w.y += 1.5; _w.applyMatrix4(camera.matrixWorldInverse); verHeroi.value.set(_w.x, _w.y, _w.z, mao ? 0 : 1);
}
cena.fog.color.set('#c6eaf2'); cena.background.set('#c6eaf2'); cena.fog.near = LEVE ? 62 : 72; cena.fog.far = LEVE ? 150 : 210; luzCeu.intensity = 1.75; Object.assign(estado, { rumo: .35 });
function passo(dt) {
  estado.t += dt; const t = tempo.value = estado.t; for (const m of aguas) m.uniforms.t.value = t; for (const m of aguasA) m.uniforms.t.value = t; andar(dt); viver(dt, t); for (const f of animar) f(t, dt); for (const f of animaA) f(t, dt);
  if (heroi.userData.gesto > 0) { heroi.userData.gesto -= dt; const { J } = heroi.userData.pessoa, w = Math.min(1, heroi.userData.gesto * 3); J.bracoD.quaternion.slerp(_mao.setFromEuler(_dobra.set(-1.25 + Math.sin(t * 9) * .16, 0, 0)), w); J.anteD.quaternion.slerp(_mao.setFromEuler(_dobra.set(-.25, 0, 0)), w); J.tronco.rotation.x += .16 * w; }
  for (const c of coracoes) { if (c.v >= 1) { c.s.visible = false; continue; } c.v += dt * .62; c.s.visible = c.v > 0; if (c.v > 0) { c.s.position.set(c.p.x + Math.sin(t * 3 + c.k) * .18, c.p.y + c.v * 1.7, c.p.z); c.s.scale.setScalar(.62 * Math.min(1, c.v * 6)); c.s.material.opacity = 1 - smooth(.6, 1, c.v); } }
  if (mao) moverMao(dt); posicionarCamera(dt); rotulos(); particulas.passo(dt);
  const c = _w.set(cAlvo.x, 0, cAlvo.z - (LEVE ? 3 : 6)), g = sombraMeia() * 2 / sombraPx() * 4; c.set(Math.round(c.x / g) * g, 0, Math.round(c.z / g) * g); sol.target.position.copy(c); sol.position.copy(c).addScaledVector(SOLDIR, 95);
}

/* --- arrumar: o que está na mão segue o dedo, com um círculo verde (cabe) ou vermelho (não cabe) --- */
const roda = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7dff8a', transparent: true, opacity: .95, depthTest: false, side: THREE.DoubleSide })), fundoRoda = new THREE.Mesh(new THREE.CircleGeometry(.9, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7dff8a', transparent: true, opacity: .24, depthWrite: false, depthTest: false })); roda.renderOrder = 28; fundoRoda.renderOrder = 27; roda.visible = fundoRoda.visible = false; cena.add(fundoRoda, roda);
function pegar(id) {
  const i = san.items.find(q => q.id === id); if (!i) return false; if (mao) largar(); const s = i.placed ? i : S.freeSpot(san, i.kind, estado.x, estado.z - 2, id) || { x: estado.x, z: estado.z }; mao = { id, i, x: s.x, z: s.z, turn: i.turn, g: new THREE.Group() }; estado.alvo = estado.dir = null;
  const aqui = { ...i, x: 0, z: 0, turn: 0 }; PLANO = true; if (ARVORES.includes(i.kind)) plantarTudo({ [i.kind]: [[0, 0, 0, i.kind === 'arbusto' ? 1.05 : .98, i.id * 1.7, ESP[i.kind].c[i.id % ESP[i.kind].c.length]]] }, mao.g); else { const m = molde(aqui); juntar([[m, base(0, 0, 0)]], mao.g); m.vivo.matrixAutoUpdate = false; m.vivo.matrix.identity(); mao.vivo = m.vivo; } PLANO = false;
  dispor(); if (mao.vivo) mao.g.add(mao.vivo); cena.add(mao.g); const r = S.defOf(i.kind).r; roda.scale.setScalar(r); fundoRoda.scale.setScalar(r); roda.visible = fundoRoda.visible = true; mao.motivo = undefined; moverMao(0); return true;
}
function largar() { if (!mao) return; const g = mao.g; if (mao.vivo) g.remove(mao.vivo); mao = null; descarta(g); roda.visible = fundoRoda.visible = false; dispor(); }
function moverMao(dt) { const m = mao, y = H(m.x, m.z); m.giro = m.giro === undefined ? m.turn * Math.PI / 4 : m.giro + Math.atan2(Math.sin(m.turn * Math.PI / 4 - m.giro), Math.cos(m.turn * Math.PI / 4 - m.giro)) * (1 - Math.exp(-dt * 14)); m.g.position.set(m.x, y + .16, m.z); m.g.rotation.y = m.giro; for (const o of [roda, fundoRoda]) o.position.set(m.x, y + .12, m.z); const motivo = S.blockedBy(san, m.i.kind, Math.round(m.x * 10) / 10, Math.round(m.z * 10) / 10, m.id); if (motivo !== m.motivo) { m.motivo = motivo; for (const o of [roda, fundoRoda]) o.material.color.set(motivo ? '#ff6a5a' : '#7dff8a'); avisar('lugar', motivo); } }
