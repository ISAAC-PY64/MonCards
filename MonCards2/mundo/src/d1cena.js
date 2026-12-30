/* A arena do duelo entre amigos: a clareira do Santuário com o chão de terra maior, a câmera que segue a luta, avisos no
   chão, tiros e números. Também guarda as contas de lugar que valem para os dois aparelhos (d3motor.js e d5tela.js). */
const BT = window.BT = { modos: {}, ordem: ['equipe', 'cristais', 'cadeia'] };
const telaEl = document.getElementById('tela'); if (LISO) telaEl.style.imageRendering = 'auto';
const Rz = new THREE.WebGLRenderer({ canvas: telaEl, antialias: LISO, powerPreference: 'high-performance' }); Rz.shadowMap.enabled = true; Rz.shadowMap.type = LEVE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; Rz.shadowMap.autoUpdate = false;
heroi.visible = false; verHeroi.value.w = 0;
/* em pé (celular), o pátio é comprido; deitado, é o mesmo pátio girado: as distâncias são iguais nos dois aparelhos */
const EM_PE = innerHeight > innerWidth, PATIO = EM_PE ? { x: -.8, z: 4, a: 7.4, b: 8.4 } : { x: -.2, z: 4, a: 8.4, b: 7.4 };
{
  const c1 = C('#d9b27a'), c2 = C('#c2955c'), aux = new THREE.Color(), raio = (x, z) => Math.hypot((x - PATIO.x) / PATIO.a, (z - PATIO.z) / PATIO.b), dentro = (x, z) => raio(x, z) + (noise(x * .5 + 7, z * .5) - .5) * .2;
  const chaoAntes = corChao; corChao = (x, z, out = new THREE.Color()) => { chaoAntes(x, z, out); const k = 1 - smooth(.86, 1.04, dentro(x, z)); return k ? out.lerp(aux.copy(c1).lerp(c2, smooth(.35, .75, noise(x * .9, z * .9))), k * .9) : out; };
  const alturaAntes = H; H = (x, z) => { const h = alturaAntes(x, z), k = 1 - smooth(.95, 1.25, raio(x, z)); return PLANO || !k ? h : mix(h, 0, k); };
  const naturezaAntes = natureza; natureza = () => { naturezaAntes(); const fora = p => dentro(p[0], p[1]) > 1.04; capins = capins.filter(fora); floradas = floradas.map(l => l.filter(fora)); };
  porPortal = () => {};
  porPlacas = () => {
    placas = []; const p = L.em(null), n = 11, em = i => { const a = Math.PI * (1.12 + .76 * i / (n - 1)), x = PATIO.x + Math.cos(a) * (PATIO.a + .9), z = PATIO.z + Math.sin(a) * (PATIO.b + .9); return V3(x, H(x, z), z); }, seco = q => aguaE(S.WATERS[0], q.x, q.z) > 1.32;
    for (let i = 0; i < n; i++) { const a = em(i); if (!seco(a)) continue; p(M.tabua, cil(.13, .16, 1.15, 8), a.x, a.y + .5, a.z, madeira); if (i === n - 1) continue; const b = em(i + 1); if (!seco(b)) continue; const d = Math.hypot(b.x - a.x, b.z - a.z); for (const y of [.42, .84]) p(M.tabua, caixa(d, .12, .09), (a.x + b.x) / 2, (a.y + b.y) / 2 + y, (a.z + b.z) / 2, marrom, [0, -Math.atan2(b.z - a.z, b.x - a.x), 0]); }
  };
}
BT.EM_PE = EM_PE; BT.PATIO = PATIO;
/* Lugar visto por quem joga: u para a direita, v para perto (a própria equipe fica sempre em v positivo). */
BT.lugar = (u, v, y = 0) => EM_PE ? V3(PATIO.x + u, y, PATIO.z + v) : V3(PATIO.x - v, y, PATIO.z + u);
/* No fio, tudo vai como quem convidou vê. Para o convidado, o campo vem girado meia volta. */
BT.convidado = false;
BT.paraFio = p => { const s = BT.convidado ? -1 : 1, u = EM_PE ? p.x - PATIO.x : p.z - PATIO.z, v = EM_PE ? p.z - PATIO.z : PATIO.x - p.x; return [u * s, v * s, p.y]; };
BT.doFio = ([u, v, y = 0]) => { const s = BT.convidado ? -1 : 1; return BT.lugar(u * s, v * s, y); };
BT.giroFio = g => g + (EM_PE ? 0 : Math.PI / 2) + (BT.convidado ? Math.PI : 0); BT.giroDoFio = g => g - (EM_PE ? 0 : Math.PI / 2) - (BT.convidado ? Math.PI : 0);
/* segura alguém dentro do pátio */
BT.prender = (p, folgaBorda = .7) => { const a = PATIO.a - folgaBorda, b = PATIO.b - folgaBorda, dx = p.x - PATIO.x, dz = p.z - PATIO.z, r = Math.hypot(dx / a, dz / b); if (r > 1) { p.x = PATIO.x + dx / r; p.z = PATIO.z + dz / r; } p.y = 0; return p; };

/* --- câmera: enquadra os pontos pedidos no pedaço livre da tela --- */
const Cam = BT.Cam = { inc: 38, min: 11, max: 60, pontos: [], area: null, d: 0, alvo: V3(PATIO.x, 0, PATIO.z), treme: 0, vai: 4 };
{
  const v = V3(), c = V3(), poe = (alvo, d, giro, inc) => { camera.position.set(alvo.x + Math.sin(giro) * Math.cos(inc) * d, alvo.y + Math.sin(inc) * d, alvo.z + Math.cos(giro) * Math.cos(inc) * d); camera.lookAt(alvo); camera.updateMatrixWorld(); };
  Cam.anda = (dt, ja) => {
    const J = Cam.area || { x: 0, y: 0, l: innerWidth, a: innerHeight }, pts = Cam.pontos; if (!pts.length) return; const inc = Cam.inc * Math.PI / 180;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, , z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } c.set((x0 + x1) / 2, .9, (z0 + z1) / 2);
    camera.fov = 26; camera.aspect = J.l / J.a; camera.clearViewOffset(); camera.updateProjectionMatrix();
    let a = Cam.min, b = Cam.max; for (let k = 0; k < 12; k++) { const d = (a + b) / 2; poe(c, d, 0, inc); if (pts.every(p => { v.set(...p).project(camera); return Math.abs(v.x) < .96 && Math.abs(v.y) < .96; })) b = d; else a = d; }
    const k = ja || !Cam.d ? 1 : 1 - Math.exp(-dt * Cam.vai); Cam.alvo.lerp(c, k); Cam.d = mix(Cam.d || b, b, k); Cam.treme = Math.max(0, Cam.treme - dt * 2.6);
    poe(Cam.alvo, Cam.d, 0, inc); if (Cam.treme && !reduz) { const f = Cam.treme * Cam.treme * .3; camera.position.x += Math.sin(estado.t * 71) * f; camera.position.y += Math.sin(estado.t * 93) * f; }
    camera.setViewOffset(J.l, J.a, -J.x, -J.y, innerWidth, innerHeight); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  };
  Cam.corta = () => { Cam.d = 0; };
}
const _t = V3(), _raio = new THREE.Raycaster(), _chao = new THREE.Plane(V3(0, 1, 0), 0), _nd = new THREE.Vector2();
BT.naTela = p => { _t.copy(p).project(camera); return { x: (_t.x + 1) / 2 * innerWidth, y: (1 - _t.y) / 2 * innerHeight }; };
BT.noChao = (x, y) => { _nd.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); _raio.setFromCamera(_nd, camera); const p = V3(); return _raio.ray.intersectPlane(_chao, p) ? p : null; };

/* --- avisos no chão: a área enche e, cheia, o golpe acontece --- */
let avisos = [];
const geoDisco = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), geoAro = new THREE.RingGeometry(.93, 1, 56).rotateX(-Math.PI / 2), geoFaixa = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, .5);
const matAviso = (cor, op) => new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: op, depthWrite: false, fog: false, side: THREE.DoubleSide });
/* { tipo: 'circulo', p, r } ou { tipo: 'faixa', p, dir, comp, larg }; dur em segundos; fim() no instante do golpe */
BT.aviso = o => {
  const g = new THREE.Group(), cor = o.cor || '#ff3b2f', base = matAviso(cor, .26), cheio = matAviso(cor, .42), borda = matAviso('#fff1d6', .95); let e;
  if (o.tipo === 'faixa') { const a = new THREE.Mesh(geoFaixa, base); e = new THREE.Mesh(geoFaixa, cheio); a.scale.set(o.larg, 1, o.comp); e.scale.set(o.larg, 1, .01); g.add(a, e); for (const s of [-1, 1]) { const b = new THREE.Mesh(geoFaixa, borda); b.scale.set(.08, 1, o.comp); b.position.x = s * o.larg / 2; g.add(b); } g.rotation.y = Math.atan2(o.dir.x, o.dir.z); }
  else { e = new THREE.Mesh(geoDisco, cheio); g.add(new THREE.Mesh(geoDisco, base), e, new THREE.Mesh(geoAro, borda)); g.scale.setScalar(o.r); e.scale.setScalar(.01); }
  g.position.copy(o.p).setY(.05); g.children.forEach((m, i) => { m.position.y += i * .008; m.renderOrder = 5 + i; }); cena.add(g); const q = { ...o, g, e, t: 0, mats: [base, cheio, borda] }; avisos.push(q); return q;
};
BT.tirarAviso = q => { if (!q || q.fora) return; q.fora = true; cena.remove(q.g); for (const m of q.mats) m.dispose(); avisos = avisos.filter(a => a !== q); };
BT.avisos = () => avisos;
/* o ponto está dentro da área? margem = metade do corpo */
BT.pega = (q, p, margem = .35) => { const dx = p.x - q.p.x, dz = p.z - q.p.z; if (q.tipo !== 'faixa') return Math.hypot(dx, dz) < q.r + margem; const f = dx * q.dir.x + dz * q.dir.z, l = Math.abs(dx * q.dir.z - dz * q.dir.x); return f > -margem && f < q.comp + margem && l < q.larg / 2 + margem; };

/* --- tiros --- */
let tiros = []; const geoTiro = new THREE.IcosahedronGeometry(1, 1);
BT.tiro = o => { const cs = CORES_ELEMENTO[o.elemento] || CORES_ELEMENTO.Normal, m = new THREE.Mesh(geoTiro, new THREE.MeshBasicMaterial({ color: cs[0], fog: false })), n = new THREE.Mesh(geoTiro, new THREE.MeshBasicMaterial({ color: '#fff', fog: false })); n.scale.setScalar(.6); m.add(n); m.scale.setScalar(o.tam || .24); m.position.copy(o.de); cena.add(m); tiros.push({ ...o, m, cs, t: 0 }); };

/* --- números e palavras --- */
const numeros = document.getElementById('numeros');
BT.texto = (p, txt, classe = '') => { const e = document.createElement('b'), q = BT.naTela(p); e.className = classe; e.textContent = txt; e.style.left = `${clamp(q.x + rr(-14, 14), Math.min(130, 14 + txt.length * 8), innerWidth - Math.min(130, 14 + txt.length * 8))}px`; e.style.top = `${Math.max(30, q.y)}px`; numeros.append(e); setTimeout(() => e.remove(), 900); while (numeros.childElementCount > 24) numeros.firstChild.remove(); };

/* --- relógio da luta: velocidade menor na câmera lenta, parada curtinha nos golpes fortes --- */
const Tempo = BT.Tempo = { vel: 1, lento: 0, para: 0, esperas: [] };
/* ao vivo, o relógio é o mesmo para os dois: nada de câmera lenta nem de parada */
BT.aoVivo = false; BT.lento = s => { if (!BT.aoVivo) Tempo.lento = Math.max(Tempo.lento, s); }; BT.impacto = (s, treme = 0) => { if (reduz) return; if (!BT.aoVivo) Tempo.para = Math.max(Tempo.para, s); Cam.treme = Math.max(Cam.treme, treme); };
BT.esperar = s => new Promise(r => Tempo.esperas.push({ s, r }));
BT.passo = real => {
  let dt = real; if (Tempo.para > 0) { Tempo.para -= real; dt = real * .05; } else if (Tempo.lento > 0) { Tempo.lento -= real; dt = real * .28; } dt *= Tempo.vel;
  estado.t += dt; const t = tempo.value = estado.t; for (const m of aguas) m.uniforms.t.value = t; for (const f of animar) f(t, dt);
  for (const e of Tempo.esperas) e.s -= dt; const ja = Tempo.esperas.filter(e => e.s <= 0); Tempo.esperas = Tempo.esperas.filter(e => e.s > 0); for (const e of ja) e.r();
  for (const q of [...avisos]) { q.t += dt; const k = clamp(q.t / q.dur); if (q.tipo === 'faixa') q.e.scale.z = Math.max(.01, k * q.comp); else q.e.scale.setScalar(Math.max(.01, k)); if (k >= 1 && !q.fora) { BT.tirarAviso(q); q.fim?.(q); } }
  for (const q of [...tiros]) { q.t += dt; const alvo = q.alvo ? _t.copy(q.alvo.g.position).setY(q.alvo.altura * .5) : null, d = alvo ? alvo.sub(q.m.position) : null; let fim = q.t > 2.5; if (d) { const l = d.length(), p = q.vel * dt; if (l <= p + .3) { q.chegou?.(); fim = true; } else q.m.position.addScaledVector(d, p / l); } if (rnd() < .7) particulas.solta(q.m.position.clone(), V3(rr(-.6, .6), rr(-.3, .8), rr(-.6, .6)), pick(q.cs), { tam: .08, vida: .35, g: 0 }); if (fim) { cena.remove(q.m); q.m.material.dispose(); q.m.children[0].material.dispose(); tiros = tiros.filter(x => x !== q); } }
  BT.modo?.passo(dt, real); fxPasso(dt); particulas.passo(dt); if (tremor) { Cam.treme = Math.max(Cam.treme, tremor * .8); tremor = 0; } Cam.anda(real); BT.modo?.placas?.();
};
BT.limparCena = () => { for (const q of [...avisos]) BT.tirarAviso(q); for (const q of tiros) cena.remove(q.m); tiros = []; for (const q of fxs) { q.t = q.dur; q.f(1, 0); q.fim?.(); } fxs = []; Tempo.esperas = []; Tempo.vel = 1; Tempo.lento = Tempo.para = 0; numeros.textContent = ''; };

/* --- desenho --- */
let escalaB = 1, poupaB = false, ligadoB = false, antB = 0, somaB = 0, qtB = 0, contaB = 0;
const Sombra = () => { sol.target.position.set(PATIO.x, 0, PATIO.z); sol.position.copy(sol.target.position).addScaledVector(SOLDIR, 95); sol.target.updateMatrixWorld(); };
BT.tamanho = () => { const w = innerWidth, h = innerHeight; if (!w || !h) return; Rz.setPixelRatio(LADO * escalaB / Math.min(w, h)); Rz.setSize(w, h, false); BT.modo?.mede?.(); };
BT.desenhar = () => { if (!poupaB) Rz.shadowMap.needsUpdate = !(contaB++ & 1); Rz.render(cena, camera); };
BT.ligar = sim => { if (sim && !ligadoB) { ligadoB = true; antB = 0; requestAnimationFrame(laco); } ligadoB = sim; };
BT.erro = null;
function laco(ms) {
  if (!ligadoB) return; requestAnimationFrame(laco); if (document.hidden) { antB = 0; return; } const passou = antB ? ms - antB : 16; if (passou < 12) return; antB = ms;
  try { BT.passo(Math.min(.05, passou / 1000)); BT.desenhar(); } catch (e) { if (!BT.erro) console.error(e); BT.erro = e; }
  if (passou < 400) { somaB += Math.min(passou, 90); if (++qtB >= 60) { const m = somaB / qtB; somaB = qtB = 0; if (m > 27) { if (escalaB > MINIMO + .03) { escalaB = Math.max(MINIMO, escalaB - .14); BT.tamanho(); } else if (!poupaB && m > 34) { poupaB = true; Rz.shadowMap.enabled = false; sol.castShadow = false; cena.traverse(o => { if (o.material) for (const x of [].concat(o.material)) x.needsUpdate = true; }); BT.semSombra?.(); } } } }
}
BT.poupando = () => poupaB; 
addEventListener('resize', () => BT.tamanho());
telaEl.addEventListener('webglcontextlost', e => { e.preventDefault(); ligadoB = false; BT.caiu?.(); });
BT.montar = async () => { san.lands = ['inicio']; montar(); Sombra(); Cam.pontos = [[PATIO.x - 5, 0, PATIO.z - 3], [PATIO.x + 5, 0, PATIO.z + 3]]; BT.tamanho(); Cam.anda(0, true); await Promise.race([Rz.compileAsync(cena, camera), new Promise(r => setTimeout(r, 4000))]); BT.desenhar(); };
