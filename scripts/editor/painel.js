'use strict';
// O painel do editor: as listas, a ficha do que está escolhido, desfazer e salvar. O mundo fica em dentro.js.
const $ = q => document.querySelector(q);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const copia = v => JSON.parse(JSON.stringify(v));
const NOMES = { MeninoLoiro: 'Menino loiro', MeninoAzul: 'Menino de azul', MeninaAmarelo: 'Menina de amarelo', MeninoPescador: 'Menino pescador', MeninoRuivo: 'Menino ruivo', MeninaRosa: 'Menina de rosa', Mae: 'Mãe', Avo: 'Avô', RapazFlores: 'Rapaz das flores', MocaMorena: 'Moça morena', MocaLoira: 'Moça loira', FeiranteChapeu: 'Feirante de chapéu', FeiranteRuiva: 'Feirante ruiva', FeiranteMoreno: 'Feirante moreno', MoradoraColina: 'Moradora da colina', GuardaPortao: 'Guarda do portão', ColhedoraErvas: 'Colhedora de ervas', AvoLenhador: 'Avô lenhador', MineiroVila: 'Mineiro da vila', MineiroMoreno: 'Mineiro moreno', MineiroRuivo: 'Mineiro ruivo', MineiroVelho: 'Mineiro velho', MoradorMontanha: 'Morador da montanha', VarredoraMontanha: 'Varredora da montanha', CarregadorCristais: 'Carregador de cristais', MocaCristal: 'Moça do cristal', Faisca: 'Faísca', Ele: 'Herói (ele)', Ela: 'Heroína (ela)' };
const nomeDe = n => NOMES[n] || String(n).replace(/([a-z])([A-Z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`);
const REGIOES = ['Campina', 'Cidade', 'Bosque', 'Montanha'];
const LUGAR_DA_FALA = { avoLenhador: 'avô lenhador', guardaBosque: 'guarda do bosque' };

let ED = null, info = null, aba = 'mundo', regiao = 0, dados = null, salvo = '', escolhido = null, emCasa = [], pondo = '', monstro = null, pessoa = 'Lina', corNova = -1, papeis = {}, passado = [], futuro = [], carregando = true;
// Uma região sem mudanças não conta como mudança.
function enxuto() { const a = copia(dados.ajustes); for (const k of Object.keys(a.jornada ||= {})) if (!Object.keys(a.jornada[k].mexidos || {}).length && !a.jornada[k].novos?.length) delete a.jornada[k]; for (const t of ['pessoas', 'monstros']) for (const n of Object.keys(a[t] ||= {})) if (!Object.keys(a[t][n]).length || (!a[t][n].cores?.length && (a[t][n].tam || 1) === 1)) delete a[t][n]; return { ...dados, ajustes: a }; }
const textoDe = () => JSON.stringify(enxuto());
const mudou = () => { const sim = textoDe() !== salvo; $('#estado').textContent = sim ? 'Mudanças não salvas' : 'Tudo salvo'; $('#salvar').disabled = !sim; $('#desfazer').disabled = !passado.length; $('#refazer').disabled = !futuro.length; };
const antes = () => { passado.push(textoDe()); if (passado.length > 80) passado.shift(); futuro = []; };
const dizer = (t, ms = 6000) => { $('#dica').textContent = t; clearTimeout(dizer.vez); if (ms) dizer.vez = setTimeout(dicaDaAba, ms); };
const dicaDaAba = () => { $('#dica').textContent = !ED ? '' : pondo ? 'Clique no lugar onde quer colocar. Esc cancela.' : aba === 'mundo' ? (escolhido ? 'Arraste para mover. Q e E giram. Delete tira.' : 'Clique em algo para escolher. Arraste o chão para andar. A rodinha aproxima.') : 'Arraste para girar. Clique em uma parte para trocar a cor dela.'; };
function perguntar(texto, sim) { const d = $('#pergunta'); d.querySelector('p').textContent = texto; d.querySelector('.forte').textContent = sim; d.returnValue = 'nao'; d.showModal(); return new Promise(ok => d.addEventListener('close', () => ok(d.returnValue === 'sim'), { once: true })); }

// ---------- o que o mundo avisa ----------
window.Painel = {
  dentro(e) { ED = e; if (dados) comecar(); },
  pronto(i) { info = i; },
  antes, erro: t => dizer(t, 9000),
  carregando(sim) { carregando = sim; $('#aviso').hidden = !sim; $('#aviso').textContent = 'Montando o mundo…'; },
  regiao(o) { regiao = o.k; emCasa = o.emCasa; if (aba === 'mundo') lista(); },
  escolheu(c) { escolhido = c; if (aba === 'mundo') { ficha(); dicaDaAba(); } },
  mudou(c) { if (c) escolhido = c; mudou(); if (aba === 'mundo') ficha(); },
  pos() { pondo = ''; lista(); },
  modelo(ok) { $('#aviso').hidden = true; if (!ok) dizer('Este não tem escultura em 3D: aparece com a arte desenhada.', 9000); },
  cor(h) { novaCor(h); },
  tecla
};
async function comecar() {
  ED.iniciar(dados.ajustes, dados.tipos, dados.jornada.places); await trocarAba('mundo');
}
async function carregar() {
  const json = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); }), texto = u => fetch(u).then(r => r.text());
  const [monstros, jornada, mapa, ajustes, povo, vida] = await Promise.all([json('/MonCards2/data/monsters.json'), json('/MonCards2/data/jornada.json'), json('/MonCards2/data/region-1.json'), texto('/MonCards2/mundo/ajustes.js'), texto('/MonCards2/mundo/src/8povo.js'), texto('/MonCards2/mundo/src/7vida.js')]);
  dados = { ajustes: JSON.parse(ajustes.slice(ajustes.indexOf('= ') + 2).trim().replace(/;$/, '')), monstros, jornada };
  Object.defineProperty(dados, 'tipos', { value: Object.fromEntries(mapa.stops.map(s => [s.id, s.kind])) });
  for (const [, nome, fala] of povo.matchAll(/pess\('(\w+)',[^;]*?diz: '(\w+)'/g)) (papeis[nome] ||= new Set()).add(fala);
  for (const [, nome, fala] of vida.matchAll(/morador\('(\w+)', [\d.]+, -?[\d.]+, '(\w+)'/g)) (papeis[nome] ||= new Set()).add(fala);
  for (const n of ['Lina', 'Toby', 'Bento', 'Faisca']) papeis[n] = new Set([n.toLowerCase()]);
  monstro = monstros.monsters[0].id; salvo = textoDe(); mudou(); if (ED) comecar();
}

// ---------- listas ----------
async function trocarAba(nome) {
  aba = nome; pondo = ''; ED.por(null); for (const b of document.querySelectorAll('nav button')) { b.classList.toggle('ativo', b.dataset.aba === nome); b.setAttribute('aria-current', b.dataset.aba === nome); }
  lista(); ficha(); dicaDaAba(); $('#lista').scrollTop = 0;
  if (nome === 'mundo') { ED.mundo(); await ED.abrir(regiao); } else abrirModelo();
}
const item = (at, valor, nome, foto, ativo) => `<button type="button" data-${at}="${esc(valor)}" class="${ativo ? 'ativo' : ''}" aria-pressed="${!!ativo}">${foto ? `<img src="${esc(foto)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span>${esc(nome)}</span></button>`;
const grupo = (titulo, itens, aberto) => `<details ${aberto ? 'open' : ''} data-grupo="${esc(titulo)}"><summary>${esc(titulo)}</summary><div class="grade">${itens}</div></details>`;
function lista() {
  if (!info || !dados) return; const abertos = new Set([...document.querySelectorAll('#lista details[open]')].map(d => d.dataset.grupo)), primeira = !document.querySelector('#lista details'), ab = (n, p) => abertos.has(n) || (primeira && p); let h = '';
  if (aba === 'mundo') {
    const c = info.catalogo, pega = nomes => nomes.map(k => item('por', k, c[k], `fotos/${k}.webp`, pondo === k)).join('');
    h = `<h2>Região</h2><div class="regioes">${REGIOES.map((n, k) => `<button type="button" data-regiao="${k}" class="${k === regiao ? 'ativo' : ''}">${n}</button>`).join('')}</div><h2>Acrescentar</h2>`
      + grupo('Árvores', Object.entries(info.arvores).map(([k, n]) => item('por', k, n, `fotos/${k}.webp`, pondo === k)).join(''), ab('Árvores', true))
      + grupo('Flores e plantas', pega(['floresClaras', 'floresAmarelas', 'floresRosa', 'floresAzuis', 'cogumelos', 'alface', 'abobora']), ab('Flores e plantas', true))
      + grupo('Casas', pega(['casa', 'casaBaixa', 'casaPedra', 'moinho']), ab('Casas'))
      + grupo('Enfeites', pega(['poste', 'placa', 'cerca', 'banco', 'barril', 'caixotes', 'lenha', 'pedra', 'cristais']), ab('Enfeites'))
      + grupo('Bichos', Object.entries(info.bichos).map(([k, n]) => item('por', k, n, `fotos/${k}.webp`, pondo === k)).join(''), ab('Bichos'))
      + grupo('Pessoas', info.pessoas.filter(n => !['Ele', 'Ela'].includes(n)).map(n => item('gente', n, nomeDe(n), `fotos/p-${n}.webp`, pondo === 'p:' + n)).join(''), ab('Pessoas'));
    const foras = ED.foras?.() || []; if (emCasa.length) h += `<h2>Ficaram em casa</h2><p>Existem nesta região, mas estão escondidas. Clique para trazer de volta.</p><div class="linha">${emCasa.map(p => `<button type="button" data-trazer="${esc(p.id)}">${esc(nomeDe(p.nome))}</button>`).join('')}</div>`;
    if (foras.length) h += `<h2>Você tirou</h2><div class="linha">${foras.map(p => `<button type="button" data-fora="${esc(p.id)}">${esc(nomeDe(p.nome))}</button>`).join('')}</div>`;
    h += `<h2>Recomeçar</h2><button type="button" data-zerar>Voltar esta região ao original</button>`;
  } else if (aba === 'monstros') h = `<h2>Monstros</h2><div class="grade">${dados.monstros.monsters.map(m => item('monstro', m.id, m.name, `/MonCards/Assets/${m.images.jovem}`, m.id === monstro)).join('')}</div>`;
  else h = `<h2>Personagens</h2><div class="grade">${info.pessoas.map(n => item('pessoa', n, nomeDe(n), `fotos/p-${n}.webp`, n === pessoa)).join('')}</div>`;
  const s = $('#lista').scrollTop; $('#lista').innerHTML = h; $('#lista').scrollTop = s;
}

// ---------- fichas ----------
const barra = (campo, nome, v, a, b, passo, un = '') => `<label><span>${nome}<output>${mostra(v, un)}</output></span><input type="range" data-campo="${campo}" data-un="${un}" min="${a}" max="${b}" step="${passo}" value="${v}"></label>`;
const mostra = (v, un) => (un === '%' ? `${Math.round(v * 100)}%` : un === '°' ? `${Math.round(v)}°` : v);
const falasHtml = chave => { const l = dados.jornada.people[chave] || []; return `<h2>O que diz${LUGAR_DA_FALA[chave] ? ` (${LUGAR_DA_FALA[chave]})` : ''}</h2>${l.map((t, i) => `<div class="fala"><textarea maxlength="140" data-fala="${esc(chave)}" data-i="${i}" aria-label="Fala ${i + 1}">${esc(t)}</textarea><button type="button" data-tirarfala="${esc(chave)}" data-i="${i}" aria-label="Tirar esta fala" ${l.length < 2 ? 'disabled' : ''}>✕</button></div>`).join('')}<button type="button" data-maisfala="${esc(chave)}">Nova fala</button>`; };
function ficha() {
  if (!dados) return; const f = $('#ficha'), foco = document.activeElement?.dataset?.campo; let h = '';
  if (aba === 'mundo') {
    const c = escolhido; if (!c) h = '<h1>Nada escolhido</h1><p>Clique em uma casa, árvore, pessoa ou enfeite do mundo.</p><p>As estradas, o rio, o lago, as pontes, as paradas e os portões ficam sempre no lugar, porque o jogo depende deles.</p>';
    else {
      const e = c.estado; h = `<h1>${esc(c.pessoa && c.tipo === 'gente' ? nomeDe(c.pessoa) : c.nome)}</h1>${c.novo ? '<p>Colocado por você.</p>' : ''}${c.aviso ? `<p class="alerta">${esc(c.aviso)}</p>` : ''}`;
      if (e.fora) h += '<p>Você tirou isto do mundo.</p><button type="button" class="forte" data-original>Devolver</button>';
      else {
        h += barra('giro', 'Giro', Math.round(((e.giro * 180 / Math.PI) % 360 + 540) % 360 - 180), -180, 180, 1, '°') + barra('esc', 'Tamanho', e.esc, .5, 2, .05, '%');
        if (c.novo && c.dados.tipo === 'pessoa') h += `<label>Conversa<select data-diz><option value="">Não fala</option>${Object.keys(dados.jornada.people).map(k => `<option value="${esc(k)}" ${k === c.dados.diz ? 'selected' : ''}>${esc(dados.jornada.people[k][0].slice(0, 46))}</option>`).join('')}</select></label>`;
        h += `<div class="linha"><button type="button" data-duplicar>Fazer uma cópia</button>${c.novo && ['casa', 'casaBaixa', 'casaPedra', 'pedra', 'cristais', 'cogumelos'].includes(c.dados.tipo) ? '<button type="button" data-outra>Outra versão</button>' : ''}${c.pessoa && c.tipo === 'gente' && info.pessoas.includes(c.pessoa) ? '<button type="button" data-editar>Editar roupa e falas</button>' : ''}</div><div class="linha">${!c.novo && !c.original ? '<button type="button" data-original>Voltar ao lugar original</button>' : ''}<button type="button" class="apagar" data-apagar>${c.novo ? 'Apagar' : c.voltou ? 'Mandar para casa' : 'Tirar do mundo'}</button></div>`;
      }
    }
  } else if (aba === 'monstros') {
    const m = dados.monstros.monsters.find(q => q.id === monstro), s = info.emSculturas[m.id], a = dados.ajustes.monstros?.[s] || {};
    h = `<h1>${esc(m.name)}</h1><p>${esc(m.element)} · ${esc(m.role)} · ${esc(m.cardRarity)}</p>` + (s ? `<div class="linha">${[['parado', 'Parado'], ['andar', 'Andar'], ['atacar', 'Atacar'], ['poder', 'Poder'], ['vencer', 'Vencer'], ['cair', 'Cair']].map(([k, n]) => `<button type="button" data-acao="${k}">${n}</button>`).join('')}</div>${barra('tam', 'Tamanho em 3D', a.tam || 1, .6, 1.5, .05, '%')}${coresHtml(a.cores)}<p>As cores valem para o monstro em 3D. A arte das cartas é uma pintura e não muda aqui.</p>` : `<img class="foto" src="/MonCards/Assets/${esc(m.images.jovem)}" alt=""><p>Ainda não tem escultura em 3D. No mundo, aparece com esta arte.</p>`)
      + `<h2>Nome e textos das cartas</h2><label>Nome<input type="text" maxlength="20" data-campo="nome" value="${esc(m.name)}"></label><div class="cartas">${m.variants.map((v, i) => `<div><img src="/MonCards/Assets/${esc(v.card.jovem)}" alt=""><textarea maxlength="200" data-desc="${i}" aria-label="Texto da carta ${i + 1}">${esc(v.description)}</textarea></div>`).join('')}</div>`
      + `<h2>Na luta desenhada</h2>${barra('batalha', 'Tamanho', m.battleScale || 1, .5, 1.6, .05, '%')}<label>A arte olha para<select data-campo="lado"><option value="left" ${m.facing === 'left' ? 'selected' : ''}>a esquerda</option><option value="right" ${m.facing === 'right' ? 'selected' : ''}>a direita</option></select></label>`
      + `<h2>Força</h2><p>Muda as lutas de verdade, para todos os jogadores. Repetições de lutas antigas podem deixar de abrir.</p><div class="numeros">${[['hp', 'Vida', 20, 400], ['attack', 'Ataque', 1, 100], ['defense', 'Defesa', 0, 100], ['speed', 'Velocidade', 1, 100]].map(([k, n, a1, b1]) => `<label>${n}<input type="number" data-forca="${k}" min="${a1}" max="${b1}" value="${m.base[k]}"></label>`).join('')}</div>`;
  } else {
    const a = dados.ajustes.pessoas?.[pessoa] || {}; h = `<h1>${esc(nomeDe(pessoa))}</h1><div class="linha">${[['parado', 'Parado'], ['andar', 'Andar'], ['correr', 'Correr'], ['trabalhar', 'No ofício'], ['acenar', 'Acenar'], ['falar', 'Falar'], ['comemorar', 'Comemorar']].map(([k, n]) => `<button type="button" data-acao="${k}">${n}</button>`).join('')}</div>${barra('tam', 'Tamanho', a.tam || 1, .7, 1.3, .05, '%')}${coresHtml(a.cores)}<p>Vale para esta pessoa em todos os lugares do mundo. O retrato desenhado das conversas não muda.</p>${[...papeis[pessoa] || []].filter(k => dados.jornada.people[k]).map(falasHtml).join('')}`;
  }
  const s = f.scrollTop; f.innerHTML = h; f.scrollTop = s; if (foco) f.querySelector(`[data-campo="${foco}"]`)?.focus({ preventScroll: true });
}
const coresHtml = (cores = []) => `<h2>Cores</h2>${cores.length ? '' : '<p>Clique em uma parte do corpo ou da roupa para trocar a cor dela.</p>'}${cores.map((c, i) => `<div class="cor ${i === corNova ? 'nova' : ''}"><i style="background:${esc(c.de)}" title="Cor original"></i><span>→</span><input type="color" data-cor="${i}" value="${esc(c.para)}" aria-label="Cor nova"><input type="range" data-faixa="${i}" min="0.4" max="2.6" step="0.1" value="${c.faixa || 1}" aria-label="Quanto as cores parecidas também mudam" title="Quanto as cores parecidas também mudam"><button type="button" data-tircor="${i}" aria-label="Tirar esta troca">✕</button></div>`).join('')}${cores.length ? '<p>A barra diz quanto as cores parecidas também mudam.</p>' : ''}`;

// ---------- modelo (monstro ou pessoa) ----------
const alvo = () => (aba === 'monstros' ? ['monstros', info.emSculturas[monstro]] : ['pessoas', pessoa]);
function ajuste() { const [t, n] = alvo(); const g = dados.ajustes[t] ||= {}; return g[n] ||= {}; }
function limpar() { const [t, n] = alvo(), a = dados.ajustes[t]?.[n]; if (!a) return; if (!a.cores?.length) delete a.cores; if (!a.tam || a.tam === 1) delete a.tam; if (!Object.keys(a).length) delete dados.ajustes[t][n]; }
function abrirModelo() { const [t, n] = alvo(); if (!n) { ED.tirarModelo(); ED.estudio.nome = null; ED.abrirModelo('monstros', 'nenhum').catch(() => { }); return; } $('#aviso').hidden = false; $('#aviso').textContent = 'Abrindo…'; ED.abrirModelo(t, n); }
const dist = (a, b) => Math.hypot(...[1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)));
function novaCor(h) {
  if (aba === 'mundo') return; const a = ajuste(); a.cores ||= []; let i = a.cores.findIndex(c => dist(c.de, h) < 46); if (i < 0) { if (a.cores.length >= 8) { dizer('No máximo 8 trocas de cor por vez.'); return; } antes(); a.cores.push({ de: h, para: h, faixa: 1 }); i = a.cores.length - 1; } corNova = i; ficha(); mudou(); $(`[data-cor="${i}"]`)?.scrollIntoView({ block: 'nearest' }); dizer('Agora escolha a cor nova na ficha, à direita.');
}

// ---------- cliques e campos ----------
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || !ED || b.closest('dialog')) return; const d = b.dataset, tem = k => k in d;
  if (d.aba) return trocarAba(d.aba); if (b.id === 'desfazer') return voltarNoTempo(passado, futuro); if (b.id === 'refazer') return voltarNoTempo(futuro, passado); if (b.id === 'salvar') return salvar();
  if (b.id === 'ver') { if (textoDe() !== salvo && !await salvar()) return; window.open('/MonCards2/index.html', 'moncards-jogo'); return; }
  if (carregando && aba === 'mundo') return;
  if (d.regiao) { escolhido = null; regiao = +d.regiao; lista(); return ED.abrir(regiao); }
  if (d.por || d.gente) { const k = d.por || 'p:' + d.gente; pondo = pondo === k ? '' : k; ED.por(pondo ? d.por ? { tipo: d.por } : { tipo: 'pessoa', nome: d.gente, diz: [...papeis[d.gente] || []][0] } : null); lista(); return dicaDaAba(); }
  if (d.trazer) return ED.trazer(d.trazer); if (d.fora) return ED.escolherId(d.fora);
  if (tem('zerar')) { if (!await perguntar(`Voltar a região ${REGIOES[regiao]} inteira ao original? Dá para desfazer enquanto o editor estiver aberto.`, 'Voltar ao original')) return; antes(); delete dados.ajustes.jornada[regiao]; mudou(); await ED.sincronizar(dados.ajustes); return lista(); }
  if (tem('original')) { ED.original(); return lista(); } if (tem('apagar')) { ED.apagar(); return lista(); } if (tem('duplicar')) return ED.duplicar(); if (tem('outra')) return ED.ajustar({ s: 1 + Math.floor(Math.random() * 1e6) });
  if (tem('editar')) { pessoa = escolhido.pessoa; corNova = -1; return trocarAba('pessoas'); }
  if (d.monstro) { monstro = d.monstro; corNova = -1; lista(); ficha(); $('#ficha').scrollTop = 0; return abrirModelo(); } if (d.pessoa) { pessoa = d.pessoa; corNova = -1; lista(); ficha(); $('#ficha').scrollTop = 0; return abrirModelo(); }
  if (d.acao) return ED.acao(d.acao);
  if (d.tircor) { antes(); ajuste().cores.splice(+d.tircor, 1); limpar(); corNova = -1; ficha(); mudou(); return abrirModelo(); }
  if (d.maisfala) { antes(); dados.jornada.people[d.maisfala].push('Olá!'); ficha(); return mudou(); } if (d.tirarfala) { antes(); dados.jornada.people[d.tirarfala].splice(+d.i, 1); ficha(); return mudou(); }
});
let mexendo = false; const comecaMexer = () => { if (!mexendo) { mexendo = true; antes(); } };
document.addEventListener('input', e => {
  const q = e.target, d = q.dataset; if (!ED) return; if (q.type === 'range') { const o = q.closest('label')?.querySelector('output'); if (o) o.textContent = mostra(+q.value, d.un); }
  const m = dados.monstros.monsters.find(x => x.id === monstro);
  if (aba === 'mundo' && (d.campo === 'giro' || d.campo === 'esc')) { comecaMexer(); ED.mudar(d.campo === 'giro' ? { giro: q.value * Math.PI / 180 } : { esc: +q.value }, false); return; }
  if (d.cor !== undefined || d.faixa !== undefined) { comecaMexer(); const c = ajuste().cores[+(d.cor ?? d.faixa)]; if (d.cor !== undefined) c.para = q.value; else c.faixa = +q.value; clearTimeout(novaCor.vez); novaCor.vez = setTimeout(() => ED.pintarAgora(ajuste().cores || []), 60); mudou(); return; }
  if (d.fala) { comecaMexer(); dados.jornada.people[d.fala][+d.i] = q.value; mudou(); return; } if (d.desc) { comecaMexer(); m.variants[+d.desc].description = q.value; mudou(); return; }
  if (d.campo === 'nome') { comecaMexer(); m.name = q.value; mudou(); } if (d.campo === 'batalha') { comecaMexer(); if (+q.value === 1) delete m.battleScale; else m.battleScale = +q.value; mudou(); } if (d.campo === 'tam') { comecaMexer(); ajuste().tam = +q.value; mudou(); }
});
document.addEventListener('change', e => {
  const q = e.target, d = q.dataset; if (!ED) return; const m = dados.monstros.monsters.find(x => x.id === monstro);
  if (aba === 'mundo' && (d.campo === 'giro' || d.campo === 'esc')) { ED.mudar(d.campo === 'giro' ? { giro: q.value * Math.PI / 180 } : { esc: +q.value }, true); mexendo = false; return; }
  if ('diz' in d) { ED.ajustar({ diz: q.value || undefined }); mexendo = false; return; } if (d.campo === 'lado') { antes(); m.facing = q.value; } if (d.forca) { const v = Math.round(+q.value); if (!Number.isFinite(v) || v < +q.min || v > +q.max) { dizer(`Use um número de ${q.min} a ${q.max}.`); q.value = m.base[d.forca]; mexendo = false; return; } if (v !== m.base[d.forca]) { antes(); m.base[d.forca] = v; } }
  if (d.campo === 'tam' || d.cor !== undefined || d.faixa !== undefined) { limpar(); abrirModelo(); } if (d.campo === 'nome') { m.name = q.value.trim(); lista(); ficha(); } mexendo = false; mudou();
});
function tecla(e) {
  if (!ED) return; const k = e.key.toLowerCase(); if (e.ctrlKey && k === 's') { e.preventDefault(); salvar(); return; } if (e.ctrlKey && k === 'z' && !e.shiftKey) { e.preventDefault(); voltarNoTempo(passado, futuro); return; } if (e.ctrlKey && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); voltarNoTempo(futuro, passado); return; } if (e.ctrlKey || aba !== 'mundo' || carregando) return;
  if (k === 'escape') { if (pondo) { pondo = ''; ED.por(null); lista(); dicaDaAba(); } else ED.nao(); return; } if (k === 'delete' || k === 'backspace') { if (escolhido && !escolhido.estado.fora) { e.preventDefault(); ED.apagar(); lista(); } return; }
  if ((k === 'q' || k === 'e') && escolhido) { antes(); ED.mudar({ giro: escolhido.estado.giro + (k === 'q' ? 1 : -1) * Math.PI / 12 }, true); return; } const anda = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k]; if (anda) { e.preventDefault(); if (escolhido) { antes(); ED.mudar({ x: escolhido.estado.x + anda[0] * .25, z: escolhido.estado.z + anda[1] * .25 }, true); } else { ED.vista.x += anda[0] * 2; ED.vista.z += anda[1] * 2; } }
}
document.addEventListener('keydown', e => { if (e.target.matches('input, textarea, select') && !(e.ctrlKey && e.key.toLowerCase() === 's')) return; tecla(e); });
async function voltarNoTempo(de, para) {
  if (!de.length || (carregando && aba === 'mundo')) return; const alvoAntes = JSON.stringify(dados.ajustes.monstros) + JSON.stringify(dados.ajustes.pessoas); para.push(textoDe()); const novo = JSON.parse(de.pop()); for (const k of Object.keys(novo)) dados[k] = novo[k];
  mudou(); mexendo = false; await ED.sincronizar(dados.ajustes); lista(); ficha(); if (aba !== 'mundo' && alvoAntes !== JSON.stringify(dados.ajustes.monstros) + JSON.stringify(dados.ajustes.pessoas)) abrirModelo();
}
async function salvar() {
  const antigo = JSON.parse(salvo), novo = enxuto(), manda = {}; for (const k of Object.keys(antigo)) if (JSON.stringify(novo[k]) !== JSON.stringify(antigo[k])) manda[k] = novo[k]; if (!Object.keys(manda).length) return true; const foto = textoDe(); $('#estado').textContent = 'Salvando…';
  try { const r = await (await fetch('/editor/salvar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(manda) })).json(); if (!r.ok) throw new Error(r.error); salvo = foto; mudou(); dizer(manda.monstros || manda.jornada ? 'Salvo. Textos novos ainda precisam da versão em inglês antes de publicar.' : 'Salvo neste computador. Para os jogadores verem, é preciso publicar.', 8000); return true; } catch (erro) { mudou(); dizer(erro.message === 'Failed to fetch' ? 'O editor foi fechado na outra janela. Abra de novo e salve: suas mudanças continuam aqui.' : erro.message, 0); return false; }
}
addEventListener('beforeunload', e => { if (dados && textoDe() !== salvo) e.preventDefault(); });
carregar().catch(erro => { console.error(erro); $('#aviso').hidden = false; $('#aviso').textContent = 'Não consegui abrir os dados do jogo. Feche e abra o editor de novo.'; });
