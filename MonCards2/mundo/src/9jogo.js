/* ===== 9. A JORNADA: regiões, câmera, caminhada, paradas e falas ===== */
const estado = { u: 0, d: .15, r: 'p', v: 0, olha: 1, giro: 0, t: 0, rota: [], aoChegar: null }, cAlvo = V3(), _v = V3(), _a = new THREE.Color();
let primeira = true, ocupado = false, quadro = 0, pressa = 1, longes = [], contornos = [], regiaoPronta = -1, marcos = {};
const parada = id => E(id).u - (temLuta(id) ? 4.6 : tipoDe(id) === 'story' ? .4 : 2.2);
/* --- regiões: só a atual fica montada --- */
function descarta(g) { g.traverse(o => { o.userData.fim?.(); if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.geometry.userData.fixa && !o.isSprite) o.geometry.dispose(); if (o.isSprite) o.material.dispose(); if (o.skeleton) o.skeleton.dispose(); }); }
async function montarRegiao(k) {
  if (regiaoPronta === k) return; if (regiaoPronta >= 0) descarta(mundo); esquecerPeles(); regiaoPronta = -1; cena.remove(mundo); RG = REGIOES[k]; _s = 20261228 + k * 77; folgaEm = performance.now();
  mundo = new THREE.Group(); cena.add(mundo); animar = []; aguas = []; fumaca = []; BRILHO = []; BAND = []; BLOQ = new Map(); gente = []; copas = []; grupoPerto = []; TRIGO = []; marcos = {}; listaArv = {}; portalEm = null; ordem = 1; calar(); for (const t in ESP) listaArv[t] = [];
  for (const e of ETAPAS) if (regiaoDe(e.id) === k) { const P = lado(e.u, 0, e.r); bloquear(P.x, P.z, temLuta(e.id) ? 6.6 : 4); }
  await terreno(RG.de, RG.ate);
  if (k === CAMPINA) { estradas0(); await campina(); await arvoresCampina(); await pedrasSoltas(-20, 530, 170); pedrasMargem(); }
  if (k === CIDADE) { await cidade(); await arvoresCampina(); }
  if (k === BOSQUE) { await bosque(); await arvoresBosque(); await pedrasSoltas(690, 1050, 150); }
  if (k === MONTANHA) { await montanha(); await arvoresMontanha(); await pedrasSoltas(1000, 1330, 190); }
  await folga(); bandeiras(); L.fechar(mundo, contMundo); await arvores(); await relva(Math.max(-14, RG.de + 10), Math.min(RG.ate - 30, 1330)); await folga(); vida(k); await folga(); montarMarcos(k); await povoar(k);
  mundo.traverse(o => { if (o.isSprite || o.isPoints) o.renderOrder = 20; }); for (const id in marcos) marcos[id].placa.renderOrder = 30; /* senão a pintura do chão é desenhada por cima dos cartões */
  mundo.traverse(o => { if (o.isMesh && o.geometry && !o.isInstancedMesh && !o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); }); mundo.updateMatrixWorld(true);
  contornos = mundo.children.filter(o => o.isMesh && o.material === contMundo); longes = copas.map(o => ({ o, s: o.boundingSphere })); for (const o of mundo.children) if (o.isMesh && !o.isInstancedMesh && o.material !== contMundo && (o.userData.lote || o.material.isMeshLambertMaterial)) longes.push({ o, s: o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld) });
  quadro = 0; regiaoPronta = k; primeira = true;
}
/* --- câmera fixa, de cima: nunca gira, só acompanha o herói. "espaco" é o que os painéis do jogo cobrem, em pixels --- */
const camera = new THREE.PerspectiveCamera(52, 1, 1, 400), espaco = { cima: 58, baixo: 64, lado: 0 }; let sobeTela = 0;
const VISTA = { pe: { fov: 44, inc: 35, dist: 38 }, deitada: { fov: 36, inc: 36, dist: 34 }, frente: 5 };
function posicionarCamera(dt) {
  const V = camera.aspect < .8 ? VISTA.pe : VISTA.deitada, a = V.inc * Math.PI / 180, P = heroi.position, y = pisar(estado.u) + 1; cAlvo.lerp(_v.set(P.x, y, P.z - VISTA.frente), primeira ? 1 : 1 - Math.exp(-dt * 6)); camera.fov = V.fov;
  camera.position.set(cAlvo.x, cAlvo.y + Math.sin(a) * V.dist, cAlvo.z + Math.cos(a) * V.dist); camera.lookAt(cAlvo);
  const al = clamp((espaco.baixo - espaco.cima) / 2 / innerHeight, 0, .24); sobeTela += (al - sobeTela) * (primeira ? 1 : 1 - Math.exp(-dt * 5)); camera.setViewOffset(innerWidth, innerHeight, -espaco.lado / 2, innerHeight * sobeTela, innerWidth, innerHeight); primeira = false;
  camera.updateMatrixWorld(); _v.copy(P); _v.y += 1.5; _v.applyMatrix4(camera.matrixWorldInverse); verHeroi.value.set(_v.x, _v.y, _v.z, 1);
}
/* clima: [distância na estrada, neblina, sol, força do sol, luz do céu, força] */
const CLIMA = [[0, '#c3e8f5', '#fff0cc', 2.7, '#d6ecff', 1.75], [225, '#c9eaf5', '#fff2d4', 2.7, '#d9eeff', 1.75], [280, '#cdeadf', '#fff0c4', 2.7, '#dcf2e6', 1.6], [305, '#b7dba0', '#fff0b0', 2.6, '#cfeeb4', 1.45], [365, '#bfe0b0', '#fff2bc', 2.6, '#d3efc4', 1.5], [388, '#c6eaf2', '#fff2d2', 2.75, '#dcf1ff', 1.8], [470, '#d4e9f2', '#ffeabf', 2.8, '#dcebff', 1.7], [620, '#d8eaf2', '#ffecc6', 2.8, '#e0ecff', 1.7], [690, '#cfeadc', '#fff0c4', 2.7, '#daf1e2', 1.6], [730, '#b9dda6', '#fff0b4', 2.6, '#d0eeb8', 1.5], [960, '#b4d8ac', '#ffeeb4', 2.55, '#cdebbf', 1.45], [1030, '#c9e4e8', '#fff0cf', 2.7, '#dcefff', 1.7], [1200, '#cfe2f2', '#fff2dc', 2.75, '#e0ecff', 1.75], [1340, '#dfeafa', '#fff6ea', 2.85, '#e9f1ff', 1.8], [1470, '#e6ecfb', '#fff0dc', 2.85, '#eaeeff', 1.8]];
function clima() {
  const u = estado.u; let i = 0; while (i < CLIMA.length - 2 && CLIMA[i + 1][0] < u) i++; const a = CLIMA[i], b = CLIMA[i + 1], t = smooth(a[0], b[0], u), c = (o, k) => o.set(a[k]).lerp(_a.set(b[k]), t);
  c(cena.fog.color, 1); cena.background.copy(cena.fog.color); c(sol.color, 2); sol.intensity = mix(a[3], b[3], t); c(luzCeu.color, 4); luzCeu.intensity = mix(a[5], b[5], t); cena.fog.near = LEVE ? 62 : 70; cena.fog.far = LEVE ? 165 : 230;
}
/* --- caminhada --- */
const mesmo = (r1, r2, u) => Math.abs(desl(r1, u) - desl(r2, u)) < .02;
function planejar(id) { const a = estado.r, b = E(id).r || 'p', ua = estado.u, ub = parada(id); if (a === b) return [[a, ub]]; if (mesmo(a, b, ua)) return [[b, ub]]; if (mesmo(a, b, ub)) return [[a, ub], [b, ub]]; const R = ROTAS[a]; if (R.solto) return [[a, R.a - 1], [b, ub]]; return null; }
const VELC = 7.4; let companheiro = null;
function chegarDireto(id) { estado.r = E(id).r || 'p'; estado.u = parada(id); estado.v = 0; estado.olha = 1; estado.giro = 0; estado.rota = []; estado.d = .15; heroi.rotation.y = lado(estado.u, 0, estado.r).frente; primeira = true; if (companheiro) companheiro.lag = null; }
const virarPara = (g, alvo, k) => { g.rotation.y += Math.atan2(Math.sin(alvo - g.rotation.y), Math.cos(alvo - g.rotation.y)) * k; };
function passo(dt) {
  const e = estado; e.t += dt; tempo.value = e.t; for (const m of aguas) m.uniforms.t.value = e.t;
  let alvoV = 0; if (e.rota.length) { const [r, ub] = e.rota[0]; e.r = r; const falta = ub - e.u; if (Math.abs(falta) < .06) { e.rota.shift(); if (!e.rota.length) { e.v *= .3; pressa = 1; const f = e.aoChegar; e.aoChegar = null; if (f) f(); } } else { e.olha = Math.sign(falta); alvoV = Math.min(VELC * pressa, Math.max(.9, (e.rota.length > 1 ? 9 : Math.abs(falta)) * 2.1)); } }
  if (!e.rota.length && !e.v) e.olha = 1; e.v += (alvoV - e.v) * (1 - Math.exp(-dt * (alvoV > e.v ? 2.6 : 9))); if (e.v < .02) e.v = 0;
  const gd = e.olha > 0 ? 0 : 1; e.giro += (gd - e.giro) * (1 - Math.exp(-dt * 7)); const vira = 1 - 2 * Math.abs(e.giro - gd) * .8; if (e.rota.length) { const ub = e.rota[0][1], du = e.v * Math.max(0, vira) * dt / Math.hypot(1, rdx(e.u, e.r)); e.u = e.olha > 0 ? Math.min(ub, e.u + du) : Math.max(ub, e.u - du); }
  const P = lado(e.u, e.d, e.r); heroi.position.set(P.x, Math.max(pisar(e.u), H(P.x, P.z)) + .03, P.z); virarPara(heroi, P.frente + e.giro * Math.PI, 1 - Math.exp(-dt * 10)); heroPos.value.copy(heroi.position);
  const va = clamp(e.v / 3.3), f = passada(heroi, dt, e.t, e.v), noChao = Math.floor(f / Math.PI); if (va > .4 && noChao !== ultPasso) { ultPasso = noChao; avisar('passo'); const q = pos[iPo++ % pos.length]; q.v = 0; q.s.position.copy(heroi.position).add(V3(rr(-.1, .1), .06, 0)); }
  for (const q of pos) { q.v = Math.min(1, q.v + dt * 1.7); q.s.visible = q.v < 1; q.s.material.opacity = .5 * (1 - q.v); q.s.scale.setScalar(.18 + q.v * .6); q.s.position.y += dt * .22; }
  if (companheiro) { const c = companheiro, au = e.u - 1.35 * (e.olha > 0 ? 1 : -1); if (!c.lag) c.lag = { u: au, d: -1.35 - Math.max(0, (c.largo || 0) - 1.4) * .45 }; c.lag.u += (au - c.lag.u) * (1 - Math.exp(-dt * 5)); const Q = lado(c.lag.u, c.lag.d, e.r); c.g.position.set(Q.x, Math.max(pisar(c.lag.u), H(Q.x, Q.z)) + .02, Q.z); c.v += (clamp(e.v / 3) - c.v) * (1 - Math.exp(-dt * 6)); virarPara(c.g, Q.frente + e.giro * Math.PI, 1 - Math.exp(-dt * 8)); c.anima(dt, e.t); }
  for (const m of gente) { m.g.visible = Math.abs(m.u - e.u - 5) < (LEVE ? 34 : 46); if (!m.g.visible) continue; const k = m.g.userData; k.perto = mix(k.perto || 0, Math.hypot(m.g.position.x - heroi.position.x, m.g.position.z - heroi.position.z) < 9 ? 1 : 0, 1 - Math.exp(-dt * 4)); k.acao = conversa.quem === m ? 'falar' : null; aosPoucos(m.g, dt, q => k.anim(q, e.t, 0)); if (k.perto > .02) { let df = Math.atan2(heroi.position.x - m.g.position.x, heroi.position.z - m.g.position.z) - m.ry0; df = Math.atan2(Math.sin(df), Math.cos(df)); m.g.rotation.y = m.ry0 + df * k.perto; } }
  povoPasso(dt, e.t); for (const f2 of animar) f2(e.t, dt); posicionarCamera(dt); clima(); atualizarMarcos(dt); aliviarGente(); falasPasso(dt); particulas.passo(dt);
  if ((quadro++ & 7) === 0) { for (const id in marcos) trazerGuarda(marcos[id]); aoLonge(); }
  seguirSol(P.x, pisar(e.u), P.z - (LEVE ? 7 : 11));
}
/* o que está longe não é desenhado, e as árvores longe têm menos folhas */
function aoLonge() {
  const cam = camera.position, fl = cena.fog.far; for (const m of grupoPerto) { if (!m.boundingSphere) m.computeBoundingSphere(); m.visible = m.boundingSphere.center.distanceTo(cam) < m.boundingSphere.radius + (LEVE ? 60 : 90); } for (const m of contornos) m.visible = m.geometry.boundingSphere.center.distanceTo(cam) < m.geometry.boundingSphere.radius + (LEVE ? 50 : 90); for (const q of longes) q.o.visible = q.s.center.distanceTo(cam) < q.s.radius + fl;
  for (const a of copas) { const d = Math.abs(a.userData.z - cam.z); a.geometry = a.userData.l || d > (LEVE ? 20 : 75) ? (d > (LEVE ? 62 : 170) ? a.userData.g[2] : a.userData.g[1]) : a.userData.g[0]; }
}
function seguirSol(x, y, z) { const c = _v.set(x, y, z), g = sombraMeia() * 2 / sombraPx() * 4; c.set(Math.round(c.x / g) * g, Math.round(c.y / g) * g, Math.round(c.z / g) * g); sol.target.position.copy(c); sol.position.copy(c).addScaledVector(SOLDIR, 95); }
/* --- quem acompanha e quem guarda as paradas (criarBicho está em 8bichos.js) --- */
/* ao trocar de região, solta da memória os monstros que ficaram para trás */
function esquecerPeles() { const fica = [companheiro?.especie, jogo.companheiro?.id].map(id => EM_3D[id]); for (const n in PELES) if (!fica.includes(n)) { const K = PELES[n]; K.g.dispose(); K.m.map.dispose(); K.m.dispose(); delete PELES[n]; delete PROTO[n]; delete ESCULT[n]; } }
let pedido = 0; async function trazerCompanheiro(o) { const n = ++pedido; if (companheiro && o && companheiro.id === o.id + o.arte) return; const novo = o ? await criarBicho(o).catch(() => null) : null; if (n !== pedido) return; if (companheiro) cena.remove(companheiro.g); companheiro = novo; if (novo) { novo.id = o.id + o.arte; novo.especie = o.id; novo.lag = null; novo.g.rotation.y = heroi.rotation.y; cena.add(novo.g); } }
/* só carrega quem está perto; passo() chama de novo enquanto o herói anda */
async function trazerGuarda(m) { const id = m.id, o = jogo.guardas[id], chave = o && !feita(id) ? o.id : ''; if ((m.chave || '') === chave || (chave && !m.guarda && Math.abs(E(id).u - estado.u) > 85)) return; m.chave = chave; if (m.guarda) { mundo.remove(m.guarda.g); m.guarda = null; } if (!chave) return; const chefe = tipoDe(id) === 'boss', e = E(id), Q = lado(e.u + (chefe ? 4 : 2.9), -.3, e.r), b = await criarBicho(o, chefe).catch(() => null); if (!b || marcos[id] !== m || m.chave !== chave) return; b.g.position.set(Q.x, H(Q.x, Q.z) + .06, Q.z); b.g.rotation.y = Q.frente + Math.PI; mundo.add(b.g); m.guarda = b; }
/* --- paradas: cartão com o símbolo, arena, baú, ovo e pessoas --- */
const ICONES = { fight: g => { for (const s of [-1, 1]) { g.save(); g.translate(128, 122); g.rotate(s * .72); g.fillStyle = '#5a6478'; g.beginPath(); g.moveTo(-14, 30); g.lineTo(-14, -66); g.lineTo(0, -88); g.lineTo(14, -66); g.lineTo(14, 30); g.fill(); g.fillStyle = '#e9eef8'; g.fillRect(-9, -64, 9, 94); g.fillStyle = '#b9c3d6'; g.fillRect(0, -64, 9, 94); g.fillStyle = '#d9962b'; g.fillRect(-30, 28, 60, 13); g.fillStyle = '#7a4526'; g.fillRect(-7, 41, 14, 28); g.fillStyle = '#d9962b'; g.beginPath(); g.arc(0, 74, 11, 0, 7); g.fill(); g.restore(); } }, chest: g => { g.fillStyle = '#5a3a2a'; rrect(g, 62, 66, 132, 112, 20); g.fill(); g.fillStyle = '#c9702f'; rrect(g, 72, 76, 112, 40, 14); g.fill(); g.fillRect(72, 122, 112, 46); g.fillStyle = '#f2bd45'; g.fillRect(114, 104, 28, 38); g.fillStyle = '#5a3a2a'; g.beginPath(); g.arc(128, 120, 6, 0, 7); g.fill(); }, egg: g => { g.fillStyle = '#f6e6c4'; g.beginPath(); g.ellipse(128, 126, 48, 62, 0, 0, 7); g.fill(); g.strokeStyle = '#8a6a3a'; g.lineWidth = 7; g.stroke(); g.fillStyle = '#8bb545'; for (const [x, y, r] of [[108, 98, 14], [148, 118, 17], [116, 150, 15], [146, 160, 9]]) { g.beginPath(); g.ellipse(x, y, r, r * 1.2, .4, 0, 7); g.fill(); } }, story: g => { g.fillStyle = '#0a3563'; rrect(g, 62, 76, 132, 80, 24); g.fill(); g.beginPath(); g.moveTo(96, 150); g.lineTo(90, 188); g.lineTo(128, 152); g.fill(); g.fillStyle = '#ffe2a0'; for (const x of [98, 128, 158]) { g.beginPath(); g.arc(x, 116, 10, 0, 7); g.fill(); } }, coroa: g => { g.fillStyle = '#c8312f'; g.beginPath(); g.moveTo(66, 168); g.lineTo(58, 84); g.lineTo(98, 118); g.lineTo(128, 66); g.lineTo(158, 118); g.lineTo(198, 84); g.lineTo(190, 168); g.fill(); g.fillStyle = '#fff3a0'; for (const [x, y] of [[58, 82], [128, 64], [198, 82]]) { g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); } }, feito: g => { g.strokeStyle = '#3f9a3c'; g.lineWidth = 28; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(78, 128); g.lineTo(114, 162); g.lineTo(180, 88); g.stroke(); } };
const iconeDe = t => t === 'training' ? 'fight' : t === 'tournament' || t === 'boss' ? 'coroa' : t;
const txMarco = {}; function marcoTx(ic, n) { const k = ic + n; return txMarco[k] || (txMarco[k] = tela(256, 300, (g, w) => { const hex = (m, c) => { g.fillStyle = c; g.beginPath(); for (const [x, y] of [[.5, 0], [1, .24], [1, .76], [.5, 1], [0, .76], [0, .24]]) g.lineTo(m + x * (w - 2 * m), m + y * (250 - 2 * m)); g.fill(); }; hex(4, '#6b4316'); hex(9, '#f2bd45'); hex(17, '#ffe2a0'); hex(23, '#c98a22'); hex(30, '#fdf1d6'); ICONES[ic](g); g.fillStyle = '#6b4316'; g.beginPath(); g.arc(128, 258, 40, 0, 7); g.fill(); g.fillStyle = '#041a35'; g.beginPath(); g.arc(128, 258, 34, 0, 7); g.fill(); g.fillStyle = '#ffe2a0'; g.font = 'italic 800 46px "Barlow Condensed",Impact,sans-serif'; g.textAlign = 'center'; g.fillText(n, 126, 274); }, false)); }
const txArena = tela(512, 512, (g, w) => { const f = k => { g.beginPath(); for (let a = 0; a < 6.3; a += .05) { const r = (238 + 8 * Math.sin(a * 7) + 6 * Math.sin(a * 17 + 1)) * k; g.lineTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r); } g.closePath(); }; g.fillStyle = 'rgba(120,110,40,.35)'; f(1.05); g.fill(); g.fillStyle = '#dcb878'; f(1); g.fill(); g.save(); g.clip(); for (let i = 0; i < 160; i++) { g.fillStyle = pick(['rgba(250,226,170,.5)', 'rgba(190,146,88,.3)', 'rgba(236,204,144,.5)']); g.beginPath(); g.ellipse(rr(0, w), rr(0, w), rr(14, 50), rr(5, 16), 0, 0, 7); g.fill(); } g.restore(); g.strokeStyle = 'rgba(255,226,150,.95)'; g.lineWidth = 9; g.beginPath(); g.arc(256, 256, 196, 0, 7); g.stroke(); g.beginPath(); g.moveTo(66, 256); g.lineTo(446, 256); g.stroke(); g.beginPath(); g.arc(256, 256, 40, 0, 7); g.stroke(); }, false);
function fazerBau(t) { const c = [['#b5662f', '#5a5464', '#3f3a48'], ['#3f6fc4', '#cfd8ea', '#8f9bb8'], ['#a01f2e', '#f2bd45', '#c98a22']][t], g = new THREE.Group(), tam = new THREE.Group(), f = (gr, fn) => { const l = new Lote(); l.semRegiao = 1; fn(l.em(null)); l.fechar(gr, contMon); }; f(g, p => { p(M.tabua, caixa(1.3, .62, .85), 0, .36, 0, c[0]); for (const x of [-.6, 0, .6]) p(M.liso, caixa(.12, .68, .9), x, .36, 0, c[1]); for (const y of [.08, .64]) p(M.liso, caixa(1.36, .1, .91), 0, y, 0, c[1]); for (const x of [-.56, .56]) for (const z of [-.36, .36]) p(M.liso, bola(.1, 8), x, .05, z, c[2]); }); f(tam, p => { const q = new THREE.CylinderGeometry(.43, .43, 1.3, 16, 1, false, 0, Math.PI); p(M.tabua, q, 0, 0, .43, c[0], [0, 0, Math.PI / 2]); for (const x of [-.6, 0, .6]) p(M.liso, new THREE.CylinderGeometry(.46, .46, .12, 16, 1, false, 0, Math.PI), x, 0, .43, c[1], [0, 0, Math.PI / 2]); p(M.liso, caixa(.24, .3, .1), 0, -.04, .9, c[1]); p(M.liso, new THREE.OctahedronGeometry(.09), 0, 0, .97, t === 2 ? '#ff4a5a' : t ? '#6fd8ff' : '#f2bd45'); if (t === 2) for (const x of [-.16, 0, .16]) p(M.liso, lam(.22, .1, .05, 0, ['#f2bd45', '#fff0a8']), x, .43, .43, '#fff', [0, 0, x * -1.5]); }); tam.position.set(0, .68, -.43); g.add(tam); g.scale.setScalar(1.15); return { g, tam }; }
function fazerOvo() { const g = new THREE.Group(), l = new Lote(); l.semRegiao = 1; const p = l.em(null), q = new THREE.SphereGeometry(.55, 26, 20), a = q.attributes.position, c = [], k1 = C('#f3deb4'), k2 = C('#8bb545'), k3 = C('#e2c48e'), t = new THREE.Color(); for (let i = 0; i < a.count; i++) { const y = a.getY(i) / .55, x = a.getX(i), z = a.getZ(i), s = 1 - .2 * Math.max(0, y); a.setXYZ(i, x * s, a.getY(i) * 1.28, z * s); t.copy(k1).lerp(k3, smooth(.5, .6, noise(x * 3 + y * 5, z * 3))); t.lerp(k2, smooth(.6, .64, noise(x * 6 + 3, y * 3.2 + z * 6))); c.push(t.r, t.g, t.b); } q.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); q.computeVertexNormals(); p(M.liso, q, 0, .72, 0, '#fff'); l.fechar(g, contMon); const n = new Lote(); n.semRegiao = 1; const v = n.em(null); for (let i = 0; i < 22; i++) { const b = i / 22 * 6.283; v(M.liso, tubo([[-.4, 0, 0], [0, .08, .05], [.4, 0, 0]], () => .045, 6, 5), Math.cos(b) * .52, .1 + (i % 3) * .07, Math.sin(b) * .52, pick(['#b98250', '#a5713c', '#d2a15f']), [rr(-.3, .3), -b + Math.PI / 2 + rr(-.2, .2), rr(-.2, .2)]); } const ninho = new THREE.Group(); n.fechar(ninho, contMon); return { g, ninho }; }
/* os cinco da história, com o nome da escultura */
const PESSOAS = { Lina: 'Lina', Toby: 'Toby', Bento: 'Bento', 'Faísca': 'Faisca', Isaac: 'Isaac' };
function pessoa(q, u, d, giro, r) { const m = morador(PESSOAS[q], u, d, q === 'Isaac' ? null : PESSOAS[q].toLowerCase(), giro, r, {}); m.nome = q; return m; }
function montarMarcos(k) {
  for (const e of ETAPAS) {
    if (regiaoDe(e.id) !== k) continue; const id = e.id, tipo = tipoDe(id), m = { id }, r = e.r || 'p', P = lado(e.u, 0, r), y = H(P.x, P.z); marcos[id] = m;
    if (['training', 'fight'].includes(tipo)) remendo(P.x, P.z, 12.4, 12.4, P.frente, matDecalque(txArena, e.u > 1330 ? '#f2f0ff' : '#ffffff'), .075, 12, 12);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false })); s.center.set(.5, 0); m.placa = s; m.pos = V3(P.x, y, P.z); mundo.add(s);
    const an = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.35, 40), new THREE.MeshBasicMaterial({ color: '#ffd86a', transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide })); an.rotation.x = -Math.PI / 2; an.position.set(P.x, pisar(e.u) + .13, P.z); mundo.add(an); m.anel = an;
    if (tipo === 'chest') { m.obj = fazerBau(id === 31 ? 2 : id === 3 ? 0 : 1); const Q = lado(e.u + 1.1, 2.3, r); m.obj.g.position.set(Q.x, H(Q.x, Q.z), Q.z); m.obj.g.rotation.y = Q.frente + Math.PI + .5; mundo.add(m.obj.g); m.ab = feita(id) ? 1 : 0; }
    if (tipo === 'egg') { m.obj = fazerOvo(); const Q = lado(e.u + 1.2, 2.2, r); for (const g of [m.obj.g, m.obj.ninho]) { g.position.set(Q.x, H(Q.x, Q.z), Q.z); mundo.add(g); } }
    trazerGuarda(m);
  }
  /* as pessoas da história esperam ao lado da estrada, nunca no lugar do herói ou do companheiro */
  const gente1 = [[['Lina', 14.6, -4.6], ['Lina', 45.4, -5.2], ['Bento', 234.4, -5], ['Bento', 265, -4], ['Faísca', 328, -5.2], ['Lina', 427, -5.2]], [['Lina', 679.4, -3]], [['Faísca', 1013.4, -3.2], ['Bento', 1013.2, 3]], [['Toby', 1420, 3.6]]][k];
  for (const [n, u, d] of gente1) pessoa(n, u, d);
  if (k === CIDADE) { let i = 0; for (const n of ['Toby', 'Lina', 'Bento', 'Faísca', ...(feita(8) ? ['Isaac'] : [])]) { const a = pessoa(n, 604 + (i % 2) * 1.1, 2.2 + i * 1.7, null); a.g.rotation.y = a.ry0 = Math.PI * .08 - .5; i++; } }
}
/* nome da parada, em texto nítido, embaixo do cartão */
let postas = []; const _portal = V3(); const nomes = {}, marcasEl = document.getElementById('marcas');
/* no alto, à direita, fica o botão do portal (js/santuario.js): nome e fala param antes dele */
const ateOndeVai = (y, meia) => Math.max(meia, innerWidth - meia - (y < espaco.cima + 112 ? 86 : 0));
function nomeParada(m, mostra, ok, prox) {
  const id = m.id; let d = nomes[id]; if (!mostra) { if (d) d.hidden = true; return; } if (!d) { d = nomes[id] = document.createElement('div'); d.className = 'marca'; marcasEl.appendChild(d); } if (d.textContent !== jogo.nomes[id]) { d.textContent = jogo.nomes[id] || ''; d.larg = 0; }
  _v.set(m.pos.x, m.pos.y + 2.7, m.pos.z).project(camera); const x = (_v.x + 1) / 2 * innerWidth, y = (1 - _v.y) / 2 * innerHeight, topo = espaco.cima + 8, alem = prox && id !== 'portal' && E(id).u > estado.u + 4 && (_v.z > 1 || y < topo); d.classList.toggle('longe', alem); d.classList.toggle('prox', prox); d.classList.toggle('feita', ok); d.style.zIndex = prox ? 2 : 1; d.hidden = !alem && (_v.z > 1 || y < topo || y > innerHeight - espaco.baixo || x < 0 || x > innerWidth); if (d.hidden) return;
  const mx = (d.larg = d.larg || d.offsetWidth) / 2 + 10, cy = alem ? topo : y, cx = clamp(_v.z > 1 ? innerWidth / 2 : x, mx, ateOndeVai(cy, mx)); if (postas.some(q => Math.abs(q[0] - cx) < q[2] + mx - 12 && Math.abs(q[1] - cy) < 34)) { d.hidden = true; return; } postas.push([cx, cy, mx]); d.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px) translate(-50%,0)`;
}
function atualizarMarcos(dt) {
  for (const id in nomes) if (id !== 'portal' && !marcos[id]) nomes[id].hidden = true;
  postas = []; if (portalEm) nomeParada({ id: 'portal', pos: _portal.copy(portalEm).setY(portalEm.y - 2.7) }, true, false, true); else if (nomes.portal) nomes.portal.hidden = true;
  let perto1 = null; if (!estado.rota.length) for (const id in marcos) if (!feita(+id) && aberta(+id) && +id !== jogo.atual) { const q = Math.abs(E(+id).u - estado.u); if (perto1 === null || q < perto1) perto1 = q; }
  for (const k of Object.keys(marcos).sort((a, b) => (aberta(+b) && !feita(+b)) - (aberta(+a) && !feita(+a)))) { /* as abertas primeiro: nome que cairia em cima de outro não aparece */
    const m = marcos[k], id = +k, ok = feita(id), lib = aberta(id), indo = estado.rota.length > 0 && estado.destino === id, prox = indo || (lib && !ok), dist = Math.abs(E(id).u - estado.u), aqui = jogo.atual === id && !estado.rota.length;
    m.placa.visible = dist < 130 && dist > 9 && !aqui; nomeParada(m, m.placa.visible && (indo || (prox ? dist <= (perto1 ?? 0) + 40 : dist < 70)), ok, prox);
    if (m.placa.visible) { const tx = marcoTx(ok ? 'feito' : iconeDe(tipoDe(id)), id); if (m.placa.material.map !== tx) { m.placa.material.map = tx; m.placa.material.needsUpdate = true; } const c = prox ? 2.3 : 1.7; m.placa.scale.set(1.25 * c, 1.46 * c, 1); m.placa.position.set(m.pos.x, m.pos.y + 3 + (m.guarda ? m.guarda.altura * .5 : 0) + Math.sin(estado.t * 2 + id) * .12, m.pos.z); m.placa.material.color.set(lib || ok ? '#ffffff' : '#aab2c2'); }
    m.anel.visible = prox && dist < 70 && !aqui && !m.guarda; if (m.anel.visible) { m.anel.scale.setScalar(1 + .12 * Math.sin(estado.t * 3)); m.anel.material.opacity = .55 + .3 * Math.sin(estado.t * 3); }
    if (m.guarda) { m.guarda.g.visible = dist < (LEVE ? 48 : 75); if (m.guarda.g.visible) aosPoucos(m.guarda.g, dt, q => m.guarda.anima(q, estado.t)); }
    if (m.obj && m.obj.tam) { m.ab += ((ok ? 1 : 0) - m.ab) * (1 - Math.exp(-dt * 5)); m.obj.tam.rotation.x = -m.ab * 1.9; } if (m.obj && m.obj.ninho) { m.obj.g.visible = !ok; m.obj.g.rotation.z = Math.sin(estado.t * 5) * .05 * (Math.sin(estado.t * .8) > .5 ? 1 : 0); }
  }
}
/* --- falas: quem está perto puxa conversa num balão, um por vez; tocar na pessoa também funciona --- */
const balao = document.getElementById('balao'), conversa = { quem: null, ate: 0, espera: 3, ditas: {}, ultimo: null };
const falantes = () => [...gente, ...povo].filter(n => n.diz && n.g.visible && jogo.falas[n.diz]);
const cabecaDe = n => { _v.copy(n.g.position); _v.y += n.crianca ? 2.3 : 3.1; return _v.project(camera); };
const calar = () => { conversa.quem = null; balao.hidden = true; };
function falar(n, sozinha = false) { conversa.sozinha = sozinha; const l = jogo.falas[n.diz], i = conversa.ditas[n.diz] || 0, texto = l[i % l.length]; conversa.ditas[n.diz] = i + 1; conversa.quem = conversa.ultimo = n; conversa.ate = estado.t + 2.4 + texto.length * .055; balao.textContent = texto; balao.hidden = false; conversa.larg = 0; }
/* o balão cobriria o herói ou o adversário da parada? */
const cobreHeroi = n => {
  const p = cabecaDe(n), x = (p.x + 1) / 2 * innerWidth, y = (1 - p.y) / 2 * innerHeight, cx = clamp(x, 130, innerWidth - 130), g = !estado.rota.length && marcos[jogo.atual]?.guarda;
  return [[heroi.position, 3.2], ...(g ? [[g.g.position, g.altura]] : [])].some(([q, alto]) => { _v.copy(q).project(camera); const hx = (_v.x + 1) / 2 * innerWidth, pe = (1 - _v.y) / 2 * innerHeight; _v.copy(q); _v.y += alto; _v.project(camera); return Math.abs(cx - hx) < 150 && y > (1 - _v.y) / 2 * innerHeight && y - 76 < pe; });
};
function falasPasso(dt) {
  if (conversa.quem) {
    const n = conversa.quem, tapa = conversa.sozinha && cobreHeroi(n), p = cabecaDe(n), w = (conversa.larg = conversa.larg || balao.offsetWidth) / 2 + 10, x = (p.x + 1) / 2 * innerWidth, y = (1 - p.y) / 2 * innerHeight; if (estado.t > conversa.ate || tapa || !n.g.visible || x < -20 || x > innerWidth + 20 || y > innerHeight - espaco.baixo || y < espaco.cima + 20) { calar(); conversa.espera = 5; return; }
    const cx = clamp(x, w, ateOndeVai(Math.max(espaco.cima + 12, y - balao.offsetHeight), w)); balao.style.setProperty('--bico', (x - cx).toFixed(1) + 'px'); balao.style.transform = `translate(${cx.toFixed(1)}px,${Math.max(espaco.cima + balao.offsetHeight + 12, y).toFixed(1)}px) translate(-50%,-100%)`; return;
  }
  conversa.espera -= dt; if (conversa.espera > 0) return; conversa.espera = .6; let melhor = null, md = 13; for (const n of falantes()) { if (n === conversa.ultimo) continue; /* sozinha, a pessoa não fala por cima do herói */ if (cobreHeroi(n)) continue; const d = Math.hypot(n.g.position.x - heroi.position.x, n.g.position.z - heroi.position.z) + (conversa.ditas[n.diz] || 0) * 2; if (d >= md) continue; const p = cabecaDe(n); if (Math.abs(p.x) < .92 && p.y < .75 && (1 - p.y) / 2 * innerHeight < innerHeight - espaco.baixo - 30) { melhor = n; md = d; } } if (melhor) falar(melhor, true); else conversa.ultimo = null;
}
/* o que está embaixo do dedo: uma parada, uma pessoa ou o portal */
function alvoDoToque(x, y) {
  const em = p => { p.project(camera); return p.z > 1 ? 1e9 : Math.hypot((p.x + 1) / 2 * innerWidth - x, (1 - p.y) / 2 * innerHeight - y); }; let melhor = null, md = 54;
  for (const k in marcos) { const m = marcos[k], aqui = +k === jogo.atual; for (const h of m.placa.visible ? [0, 2, m.placa.position.y - m.pos.y + 1.7] : aqui ? [0, 2] : []) { const d = em(_v.set(m.pos.x, m.pos.y + h, m.pos.z)); if (d < md) { md = d; melhor = { parada: +k }; } } }
  for (const n of falantes()) { const d = em(_v.copy(n.g.position).setY(n.g.position.y + (n.crianca ? 1.2 : 1.7))) * 1.25; if (d < md) { md = d; melhor = { pessoa: n }; } }
  if (portalEm && em(_v.copy(portalEm)) < 80) melhor = { portal: true }; return melhor;
}
