/* O motor do duelo: a equipe inteira luta ao mesmo tempo, e cada pessoa comanda a sua. As regras são as mesmas para os dois
   lados: tudo o que o adversário pode fazer, você também pode. Cada modo (d4modos.js) só acrescenta a sua regra.

   Ao vivo, o aparelho de quem convidou faz as contas e manda uma foto da luta umas dez vezes por segundo, com o que aconteceu
   (BT.com). O do convidado só mostra (J.recebe) e manda as ordens. Sem esperar, a equipe do amigo é comandada pelo jogo. */

/* Golpes especiais, um por monstro. A pessoa solta quando quiser; o chão avisa antes, e dá para fugir.
   investida: corre em linha · salto: cai em cima do alvo · fenda: abre o chão em linha · chuva: três pontos, um depois do
   outro · leque: três faixas abertas · turbilhao: puxa para o meio · campo: área que fica no chão por um tempo. */
BT.GOLPES = {
  Ignis: { nome: 'Rastro de Fogo', tipo: 'investida', mult: .8, queima: .5 }, Magmor: { nome: 'Erupção', tipo: 'salto', mult: .95, queima: .4 },
  Aquilo: { nome: 'Redemoinho', tipo: 'turbilhao', mult: .75 }, 'Nébulo': { nome: 'Névoa Densa', tipo: 'campo', mult: .16, lento: .4 },
  Sylvi: { nome: 'Jardim de Espinhos', tipo: 'campo', mult: .22, lento: .2 }, Bronti: { nome: 'Pisão da Floresta', tipo: 'salto', mult: .8, atordoa: .9 },
  Voltik: { nome: 'Relâmpago', tipo: 'investida', mult: .75, atordoa: .5 }, Zaptor: { nome: 'Tempestade', tipo: 'chuva', mult: .7 },
  Terrak: { nome: 'Fenda', tipo: 'fenda', mult: .95 }, Granito: { nome: 'Ímã de Pedra', tipo: 'turbilhao', mult: .75 },
  Glacius: { nome: 'Estacas de Gelo', tipo: 'leque', mult: .8, lento: .3 }, Cryon: { nome: 'Chão Congelado', tipo: 'campo', mult: .15, lento: .5 },
  Polektor: { nome: 'Leque de Lâminas', tipo: 'leque', mult: .85 }, Costantheon: { nome: 'Carga do Templário', tipo: 'investida', mult: .85, empurra: 8 },
  GranitoNormal: { nome: 'Queda de Pedra', tipo: 'salto', mult: .95 }
};
BT.textoGolpe = id => {
  const g = BT.GOLPES[id], l = [{ investida: 'Corre em linha e acerta quem estiver no caminho', salto: 'Pula e cai em cima do alvo', fenda: 'Abre o chão em linha reta', chuva: 'Cai em três pontos, um depois do outro', leque: 'Três ataques abertos em leque', turbilhao: 'Puxa os adversários para o meio', campo: 'Cobre uma área do chão por 4 segundos' }[g.tipo]];
  if (g.queima) l.push('Queima o alvo'); if (g.lento) l.push('Deixa o alvo mais lento'); if (g.atordoa) l.push('Deixa o alvo parado'); return l;
};

/* --- golpe normal: o monstro recua, avança e bate; o terceiro da sequência vem com um salto --- */
const geoCorte = new THREE.RingGeometry(.62, 1, 26, 1, 0, 2.5);
const corte = (p, cor, giro, tam) => { const m = new THREE.Mesh(geoCorte, new THREE.MeshBasicMaterial({ color: cor, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })); m.position.copy(p); m.renderOrder = 12; cena.add(m); fx(.24, k => { m.quaternion.copy(camera.quaternion); m.rotateZ(giro + k * 2.1); m.scale.setScalar(tam * (.75 + .5 * smooth(0, 1, k))); m.material.opacity = 1 - k * k; }, () => { cena.remove(m); m.material.dispose(); }); };
const contato = (q, al, n) => {
  const p = al.meio().addScaledVector(BT.dirDe(al, q), al.corpo * .75), fim = n === 2, c = q.cores;
  if (q.papel === 'Defensivo') { ondaCor(p.clone().setY(0), fim ? 1.7 : 1.1, c); jato(p.clone().setY(.25), fim ? 14 : 7, ['#e8c98a', c[0]], 3.4, { tam: .1 }); corte(p, c[0], -.6, fim ? 1.25 : .9); }
  else if (q.papel === 'Ágil') { corte(p, '#ffffff', n * 2.1, .85); corte(p, c[0], n * 2.1 + 3.1, fim ? 1.3 : 1); }
  else if (q.papel === 'Atacante') { corte(p, c[0], n ? 2.5 : -.6, fim ? 1.5 : 1.05); if (fim) { corte(p, '#ffffff', .9, 1.3); jato(p, 14, c, 5, { tam: .09 }); } }
  else { corte(p, c[0], n * 1.6 - .5, fim ? 1.3 : 1); if (fim) ondaCor(p.clone().setY(0), 1.5, c); }
};
BT.bote = BT.com('bote', (q, al, n) => { q.m.acao?.('atacar', .62); q.bote = { t: 0, al, n, foi: false }; });
const andaBote = (q, dt) => { const b = q.bote; if (!b) return; b.t += dt; if (b.t >= .28 && !b.foi) { b.foi = true; if (!q.longe && b.al.vivo) contato(q, b.al, b.n); else if (q.longe) jato(q.meio().addScaledVector(q.frente(), .6), 6, q.cores, 2.6, { tam: .07 }); } if (b.t >= .62) q.bote = null; };
/* Só no desenho: quem bate sai do lugar por um instante, e as contas continuam com o lugar de verdade. */
const _desvio = V3(), desvio = q => { const b = q.bote; if (!b || reduz) return null; const k = b.t, forca = q.longe ? -.22 : b.n === 2 ? .85 : .55, f = k < .17 ? -.28 * smooth(0, .17, k) : k < .29 ? mix(-.28, 1, smooth(.17, .29, k)) : 1 - smooth(.33, .62, k); return _desvio.copy(BT.dirDe(q, b.al)).multiplyScalar(f * Math.abs(forca) * (q.longe ? -1 : 1)).setY(b.n === 2 && !q.longe ? Math.sin(clamp(k / .34) * Math.PI) * .55 : 0).clone(); };
{ const puro = BT.desenhar; BT.desenhar = () => { const l = []; for (const q of BT.modo?.todos || []) { const d = q.g.visible && desvio(q); if (d) { q.g.position.add(d); l.push([q, d]); } } puro(); for (const [q, d] of l) q.g.position.sub(d); }; }
/* os tiros de quem luta de longe: o terceiro é maior */
BT.dispara = BT.com('dispara', (q, al, n) => BT.tiro({ de: q.meio().addScaledVector(q.frente(), .5), alvo: al, vel: 12, elemento: q.elemento, tam: n === 2 ? .36 : .23 }));

/* --- desenho dos golpes especiais no momento em que acontecem --- */
BT.risca = BT.com('risca', (p, ate, q) => { const d = ate.clone().sub(p).setY(0), n = Math.min(12, Math.max(2, Math.round(d.length() / .8))); for (let i = 0; i <= n; i++) { const o = p.clone().addScaledVector(d, i / n).setY(.25); fx(i * .018 + .01, () => { }, () => jato(o, 6, q.cores, 4.2, { tam: .11 })); } });
BT.estaca = BT.com('estaca', (p, ate, q) => { const d = ate.clone().sub(p).setY(0), n = Math.min(12, Math.max(2, Math.round(d.length() / 1.05))); for (let i = 1; i <= n; i++) { const o = p.clone().addScaledVector(d, i / n).setY(0), m = new THREE.Mesh(BT.geoEstaca, new THREE.MeshToonMaterial({ color: q.cores[i % 2], gradientMap: degrau })), h = rr(.8, 1.3); m.position.copy(o); m.rotation.set(rr(-.3, .3), rnd() * 6, rr(-.3, .3)); m.scale.setScalar(.01); cena.add(m); const espera = i * .02; fx(.75 + espera, k => { const t = k * (.75 + espera) - espera; m.scale.set(1, h, 1).multiplyScalar(t < 0 ? .01 : t < .1 ? Math.max(.01, t / .1) : Math.max(.01, 1 - smooth(.45, .75, t))); }, () => { cena.remove(m); m.material.dispose(); }); } });
BT.geoEstaca = new THREE.ConeGeometry(.24, 1.1, 5).translate(0, .5, 0);
BT.suga = BT.com('suga', (p, r, q) => { fx(.6, k => { for (let i = 0; i < 3; i++) { const a = rnd() * 6.283, d = Math.min(6, r) * (1.1 - k * .8); particulas.solta(V3(p.x + Math.cos(a) * d, rr(.1, 1), p.z + Math.sin(a) * d), V3(-Math.cos(a) * 5 - Math.sin(a) * 4, 1, -Math.sin(a) * 5 + Math.cos(a) * 4), pick(q.cores), { tam: .1, vida: .45, g: 0 }); } }); });
/* área que fica no chão: um disco da cor do elemento, com a borda do lado de quem fez */
BT.cobre = BT.com('cobre', (p, r, dur, q) => { r = Math.min(5, r); const a = new THREE.Mesh(geoDisco, matAviso(q.cores[0], .4)), b = new THREE.Mesh(geoAro, matAviso(doDono(q), .95)); a.position.copy(p).setY(.045); b.position.copy(p).setY(.06); a.renderOrder = 4; b.renderOrder = 5; cena.add(a, b); fx(Math.min(8, dur), (k, dt) => { const e = r * smooth(0, .06, k) * (1 - smooth(.94, 1, k)) + .01; a.scale.setScalar(e); b.scale.setScalar(e); a.material.opacity = .34 + .08 * Math.sin(estado.t * 5); if (rnd() < dt * 26) { const g = rnd() * 6.283, d = Math.sqrt(rnd()) * r; particulas.solta(V3(p.x + Math.cos(g) * d, .1, p.z + Math.sin(g) * d), V3(0, rr(.8, 2), 0), pick(q.cores), { tam: .09, vida: .7, g: 0 }); } }, () => { cena.remove(a, b); a.material.dispose(); b.material.dispose(); }); });

BT.motor = (A, B, op, hud, regra) => {
  const FORCA = .27, PODER = .68, RECARGA = 9, BONUS = { Defensivo: .8, 'Ágil': 1.3, Atacante: 1.9, Equilibrado: 1.25 };
  const P = BT.PATIO, J = { todos: [...A, ...B], fim: null, A, B, P, op, dura: 0, comeco: 3.2, vence: null }; let puxa = null, campos = [], cont = 0;
  const equipe = J.equipe = q => (q.lado ? B : A), contra = J.contra = q => (q.lado ? A : B), vivos = J.vivos = l => l.filter(q => q.vivo), perto = J.perto = (q, l) => vivos(l).sort((a, b) => BT.dist(q, a) - BT.dist(q, b))[0];
  J.inicio = q => { const l = equipe(q), e = q.i - (l.length - 1) / 2, s = q.lado ? -1 : 1; return BT.prender(BT.lugar(e * 3.2 * s, s * (3.7 + (q.longe ? 1.4 : 0))), q.corpo); };
  J.chega = q => { q.g.position.copy(J.inicio(q)); q.g.visible = true; q.giro = BT.EM_PE ? (q.lado ? 0 : Math.PI) : (q.lado ? -Math.PI / 2 : Math.PI / 2); q.g.rotation.y = q.giro; q.prox = rr(.2, .8); q.ordem = q.bate = q.alvo = q.bote = q.prepara = q.corre = null; q.mandado = false; q.preso = 0; q.conta = 0; };
  J.todos.forEach(q => { q.espera = 4; J.chega(q); });
  BT.Cam.inc = BT.EM_PE ? 52 : 46; BT.Cam.min = 17; BT.Cam.max = 60; BT.Cam.vai = 2.2;

  /* --- tela --- */
  const placas = BT.el('<div class="minis" aria-hidden="true"></div>', hud), minis = J.todos.map(q => BT.plaquinha(q, placas)), sinais = B.map(() => BT.el('<b class="sinal" hidden></b>', placas)), alertas = J.todos.map(q => BT.el(`<div class="alerta l${q.lado}" hidden>!<i></i></div>`, placas)), linha = BT.el('<svg class="linha" aria-hidden="true"><line/><circle r="16"/></svg>', hud), campo = BT.el('<div class="toque campo"></div>', hud);
  const placar = J.placar = BT.el(`<div class="placar ${regra.pontos ? 'conta' : ''}"><div class="p0"><i></i><span translate="no"></span><b></b></div><div class="p1"><i></i><span translate="no"></span><b></b></div></div>`, hud); [...placar.children].forEach((e, i) => { e.children[1].textContent = op.nomes[i]; });
  const conta = BT.el('<div class="contagem" aria-live="assertive"></div>', hud), aviso = BT.el('<p class="furia" hidden></p>', hud);
  const base = J.base = BT.el(`<div class="controles">${A.map((q, i) => `<div class="carta"><button type="button" class="poder" data-poder="${i}"><span class="foto">${BT.rosto(q.dado)}</span><i class="carga"></i><b>${q.dado.ability.name}</b><span class="vida"><i></i></span></button><button type="button" class="golpe" data-golpe="${i}"><i></i><b>${BT.GOLPES[q.id].nome}</b></button></div>`).join('')}</div>`, hud), cartas = J.cartas = [...base.children].map(e => ({ e, poder: e.children[0], golpe: e.children[1], carga: e.querySelector('.carga'), vida: e.querySelector('.vida i'), falta: e.querySelector('.golpe i') }));
  const aro = (cor, op = .9) => { const m = new THREE.Mesh(geoAro, matAviso(cor, op)); m.renderOrder = 9; m.visible = false; cena.add(m); return m; }, aros = A.map(() => aro('#ffd25a', .95)), destinos = A.map(() => aro('#ffd25a')), miras = B.map(() => aro('#ff5a45', .95)), soltos = [...aros, ...destinos, ...miras]; J.aro = (...a) => { const m = aro(...a); soltos.push(m); return m; };
  const noDedo = (l, x, y, r = 54) => { let m = null, d = r; for (const q of vivos(l)) { const p = BT.naTela(q.meio()), e = Math.hypot(p.x - x, p.y - y); if (e < d) { d = e; m = q; } } return m; };

  /* --- ordens: a pessoa pede; quem comanda a luta executa --- */
  const pede = J.pede = (...c) => { if (J.fim || J.comeco > 0) return; if (BT.convidado) op.enviar({ c }); else J.executa(0, c); };
  J.executa = (lado, c) => {
    if (!Array.isArray(c) || J.fim || J.comeco > 0) return; const l = lado ? B : A, o = lado ? A : B, [nome, i, x] = c, q = l[i]; if (nome === 'todos') { if (o[i]?.vivo) for (const a of vivos(l)) J.atacar(a, o[i]); return; } if (!q?.vivo) return;
    if (nome === 'ir' && Array.isArray(x) && x.every(Number.isFinite)) J.mandar(q, BT.doFio(x)); else if (nome === 'atacar' && o[x]?.vivo) J.atacar(q, o[x]); else if (nome === 'poder') J.poder(q); else if (nome === 'golpe') J.golpe(q);
  };
  J.mandar = (q, p) => { if (q.prepara && !q.corre) desiste(q); q.ordem = BT.prender(p.clone().setY(0), q.corpo); q.bate = null; q.alvo = null; q.mandado = false; regra.mandou?.(J, q, p); };
  J.atacar = (q, al) => { q.alvo = al; q.mandado = true; q.ordem = null; };
  const marcaDestino = (q, p) => { if (BT.convidado) { q.indo = BT.prender(p.clone().setY(0), q.corpo); q.indoAte = estado.t + 2.5; } };
  campo.addEventListener('pointerdown', e => { if (puxa || J.fim) return; const q = noDedo(A, e.clientX, e.clientY), al = noDedo(B, e.clientX, e.clientY), d = x => { const p = BT.naTela(x.meio()); return Math.hypot(p.x - e.clientX, p.y - e.clientY); }; if (al && (!q || d(al) < d(q))) { if (J.comeco > 0) return; pede('todos', al.i); al.marca = estado.t + 1; BT.texto(al.topo(), 'Todos nele!', 'ouro'); Som.play('tab'); return; } if (!q) return; puxa = { q, id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; campo.setPointerCapture?.(e.pointerId); Som.play('tap'); });
  campo.addEventListener('pointermove', e => { if (puxa?.id === e.pointerId) { puxa.x = e.clientX; puxa.y = e.clientY; } });
  const solta = e => { if (puxa?.id !== e.pointerId) return; const { q, x0, y0 } = puxa; puxa = null; if (!q.vivo || e.type === 'pointercancel' || Math.hypot(e.clientX - x0, e.clientY - y0) < 24) return; const al = noDedo(B, e.clientX, e.clientY); if (al) { pede('atacar', q.i, al.i); BT.texto(al.topo(), 'Alvo', 'ouro'); } else { const p = BT.noChao(e.clientX, e.clientY); if (p) { BT.prender(p, q.corpo); pede('ir', q.i, BT.paraFio(p).map(arruma)); marcaDestino(q, p); } } Som.play('tab'); }; campo.addEventListener('pointerup', solta); campo.addEventListener('pointercancel', solta);
  for (const tipo of ['pointerdown', 'click']) base.addEventListener(tipo, e => { const b = e.target.closest('button'); if (!b || (tipo === 'click' && e.detail)) return; const n = b.dataset.poder ? 'poder' : 'golpe', q = A[+b.dataset[n]]; if (n === 'poder' ? q.carga >= 1 : q.espera <= 0) pede(n, q.i); else if (q.vivo) { b.classList.remove('nao'); void b.offsetWidth; b.classList.add('nao'); } }); /* no toque, na hora; no teclado, pelo clique */
  const tecla = e => { if (e.repeat || e.ctrlKey || e.metaKey) return; const k = e.key.toLowerCase(), a = '123'.indexOf(k), b = 'qwe'.indexOf(k); if (a >= 0 && A[a]) pede('poder', a); else if (b >= 0 && A[b]) pede('golpe', b); }; addEventListener('keydown', tecla);

  /* --- papéis: a mesma conta para os dois lados --- */
  J.ajuste = (de, al) => { let k = 1; if (equipe(al).some(x => x !== al && x.vivo && x.papel === 'Defensivo' && BT.dist(x, al) < 3)) k *= BONUS.Defensivo; if (de.papel === 'Ágil' && al.alvo && al.alvo !== de) k *= BONUS['Ágil']; return k; };
  J.ganha = (q, n) => { q.carga = Math.min(1, q.carga + n * (q.papel === 'Equilibrado' ? BONUS.Equilibrado : 1)); };

  J.poder = q => {
    if (!q?.vivo || q.carga < 1 || q.tonto > 0 || J.fim || q.preso > 0 || J.comeco > 0) return false; const inimigos = contra(q), p0 = PODERES[q.tipo], al = (p0.mult && regra.miraPoder?.(J, q)) || (q.alvo?.vivo ? q.alvo : perto(q, inimigos)); if (!al) return false;
    q.carga = 0; q.bate = null; q.preso = .9; q.olhar(al.g.position); BT.showPoder(q, al); const elo = regra.usou?.(J, q, al) || { k: 1 };
    BT.esperar(.55).then(() => {
      if (!q.vivo || J.fim) return; const p = { ...p0, mult: p0.mult && p0.mult * PODER * elo.k }; for (const x of elo.todos ? vivos(equipe(q)) : [q]) BT.proteger(x, x === q ? p : { ...p, cura: p.cura && p.cura * .6, escudo: p.escudo && p.escudo * .6 });
      if (p.mult) { const longe = p.onde === 'volta' && BT.dist(q, al) > 3.4 + al.corpo, c = p.onde === 'volta' && !longe ? q : al, r = p.onde === 'volta' ? 3.4 : 1.9; BT.onda(c.pe(), r, q); for (const x of vivos(inimigos)) if (x === al || BT.dist(c, x) < r + x.corpo * .5) { const parou = x.prepara; BT.atingir(q, x, x === al ? p : { ...p, mult: p.mult * .6, atordoa: 0 }); if (parou && x.vivo) regra.acertou?.(J, q, x); } }
      elo.depois?.();
    }); return true;
  };

  /* --- golpe especial: marca o chão, prepara e acontece. Mandar o monstro andar antes da hora desiste do golpe --- */
  const desiste = J.desiste = q => { if (!q.prepara) return; for (const a of q.prepara.marcas) BT.desmarcar(a.id); q.prepara = null; q.corre = null; q.g.position.y = 0; q.preso = 0; };
  const acertaArea = (q, g, dentro, o = {}) => { let n = 0; for (const x of vivos(contra(q))) if (dentro(x) && !o.ja?.has(x)) { o.ja?.add(x); n++; BT.ferir(q, x, g.mult * (o.k || 1), { forte: true, empurra: g.empurra ?? o.empurra ?? 3 }); if (!x.vivo) continue; if (g.queima) x.queima = { t: 3, v: q.ata * g.queima / 3 * .55, de: q }; if (g.lento) { x.lento = { t: 3, v: g.lento }; } if (g.atordoa) { x.tonto = Math.max(x.tonto, g.atordoa); BT.dizer(x, 'tonto', .9); } } if (n) J.ganha(q, .06 * n); return n; };
  J.golpe = q => {
    if (!q?.vivo || q.espera > 0 || q.tonto > 0 || q.preso > 0 || q.corre || J.fim || J.comeco > 0) return false; const al = q.alvo?.vivo ? q.alvo : perto(q, contra(q)); if (!al) return false;
    const g = BT.GOLPES[q.id], D = (regra.preparo || 1) * { investida: .75, salto: .95, fenda: .95, chuva: 1, leque: .85, turbilhao: 1, campo: .8 }[g.tipo], d = BT.dirDe(q, al), pe = q.pe(), alvo = al.pe(), id = ++cont, dura = D + .35; q.espera = RECARGA; q.bate = null; q.ordem = null; q.preso = dura; q.olhar(alvo); q.prepara = { id, marcas: [], dur: D, t: 0, enorme: !!regra.enorme }; const eu = q.prepara; BT.anuncia(q);
    const valendo = () => q.vivo && !J.fim && q.prepara === eu && q.tonto <= 0, marca = (tipo, p, ate, tam, dur, fim) => { const a = BT.marcar(q, tipo, p, ate, tam, dur, eu.enorme, x => valendo() && fim(x)); eu.marcas.push(a); }, naArea = a => x => BT.pega(a, x.g.position, x.corpo * .4), termina = () => { if (q.prepara === eu) q.prepara = null; };
    const ergue = () => BT.esperar(Math.max(.01, D - .4)).then(() => valendo() && BT.acao(q, 'poder', .9));
    if (g.tipo === 'investida') {
      const comp = Math.min(8, BT.dist(q, al) + 2.4), ate = BT.prender(pe.clone().addScaledVector(d, comp), q.corpo); marca('faixa', pe, pe.clone().add(d), 1.9, D, a => { const ja = new Set(), dur = .34; q.corre = { t: 0, d: dur, de: q.pe(), para: ate, alto: 0, no: () => acertaArea(q, g, x => BT.dist(q, x) < q.corpo + x.corpo + .45, { ja, empurra: 5 }), fim: termina }; q.preso = .5; BT.acao(q, 'atacar', .5); BT.risca(pe, ate, q); });
    } else if (g.tipo === 'salto') { ergue();
      const p = BT.prender(alvo.clone(), q.corpo); marca('circulo', p, p.clone().add(d), 2.3, D, a => 0); BT.esperar(Math.max(.01, D - .42)).then(() => { if (!valendo()) return; q.corre = { t: 0, d: .42, de: q.pe(), para: p, alto: 3, fim: () => { BT.onda(p, 2.5, q); BT.explode(p.clone().setY(.3), q, 26); BT.treme(.05, .9); acertaArea(q, g, x => Math.hypot(x.g.position.x - p.x, x.g.position.z - p.z) < 2.3 + x.corpo * .4, { empurra: 6 }); termina(); } }; });
    } else if (g.tipo === 'fenda') { ergue(); marca('faixa', pe, pe.clone().add(d), 2.1, D, a => { BT.estaca(pe, pe.clone().addScaledVector(d, 9), q); BT.treme(.04, .7); acertaArea(q, g, naArea(a)); termina(); });
    } else if (g.tipo === 'leque') { ergue(); const ja = new Set(); for (const giro of [-.42, 0, .42]) { const e = d.clone().applyAxisAngle(V3(0, 1, 0), giro); marca('faixa', pe, pe.clone().add(e), 1.15, D, a => { if (q.id === 'Glacius') BT.estaca(pe, pe.clone().addScaledVector(e, 8), q); else BT.risca(pe, pe.clone().addScaledVector(e, 8), q); acertaArea(q, g, naArea(a), { ja }); if (giro > 0) termina(); }); }
    } else if (g.tipo === 'chuva') { ergue(); q.preso = D + .9; [0, .38, .76].forEach((mais, i) => { const x = i ? pick(vivos(contra(q))) : al, p = i ? BT.prender(x.pe().add(V3(rr(-1.2, 1.2), 0, rr(-1.2, 1.2))), .5) : alvo; BT.queda(p, D + mais, q); marca('circulo', p, p.clone().add(d), 1.6, D + mais, a => { BT.onda(p, 1.7, q); BT.explode(p.clone().setY(.4), q, 16); BT.treme(.03, .5); acertaArea(q, g, naArea(a)); if (i === 2) termina(); }); });
    } else if (g.tipo === 'turbilhao') { ergue(); const r = 3; marca('circulo', alvo, alvo.clone().add(d), r, D, a => { BT.suga(alvo, r, q); for (const x of vivos(contra(q))) if (BT.pega(a, x.g.position, x.corpo * .4) && x.preso < 2) { const m = alvo.clone().sub(x.g.position).setY(0); x.empurra.add(m.multiplyScalar(5.2)); } BT.esperar(.4).then(() => { if (J.fim) return; BT.onda(alvo, 2.2, q); acertaArea(q, g, x => Math.hypot(x.g.position.x - alvo.x, x.g.position.z - alvo.z) < 2.3 + x.corpo * .4, { empurra: 1 }); termina(); }); });
    } else { ergue(); const r = 2.3; marca('circulo', alvo, alvo.clone().add(d), r, D, a => { BT.cobre(alvo, r, 4, q); campos.push({ q, g, p: alvo, r, t: 4, bate: 0 }); termina(); }); }
    return true;
  };
  const andaCampos = dt => { for (const c of campos) { c.t -= dt; c.bate -= dt; if (c.bate <= 0) { c.bate = .8; for (const x of vivos(contra(c.q))) if (Math.hypot(x.g.position.x - c.p.x, x.g.position.z - c.p.z) < c.r + x.corpo * .3) { BT.ferir(c.q, x, c.g.mult); if (c.g.lento && x.vivo) x.lento = { t: 1.1, v: c.g.lento }; } } } campos = campos.filter(c => c.t > 0); };

  /* em volta do alvo, cada um no seu lado, para ninguém ficar escondido */
  const vaga = (q, al, r) => { const l = vivos(equipe(q)).filter(x => x.alvo === al && !x.longe), i = l.indexOf(q), a0 = Math.atan2(q.g.position.x - al.g.position.x, q.g.position.z - al.g.position.z), meio = BT.EM_PE ? (q.lado ? Math.PI : 0) : (q.lado ? Math.PI / 2 : -Math.PI / 2), a = l.length > 1 ? meio + (i - (l.length - 1) / 2) * 1.35 : a0; return V3(al.g.position.x + Math.sin(a) * r, 0, al.g.position.z + Math.cos(a) * r); };
  const ir = (q, p, v, dt) => { const d = p.clone().sub(q.g.position).setY(0), l = d.length(); if (l < .08) return 0; q.g.position.addScaledVector(d.divideScalar(l), Math.min(l, v * dt)); return l; };

  function age(q, dt) {
    BT.efeitos(q, dt); if (!q.vivo) return BT.mover(q, dt, 0); q.preso = Math.max(0, q.preso - dt); q.espera = Math.max(0, q.espera - (J.comeco > 0 ? 0 : dt)); q.prox -= dt; if (J.comeco <= 0) J.ganha(q, dt * .03); let v = 0; const inimigos = contra(q), vel = (2.3 + q.vel * .07) * (q.lento.t > 0 ? 1 - q.lento.v : 1);
    if (q.prepara) { q.prepara.t += dt; if (q.tonto > 0) desiste(q); }
    if (q.alvo && !q.alvo.vivo) { q.alvo = null; q.mandado = false; } if (!q.mandado) q.alvo = regra.escolhe ? regra.escolhe(J, q, inimigos) : q.alvo || perto(q, inimigos); const al = q.alvo;
    if (q.corre) { const s = q.corre; s.t += dt; const k = clamp(s.t / s.d); q.g.position.lerpVectors(s.de, s.para, smooth(0, 1, k)); q.g.position.y = Math.sin(k * Math.PI) * s.alto; s.no?.(); if (k >= 1 && q.corre === s) { q.corre = null; q.g.position.y = 0; s.fim?.(); } andaBote(q, dt); BT.mover(q, dt, 1); return; }
    if (q.bate) {
      const g = q.bate; g.t += dt; if (g.t >= .3 && !g.foi) { g.foi = true; const { n } = g, forte = q.papel === 'Atacante' && n === 2, bate = () => { if (!q.vivo || !BT.ferir(q, g.al, FORCA * (forte ? BONUS.Atacante : 1), { forte })) return; J.ganha(q, .075); if (q.papel === 'Suporte' && n === 2) { const f = vivos(equipe(q)).sort((a, b) => a.hp / a.max - b.hp / b.max)[0]; if (f && f.hp < f.max) BT.curar(f, q.max * .07); } }; if (q.longe) { BT.dispara(q, g.al, n); BT.esperar(BT.dist(q, g.al) / 12).then(bate); } else if (BT.dist(q, g.al) < q.corpo + g.al.corpo + 1.2) bate(); } if (g.t >= .6) q.bate = null;
    } else if (q.tonto <= 0 && q.preso <= 0) {
      if (q.ordem) { const l = ir(q, q.ordem, vel * 1.7, dt); q.olhar(q.ordem, dt); v = 1; if (l < .25) { q.ordem = null; q.fica = .9; } }
      else {
        q.fica = Math.max(0, (q.fica || 0) - dt); const alcance = al ? (q.longe ? 5.4 : q.corpo + al.corpo + .35) : 0, d = al ? BT.dist(q, al) : 99, posto = !q.mandado && regra.posto?.(J, q);
        const chegou = !posto || Math.hypot(posto.x - q.g.position.x, posto.z - q.g.position.z) < .8;
        if (posto && (!al || d > alcance + .25 || (q.longe && !chegou))) { const l = ir(q, al && regra.persegue?.(J, q, al) ? al.g.position : posto, vel, dt); if (l > .3) { v = 1; q.olhar(posto, dt); } else if (al) q.olhar(al.g.position, dt); }
        else if (al) { q.olhar(al.g.position, dt); if (d > alcance && q.fica <= 0 && J.comeco <= 0) { ir(q, q.longe ? al.g.position : vaga(q, al, alcance - .1), vel, dt); v = 1; } }
        if (al && d <= alcance + .3 && q.prox <= 0 && J.comeco <= 0) { q.bate = { t: 0, al, foi: false, n: q.conta }; BT.bote(q, al, q.conta); q.conta = (q.conta + 1) % 3; q.prox = mix(1.75, 1.15, clamp((q.vel - 5) / 17)) * (q.lento.t > 0 ? 1.4 : 1); }
      }
    }
    q.parado = q.bate || q.preso > 0 ? 1 : 0; BT.prender(q.g.position, q.corpo); andaBote(q, dt); BT.mover(q, dt, v);
  }

  /* --- quem o jogo comanda: escolhe o alvo, solta os golpes e foge do chão marcado, com o tempo de reação de uma pessoa --- */
  const cabeca = [{ t: 1 }, { t: 1 }], mente = (lado, dt) => {
    const l = vivos(lado ? B : A), o = vivos(lado ? A : B), m = cabeca[lado]; if (!l.length || !o.length || J.comeco > 0) return; m.t -= dt;
    if (m.t <= 0) { m.t = rr(1.6, 3); const foco = [...o].sort((a, b) => a.hp - b.hp)[0]; if (!regra.escolhe && rnd() < .55) for (const q of l) J.atacar(q, foco); regra.decide?.(J, lado); }
    for (const q of l) { if (q.carga >= 1 && (q.guarda = (q.guarda ?? rr(.2, 2.2)) - dt) <= 0 && J.poder(q)) q.guarda = null; const al = q.alvo || perto(q, o); if (q.espera <= 0 && BT.dist(q, al) < 6.5 && (q.pensa = (q.pensa ?? rr(.3, 3)) - dt) <= 0 && J.golpe(q)) q.pensa = null; }
    for (const a of BT.avisos()) if (a.dono?.lado !== lado) for (const q of l) { const k = `f${q.i}`; if (a[k] === undefined && BT.pega(a, q.g.position, q.corpo * .4)) a[k] = rnd() < .55 ? rr(.3, .6) : 99; if (a[k] < 90 && (a[k] -= dt) <= 0) { a[k] = 99; if (q.preso > 0 || q.corre) continue; const s = a.tipo === 'faixa' ? V3(a.dir.z, 0, -a.dir.x).multiplyScalar(((q.g.position.x - a.p.x) * a.dir.z - (q.g.position.z - a.p.z) * a.dir.x) < 0 ? -1 : 1) : BT.dirDe(a, q); const fica = q.posto; J.mandar(q, q.pe().addScaledVector(a.tipo === 'faixa' ? s : BT.dirDe(a.p, q.pe()), a.tipo === 'faixa' ? a.larg : a.r)); q.posto = fica; } }
  };

  J.caiu = q => { desiste(q); q.corre = null; q.g.position.y = 0; if (puxa?.q === q) puxa = null; if (regra.caiu) return regra.caiu(J, q); if (!vivos(equipe(q)).length) J.fim = q.lado ? 'vitoria' : 'derrota'; BT.esperar(1.2).then(() => J.fim || BT.some(q)); };
  const avisaFuria = () => { const f = J.furia || 1; aviso.hidden = f <= 1; if (f > 1) aviso.textContent = `Golpes ${String(f).replace('.', ',')}× mais fortes`; };
  J.passo = dt => {
    BT.Tempo.vel = puxa && !BT.aoVivo ? .25 : 1; if (BT.convidado) return mostra(dt); J.dura += dt; J.comeco -= dt; if (J.comeco <= 0 && !J.fim) { regra.passo?.(J, dt); andaCampos(dt); if (!op.vivo || J.sozinhos) mente(1, dt); if (J.sozinhos) mente(0, dt); J.bot?.(J); }
    if (!regra.pontos) { const f = 1 + .5 * Math.max(0, Math.floor((J.dura - 65) / 25)); if (f !== J.furia) { J.furia = BT.furia = f; avisaFuria(); } }
    for (const q of J.todos) age(q, dt); BT.separar(vivos(J.todos).filter(q => !q.corre)); enquadra();
  };
  const enquadra = () => { const l = vivos(J.todos).filter(q => q.g.visible).map(q => q.g.position); BT.Cam.pontos = [...l, ...(regra.pontos || [])].flatMap(c => [[c.x - 1.3, 0, c.z + 1], [c.x + 1.3, 0, c.z + 1], [c.x, 2.5, c.z]]); };

  /* --- a foto da luta, para o outro aparelho --- */
  const LUTA = q => (q.vivo ? 1 : 0) | (q.g.visible ? 2 : 0) | (q.tonto > 0 ? 4 : 0) | (q.queima.t > 0 ? 8 : 0) | (q.mandado ? 16 : 0) | (q.prepara?.enorme ? 32 : 0);
  J.foto = () => { const e = BT.fila || []; BT.fila = []; return { t: arruma(J.dura), k: arruma(Math.max(-2, J.comeco)), f: J.furia || 1, z: J.fim ? (J.fim === 'vitoria' ? 1 : 2) : 0, q: J.todos.map(q => [BT.numero(q), ...BT.paraFio(q.g.position).map(n => Math.round(n * 100) / 100), Math.round(BT.giroFio(q.giro) * 100) / 100, q.hp, Math.round(q.escudo), Math.round(q.carga * 100), LUTA(q), q.alvo?.vivo ? BT.numero(q.alvo) : -1, Math.round(q.espera * 10) / 10, q.fez, q.prepara?.enorme ? Math.round(clamp(q.prepara.t / q.prepara.dur) * 100) : 0]), r: regra.foto?.(J), e }; };
  let fotos = [], relogio = null, chegou = 0; J.recebe = s => { if (!s || !Array.isArray(s.q) || !Number.isFinite(s.t)) return; if (fotos.length && s.t < fotos.at(-1).t) return; fotos.push(s); chegou = performance.now(); if (relogio === null) relogio = s.t - .14; };
  function mostra(dt) {
    if (!fotos.length) return; const certo = fotos.at(-1).t + Math.min(.3, (performance.now() - chegou) / 1000) - .14, erro = certo - relogio; relogio = Math.abs(erro) > 1.2 ? certo : relogio + dt * clamp(1 + erro * 1.5, .6, 1.6);
    let a = null; while (fotos.length && fotos[0].t <= relogio) { a = fotos[0]; if (!a.lida) { a.lida = true; for (const e of (Array.isArray(a.e) ? a.e : []).slice(0, 80)) try { BT.repete(e); } catch { /* um efeito perdido não para a luta */ } if (a.z) J.fim = a.z === 1 ? 'derrota' : 'vitoria'; J.furia = a.f; avisaFuria(); if (a.r) regra.pega?.(J, a.r); } if (fotos[1]?.t <= relogio) fotos.shift(); else break; }
    a = fotos[0]; const b = fotos[1] || a, k = b.t > a.t ? clamp((relogio - a.t) / (b.t - a.t)) : 0; J.dura = relogio; J.comeco = mix(a.k, b.k, k) || 0;
    for (const w of a.q) {
      const q = BT.doNumero(w[0]), x = b.q.find(y => y[0] === w[0]) || w; if (!q) continue; const p = BT.doFio([mix(w[1], x[1], k), mix(w[2], x[2], k), mix(w[3], x[3], k)]), salto = Math.hypot(x[1] - w[1], x[2] - w[2]), anda = b.t > a.t ? salto / (b.t - a.t) : 0; if (![p.x, p.y, p.z].every(Number.isFinite)) continue;
      q.g.position.copy(p); let d = x[4] - w[4]; d = Math.atan2(Math.sin(d), Math.cos(d)); q.giro = BT.giroDoFio(w[4] + d * k); q.g.rotation.y = q.giro; q.hp = clamp(w[5], 0, q.max); q.escudo = w[6]; q.carga = w[7] / 100; const l = w[8]; q.vivo = !!(l & 1); q.g.visible = !!(l & 2); q.tonto = l & 4 ? .2 : 0; q.queima.t = l & 8 ? .2 : 0; q.mandado = !!(l & 16); q.prepara = l & 32 ? { enorme: true, t: w[12], dur: 100 } : null; q.alvo = w[9] < 0 ? null : BT.doNumero(w[9]); q.espera = w[10]; q.fez = w[11]; andaBote(q, dt); BT.mover(q, dt, anda > .6 ? 1 : 0);
    }
    if (puxa && !puxa.q.vivo) puxa = null; enquadra();
  }

  J.placas = () => {
    minis.forEach(f => f()); const segundos = J.comeco > 2.95 ? '' : J.comeco > .02 ? String(Math.ceil(J.comeco)) : J.comeco > -.7 && !J.fim ? 'Lutar!' : ''; if (conta.textContent !== segundos && J.contou !== segundos) { J.contou = segundos; conta.textContent = segundos; conta.classList.remove('bate'); void conta.offsetWidth; conta.classList.add('bate'); if (segundos) Som.play(segundos.length > 1 ? 'swap' : 'tap'); }
    A.forEach((q, i) => {
      aros[i].visible = q.vivo && q.g.visible; aros[i].position.copy(q.g.position).setY(.07); aros[i].scale.setScalar(q.corpo + (puxa?.q === q ? .6 : .35)); const vai = q.ordem || (q.indoAte > estado.t && q.indo && Math.hypot(q.indo.x - q.g.position.x, q.indo.z - q.g.position.z) > .4 ? q.indo : null); destinos[i].visible = q.vivo && !!vai; if (vai) { destinos[i].position.copy(vai).setY(.07); destinos[i].scale.setScalar(.5 + .08 * Math.sin(estado.t * 9)); }
      const c = cartas[i], pode = q.vivo && q.carga >= 1; c.poder.classList.toggle('cheio', pode); c.e.classList.toggle('fora', !q.vivo); c.golpe.classList.toggle('cheio', q.vivo && q.espera <= 0); c.carga.style.transform = `scaleY(${1 - q.carga})`; c.vida.style.transform = `scaleX(${q.hp / q.max})`; c.falta.style.transform = `scaleX(${1 - q.espera / RECARGA})`;
    });
    B.forEach((q, i) => { miras[i].visible = q.vivo && (A.some(x => x.vivo && x.mandado && x.alvo === q) || q.marca > estado.t); miras[i].position.copy(q.g.position).setY(.07); miras[i].scale.setScalar(q.corpo + .4); const s = sinais[i], v = puxa && q.vivo ? BT.vantagem(puxa.q.elemento, q.elemento) : 1; s.hidden = v === 1; if (v !== 1) { const p = BT.naTela(q.topo()), t = v > 1 ? 'Forte' : 'Fraco'; if (s.textContent !== t) s.textContent = t; s.className = `sinal ${v > 1 ? 'bom' : 'ruim'}`; s.style.transform = `translate(${p.x}px,${p.y - 14}px) translate(-50%,-100%)`; } });
    J.todos.forEach((q, i) => { const e = alertas[i], m = q.vivo && q.prepara?.enorme && q.prepara.t < q.prepara.dur; e.hidden = !m; if (m) { const p = BT.naTela(q.topo()); e.style.transform = `translate(${p.x}px,${p.y - 14}px) translate(-50%,-100%)`; e.lastChild.style.transform = `scaleX(${1 - clamp(q.prepara.t / q.prepara.dur)})`; } });
    if (!regra.pontos) [A, B].forEach((l, i) => { placar.children[i].firstChild.style.transform = `scaleX(${l.reduce((s, q) => s + q.hp, 0) / l.reduce((s, q) => s + q.max, 0)})`; });
    linha.style.display = puxa ? '' : 'none'; if (puxa) { const p = BT.naTela(puxa.q.meio()), al = noDedo(B, puxa.x, puxa.y), f = al ? BT.naTela(al.meio()) : puxa, [l, c] = linha.children; l.setAttribute('x1', p.x); l.setAttribute('y1', p.y); l.setAttribute('x2', f.x); l.setAttribute('y2', f.y); c.setAttribute('cx', f.x); c.setAttribute('cy', f.y); linha.classList.toggle('ataque', !!al); } regra.placas?.(J);
  };
  J.mede = () => { const b = base.getBoundingClientRect(), t = placar.getBoundingClientRect().bottom + 4; BT.Cam.area = { x: 0, y: t, l: innerWidth, a: Math.max(120, b.top - t - (regra.baixo || 0) - 4) }; };
  J.sair = () => { removeEventListener('keydown', tecla); for (const m of soltos) { cena.remove(m); m.material.dispose(); } regra.sair?.(J); }; regra.monta?.(J, hud); return J;
};
BT.anuncia = BT.com('anuncia', q => BT.texto(q.topo().add(V3(0, .9, 0)), BT.GOLPES[q.id].nome, q.lado ? 'nosso' : 'ouro'));
