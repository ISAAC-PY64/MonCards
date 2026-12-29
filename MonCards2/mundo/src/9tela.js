/* ===== 10. TELA E CONVERSA COM O JOGO =====
   Esta página roda dentro do jogo (js/jornada.js). Ela só mostra o mundo e avisa o que a pessoa fez; não guarda progresso nem decide nada. */
const FORA = (() => { try { return window.parent !== window && window.parent.MC2Mundo || {}; } catch { return {}; } })(), avisar = (nome, ...dados) => { try { FORA[nome]?.(...dados); } catch (erro) { console.error(erro); } };
const telaEl = document.getElementById('tela'), veuEl = document.getElementById('veu');
if (LISO) telaEl.style.imageRendering = 'auto';
const Rz = new THREE.WebGLRenderer({ canvas: telaEl, antialias: LISO, powerPreference: 'high-performance' });
Rz.shadowMap.enabled = true; Rz.shadowMap.type = LEVE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; Rz.shadowMap.autoUpdate = !LEVE;
let escala = 1, poupando = false;
function tamanho() { const w = innerWidth, h = innerHeight; if (!w || !h) return; Rz.setPixelRatio(LADO * escala / Math.min(w, h)); Rz.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); for (const id in nomes) nomes[id].larg = 0; primeira = true; if (luta) luta.podar(); }
addEventListener('resize', tamanho);
/* cortina: usada para trocar de região e em caminhos muito longos */
const espera = ms => new Promise(r => setTimeout(r, ms));
let fila = Promise.resolve();
function cortina(id, f) {
  ocupado = true; calar(); veuEl.textContent = jogo.nomes[id] || ''; veuEl.classList.remove('pronto');
  return fila = fila.then(async () => { if (regiaoPronta >= 0) await espera(300); await f(); await nascerPerto(); passo(.016); await Promise.race([Rz.compileAsync(cena, camera), espera(4000)]); desenhar(); veuEl.classList.add('pronto'); }).catch(erro => { console.error(erro); avisar('falhou'); }).then(() => { ocupado = false; });
}
function ir(id, direto = false) { /* direto: atalho da versão de teste */
  if (ocupado || !E(id)) return false; const chegou = () => { jogo.atual = id; avisar('chegou', id); };
  if (id === jogo.atual && !estado.rota.length) { chegou(); return true; }
  const k = regiaoDe(id), pl = k === regiaoPronta && planejar(id); estado.destino = id; pressa = 1;
  if (direto || !pl || matchMedia('(prefers-reduced-motion: reduce)').matches || Math.abs(parada(id) - estado.u) > 190) { estado.rota = []; estado.aoChegar = null; cortina(id, async () => { await montarRegiao(k); jogo.atual = id; chegarDireto(id); }).then(() => chegou()); return true; }
  estado.rota = pl; estado.aoChegar = chegou; return true;
}
function festejar() { heroi.userData.festa = 1; const p = heroi.position.clone(); p.y += 2.6; jorro(p, 40, ['#ffd86a', '#ffffff', '#6fd8ff', '#ff8fb8'], 5, { g: -5, tam: .11, vida: 1.3 }); setTimeout(() => { heroi.userData.festa = 0; }, 1700); }
/* --- laço: 30 quadros por segundo parado, 60 andando --- */
let ligado = false, ant = 0, soma = 0, qt = 0, impar = false, festa = false;
/* sem a sombra de verdade, uma mancha no chão: ninguém fica flutuando */
function semSombra() { for (const g of [heroi, companheiro?.g, ...gente.map(m => m.g), ...(luta ? luta.vis.flat().map(v => v.m.g) : [])]) manchaEm(g); }
function desenhar() { if (poupando && (quadro & 31) === 0) semSombra(); if (LEVE && !poupando && (impar = !impar)) Rz.shadowMap.needsUpdate = true; Rz.render(cena, camera); }
function laco(ms) {
  if (!ligado) return; requestAnimationFrame(laco); if (document.hidden || regiaoPronta < 0 || ocupado) { ant = ms; return; }
  const passou = ms - ant, minimo = luta || estado.rota.length || estado.v ? 15 : 31; if (passou < minimo) return; ant = ms; if (festa) { festa = false; festejar(); }
  if (luta) passoLuta(Math.min(.1, passou / 1000)); else passo(Math.min(.05, passou / 1000)); desenhar();
  if (minimo === 15 && passou < 400) { soma += Math.min(passou, 60); /* uma engasgada ao carregar não conta como lentidão */ if (++qt >= 45) { const m = soma / qt; soma = qt = 0; if (m > LENTO) aliviar(); } }
}
/* aparelho com dificuldade: primeiro menos pixels, depois sem sombras e contornos de longe; no modo completo, pede ao jogo o modo leve */
function aliviar() {
  if (escala > MINIMO + .03) { escala = Math.max(MINIMO, escala - .14); tamanho(); return; } if (!LEVE) { if (luta) pesou = true; else avisar('pesado'); return; } if (poupando) return;
  poupando = true; Rz.shadowMap.enabled = false; sol.castShadow = false; cena.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); semSombra();
}
const mundoApi = {
  ...lutaApi,
  /* tudo o que o jogo sabe: { atual, feitas, abertas, tipos, nomes, falas, guardas, companheiro }. Pode ser chamado sempre que algo mudar */
  async definir(o) {
    if (luta) return;
    const antes = jogo.feitas; for (const k of ['tipos', 'nomes', 'falas', 'guardas', 'companheiro']) if (o[k] !== undefined) jogo[k] = o[k]; jogo.feitas = new Set(o.feitas); jogo.abertas = new Set(o.abertas); trocarHeroi(o.heroi); trazerCompanheiro(jogo.companheiro);
    if (o.atual !== undefined && (regiaoPronta < 0 || o.atual !== jogo.atual) && !estado.rota.length) { const id = jogo.atual = o.atual; await cortina(id, async () => { await montarRegiao(regiaoDe(id)); chegarDireto(id); }); }
    else if (regiaoPronta >= 0 && jogo.feitas.size > antes.size && jogo.feitas.has(jogo.atual) && !antes.has(jogo.atual)) festa = true;
    for (const id in marcos) trazerGuarda(marcos[id]);
  },
  /* o mundo já aparece? · o que se vê agora, para a passagem de um mundo ao outro */
  aberto: () => veuEl.classList.contains('pronto'), foto() { if (luta || ocupado || regiaoPronta < 0) return null; desenhar(); return telaEl; },
  ir, andando: () => estado.rota.length > 0 || ocupado, atual: () => jogo.atual, correr() { if (estado.rota.length) pressa = 2.4; },
  espaco(cima, baixo, lado = 0) { Object.assign(espaco, { cima, baixo, lado }); veuEl.style.padding = `${cima}px 24px ${baixo}px ${24 + lado}px`; },
  ligar() { if (ligado) return; ligado = true; ant = 0; soma = qt = 0; if (innerWidth && (Rz.domElement.width < 2 || Math.abs(camera.aspect - innerWidth / innerHeight) > .001)) tamanho(); requestAnimationFrame(laco); }, desligar() { ligado = false; },
  tocar(x, y) { const a = alvoDoToque(x, y); if (a?.pessoa) falar(a.pessoa); else if (a) avisar('tocou', a); else mundoApi.correr(); return a; },
  /* para testes: põe o herói num ponto e conta o que foi desenhado */
  medir: () => ({ ...Rz.info.render, geometrias: Rz.info.memory.geometries, texturas: Rz.info.memory.textures, escala, poupando, leve: LEVE, regiao: regiaoPronta })
};
telaEl.addEventListener('click', e => mundoApi.tocar(e.clientX, e.clientY));
telaEl.addEventListener('webglcontextlost', e => { e.preventDefault(); ligado = false; avisar('perdido'); });
tamanho(); window.MUNDO_ABERTO = true; avisar('pronto', mundoApi);
