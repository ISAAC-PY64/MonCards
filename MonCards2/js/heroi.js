'use strict';

// "Quem é você?": quem aparece no mundo como a pessoa, Ele ou Ela. É só aparência e pode ser trocada na Conta.
// A escolha em 3D é uma página própria (mundo/escolha.html), por cima de tudo. Sem o 3D, uma janela com os dois retratos.

const HEROES = { Ele: 'Homem', Ela: 'Mulher' };
const Hero = { box: null, timer: 0, asked: false };
const heroPic = name => `../MonCards2/art/pessoas/${name}.webp`;

const heroSheet = () => `${App.state.hero ? closeButton : ''}<header class="sheet-head"><h2>Quem é você?</h2></header>
  <div class="hero-pick">${Object.entries(HEROES).map(([name, label]) => `<button type="button" data-hero="${name}" aria-label="${label}" aria-pressed="${App.state.hero === name}"><img src="${heroPic(name)}" alt=""></button>`).join('')}</div>${App.state.hero ? '' : '<p class="muted">Dá para trocar depois, na Conta.</p>'}`;

function chooseHero() {
  Hero.asked = true;
  if (App.sheet) closeSheet();
  if (Hero.box || App.sheet) return;
  if (!has3d()) return flatHero();
  // Um mundo 3D por vez: a memória do iPhone não aguenta dois.
  endWorld();
  endGrove();
  Crossing.photos = {};
  App.scene = 'heroi';
  const box = Hero.box = Object.assign(document.createElement('dialog'), { className: 'scene-box hero-box' });
  box.setAttribute('aria-label', 'Quem é você?');
  const frame = Object.assign(document.createElement('iframe'), { title: 'Quem é você?', src: `../MonCards2/mundo/escolha.html?v=${JOURNEY_VERSION}` });
  box.append(frame);
  if (App.state.hero) { const back = Object.assign(document.createElement('button'), { className: 'sheet-close', type: 'button', textContent: '×' }); back.setAttribute('aria-label', 'Fechar'); back.addEventListener('click', () => { endHero(); render(); }); box.append(back); }
  // No começo, Esc não fecha: é preciso escolher.
  box.addEventListener('cancel', event => { event.preventDefault(); if (App.state.hero) { endHero(); render(); } });
  document.body.append(box);
  box.showModal();
  Hero.timer = setTimeout(flatHero, 20000);
}
function endHero() { clearTimeout(Hero.timer); Hero.box?.remove(); Hero.box = null; App.scene = null; }
function flatHero() { endHero(); openSheet('heroi'); App.sheet.must = !App.state.hero; }
async function pickHero(name) {
  const done = await act('hero.choose', { hero: name });
  endHero();
  if (App.sheet) closeSheet();
  painted = '';
  // Quem já jogava segue para o Santuário, com o tutorial.
  if (done && App.state.demoDone && !heard('tutorial')) { App.view = 'santuario'; }
  render();
  if (done) tellStory(); else if (!App.state.starter) { Hero.asked = false; setTimeout(tellStory, 1500); }
}

window.MC2Escolha = {
  textos: () => ({ titulo: MonCardsI18n.tr('Quem é você?'), ele: MonCardsI18n.tr(HEROES.Ele), ela: MonCardsI18n.tr(HEROES.Ela), dica: MonCardsI18n.tr('Toque para escolher') }),
  pronto() { clearTimeout(Hero.timer); Hero.box?.querySelector('iframe').focus(); },
  escolheu: pickHero,
  falhou() { if (Hero.box) flatHero(); }
};
