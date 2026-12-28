/* ===== S4. SANTUÁRIO: toques, letreiros e a conversa com o jogo (js/santuario.js) =====
   Como na Jornada, esta página só mostra e avisa: compras, lugares e humor são decididos pelo servidor. */
const FORA = (() => { try { return window.parent !== window && window.parent.MC2Santuario || {}; } catch { return {}; } })();
function avisar(nome, ...dados) { try { FORA[nome]?.(...dados); } catch (erro) { console.error(erro); } }
const telaEl = document.getElementById('tela'), veuEl = document.getElementById('veu'), marcasEl = document.getElementById('marcas');
/* Nitidez: quantos pixels tem o lado menor da tela. 'pixel' é o visual da Jornada (380, ampliado em quadradinhos); os outros são
   lisos. A escolha só existe na versão de teste. No aparelho com dificuldade, aliviar() desce até os mesmos pixels da Jornada. */
const NITIDEZ = (() => { try { return localStorage.getItem('moncards2-nitidez') || 'nitido'; } catch { return 'nitido'; } })(), LISO = NITIDEZ !== 'pixel';
const LADO = !LISO ? 380 : NITIDEZ === 'medio' ? 560 : Math.max(380, Math.min(LEVE ? 760 : 1080, Math.min(screen.width, screen.height) * devicePixelRatio)), MINIMO = 380 * .72 / LADO;
if (LISO) telaEl.style.imageRendering = 'auto';
const Rz = new THREE.WebGLRenderer({ canvas: telaEl, antialias: LISO, powerPreference: 'high-performance' }); Rz.shadowMap.enabled = true; Rz.shadowMap.type = LEVE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; Rz.shadowMap.autoUpdate = !LEVE;
let escala = 1, poupando = false;
function tamanho() { const w = innerWidth, h = innerHeight; if (!w || !h) return; Rz.setPixelRatio(LADO * escala / Math.min(w, h)); Rz.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); primeira = true; for (const k in letreiros) letreiros[k].larg = 0; }
addEventListener('resize', tamanho);

/* --- letreiros: portal, terrenos fechados e o monstro que ganhou carinho --- */
const letreiros = {};
function letreiro(k, p, texto, classe = '') {
  let d = letreiros[k]; if (!texto) { if (d) d.hidden = true; return; } if (!d) { d = letreiros[k] = document.createElement('div'); marcasEl.appendChild(d); } if (d.textContent !== texto) { d.textContent = texto; d.larg = 0; } if (d.dataset.c !== classe) { d.dataset.c = classe; d.className = 'marca ' + classe; }
  _w.copy(p).project(camera); const x = (_w.x + 1) / 2 * innerWidth, y = (1 - _w.y) / 2 * innerHeight; d.hidden = _w.z > 1 || y < espaco.cima + 6 || y > innerHeight - espaco.baixo - 8 || x < -10 || x > innerWidth + 10; if (d.hidden) return; const m = (d.larg = d.larg || d.offsetWidth) / 2 + 8, cx = clamp(x, m, Math.max(m, innerWidth - m)); d.style.transform = `translate(${cx.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
}
function rotulos() {
  letreiro('portal', V3(portalEm.x, portalEm.y - 3.4, portalEm.z + 3.6), arrumando ? '' : san.textos.portal, 'prox'); for (const l of S.LANDS) { const q = placas.find(p => p.id === l.id); if (l.id !== 'inicio') letreiro(l.id, q ? _v.set(q.x, H(q.x, q.z) + 3, q.z) : _v, q && !arrumando && !mao ? san.textos[l.id] : ''); }
  const n = estado.nome; if (n && (estado.t > n.ate || !n.b.g || arrumando)) estado.nome = null; letreiro('bicho', n?.b.g ? _v.set(n.b.x, n.b.g.position.y + (n.b.m.altura || 2) + .7, n.b.z) : _v, estado.nome ? n.b.o.rotulo : '', 'humor');
}
/* --- o que está embaixo do dedo --- */
const raio = new THREE.Raycaster(), _p2 = new THREE.Vector2();
function chao(x, y) { raio.setFromCamera(_p2.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera); const o = raio.ray.origin, d = raio.ray.direction; let h = 0, q = null; for (let i = 0; i < 4; i++) { const k = (h - o.y) / d.y; q = { x: o.x + d.x * k, z: o.z + d.z * k }; h = clamp(H(clamp(q.x, -60, 60), clamp(q.z, -60, 60)), -1, 6); } return q; }
function alvoDoToque(x, y) {
  const em = (px, py, pz) => { _w.set(px, py, pz).project(camera); return _w.z > 1 ? 1e9 : Math.hypot((_w.x + 1) / 2 * innerWidth - x, (1 - _w.y) / 2 * innerHeight - y); }, met = (px, pz) => { const a = _w.set(px, 1, pz).project(camera).x, b = _w.set(px + 1, 1, pz).project(camera).x; return Math.abs(b - a) / 2 * innerWidth; }; let melhor = null, md = 1;
  const testa = (px, pz, r, alto, o, min = 26) => { const R = Math.max(min, r * met(px, pz)), y0 = H(px, pz); for (let h = 0; h <= alto; h += Math.max(.6, r * .7)) { const d = em(px, y0 + h, pz) / R; if (d < md) { md = d; melhor = o; } } };
  if (!arrumando) { for (const b of bichos) if (b.g?.visible) testa(b.x, b.z, b.raio * 1.1, (b.m.altura || 2) * .8, { bicho: b }, 30); if (melhor) return melhor; testa(S.PORTAL.x, S.PORTAL.z, 1.9, 5, { portal: true }); for (const q of placas) testa(q.x, q.z, 1.1, 3, { terra: q.id }, 34); }
  for (const i of san.items) if (i.placed && (arrumando || i.look)) testa(i.x, i.z, S.defOf(i.kind).r * (i.look ? .8 : 1), (ALTURA[i.kind] || 1) * .8, { item: i.id }, arrumando ? 26 : 0); return melhor;
}
function agir(x, y) {
  const a = alvoDoToque(x, y); if (arrumando) { if (a && a.item !== mao?.id) avisar('pegou', a.item); return a; }
  if (a?.bicho) acariciar(a.bicho); else if (a?.portal) irAte(S.PORTAL.x + .4, S.PORTAL.z + 3.3, .5, () => avisar('tocou', { portal: true })); else if (a?.terra) { const q = placas.find(p => p.id === a.terra); irAte(q.x, q.z, 1.7, () => avisar('tocou', a)); } else if (a?.item) { const i = san.items.find(q => q.id === a.item); irAte(i.x, i.z, S.defOf(i.kind).r + 1.3, () => avisar('tocou', a)); } else { const p = chao(x, y); irAte(p.x, p.z); marcar(p); } return a;
}
/* marca onde a pessoa tocou */
const toqueM = new THREE.Mesh(new THREE.RingGeometry(.34, .46, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff3c0', transparent: true, depthWrite: false })); toqueM.visible = false; toqueM.renderOrder = 24; cena.add(toqueM); let toqueV = 1;
const marcar = p => { if (dentro(p.x, p.z) < 0) return; toqueM.position.set(p.x, H(p.x, p.z) + .12, p.z); toqueV = 0; };
/* toque curto: age. Segurar ou arrastar: o herói segue o dedo (ou a construção que está na mão) */
let dedo = null; const rumoAte = (x, y) => { const p = chao(x, y), dx = p.x - estado.x, dz = p.z - estado.z, d = Math.hypot(dx, dz); estado.dir = d > .7 ? [dx / d, dz / d] : null; if (estado.dir) estado.alvo = estado.chegar = null; };
telaEl.addEventListener('pointerdown', e => { if (dedo || e.button) return; dedo = { id: e.pointerId, x: e.clientX, y: e.clientY, em: performance.now(), move: false }; try { telaEl.setPointerCapture(e.pointerId); } catch {} if (mao) { const a = alvoDoToque(e.clientX, e.clientY), p = chao(e.clientX, e.clientY); dedo.leva = Math.hypot(p.x - mao.x, p.z - mao.z) < Math.max(3.2, S.defOf(mao.i.kind).r * 1.5) || !a; dedo.dx = mao.x - p.x; dedo.dz = mao.z - p.z; if (Math.hypot(dedo.dx, dedo.dz) > 6) dedo.dx = dedo.dz = 0; } });
telaEl.addEventListener('pointermove', e => { if (e.pointerId !== dedo?.id) return; if (!dedo.move && Math.hypot(e.clientX - dedo.x, e.clientY - dedo.y) > 10) dedo.move = true; dedo.ux = e.clientX; dedo.uy = e.clientY; });
const solta = e => { if (e.pointerId !== dedo?.id) return; const d = dedo; dedo = null; estado.dir = teclas(); if (e.type === 'pointerup' && !d.move && performance.now() - d.em < 320) agir(e.clientX, e.clientY); }; telaEl.addEventListener('pointerup', solta); telaEl.addEventListener('pointercancel', solta);
function seguirDedo() { if (!dedo) return; if (mao) { if (dedo.move && dedo.leva) { const p = chao(dedo.ux, dedo.uy); mao.x = clamp(p.x + dedo.dx, -40, 40); mao.z = clamp(p.z + dedo.dz, -42, 40); } return; } if (arrumando) { if (dedo.move) { const p = chao(dedo.ux, dedo.uy), q = chao(dedo.x, dedo.y); const s = { x: estado.x + (q.x - p.x), z: estado.z + (q.z - p.z) }; empurrar(s, .5); estado.x = s.x; estado.z = s.z; dedo.x = dedo.ux; dedo.y = dedo.uy; } return; } if (dedo.move || performance.now() - dedo.em > 320) rumoAte(dedo.ux ?? dedo.x, dedo.uy ?? dedo.y); }
/* setas ou WASD; js/santuario.js manda as teclas para cá */
const apertadas = new Set(), TECLA = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
const teclas = () => { let x = 0, z = 0; for (const k of apertadas) { x += TECLA[k][0]; z += TECLA[k][1]; } const d = Math.hypot(x, z); return d ? [x / d, z / d] : null; };
function tecla(k, baixo) { k = String(k).toLowerCase(); if (!TECLA[k]) return false; if (baixo) apertadas.add(k); else apertadas.delete(k); if (mao) { if (baixo) { mao.x += TECLA[k][0] * .5; mao.z += TECLA[k][1] * .5; } estado.dir = null; } else { estado.dir = teclas(); if (estado.dir) estado.alvo = estado.chegar = null; } return true; }
for (const [n, b] of [['keydown', true], ['keyup', false]]) addEventListener(n, e => { if (tecla(e.key, b)) e.preventDefault(); }); addEventListener('blur', () => { apertadas.clear(); if (!dedo) estado.dir = null; });

/* --- laço --- */
let ligado = false, ant = 0, soma = 0, qt = 0, impar = false;
function desenhar() { if (LEVE && !poupando && (impar = !impar)) Rz.shadowMap.needsUpdate = true; Rz.render(cena, camera); }
function laco(ms) {
  if (!ligado) return; requestAnimationFrame(laco); if (document.hidden || !pronto) { ant = ms; return; } const passou = ms - ant, minimo = estado.v || dedo || mao ? 15 : 31; if (passou < minimo) return; ant = ms; const dt = Math.min(.05, passou / 1000); seguirDedo(); toqueV = Math.min(1, toqueV + dt * 1.8); toqueM.visible = toqueV < 1; toqueM.scale.setScalar(1 + toqueV * .9); toqueM.material.opacity = 1 - toqueV; passo(dt); desenhar();
  if (minimo === 15 && passou < 400) { soma += passou; if (++qt >= 45) { const m = soma / qt; soma = qt = 0; if (m > 26) aliviar(); } }
}
function aliviar() { if (escala > MINIMO + .03) { escala = Math.max(MINIMO, escala - .14); tamanho(); return; } if (!LEVE) return avisar('pesado'); if (poupando) return; poupando = true; Rz.shadowMap.enabled = false; sol.castShadow = false; cena.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); }
let fila = Promise.resolve();
const espera = ms => new Promise(r => setTimeout(r, ms)), igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const mundoApi = {
  /* { lands, items, bichos: [{ id, especie, arte, olha, tamanho, humor, rotulo }], textos }. Pode ser chamado sempre que algo mudar */
  definir(o) { return fila = fila.then(async () => {
    const terras = !pronto || !igual(o.lands, san.lands), coisas = !igual(o.items, san.items), gente1 = !igual(o.bichos, san.bichos), nova1 = pronto && terras ? o.lands.find(l => !san.lands.includes(l)) : null; if (terras) { veuEl.textContent = (nova1 && o.textos[nova1]) || o.textos.titulo; veuEl.classList.remove('pronto'); await espera(pronto ? 320 : 30); } if (mao && coisas) largar(); Object.assign(san, structuredClone(o));
    if (terras) { montar(); if (nova1) { const l = S.LANDS.find(q => q.id === nova1), k = (Math.hypot(l.x, l.z) - 7) / Math.hypot(l.x, l.z); Object.assign(estado, { x: l.x * k, z: l.z * k, alvo: null, dir: null }); empurrar(estado, .5); } andar(.016); primeira = true; pronto = true; passo(.016); await Promise.race([Rz.compileAsync(cena, camera), espera(4000)]); desenhar(); veuEl.classList.add('pronto'); if (nova1) festa(); } else if (coisas) { dispor(); empurrar(estado, .5); }
    if (gente1 || terras) trazerBichos();
  }).catch(erro => { console.error(erro); avisar('falhou'); }); },
  arrumar(sim) { arrumando = sim; estado.alvo = estado.dir = estado.chegar = null; if (!sim) largar(); }, pegar, girar() { if (mao) { mao.turn = (mao.turn + 1) % 8; } },
  posicao: () => mao && { id: mao.id, x: Math.round(mao.x * 10) / 10, z: Math.round(mao.z * 10) / 10, turn: mao.turn, motivo: S.blockedBy(san, mao.i.kind, Math.round(mao.x * 10) / 10, Math.round(mao.z * 10) / 10, mao.id) }, largar,
  /* a construção melhorou: comemora em volta dela */
  brilhar(id) { const i = san.items.find(q => q.id === id); if (i?.placed) jorro(V3(i.x, 2.5, i.z), 44, ['#ffd86a', '#ffffff', '#6fd8ff', '#ff8fb8'], 6, { g: -5, tam: .12, vida: 1.4 }); },
  mostrar(id) { const i = san.items.find(q => q.id === id); if (i?.placed) irAte(i.x, i.z, S.defOf(i.kind).r + 1.3); }, visitar(id) { acariciar(bichos.find(b => b.id === id)); }, tecla,
  espaco(cima, baixo, lado1 = 0) { Object.assign(espaco, { cima, baixo, lado: lado1 }); veuEl.style.padding = `${cima}px 24px ${baixo}px ${24 + lado1}px`; },
  ligar() { if (ligado) return; ligado = true; ant = 0; soma = qt = 0; if (innerWidth && (Rz.domElement.width < 2 || Math.abs(camera.aspect - innerWidth / innerHeight) > .001)) tamanho(); requestAnimationFrame(laco); }, desligar() { ligado = false; apertadas.clear(); estado.dir = null; dedo = null; },
  tocar: agir, medir: () => ({ ...Rz.info.render, geometrias: Rz.info.memory.geometries, texturas: Rz.info.memory.textures, escala, poupando, leve: LEVE }),
  /* retrato de uma peça, para a Loja (gravado em art/santuario/) */
  async retrato(kind, level, style, px = 320) {
    const g = new THREE.Scene(), i = { id: 1, kind, x: 0, z: 0, turn: 0, ...(level ? { look: { level, style } } : {}) }; PLANO = true; if (ARVORES.includes(kind)) plantarTudo({ [kind]: [[0, 0, 0, 1, .6, ESP[kind].c[1]]] }, g); else { const m = molde(i); juntar([[m, base(0, 0, 0, .42)]], g); m.vivo.matrixAutoUpdate = false; m.vivo.matrix.copy(base(0, 0, 0, .42)); g.add(m.vivo); for (const f of m.animar) f(.35, .016); for (const q of m.aguas) q.uniforms.t.value = 1; } PLANO = false;
    const c = luzCeu.clone(), s = sol.clone(), al = new THREE.Object3D(); s.castShadow = false; s.position.copy(SOLDIR).multiplyScalar(50); s.target = al; g.add(c, s, al); g.updateMatrixWorld(true); const b = new THREE.Box3(); g.traverse(o => { if (o.isMesh && o.visible) b.expandByObject(o); }); const ce = b.getCenter(V3()), R = b.getSize(V3()).length() / 2, cam = new THREE.PerspectiveCamera(24, 1, .1, 200), a = 24 * Math.PI / 180; cam.position.set(ce.x, ce.y + Math.sin(a) * 60, ce.z + Math.cos(a) * 60); cam.lookAt(ce); cam.fov = 2 * Math.atan(R * 1.0 / 60) * 180 / Math.PI; cam.updateProjectionMatrix(); verHeroi.value.w = 0;
    const alvo = new THREE.WebGLRenderTarget(px, px, { samples: 4, colorSpace: THREE.SRGBColorSpace }), cor0 = Rz.getClearColor(new THREE.Color()), al0 = Rz.getClearAlpha(); Rz.setClearColor(0, 0); Rz.setRenderTarget(alvo); Rz.clear(); Rz.render(g, cam); const d = new Uint8Array(px * px * 4); Rz.readRenderTargetPixels(alvo, 0, 0, px, px, d); Rz.setRenderTarget(null); Rz.setClearColor(cor0, al0); alvo.dispose();
    const cv = document.createElement('canvas'); cv.width = cv.height = px; const x = cv.getContext('2d'), im = x.createImageData(px, px); for (let j = 0; j < px; j++) im.data.set(d.subarray((px - 1 - j) * px * 4, (px - j) * px * 4), j * px * 4); x.putImageData(im, 0, 0); return cv.toDataURL('image/webp', .86);
  }
};
function festa() { heroi.userData.festa = 1; jorro(heroi.position.clone().setY(3), 44, ['#ffd86a', '#ffffff', '#6fd8ff', '#ff8fb8'], 5, { g: -5, tam: .11, vida: 1.3 }); setTimeout(() => { heroi.userData.festa = 0; }, 1700); }
telaEl.addEventListener('webglcontextlost', e => { e.preventDefault(); ligado = false; avisar('perdido'); });
tamanho(); window.MUNDO_ABERTO = true; avisar('pronto', mundoApi);
