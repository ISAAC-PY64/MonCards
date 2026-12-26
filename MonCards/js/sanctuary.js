'use strict';

// Santuário (aba Monstros): os monstros ativos passeiam por um cenário. A arte só se desloca e gira
// até 2° (nunca é deformada nem espelhada). Tocar num monstro abre a carta dele.

// Um caminho por lugar na equipe: do fundo para a frente, para um nunca atravessar o outro.
const SANCTUARY_PATHS = [{ name: 'back', seconds: 58 }, { name: 'middle', seconds: 66 }, { name: 'front', seconds: 52 }];

function sanctuaryMonsterHtml(monster, index) {
  const definition = def(speciesOf(monster));
  if (!definition) throw new Error(`Espécie fora do catálogo: ${speciesOf(monster)}`);
  const path = SANCTUARY_PATHS[index % SANCTUARY_PATHS.length];
  // A posição sai do relógio: quando a tela é redesenhada, o passeio continua de onde estava.
  const elapsed = (Date.now() / 1000 % path.seconds).toFixed(2);
  return `<button class="sanctuary-monster sanctuary-monster--${path.name}" type="button" style="--walk:${path.seconds}s;--elapsed:-${elapsed}s"
      data-monster-select="${esc(monster.instanceId)}" aria-label="Ver a carta de ${esc(definition.name)}, nível ${Number(monster.level)}">
    <img src="${esc(monsterImage(monster))}" alt="" draggable="false" decoding="async">
    <span class="sanctuary-name">${esc(definition.name)} <small>N${Number(monster.level)}</small></span></button>`;
}

// Enfeites comprados com Brilhos, cada um num lugar fixo (CSS). Artes do dono, em Assets/Ornaments.
const ORNAMENT_IMAGES = { 'santuario-flores': 'flores', 'santuario-cogumelos': 'cogumelos', 'santuario-cristais': 'cristais', 'santuario-fogueira': 'fogueira', 'santuario-cerejeira': 'cerejeira', 'santuario-fonte': 'fonte' };
const ornamentArt = id => `<img src="./Assets/Ornaments/${ORNAMENT_IMAGES[id]}.webp" alt="" draggable="false" decoding="async">`;
const ornamentsShown = () => (App.state.sanctuary?.shown || []).filter(id => id in ORNAMENT_IMAGES);

function ornamentShopHtml() {
  const owned = new Set(App.state.profile.cosmetics || []);
  const shown = new Set(ornamentsShown());
  return `<div class="panel"><h2>Enfeites do santuário</h2>
    <p class="muted">Você tem <b>${brilhosNow()} Brilhos</b>. Ganhe ${ECON.brilhos.perStudyBlock} a cada ${ECON.study.blockMinutes} minutos de estudo geral e mais nas missões. Eles compram enfeites e deixam cartas brilhantes.</p>
    <p class="muted">Cada enfeite comprado, mesmo guardado, dá +${ECON.brilhos.ornamentXpPercent}% de XP de estudo aos monstros ativos. Seu bônus: <b>+${MonCardsEconomy.sanctuaryXpPercent(App.state.profile)}%</b></p>
    <div class="ornament-grid">${ECON.brilhos.ornaments.map(item => `<div class="ornament-item">${item.id in ORNAMENT_IMAGES ? ornamentArt(item.id) : ''}<b>${esc(item.name)}</b><small>+${ECON.brilhos.ornamentXpPercent}% de XP</small>
      ${owned.has(item.id)
    ? `<button class="btn alt" type="button" data-show-ornament="${esc(item.id)}" data-shown="${shown.has(item.id)}" aria-label="${shown.has(item.id) ? 'Guardar' : 'Mostrar'} ${esc(item.name)}">${shown.has(item.id) ? 'Guardar' : 'Mostrar'}</button>`
    : `<button class="btn" type="button" data-buy-ornament="${esc(item.id)}" aria-label="Comprar ${esc(item.name)} por ${item.price} Brilhos" ${brilhosNow() < item.price ? 'disabled' : ''}>${item.price} ${gameIcon('sparkle')}</button>`}</div>`).join('')}</div></div>`;
}

function sanctuaryHtml() {
  const active = App.state.monsters.filter(monster => monster.active);
  const missing = ECON.maxActiveMonsters - active.length;
  return `<div class="sanctuary" role="group" aria-label="Santuário da equipe ativa">
      ${ornamentsShown().map(id => `<span class="sanctuary-ornament ${esc(id)}" aria-hidden="true">${ornamentArt(id)}</span>`).join('')}
      ${active.map((monster, index) => safeHtml('um monstro no santuário', () => sanctuaryMonsterHtml(monster, index), '')).join('')}
      ${active.length ? '' : '<p class="sanctuary-empty">O santuário está vazio. Ative monstros na sua coleção, logo abaixo.</p>'}
    </div>
    ${active.length && missing > 0 ? `<p class="muted">${missing === 1 ? 'Ainda cabe mais um monstro' : `Ainda cabem mais ${missing} monstros`} no santuário.</p>` : ''}`;
}
