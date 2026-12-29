/* ===== 0. DADOS DA JORNADA =====
   Aqui só fica o lugar de cada parada no cenário. O que se vence nela, os adversários e a ordem vêm de data/region-1.json,
   os nomes e as falas de data/jornada.json, e o progresso vem do jogo (js/jornada.js), sempre conferido pelo servidor.
   u = distância na estrada, r = caminho (sem r, o principal) */
const ETAPAS = [
  { id: 0, u: 16 }, { id: 1, u: 47 }, { id: 2, u: 106 }, { id: 3, u: 194 }, { id: 4, u: 236 }, { id: 5, u: 263 }, { id: 6, u: 330 }, { id: 7, u: 429 },
  { id: 8, u: 592 }, { id: 9, u: 676 },
  { id: 10, u: 706 }, { id: 11, u: 783, r: 'at1' }, { id: 12, u: 758, r: 'lg1' }, { id: 13, u: 783, r: 'lg1' }, { id: 14, u: 808, r: 'lg1' }, { id: 15, u: 864 }, { id: 16, u: 894 }, { id: 17, u: 924 },
  { id: 18, u: 966, r: 'dv1' }, { id: 19, u: 990, r: 'dv1' }, { id: 20, u: 975 }, { id: 21, u: 1010 },
  { id: 22, u: 1040 }, { id: 23, u: 1080 }, { id: 24, u: 1166, r: 'at2' }, { id: 25, u: 1138, r: 'lg2' }, { id: 26, u: 1165, r: 'lg2' }, { id: 27, u: 1192, r: 'lg2' }, { id: 28, u: 1284, r: 'dv2' }, { id: 29, u: 1296 },
  { id: 30, u: 1346, r: 'dv3' }, { id: 31, u: 1370, r: 'dv3' }, { id: 32, u: 1356 }, { id: 33, u: 1440 }
];
/* Só a região onde o herói está fica montada */
const REGIOES = [{ de: -90, ate: 540, ids: [0, 7] }, { de: 460, ate: 770, ids: [8, 9] }, { de: 650, ate: 1070, ids: [10, 21] }, { de: 985, ate: 1580, ids: [22, 33] }];
const CAMPINA = 0, CIDADE = 1, BOSQUE = 2, MONTANHA = 3;
const regiaoDe = id => REGIOES.findIndex(R => id >= R.ids[0] && id <= R.ids[1]);
let RG = REGIOES[0];
/* O que o jogo manda: quais paradas estão feitas ou abertas, nomes, falas e quem aparece */
const jogo = { atual: 0, feitas: new Set(), abertas: new Set(), tipos: {}, nomes: {}, guardas: {}, companheiro: null, falas: {} };
const E = id => ETAPAS[id], feita = id => jogo.feitas.has(id), aberta = id => jogo.abertas.has(id), tipoDe = id => jogo.tipos[id], temLuta = id => ['training', 'fight', 'boss', 'tournament'].includes(tipoDe(id));
/* Montar uma região é pesado: o trabalho é partido em pedaços, para a tela do jogo não travar */
let folgaEm = 0;
/* por mensagem, e não por setTimeout, que o navegador atrasa em 4 ms a cada vez */
const folgaFila = [], folgaCanal = new MessageChannel(); folgaCanal.port1.onmessage = () => { folgaEm = performance.now(); folgaFila.shift()?.(); };
const folga = () => (performance.now() - folgaEm < 14 ? null : new Promise(r => { folgaFila.push(r); folgaCanal.port2.postMessage(0); }));
/* a cortina, na cor do tema da pessoa */
{ const cor = { escuro: ['#041a35', '#eef5ff'], cinza: ['#1b1d1f', '#f1f2f2'] }[new URLSearchParams(location.search).get('t')], v = document.getElementById('veu'); if (cor && v) { [v.style.background, v.style.color] = cor; document.documentElement.style.background = document.body.style.background = cor[0]; } }
/* ao passar de um mundo para o outro (?s=1), quem cobre a tela é o jogo (crossTo em js/santuario.js): a cortina daqui some de uma vez */
if (new URLSearchParams(location.search).has('s')) { const v = document.getElementById('veu'); v.style.transition = 'none'; new MutationObserver((_, o) => { if (v.classList.contains('pronto')) { o.disconnect(); setTimeout(() => { v.style.transition = ''; }, 60); } }).observe(v, { attributes: true, attributeFilter: ['class'] }); }
