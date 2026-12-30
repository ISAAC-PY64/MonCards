/* ===== S4. SANTUÁRIO: toques, letreiros e a conversa com o jogo (js/santuario.js) =====
   Como na Jornada, esta página só mostra e avisa: compras, lugares e humor são decididos pelo servidor. */
const FORA = (() => { try { return window.parent !== window && window.parent.MC2Santuario || {}; } catch { return {}; } })();
function avisar(nome, ...dados) { try { FORA[nome]?.(...dados); } catch (erro) { console.error(erro); } }
const telaEl = document.getElementById('tela'), veuEl = document.getElementById('veu'), marcasEl = document.getElementById('marcas');
if (LISO) telaEl.style.imageRendering = 'auto';
const Rz = new THREE.WebGLRenderer({ canvas: telaEl, antialias: LISO, powerPreference: 'high-performance' }); Rz.shadowMap.enabled = true; Rz.shadowMap.type = LEVE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; Rz.shadowMap.autoUpdate = !LEVE;
let escala = 1;
function tamanho() { const w = innerWidth, h = innerHeight; if (!w || !h) return; Rz.setPixelRatio(LADO * escala / Math.min(w, h)); Rz.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); primeira = true; for (const k in letreiros) letreiros[k].larg = 0; }
addEventListener('resize', tamanho);

/* --- letreiros: portal, terrenos fechados e o monstro que ganhou carinho --- */
const letreiros = {};
function letreiro(k, p, texto, classe = '') {
  let d = letreiros[k]; if (!texto) { if (d) d.hidden = true; return; } if (!d) { d = letreiros[k] = document.createElement('div'); marcasEl.appendChild(d); } if (d.textContent !== texto) { d.textContent = texto; d.larg = 0; } if (d.dataset.c !== classe) { d.dataset.c = classe; d.className = 'marca ' + classe; }
  _w.copy(p).project(camera); const x = (_w.x + 1) / 2 * innerWidth, y = (1 - _w.y) / 2 * innerHeight; d.hidden = _w.z > 1 || y < espaco.cima + 6 || y > innerHeight - espaco.baixo - 8 || x < -10 || x > innerWidth + 10; if (d.hidden) return; const m = (d.larg = d.larg || d.offsetWidth) / 2 + 8, canto = y < espaco.cima + 128 ? 92 : 0, cx = clamp(x, m, Math.max(m, innerWidth - m - canto)); if ((!classe || k === 'portal') && !comodo && y > innerHeight - espaco.baixo - 96 && (cx - m < 100 || cx + m > innerWidth - 100)) { d.hidden = true; return; } /* nada de placa atrás dos botões Monstros e Arrumar */ /* o canto do botão do portal fica livre */ d.style.transform = `translate(${cx.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
}
let portalVisto = null; // com o portal na tela, o botão que faz o mesmo some (js/santuario.js)
/* com a parede da porta à vista, as placas ficam nela, e não na frente do herói */
const letreiroAlto = () => Boolean(comodo && LADOS.sul?.userData.ve), ladoDaPlaca = () => (letreiroAlto() && Math.sin(cam.g) < -.3 ? -1 : 1);
function rotulos() {
  const alto1 = letreiroAlto(); letreiro('sair', _v.set(0, alto1 ? 3.2 : .3, comodo ? comodo.d / 2 + .5 : 0), comodo && !arrumando ? san.textos.sair : '', 'prox');
  letreiro('porta', _v.set(ladoDaPlaca() * 3.3, alto1 ? 1.5 : .3, comodo ? comodo.d / 2 + .5 : 0), comodo && !arrumando ? san.textos[comodo.fechada ? 'abrir' : 'fechar'] : '');
  if (comodo) { letreiro('portal', _v, ''); for (const l of S.LANDS) letreiro(l.id, _v, ''); } else {
  letreiro('portal', V3(portalEm.x, portalEm.y - 3.4, portalEm.z + 3.6), arrumando ? '' : san.textos.portal, 'prox'); for (const l of S.LANDS) { const q = placas.find(p => p.id === l.id); if (l.id !== 'inicio') letreiro(l.id, q ? _v.set(q.x, H(q.x, q.z) + 3, q.z) : _v, q && !arrumando && !mao ? san.textos[l.id] : ''); }
  }
  const pv = !comodo && !arrumando && letreiros.portal?.hidden === false; if (pv !== portalVisto) avisar('portalNaTela', portalVisto = pv);
  const n = estado.nome; if (n && (estado.t > n.ate || !n.b.g || arrumando)) estado.nome = null; letreiro('bicho', n?.b.g ? _v.set(n.b.x, n.b.g.position.y + (n.b.m.altura || 2) + .7, n.b.z) : _v, estado.nome ? n.b.o.rotulo : '', 'humor');
}
/* --- o que está embaixo do dedo --- */
const raio = new THREE.Raycaster(), _p2 = new THREE.Vector2();
const alturaDoChao = (x, z) => (comodo ? 0 : clamp(H(clamp(x, -60, 60), clamp(z, -60, 60)), -1, 6));
function chao(x, y) { raio.setFromCamera(_p2.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera); const o = raio.ray.origin, d = raio.ray.direction; d.y = Math.min(d.y, -.04); /* perto do horizonte, a câmera livre não toca o chão */ let h = 0, q = null; for (let i = 0; i < 4; i++) { const k = (h - o.y) / d.y; q = { x: o.x + d.x * k, z: o.z + d.z * k }; h = alturaDoChao(q.x, q.z); } return q; }
function alvoDoToque(x, y) {
  const em = (px, py, pz) => { _w.set(px, py, pz).project(camera); return _w.z > 1 ? 1e9 : Math.hypot((_w.x + 1) / 2 * innerWidth - x, (1 - _w.y) / 2 * innerHeight - y); }, met = (px, pz) => { const g = cam.g, a = _w.set(px, 1, pz).project(camera).x, b = _w.set(px + Math.cos(g), 1, pz - Math.sin(g)).project(camera).x; return Math.abs(b - a) / 2 * innerWidth; }; let melhor = null, md = 1;
  const testa = (px, pz, r, alto, o, min = 26, base1 = 0) => { const R = Math.max(min, r * met(px, pz)), y0 = (comodo ? 0 : H(px, pz)) + base1; for (let h = 0; h <= alto; h += Math.max(.6, r * .7)) { const d = em(px, y0 + h, pz) / R; if (d < md) { md = d; melhor = o; } } };
  if (comodo) {
    if (arrumando) { const ordem1 = { tapete: 1, parede: 0 }; for (const i of [...comodo.coisas].sort((a, b) => (ordem1[CM.pieceOf(a.kind).layer] || 0) - (ordem1[CM.pieceOf(b.kind).layer] || 0))) { const def = CM.pieceOf(i.kind), { w, d } = CM.sizeOf(i.kind, i.turn); if (def.layer === 'tapete') { if (!melhor) testa(i.x, i.z, Math.min(w, d) / 2, 0, { item: i.id }); } else testa(i.x, i.z, def.layer ? w / 2 : Math.max(w, d) / 2, def.layer ? .6 : 1.4, { item: i.id }, 24, def.layer ? 2.3 : 0); } return melhor; }
    for (const b of bichos) if (b.g?.visible) testa(b.x, b.z, b.raio * 1.1, (b.m.altura || 2) * .8, { bicho: b }, 30); if (!melhor) { const alto1 = letreiroAlto(); testa(0, comodo.d / 2 + .3, 1, alto1 ? 3.2 : 0, { sair: true }, 34); testa(ladoDaPlaca() * 3.3, comodo.d / 2 + .5, 1.6, 0, { porta: true }, 34, alto1 ? 1.5 : 0); } return melhor;
  }
  if (!arrumando) { for (const b of bichos) if (b.g?.visible) testa(b.x, b.z, b.raio * 1.1, (b.m.altura || 2) * .8, { bicho: b }, 30); if (melhor) return melhor; testa(S.PORTAL.x, S.PORTAL.z, 1.9, 5, { portal: true }); for (const q of placas) testa(q.x, q.z, 1.1, 3, { terra: q.id }, 34); }
  for (const i of san.items) if (i.placed && (arrumando || i.look)) testa(i.x, i.z, S.defOf(i.kind).r * (i.look ? .8 : 1), (ALTURA[i.kind] || 1) * .8, { item: i.id }, arrumando ? 26 : 0); return melhor;
}
function agir(x, y) {
  const a = alvoDoToque(x, y); if (arrumando) { /* o que está sendo experimentado vai para onde a pessoa toca */ if (mao && (!mao.id || !a)) { const p = chao(x, y); mao.x = p.x; mao.z = p.z; } else if (a && a.item !== mao?.id) avisar('pegou', a.item); return a; }
  if (a?.bicho) acariciar(a.bicho); else if (a?.sair) irAte(0, comodo.d / 2 - .6, .3, () => avisar('saiu')); else if (a?.porta) avisar('porta'); else if (a?.portal) irAte(S.PORTAL.x + .4, S.PORTAL.z + 3.3, .5, () => avisar('tocou', { portal: true })); else if (a?.terra) { const q = placas.find(p => p.id === a.terra); irAte(q.x, q.z, 1.7, () => avisar('tocou', a)); } else if (a?.item) { const i = san.items.find(q => q.id === a.item), e = entradas().find(q => q.kind === i.kind); if (e?.livre) irAte(e.x, e.z, .15, () => entrar(e)); else { irAte(i.x, i.z, S.defOf(i.kind).r + 1.3); if (e) avisar('bloqueada'); } } /* as opções da construção ficam no modo Arrumar */ else { const p = chao(x, y); marcar(irAte(p.x, p.z)); /* a marca fica onde o herói vai parar */ } return a;
}
/* marca onde a pessoa tocou */
const toqueM = new THREE.Mesh(new THREE.RingGeometry(.34, .46, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff3c0', transparent: true, depthWrite: false })); toqueM.visible = false; toqueM.renderOrder = 24; cena.add(toqueM); let toqueV = 1;
const marcar = p => { if (!comodo && dentro(p.x, p.z) < 0) return; toqueM.position.set(p.x, alturaDoChao(p.x, p.z) + .12, p.z); toqueV = 0; };
/* dois dedos (ou a rodinha do mouse) aproximam e afastam; na câmera livre, um dedo gira a vista */
const dedos = new Map(); let pinca = 0; const vao = () => { const [a, b] = [...dedos.values()]; return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); }, podeZoom = () => !mao && !pincel && !(comodo && arrumando), guardarZoom = () => { if (!comodo) try { localStorage.setItem('moncards2-zoom', cam.zoom.toFixed(3)); } catch {} };
try { const z = Number(localStorage.getItem('moncards2-zoom')); if (z) cam.zoom = cam.z = clamp(z, ...ZOOM); } catch {}
telaEl.addEventListener('pointerdown', e => { if (e.button) return; if (e.isPrimary) { dedos.clear(); pinca = 0; } dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (dedos.size === 2 && podeZoom()) { pinca = vao(); dedo = null; estado.dir = teclas(); cam.vel = 0; try { telaEl.setPointerCapture(e.pointerId); } catch {} } });
telaEl.addEventListener('pointermove', e => { const d = dedos.get(e.pointerId); if (!d) return; d.x = e.clientX; d.y = e.clientY; if (pinca && dedos.size === 2) { const v = vao(); darZoom(pinca / v); pinca = v; } });
for (const n of ['pointerup', 'pointercancel']) telaEl.addEventListener(n, e => { dedos.delete(e.pointerId); if (pinca && !dedos.size) { pinca = 0; guardarZoom(); } });
telaEl.addEventListener('wheel', e => { e.preventDefault(); if (!podeZoom()) return; darZoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * (e.ctrlKey ? .008 : .0016))); clearTimeout(guardarZoom.vez); guardarZoom.vez = setTimeout(guardarZoom, 400); }, { passive: false });
/* toque curto: age. Segurar ou arrastar: o herói segue o dedo (ou a construção que está na mão) */
let dedo = null; const rumoAte = (x, y) => { const p = chao(x, y), dx = p.x - estado.x, dz = p.z - estado.z, d = Math.hypot(dx, dz); estado.dir = d > .7 ? [dx / d, dz / d] : null; if (estado.dir) estado.alvo = estado.chegar = null; };
telaEl.addEventListener('pointerdown', e => { if (dedo || pinca || e.button) return; cam.vel = 0; dedo = { id: e.pointerId, x: e.clientX, y: e.clientY, em: performance.now(), move: false }; try { telaEl.setPointerCapture(e.pointerId); } catch {} if (mao) { const a = alvoDoToque(e.clientX, e.clientY), p = chao(e.clientX, e.clientY); dedo.leva = comodo || Math.hypot(p.x - mao.x, p.z - mao.z) < Math.max(3.2, S.defOf(mao.i.kind).r * 1.5) || !a; dedo.dx = mao.x - p.x; dedo.dz = mao.z - p.z; if (Math.hypot(dedo.dx, dedo.dz) > 6) dedo.dx = dedo.dz = 0; } });
telaEl.addEventListener('pointermove', e => { if (e.pointerId !== dedo?.id) return; if (!dedo.move && Math.hypot(e.clientX - dedo.x, e.clientY - dedo.y) > 10) { dedo.move = true; arrastarDoChao(); if (girando()) { dedo.ux = e.clientX; dedo.uy = e.clientY; dedo.gt = e.timeStamp; estado.dir = teclas(); } } if (dedo.move && girando()) { const dx = e.clientX - dedo.ux, dt = Math.max(4, e.timeStamp - dedo.gt); girarCamera(dx, e.clientY - dedo.uy); cam.vel = mix(cam.vel, clamp(-dx * 6.2 / dt, -5, 5), .5); dedo.gt = e.timeStamp; } dedo.ux = e.clientX; dedo.uy = e.clientY; });
/* em Arrumar, dá para arrastar direto o que já está no lugar: soltou onde cabe, ficou */
function arrastarDoChao() { if (!arrumando || mao || pincel) return; const a = alvoDoToque(dedo.x, dedo.y); if (!a?.item || FORA.pegou?.(a.item, true) !== true || !pegar(a.item)) return; const p = chao(dedo.x, dedo.y); Object.assign(dedo, { leva: true, solta: true, dx: mao.x - p.x, dz: mao.z - p.z }); }
const solta = e => { if (e.pointerId !== dedo?.id) return; if (dedo.solta) { seguirDedo(); dedo = null; moverMao(0); avisar('soltou'); return; } const d = dedo; dedo = null; if (e.timeStamp - (d.gt || 0) > 90) cam.vel = 0; estado.dir = teclas(); if (pincel) { if (!traco) pintar(chao(d.x, d.y)); acabarTraco(); return; } if (e.type === 'pointerup' && !d.move && performance.now() - d.em < 320) agir(e.clientX, e.clientY); }; telaEl.addEventListener('pointerup', solta); telaEl.addEventListener('pointercancel', solta);
function seguirDedo() { if (!dedo) return; if (mao) { if (dedo.move && dedo.leva) { const p = chao(dedo.ux, dedo.uy); mao.x = clamp(p.x + dedo.dx, -40, 40); mao.z = clamp(p.z + dedo.dz, -42, 40); const m = 40, vx = dedo.ux < m ? -1 : dedo.ux > innerWidth - m ? 1 : 0, vz = dedo.uy < espaco.cima + m ? -1 : dedo.uy > innerHeight - espaco.baixo - 16 ? 1 : 0; if (vx || vz) olharPara(estado.x + vx * .16, estado.z + vz * .16); } return; } if (arrumando && pincel) return pintarNoDedo(dedo.ux ?? dedo.x, dedo.uy ?? dedo.y); if (arrumando) { if (dedo.move) { const p = chao(dedo.ux, dedo.uy), q = chao(dedo.x, dedo.y); olharPara(estado.x + (q.x - p.x), estado.z + (q.z - p.z)); dedo.x = dedo.ux; dedo.y = dedo.uy; } return; } if (dedo.move && girando()) return; if (dedo.move || performance.now() - dedo.em > 320) rumoAte(dedo.ux ?? dedo.x, dedo.uy ?? dedo.y); }
/* setas ou WASD; js/santuario.js manda as teclas para cá */
const apertadas = new Set(), TECLA = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
const teclas = () => { let x = 0, z = 0; for (const k of apertadas) { x += TECLA[k][0]; z += TECLA[k][1]; } const d = Math.hypot(x, z), g = girando() ? cam.g : 0, c = Math.cos(g), s = Math.sin(g); /* "para cima" é sempre para o fundo da tela */ return d ? [(x * c + z * s) / d, (z * c - x * s) / d] : null; };
function tecla(k, baixo) { k = String(k).toLowerCase(); if ('+=-'.includes(k) && k && podeZoom()) { if (baixo) { darZoom(k === '-' ? 1.12 : 1 / 1.12); guardarZoom(); } return true; } if (!TECLA[k]) return false; if (baixo) apertadas.add(k); else apertadas.delete(k); if (mao) { if (baixo) { const u = comodo ? .5 : 1; mao.x = mao.em.x + TECLA[k][0] * u; mao.z = mao.em.z + TECLA[k][1] * u; } estado.dir = null; } else { estado.dir = teclas(); if (estado.dir) estado.alvo = estado.chegar = null; } return true; }
for (const [n, b] of [['keydown', true], ['keyup', false]]) addEventListener(n, e => { if (tecla(e.key, b)) e.preventDefault(); }); addEventListener('blur', () => { apertadas.clear(); if (!dedo) estado.dir = null; });

/* --- laço --- */
let ligado = false, ant = 0, soma = 0, qt = 0;
function desenhar() { if (LEVE) Rz.shadowMap.needsUpdate = true; Rz.render(cena, camera); }
function laco(ms) {
  if (!ligado) return; requestAnimationFrame(laco); if (document.hidden || !pronto) { ant = ms; return; } const passou = ms - ant, minimo = estado.v || dedo || mao || pinca || cam.vel || Math.abs(cam.z - zoomQuer()) > .003 ? 15 : 31; if (passou < minimo) return; ant = ms; const dt = Math.min(.05, passou / 1000); seguirDedo(); if (apertadas.size && girando() && !dedo) estado.dir = teclas(); toqueV = Math.min(1, toqueV + dt * 1.8); toqueM.visible = toqueV < 1; toqueM.scale.setScalar(1 + toqueV * .9); toqueM.material.opacity = 1 - toqueV; passo(dt); desenhar();
  if (minimo === 15 && passou < 400) { soma += Math.min(passou, 60); /* uma engasgada ao carregar não conta como lentidão */ if (++qt >= 45) { const m = soma / qt; soma = qt = 0; if (m > LENTO) aliviar(); } }
}
function aliviar() { if (escala > MINIMO + .03) { escala = Math.max(MINIMO, escala - .14); tamanho(); } } /* só a nitidez muda, e pouco: luz, sombras e plantas são sempre as mesmas (decisão do dono) */
let fila = Promise.resolve();
const espera = ms => new Promise(r => setTimeout(r, ms)), igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const mundoApi = {
  /* { lands, items, bichos: [{ id, especie, arte, olha, tamanho, humor, rotulo }], textos }. Pode ser chamado sempre que algo mudar */
  definir(o) { trocarHeroi(o.heroi); return fila = fila.then(async () => {
    o = { roads: {}, ...o }; const ruas = !igual(o.roads, san.roads), terras = !pronto || !igual(o.lands, san.lands), coisas = !igual(o.items, san.items), gente1 = !igual(o.bichos, san.bichos), sala1 = o.comodo ? o.comodo.id + o.comodo.style : '', muda = sala1 !== (comodo ? comodo.id + comodo.estilo : ''), nova1 = pronto && terras ? o.lands.find(l => !san.lands.includes(l)) : null; if (terras || muda) { veuEl.textContent = (nova1 && o.textos[nova1]) || (muda && o.comodo?.nome) || o.textos.titulo; veuEl.classList.remove('pronto'); if (pronto) await espera(320); } const mexeu = o.comodo && !igual(o.comodo.items, san.comodo?.items); if (mao && (coisas || mexeu || muda)) largar(); if (terras && comodo) { saiuDe = comodo.id; trocarComodo(null); } Object.assign(san, structuredClone(o)); if (comodo && o.comodo && !muda) comodo.fechada = o.comodo.fechada;
    if (ruas && !traco) refazerEstradas(); if (terras) { refazerEstradas(); montar(); if (nova1) { const l = S.LANDS.find(q => q.id === nova1), k = (Math.hypot(l.x, l.z) - 7) / Math.hypot(l.x, l.z); Object.assign(estado, { x: l.x * k, z: l.z * k, alvo: null, dir: null }); soltar(estado, .5, false, true); } if (o.comodo) trocarComodo(o.comodo); andar(.016); primeira = true; pronto = true; passo(.016); await Promise.race([Rz.compileAsync(cena, camera), espera(4000)]); desenhar(); veuEl.classList.add('pronto'); if (nova1) festa(); } else if (muda) { saiuDe = comodo?.id; trocarComodo(o.comodo); passo(.016); await Promise.race([Rz.compileAsync(cena, camera), espera(4000)]); desenhar(); veuEl.classList.add('pronto'); } else if (mexeu) { moveis(o.comodo); dispor(); } else if ((coisas || ruas) && !comodo) dispor();
    if (gente1 || terras) trazerBichos();
  }).catch(erro => { console.error(erro); avisar('falhou'); }); },
  /* o mundo já aparece? · o que se vê agora e onde o herói está, para a passagem de um mundo ao outro · volta para onde estava (antes de definir) */
  aberto: () => veuEl.classList.contains('pronto'), foto() { if (!pronto || comodo || arrumando) return null; desenhar(); return telaEl; }, lugar: () => (pronto && !comodo && !arrumando ? { x: estado.x, z: estado.z, rumo: estado.rumo } : null),
  voltar(q) { Object.assign(estado, q); heroi.rotation.y = q.rumo; },
  /* câmera livre (gira em volta do herói) ou fixa */
  camera(livre) { cam.livre = Boolean(livre); cam.vel = 0; }, estrada: escolherPincel,
  arrumar(sim) { arrumando = sim; escolherPincel(null); estado.alvo = estado.dir = estado.chegar = estado.rota = null; if (!sim) { largar(); soltar(estado, .5, false, true); primeira = true; } }, pegar, experimentar, girar: girarMao,
  posicao() { if (!mao) return null; moverMao(0); return { id: mao.id, ...mao.em, turn: mao.turn, motivo: motivoDaMao() }; }, largar,
  /* a construção melhorou: comemora em volta dela */
  brilhar(id) { const i = san.items.find(q => q.id === id); if (i?.placed) jorro(V3(i.x, 2.5, i.z), 44, ['#ffd86a', '#ffffff', '#6fd8ff', '#ff8fb8'], 6, { g: -5, tam: .12, vida: 1.4 }); },
  mostrar(id) { const i = san.items.find(q => q.id === id); if (i?.placed) irAte(i.x, i.z, S.defOf(i.kind).r + 1.3); }, visitar(id) { acariciar(bichos.find(b => b.id === id)); }, tecla,
  espaco(cima, baixo, lado1 = 0) { Object.assign(espaco, { cima, baixo, lado: lado1 }); veuEl.style.padding = `${cima}px 24px ${baixo}px ${24 + lado1}px`; },
  ligar() { if (ligado) return; ligado = true; ant = 0; soma = qt = 0; if (innerWidth && (Rz.domElement.width < 2 || Math.abs(camera.aspect - innerWidth / innerHeight) > .001)) tamanho(); requestAnimationFrame(laco); }, desligar() { ligado = false; apertadas.clear(); dedos.clear(); pinca = 0; estado.dir = null; dedo = null; },
  tocar: agir, sair() { if (comodo) irAte(0, comodo.d / 2 - .6, .3, () => avisar('saiu')); }, medir: () => ({ ...Rz.info.render, geometrias: Rz.info.memory.geometries, texturas: Rz.info.memory.textures, escala, leve: LEVE }),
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
