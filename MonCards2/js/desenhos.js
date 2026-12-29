'use strict';

// Artes dos símbolos, dos itens e das conquistas (art/icones e art/conquistas), do dono e do Claude, preparadas por
// scripts/icones-jogo.mjs. Arte nova: troque o arquivo com o mesmo nome e aumente o `?v=` abaixo.
const symbolPic = (name, className = '') => `<img class="${className}" src="../MonCards2/art/icones/${name}.webp?v=2" alt="">`;

// Cenários e figuras das abas (art/lugares), fotografados no mundo em 3D por scripts/lugares-abas.mjs.
const placePic = (name, className = '') => `<img class="${className}" src="../MonCards2/art/lugares/${name}.webp?v=1" alt="">`;

// Medalha de uma conquista. `tier`: 0 (ainda não ganhou, em cinza), 1, 2 ou 3; as de um nível só são de ouro.
const BadgeArt = {
  html: (id, badge, tier) => `<img class="badge-art${tier ? '' : ' is-off'}" src="../MonCards2/art/conquistas/${id}-${badge.levels.length === 1 ? 'ouro' : ['bronze', 'prata', 'ouro'][Math.max(1, tier) - 1]}.webp?v=1" alt="">`
};
