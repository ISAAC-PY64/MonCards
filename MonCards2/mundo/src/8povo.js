/* ===== 8c. MORADORES: gente, crianças e bichos que vivem na vila e na cidade =====
   Cada morador é uma malha só (corpo, contorno e rosto), com ossos. Para acrescentar um, chame
   pess(...) dentro de VIDA_VILA, VIDA_CIDADE, VIDA_BOSQUE ou VIDA_MONTANHA. Medidas: u = distância na estrada, d = lado (+ direita). */
let povoar, povoPasso, povo = [], maisGente = {};
{
const chaoEm = (u, d) => { const P = lado(u, d); return V3(P.x, Math.max(H(P.x, P.z), Math.abs(d) < 3.4 ? pisar(u) : -99) + .04, P.z); };
/* objeto solto feito de peças; "junto" põe direto no cenário, sem custo por quadro */
function coisa(u, d, rot, s, f) { const aj = AJ.gente('bicho', u, d); u = aj.u; d = aj.d; rot += aj.giro; s *= aj.a?.fora ? 0 : AJ.novo?.esc || aj.esc; const g = new THREE.Group(), l = new Lote(); l.semRegiao = 1; const em = l.em(null); LV = .5; f((mat, ...a) => em(mat === M.luz ? mat : M.liso, ...a)); LV = LV0; l.fechar(g, contNpc0); g.position.copy(chaoEm(u, d)); g.rotation.y = rot; g.scale.setScalar(s); mundo.add(g); AJ.itens.push(Object.assign(aj, { g, gente: 'bicho', novo: AJ.novo })); return g; }
const contNpc0 = matContorno(.017, '#2c1a28');
const virar = (g, alvo, k) => { g.rotation.y += Math.atan2(Math.sin(alvo - g.rotation.y), Math.cos(alvo - g.rotation.y)) * k; };
/* pess(nome, u, d, giro, opções): nome em GENTE3D; giro 0 olha para a câmera, PI olha para longe dela. Parada, a pessoa faz o próprio ofício
   opções: rota [[u, d]]   caminha por esses pontos         vel, espera   metros por segundo e pausa em cada ponto
           acena           cumprimenta o herói quando ele passa            senta         sentado num banco do cenário
           acao            'parado', 'falar', 'comemorar'...: no lugar do ofício         faz(t, n)     algo a mais a cada quadro
           diz             chave das falas em data/jornada.json            caminho       rota da estrada (d conta a partir dela) */
/* Lugares calmos (pedido do dono, 29/12/2026): metade das pessoas da vila, da cidade e da vila dos mineiros fica em casa. Ninguém foi apagado:
   para alguém voltar, tire o nome daqui. Quem ficou é quem tem fala ou faz par com um objeto. */
const EM_CASA = [['MeninoLoiro', 'MeninoAzul', 'MeninaAmarelo', 'Mae', 'MeninoPescador', 'RapazFlores', 'Senhora', 'Vizinha', 'Rapaz'], ['MoradoraColina', 'MeninoPescador', 'Avo', 'Rapaz', 'RapazFlores', 'Carregador', 'Mae', 'MeninoLoiro', 'Senhora', 'MeninaAmarelo'], ['MeninoLoiro'], ['CarregadorCristais', 'VarredoraMontanha', 'MeninoLoiro']];
function pess(nome, u, d, giro, o = {}) {
  const aj = AJ.gente('pessoa:' + nome, u, d, o.caminho);
  if (!AJ.novo && !aj.a?.volta && EM_CASA[REGIOES.indexOf(RG)]?.includes(nome)) { gastar(2); AJ.emCasa.push(Object.assign(aj, { nome })); return {}; }
  if (aj.du !== undefined) { u = aj.u; d = aj.d; giro += aj.giro; if (o.rota) o.rota = o.rota.map(([a, b]) => [a + aj.du, b + aj.dd]); } if (nome === 'MocaMorena') o.faz = null; /* sem a vizinha do lado, ela não fala sozinha */
  const g = criarPessoa(nome, { leve: true, trabalha: true, banco: !o.senta, depois: true }), crianca = nome.startsWith('Menin'); g.scale.setScalar(1.5 * (AJ.novo?.esc || aj.esc)); if (o.caminho) { d += px(u, o.caminho) - rx(u); } g.position.copy(chaoEm(u, d)); g.rotation.y = giro; mundo.add(g); const n = Object.assign({ g, u, d, crianca, ry: giro, v: 0, i: 0, para: rnd() * 2, perto: 0, f: rnd() * 5, fora: aj.a?.fora }, o); povo.push(n); AJ.itens.push(Object.assign(aj, { g, n, nome, gente: 'pessoa', novo: AJ.novo })); return n;
}
const bicho4 = (g, u, d, tick, raio) => { povo.push({ g, u, d, bicho: tick, f: rnd() * 6, raio }); return g; };
povoPasso = function (dt, t) {
  const h = heroi.position, longe = (LEVE ? 34 : 46) * (AJ.longe || 1);
  for (const n of povo) {
    const g = n.g, vis = !n.fora && Math.abs(n.u - estado.u - 5) < longe; g.visible = vis; if (!vis) continue; if (n.bicho) { n.bicho(g, t + n.f, dt, n); continue; }
    let av = 0; const dh = Math.hypot(g.position.x - h.x, g.position.z - h.z);
    if (n.rota) { const [ru, rd] = n.rota[n.i], A = chaoEm(ru, rd), dx = A.x - g.position.x, dz = A.z - g.position.z, q = Math.hypot(dx, dz); if (n.para > 0) { n.para -= dt; } else if (q < .25) { n.i = (n.i + 1) % n.rota.length; n.para = n.espera ? n.espera * rr(.6, 1.4) : 0; } else { const freia = !(n.vel > 3) && dh < 2.4 && (dx * (h.x - g.position.x) + dz * (h.z - g.position.z)) > 0; if (!freia) { const s = Math.min(q, (n.vel || 1.7) * dt); g.position.x += dx / q * s; g.position.z += dz / q * s; const uu = -g.position.z, y = Math.max(H(g.position.x, g.position.z), Math.abs(g.position.x - rx(uu)) < 3.4 ? pisar(uu) : -99) + .04; g.position.y += (y - g.position.y) * Math.min(1, dt * 12); n.u = uu; av = 1; } virar(g, Math.atan2(dx, dz), 1 - Math.exp(-dt * 8)); } }
    n.v += (av - n.v) * (1 - Math.exp(-dt * 8)); const falando = conversa.quem === n && n.v < .3 && !n.senta;
    if (n.acena) { n.perto += ((dh < 9 ? 1 : 0) - n.perto) * (1 - Math.exp(-dt * 4)); if (n.perto > .03 && n.v < .3) virar(g, Math.atan2(h.x - g.position.x, h.z - g.position.z), n.perto * dt * 5); else if (!n.rota) virar(g, n.ry, dt * 2); }
    g.userData.perto = n.acena ? n.perto : 0; g.userData.acao = falando ? 'falar' : n.v < .3 && n.perto <= .4 && n.acao || (n.puxa ? 'imagem' : null); aosPoucos(g, dt, q => passada(g, q, t + n.f, n.v * (n.vel || 1.7))); if (n.faz) n.faz(t + n.f, n);
  }
}
/* --- bichos --- */
const desenhaCao = c => p => { p(0, bola(.2, 12), 0, .36, 0, c, null, [.85, .85, 1.6]); p(0, bola(.17, 12), 0, .58, .34, c); p(0, bola(.09, 9), 0, .53, .5, '#f3e2c0'); p(0, bola(.035, 7), 0, .56, .58, '#2a1c1c'); for (const x of [-1, 1]) { p(0, bola(.07, 8), x * .14, .62, .3, '#8a5530', null, [.5, 1.4, .8]); p(0, bola(.022, 6), x * .07, .62, .49, '#1a1420'); for (const z of [-.2, .22]) p(0, cil(.045, .05, .3, 7), x * .1, .15, z, c); } p(0, tubo([[0, .42, -.3], [0, .6, -.45], [0, .72, -.4]], () => .04, 6, 6), 0, 0, 0, '#f3e2c0'); };
const cao = (u, d, rot, c) => coisa(u, d, rot, 1.5, desenhaCao(c));
const gato = (u, d, rot, c) => bicho4(coisa(u, d, rot, 1.3, p => { p(0, bola(.15, 12), 0, .2, 0, c, null, [.9, 1.3, 1]); p(0, bola(.12, 12), 0, .46, .06, c); for (const x of [-1, 1]) { p(0, new THREE.ConeGeometry(.045, .1, 4), x * .07, .57, .05, c); p(0, bola(.018, 6), x * .045, .47, .17, '#1a1420'); } p(0, tubo([[0, .06, -.1], [.2, .05, -.12], [.3, .12, .05]], () => .03, 6, 6), 0, 0, 0, c); }), u, d, (g, t) => { g.scale.y = 1.3 * (1 + .025 * Math.sin(t * 2)); });
/* galinha: cisca, anda um pouco e foge de quem chega perto */
const galinha = (u, d, c = '#fff6e6') => bicho4(coisa(u, d, rnd() * 6, 1.35, p => { p(0, bola(.15, 11), 0, .24, 0, c, null, [.85, .9, 1.2]); p(0, bola(.08, 9), 0, .43, .13, c); p(0, new THREE.ConeGeometry(.03, .08, 5), 0, .42, .23, '#f2a02e', [Math.PI / 2, 0, 0]); p(0, bola(.035, 6), 0, .51, .13, '#d9332c', null, [.5, 1, 1.3]); p(0, bola(.08, 7), 0, .34, -.17, c, [.6, 0, 0], [.6, 1.2, .8]); for (const x of [-.05, .05]) p(0, cil(.012, .012, .14, 5), x, .07, 0, '#f2a02e'); }), u, d, (g, t, dt, n) => {
  if (!n.casa) n.casa = g.position.clone(); n.tr = (n.tr || 0) - dt; let fuga = null; for (const q of povo) if (q.vel > 3 && q.g.visible && q.g.position.distanceTo(g.position) < 2.6) fuga = q.g.position; if (heroi.position.distanceTo(g.position) < 2.4) fuga = heroi.position; if (fuga) { n.dir = Math.atan2(g.position.x - fuga.x, g.position.z - fuga.z) + Math.sin(t * 5) * .5; n.anda = .5; } else if (n.tr < 0) { n.tr = rr(1.5, 4); n.anda = rnd() < .6 ? rr(.4, 1) : 0; const l = V3().subVectors(n.casa, g.position); n.dir = l.length() > 2 ? Math.atan2(l.x, l.z) : rnd() * 6.283; }
  n.anda = Math.max(0, (n.anda || 0) - dt); const vv = fuga ? 3.6 : n.anda > 0 ? .8 : 0; if (vv) { virar(g, n.dir, Math.min(1, dt * 10)); g.position.x += Math.sin(g.rotation.y) * vv * dt; g.position.z += Math.cos(g.rotation.y) * vv * dt; g.position.y = chaoEm(-g.position.z, g.position.x - rx(-g.position.z)).y + Math.abs(Math.sin(t * 18)) * .08; g.rotation.x = 0; } else g.rotation.x = Math.max(0, Math.sin(t * 5)) * .5 * (Math.sin(t * .9) > 0 ? 1 : 0); });
/* pombo: bica o chão e levanta voo quando o herói passa */
const pombo = (u, d) => { const asas = []; const g = coisa(u, d, rnd() * 6, 1.2, p => { p(0, bola(.1, 9), 0, .14, 0, '#aeb4c6', null, [.8, .8, 1.4]); p(0, bola(.055, 7), 0, .25, .1, '#7f8aa8'); p(0, new THREE.ConeGeometry(.016, .05, 4), 0, .25, .17, '#f2a02e', [Math.PI / 2, 0, 0]); }); for (const s of [-1, 1]) { const a = new THREE.Mesh(geoAsa, M.pano); a.scale.set(s, 1, 1); a.position.y = .2; g.add(a); asas.push(a); } return bicho4(g, u, d, (g, t, dt, n) => { if (!n.casa) n.casa = g.position.clone(); if (!n.voo && heroi.position.distanceTo(g.position) < 3.2) { n.voo = .001; n.lado = rr(-1, 1); } if (n.voo) { n.voo += dt; const k = Math.min(1, n.voo / 6), a = Math.sin(k * Math.PI); g.position.set(n.casa.x + Math.sin(k * 6.283) * 7 * (n.lado > 0 ? 1 : -1), n.casa.y + a * 6, n.casa.z - (1 - Math.cos(k * 6.283)) * 4); g.rotation.set(0, k * 6.283 * (n.lado > 0 ? 1 : -1) + Math.PI / 2, 0); asas.forEach((q, i) => { q.visible = true; q.rotation.z = Math.sin(t * 22) * .9 * (i ? 1 : -1); }); if (k >= 1) { n.voo = 0; g.position.copy(n.casa); } } else { asas.forEach(q => { q.visible = false; }); g.rotation.x = Math.max(0, Math.sin(t * 6)) * .6 * (Math.sin(t * 1.3) > .2 ? 1 : 0); } }); };
const geoAsa = (() => { const g = new THREE.BufferGeometry(), c = []; g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .1, .34, 0, 0, 0, 0, -.1], 3)); for (let i = 0; i < 3; i++) c.push(.8, .84, .92); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2)); g.userData.fixa = true; return g; })();
const FLORES = ['#ff7fae', '#ffd33d', '#ffffff', '#8f9dff'];
const roda4 = (u, d, r, n = 6, ru = 1) => Array.from({ length: n }, (_, i) => [u + Math.sin(i / n * 6.283) * r * ru, d + Math.cos(i / n * 6.283) * r]);
const VIDA_VILA = async () => {
  const PI = Math.PI;
  await folga(); // crianças brincando na água da fonte
  const espirra = (x, d) => t => { if (Math.sin(t * 3.4) > .85 && rnd() < .5) { const P = chaoEm(x, d); P.y += 1.2; particulas.solta(P, V3(rr(-1.2, 1.2), rr(1.6, 3), rr(-1.2, 1.2)), '#dff7ff', { g: -7, tam: .07, vida: .7 }); } };
  pess('MeninaRosa', 191.2, -6.5, -PI / 2, { diz: 'fonte', acao: 'comemorar', faz: espirra(191.4, -7.6) }); pess('MeninoLoiro', 188, -9.6, PI, { acao: 'falar', faz: espirra(189, -9.7) });
  await folga(); // avô no banco, dando comida aos pombos
  pess('Avo', 188.15, -6.65, .78, { diz: 'avo', senta: 1 }); for (const [u, d] of [[186.4, -5.2], [186, -6.3], [185.6, -5.4], [186.5, -7.2], [185.4, -6.9], [186.9, -4.4]]) pombo(u, d);
  await folga(); // pega-pega, com o cachorro atrás
  const volta = [[181.5, -4.5], [183.4, -7], [181, -9.5], [178, -9], [176.4, -6], [178.2, -3.8]];
  [['MeninoRuivo', 0], ['MeninoAzul', 5], ['MeninaAmarelo', 4]].forEach(([nome, i]) => { pess(nome, ...volta[i], 0, { diz: i ? undefined : 'correndo', rota: volta, vel: 4.1, para: 0, i }); });
  { const g = cao(178, -9, 0, '#c98a4a'); AJ.itens.at(-1).preso = 1; let i = 4; bicho4(g, 179, -6.5, (g, t, dt) => { const A = chaoEm(...volta[i]), dx = A.x - g.position.x, dz = A.z - g.position.z, q = Math.hypot(dx, dz); if (q < .4) i = (i + 1) % volta.length; g.position.x += dx / q * 4.1 * dt; g.position.z += dz / q * 4.1 * dt; g.position.y = A.y + Math.abs(Math.sin(t * 11)) * .22; g.rotation.x = Math.sin(t * 11) * .16; virar(g, Math.atan2(dx, dz), Math.min(1, dt * 9)); }); }
  await folga(); // feira
  pess('FeiranteChapeu', 189.6, 4.2, -1, { diz: 'feirante', acena: 1 });
  pess('Mae', 191.8, 3.8, 1.35); pess('MeninoPescador', 192.6, 2.7, 1.2, { acao: 'comemorar' });
  pess('Padeiro', 196.5, 4, -1.35, { diz: 'padeiro' }); pess('RapazFlores', 196.7, 2.2, 1.4, { acao: 'falar' });
  await folga(); // duas vizinhas conversando
  const papo = f => (t, n) => { n.acao = Math.sin(t * .7 - n.f * .7 + f) > 0 ? 'falar' : 'parado'; };
  pess('MocaMorena', 194.6, -3.6, PI * .95, { diz: 'vizinha', faz: papo(0) }); pess('Senhora', 196.6, -3.8, .1, { faz: papo(PI) });
  await folga(); // carroça de abóboras, subindo e descendo a rua
  const carro = coisa(201, 2, PI, 1.45, p => { p(0, caixa(1, .1, 1.4), 0, .55, 0, '#a26b3d'); for (const s of [-1, 1]) { p(0, caixa(.07, .35, 1.4), s * .5, .74, 0, '#8a5a34'); p(0, new THREE.TorusGeometry(.38, .06, 6, 14), s * .62, .4, -.1, '#6b4326', [0, Math.PI / 2, 0]); p(0, caixa(.05, .7, .06), s * .62, .4, -.1, '#8a5a34'); p(0, caixa(.05, .06, .7), s * .62, .4, -.1, '#8a5a34'); p(0, caixa(.06, .06, 1.1), s * .4, .6, 1.1, '#8a5a34'); } for (let i = 0; i < 9; i++) p(0, bola(.19, 10), -.3 + (i % 3) * .3, .74 + (i % 2) * .06, -.42 + Math.floor(i / 3) * .4, '#f08a2a', null, [1, .8, 1]); });
  const puxa = pess('Carreteiro', 203, 1.9, PI, { rota: [[213, 1.9], [214.5, .2], [213, -1.8], [174, -1.8], [172.5, 0], [174, 1.9]], vel: 1.5, para: 0, puxa: 1 }); povo.push({ g: carro, u: 201, d: 2, bicho: (g, t, dt, n) => { const q = puxa.g, a = q.rotation.y; g.position.set(q.position.x - Math.sin(a) * 2.5, q.position.y, q.position.z - Math.cos(a) * 2.5); g.rotation.y = a; g.visible = q.visible; n.u = puxa.u; } });
  await folga(); // varrendo a porta, com galinhas por perto e o gato dormindo
  pess('MocaLoira', 174.6, 5.6, -.5, { diz: 'varredora' });
  galinha(177.6, 6.2); galinha(178.6, 7.4, '#d98a4a'); galinha(176.9, 8); galinha(179.4, 5.9, '#8a5a3c'); gato(183.9, 6.5, -.9, '#e0a050');
  await folga(); // quem passa pela rua
  pess('Vizinha', 206, -2.3, 0, { rota: [[212, -2.4], [184, -2.4]], vel: 1.6, espera: 3, acena: 1 }); pess('Rapaz', 170, 2.4, 0, { rota: [[166, 2.6], [186.5, 2.6]], vel: 1.8, espera: 4 });
};
const VIDA_CIDADE = async () => {
  const PI = Math.PI;
  await folga(); // músico e plateia
  pess('Bardo', 597.5, -5.6, .3, { diz: 'bardo' });
  pess('MocaLoira', 595.4, -3.4, PI + .7, { acao: 'comemorar' }); pess('MoradoraColina', 595.4, -5.4, PI + .2, { acao: 'parado' }); pess('MeninoPescador', 595.2, -7.2, PI - .35, { acao: 'comemorar' }); pess('Avo', 596.8, -8.8, PI - 1, { acao: 'parado' });
  await folga(); // duelo com espadas de madeira
  pess('MeninoRuivo', 586.4, 5.2, PI / 2, { diz: 'espada', f: 0 }); pess('MeninoAzul', 586.4, 7.5, -PI / 2, { f: 0 }); pess('Rapaz', 588.6, 6.6, .1, { acao: 'parado' });
  await folga(); // guarda fazendo a ronda
  pess('Guarda', 580, -6.5, .9, { diz: 'guarda', rota: [[580, -7], [602, -10], [604, 4], [581, 8.8]], vel: 1.5, espera: 3 });
  pess('GuardaPortao', 664, 3.6, PI + .5, { diz: 'portao', acena: 1 });
  pess('Carreteiro', 678.5, 6.2, -.6, { diz: 'portao', acao: 'falar' });
  await folga(); // florista e freguês
  coisa(597, 9.4, -.35, 1.4, p => { p(0, caixa(1.5, .12, .8), 0, .62, 0, '#a26b3d'); p(0, caixa(1.55, .34, .02), 0, .5, .41, '#2f62c9'); for (const s of [-1, 1]) { p(0, new THREE.TorusGeometry(.3, .05, 6, 14), s * .8, .32, 0, '#6b4326', [0, PI / 2, 0]); p(0, cil(.03, .03, 1.5, 6), s * .7, 1.3, -.35, '#7a4526'); } p(0, caixa(1.75, .05, 1), 0, 2, -.05, '#ff9fbe', [.25, 0, 0]); for (let i = 0; i < 5; i++) { const x = -.58 + i * .29; p(0, cil(.11, .08, .2, 9), x, .78, .1, '#c8703a'); for (let k = 0; k < 6; k++) p(0, bola(.06, 6), x + Math.cos(k) * .07, .96 + (k % 2) * .07, .1 + Math.sin(k) * .07, FLORES[(i + (k > 4)) % 4]); } });
  pess('Florista', 598.6, 11.2, -.5, { diz: 'florista', acena: 1 }); pess('RapazFlores', 594.7, 8.6, PI - .3);
  await folga(); // quem passa: carregador, mãe com o filho, senhora com flores
  pess('Carregador', 594, 3, 0, { rota: [[616, 2.4], [576, 3.4], [562, 2.2], [576, 3.4]], vel: 1.8, espera: 1 });
  const m = pess('Mae', 600, -2.4, 0, { rota: [[628, -2.4], [578, -3], [560, -2.4]], vel: 1.4, espera: 2, para: 0 }), f = pess('MeninoLoiro', 600, -1.2, 0, { vel: 1.4 }); f.segue = m;
  pess('Senhora', 620, 2.6, 0, { rota: [[640, 2.6], [606, 2.6]], vel: 1.2, espera: 3, acena: 1 });
  await folga(); // menina correndo atrás das galinhas
  pess('MeninaAmarelo', 578, 9, 0, { rota: roda4(579, 11, 2.6), vel: 3.4, para: 0 }); galinha(579, 11); galinha(577.6, 12, '#d98a4a'); galinha(580.4, 10.4, '#8a5a3c');
  { const g = cao(590, -9.5, .6, '#f3e2c0'); bicho4(g, 590, -9.5, (g, t) => { g.rotation.z = Math.sin(t * 9) * .05; g.position.y = chaoEm(590, -9.5).y; }); } for (const [u, d] of [[601, -.8], [600.2, 1], [601.6, 1.8], [599.6, .2]]) pombo(u, d);
  await folga(); // amarelinha, desenhada no chão
  { const P = lado(588.4, -3.6), tx = tela(192, 512, (g, w, h) => { g.strokeStyle = '#fffdf2'; g.fillStyle = '#fffdf2'; g.lineWidth = 7; g.font = '800 52px sans-serif'; g.textAlign = 'center'; const q = (x, y, n) => { g.strokeRect(x, y, 88, 92); g.fillText(n, x + 44, y + 64); }; q(52, 412, 1); q(52, 316, 2); q(6, 220, 3); q(98, 220, 4); q(52, 124, 5); q(6, 28, 6); q(98, 28, 7); }, false); remendo(P.x, P.z, 2.1, 5.6, 0, matDecalque(tx), .09, 3, 8); }
  pess('MeninaRosa', 586, -3.6, PI, { acao: 'parado', faz: (t, { g }) => { const C = 5.2, k = (t % C) / C, n = 6, q = Math.min(1, k * 1.25) * n, s = q % 1, ida = k < .8; const A = chaoEm(ida ? 586 + q * .82 : 591 - (k - .8) * 25, ida ? -3.6 : -5.2); g.position.set(A.x, A.y + (ida ? Math.sin(s * PI) * .55 : 0), A.z); g.rotation.y = ida ? PI : 0; } });
};
/* --- bichos do Bosque e da Montanha --- */
/* coelho: fica quietinho e sai aos pulos quando alguém chega */
const coelho = (u, d, c = '#c9a27a') => bicho4(coisa(u, d, rnd() * 6, 1.3, p => { p(0, bola(.14, 11), 0, .17, 0, c, null, [.85, .95, 1.25]); p(0, bola(.095, 10), 0, .31, .16, c); for (const x of [-1, 1]) { p(0, bola(.035, 7), x * .045, .47, .12, c, [-.25, 0, 0], [.8, 3.2, .7]); p(0, bola(.015, 5), x * .055, .33, .24, '#1a1420'); } p(0, bola(.055, 7), 0, .2, -.19, '#ffffff'); }), u, d, (g, t, dt, n) => {
  if (!n.casa) n.casa = g.position.clone(); const foge = heroi.position.distanceTo(g.position) < 4.2; if (foge && !(n.anda > 0)) { n.dir = Math.atan2(g.position.x - heroi.position.x, g.position.z - heroi.position.z) + rr(-.5, .5); n.anda = 1.4; }
  if (!foge && !(n.anda > 0) && rnd() < dt * .25) { const l = V3().subVectors(n.casa, g.position); n.dir = l.length() > 2.5 ? Math.atan2(l.x, l.z) : rnd() * 6.283; n.anda = .5; }
  if (n.anda > 0) { n.anda -= dt; const vv = foge ? 4.2 : 1.6; virar(g, n.dir, Math.min(1, dt * 10)); const x = g.position.x + Math.sin(g.rotation.y) * vv * dt, z = g.position.z + Math.cos(g.rotation.y) * vv * dt; if (perto(x, -z) > 3 && !naAgua(x, z)) { g.position.x = x; g.position.z = z; } g.position.y = H(g.position.x, g.position.z) + Math.abs(Math.sin(t * 9)) * .3; g.rotation.x = Math.cos(t * 9) * -.25; } else { g.position.y = H(g.position.x, g.position.z) + .02; g.rotation.x = 0; } });
/* cervo e cabra: pastam e levantam a cabeça para olhar quem passa */
const pastando = (u, d, rot, s, c, chifre, c2) => { const g = coisa(u, d, rot, s, p => { p(0, bola(.24, 12), 0, .72, 0, c, null, [.8, .85, 1.7]); p(0, bola(.09, 8), 0, .78, -.4, c2); for (const x of [-1, 1]) for (const z of [-.26, .26]) { p(0, cil(.045, .035, .62, 7), x * .11, .31, z, c); p(0, cil(.04, .04, .06, 6), x * .11, .03, z, '#3a2723'); } }), cab = new THREE.Group(), l = new Lote(); l.semRegiao = 1; LV = .5; const e = l.em(null), p = (m, ...a) => e(M.liso, ...a);
  p(0, cil(.07, .11, .5, 8), 0, .2, .08, c, [.4, 0, 0]); p(0, bola(.12, 10), 0, .47, .22, c, null, [.85, .9, 1.35]); p(0, bola(.07, 8), 0, .43, .36, c2); for (const x of [-1, 1]) { p(0, bola(.05, 7), x * .13, .55, .14, c, [0, 0, x * -.7], [1.6, .7, .5]); p(0, bola(.02, 6), x * .09, .5, .3, '#1a1420'); if (chifre === 1) { p(0, tubo([[x * .05, .56, .16], [x * .16, .8, .08], [x * .14, 1, .16]], t => .022 * (1.2 - t), 5, 5), 0, 0, 0, '#d8c39a'); p(0, tubo([[x * .13, .74, .1], [x * .26, .88, .16]], t => .016 * (1.2 - t), 3, 5), 0, 0, 0, '#d8c39a'); } else p(0, tubo([[x * .05, .56, .16], [x * .1, .76, .02], [x * .15, .72, -.16]], t => .035 * (1.15 - t), 5, 5), 0, 0, 0, '#6b5a50'); } LV = LV0; l.fechar(cab, contNpc0); cab.position.set(0, .78, .34); g.add(cab);
  return bicho4(g, u, d, (g, t, dt, n) => { const olha = heroi.position.distanceTo(g.position) < 8 ? 1 : 0; n.o = mix(n.o || 0, olha, 1 - Math.exp(-dt * 4)); const come = Math.sin(t * .35) > -.3 ? 1 : 0; n.c = mix(n.c || 0, come * (1 - n.o), 1 - Math.exp(-dt * 2)); cab.rotation.x = n.c * 1.75 + Math.sin(t * 6) * .05 * n.c; const a = Math.atan2(heroi.position.x - g.position.x, heroi.position.z - g.position.z) - g.rotation.y; cab.rotation.y = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.1, 1.1) * n.o; }); };
const veado = (u, d, rot, chifre = 0) => pastando(u, d, rot, chifre ? 1.55 : 1.35, '#b5793f', chifre ? 1 : 3, '#f3e2c0'), cabra = (u, d, rot) => pastando(u, d, rot, 1.15, '#f1ece4', 2, '#d9cfc2');
const VIDA_BOSQUE = async () => {
  const PI = Math.PI;
  // quem colhe ervas, na bifurcação
  pess('ColhedoraErvas', 717, 4.8, PI * .8, { diz: 'ervas', acena: 1 }); await folga();
  // crianças pescando nas duas margens do lago
  pess('MeninoPescador', 775, -7.4, -PI / 2, { caminho: 'at1', diz: 'pescador' }); pess('MeninoLoiro', 777.4, -7.8, -PI / 2 - .2, { caminho: 'at1', acao: 'parado' }); pess('Pescador', 794, 8.2, PI / 2, { caminho: 'lg1', diz: 'pescador' }); await folga();
  // casa do lenhador: lenha, galinhas e a neta com os cogumelos
  pess('Lenhador', 890.4, 6.6, -.75, { diz: 'lenhador' }); coisa(889.6, 7.2, 0, 1.4, p => { p(0, cil(.3, .34, .42, 12), 0, .2, 0, '#8a5a38'); p(0, cil(.12, .12, .4, 8), 0, .6, 0, '#c98a4a'); });
  galinha(901.5, 9.3); galinha(902.6, 8.2, '#d98a4a'); gato(896.6, 9.6, -.6, '#8a8f9e'); await folga();
  pess('MeninaAmarelo', 876.6, -5.8, .3, { diz: 'cogumelo' });
  // quem cuida do Bosque, no desvio, e quem estuda as ruínas
  pess('GuardaBosque', 934, 4.6, PI * .75, { diz: 'guardaBosque', acena: 1 }); await folga();
  pess('Estudiosa', 992.5, 4.4, 2.4, { caminho: 'dv1', diz: 'estudiosa' });
  veado(736, 8.5, 1.2, 1); veado(739, 10.5, 2.2); veado(852, -9, .4); veado(915, 8.5, 2, 1); veado(1024, -9, 1);
  for (const [u, d, c] of [[700, -6], [712, 7, '#e9e4da'], [866, 7], [909, -7, '#e9e4da'], [948, 6], [1002, 7], [1031, -6, '#e9e4da']]) coelho(u, d, c); coelho(825, 6, undefined);
};
const VIDA_MONTANHA = async () => {
  const PI = Math.PI;
  // vila dos mineiros: ferreiro, bola e a rua
  { const q = lado(1078, 11.2), faisca = () => { if (Math.abs(1078 - estado.u) < 26) jorro(V3(q.x, H(q.x, q.z) + 1.7, q.z), 7, ['#ffd23a', '#ff8a2e'], 3, { tam: .055, vida: .4 }); }; pess('Ferreiro', 1079.4, 11.4, PI + .9, { diz: 'ferreiro', faz: (t, n) => { const k = (n.g.userData.pessoa.tempo() * .78) % 1; if (k > .66 && n.k <= .66) faisca(); n.k = k; } }); }
  const a = pess('MeninoRuivo', 1086.5, -5.4, 0, { diz: 'bola', f: 0, faz: (t, n) => { n.acao = Math.sin(t) > .2 ? 'comemorar' : 'parado'; } }), b = pess('MeninaRosa', 1082.6, -5.8, PI, { f: 0, faz: (t, n) => { n.acao = Math.sin(t) < -.2 ? 'comemorar' : 'parado'; } });
  bicho4(coisa(1084, -5.6, 0, 1.3, p => p(0, bola(.15, 12), 0, 0, 0, '#d9433c')), 1084, -5.6, (g, t) => { const w = Math.sin(t * 1), A = a.g.position, B = b.g.position, k = w * .5 + .5; g.position.set(mix(A.x, B.x, k), mix(A.y, B.y, k) + 1.3 + Math.cos(t * 1) ** 2 * 1.5, mix(A.z, B.z, k)); g.rotation.x = t * 5; }).f = 0; AJ.itens.at(-1).preso = 1; await folga();
  pess('VarredoraMontanha', 1067, 6.6, -1, { diz: 'moradora' });
  pess('CarregadorCristais', 1058, 2.5, 0, { rota: [[1096, 2.6], [1058, 2.5]], vel: 1.7, espera: 3 }); galinha(1070, 8.6); galinha(1071.4, 7.6, '#8a5a3c'); await folga();
  // mineiros na boca de cada mina
  for (const [t, u, d, g] of [['MineiroMoreno', 1131.6, -6.6, -PI / 2 - .4], ['MineiroRuivo', 1171.6, -6.2, -PI / 2 + .3], ['MineiroVelho', 1200, 6, PI / 2 - .3]]) pess(t, u, d, g, { caminho: 'lg2', diz: 'mineiro' }); await folga();
  // cristais, neve e a torre
  pess('MocaCristal', 1281.5, -4.6, .4, { caminho: 'dv2', diz: 'cristais', acena: 1 });
  coisa(1332.5, 6.2, -.5, 1.5, p => { p(0, bola(.42, 13), 0, .38, 0, '#ffffff'); p(0, bola(.3, 12), 0, .95, 0, '#ffffff'); p(0, bola(.21, 12), 0, 1.36, 0, '#ffffff'); p(0, new THREE.ConeGeometry(.04, .22, 6), 0, 1.36, .28, '#f08a2a', [PI / 2, 0, 0]); for (const x of [-1, 1]) { p(0, bola(.03, 6), x * .08, 1.44, .18, '#1a1420'); p(0, cil(.018, .025, .55, 5), x * .42, 1.08, 0, '#6b4326', [0, 0, x * -1.1]); } p(0, new THREE.TorusGeometry(.2, .05, 6, 14), 0, 1.17, 0, '#d9433c', [PI / 2, 0, 0]); p(0, cil(.2, .2, .22, 12), 0, 1.62, 0, '#3a2d35'); p(0, cil(.3, .3, .03, 14), 0, 1.52, 0, '#3a2d35'); });
  pess('MeninaAmarelo', 1330.6, 4.6, .9, { diz: 'neve', acao: 'comemorar' }); pess('MeninoLoiro', 1334, 4.4, 2, { acao: 'falar' }); await folga();
  pess('Guarda', 1374.5, 3.4, PI - .5, { caminho: 'dv3', diz: 'vigia', acena: 1 });
  cabra(1252, -7.5, .6); cabra(1256, -9, 2.4); cabra(1262, 7.2, 1.2); cabra(1312, -7.5, 2); for (const [u, d] of [[1026, 7], [1050, -6.5]]) coelho(u, d);
};
/* filho de mãos dadas: segue ao lado da mãe */
const povoPasso0 = povoPasso; povoPasso = function (dt, t) { for (const n of povo) if (n.segue) { const q = n.segue.g, a = q.rotation.y, P = V3(q.position.x - Math.cos(a) * 1.25, q.position.y, q.position.z + Math.sin(a) * 1.25); n.g.position.lerp(P, Math.min(1, dt * 7)); n.u = n.segue.u; n.rota = null; n.v = n.segue.v; virar(n.g, a, Math.min(1, dt * 7)); } povoPasso0(dt, t); for (const n of povo) if (n.segue) n.v = n.segue.v; };
povoar = async function (k) { povo = []; await [VIDA_VILA, VIDA_CIDADE, VIDA_BOSQUE, VIDA_MONTANHA][k](); AJ.povoar(); }
maisGente = { pess, galinha: (u, d) => galinha(u, d), gato: (u, d, g) => gato(u, d, g, '#e0a050'), coelho: (u, d) => coelho(u, d), veado: (u, d, g) => veado(u, d, g), cabra: (u, d, g) => cabra(u, d, g), pombo: (u, d) => pombo(u, d) };
}
