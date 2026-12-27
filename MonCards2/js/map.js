'use strict';

// Mapa da região 1. O cenário (MonCards2/art/mapa-1.webp, 1024 x 6648) é a arte do dono, com as estradas já desenhadas.
// As paradas, os custos e os adversários vêm de data/region-1.json;
// aqui fica só a posição de cada parada na arte, em pixels [x, y]. Trocou a arte, meça a estrada de novo.
const MAP_WIDTH = 1024;
const MAP_HEIGHT = 6648;
const MAP_PLACES = {
  0: [421, 6345], 1: [540, 6110], 2: [421, 5890], 3: [540, 5680], 4: [461, 5490], 5: [553, 5290], 6: [488, 5090], 7: [435, 4800], 8: [503, 4490],
  9: [487, 4200], 10: [532, 3980], 11: [651, 3530], 12: [255, 3645], 13: [101, 3500], 14: [260, 3360], 15: [500, 3300], 16: [650, 3268],
  17: [526, 3135], 18: [350, 3102], 19: [210, 2985], 20: [437, 2925],
  21: [512, 2735], 22: [516, 2580], 23: [495, 2430], 24: [778, 1960], 25: [180, 2215], 26: [123, 1920], 27: [195, 1650], 28: [735, 1470],
  29: [580, 905], 30: [310, 743], 31: [165, 680], 32: [612, 565], 33: [440, 432]
};
const PART_PLACES = { 1: [490, 6530], 2: [235, 4300], 3: [235, 2690] };

// Meio da estrada na arte, de baixo para cima. Onde ela se divide, há um lado longo e um atalho.
const ROAD_START = [[512, 6580], [468, 6500], [420, 6440], [406, 6380], [421, 6340], [450, 6300], [500, 6260], [536, 6220], [554, 6180], [553, 6140], [536, 6100], [505, 6060], [470, 6010], [451, 5980], [428, 5940], [421, 5900], [430, 5850], [465, 5790], [497, 5740], [532, 5700], [544, 5660], [537, 5620], [511, 5580], [480, 5540], [461, 5500], [467, 5460], [490, 5415], [518, 5380], [543, 5340], [554, 5300], [549, 5260], [531, 5220], [508, 5180], [491, 5140], [487, 5100], [498, 5060], [519, 5020], [532, 4980], [529, 4940], [512, 4900], [485, 4860], [449, 4820], [422, 4780], [415, 4740], [427, 4700], [455, 4655], [480, 4620], [497, 4580], [503, 4500], [503, 4380], [500, 4300], [482, 4260], [480, 4220], [490, 4180], [513, 4140], [539, 4100], [555, 4060], [553, 4020], [532, 3980], [508, 3940], [504, 3860], [496, 3820], [482, 3765]];
const FOREST_LONG = [[437, 3740], [400, 3722], [309, 3700], [267, 3660], [234, 3620], [145, 3580], [105, 3540], [101, 3500], [124, 3460], [190, 3420], [230, 3380], [290, 3340], [380, 3315]];
const FOREST_SHORT = [[491, 3740], [521, 3700], [583, 3660], [630, 3620], [647, 3580], [652, 3540], [645, 3500], [624, 3460], [611, 3420], [604, 3380], [584, 3340], [530, 3305]];
const ROAD_MIDDLE = [[500, 3288], [485, 3260], [473, 3220], [492, 3180], [522, 3140], [535, 3100], [527, 3060], [501, 3020], [460, 2980], [435, 2940], [435, 2900], [457, 2860], [502, 2820], [512, 2780], [511, 2660], [516, 2580], [520, 2500], [496, 2460], [490, 2434]];
const MOUNTAIN_LONG = [[430, 2399], [329, 2380], [278, 2340], [238, 2260], [189, 2220], [153, 2180], [147, 2140], [156, 2100], [175, 2060], [179, 2020], [157, 1980], [126, 1940], [122, 1900], [137, 1860], [167, 1820], [171, 1780], [155, 1740], [158, 1700], [182, 1660], [229, 1620], [294, 1580], [345, 1540], [420, 1514], [488, 1500]];
const MOUNTAIN_SHORT = [[512, 2384], [527, 2340], [560, 2318], [620, 2300], [660, 2260], [719, 2220], [765, 2180], [772, 2140], [762, 2100], [745, 2050], [753, 2020], [775, 1985], [780, 1955], [773, 1940], [732, 1900], [722, 1870], [735, 1840], [750, 1820], [758, 1780], [753, 1740], [710, 1700], [667, 1660], [655, 1600], [596, 1540], [545, 1500]];
const ROAD_END = [[512, 1478], [510, 1300], [512, 1220], [525, 1180], [521, 1140], [500, 1108], [440, 1075], [375, 1045], [362, 1005], [385, 975], [497, 940], [560, 915], [617, 860], [593, 820], [520, 780], [420, 750], [405, 720], [420, 690], [472, 660], [560, 625], [615, 580], [610, 545], [560, 515], [440, 480], [410, 450], [430, 415], [500, 385], [513, 345], [513, 300]];
// Desvios: saem da estrada no primeiro ponto.
const SPURS = {
  16: [[510, 3286], [570, 3276], [650, 3268]],
  18: [[490, 3161], [440, 3131], [350, 3102]], 19: [[350, 3102], [310, 3066], [290, 3046], [210, 2985]],
  28: [[545, 1500], [600, 1482], [735, 1470]],
  30: [[405, 750], [310, 743]], 31: [[310, 743], [250, 722], [165, 680]]
};
const LONG_STOPS = new Set([12, 13, 14, 25, 26, 27]);

const placeOf = id => ({ x: 100 * MAP_PLACES[id][0] / MAP_WIDTH, y: MAP_PLACES[id][1] });
const topOf = y => `${(100 * y / MAP_HEIGHT).toFixed(3)}%`;
// Portal trancado na arena do fim: mostra que existe outro mundo.
const portalPlace = () => ({ x: 50, y: 128 });

// No celular, a mesma arte com menos pixels.
const sceneryHtml = () => '<picture><source media="(max-width: 600px)" srcset="../MonCards2/art/mapa-1-celular.webp"><img class="map-art" src="../MonCards2/art/mapa-1.webp" alt=""></picture>';
const partHtml = part => `<h2 class="map-part" style="left:${100 * PART_PLACES[part.id][0] / MAP_WIDTH}%;top:${topOf(PART_PLACES[part.id][1])}"><small>Parte ${part.id}</small>${esc(part.name)}</h2>`;

// Trecho da estrada entre duas alturas (ela sempre sobe).
function roadBetween(from, to, long) {
  const road = [...ROAD_START, ...(long ? FOREST_LONG : FOREST_SHORT), ...ROAD_MIDDLE, ...(long ? MOUNTAIN_LONG : MOUNTAIN_SHORT), ...ROAD_END];
  return road.filter(([, y]) => y < from && y > to);
}
function trailBetween(from, to) {
  const a = MAP_PLACES[from];
  const b = MAP_PLACES[to];
  const long = LONG_STOPS.has(from) || LONG_STOPS.has(to);
  if (from === 18 || from === 30) return SPURS[to];
  if (SPURS[to]) return [a, ...roadBetween(a[1], SPURS[to][0][1], long), ...SPURS[to]];
  if (SPURS[from]) return [...[...SPURS[from]].reverse(), ...roadBetween(SPURS[from][0][1], b[1], long), b];
  return [a, ...roadBetween(a[1], b[1], long), b];
}

// Pegadas no caminho já aberto. A estrada em si faz parte da arte.
function roadsHtml(region, isDone, isOpen) {
  const lines = region.stops.flatMap(stop => stop.after.filter(from => isDone(from) && isOpen(stop)).map(from => `M${trailBetween(from, stop.id).join('L')}`));
  return `<svg class="map-roads" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}" preserveAspectRatio="none" aria-hidden="true">${lines.map(line => `<path d="${line}"/>`).join('')}</svg>`;
}

function portalHtml(isReached) {
  const { x, y } = portalPlace();
  return `<button type="button" class="portal${isReached ? ' is-reached' : ''}" style="left:${x}%;top:${topOf(y)}" data-go="portal" aria-label="Próximo mundo: ainda fechado">
    <svg viewBox="0 0 160 170" aria-hidden="true" focusable="false">
      <defs><radialGradient id="portalGlow" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#fff3c4"/><stop offset=".35" stop-color="#7fd8ff"/><stop offset="1" stop-color="#27318f"/></radialGradient></defs>
      <path class="portal-light" d="M40 158V80a40 40 0 0 1 80 0v78Z" fill="url(#portalGlow)"/>
      <path class="portal-swirl" d="M80 66c22 0 28 24 12 34s-34-2-28-16 26-10 24 4M58 128c14 10 32 8 44-4"/>
      <path class="portal-stone" fill-rule="evenodd" d="M18 160V80a62 62 0 0 1 124 0v80h-26V80a36 36 0 0 0-72 0v80Z"/>
      <path class="portal-joint" d="M18 122h26M18 92h26M116 122h26M116 92h26M34 42l20 17M126 42l-20 17M64 21l6 24M96 21l-6 24"/>
      <path class="portal-base" d="M8 158h46v10H8ZM106 158h46v10h-46Z"/>
      <path class="portal-gem" d="m80 4 12 13-12 16-12-16Z"/>
    </svg><span class="portal-lock">${icon('lock')}</span><span class="portal-name">Próximo mundo</span></button>`;
}
