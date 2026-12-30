/* ===== 8f. AJUSTES DO DONO: o que foi mudado no editor (npm run editor), guardado em mundo/ajustes.js =====
   Cada coisa que o código desenha ganha um número fixo ("casa:3", "carvalho:41", "pessoa:Avo:1"), pela ordem em que é criada. Um ajuste diz
   onde ela fica, o giro, o tamanho ou que ela sai. Sem ajustes, o mundo é exatamente o de sempre: nenhum sorteio muda.
   { "0": { mexidos: { id: { de: [x, z], x, z, giro, esc, fora } }, novos: [{ id, tipo, x, z, giro, esc, s, ... }] } }, por região. */
const AJ = { dados: window.AJUSTES?.jornada || {}, editor: !!window.EDITOR, ativo: false, reg: {}, cont: {}, itens: [], dentro: null, emCasa: [] };
/* u e d (estrada) de um ponto do mundo */
function naEstrada(x, z) { let u = -z, d = 0; for (let i = 0; i < 9; i++) { const t = rdx(u), n = Math.hypot(1, t); d = (x - px(u)) * n; u = -z + d * t / n; } return [u, d]; }
AJ.numero = tipo => tipo + ':' + (AJ.cont[tipo] = (AJ.cont[tipo] || 0) + 1);
/* o ajuste vale só se a coisa ainda nasce no mesmo lugar: se o código do mundo mudar, um ajuste antigo não cai na peça errada */
AJ.de = (id, x, z) => { const a = AJ.reg.mexidos?.[id]; return a && Math.hypot(a.de[0] - x, a.de[1] - z) < 1.5 ? a : null; };
AJ.matriz = (it, a) => base(a.x, H(a.x, a.z), a.z, a.giro || 0, a.esc || 1).multiply(new THREE.Matrix4().makeTranslation(-it.x, -H(it.x, it.z), -it.z));
const LISTAS = () => [fumaca, BRILHO, BAND, TRIGO];
/* fumaça, brilhos e bandeiras da peça vão junto com ela */
function levar(o, A) { if (o.isVector3) o.applyMatrix4(A); else if (o[0]?.isVector3) o[0].applyMatrix4(A); else if (o.length === 2) { const p = V3(o[0], 0, o[1]).applyMatrix4(A); o[0] = p.x; o[1] = p.z; } else { const p = V3(o[0], o[1], o[2]).applyMatrix4(A); [o[0], o[1], o[2]] = [p.x, p.y, p.z]; } }
/* peça que acompanha o relevo (cerca, plantação): cada ponto dela assenta no chão novo */
function assentar(it, a) {
  const c = Math.cos(a.giro || 0), s = Math.sin(a.giro || 0), k = a.esc || 1, visto = new Set(); it.grupo.matrix.identity(); it.grupo.matrixWorldNeedsUpdate = true;
  it.grupo.traverse(o => { const g = o.geometry, p = g?.attributes.position; if (!p || visto.has(g)) return; visto.add(g); const q = g.userData.nasceu || (g.userData.nasceu = p.array.slice()); for (let i = 0; i < q.length; i += 3) { const x = (q[i] - it.x) * k, z = (q[i + 2] - it.z) * k, X = a.x + x * c + z * s, Z = a.z - x * s + z * c; p.array[i] = X; p.array[i + 2] = Z; p.array[i + 1] = H(X, Z) + (q[i + 1] - H(q[i], q[i + 2])) * k; } p.needsUpdate = true; g.computeBoundingSphere(); g.boundingBox = null; });
}
const SOLO = new Set(['Cerca', 'Plantação']), em0 = L.em.bind(L), FIXO = { em: em0 };
function abrirPeca(tipo, x, z, id, a) {
  const it = { id, tipo, x, z, a, extras: [], A: a && !a.fora ? AJ.matriz({ x, z }, a) : null };
  if (AJ.editor || (a && SOLO.has(tipo) && !a.fora)) it.lote = new Lote();
  it.em = b => (it.lote ? it.lote.em(b) : a?.fora ? () => { } : it.A ? em0(b ? it.A.clone().multiply(b) : it.A) : em0(b)); AJ.itens.push(it); return it;
}
/* peca(nome, x, z, f): tudo o que f desenhar é uma coisa só. "novo" é um item que só existe por causa do editor */
function peca(tipo, x, z, f, novo) {
  if (!AJ.ativo || AJ.dentro) return f();
  const id = novo ? novo.id : AJ.numero(tipo), a = novo || AJ.de(id, x, z); if (!a && !AJ.editor) return f();
  const it = AJ.dentro = abrirPeca(tipo, x, z, id, a), n = mundo.children.length, l = LISTAS(), n1 = l.map(q => q.length), na = animar.length; it.novo = novo; let r;
  try { r = f(); } finally { AJ.dentro = null; }
  it.filhos = mundo.children.slice(n); l.forEach((q, i) => { if (a?.fora && !AJ.editor) q.length = n1[i]; else it.extras.push(...q.slice(n1[i])); }); if (a?.fora && !AJ.editor) { animar.length = na; for (const o of it.filhos) mundo.remove(o); it.filhos = []; }
  return r;
}
/* o que o código põe direto num ponto do chão, sem função própria: barraca, coluna, pedra em pé... */
const NOMES_SOLTOS = [[38, -33, 'Celeiro'], [184, 6.6, 'Barraca da feira'], [189.5, 6.8, 'Barraca da feira'], [195, 6.7, 'Barraca da feira'], [200.5, 6.6, 'Barraca da feira'], [676, 8.6, 'Carroça de feno'], [893, 7, 'Pilha de lenha'], [1078, 15, 'Ferraria']];
const PRESOS = [[1381, 0, 'dv3'], [1474, 0], [592, 14.6], [592, -14.6]];
L.em = b => {
  if (!AJ.ativo) return em0(b); if (AJ.dentro) return AJ.dentro.em(b); const e = b?.elements; if (!e || (!e[12] && !e[14])) return em0(b);
  const x = e[12], z = e[14], junto = ([u, d, r]) => { const P = lado(u, d, r); return Math.hypot(P.x - x, P.z - z) < 1.5; }; if (PRESOS.some(junto)) return em0(b);
  const tipo = NOMES_SOLTOS.find(([u, d]) => junto([u, d]))?.[2] || (RG === REGIOES[CIDADE] ? 'Casa ao fundo' : 'Ruína ou pedra'), id = AJ.numero(tipo), a = AJ.de(id, x, z); return a || AJ.editor ? abrirPeca(tipo, x, z, id, a).em(b) : em0(b);
};
/* as funções que desenham lugares inteiros */
const comPeca = (nome, f, onde) => (...q) => { if (!AJ.ativo || AJ.dentro) return f(...q); const P = onde(...q); return peca(nome, P.x, P.z, () => f(...q)); };
const semMexer = f => (...q) => { if (!AJ.ativo || AJ.dentro) return f(...q); AJ.dentro = FIXO; try { return f(...q); } finally { AJ.dentro = null; } };
casa = comPeca('Casa', casa, (u, d, o) => lado(u, d, o?.r)); taverna = comPeca('Taverna', taverna, (u, d) => lado(u, d)); moinho = comPeca('Moinho', moinho, (u, d) => lado(u, d));
cerca = comPeca('Cerca', cerca, (a, b, d) => lado((a + b) / 2, d)); canteiro = comPeca('Plantação', canteiro, (u, d) => lado(u, d)); sinal = comPeca('Placa de madeira', sinal, (u, d, l, r) => lado(u, d, r)); poste = comPeca('Lampião', poste, (u, d, r) => lado(u, d, r));
cogumelos = comPeca('Cogumelos', cogumelos, (u, d) => lado(u, d)); cristais = comPeca('Cristais', cristais, (x, z) => ({ x, z })); mina = comPeca('Mina', mina, (u, d, r) => lado(u, d, r)); pico = comPeca('Montanha', pico, (x, z) => ({ x, z }));
portao = semMexer(portao); ponteDePedra = semMexer(ponteDePedra); cachoeira = semMexer(cachoeira); bandeiras = semMexer(bandeiras);
/* --- o que o editor pode acrescentar --- */
const florido = cs => (u, d) => { const P = lado(u, d), pts = []; for (let i = 0; i < 26; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 1.7; pts.push([P.x + Math.cos(a) * r, P.z + Math.sin(a) * r]); } const c = new THREE.Color(); espalhar(florGeo(5, .068), mGrama, pts, () => rr(.9, 1.4), () => c.set(pick(cs))); };
const CATALOGO = {
  casa: ['Casa', (u, d) => casa(u, d, {})], casaBaixa: ['Casa baixa', (u, d) => casa(u, d, { h2: 0, rh: 3.2 })], casaPedra: ['Casa de pedra', (u, d) => casa(u, d, { pedra1: true })], moinho: ['Moinho', (u, d) => moinho(u, d, 1)],
  poste: ['Lampião', (u, d) => poste(u, d)], placa: ['Placa de madeira', (u, d) => sinal(u, d, ['#d9a05f', '#c98d50'])], cerca: ['Cerca', (u, d) => cerca(u - 3.3, u + 3.3, d)],
  barril: ['Barris', (u, d) => { const p = at(u, d); barril(p, 0, 0, 0); barril(p, .75, 0, .1); barril(p, .36, .9, .05); }], caixotes: ['Caixotes', (u, d) => { const p = at(u, d); caixote(p, 0, 0, 0, .8, .1); caixote(p, .95, 0, .1, .65, .5); caixote(p, .1, .8, 0, .55, .4); }],
  lenha: ['Pilha de lenha', (u, d) => { const p = at(u, d); for (let i = 0; i < 6; i++) p(M.tabua, cil(.17, .17, 1.3, 9), (i % 3) * .37 + (i > 2 ? .18 : 0) - .4, .2 + Math.floor(i / 3) * .3, 0, '#a5713c', [Math.PI / 2, 0, 0]); }],
  banco: ['Banco', (u, d) => { const p = at(u, d); p(M.tabua, caixa(1.9, .1, .5), 0, .5, 0, '#c58c52'); for (const h of [.8, 1.05]) p(M.tabua, caixa(1.9, .17, .08), 0, h, -.27, '#b57f4c', [-.12, 0, 0]); for (const s of [-.7, .7]) { p(M.pedra, caixa(.22, .5, .45), s, .25, 0, cinza); p(M.tabua, caixa(.1, .75, .08), s, .8, -.31, madEsc, [-.12, 0, 0]); } }],
  alface: ['Horta de alface', (u, d) => canteiro(u, d, 6, 8, 'alface')], abobora: ['Horta de abóbora', (u, d) => canteiro(u, d, 6, 8, 'abobora')], cogumelos: ['Cogumelos', (u, d) => cogumelos(u, d, 1)], cristais: ['Cristais', (u, d) => { const P = lado(u, d); cristais(P.x, P.z, 1.2); }],
  pedra: ['Pedra', (u, d) => { const P = lado(u, d); at(u, d)(M.facetado, rocha(1, rnd() * 90), 0, .15, 0, '#fff', [0, rnd() * 6, 0], [rr(.9, 1.3), 1, 1]); bloquear(P.x, P.z, 1); }],
  floresClaras: ['Flores brancas', florido(['#fffaf2', '#ffe3ee'])], floresAmarelas: ['Flores amarelas', florido(['#ffd33d', '#ffe27a'])], floresRosa: ['Flores rosa', florido(['#ff7fae', '#ffb0cc'])], floresAzuis: ['Flores azuis', florido(['#8f9dff', '#b9c1ff'])]
};
const ARVORES = { carvalho: 'Carvalho', alta: 'Árvore alta', cerejeira: 'Cerejeira', pinheiro: 'Pinheiro', arbusto: 'Arbusto' };
const semSortear = (s, f) => { const antes = _s; _s = s || 1; try { return f(); } finally { _s = antes; } };
AJ.criar = n => { const [u, d] = naEstrada(n.ox ?? n.x, n.oz ?? n.z), P = lado(u, d); semSortear(n.s, () => peca(CATALOGO[n.tipo][0], P.x, P.z, () => CATALOGO[n.tipo][1](u, d), n)); return AJ.itens.at(-1); };
AJ.fecharPeca = it => {
  if (it.lote || ((it.A || it.novo) && it.filhos?.length)) { const g = it.grupo = new THREE.Group(); g.matrixAutoUpdate = false; if (it.filhos?.length) g.add(...it.filhos); it.lote?.fechar(g, contMundo); mundo.add(g); if (it.A) { if (SOLO.has(it.tipo)) assentar(it, it.a); else g.matrix.copy(it.A); } g.visible = !it.a?.fora; }
  if (it.A) for (const o of it.extras) levar(o, it.A);
};
AJ.comecar = k => { Object.assign(AJ, { ativo: true, reg: AJ.dados[k] || {}, cont: {}, itens: [], dentro: null, emCasa: [] }); };
AJ.fim = () => { /* brilhos soltos, ao lado de cristais e colunas, vão com eles */
  const donos = new Set(AJ.itens.flatMap(it => it.extras)); for (const it of AJ.itens) if (it.a || AJ.editor) for (const o of [...BRILHO, ...fumaca]) { const p = o[0] || o; if (!donos.has(o) && Math.hypot(p.x - it.x, p.z - it.z) < 2.6) { donos.add(o); if (it.a?.fora && !AJ.editor) { for (const l of [BRILHO, fumaca]) if (l.includes(o)) l.splice(l.indexOf(o), 1); } else it.extras.push(o); } }
  for (const n of AJ.reg.novos || []) if (CATALOGO[n.tipo]) AJ.criar(n); for (const it of AJ.itens) AJ.fecharPeca(it); AJ.ativo = false;
};
/* --- árvores: [x, y, z, tamanho, giro, cor, número, livre] --- */
{ const plantadas = arvores, tapa = tapaEstrada; tapaEstrada = (tipo, t) => !t[7] && tapa(tipo, t);
  arvores = function () {
    for (const tipo in listaArv) { const l = []; listaArv[tipo].forEach((t, i) => { t[6] = tipo + ':' + i; const a = AJ.de(t[6], t[0], t[2]); if (a) { t[8] = [t[0], t[2], t[3], t[4]]; if (a.fora) { if (!AJ.editor) return; t[9] = 1; } else { t[0] = a.x; t[2] = a.z; t[1] = H(a.x, a.z) - .08; t[3] *= a.esc || 1; t[4] += a.giro || 0; t[7] = 1; } } l.push(t); }); listaArv[tipo] = l; }
    for (const n of AJ.reg.novos || []) if (ESP[n.tipo]) listaArv[n.tipo].push([n.x, H(n.x, n.z) - .08, n.z, n.esc || 1, n.giro || 0, ESP[n.tipo].c[n.s % ESP[n.tipo].c.length], n.id, 1]);
    return plantadas();
  }; }
/* --- pessoas e bichos: devolve o lugar novo, em u e d, e o giro --- */
AJ.gente = (nome, u, d, r) => { const P = lado(u, d, r), id = AJ.numero(nome), a = AJ.de(id, P.x, P.z), o = { id, x: P.x, z: P.z, a, u, d, giro: 0, esc: 1 }; if (a && a.x !== undefined) { const [u0, d0] = naEstrada(P.x, P.z), [u1, d1] = naEstrada(a.x, a.z); Object.assign(o, { du: u1 - u0, dd: d1 - d0, giro: a.giro || 0, esc: a.esc || 1 }); o.u += o.du; o.d += o.dd; } return o; };
const BICHOS_NOVOS = { galinha: 'Galinha', gato: 'Gato', coelho: 'Coelho', veado: 'Cervo', cabra: 'Cabra', pombo: 'Pombo' };
AJ.povoar = () => { for (const n of AJ.reg.novos || []) AJ.criarPessoa(n); };
AJ.criarPessoa = n => { if (n.tipo !== 'pessoa' && !BICHOS_NOVOS[n.tipo]) return null; const [u, d] = naEstrada(n.x, n.z); return semSortear(n.s, () => { AJ.novo = n; try { if (n.tipo === 'pessoa') return GENTE3D.nomes.includes(n.nome) ? maisGente.pess(n.nome, u, d, n.giro || 0, { diz: n.diz || undefined, acena: n.acena ? 1 : 0, acao: n.acao || undefined }) : null; return maisGente[n.tipo](u, d, n.giro || 0); } finally { AJ.novo = null; } }); };
