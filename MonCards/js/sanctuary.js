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

// Enfeites comprados com Brilhos. Desenhos provisórios próprios, cada um num lugar fixo (CSS).
const ORNAMENT_ART = {
  'santuario-flores': '<ellipse cx="50" cy="88" rx="44" ry="9" fill="#7a5a3c"/><g stroke="#5f8a4a" stroke-width="3"><path d="M20 86V62M36 88V54M52 88V60M68 88V52M82 86V64"/></g><g fill="#f08fa6"><circle cx="20" cy="58" r="9"/><circle cx="52" cy="55" r="9"/><circle cx="82" cy="60" r="9"/></g><g fill="#f7c948"><circle cx="36" cy="49" r="9"/><circle cx="68" cy="47" r="9"/></g><g fill="#fffbe6"><circle cx="20" cy="58" r="3.5"/><circle cx="36" cy="49" r="3.5"/><circle cx="52" cy="55" r="3.5"/><circle cx="68" cy="47" r="3.5"/><circle cx="82" cy="60" r="3.5"/></g>',
  'santuario-cogumelos': '<ellipse cx="50" cy="91" rx="40" ry="6" fill="#2f3b2444"/><path d="M33 90q4-22-2-36h20q-5 16 0 36Z" fill="#f4e6cb"/><path d="M8 58q4-40 34-40t32 40q-33 12-66 0Z" fill="#cf4f43"/><g fill="#fff3df"><circle cx="30" cy="38" r="6"/><circle cx="50" cy="31" r="5"/><circle cx="58" cy="49" r="6"/></g><path d="M71 91q3-12-1-21h13q-3 10 1 21Z" fill="#f4e6cb"/><path d="M56 73q3-22 20-22t18 22q-19 7-38 0Z" fill="#dd7a4b"/>',
  'santuario-cristais': '<ellipse cx="50" cy="90" rx="42" ry="7" fill="#2f3b2444"/><path d="M36 90 30 40 46 12 60 40 56 90Z" fill="#8fd3ee"/><path d="M46 12 60 40 56 90 46 90Z" fill="#5fb0d8"/><path d="M12 90 14 62 24 48 34 64 34 90Z" fill="#c3a6ee"/><path d="M24 48 34 64 34 90 24 90Z" fill="#9c7fd6"/><path d="M60 90 64 58 76 40 88 60 84 90Z" fill="#a9ecd9"/><path d="M76 40 88 60 84 90 75 90Z" fill="#6fcab2"/>',
  'santuario-fogueira': '<ellipse cx="50" cy="90" rx="44" ry="8" fill="#6d675b"/><circle cx="50" cy="55" r="44" fill="#ffd27a" opacity=".22"/><path d="M50 10q24 26 24 50a24 26 0 0 1-48 0q0-14 10-24 2 10 8 12 6-16 6-38Z" fill="#f28a35"/><path d="M51 42q14 14 14 28a14 15 0 0 1-29 0q0-9 7-15 1 6 4 7 4-8 4-20Z" fill="#ffd957"/><g stroke="#73492d" stroke-width="9" stroke-linecap="round"><path d="M20 88 78 78M80 88 22 78"/></g>',
  'santuario-cerejeira': '<ellipse cx="50" cy="94" rx="30" ry="5" fill="#2f3b2444"/><path d="M44 94q5-22 0-44l8-2 3 14 12-12 4 4-14 16q-2 12 2 24Z" fill="#7b5240"/><g fill="#f3a9c0"><circle cx="26" cy="38" r="19"/><circle cx="50" cy="24" r="21"/><circle cx="75" cy="37" r="19"/><circle cx="50" cy="44" r="16"/></g><g fill="#fcd5e1"><circle cx="20" cy="33" r="6"/><circle cx="45" cy="17" r="7"/><circle cx="72" cy="31" r="6"/></g>',
  'santuario-fonte': '<ellipse cx="50" cy="90" rx="46" ry="8" fill="#2f3b2444"/><path d="M6 68h88l-8 22H14Z" fill="#b9b49f"/><ellipse cx="50" cy="68" rx="44" ry="9" fill="#d3cebb"/><ellipse cx="50" cy="68" rx="37" ry="6" fill="#8fc9d8"/><path d="M45 68V38h10v30Z" fill="#c3beaa"/><ellipse cx="50" cy="38" rx="20" ry="5" fill="#d3cebb"/><g fill="none" stroke="#a9e0ee" stroke-width="3.5" stroke-linecap="round"><path d="M50 36V16M50 18Q34 14 30 34M50 18Q66 14 70 34M31 42Q26 52 26 64M69 42Q74 52 74 64"/></g>'
};
const ornamentSvg = id => `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">${ORNAMENT_ART[id] || ''}</svg>`;
const ornamentsShown = () => (App.state.sanctuary?.shown || []).filter(id => id in ORNAMENT_ART);

function ornamentShopHtml() {
  const owned = new Set(App.state.profile.cosmetics || []);
  const shown = new Set(ornamentsShown());
  return `<div class="panel"><h2>Enfeites do santuário</h2>
    <p class="muted">Você tem <b>${brilhosNow()} Brilhos</b>. Ganhe ${ECON.brilhos.perStudyBlock} a cada ${ECON.study.blockMinutes} minutos de estudo geral e mais nas missões. Eles compram enfeites e deixam cartas brilhantes: não mudam as batalhas.</p>
    <div class="ornament-grid">${ECON.brilhos.ornaments.map(item => `<div class="ornament-item">${ornamentSvg(item.id)}<b>${esc(item.name)}</b>
      ${owned.has(item.id)
    ? `<button class="btn alt" type="button" data-show-ornament="${esc(item.id)}" data-shown="${shown.has(item.id)}" aria-label="${shown.has(item.id) ? 'Guardar' : 'Mostrar'} ${esc(item.name)}">${shown.has(item.id) ? 'Guardar' : 'Mostrar'}</button>`
    : `<button class="btn" type="button" data-buy-ornament="${esc(item.id)}" aria-label="Comprar ${esc(item.name)} por ${item.price} Brilhos" ${brilhosNow() < item.price ? 'disabled' : ''}>${item.price} ${gameIcon('sparkle')}</button>`}</div>`).join('')}</div></div>`;
}

function sanctuaryHtml() {
  const active = App.state.monsters.filter(monster => monster.active);
  const missing = ECON.maxActiveMonsters - active.length;
  return `<div class="sanctuary" role="group" aria-label="Santuário da equipe ativa">
      ${ornamentsShown().map(id => `<span class="sanctuary-ornament ${esc(id)}" aria-hidden="true">${ornamentSvg(id)}</span>`).join('')}
      ${active.map((monster, index) => safeHtml('um monstro no santuário', () => sanctuaryMonsterHtml(monster, index), '')).join('')}
      ${active.length ? '' : '<p class="sanctuary-empty">O santuário está vazio. Ative monstros na sua coleção, logo abaixo.</p>'}
    </div>
    ${active.length && missing > 0 ? `<p class="muted">${missing === 1 ? 'Ainda cabe mais um monstro' : `Ainda cabem mais ${missing} monstros`} no santuário.</p>` : ''}`;
}
