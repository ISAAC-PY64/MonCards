/* A tela do duelo: as regras antes de começar, a espera pelo amigo, a luta, a pausa e o fim. Fala com js/duelo.js:
   parent.MC2Duelo.pronto(api, janela), enviar(janela, recado), acabou(janela, venceu), saiu(janela), falhou(janela).
   Recados ao vivo: { o } sinal de vida a cada segundo, { f } foto da luta, { c } ordem, { x } saiu, { r } revanche. */
{
  const VERSAO = 1, SILENCIO = 4000, DESISTE = 25000, CHEGAR = 120000, $ = (s, p = document) => p.querySelector(s), hud = $('#luta'), carregando = $('#carregando'), mae = parent.MC2Duelo;
  const ICONE = { Fogo: 'fire', 'Água': 'water', Natureza: 'nature', 'Elétrico': 'electric', Terra: 'earth', Gelo: 'ice', Normal: 'normal' };
  let o = null, jogo = null, montada = false, rodada = 0, pronto = false, deles = { pronto: false, visto: 0, fora: false, rodada: 0 }, fim = false, espera = null, aberto = 0, ultima = 0, ocupado = false, contada = 0;
  const limpo = t => { const e = document.createElement('i'); e.textContent = t; return e.innerHTML; }, nome = () => `<b translate="no">${limpo(o.nomes[1])}</b>`, manda = r => o.vivo && mae.enviar(window, r);
  const janela = (html, classe = '') => { $('.janela', hud)?.remove(); const j = BT.el(`<div class="janela ${classe}" role="dialog" aria-modal="true"><div>${html}</div></div>`, hud); $('.ouro', j)?.focus({ preventScroll: true }); return j; };
  const sair = () => { fim = true; manda({ x: 1 }); BT.ligar(false); mae.saiu(window); };

  /* as regras do modo e o que cada monstro da pessoa faz */
  const regras = () => { const m = BT.modos[o.modo]; return `<h2>${m.nome}</h2><p>${m.frase}</p><ol>${m.como.map(t => `<li>${t}</li>`).join('')}</ol><h3>Sua equipe</h3>${o.times[0].map(d => `<section class="ficha">${BT.rosto(d)}<div><h4>${d.name} <img src="../art/icones/${ICONE[d.element]}.webp" alt="${d.element}"></h4><p><b>${d.ability.name}</b> <small>poder</small></p><ul>${BT.textoPoder(d.ability.type).map(t => `<li>${t}</li>`).join('')}</ul><p><b>${BT.GOLPES[d.id].nome}</b> <small>golpe especial</small></p><ul>${BT.textoGolpe(d.id).map(t => `<li>${t}</li>`).join('')}</ul><p class="tipo">${BT.PAPEIS[d.role]}</p></div></section>`).join('')}<p class="nota">No duelo, cada espécie tem status próprios. Nível e cartas não contam.</p>${matchMedia('(pointer: fine)').matches ? '<p class="nota">No teclado: 1, 2 e 3 soltam os poderes; Q, W e E, os golpes especiais.</p>' : ''}`; };
  function antes() {
    const j = janela(`${regras()}<footer><button type="button" class="ouro">Estou pronto</button><button type="button" class="azul">Sair</button></footer>`, 'regras');
    $('.ouro', j).onclick = () => { pronto = true; if (!o.vivo) return lutar(); manda(sinal()); const b = $('.ouro', j); b.disabled = true; b.innerHTML = `Esperando ${nome()}…`; tenta(); }; $('.azul', j).onclick = sair;
  }
  const sinal = () => ({ o: 1, v: VERSAO, p: pronto, h: document.hidden, n: rodada });
  /* quem convidou começa quando os dois estão prontos; o convidado começa com a primeira foto */
  const tenta = () => { if (o.vivo && !o.convidado && pronto && deles.pronto && !jogo && !ocupado) lutar(); };

  function acaba() { BT.furia = 1; BT.fila = null; BT.ligar(false); jogo?.sair?.(); for (const q of jogo?.todos || []) cena.remove(q.g); jogo = BT.modo = null; BT.limparCena(); hud.innerHTML = ''; espera = null; }
  async function lutar() {
    if (ocupado || fim) return; ocupado = true; acaba(); const n = ++rodada; carregando.hidden = false; carregando.textContent = 'Chamando os monstros…'; pronto = false; deles.pronto = false;
    try {
      const times = await Promise.all(o.times.map((t, l) => Promise.all(t.map((d, i) => BT.criarLutador(d, l, i))))); if (fim) return;
      hud.className = `m-${o.modo}`; if (o.vivo && !o.convidado) BT.fila = []; jogo = BT.modo = BT.modos[o.modo].criar(times[0], times[1], { vivo: o.vivo, nomes: o.nomes, enviar: manda }, hud); jogo.rodada = n; BT.el(`<button type="button" class="pausa" aria-label="${o.vivo ? 'Sair da luta' : 'Pausar'}">${o.vivo ? '×' : '<i></i><i></i>'}</button>`, hud).onclick = pausar;
      jogo.mede(); BT.Cam.corta(); BT.passo(.001); jogo.mede(); BT.Cam.corta(); BT.passo(.001); BT.desenhar(); carregando.hidden = true; ultima = 0; BT.ligar(true);
    } catch (e) { console.error(e); erro(); } ocupado = false;
  }
  function erro() { fim = true; manda({ x: 1 }); BT.ligar(false); carregando.hidden = true; const j = janela('<h2>A luta parou</h2><p>Aconteceu um erro ao mostrar a luta. Ela não conta no placar.</p><button type="button" class="ouro">Voltar</button>'); $('.ouro', j).onclick = () => mae.saiu(window); }
  function pausar() {
    if (!jogo || jogo.fim || fim || $('.janela', hud)) return; if (!o.vivo) BT.ligar(false);
    const j = janela(o.vivo ? '<h2>Sair da luta?</h2><p>A luta continua enquanto você decide. Se sair, ela não conta no placar.</p><button type="button" class="ouro">Continuar lutando</button><button type="button" class="azul">Sair</button>' : `${regras()}<footer><button type="button" class="ouro">Continuar</button><button type="button" class="azul">Sair da luta</button></footer>`, o.vivo ? '' : 'regras');
    $('.ouro', j).onclick = () => { j.remove(); if (!o.vivo) BT.ligar(true); }; $('.azul', j).onclick = sair;
  }
  function resultado() {
    const g = jogo.fim === 'vitoria', maior = Math.max(1, ...jogo.todos.map(q => q.fez)), lista = l => l.map(q => `<li>${BT.rosto(q.dado)}<span><i style="transform:scaleX(${q.fez / maior})"></i></span><b>${Math.round(q.fez)}</b></li>`).join(''); Som.play(g ? 'win' : 'loss');
    if (o.vivo && contada < jogo.rodada) { contada = jogo.rodada; mae.acabou(window, { venceu: g, rodada: jogo.rodada }); }
    const j = janela(`<h2>${g ? 'Vitória' : 'Derrota'}</h2><div class="danos"><section><h3>Você</h3><ul>${lista(jogo.A)}</ul></section><section><h3 translate="no">${limpo(o.nomes[1])}</h3><ul>${lista(jogo.B)}</ul></section></div><p class="nota">Dano causado por cada um</p><p class="recado" role="status"></p><button type="button" class="ouro">Revanche</button><button type="button" class="azul">Voltar</button>`, `fim ${g ? 'venceu' : ''}`);
    $('.ouro', j).onclick = () => { if (!o.vivo) return lutar(); pronto = true; manda(sinal()); const b = $('.ouro', j); b.disabled = true; b.innerHTML = `Esperando ${nome()}…`; if (!o.convidado && deles.pronto) lutar(); }; $('.azul', j).onclick = sair;
  }
  function foi(texto) { if (fim) return; fim = true; BT.ligar(false); carregando.hidden = true; const j = janela(`<h2>A luta acabou</h2><p>${texto}</p><button type="button" class="ouro">Voltar</button>`); $('.ouro', j).onclick = () => { manda({ x: 1 }); mae.saiu(window); }; }

  /* o outro aparelho sumiu: a luta espera um pouco, e a tela diz por quê */
  function vigia() {
    if (!o || fim) return; if (BT.erro) { BT.erro = null; return erro(); }
    if (jogo?.fim && !jogo.mostrou) { jogo.mostrou = true; const este = jogo; setTimeout(() => { if (jogo === este && !fim) resultado(); }, 1700); }
    if (!o.vivo) return; const agora = performance.now(), calado = agora - (deles.visto || aberto); if (!deles.visto) { if (calado > CHEGAR) foi(`${nome()} não conseguiu entrar.`); return; }
    if (calado > DESISTE) return foi(`${nome()} saiu da luta. Ela não conta no placar.`); const some = calado > SILENCIO || deles.fora, lutando = jogo && !jogo.fim;
    if (some && !espera && lutando) { espera = BT.el(`<div class="espera" role="status"><p>Esperando ${nome()} voltar…</p></div>`, hud); if (!o.convidado) BT.ligar(false); } else if (!some && espera) { espera.remove(); espera = null; if (!o.convidado) BT.ligar(true); }
    const r = $('.recado', hud); if (r && deles.pronto && !pronto && !r.textContent) r.innerHTML = `${nome()} quer revanche!`;
  }
  setInterval(vigia, 250); setInterval(() => o?.vivo && !fim && manda(sinal()), 1000);
  setInterval(() => { if (!jogo || !o.vivo || o.convidado || fim || espera || document.hidden) return; if (jogo.fim && (ultima += 1) > 25) return; manda({ f: jogo.foto(), n: rodada }); }, 100);
  document.addEventListener('visibilitychange', () => { if (!o) return; if (o.vivo) manda(sinal()); else if (document.hidden) pausar(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && o) pausar(); });
  BT.caiu = () => { if (o) erro(); else mae.falhou(window); };

  const api = {
    async abrir(dado) {
      o = dado; Object.assign(VANT, dado.elementos); BT.convidado = !!(dado.vivo && dado.convidado); BT.aoVivo = !!dado.vivo; aberto = performance.now(); carregando.hidden = true; antes();
    },
    recebe(r) {
      if (!o || fim || !r || typeof r !== 'object') return; deles.visto = performance.now(); if (r.x) return jogo?.fim ? foi(`${nome()} saiu.`) : foi(`${nome()} saiu da luta. Ela não conta no placar.`);
      if (r.o) { if (r.v !== VERSAO) return foi('Um de vocês está com uma versão antiga do jogo. Fechem e abram o MonCards de novo.'); deles.fora = !!r.h; if (r.n >= rodada || !r.p) deles.pronto = !!r.p; if (!jogo) tenta(); else if (jogo.fim && pronto && deles.pronto && !o.convidado) lutar(); }
      else if (r.c && jogo && !o.convidado) jogo.executa(1, r.c); else if (r.f && o.convidado) { if (r.n > rodada && !ocupado) { rodada = r.n - 1; lutar(); } if (jogo && jogo.rodada === r.n) jogo.recebe(r.f); }
    },
    teste: () => ({ jogo, pronto, rodada, deles })
  };
  (async () => { try { await BT.montar(); montada = true; window.DUELO_ABERTO = true; mae.pronto(api, window); } catch (e) { console.error(e); mae.falhou(window); } })();
}
