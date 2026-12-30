/* ===== 7. VIDA: moradores, fumaça, luz, borboletas ===== */
const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
/* o herói: 'Ele' ou 'Ela', a escolha da pessoa (chega pelo endereço e por definir) */
const HEROI = nome => (nome === 'Ela' ? 'Ela' : 'Ele');
const heroi = criarPessoa(HEROI(new URLSearchParams(location.search).get('h'))); heroi.scale.setScalar(1.6); cena.add(heroi); /* um pouco maior que o real, para se ler de longe */
const trocarHeroi = nome => { if (nome && HEROI(nome) !== heroi.userData.nome) heroi.userData.trocar(HEROI(nome)); };
let gente = [];
/* morador parado ao lado da estrada: nome em GENTE3D, chave da fala, giro (sem ele, olha para a estrada) */
/* lugares calmos: menos gente na vila e na cidade (veja EM_CASA em 8povo.js) */ const CALMO = true;
function morador(nome, u, d, diz, giro, r = 'p', op = { leve: true, trabalha: true, depois: true }) { const aj = AJ.gente('morador:' + nome, u, d, r), P = aj.du === undefined ? lado(u, d, r) : aj.a, g = criarPessoa(nome, op); g.scale.setScalar(1.5 * aj.esc); g.position.set(P.x, H(P.x, P.z), P.z); g.rotation.y = (giro ?? olharEstrada(u, d, r)) + aj.giro; mundo.add(g); const q = { g, u: aj.u, d: aj.d, ry0: g.rotation.y, diz, fora: aj.a?.fora, esc: aj.esc }; gente.push(q); AJ.itens.push(Object.assign(aj, { g, n: q, nome, gente: 'morador' })); return q; }
/* poeira dos passos */
const pos = Array.from({ length: 10 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: txFumo, color: '#ecd3a0', transparent: true, depthWrite: false, opacity: 0 })); s.renderOrder = 20; cena.add(s); return { s, v: 1 }; }); let iPo = 0, ultPasso = 0;
function nuvemPontos(n, us, ds, hs, cor, tam, mov) { const a = [], g = new THREE.BufferGeometry(), arr = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const P = lado(rr(...us), rr(...ds)); a.push([P.x, H(P.x, P.z) + rr(...hs), P.z, rnd() * 6]); } g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); const m = new THREE.Points(g, new THREE.PointsMaterial({ map: mov === 'petala' ? tela(64, 64, k => { k.fillStyle = '#fff'; k.beginPath(); k.ellipse(32, 32, 24, 13, .6, 0, 7); k.fill(); }, false) : txFumo, color: cor, size: tam, transparent: true, depthWrite: false })); m.frustumCulled = false; mundo.add(m); animar.push(t => { m.visible = estado.u > us[0] - 60 && estado.u < us[1] + 30; if (!m.visible) return; for (let i = 0; i < n; i++) { const [x, y, z, k] = a[i]; if (mov === 'petala') { const q = ((t * .09 + k) % 1); arr[i * 3] = x + q * 7 + Math.sin(t * 1.3 + k * 5); arr[i * 3 + 1] = y - q * hs[1]; arr[i * 3 + 2] = z + Math.cos(t + k * 3); } else { arr[i * 3] = x + Math.sin(t * .6 + k) * 1.2; arr[i * 3 + 1] = y + Math.sin(t * .9 + k * 2) * .5; arr[i * 3 + 2] = z + Math.cos(t * .5 + k) * 1.2; } } g.attributes.position.needsUpdate = true; }); }
function vida(rg) {
/* fumaça e névoa */

const puffs = []; for (const f of fumaca) for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: txFumo, transparent: true, depthWrite: false, opacity: 0 })); mundo.add(s); puffs.push({ s, f, k: i / 5, v: rnd() }); }
animar.push(t => { for (const p of puffs) { if (Math.abs(p.f.z + estado.u) > 140) { p.s.visible = false; continue; } p.s.visible = true; const q = (t * (p.f.nevoa ? .3 : .14) + p.k) % 1; if (p.f.nevoa) { p.s.position.set(p.f.x + q * 3, p.f.y + q * 2.4, p.f.z + Math.sin(p.v * 9 + q * 3)); p.s.scale.setScalar(2.5 + q * 4); p.s.material.opacity = .55 * Math.sin(q * 3.14); } else { p.s.position.set(p.f.x + q * 1.9 + Math.sin(t + p.k * 9) * .12, p.f.y + q * 4.2, p.f.z + q * .6); p.s.scale.setScalar(.5 + q * 1.9); p.s.material.opacity = .72 * Math.sin(Math.min(1, q * 1.25 + .06) * 3.14); } } });
/* raios de luz do bosque, vaga-lumes, pétalas */
{
  const tx = tela(64, 256, (g, w, h) => { const a = g.createLinearGradient(0, 0, w, 0); a.addColorStop(0, 'rgba(255,246,190,0)'); a.addColorStop(.5, 'rgba(255,246,190,1)'); a.addColorStop(1, 'rgba(255,246,190,0)'); g.fillStyle = a; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-in'; const b = g.createLinearGradient(0, 0, 0, h); b.addColorStop(0, 'rgba(0,0,0,0)'); b.addColorStop(.25, 'rgba(0,0,0,1)'); b.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = b; g.fillRect(0, 0, w, h); }, false);
  for (let i = 0; i < (rg === BOSQUE ? (LEVE ? 26 : 44) : rg === CAMPINA ? 26 : 0); i++) { const P = rg === BOSQUE ? lado(rr(720, 1010), rr(-40, 40)) : lado(rr(290, 376), rr(-9, 9)), mt = new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: .2, fog: false }), m = new THREE.Mesh(new THREE.PlaneGeometry(rr(1, 2.6), 15), mt), k = rnd() * 6; m.position.set(P.x, H(P.x, P.z) + 6, P.z); m.rotation.set(0, rr(-.4, .4), -.5); mundo.add(m); animar.push(t => { mt.opacity = (.17 + .1 * Math.sin(t * .5 + k)) * smooth(3, 12, Math.abs(m.position.z - camera.position.z)); }); }
}
if (rg === CAMPINA) { nuvemPontos(170, [230, 282], [-12, 14], [2, 6], '#ffb3cd', .17, 'petala'); nuvemPontos(80, [288, 384], [-10, 10], [.5, 3.5], '#fdf7a0', .16, 'vaga'); }
if (rg === BOSQUE) nuvemPontos(260, [690, 1020], [-32, 32], [.5, 4], '#fdf7a0', .17, 'vaga');
if (rg === MONTANHA) nuvemPontos(300, [1310, 1480], [-22, 22], [1, 9], '#ffffff', .13, 'petala');
/* brilho dos cristais */
{ const tx = tela(128, 128, g => { const q = g.createRadialGradient(64, 64, 2, 64, 64, 62); q.addColorStop(0, 'rgba(200,250,255,.95)'); q.addColorStop(.3, 'rgba(110,215,255,.45)'); q.addColorStop(1, 'rgba(90,200,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }, false); for (const [p, s, quente] of BRILHO) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: quente ? '#ffb45a' : '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.copy(p); mundo.add(m); animar.push(t => m.scale.setScalar(s * (1 + .13 * Math.sin(t * 2 + p.x)))); } }
/* borboletas e pássaros */
{
  const asa = (w, h) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -h, w, 0, -h * 1.2, w * .8, 0, 0, 0, 0, -h, w * .8, 0, 0, 0, 0, h * .4, 0, 0, h * .4, w * .8, 0, 0, w * .7, 0, h, 0, 0, h * .4, w * .7, 0, h, 0, 0, h], 3)); return g; };
  const bicho = (cor, w, h, f) => { const g = new THREE.Group(), mt = new THREE.MeshBasicMaterial({ color: cor, side: THREE.DoubleSide }), a = new THREE.Mesh(asa(w, h), mt), b = new THREE.Mesh(asa(w, h), mt); b.scale.x = -1; g.add(a, b); mundo.add(g); animar.push(t => { const q = Math.sin(t * f + w * 99) * 1.05; a.rotation.z = q; b.rotation.z = -q; }); return g; };
  for (let i = 0; i < (rg === MONTANHA ? 4 : rg === CIDADE ? 8 : 18); i++) { const u = rg === CAMPINA ? rr(10, 500) : rg === CIDADE ? rr(550, 700) : rg === BOSQUE ? rr(690, 1040) : rr(1000, 1200), P = lado(u, rr(-5, 5)), k = rnd() * 9, y = H(P.x, P.z), g = bicho(pick(['#ffd23f', '#6db7ff', '#ff8d5c', '#ffffff']), .075, .058, 15 + i * .3); animar.push(t => { const a = t * .5 + k; g.position.set(P.x + Math.sin(a) * 2.2, y + 1.2 + Math.sin(t * 1.7 + k) * .4, P.z + Math.sin(a * 1.4) * 2.2); g.rotation.y = a * 1.3; }); }
  for (let i = 0; i < 9; i++) { const g = bicho('#4b5d7d', 1, .28, 5 + i * .23), k = i * .7; animar.push(t => { const a = t * .1 + (i < 5 ? 0 : 3) + k * .06; g.position.set(camera.position.x + Math.sin(a) * (60 + k * 4), 34 + i * 1.3 + Math.sin(t + k) * 1, -estado.u - 70 + Math.cos(a) * 38 + k * 3); g.rotation.y = a + Math.PI / 2; }); }
}
if (rg === CAMPINA) {
morador('Taverneiro', 80.5, 6, 'taverneiro');
morador('Fazendeiro', 49, 6.7, 'fazendeiro');
if (!CALMO) morador('FeiranteRuiva', 189.5, 8.3, 'feirante');
if (!CALMO) morador('FeiranteMoreno', 184, 8.2, 'feirante');
morador('Costureira', 198, -6, 'costureira', 1);
morador('MoradoraColina', 441, -5.6, 'luar');
}
if (rg === CIDADE) { morador('Vizinho', 556, 5.4, 'vizinha'); if (!CALMO) morador('Vizinha', 626, -5.4, 'vizinha');
}
if (rg === BOSQUE) morador('AvoLenhador', 899.5, 7.2, 'avoLenhador');
if (rg === MONTANHA) { morador('MineiroVila', 1070, -5.6, 'mineiro'); morador('MoradorMontanha', 1086, 5.8, 'moradora'); }
}
