/* ===== S6b. INTERIORES: os cômodos =====
   Na mesma página do Santuário (um mundo 3D só na memória): ao entrar, o terreno some e o cômodo é montado no centro. As paredes
   entre a câmera e a sala se recolhem, para se ver tudo (na câmera fixa, a da frente nunca aparece). Regras e medidas: rules/rooms.js. Sem luz nova: só mudam as cores das que já existem. */
const CM = MC2Rooms, somadorDeLuz = new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: .2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexColors: false });
const CEU_FORA = { fundo: '#c6eaf2', ceu: '#d6ecff', chao: '#a9b86a', forca: 1.75, sol: '#fff0cc', solForca: sol.intensity, perto: cena.fog.near, longe: cena.fog.far };
const TOM = { casa: ['#2b1a1f', '#fff0dc', '#c99a6a', 1.7, 2.2], moinho: ['#251c20', '#fff2dc', '#b9a184', 1.7, 2.1], treino: ['#241a26', '#fff4e6', '#c9a878', 1.8, 2.2], acampamento: ['#1a2238', '#ffe9cc', '#b98a5a', 1.6, 2] };
/* janela vista de dentro: céu claro, moldura, cortina e o sol no chão */
function janelaDentro(p, x, z, w, h, y, K, pano = K.pano) {
  p(M.luz, caixa(w, h, .06), x, y, z + .02, '#bfe9ff'); p(M.luz, caixa(w, h * .34, .07), x, y - h * .33, z + .02, '#a5dc7a'); p(M.luz, bola(.2, 12), x + w * .24, y + h * .2, z + .02, '#fffbe0', null, [1, 1, .4]);
  for (const s of [-1, 1]) { p(M.tabua, caixa(.16, h + .3, .2), x + s * (w / 2 + .04), y, z + .08, madeira); p(M.tabua, caixa(w + .4, .16, .2), x, y + s * (h / 2 + .04), z + .08, madeira); } p(M.tabua, caixa(.08, h, .1), x, y, z + .08, madeira); p(M.tabua, caixa(w, .08, .1), x, y + .06, z + .08, madeira); p(M.tabua, caixa(w + .6, .1, .42), x, y - h / 2 - .1, z + .18, '#b97a45');
  if (pano) { p(M.liso, cil(.045, .045, w + 1, 8), x, y + h / 2 + .3, z + .24, OURO, [0, 0, Math.PI / 2]); for (const s of [-1, 1]) { p(M.liso, bola(.09, 8), x + s * (w / 2 + .5), y + h / 2 + .3, z + .24, OURO); for (let i = 0; i < 3; i++) p(M.liso, cil(.09, .13, h + .3, 8), x + s * (w / 2 + .3 - i * .15), y + .08, z + .24, i % 2 ? K.pano2 : pano, null, [1, 1, .7]); p(M.liso, new THREE.TorusGeometry(.2, .035, 5, 12), x + s * (w / 2 + .16), y - .25, z + .24, OURO, [Math.PI / 2, 0, 0], [1, .7, 1]); } }
}
function raioDeSol(g, x, z, w) { const q = new THREE.BufferGeometry(), a = w / 2, y = 3.1, d = 3.4; q.setAttribute('position', new THREE.Float32BufferAttribute([x - a, y, z + .1, x + a, y, z + .1, x + a + 1.5, .06, z + d + 1.4, x - a + 1.5, .06, z + d + 1.4], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); const m = new THREE.Mesh(q, somadorDeLuz); m.renderOrder = 18; const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute([x - a + .7, .07, z + 1.7, x + a + .7, .07, z + 1.7, x + a + 1.5, .07, z + d + 1.4, x - a + 1.5, .07, z + d + 1.4], 3)); c.setIndex([0, 2, 1, 0, 3, 2]); const n = new THREE.Mesh(c, somadorDeLuz); n.renderOrder = 18; g.add(m, n); }
/* piso de tábuas; "cores" se alternam */
function tabuas(p, w, d, cores, larg = .5) { const n = Math.round(w / larg); for (let i = 0; i < n; i++) { const x = -w / 2 + (i + .5) * w / n; let z = -d / 2, k = 0; while (z < d / 2 - .01) { const l = Math.min(d / 2 - z, k ? 3.2 : 1.2 + hash(i, 5) * 2.2); p(M.tabua, caixa(w / n - .03, .1, l - .03), x, -.05, z + l / 2, cores[Math.floor(hash(i, k + 9) * cores.length)]); z += l; k++; } } }
/* paredes do fundo e dos lados; a da câmera é só um degrau, com a passagem no meio */
function paredes(p, w, d, h, mat, cor, cap = madEsc) {
  const e = .35; p(mat, caixa(w + e * 2, h, e), 0, h / 2, -d / 2 - e / 2, cor); p(M.tabua, caixa(w + e * 2 + .1, .2, e + .16), 0, h + .06, -d / 2 - e / 2, cap);
  for (const s of [-1, 1]) { p(mat, caixa(e, h, d), s * (w / 2 + e / 2), h / 2, 0, cor); p(M.tabua, caixa(e + .16, .2, d + e), s * (w / 2 + e / 2), h + .06, e / 2, cap); p(M.tabua, caixa(e + .06, h + .1, .3), s * (w / 2 + e / 2), h / 2, d / 2 + .12, cap); p(M.tabua, caixa(w / 2 - 1.2, .26, .3), s * (w / 4 + .65), .02, d / 2 + .16, cap); }
  /* a entrada: soleira e capacho */ p(M.pedra, caixa(2.6, .12, 1.1), 0, -.07, d / 2 + .5, '#e8dfcf'); p(M.liso, caixa(1.9, .05, 1), 0, .03, d / 2 - .55, '#7a4526'); p(M.liso, caixa(1.66, .055, .78), 0, .035, d / 2 - .55, '#c98d50'); p(M.liso, estrelaGeo(.22, .02), 0, .07, d / 2 - .55, '#7a4526', [-Math.PI / 2, 0, 0]);
}
/* o que se vê pela porta, do lado de fora */
const paisagem = (p, d, l = 2.6) => { const z = d / 2 + .42; p(M.luz, caixa(l, 2.7, .04), 0, 1.35, z, '#bfe9ff'); p(M.luz, caixa(l, 1.5, .05), 0, .76, z, '#a5dc7a'); p(M.luz, bola(.8, 14), -l * .2, 1.5, z, '#8fcf68', null, [1, .55, .03]); p(M.luz, bola(.6, 14), l * .27, 1.5, z, '#8fcf68', null, [1, .5, .03]); };
/* a parede da frente, com a porta: só se vê quando a câmera livre olha do fundo da sala. "beira": altura do rodapé */
function frente(p, w, d, h, mat, cor, cap, beira, corB) {
  const e = .35, vao = 1.3, alta = Math.min(2.7, h - .7), z = d / 2 + e / 2, l = w / 2 + e - vao; for (const s of [-1, 1]) { p(mat, caixa(l, h, e), s * (vao + l / 2), h / 2, z, cor); p(M.tabua, caixa(w / 2 - vao, beira, .1), s * (vao + (w / 2 - vao) / 2), beira / 2, d / 2 - .05, corB); p(M.tabua, caixa(.26, alta, e + .2), s * (vao - .02), alta / 2, z, cap); }
  p(mat, caixa(vao * 2, h - alta, e), 0, (h + alta) / 2, z, cor); p(M.tabua, caixa(vao * 2 + .5, .26, e + .24), 0, alta, z, cap); p(M.tabua, caixa(w + e * 2 + .1, .2, e + .16), 0, h + .06, z, cap); /* o lado de fora */ paisagem(p, d);
}
const rodape = (p, w, d, h, cor, alto = 0, cor2 = madeira) => { p(M.tabua, caixa(w, h, .1), 0, h / 2, -d / 2 + .05, cor); for (const s of [-1, 1]) p(M.tabua, caixa(.1, h, d), s * (w / 2 - .05), h / 2, 0, cor); if (alto) { p(M.tabua, caixa(w, .12, .18), 0, h, -d / 2 + .09, cor2); for (const s of [-1, 1]) p(M.tabua, caixa(.18, .12, d), s * (w / 2 - .09), h, 0, cor2); } };
const DESENHO = {
  casa(p, g, w, d, K) {
    tabuas(p, w, d, ['#c98f58', '#c08550', '#d29a62']); paredes(p, w, d, 4, M.reboco, K.reb); frente(p, w, d, 4, M.reboco, K.reb, madEsc, 1.05, '#a8703f'); rodape(p, w, d, 1.05, '#a8703f', 1); for (let x = -w / 2 + .5; x < w / 2; x += .5) p(M.tabua, caixa(.05, .95, .05), x, .5, -d / 2 + .11, madeira);
    for (const x of [-w / 2 + .1, w / 2 - .1]) p(M.tabua, caixa(.24, 4, .2), x, 2, -d / 2 + .08, madeira); p(M.tabua, caixa(w, .24, .22), 0, 3.86, -d / 2 + .1, madeira); for (const s of [-1, 1]) { p(M.tabua, caixa(.2, 4, .24), s * (w / 2 - .08), 2, 0, madeira); p(M.tabua, caixa(.22, .24, d), s * (w / 2 - .1), 3.86, 0, madeira); }
    for (const [x, l] of CM.roomOf('casa').windows) { janelaDentro(p, x, -d / 2, l - .5, 1.5, 2.45, K); raioDeSol(g, x, -d / 2, l - .5); }
  },
  moinho(p, g, w, d, K) {
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) p(M.calcada, caixa(.96, .1, .96), -w / 2 + .5 + i, -.05 - hash(i, j) * .02, -d / 2 + .5 + j, ['#e6dac4', '#dccdb4', '#efe4d0'][Math.floor(hash(i, j + 4) * 3)]); paredes(p, w, d, 4.2, M.pedra, K.pedra, madeira); frente(p, w, d, 4.2, M.pedra, K.pedra, madeira, .34, '#a3937e'); rodape(p, w, d, .34, '#a3937e');
    for (const x of [-w / 2 + .14, w / 2 - .14]) p(M.tabua, caixa(.3, 4.2, .28), x, 2.1, -d / 2 + .12, madEsc); p(M.tabua, caixa(w, .3, .3), 0, 4, -d / 2 + .14, madEsc); for (const [x, l] of CM.roomOf('moinho').windows) { janelaDentro(p, x, -d / 2, l - .5, 1.4, 2.35, K, null); raioDeSol(g, x, -d / 2, l - .5); }
    /* o eixo das pás entra pela parede do lado e gira */ const eixo = new THREE.Group(), l = new Lote(); l.semRegiao = 1; const q = l.em(null); q(M.tabua, cil(.17, .17, 1.5, 12), .2, 0, 0, madEsc, [0, 0, Math.PI / 2]); q(M.liso, cil(.24, .24, .16, 14), .9, 0, 0, OURO, [0, 0, Math.PI / 2]); l.fechar(eixo, contMundo); const roda1 = engrenagem(.8, 14, '#b97a45'); roda1.rotation.y = Math.PI / 2; const giro = new THREE.Group(); giro.add(roda1); giro.position.x = .55; eixo.add(giro); eixo.position.set(-w / 2, 2.8, -.6); LADOS.oeste.add(eixo); animar.push(t => { eixo.rotation.x = t * .6; }); p(M.tabua, caixa(.2, .24, 2.4), -w / 2 + .1, 2.4, -.6, madeira);
  },
  treino(p, g, w, d, K) {
    tabuas(p, w, d, ['#e3b679', '#dcab6b', '#e9c088'], .7); paredes(p, w, d, 4.2, M.reboco, '#fff4e0', '#8a2b26'); frente(p, w, d, 4.2, M.reboco, '#fff4e0', '#8a2b26', .8, '#8a5a38'); rodape(p, w, d, .8, '#8a5a38', 1, '#5d3622');
    for (const x of [-w / 2 + .16, -1.75, 1.75, w / 2 - .16]) { p(M.liso, cil(.19, .19, 4.1, 14), x, 2.05, -d / 2 + .18, '#a93730'); p(M.pedra, caixa(.56, .26, .5), x, .13, -d / 2 + .24, '#cfc4b2'); p(M.liso, cil(.22, .22, .14, 14), x, 3.5, -d / 2 + .18, OURO); } p(M.liso, caixa(w, .3, .34), 0, 4.02, -d / 2 + .16, '#a93730'); for (const s of [-1, 1]) p(M.liso, caixa(.34, .3, d), s * (w / 2 - .14), 4.02, 0, '#a93730');
    /* portas de papel, com a luz de fora */ for (const [x, l] of CM.roomOf('treino').windows) { p(M.luz, caixa(l - .3, 2.1, .06), x, 2.15, -d / 2 + .03, '#fff6dc'); for (let i = 0; i <= 4; i++) p(M.tabua, caixa(.07, 2.16, .1), x - (l - .3) / 2 + i * (l - .3) / 4, 2.15, -d / 2 + .08, madEsc); for (const y of [1.1, 1.8, 2.5, 3.2]) p(M.tabua, caixa(l - .2, .07, .1), x, y, -d / 2 + .08, madEsc); raioDeSol(g, x, -d / 2, l - .4); }
    p(M.liso, new THREE.TorusGeometry(2.9, .06, 4, 54), 0, .012, -.4, K.pano, [Math.PI / 2, 0, 0], [1, 1, .25]);
  },
  acampamento(p, g, w, d, K) {
    p(M.liso, caixa(w + .7, .1, d + .7), 0, -.07, 0, '#8d6a48'); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) p(M.pano, caixa(w / 5 - .06, .04, d / 4 - .06), -w / 2 + (i + .5) * w / 5, -.01, -d / 2 + (j + .5) * d / 4, (i + j) % 2 ? '#d8b983' : '#cfae76');
    /* o pano do fundo, em gomos até o alto, e a barra dos lados */ const alto = 4.6, beira = 1.5, n = 10, hh = x => beira + (alto - beira) * (1 - Math.abs(x) / (w / 2)); for (let i = 0; i < n; i++) { const a = -w / 2 + i * w / n, b = a + w / n, f = new THREE.Shape(); f.moveTo(a, 0); f.lineTo(b, 0); f.lineTo(b, hh(b)); f.lineTo(a, hh(a)); p(M.liso, new THREE.ExtrudeGeometry(f, { depth: .08, bevelEnabled: false }), 0, 0, -d / 2 - .1, i % 2 ? K.pano2 : K.telha); /* a frente da tenda: o mesmo pano, aberto no meio */ if (Math.abs(a + b) > 2.6) p(M.liso, new THREE.ExtrudeGeometry(f, { depth: .08, bevelEnabled: false }), 0, 0, d / 2 + .3, i % 2 ? K.pano2 : K.telha); else { const c = new THREE.Shape(); c.moveTo(a, 2.7); c.lineTo(b, 2.7); c.lineTo(b, hh(b)); c.lineTo(a, hh(a)); p(M.liso, new THREE.ExtrudeGeometry(c, { depth: .08, bevelEnabled: false }), 0, 0, d / 2 + .3, i % 2 ? K.pano2 : K.telha); } }
    paisagem(p, d, 2);
    for (const s of [-1, 1]) { for (let j = 0; j < 9; j++) p(M.liso, caixa(.08, beira + .15, d / 9), s * (w / 2 + .1), beira / 2, -d / 2 + (j + .5) * d / 9, j % 2 ? K.pano2 : K.telha, [0, 0, s * .1]); const c = Math.hypot(w / 2, alto - beira); p(M.tabua, cil(.09, .1, c + .3, 8), s * w / 4, (alto + beira) / 2 + .03, -d / 2 + .06, madeira, [0, 0, s * Math.atan2(w / 2, alto - beira)]); p(M.tabua, cil(.11, .13, beira + .3, 8), s * (w / 2 - .02), beira / 2, -d / 2 + .08, madEsc); p(M.tabua, cil(.09, .11, beira + .5, 8), s * (w / 2 + .04), beira / 2, d / 2, madEsc); p(M.liso, bola(.15, 9), s * (w / 2 + .04), beira + .25, d / 2, K.ouro); p(M.tabua, cil(.06, .06, d, 7), s * (w / 2 + .02), beira + .1, 0, madeira, [Math.PI / 2, 0, 0]); }
    p(M.tabua, cil(.12, .15, alto + .1, 10), 0, alto / 2, -d / 2 + .12, madEsc); p(M.liso, bola(.2, 10), 0, alto + .1, -d / 2 + .1, K.ouro); lampada(p, .55, 3.05, -d / 2 + .3, 2); p(M.tabua, caixa(.7, .07, .07), .3, 3.42, -d / 2 + .3, madEsc); BRILHO.push([V3(.55, 3.05, -d / 2 + .5), 3.6, 1]);
    p(M.liso, caixa(1.9, .05, 1), 0, .03, d / 2 - .55, '#7a4526'); p(M.liso, caixa(1.66, .055, .78), 0, .035, d / 2 - .55, '#c98d50'); p(M.liso, estrelaGeo(.22, .02), 0, .07, d / 2 - .55, '#7a4526', [-Math.PI / 2, 0, 0]);
  }
};
/* o chão ocupado pelos móveis, em círculos; tapete, quadro e cama de monstro não atrapalham */
const pisoDoMovel = i => { const def = CM.pieceOf(i.kind); if (def.layer || def.soft) return []; const { w, d } = CM.sizeOf(i.kind, i.turn), r = Math.min(w, d) / 2, sobra = Math.max(w, d) / 2 - r, n = sobra ? Math.ceil(sobra / (r * .5)) + 1 : 1; return Array.from({ length: n }, (_, k) => { const u = n > 1 ? -sobra + 2 * sobra * k / (n - 1) : 0; return w >= d ? [i.x + u, i.z, r] : [i.x, i.z + u, r]; }); };
/* --- a porta: duas folhas baixas, para não tapar a sala. Fechada, nenhum monstro fica dentro; aberta, eles entram aos poucos --- */
const CABEM = 3, portinholas = [];
function montarPorta(g, d, K) {
  const pano = comodo.id === 'acampamento' ? K.telha : '#b97a45'; portinholas.length = 0;
  for (const s of [-1, 1]) { const f = new THREE.Group(), l = new Lote(); l.semRegiao = 1; const q = l.em(null); for (let i = 0; i < 4; i++) q(M.tabua, caixa(.27, 1.2 + i * .07, .1), -s * (.15 + i * .285), .66 + i * .035, 0, i % 2 ? pano : '#a8703f'); for (const y of [.35, 1]) q(M.tabua, caixa(1.14, .13, .06), -s * .58, y, .07, madEsc); q(M.liso, bola(.075, 9), -s * .98, .74, .1, OURO); q(M.tabua, caixa(.16, 1.5, .16), s * .02, .7, 0, madEsc); l.fechar(f, contMundo); f.position.set(s * 1.2, 0, d / 2 + .16); f.userData.s = s; f.userData.k = comodo.fechada ? 0 : 1; portinholas.push(f); g.add(f); }
  animar.push((t, dt) => { const abre = !comodo || !comodo.fechada || bichos.some(b => b.entrou) || estado.z > comodo.d / 2 - 1 && Math.abs(estado.x) < 1.4 ? 1 : 0; for (const f of portinholas) { const u = f.userData; u.k += (abre - u.k) * (1 - Math.exp(-(dt || 0) * 6)); u.v = (u.v ?? 1) + ((LADOS.sul?.userData.ve ? -1 : 1) - (u.v ?? 1)) * (1 - Math.exp(-(dt || 0) * 9)); /* vista do fundo da sala, a porta abre para dentro */ f.rotation.y = u.s * 1.8 * u.k * u.v; } });
}
function cuidarDaPorta(dt) {
  const d = comodo.d / 2, dentro1 = bichos.filter(b => b.entrou);
  if (comodo.fechada) {
    for (const b of dentro1) { if (b.passa?.k >= 0) continue; if (!b.passa) { b.passa = { vezes: 0 }; b.carinho = b.golpes = 0; b.chamado = b.vem = false; b.alvo = b.rota = null; if (estado.alvo && estado.chegar) estado.alvo = estado.chegar = estado.rota = null; }
      if (b.alvo && !semMovimento) continue; const longe = Math.hypot(b.x, b.z - d) > b.raio + 1; if (longe && !semMovimento && b.passa.vezes++ < 4 && mandar(b, 0, d - b.raio - .1, null, undefined, 1.5)) continue;
      b.alvo = b.rota = null; b.passa = { k: 0, sai: true, de: [b.x, b.z], ate: longe ? [b.x, b.z] : [0, d + 1.5] }; }
    comodo.prox = 1.2; return;
  }
  for (const b of dentro1) if (b.passa && b.passa.k === undefined) { b.passa = null; b.alvo = b.rota = null; b.espera = 1; }
  if ((comodo.prox -= dt) > 0 || dentro1.length >= CABEM || dentro1.some(b => b.passa) || [estado, ...dentro1].some(q => Math.hypot(q.x, q.z - d + 1) < 1.9)) return;
  const [b] = bichos.filter(q => q.g && !q.entrou).sort((p, q) => (p.longe ?? 99) - (q.longe ?? 99)); if (!b) return;
  Object.assign(b, { entrou: true, x: 0, z: d + 1.5, rumo: Math.PI, alvo: null, rota: null, carinho: 0, golpes: 0, nadando: false, v: 0, passa: { k: 0, de: [0, d + 1.5], ate: [0, d - b.raio - .35] } }); comodo.prox = rr(5, 10);
}
/* passa pela porta. Lá fora não há chão: o monstro cresce ao chegar e diminui ao sair, sempre por igual */
function atravessar(b, dt, t) {
  const p = b.passa, longe = Math.hypot(p.ate[0] - p.de[0], p.ate[1] - p.de[1]); p.k = Math.min(1, p.k + (semMovimento ? 1 : dt / Math.max(.5, longe / 1.8))); b.x = mix(p.de[0], p.ate[0], p.k); b.z = mix(p.de[1], p.ate[1], p.k); if (longe) b.rumo = Math.atan2(p.ate[0] - p.de[0], p.ate[1] - p.de[1]);
  b.tam ??= b.g.scale.x; b.g.scale.setScalar(b.tam * Math.max(.01, p.sai ? 1 - smooth(.6, 1, p.k) : smooth(0, .4, p.k))); b.g.visible = true; b.v += (.6 - b.v) * (1 - Math.exp(-dt * 7)); b.m.v = b.v; virarPara(b.g, b.rumo, 1 - Math.exp(-dt * 9)); b.g.position.set(b.x, .02, b.z); b.m.anima(dt, t);
  if (p.k < 1) return; b.passa = null; b.g.scale.setScalar(b.tam); if (p.sai) { b.entrou = false; b.longe = 50 + rnd() * 9; b.g.visible = false; } else { b.espera = .2; soltar(b, b.raio, true); }
}
/* --- as paredes: cada lado é um grupo, com o que está pendurado nele. Só aparece o lado que a câmera vê por dentro ---
   Na câmera fixa são sempre o fundo e os dois lados. Quem sai da frente desce para o chão e deixa um degrau baixo no lugar */
const LADOS = {}, degraus = {}; let quadros = null;
const ladoDe = (x, y, z, w, d) => (z < -d / 2 + .5 && (y > .1 || z < -d / 2) ? 'norte' : z > d / 2 + .15 && y > .3 || z > d / 2 + .2 && y >= 0 || z > d / 2 - .1 && Math.abs(x) < w / 2 - .4 && y > .1 ? 'sul' : y > .1 && Math.abs(x) > w / 2 - .5 ? (x < 0 ? 'oeste' : 'leste') : null);
function separarLados(g, w, d) {
  const lotes = {}; for (const k of ['norte', 'sul', 'leste', 'oeste']) { const l = new Lote(); l.semRegiao = 1; lotes[k] = { l, p: l.em(null) }; LADOS[k] = new THREE.Group(); LADOS[k].userData.k = null; g.add(LADOS[k]); }
  const chao1 = L.em(null), p = (mat, geo, x, y, z, ...o) => { const k = ladoDe(x, y, z, w, d); (k ? lotes[k].p : chao1)(mat, geo, x, y, z, ...o); };
  return { p, fechar() { L.fechar(g, contMundo, false); for (const k in lotes) lotes[k].l.fechar(LADOS[k], contMundo, false); const deg = (k, a, b, x, z) => { const l = new Lote(); l.semRegiao = 1; l.em(null)(M.tabua, caixa(a, .26, b), x, .02, z, madEsc); degraus[k] = new THREE.Group(); l.fechar(degraus[k], contMundo, false); g.add(degraus[k]); }; deg('norte', w + .7, .3, 0, -d / 2 - .16); deg('leste', .3, d, w / 2 + .16, 0); deg('oeste', .3, d, -w / 2 - .16, 0); } };
}
function verParedes(dt) {
  const { x, z } = camera.position, w = comodo.w / 2, d = comodo.d / 2, falta = { norte: z + d, sul: d - z, leste: w - x, oeste: x + w }; /* quanto a câmera está para dentro da linha da parede */
  for (const k in LADOS) { const g = LADOS[k], u = g.userData, ve = falta[k] > (u.ve ? -.3 : .3); if (u.k === null || !dt || semMovimento) u.k = ve ? 1 : 0; else u.k = clamp(u.k + (ve ? 1 : -1) * dt * 5); u.ve = ve; g.visible = u.k > 0; g.scale.y = Math.max(.001, smooth(0, 1, u.k)); if (degraus[k]) degraus[k].visible = u.k < 1; if (k === 'norte' && quadros) { quadros.visible = g.visible; quadros.scale.y = g.scale.y; } }
}
let sala = null, animaSala = [], dentroAntes = null;
function disporComodo() {
  if (arranjo) descarta(arranjo); arranjo = new THREE.Group(); cena.add(arranjo); animaA = [...animaSala]; aguasA = []; obst = []; const lotes = [], pendurados = []; quadros = new THREE.Group(); arranjo.add(quadros);
  for (const i of comodo.coisas) { if (i.id === mao?.id) continue; obst.push(...pisoDoMovel(i)); const m = molde(i), mx = base(i.x, 0, i.z, i.turn * Math.PI / 4), pende = CM.pieceOf(i.kind).layer === 'parede', pai = pende ? quadros : arranjo; (pende ? pendurados : lotes).push([m, mx]); const g = m.vivo; if (g.children.length) { g.matrixAutoUpdate = false; g.matrix.copy(mx); pai.add(g); animaA.push(...m.animar); } luzes(m.brilho.map(([p, s, q]) => [p.clone().applyMatrix4(mx), s, q]), m.fumaca.map(p => p.clone().applyMatrix4(mx)), pai, animaA); }
  juntar(lotes, arranjo); juntar(pendurados, quadros); arranjo.updateMatrixWorld(true); refazerMalha(); if (!arrumando) soltar(estado, .5, false, true); replanejar(); for (const b of bichos) if (b.g && b.entrou && !(b.passa?.k >= 0)) { soltar(b, b.raio, true); b.alvo = b.rota = null; }
}
function montarSala() {
  const antes = [mundo, animar, aguas, fumaca, BRILHO], g = new THREE.Group(); mundo = g; animar = []; aguas = []; fumaca = []; BRILHO = []; PLANO = true; L.semRegiao = 1;
  const sep = separarLados(g, comodo.w, comodo.d); DESENHO[comodo.id](sep.p, LADOS.norte, comodo.w, comodo.d, COR[comodo.estilo] || COR[1]); sep.fechar(); montarPorta(g, comodo.d, COR[comodo.estilo] || COR[1]); animaSala = [...animar]; const br = BRILHO; PLANO = false; [mundo, animar, aguas, fumaca, BRILHO] = antes; luzes(br, [], LADOS.norte, animaSala); sala = g; cena.add(g); g.updateMatrixWorld(true);
}
function clima(dentro1) { const [fundo, ceu, chao, forca, solF] = dentro1 ? TOM[comodo.id] : [CEU_FORA.fundo, CEU_FORA.ceu, CEU_FORA.chao, CEU_FORA.forca, CEU_FORA.solForca]; cena.background.set(fundo); cena.fog.color.set(fundo); cena.fog.near = dentro1 ? 60 : CEU_FORA.perto; cena.fog.far = dentro1 ? 90 : CEU_FORA.longe; luzCeu.color.set(ceu); luzCeu.groundColor.set(chao); luzCeu.intensity = forca; sol.intensity = solF; }
/* { id, style, items } ou null. Quem chama cobre a tela com o véu */
function trocarComodo(o) {
  if (mao) largar(); if (sala) { descarta(sala); sala = null; animaSala = []; } estado.alvo = estado.dir = estado.chegar = estado.rota = null;
  if (o) {
    if (!comodo) { cam.fora = [cam.giro, cam.inc]; cam.giro = cam.g = cam.vel = 0; cam.inc = VISTA_DENTRO[camera.aspect < .8 ? 'pe' : 'deitada'].inc; /* entra sempre de frente para a sala */ dentroAntes = { x: estado.x, z: estado.z }; for (const b of bichos) { b.fora = { x: b.x, z: b.z }; b.longe = Math.hypot(b.x - estado.x, b.z - estado.z); b.entrou = false; b.alvo = b.rota = b.passa = null; b.carinho = b.golpes = 0; b.nadando = false; } } /* quem estava mais perto entra primeiro */
    const r = CM.roomOf(o.id); cam.sala = 1; comodo = { id: o.id, w: r.w, d: r.d, estilo: o.style, fechada: o.fechada, prox: 1.6 }; moveis(o); mundo.visible = estradas.visible = false; Object.assign(estado, { x: 0, z: r.d / 2 - 3.6, rumo: Math.PI }); montarSala(); clima(true); dispor();
  } else {
    comodo = null; if (cam.fora) { [cam.giro, cam.inc] = cam.fora; cam.g = cam.giro; cam.vel = 0; cam.fora = null; } mundo.visible = estradas.visible = true; clima(false); const casa1 = san.items.find(i => i.placed && i.kind === saiuDe); if (casa1) { estado.x = casa1.x; estado.z = casa1.z + S.defOf(casa1.kind).r + 1.2; estado.rumo = 0; } else if (dentroAntes) Object.assign(estado, dentroAntes); for (const b of bichos) { if (b.passa) { b.passa = null; if (b.tam) b.g.scale.setScalar(b.tam); } if (b.fora && !b.entrou) { b.x = b.fora.x; b.z = b.fora.z; } else if (b.entrou) { b.x = estado.x + rr(-2, 2); b.z = estado.z + 1.5; } b.entrou = false; b.fora = null; b.alvo = b.rota = null; } dispor(); const e = entradas().find(q => q.kind === saiuDe); if (e?.livre) Object.assign(estado, { x: e.x, z: e.z, rumo: e.giro });
  }
  primeira = true;
}
let saiuDe = null;
/* --- a porta vista de fora: passou por ela, entrou (pedido do dono) ---
   PORTAS: para cada nível, onde o herói fica na frente da porta e para onde ela dá. Medidas do desenho em s2pecas.js */
const PORTAS = { casa: [[-.65, 2.75, 0], [-.76, 3.05, 0], [-.77, 3.6, 0]], moinho: [[0, 2.8, 0], [0, 3.2, 0], [0, 3.55, 0]], acampamento: [null, [-.6, 1.9, .35], [-.5, 2.1, .35]], treino: [[0, 3.9, 0], [0, 3.9, 0], [0, 4.4, 0]] };
/* o centro de treinamento é aberto, sem porta: quem passa por ele não entra, só quem toca nele */
const SEM_PORTA = ['treino'];
let vistas = { malha: null, l: [] };
/* { kind, x, z, giro, livre }: o lugar livre mais perto de cada porta; refeito quando algo muda de lugar */
function entradas() {
  if (vistas.malha === malha) return vistas.l; const { maior } = ilhasDe(.5, false), l = [];
  for (const i of san.items) { if (!i.placed || !CM.isOpen(san, i.kind)) continue; const [px, pz, a] = PORTAS[i.kind][i.look.level - 1] || PORTAS[i.kind][1], [x, z] = girado(i, px, pz), c = maior ? celulaPerto(x, z, .5, false, maior) : -1, livre = c >= 0 && Math.hypot(celX(c) - x, celZ(c) - z) < 2; l.push({ kind: i.kind, x: livre ? celX(c) : x, z: livre ? celZ(c) : z, giro: a + i.turn * Math.PI / 4, livre }); }
  vistas = { malha, l }; return l;
}
function entrar(e) { if (estado.t < (estado.entrou || 0)) return; estado.entrou = estado.t + 1.5; estado.alvo = estado.dir = estado.chegar = estado.rota = null; dedo = null; estado.rumo = e.giro + Math.PI; avisar('entrar', e.kind); }
function verPortas() {
  if (comodo || !estado.v) return; const { x, z, rumo, alvo, chegar } = estado; if (chegar) return;
  for (const e of entradas()) if (e.livre && !SEM_PORTA.includes(e.kind) && Math.hypot(e.x - x, e.z - z) < .6 && -Math.sin(rumo) * Math.sin(e.giro) - Math.cos(rumo) * Math.cos(e.giro) > .75 && (!alvo || Math.hypot(alvo.x - e.x, alvo.z - e.z) < 1.3)) return entrar(e);
}
function moveis(o) { comodo.todos = o.items; comodo.coisas = o.items.filter(i => i.room === comodo.id); }

const VISTA_DENTRO = { pe: { fov: 44, inc: 43 }, deitada: { fov: 36, inc: 39 } };
function camaraDoComodo(dt) {
  const pe = camera.aspect < .8, V = pe ? VISTA_DENTRO.pe : VISTA_DENTRO.deitada, nova1 = primeira; seguirVista(dt, girando(), V.inc, k => (primeira ? 1 : 1 - Math.exp(-dt * k))); const a = V.inc * Math.PI / 180, meia = Math.tan(V.fov * Math.PI / 360), livre = clamp((innerHeight - espaco.cima - espaco.baixo) / innerHeight, .4, 1); /* o cômodo inteiro na tela, com um limite para o herói não ficar pequeno */
  const D0 = clamp(Math.max((comodo.w + 1.4) / 2 / (meia * camera.aspect), (comodo.d * Math.sin(a) + 4.6) / 2 / (meia * livre)), 17, pe ? 31 : 27) + (pe ? 1 : 3), P = estado, D = D0 * cam.z, i1 = cam.i * GRAU, sg = Math.sin(cam.g), cg = Math.cos(cam.g), larg = Math.abs(comodo.w * cg) + Math.abs(comodo.d * sg), fundo = Math.abs(comodo.d * cg) + Math.abs(comodo.w * sg);
  /* "u" e "v": o herói visto pela câmera, para o lado e para perto dela */ const sobra = Math.max(0, larg / 2 + .9 - meia * camera.aspect * D), sobraZ = Math.max(0, (fundo * Math.sin(i1) + 4.6) / 2 - meia * livre * D), u = clamp(P.x * cg - P.z * sg, -sobra, sobra), v = clamp(P.x * sg + P.z * cg, -sobraZ, sobraZ) - .9;
  cAlvo.lerp(_w.set(u * cg + v * sg, .6, v * cg - u * sg), primeira ? 1 : 1 - Math.exp(-dt * (cam.livre ? 12 : 5))); camera.fov = V.fov; camera.position.set(cAlvo.x + sg * Math.cos(i1) * D, cAlvo.y + Math.sin(i1) * D, cAlvo.z + cg * Math.cos(i1) * D); camera.lookAt(cAlvo); verParedes(nova1 ? 0 : dt); const al = clamp((espaco.baixo - espaco.cima) / 2 / innerHeight, -.1, .24); sobeTela += (al - sobeTela) * (primeira ? 1 : 1 - Math.exp(-dt * 5)); camera.setViewOffset(innerWidth, innerHeight, -espaco.lado / 2, innerHeight * sobeTela, innerWidth, innerHeight); primeira = false; camera.updateMatrixWorld();
  _w.copy(heroi.position); _w.y += 1.5; _w.applyMatrix4(camera.matrixWorldInverse); verHeroi.value.set(_w.x, _w.y, _w.z, arrumando ? 0 : 1);
}
/* --- decorar --- */
function pegarMovel(o, junto) {
  const i = typeof o === 'object' ? o : comodo.todos.find(q => q.id === o); if (!i) return false; if (mao) largar(); const { id } = i, giro = junto?.turn || 0, aqui = i.room === comodo.id, s = aqui ? i : CM.freeSpot({ furniture: comodo.todos }, comodo.id, i.kind, junto?.x ?? 0, junto ? junto.z : CM.pieceOf(i.kind).layer === 'tapete' ? 0 : -comodo.d / 2, id, giro) || { x: 0, z: 0 }; /* o móvel novo começa junto da parede do fundo */
  mao = { id, i, x: s.x, z: s.z, turn: aqui ? i.turn : giro, g: new THREE.Group() }; estado.alvo = estado.dir = null; moldarMao(); dispor(); cena.add(mao.g); placaMao.visible = true; grade.visible = CM.pieceOf(i.kind).layer !== 'parede'; mao.motivo = undefined; moverMao(0); return true;
}
function girarMovel() {
  if (CM.pieceOf(mao.i.kind).layer === 'parede') return; const cabia = !motivoDaMao(); mao.turn = (mao.turn + 2) % 8; const { x, z } = CM.snap(comodo.id, mao.i.kind, mao.x, mao.z, mao.turn), f = { furniture: comodo.todos };
  if (cabia && CM.blockedBy(f, comodo.id, mao.i.kind, x, z, mao.id, mao.turn)) Object.assign(mao, CM.freeSpot(f, comodo.id, mao.i.kind, x, z, mao.id, mao.turn)); /* virado não coube: vai para o lugar livre mais perto */
}
function moverMovel(dt) {
  const m = mao, def = CM.pieceOf(m.i.kind), parede = def.layer === 'parede', { w, d } = CM.sizeOf(m.i.kind, m.turn), k = dt ? 1 - Math.exp(-dt * 26) : 1; m.x = clamp(m.x, -comodo.w / 2 - 1, comodo.w / 2 + 1); m.z = clamp(m.z, -comodo.d / 2 - 1, comodo.d / 2 + 1); const c = m.em = CM.snap(comodo.id, m.i.kind, m.x, m.z, m.turn); m.vx = mix(m.vx ?? c.x, c.x, k); m.vz = mix(m.vz ?? c.z, c.z, k);
  const giro = m.turn * Math.PI / 4; m.giro = m.giro === undefined ? giro : m.giro + Math.atan2(Math.sin(giro - m.giro), Math.cos(giro - m.giro)) * (1 - Math.exp(-dt * 14)); m.g.position.set(m.vx, parede || def.layer ? .03 : .08, m.vz + (parede ? .04 : 0)); m.g.rotation.y = m.giro;
  if (parede) { placaMao.rotation.set(0, 0, 0); placaMao.scale.set(w, 2, 1); placaMao.position.set(m.vx, 2.55, m.vz + .03); } else { placaMao.rotation.set(-Math.PI / 2, 0, 0); placaMao.scale.set(w, d, 1); placaMao.position.set(m.vx, .1, m.vz); } grade.scale.setScalar(.5); grade.position.set(Math.round(m.vx * 2) / 2, .09, Math.round(m.vz * 2) / 2);
  const motivo = motivoDaMao(); if (motivo !== m.motivo) { m.motivo = motivo; placaMao.material.color.set(motivo ? '#ff6a5a' : '#7dff8a'); avisar('lugar', motivo); }
}
Object.assign(PONTOS, { 'm-ninho': [[0, 0, 0, 'descansar']], 'm-boneco': [[0, 1.9, Math.PI, 'atacar']], 'm-pancada': [[0, 1.9, Math.PI, 'atacar']], 'm-lareira': [[0, 1.8, Math.PI, 'descansar']], 'm-aquario': [[0, 1.6, Math.PI, 'olhar']], 'm-tapete': [[0, 0, 0, 'descansar']] });
