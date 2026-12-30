/* Um lutador do duelo: o monstro em 3D com vida, defesa, poder e efeitos. Os status são próprios do duelo (BT.STATUS): nível
   e cartas do jogo não contam, e a tela diz isso. Os do jogo ficam em data/monsters.json e não mudam.

   No duelo ao vivo, só o aparelho de quem convidou faz as contas. O que se vê (golpes, números, poderes) passa por BT.com:
   a função acontece aqui e vai para o outro aparelho, que só a repete. */
BT.K = .82; // tamanho dos monstros na arena
const VANT = {}; BT.vantagem = (a, b) => { const v = [].concat(VANT.advantages?.[a] || []), w = [].concat(VANT.advantages?.[b] || []); return v.includes(b) ? VANT.multipliers.advantage : w.includes(a) ? VANT.multipliers.disadvantage : 1; };
/* [vida, ataque, defesa, velocidade] */
BT.STATUS = {
  Ignis: [90, 22, 10, 17], Polektor: [97, 23, 12, 19], Zaptor: [110, 22, 13, 17], Glacius: [114, 24, 13, 14],
  Voltik: [106, 21, 10, 22], Aquilo: [108, 20, 12, 19], Terrak: [136, 22, 17, 11], Costantheon: [106, 18, 15, 13],
  Sylvi: [100, 16, 12, 14], 'Nébulo': [120, 16, 14, 11], Cryon: [104, 16, 14, 10],
  Magmor: [149, 17, 20, 8], Bronti: [154, 15, 21, 6], Granito: [162, 20, 21, 7], GranitoNormal: [132, 17, 20, 7]
};
BT.PAPEIS = {
  Atacante: 'O terceiro golpe seguido é bem mais forte.', 'Ágil': 'Bate 30% mais forte em quem está lutando com outro.', Equilibrado: 'O poder carrega 25% mais rápido.',
  Suporte: 'Luta de longe e, a cada 3 golpes, cura o aliado mais machucado.', Defensivo: 'Quem fica perto dele recebe 20% menos dano.'
};
/* onde: 'volta' (em volta de quem usa), 'alvo' (no adversário), 'eu' (só em quem usa). mult: força. O resto dura s segundos */
const PODERES = BT.PODERES = {
  firstDamage: { onde: 'volta', mult: 2.6 }, firstReduce: { onde: 'volta', mult: 1.1, reduz: .5, s: 6 }, healAtHalf: { onde: 'eu', cura: .32 }, reduceNext: { onde: 'eu', reduz: .6, s: 6 },
  regen: { onde: 'eu', regen: .36, s: 9 }, shieldLow: { onde: 'volta', mult: .8, escudo: .26 }, stun: { onde: 'alvo', mult: 1.5, atordoa: 1.8 }, counterBoost: { onde: 'volta', mult: 1.2, forca: .5, s: 6 },
  quake: { onde: 'alvo', mult: 1.8, quebra: .35, s: 6 }, guard: { onde: 'eu', reduz: .5, s: 6, escudo: .14 }, slow: { onde: 'alvo', mult: 1.5, lento: .5, s: 6 }, shield: { onde: 'eu', escudo: .32 },
  bleed: { onde: 'alvo', mult: 1.3, queima: 1.5, s: 6 }, lastStand: { onde: 'volta', mult: 1.2, cura: .14, escudo: .1 }
};
/* o que o poder faz, em pedaços curtos: cada um é um texto que o inglês traduz */
BT.textoPoder = tipo => {
  const p = PODERES[tipo], l = [], pct = n => `${Math.round(n * 100)}%`;
  if (p.mult) l.push(p.onde === 'volta' ? (p.mult >= 2 ? 'Golpe muito forte em volta' : 'Golpe em volta') : 'Golpe forte');
  if (p.atordoa) l.push('Deixa o alvo parado'); if (p.quebra) l.push(`Tira ${pct(p.quebra)} da defesa`); if (p.lento) l.push('Deixa o alvo mais lento'); if (p.queima) l.push('Queima o alvo');
  if (p.cura) l.push(`Recupera ${pct(p.cura)} da vida`); if (p.regen) l.push(`Recupera ${pct(p.regen)} da vida aos poucos`); if (p.escudo) l.push(`Escudo de ${pct(p.escudo)} da vida`); if (p.reduz) l.push(`Recebe ${pct(p.reduz)} menos dano`); if (p.forca) l.push(`Golpes ${pct(p.forca)} mais fortes`);
  return l;
};

/* --- o que acontece nos dois aparelhos --- */
const COM = BT.COM = Object.create(null); let dentroCom = 0; BT.fila = null; // BT.fila: o que ainda vai para o outro aparelho
const arruma = n => Math.round(n * 1000) / 1000, codifica = a => a?.isVector3 ? { p: BT.paraFio(a).map(arruma) } : a?.g && a?.dado ? { q: BT.numero(a) } : typeof a === 'number' ? arruma(a) : a ?? null;
const decodifica = a => { if (!a || typeof a !== 'object') return a; if (Array.isArray(a.p)) { const p = a.p.map(Number); if (!p.every(Number.isFinite)) throw new Error('lugar inválido'); return BT.doFio(p); } if ('q' in a) { const q = BT.doNumero(a.q); if (!q) throw new Error('monstro inválido'); return q; } throw new Error('dado inválido'); };
BT.com = (nome, f) => { COM[nome] = f; return (...a) => { if (BT.fila && !dentroCom) BT.fila.push([nome, ...a.map(codifica)]); dentroCom++; try { return f(...a); } finally { dentroCom--; } }; };
BT.repete = ([nome, ...a]) => { if (COM[nome]) COM[nome](...a.map(decodifica)); };
/* 0 a 2: a equipe de quem convidou; 3 a 5: a do convidado. */
BT.numero = q => (q.lado ^ (BT.convidado ? 1 : 0)) * 3 + q.i; BT.doNumero = n => BT.modo?.todos.find(q => BT.numero(q) === n);

const ZERO = () => ({ t: 0, v: 0 });
BT.criarLutador = async (dado, lado, i) => {
  const m = await criarBicho({ id: dado.id, especie: dado.id, arte: dado.arte, olha: dado.facing, tamanho: dado.battleScale, elemento: dado.element }); m.g.scale.multiplyScalar(BT.K); m.altura *= BT.K; m.largo = (m.largo || 1.4) * BT.K;
  const [v, a, def, vel] = BT.STATUS[dado.id], vida = v * 5, ata = a * 5; // vida e ataque na mesma escala: só os números na tela ficam maiores
  const q = { dado, lado, i, m, g: m.g, id: dado.id, nome: dado.name, elemento: dado.element, papel: dado.role, tipo: dado.ability.type, altura: m.altura, corpo: clamp(m.largo * .42, .4, .95), longe: dado.role === 'Suporte',
    max: vida, hp: vida, ata, def, vel, escudo: 0, carga: 0, vivo: true, giro: 0, fez: 0, empurra: V3(), reduz: ZERO(), forca: ZERO(), quebra: ZERO(), lento: ZERO(), queima: ZERO(), regen: ZERO(), tonto: 0 };
  q.pe = () => q.g.position.clone().setY(0); q.meio = () => q.g.position.clone().setY(q.g.position.y + q.altura * .5); q.topo = () => q.g.position.clone().setY(q.g.position.y + q.altura + .25); q.cores = CORES_ELEMENTO[q.elemento] || CORES_ELEMENTO.Normal;
  q.frente = () => V3(Math.sin(q.giro), 0, Math.cos(q.giro)); q.olhar = (p, dt) => { const a = Math.atan2(p.x - q.g.position.x, p.z - q.g.position.z); let d = a - q.giro; d = Math.atan2(Math.sin(d), Math.cos(d)); q.giro += dt === undefined ? d : d * Math.min(1, dt * 12); q.g.rotation.y = q.giro; };
  q.g.visible = false; cena.add(q.g); if (BT.poupando()) manchaEm(q.g); return q;
};
BT.dist = (a, b) => Math.hypot(a.g.position.x - b.g.position.x, a.g.position.z - b.g.position.z);
BT.dirDe = (a, b) => { const d = (b.g?.position || b).clone().sub(a.g?.position || a).setY(0), l = d.length(); return l > .01 ? d.divideScalar(l) : V3(0, 0, 1); };
BT.furia = 1; // luta longa: os golpes dos dois lados ficam mais fortes, e a tela avisa

/* palavras em cima de um monstro. Só estas existem: do outro aparelho chega a chave, nunca um texto. */
const FALAS = { escudo: ['Escudo', 'azul'], protegido: ['Protegido', 'azul'], forte: ['Mais forte', 'ouro'], tonto: ['Atordoado', 'ouro'], defesa: ['Defesa menor', 'ouro'], lento: ['Mais lento', 'azul'], enorme: ['Golpe enorme', 'ouro grande'], interrompido: ['Interrompido!', 'ouro grande'], juntos: ['Golpe em equipe!', 'ouro grande'], cadeia: ['Cadeia!', 'azul grande'] };
BT.dizer = BT.com('dizer', (q, chave, alto = 0) => { const f = Object.hasOwn(FALAS, chave) && FALAS[chave]; if (f) BT.texto(q.topo().add(V3(0, alto, 0)), f[0], f[1]); });
BT.som = BT.com('som', nome => { if (['shield', 'heal', 'level', 'swap'].includes(nome)) Som.play(nome); });
BT.acao = BT.com('acao', (q, nome, k) => q.m.acao?.(nome, k));
BT.treme = BT.com('treme', (s, t) => BT.impacto(s, t));
BT.explode = BT.com('explode', (p, q, n) => jato(p, Math.min(40, n), q.cores, 4, { tam: .1 }));
BT.atira = BT.com('atira', (de, al) => BT.tiro({ de: de.meio().addScaledVector(de.frente(), .5), alvo: al, vel: 12, elemento: de.elemento }));
/* o golpe que acertou: faíscas, som e o número */
const mostraGolpe = BT.com('golpe', (de, al, d, forte, vantagem) => {
  const p = al.meio().addScaledVector(BT.dirDe(al, de), al.corpo * .7); if ((al.m.ac !== 'atacar' && al.m.ac !== 'poder') || forte) al.m.acao?.('golpe'); al.bateu = estado.t;
  estrela(p, de.cores[0], forte ? 2 : 1.2); jato(p, forte ? 16 : 7, de.cores, forte ? 5 : 3.6, { tam: .07 }); if (forte) { brilhar(p, de.cores[0], 24); BT.impacto(.055, .55); } Som.play('hit', de.elemento, forte);
  BT.texto(al.topo(), String(d), `${forte ? 'forte ' : ''}${al.lado ? '' : 'nosso'}`); if (vantagem && forte) BT.texto(al.topo().add(V3(0, .6, 0)), 'Vantagem!', 'ouro');
});
const mostraQueima = BT.com('queima', (q, n) => { BT.texto(q.topo(), String(n), q.lado ? 'fogo' : 'nosso'); jato(q.meio(), 5, ['#ff7a1c', '#ffd23a'], 2, { tam: .07, g: 2 }); });
const mostraCura = BT.com('cura', (q, n) => { BT.texto(q.topo(), `+${n}`, 'verde'); jato(q.meio(), 8, ['#a5e04a', '#e6ffb0'], 2.4, { tam: .07, g: 1 }); });
const mostraQueda = BT.com('queda', q => { q.vivo = false; q.hp = 0; q.m.acao?.('cair'); Som.play('down'); BT.impacto(.12, .9); BT.lento(.35); jato(q.meio(), 18, ['#ffffff', ...q.cores], 4, { tam: .08 }); });
BT.some = BT.com('some', q => { jato(q.meio(), 14, q.cores, 4, { tam: .08 }); q.g.visible = false; });
/* onda no chão quando um golpe de área acontece; `quem` dá a cor */
const ondaCor = (p, r, cores) => { const m = new THREE.Mesh(geoAro, matAviso(cores[0], .9)); m.position.copy(p).setY(.09); cena.add(m); fx(.4, k => { m.scale.setScalar(r * (.3 + .8 * smooth(0, .7, k))); m.material.opacity = .9 * (1 - k); }, () => { cena.remove(m); m.material.dispose(); }); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; particulas.solta(V3(p.x + Math.cos(a) * r * .6, .15, p.z + Math.sin(a) * r * .6), V3(Math.cos(a) * 2, rr(2, 4), Math.sin(a) * 2), pick([...cores, '#e8c98a']), { tam: .1 }); } };
BT.ondaCor = ondaCor; BT.onda = BT.com('onda', (p, r, quem) => ondaCor(p, Math.min(8, r), quem.cores));
/* bola que cai do alto até o ponto, em dur segundos */
BT.queda = BT.com('bola', (p, dur, quem) => { const m = new THREE.Mesh(geoTiro, new THREE.MeshBasicMaterial({ color: quem.cores[0], fog: false })); m.scale.setScalar(.4); cena.add(m); fx(clamp(dur, .1, 6), k => { m.position.set(p.x, .2 + (1 - k * k) * 9, p.z); m.visible = k > .25; if (m.visible && rnd() < .8) particulas.solta(m.position.clone(), V3(rr(-.5, .5), rr(1, 2), rr(-.5, .5)), pick(quem.cores), { tam: .1, vida: .4, g: 0 }); }, () => { cena.remove(m); m.material.dispose(); }); });
/* o desenho do poder; o efeito acontece quando o motor mandar */
BT.showPoder = BT.com('poder', (q, al) => { q.m.acao?.('poder', 1); Som.play('power', q.elemento, q.lado); BT.texto(q.topo().add(V3(0, .9, 0)), q.dado.ability.name, 'ouro'); if (!q.lado) BT.lento(.25); const d = BT.dirDe(q, al), ref = (x, dir) => ({ pe: x.pe(), meio: x.meio(), alt: x.altura, dir }), f = PODERFX[EM_3D[q.id]]; if (f) f(ref(q, d), ref(al, d.clone().negate())); else { jato(q.meio(), 26, q.cores, 5, { tam: .09 }); brilhar(q.meio(), q.cores[0], 50); } });
/* a área marcada no chão: vermelha é perigo para você; azul é golpe da sua equipe */
let numeroAviso = 0; const doDono = q => (q.lado ? '#ff3b2f' : '#3f9dff');
const poeAviso = BT.com('aviso', (id, dono, tipo, p, ate, tam, dur, enorme) => { const d = BT.dirDe(p, ate); return BT.aviso({ id, dono, enorme, cor: enorme && dono.lado ? '#ff7a1c' : doDono(dono), dur, p, ...(tipo === 'faixa' ? { tipo, dir: d, comp: 9, larg: tam } : { tipo: 'circulo', r: tam }) }); });
BT.marcar = (dono, tipo, p, ate, tam, dur, enorme, fim) => { const a = poeAviso(++numeroAviso, dono, tipo, p, ate, tam, dur, enorme); a.fim = fim; return a; };
BT.desmarcar = BT.com('desmarca', id => { for (const a of BT.avisos().filter(x => x.id === id)) BT.tirarAviso(a); });

/* --- contas (só em quem comanda a luta) --- */
BT.ferir = (de, al, mult, o = {}) => {
  if (!al.vivo || BT.modo?.fim) return 0;
  const el = BT.vantagem(de.elemento, al.elemento); let d = de.ata * mult * (30 / (30 + al.def * (1 - (al.quebra.t > 0 ? al.quebra.v : 0)))) * el * rr(.93, 1.07) * (de.forca.t > 0 ? 1 + de.forca.v : 1) * (al.reduz.t > 0 ? 1 - al.reduz.v : 1) * BT.furia * (BT.modo?.ajuste?.(de, al) ?? 1); d = Math.max(1, Math.round(d));
  const forte = o.forte || mult >= 1; let resta = d; if (al.escudo > 0) { const s = Math.min(al.escudo, resta); al.escudo -= s; resta -= s; } de.fez += Math.min(al.hp, resta); al.hp = Math.max(0, al.hp - resta);
  if (o.empurra) al.empurra.addScaledVector(BT.dirDe(de, al), o.empurra); mostraGolpe(de, al, d, forte, el > 1); if (al.hp <= 0) BT.cair(al, de); return d;
};
BT.cair = (q, de) => { if (!q.vivo) return; q.tonto = 0; mostraQueda(q); BT.modo?.caiu?.(q, de); };
BT.curar = (q, n) => { if (!q.vivo) return; n = Math.min(q.max - q.hp, Math.round(n)); if (n <= 0) return; q.hp += n; mostraCura(q, n); };
BT.efeitos = (q, dt) => {
  if (!q.vivo) return; q.tonto = Math.max(0, q.tonto - dt);
  for (const [k, sinal] of [['queima', -1], ['regen', 1]]) { const e = q[k]; if (e.t <= 0) continue; const p = Math.min(dt, e.t); e.t -= dt; e.junta = (e.junta || 0) + e.v * p; e.bate = (e.bate || 0) + p; if (e.bate >= 1 || e.t <= 0) { const n = Math.max(1, Math.round(e.junta)); e.junta = e.bate = 0; if (sinal > 0) BT.curar(q, n); else { if (e.de) e.de.fez += Math.min(q.hp, n); q.hp = Math.max(0, q.hp - n); mostraQueima(q, n); if (q.hp <= 0) { BT.cair(q, null); return; } } } }
  for (const k of ['reduz', 'forca', 'quebra', 'lento']) if (q[k].t > 0) q[k].t -= dt;
};
BT.atingir = (de, al, p) => { // o que o poder faz no adversário
  if (p.mult) BT.ferir(de, al, p.mult, { forte: true, empurra: p.onde === 'volta' ? 5 : 2 }); if (!al.vivo) return;
  if (p.atordoa) { al.tonto = Math.max(al.tonto, p.atordoa); BT.dizer(al, 'tonto', .9); } if (p.quebra) { al.quebra = { t: p.s, v: p.quebra }; BT.dizer(al, 'defesa', .9); } if (p.lento) { al.lento = { t: p.s, v: p.lento }; BT.dizer(al, 'lento', .9); } if (p.queima) al.queima = { t: p.s, v: de.ata * p.queima / p.s * .55, de };
};
BT.proteger = (q, p) => { // o que o poder faz em quem usa
  if (p.cura) BT.curar(q, q.max * p.cura); if (p.escudo) { q.escudo = Math.max(q.escudo, Math.round(q.max * p.escudo)); BT.som('shield'); BT.dizer(q, 'escudo'); } if (p.reduz) { q.reduz = { t: p.s, v: p.reduz }; BT.dizer(q, 'protegido'); } if (p.forca) { q.forca = { t: p.s, v: p.forca }; BT.dizer(q, 'forte', .5); } if (p.regen) q.regen = { t: p.s, v: q.max * p.regen / p.s };
};
/* movimento comum: empurrão, corpo dentro do pátio e animação */
BT.mover = (q, dt, v = 0) => { if (q.empurra.lengthSq() > .01) { q.g.position.addScaledVector(q.empurra, dt); q.empurra.multiplyScalar(Math.max(0, 1 - dt * 7)); BT.prender(q.g.position, q.corpo); } q.m.v = mix(q.m.v || 0, v, Math.min(1, dt * 12)); q.m.anima(dt * (q.tonto > 0 ? .25 : 1), estado.t); if (q.tonto > 0 && rnd() < dt * 14) particulas.solta(q.topo().add(V3(rr(-.4, .4), 0, rr(-.4, .4))), V3(rr(-1, 1), .6, rr(-1, 1)), '#ffe36a', { tam: .07, vida: .5, g: 0 }); if (q.queima.t > 0 && rnd() < dt * 12) particulas.solta(q.meio().add(V3(rr(-.4, .4), rr(-.3, .3), rr(-.4, .4))), V3(0, 1.6, 0), pick(['#ff7a1c', '#ffd23a']), { tam: .09, vida: .5, g: 0 }); if (q.vivo && q.carga >= 1 && rnd() < dt * 7) particulas.solta(q.pe().add(V3(rr(-.5, .5), .1, rr(-.5, .5))), V3(0, rr(1.4, 2.4), 0), '#ffe07a', { tam: .06, vida: .6, g: 0 }); };
BT.separar = lista => { for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) { const a = lista[i], b = lista[j]; if (!a.vivo || !b.vivo) continue; const m = a.corpo + b.corpo, d = b.g.position.clone().sub(a.g.position).setY(0), l = d.length(); if (l < m) { if (l < .01) d.set(rr(-1, 1), 0, rr(-1, 1)).normalize(); else d.divideScalar(l); const k = (m - l) / 2; a.g.position.addScaledVector(d, -k * (a.parado ? .2 : 1)); b.g.position.addScaledVector(d, k * (b.parado ? .2 : 1)); BT.prender(a.g.position, a.corpo); BT.prender(b.g.position, b.corpo); } } };
BT.semSombra = () => { for (const q of BT.modo?.todos || []) manchaEm(q.g); };

/* --- peças da tela da luta --- */
const el = BT.el = (html, pai) => { const t = document.createElement('template'); t.innerHTML = html.trim(); const e = t.content.firstChild; pai?.append(e); return e; };
BT.rosto = d => `<img src="${d.arte}" alt="" class="${d.facing === 'left' ? 'vira' : ''}">`;
/* barrinha em cima de cada monstro; a parte clara mostra o que ele acabou de perder */
BT.plaquinha = (q, pai) => { const e = el(`<div class="mini l${q.lado}"><s></s><i></i><u></u></div>`, pai), [atras, a, b] = e.children; let t = 1; return () => { e.hidden = !q.vivo || !q.g.visible; if (e.hidden) { t = 1; return; } const p = BT.naTela(q.topo()), k = q.hp / q.max; t = Math.max(k, t - .008); e.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-100%)`; atras.style.transform = `scaleX(${t})`; a.style.transform = `scaleX(${k})`; b.style.transform = `scaleX(${Math.min(1, q.escudo / q.max)})`; }; };
