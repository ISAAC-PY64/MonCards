/* ===== S5. TREINO DO FOCO: a clareira do Santuário com os monstros da equipe batendo nos bonecos =====
   Só mostra: tempo, cura e XP são do jogo (js/foco3d.js diz quem treina e em que lugar da tela). A câmera é fixa. */
const FORA = (() => { try { return window.parent !== window && window.parent.MC2Treino || {}; } catch { return {}; } })();
function avisar(nome, ...dados) { try { FORA[nome]?.(...dados); } catch (erro) { console.error(erro); } }
const telaEl = document.getElementById('tela'); if (LISO) telaEl.style.imageRendering = 'auto';
const Rz = new THREE.WebGLRenderer({ canvas: telaEl, antialias: LISO, powerPreference: 'low-power' }); Rz.shadowMap.enabled = true; Rz.shadowMap.type = LEVE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; Rz.shadowMap.autoUpdate = false;
let escala = 1, poupando = false, quadroTela = null;
heroi.visible = false; verHeroi.value.w = 0;

/* --- o pátio: terra batida no meio da clareira, sem capim nem flores, e uma cerca atrás --- */
const PATIO = { x: 0, z: 3.4, a: 9.6, b: 6.2 }, cTerra = C('#d9b27a'), cTerra2 = C('#c2955c'), noPatio = (x, z) => Math.hypot((x - PATIO.x) / PATIO.a, (z - PATIO.z) / PATIO.b) + (noise(x * .5 + 7, z * .5) - .5) * .26;
const chaoAntes = corChao; corChao = (x, z, out = new THREE.Color()) => { chaoAntes(x, z, out); const k = 1 - smooth(.78, 1.02, noPatio(x, z)); return k ? out.lerp(_corP.copy(cTerra).lerp(cTerra2, smooth(.35, .75, noise(x * .9, z * .9))), k * .9) : out; }; const _corP = new THREE.Color();
const alturaAntes = H; H = (x, z) => { const h = alturaAntes(x, z), k = 1 - smooth(.8, 1.25, Math.hypot((x - PATIO.x) / PATIO.a, (z - PATIO.z) / PATIO.b)); return PLANO || !k ? h : mix(h, 0, k); };
const naturezaAntes = natureza; natureza = () => { naturezaAntes(); const fora = p => noPatio(p[0], p[1]) > 1.02; capins = capins.filter(fora); floradas = floradas.map(l => l.filter(fora)); };
porPortal = () => {}; // sem portal no treino: o foco fica só com quem treina (pedido do dono, 29/12/2026)
porPlacas = () => {
  placas = []; const p = L.em(null), n = 9, em = i => { const a = Math.PI * (1.17 + .66 * i / (n - 1)), x = PATIO.x + Math.cos(a) * (PATIO.a + .9), z = PATIO.z + Math.sin(a) * (PATIO.b + .9); return V3(x, H(x, z), z); };
  const seco = q => aguaE(S.WATERS[0], q.x, q.z) > 1.32;
  for (let i = 0; i < n; i++) { const a = em(i); if (!seco(a) || !seco(em(i ? i - 1 : 1))) continue; /* o lago fecha o resto */ p(M.tabua, cil(.13, .16, 1.15, 8), a.x, a.y + .5, a.z, madeira); p(M.tabua, cil(.17, .15, .12, 8), a.x, a.y + 1.1, a.z, madEsc); if (i === n - 1) continue; const b = em(i + 1); if (!seco(b)) continue; const d = Math.hypot(b.x - a.x, b.z - a.z); for (const y of [.42, .84]) p(M.tabua, caixa(d, .12, .09), (a.x + b.x) / 2, (a.y + b.y) / 2 + y, (a.z + b.z) / 2, marrom, [0, -Math.atan2(b.z - a.z, b.x - a.x), 0]); }
};

/* --- quem treina: cada um com o seu boneco --- */
let treinos = []; const GIRO = .3, DIR = V3(Math.cos(GIRO), 0, Math.sin(GIRO)), VAO = 1.4, FRENTE = Math.atan2(DIR.x, DIR.z), TOMBO = V3(DIR.z, 0, -DIR.x), /* um pouco virado para a tela, para o alvo aparecer */ LADO_BONECO = new THREE.Quaternion().setFromAxisAngle(CIMA, FRENTE + Math.PI + .7);
/* lugares possíveis para cada quantidade: em fila ou em triângulo. Vale o que deixar todos maiores na tela */
const LUGARES = { 1: [[[0, 0]]], 2: [[[-3.2, 0], [3.2, 0]], [[-2.4, -3.1], [2.4, 3]]], 3: [[[-6.3, 0], [0, 0], [6.3, 0]], [[.1, 3.4], [-3.7, -2.9], [3.7, -2.9]]] };
const INC = 31 * Math.PI / 180, CAMPO = 24;
let arranjoAtual = null;
/* a câmera olha para o centro do grupo de modo que todos caibam no pedaço da tela que é da cena (quadroTela) */
function enquadrar(lugares) {
  const J = quadroTela, pts = []; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  lugares.forEach(([x, z], i) => { const alt = Math.max(2.5, treinos[i]?.m?.altura || 2.5) + .35, L = VAO + 1.3; for (const k of [-L, L + .45]) for (const y of [0, alt]) pts.push(V3(PATIO.x + x + k, y, PATIO.z + z + (y ? 0 : .7))); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
  camera.fov = CAMPO; camera.aspect = J.l / J.a; camera.clearViewOffset(); const alvo = V3(PATIO.x + (x0 + x1) / 2, 1.1, PATIO.z + (z0 + z1) / 2), poe = d => { camera.position.set(alvo.x, alvo.y + Math.sin(INC) * d, alvo.z + Math.cos(INC) * d); camera.lookAt(alvo); camera.updateMatrixWorld(); camera.updateProjectionMatrix(); };
  let a = 8, b = 110; for (let k = 0; k < 18; k++) { const d = (a + b) / 2; poe(d); if (pts.every(p => { _w.copy(p).project(camera); return Math.abs(_w.x) < .97 && _w.y < .95 && _w.y > -.97; })) b = d; else a = d; } poe(b); return b;
}
function arrumarCena() {
  const n = treinos.length; if (!n || !quadroTela) return; let melhor = null, md = 1e9; for (const l of LUGARES[n]) { const d = enquadrar(l); if (d < md) { md = d; melhor = l; } } enquadrar(melhor); arranjoAtual = melhor;
  camera.setViewOffset(quadroTela.l, quadroTela.a, -quadroTela.x, -quadroTela.y, innerWidth, innerHeight); camera.updateProjectionMatrix();
  treinos.forEach((v, i) => { v.casa = V3(PATIO.x + melhor[i][0], 0, PATIO.z + melhor[i][1]); if (!v.base) v.base = v.casa.clone(); });
  sol.target.position.set(PATIO.x, 0, PATIO.z); sol.position.copy(sol.target.position).addScaledVector(SOLDIR, 95); sol.target.updateMatrixWorld();
}
const ponto = (v, k) => v.base.clone().addScaledVector(DIR, VAO * k).setY(H(v.base.x + DIR.x * VAO * k, v.base.z + DIR.z * VAO * k)), cores = v => CORES_ELEMENTO[v.o.elemento] || CORES_ELEMENTO.Normal;
const refDe = (m, pe, dir) => ({ pe, meio: pe.clone().setY(pe.y + m.altura * .5), alt: m.altura, dir });
function acertar(v, forte) {
  const p = ponto(v, 1).addScaledVector(DIR, -.35), cs = cores(v); p.y += 1.25; v.boneco.acao('golpe'); v.vGiro -= forte ? 5 : 3.4; marcarGolpe(v.m.especie, p, { pe: v.boneco.g.position, alt: v.boneco.altura * .8 }, DIR, forte); estrela(p, cs[0], forte ? 1.7 : 1.1); jato(p, forte ? 20 : 10, cs, forte ? 5.5 : 4, { tam: .075 }); jato(p, 4, ['#e8c98a', '#c99a55'], 2.6, { tam: .06, g: -7 });
}
function treinar(v, dt) {
  const d = _v.copy(v.casa).sub(v.base), s = d.length(); v.m.v = 0; if (s > .03) { v.base.addScaledVector(d, Math.min(1, dt * 4 / Math.max(.45, s))); v.m.v = Math.min(1, s); }
  const a = ponto(v, -1), b = ponto(v, 1); let pulo = 0, avanco = 0;
  if (!reduz) {
    v.espera -= dt; if (!v.o.descansa && !v.golpe && !v.solta && v.espera <= 0) { v.vez++; if (v.vez % 7 === 0) { v.m.acao('poder', 1); const f = PODERFX[EM_3D[v.o.especie]], c = refDe(v.m, a, DIR), al = refDe(v.boneco, b, V3(-DIR.x, 0, -DIR.z)); if (f) f(c, al); else { jato(c.meio, 26, cores(v), 5, { tam: .09 }); brilhar(c.meio, cores(v)[0], 50); } v.solta = 1.15; } else { v.m.acao('atacar', .66); v.golpe = { t: 0, forte: v.vez % 3 === 0, foi: false }; } }
    if (v.solta) { v.solta -= dt; if (v.solta <= 0) { v.solta = 0; acertar(v, true); v.espera = rr(1.6, 2.4); } }
    const q = v.golpe; if (q) { q.t += dt; const k = q.t / .66, D = VAO * 2, ate = clamp(1 - (v.boneco.altura * .24 + v.m.altura * .34) / D, .15, .6); avanco = (k < .24 ? -.1 * smooth(0, .22, k) : k < .52 ? mix(-.1, 1, smooth(.24, .5, k)) : k < .6 ? 1 : 1 - smooth(.6, 1, k)) * ate * D; pulo = Math.sin(clamp((k - .24) / .28) * Math.PI) * .3; if (k >= .5 && !q.foi) { q.foi = true; acertar(v, q.forte); } if (k >= 1) { v.golpe = null; v.espera = q.forte ? rr(1.5, 2.6) : rr(.35, .9); } }
    v.vGiro += (-v.giro * 95 - v.vGiro * 5) * dt; v.giro += v.vGiro * dt;
  }
  v.m.g.position.copy(a).addScaledVector(DIR, avanco); v.m.g.position.y += pulo + .02; v.m.g.rotation.y = FRENTE; v.m.anima(dt, estado.t);
  /* o boneco olha para o monstro; com o golpe, cai para trás e volta */
  v.boneco.g.position.copy(b); v.boneco.g.quaternion.setFromAxisAngle(TOMBO, -clamp(v.giro, -.5, .3)).multiply(LADO_BONECO); v.boneco.anima(dt, estado.t);
}
function passo(dt) {
  estado.t += dt; const t = tempo.value = estado.t; for (const m of aguas) m.uniforms.t.value = t; for (const f of animar) f(t, dt); for (const v of treinos) if (v.base) treinar(v, dt); fxPasso(dt); particulas.passo(dt); tremor = 0;
}

/* --- tela --- */
function tamanho() { const w = innerWidth, h = innerHeight; if (!w || !h) return; Rz.setPixelRatio(LADO * escala / Math.min(w, h)); Rz.setSize(w, h, false); arrumarCena(); if (pronto) desenhar(); }
addEventListener('resize', tamanho);
let ligado = false, ant = 0, soma = 0, qt = 0, conta = 0;
function desenhar() { if (!poupando) Rz.shadowMap.needsUpdate = !(conta++ & 1); Rz.render(cena, camera); }
/* 30 quadros por segundo, no máximo: um foco dura muito, e a bateria também precisa durar */
function laco(ms) { if (!ligado) return; requestAnimationFrame(laco); if (document.hidden || !pronto) { ant = ms; return; } const passou = ms - ant; if (passou < 31) return; ant = ms; passo(Math.min(.05, passou / 1000)); desenhar(); if (passou < 400) { soma += Math.min(passou, 90); if (++qt >= 45) { const m = soma / qt; soma = qt = 0; if (m > 48) aliviar(); } } }
function semSombra() { for (const v of treinos) for (const m of [v.m, v.boneco]) manchaEm(m.g); }
function aliviar() { if (escala > MINIMO + .03) { escala = Math.max(MINIMO, escala - .14); tamanho(); return; } if (poupando) return; poupando = true; Rz.shadowMap.enabled = false; sol.castShadow = false; cena.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); semSombra(); }
let fila = Promise.resolve(); const espera = ms => new Promise(r => setTimeout(r, ms));
const mundoApi = {
  /* [{ id, especie, arte, olha, tamanho, elemento }]: quem está treinando agora */
  definir(lista) { return fila = fila.then(async () => {
    const novos = []; for (const o of lista) { const v = treinos.find(q => q.o.id === o.id); if (v) { v.o = o; novos.push(v); continue; } const m = await criarBicho({ ...o, id: o.especie }), boneco = await criarBicho({ id: 'Boneco' }); novos.push({ o, m, boneco, giro: 0, vGiro: 0, vez: Math.floor(rr(0, 5)), espera: rr(.4, 1.8), novo: true }); await folga(); }
    for (const v of treinos) if (!novos.includes(v)) cena.remove(v.m.g, v.boneco.g); for (const v of novos) if (v.novo) { v.novo = false; cena.add(v.m.g, v.boneco.g); } treinos = novos;
    if (!pronto) { san.lands = ['inicio']; montar(); } arrumarCena(); if (poupando) semSombra(); passo(.016); if (!pronto) { await Promise.race([Rz.compileAsync(cena, camera), espera(4000)]); pronto = true; } desenhar(); avisar('visto');
  }).catch(erro => { console.error(erro); avisar('falhou'); }); },
  /* o pedaço da tela que é da cena: x, y, largura e altura */
  espaco(x, y, l, a) { quadroTela = { x, y, l: Math.max(60, l), a: Math.max(60, a) }; arrumarCena(); if (pronto) desenhar(); },
  ligar() { if (ligado) return; ligado = true; ant = 0; soma = qt = 0; if (innerWidth && Rz.domElement.width < 2) tamanho(); requestAnimationFrame(laco); }, desligar() { ligado = false; }, medir: () => ({ ...Rz.info.render, escala, poupando, leve: LEVE })
};
telaEl.addEventListener('webglcontextlost', e => { e.preventDefault(); ligado = false; avisar('perdido'); });
tamanho(); window.MUNDO_ABERTO = true; avisar('pronto', mundoApi);
