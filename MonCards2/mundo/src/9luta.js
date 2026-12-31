/* ===== 9b. A LUTA EM 3D =====
   Só o desenho: quem ataca, quanto dano e quem vence vêm do jogo (js/luta.js, com as contas de rules/live.js). As placas, os botões
   e os números também são do jogo, que pergunta aqui onde cada monstro está na tela (posicoes). Lugares, câmera e investida vêm do
   pacote do dono. A luta acontece na própria parada, com o cenário que já está montado. */
let luta = null, tempestade = 0, clarao = 0; const CORG = CORES_ELEMENTO, _p = V3(), CHEFE = 2.6;
class Luta3D {
  constructor(o, bichos) {
    this.id = o.parada; this.e = E(o.parada); this.r = this.e.r || 'p'; this.frente = lado(this.e.u, 0, this.r).frente; this.chefe = o.lados[1].some(q => q.chefe); this.ativos = [...o.ativos]; this.t = 0; this.vel = 1; this.foco = null; this.fechada = false; this.pronta = false;
    this.F = V3(Math.sin(this.frente), 0, Math.cos(this.frente)); this.R = V3(-this.F.z, 0, this.F.x);
    this.vis = o.lados.map((l, L) => l.map((q, i) => { const m = bichos[L][i], v = { q, m, L, i, alt: m.altura, base: V3(), casa: V3(), inv: null, fora: !!q.fora, sumiu: !!q.fora, est: {} }; m.g.visible = false; if (v.fora && m.acao) { m.acao('cair'); m.ta = 9; } cena.add(m.g); return v; }));
    this.antes = { heroi: heroi.scale.x, u: estado.u, d: estado.d, r: estado.r, gente: gente.map(g => g.g.scale.x), near: camera.near };
    heroi.scale.setScalar(1.12); gente.forEach(g => g.g.scale.setScalar(1.05)); camera.near = .3; if (companheiro) companheiro.g.visible = false; calar(); marcasEl.style.visibility = 'hidden';
    for (const id in marcos) { const m = marcos[id]; m.placa.visible = m.anel.visible = false; if (m.guarda) m.guarda.g.visible = false; }
    estado.r = this.r; estado.u = parada(this.id) + 1.2; estado.d = -3.5; estado.v = 0; heroi.rotation.y = this.frente + .25;
    if (o.quem) { let g = gente.find(n => n.nome === o.quem); if (!g && PESSOAS[o.quem]) { g = pessoa(o.quem, this.e.u + 6.6, -2.4, null); g.g.scale.setScalar(1.05); this.convidado = g; } if (g) { g.g.userData.nasce?.(); this.rival = g; this.volta = [g.g.position.clone(), g.g.rotation.y, g.ry0]; g.g.position.copy(this.lugar(6.6, -2.4)); g.g.rotation.y = g.ry0 = this.frente + Math.PI; g.g.visible = true; } }
    if (this.chefe) { this.pedras = []; for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(blocoBase(rr(.4, .9), rr(.4, .9), rr(.4, .8), '#8d8ba2', i, .7), M.facetado); m.visible = false; cena.add(m); this.pedras.push(m); } const a = this.aro = new THREE.Mesh(new THREE.TorusGeometry(3, .09, 8, 60), new THREE.MeshBasicMaterial({ color: '#ffe36a' })); a.rotation.x = Math.PI / 2; a.visible = false; cena.add(a); }
    this.arruma(true); primeira = true;
    /* quem estaria no meio da luta, ou na frente da câmera, dá licença */
    this.saiu = [...gente, ...povo].filter(n => { if (n === this.rival) return false; _p.copy(n.g.position).sub(this.lugar(0, 0)); const u = _p.dot(this.F), d = _p.dot(this.R); return u > -13 && u < 9.5 && d > -4.6 && d < 7.5 || Math.hypot(u - 1.2, d + 3.5) < 2.6; }); for (const n of this.saiu) n.g.visible = false; this.podadas = []; this.podar();
  }
  /* árvore entre a câmera e a arena sai inteira (copa, tronco e sombra) enquanto dura a luta: nunca transparente, nunca na frente */
  podar() {
    this.plantar(); primeira = true; this.camera(0); primeira = true; const cam = camera.position.clone(), pontos = this.vis.map((_, L) => this.casa(L, this.ativos[L])), some1 = [], m4 = new THREE.Matrix4(), zero = new THREE.Matrix4(), p = V3(), e = V3(), q = new THREE.Quaternion(), l = [];
    const ate = (x, z, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, k = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - a.x - dx * k, z - a.z - dz * k); };
    mundo.updateMatrixWorld(true); mundo.traverse(o => { if (o.isInstancedMesh) l.push(o); });
    for (const o of l) { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, r = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z); if (g === geoMancha || b.max.y < 1.3 || r < .8) continue; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); m4.decompose(p, q, e); const R = r * e.x; if (Math.hypot(p.x - cam.x, p.z - cam.z) < R + 1.8 || pontos.some(c => ate(p.x, p.z, cam, c) < R + .9)) some1.push([p.x, p.z]); } }
    if (!some1.length) return;
    for (const o of l) { const folga1 = o.geometry === geoMancha ? 1.3 : .1; let mexeu = false; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); p.setFromMatrixPosition(m4); if (!some1.some(s => Math.abs(s[0] - p.x) < folga1 && Math.abs(s[1] - p.z) < folga1)) continue; this.podadas.push([o, i, m4.clone()]); o.setMatrixAt(i, zero.makeScale(0, 0, 0).setPosition(p)); mexeu = true; } if (mexeu) o.instanceMatrix.needsUpdate = true; }
  }
  plantar() { for (const [o, i, m] of this.podadas) { o.setMatrixAt(i, m); o.instanceMatrix.needsUpdate = true; } this.podadas = []; }
  lugar(du, d) { const P = lado(this.e.u + du, d, this.r); return V3(P.x, Math.max(H(P.x, P.z), pisar(this.e.u + du) - .02) + .09, P.z); }
  casa(L, i) { const at = this.ativos[L]; if (i === at) return L ? this.lugar(this.chefe ? 4.6 : 2.9, -.35) : this.lugar(-2.4, .35); const b = this.vis[L].map((_, k) => k).filter(k => k !== at).indexOf(i); return L ? [this.lugar(6, 1.7), this.lugar(6.7, -.6)][b] : [this.lugar(-5.5, -1.35), this.lugar(-6.4, -3.2)][b]; }
  arruma(ja) { for (const l of this.vis) for (const v of l) { v.casa.copy(this.casa(v.L, v.i)); if (ja) { v.base.copy(v.casa); v.m.g.position.copy(v.casa); v.m.g.rotation.y = this.olha(v); } } }
  olha(v) { return this.frente + (v.L ? Math.PI : 0); }
  ref(v, emCasa) { const p = (emCasa ? v.base : v.m.g.position).clone(); return { pe: p, meio: p.clone().add(V3(0, v.alt * .5, 0)), alt: v.alt, dir: this.F.clone().multiplyScalar(v.L ? -1 : 1) }; }
  /* a entrada: os dois lados chegam correndo; o chefe cai do céu com um raio */
  entrada() {
    this.pronta = true; this.t = 0; for (const l of this.vis) for (const v of l) { if (v.fora) continue; if (this.chefe && v.L) continue; v.m.g.visible = true; if (reduz) continue; v.base.addScaledVector(this.F, v.L ? 3.4 : -2.6); v.base.y = Math.max(H(v.base.x, v.base.z) + .05, v.casa.y); v.m.g.position.copy(v.base); }
    if (this.chefe) daqui(reduz ? .05 : .9, () => {
      const v = this.vis[1].find(q => q.q.chefe), p = v.casa; clarao = 1.6; for (let i = 0; i < 2; i++) { const g = new THREE.Mesh(new THREE.CylinderGeometry(i ? .16 : .5, i ? .16 : .5, 30, 6), new THREE.MeshBasicMaterial({ color: i ? '#ffffff' : '#ffe36a', transparent: true, opacity: .9, fog: false })); g.position.copy(p).add(V3(0, 15, 0)); cena.add(g); fx(.4, k => { g.scale.set(1 - k * .99, 1, 1 - k * .99); }, () => some(g)); }
      for (const q of this.vis[1]) if (!q.fora) q.m.g.visible = true; v.m.acao?.('poder'); jato(p.clone().add(V3(0, 1, 0)), 60, ['#ffe36a', '#fff', '#ffc21f'], 9, { tam: .12, lon: 2 }); brilhar(p.clone().add(V3(0, 2, 0)), '#ffe36a', 90); tremor = 1.2; for (const q of [...this.pedras, this.aro]) q.visible = true;
    });
  }
  camera(dt) {
    const e = this.e, t = estado.t, pe = camera.aspect < .8, g = this.chefe ? 1.75 : 1, A = lado(e.u - (pe ? 9.4 : 8.4) * mix(1, 1.18, g - 1), (pe ? 5 : 4.1) + (reduz ? 0 : Math.sin(t * .22) * .35), this.r), y = pisar(e.u), B = lado(e.u + (pe ? 1.3 : .7) * g, pe ? -.35 : -.6, this.r);
    const p = V3(A.x, Math.max(y + (pe ? 6 : 3.25) + (g - 1) * 1.1, H(A.x, A.z) + 1.4), A.z), a = V3(B.x, y + (pe ? .7 : 1.05) + (g - 1) * (pe ? 1.5 : 3.1), B.z); let f = pe ? 58 : 47, vel = 2.6; if (this.chefe && !pe && espacoLuta.cima + espacoLuta.baixo > innerHeight * .4) { a.y -= 2; p.y += 1.2; f = 58; } /* celular deitado: sobra pouca altura */
    if (this.foco && !reduz) { const v = this.foco.v, k = this.ref(v, true); if (this.foco.fim) { const d = v.alt * (pe ? 1.5 : 1) * 2.1 + 1.3; p.copy(k.meio).addScaledVector(this.F, d * .72 * (v.L ? -1 : 1)).addScaledVector(this.R, d * .75); p.y = Math.max(p.y + v.alt * .3 + .3, H(p.x, p.z) + .6); a.copy(k.meio); f = 42 * (pe ? 1.25 : 1); vel = 3; } else { this.foco.t -= dt; a.lerp(k.meio, .3); f *= .9; vel = 5; if (this.foco.t <= 0) this.foco = null; } }
    const s = primeira ? 1 : 1 - Math.exp(-dt * vel); cPosL.lerp(p, s); cAlvo.lerp(a, s); camera.fov = primeira ? f : camera.fov + (f - camera.fov) * (1 - Math.exp(-dt * 4)); primeira = false; camera.position.copy(cPosL); if (tremor > 0) { tremor = reduz ? 0 : Math.max(0, tremor - dt * 2.2); const q = tremor * tremor * .22; camera.position.x += Math.sin(t * 71) * q; camera.position.y += Math.sin(t * 83) * q; }
    camera.lookAt(cAlvo); camera.setViewOffset(innerWidth, innerHeight, 0, (espacoLuta.baixo - espacoLuta.cima) / 2, innerWidth, innerHeight); camera.updateMatrixWorld(); verHeroi.value.w = 0;
  }
  passo(dt) {
    this.t += dt; const pes = this.pedras && this.vis[1].find(q => q.q.chefe);
    for (const l of this.vis) for (const v of l) {
      const g = v.m.g, d = _p.copy(v.casa).sub(v.base), s = d.length(); v.m.v = 0; if (s > .03) { v.base.addScaledVector(d, Math.min(1, dt * 7 / Math.max(.45, s))); v.m.v = Math.min(1, s); } g.position.copy(v.base);
      const q = v.inv; if (q) { q.t += dt; const k = q.t / q.dur; if (k >= 1) v.inv = null; else { const a = k < .24 ? -.1 * smooth(0, .22, k) : k < .52 ? mix(-.1, 1, smooth(.24, .5, k)) : k < .6 ? 1 : 1 - smooth(.6, 1, k), D = q.alvo.base.distanceTo(v.base), perto = Math.max(.2, Math.min(.72, 1 - (q.alvo.alt * .3 + v.alt * .34) / D)); g.position.lerpVectors(v.base, q.alvo.base, a * perto); if (a > 0 && !reduz) g.position.y = mix(v.base.y, q.alvo.base.y, a * perto) + Math.sin(clamp((k - .24) / .28) * Math.PI) * .45 + Math.sin(clamp((k - .6) / .4) * Math.PI) * .25; } }
      if (!v.sumiu) virarPara(g, this.olha(v) + (this.foco?.fim && this.foco.v === v ? .5 : 0), 1 - Math.exp(-dt * 6)); if (g.visible) v.m.anima(dt, estado.t); if (!v.fora && g.visible) this.aura(v, dt);
    }
    if (pes) { const c = pes.base; this.pedras.forEach((m, i) => { const a = i / 9 * 6.283 + estado.t * .35, r = 3 + (i % 3) * .6; m.position.set(c.x + Math.cos(a) * r, c.y + .8 + (i % 4) * .8 + Math.sin(estado.t * 1.3 + i) * .3, c.z + Math.sin(a) * r); m.rotation.set(estado.t * .5 + i, estado.t * .4, i); if (pes.fora) m.visible = false; }); this.aro.position.set(c.x, c.y + .1, c.z); this.aro.scale.setScalar(1 + .05 * Math.sin(estado.t * 6)); if (pes.fora) this.aro.visible = false; }
    fxPasso(dt);
  }
  /* o que está valendo em cada um: escudo, poder guardado, vida voltando, sangramento… */
  aura(v, dt) {
    const s = v.est, c = this.ref(v), solta = (taxa, p, vel, cor, o) => { if (rnd() < dt * taxa) particulas.solta(p, vel, cor, o); }, em = (r, a, b) => c.pe.clone().add(V3(rr(-r, r), rr(a, b), rr(-r, r)));
    if (s.escudo && !v.casco) { v.casco = new THREE.Mesh(geoCasco, matCasco); cena.add(v.casco); } if (v.casco) { v.casco.visible = !!s.escudo; v.casco.position.copy(c.meio); v.casco.scale.setScalar(v.alt * .68); v.casco.rotation.y = estado.t * .4; }
    if (v.i !== this.ativos[v.L]) return; const cs = CORG[v.q.elemento] || CORG.Normal;
    if (s.forte) solta(26, em(.5, .1, v.alt * .7), V3(0, rr(1, 2.2), 0), pick(cs), { g: .5, tam: .07, vida: .6 }); if (s.volta) solta(9, em(.6, .1, .2), V3(0, rr(.8, 1.5), 0), pick(CORG.Natureza), { g: 0, tam: .06, vida: 1 }); if (s.sangra) solta(7, em(.4, v.alt * .3, v.alt * .8), V3(0, -.4, 0), '#ff5a2a', { g: -3, tam: .05, vida: .6 }); if (s.lento) solta(12, em(.6, .05, .5), V3(0, .3, 0), pick(CORG.Gelo), { g: 0, tam: .06, vida: .8 });
    if (s.guarda) { const a = rnd() * 6.283; solta(14, c.pe.clone().add(V3(Math.cos(a) * v.alt * .5, rr(.1, v.alt * .8), Math.sin(a) * v.alt * .5)), V3(-Math.sin(a), .5, Math.cos(a)), pick(cs), { g: 0, tam: .06, vida: .8 }); } if (s.tonto) solta(20, em(.6, .2, v.alt), V3(rr(-2, 2), rr(-1, 2), rr(-2, 2)), pick(CORG['Elétrico']), { g: 0, tam: .05, vida: .25, lon: 3 });
  }
  fechar() {
    this.fechada = true; this.plantar(); for (const n of this.saiu) n.g.visible = true; for (const q of fxs) q.t = q.dur; fxPasso(0); fxPasso(0); fxs = []; tremor = 0; for (const l of this.vis) for (const v of l) { cena.remove(v.m.g); if (v.casco) cena.remove(v.casco); } if (this.pedras) [...this.pedras, this.aro].forEach(some);
    if (this.rival) { const g = this.rival; if (this.convidado) { mundo.remove(g.g); gente.splice(gente.indexOf(g), 1); } else { g.g.position.copy(this.volta[0]); g.g.rotation.y = this.volta[1]; g.ry0 = this.volta[2]; } }
    const a = this.antes; heroi.scale.setScalar(a.heroi); heroi.userData.festa = 0; gente.forEach(g => g.g.scale.setScalar(1.5 * (g.esc || 1))); Object.assign(estado, { u: a.u, d: a.d, r: a.r, v: 0 }); camera.near = a.near; camera.updateProjectionMatrix(); marcasEl.style.visibility = ''; verHeroi.value.w = 1; if (companheiro) { companheiro.g.visible = true; companheiro.lag = null; } heroi.rotation.y = lado(estado.u, 0, estado.r).frente; primeira = true; luta = null; soltarPeles();
  }
}
/* depois da luta, só ficam na memória as esculturas que o mapa ainda mostra (a próxima luta aproveita até 6) */
function soltarPeles() { if (Object.keys(PELES).length <= 6) return; const fica = new Set([companheiro?.especie, jogo.companheiro?.id, ...Object.values(marcos).map(m => m.guarda && m.chave)].map(id => EM_3D[id])); for (const n in PELES) if (!fica.has(n)) { const K = PELES[n]; K.g.dispose(); K.m.map.dispose(); K.m.dispose(); delete PELES[n]; delete PROTO[n]; delete ESCULT[n]; } }
const geoCasco = new THREE.IcosahedronGeometry(1, 1), matCasco = new THREE.MeshToonMaterial({ color: '#c9c7de', gradientMap: degrau, transparent: true, opacity: .34, depthWrite: false }), cPosL = V3(), espacoLuta = { cima: 0, baixo: 0 };
/* chefe: o céu escurece e relampeja */
function tempoRuim(dt) {
  const alvo = luta && luta.chefe && luta.pronta && !luta.foco?.fim ? 1 : 0; tempestade = !luta ? 0 : tempestade + (alvo - tempestade) * (1 - Math.exp(-dt * 1.6)); if (tempestade < .01) return; const s = tempestade; cena.fog.color.lerp(_a.set('#5d6187'), s * .85); cena.background.copy(cena.fog.color); sol.color.lerp(_a.set('#c9c4ff'), s * .6); sol.intensity *= 1 - s * .42; luzCeu.color.lerp(_a.set('#a9a8e0'), s * .7); luzCeu.intensity *= 1 - s * .15;
  if (!reduz && s > .6 && rnd() < dt * .3) clarao = 1; clarao = reduz ? 0 : Math.max(0, clarao - dt * 3.5); if (clarao > 0) { luzCeu.intensity += clarao * 1.1; cena.background.lerp(_a.set('#c9ccff'), Math.min(1, clarao * .7)); }
}
/* Regra da arena: a cada quadro, só aparece ali quem está lutando. Muita coisa do mapa carrega aos poucos (o adversário ou o "?" da parada,
   o monstro que acompanha) e pode ficar pronta com a luta já aberta: esconder uma vez só, no começo, não basta. */
function soQuemLuta(l) {
  for (const id in marcos) { const m = marcos[id]; m.placa.visible = m.anel.visible = false; if (m.guarda) m.guarda.g.visible = false; }
  if (companheiro) companheiro.g.visible = false; for (const n of l.saiu) n.g.visible = false;
}
function passoLuta(dt) {
  dt *= luta.vel; const e = estado, l = luta; e.t += dt; tempo.value = e.t; for (const m of aguas) m.uniforms.t.value = e.t;
  const P = lado(e.u, e.d, e.r); heroi.position.set(P.x, Math.max(pisar(e.u), H(P.x, P.z)) + .03, P.z); heroi.userData.anim(dt, e.t, 0, 0); heroPos.value.copy(heroi.position); for (const q of pos) q.s.visible = false;
  for (const m of gente) { m.g.visible = (Math.abs(m.u - e.u - 5) < 46 || m === l.rival) && !l.saiu.includes(m); if (m.g.visible) aosPoucos(m.g, m === l.rival && m.g.userData.vista ? (m.g.userData.vista.cada = 0, dt) : dt, q => m.g.userData.anim(q, e.t, 0)); } for (const f of animar) f(e.t, dt);
  l.passo(dt); if (!luta) return; soQuemLuta(l); l.camera(dt); aliviarGente(l.rival); clima(); tempoRuim(dt); particulas.passo(dt); if ((quadro++ & 7) === 0) aoLonge(); const c = l.lugar(.5, 0); seguirSol(c.x, c.y, c.z);
}
/* o que o jogo pede */
async function abrirLuta(o) {
  if (luta) luta.fechar(); await fila; const k = regiaoDe(o.parada); if (k !== regiaoPronta) { ocupado = true; estado.rota = []; try { await montarRegiao(k); } finally { ocupado = false; } estado.u = parada(o.parada); }
  estado.rota = []; const menor = async (q) => { const b = await criarBicho(q, q.chefe); if (!q.chefe) { b.g.scale.multiplyScalar(1 / 1.3); b.altura /= 1.3; } return b; }, vez = abrirLuta.vez = (abrirLuta.vez || 0) + 1;
  const bichos = await Promise.all(o.lados.map(l => Promise.all(l.map(menor)))); if (vez !== abrirLuta.vez) return false; const l = luta = new Luta3D(o, bichos);
  /* tudo o que a luta vai mostrar é preparado antes, para nenhum golpe engasgar */
  const longe = { pe: V3(0, -200, 0), meio: V3(0, -199, 0), alt: 1.5, dir: V3(0, 0, 1) }; for (const n of new Set(o.lados.flat().map(q => EM_3D[q.id]).filter(Boolean))) try { PODERFX[n]?.(longe, longe); } catch (erro) { console.error(erro); } brilhar(longe.pe, '#fff', 1); estrela(longe.pe, '#fff', 1); const vistos = l.vis.flat().filter(v => !v.fora); vistos.forEach(v => { v.m.g.visible = true; });
  passoLuta(.016); if (Rz.compileAsync) await Promise.race([Rz.compileAsync(cena, camera), espera(5000)]); if (luta !== l) return false; for (const q of fxs) q.t = q.dur; fxPasso(0); fxPasso(0); fxs = []; tremor = 0; primeira = true; if (l.chefe) l.vis[1].forEach(v => { v.m.g.visible = false; }); passoLuta(.016); desenhar(); return true;
}
const _pr = V3(), naTela = (x, y, z) => { _pr.set(x, y, z).project(camera); return [(_pr.x + 1) / 2 * innerWidth, (1 - _pr.y) / 2 * innerHeight]; };
const lutaApi = {
  abrirLuta, entrada() { luta?.entrada(); }, fecharLuta() { abrirLuta.vez = (abrirLuta.vez || 0) + 1; luta?.fechar(); if (pesou) { pesou = false; avisar('pesado'); } },
  espacoLuta(cima, baixo) { Object.assign(espacoLuta, { cima, baixo }); }, ritmo(v) { if (luta) luta.vel = v; },
  posicoes: () => luta ? luta.vis.map(l => l.map(v => { const b = v.base, [x, y] = naTela(b.x, b.y, b.z), [, topo] = naTela(b.x, b.y + v.alt, b.z); return _pr.z > 1 ? { x: 0, y: innerHeight * .75, alto: 20 } : { x, y, alto: Math.max(20, y - topo) }; })) : null,
  golpe({ lado: L, i, alvo, ms }) { if (!luta) return; const a = luta.vis[L][i], b = luta.vis[1 - L][alvo]; a.inv = { t: 0, dur: ms / 1000, alvo: b }; a.m.acao?.('atacar', ms / 1000); },
  acerto({ lado: L, i, alvo, critico, forte }) { if (!luta) return; const a = luta.vis[L][i], b = luta.vis[1 - L][alvo], k = luta.ref(b), p = k.meio.clone().addScaledVector(luta.F, b.alt * .28 * (L ? 1 : -1)).add(V3(rr(-.15, .15), rr(-.1, .2), 0)), cs = CORG[a.q.elemento] || CORG.Normal, g = critico || forte; b.m.acao?.('golpe'); b.m.tremor = 1; const meu = marcarGolpe(a.m.especie, p, { pe: k.pe, alt: Math.min(b.alt, 2.6) }, luta.F.clone().multiplyScalar(L ? -1 : 1), g); estrela(p, cs[0], (g ? 2.1 : 1.35) * (meu ? .7 : 1) * Math.sqrt(b.alt / 1.4)); jato(p, (g ? 26 : 13) * (meu ? .5 : 1), cs, g ? 6.5 : 4.5, { tam: .075, lon: a.q.elemento === 'Elétrico' ? 2.5 : 1 }); brilhar(p, cs[0], g ? 40 : 18); if (critico || a.alt > 2.4) tremor = Math.max(tremor, .6); },
  poder({ lado: L, i, alvo }) { if (!luta) return; const v = luta.vis[L][i], b = luta.vis[1 - L][alvo], c = luta.ref(v, true); v.m.acao?.('poder', 1.25); juntarPoder(c, CORG[v.q.elemento] || CORG.Normal); const f = PODERFX[EM_3D[v.q.id]]; if (f) f(c, b ? luta.ref(b, true) : null); else { const cs = CORG[v.q.elemento] || CORG.Normal; jato(c.meio, 30, cs, 5, { tam: .09 }); brilhar(c.meio, cs[0], 60); } luta.foco = { v, t: .6 }; },
  cura({ lado: L, i }) { if (luta) jato(luta.ref(luta.vis[L][i]).meio, 10, ['#b8f06a', '#fff'], 2, { g: 1.5, tam: .06 }); }, sangra({ lado: L, i }) { if (luta) jato(luta.ref(luta.vis[L][i]).meio, 8, ['#ff4a2a', '#ff9a3a'], 2.2, { g: -5, tam: .06 }); },
  arruma(ativos) { if (luta) { luta.ativos = [...ativos]; luta.arruma(); } },
  caiu({ lado: L, i }) { if (!luta) return; const l = luta, v = l.vis[L][i]; v.fora = true; v.inv = null; if (v.casco) v.casco.visible = false; v.m.acao?.('cair'); daqui(1, () => { if (luta !== l) return; for (let n = 0; n < 3; n++) jato(v.m.g.position.clone().add(V3(0, .3, 0)), 8, ['#ffffff', '#ffe9b8', '#dfe6ff'], 2.4, { g: 1, tam: .1 }); v.m.g.visible = false; v.sumiu = true; }); },
  estados(l) { if (luta) l.forEach((m, L) => m.forEach((s, i) => { luta.vis[L][i].est = s; })); },
  /* pular: tudo já no lugar em que a luta terminou */
  pronto(ativos) { if (!luta) return; for (const q of fxs) q.t = q.dur; fxPasso(0); fxs = []; luta.ativos = [...ativos]; for (const v of luta.vis.flat()) { v.inv = null; v.est = {}; if (v.casco) v.casco.visible = false; v.m.g.visible = !v.fora; v.sumiu = v.fora; } if (luta.pedras) for (const q of [...luta.pedras, luta.aro]) q.visible = true; luta.pronta = true; luta.arruma(true); },
  marcarFora(l) { if (luta) l.forEach((m, L) => m.forEach((f, i) => { luta.vis[L][i].fora = f; })); },
  fim(L) { if (!luta || L === null || L === undefined) return; const v = luta.vis[L][luta.ativos[L]]; if (!v || v.fora) return; /* o monstro fica normal, sem comemorar (pedido do dono) */ luta.foco = { v, t: 99, fim: 1 }; if (L === 0) heroi.userData.festa = 1; }
};
let pesou = false;
