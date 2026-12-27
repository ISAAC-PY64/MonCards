'use strict';

// Mapa da região 1. O cenário (MonCards2/art/mapa-1/, 1024 x 7680: 5 partes, da 1 embaixo à 5 em cima) é a arte do dono, com as estradas já desenhadas.
// As paradas, os custos e os adversários vêm de data/region-1.json;
// aqui fica só a posição de cada parada na arte, em pixels [x, y]. Trocou a arte, meça a estrada de novo.
const MAP_WIDTH = 1024;
const MAP_HEIGHT = 7680;
const MAP_PARTS = 5;
const MAP_PLACES = {
  0: [417, 7425], 1: [496, 7240], 2: [520, 7030], 3: [483, 6690], 4: [510, 6460], 5: [513, 6240], 6: [519, 5960], 7: [523, 5640], 8: [515, 5143],
  9: [490, 4800], 10: [505, 4530], 11: [649, 4060], 12: [282, 4240], 13: [103, 4050], 14: [272, 3870], 15: [494, 3778], 16: [665, 3772],
  17: [531, 3600], 18: [370, 3596], 19: [200, 3480], 20: [434, 3385], 21: [558, 3190], 22: [514, 3030], 23: [519, 2865], 24: [781, 2226],
  25: [188, 2530], 26: [138, 2230], 27: [161, 1930], 28: [662, 1690], 29: [446, 1230], 30: [316, 858], 31: [160, 785], 32: [607, 650], 33: [417, 500]
};
const PART_PLACES = { 1: [512, 7618], 2: [225, 4700], 3: [225, 2960] };

// Meio da estrada na arte, de baixo para cima. Onde ela se divide, há um lado longo e um atalho.
const ROAD_START = [[514, 7658], [512, 7616], [505, 7574], [483, 7539], [459, 7504], [436, 7469], [418, 7431], [410, 7390], [414, 7348], [433, 7311], [459, 7278], [488, 7248], [518, 7218], [542, 7184], [554, 7144], [553, 7102], [537, 7063], [518, 7026], [490, 6995], [466, 6964], [458, 6923], [434, 6889], [423, 6849], [428, 6807], [441, 6767], [459, 6729], [481, 6694], [501, 6656], [524, 6622], [540, 6583], [542, 6541], [532, 6500], [512, 6463], [486, 6430], [466, 6394], [460, 6352], [472, 6312], [491, 6275], [514, 6239], [536, 6203], [549, 6164], [553, 6122], [552, 6080], [550, 6038], [537, 5998], [519, 5961], [501, 5923], [488, 5883], [487, 5841], [500, 5801], [518, 5763], [530, 5723], [533, 5681], [523, 5640], [504, 5603], [480, 5568], [455, 5535], [431, 5501], [416, 5461], [417, 5420], [434, 5381], [450, 5343], [469, 5308], [493, 5274], [498, 5232], [502, 5190], [520, 5154], [503, 5117], [502, 5075], [504, 5033], [505, 4991], [498, 4949], [486, 4909], [478, 4868], [481, 4826], [495, 4787], [515, 4750], [537, 4714], [550, 4674], [548, 4632], [532, 4594], [511, 4558], [502, 4517], [502, 4475], [500, 4433], [490, 4392], [486, 4350]];
const FOREST_LONG = [[482, 4326], [447, 4328], [411, 4306], [369, 4293], [329, 4280], [293, 4256], [268, 4221], [242, 4187], [206, 4163], [167, 4146], [131, 4123], [106, 4088], [103, 4045], [120, 4006], [152, 3978], [188, 3954], [219, 3925], [246, 3890], [280, 3864], [320, 3849], [362, 3842], [405, 3837], [447, 3827], [486, 3808]];
const FOREST_SHORT = [[497, 4306], [524, 4272], [557, 4244], [592, 4219], [622, 4188], [642, 4150], [652, 4109], [651, 4066], [637, 4025], [618, 3987], [608, 3945], [602, 3902], [584, 3863], [554, 3833], [518, 3808]];
const ROAD_MIDDLE = [[494, 3779], [475, 3741], [481, 3699], [496, 3658], [525, 3627], [534, 3585], [526, 3543], [506, 3504], [478, 3471], [451, 3437], [433, 3397], [435, 3354], [454, 3316], [484, 3284], [516, 3255], [545, 3222], [561, 3182], [559, 3139], [542, 3099], [518, 3063], [513, 3020], [511, 2977], [516, 2934], [522, 2890], [517, 2847], [502, 2806]];
const MOUNTAIN_LONG = [[491, 2778], [456, 2773], [420, 2751], [380, 2735], [340, 2721], [303, 2698], [277, 2665], [263, 2625], [246, 2586], [217, 2554], [184, 2527], [159, 2493], [146, 2452], [150, 2410], [167, 2371], [181, 2330], [175, 2289], [154, 2252], [129, 2217], [118, 2176], [128, 2135], [151, 2099], [171, 2061], [167, 2019], [155, 1979], [158, 1936], [175, 1897], [203, 1865], [236, 1839], [272, 1815], [305, 1787], [336, 1758], [374, 1739], [416, 1730], [458, 1722], [498, 1706]];
const MOUNTAIN_SHORT = [[514, 2762], [516, 2719], [522, 2678], [555, 2652], [595, 2636], [630, 2613], [657, 2580], [689, 2552], [726, 2529], [758, 2501], [776, 2463], [774, 2421], [758, 2381], [743, 2342], [752, 2301], [777, 2266], [781, 2225], [757, 2190], [730, 2157], [725, 2116], [746, 2079], [758, 2038], [757, 1995], [737, 1958], [703, 1932], [674, 1901], [666, 1860], [658, 1818], [635, 1783], [601, 1756], [565, 1734], [530, 1709]];
const ROAD_END = [[517, 1678], [522, 1636], [512, 1595], [516, 1552], [510, 1511], [510, 1468], [510, 1426], [516, 1384], [523, 1342], [521, 1300], [496, 1266], [465, 1237], [425, 1222], [387, 1204], [363, 1170], [380, 1133], [412, 1106], [449, 1084], [490, 1073], [528, 1054], [567, 1040], [605, 1021], [618, 982], [597, 946], [561, 924], [527, 900], [487, 885], [449, 867], [415, 849], [417, 807], [442, 774], [475, 748], [514, 731], [554, 716], [593, 700], [614, 665], [596, 628], [563, 601], [522, 593], [487, 572], [447, 559], [411, 538], [417, 499], [449, 471], [486, 451], [513, 419], [514, 377], [515, 334]];
// Desvios: saem da estrada no primeiro ponto.
const SPURS = {
  16: [[525, 3798], [598, 3775], [665, 3772]],
  18: [[486, 3651], [452, 3623], [413, 3603], [370, 3596]],
  19: [[370, 3596], [330, 3579], [304, 3544], [266, 3522], [200, 3480]],
  28: [[550, 1715], [606, 1686], [662, 1690]],
  30: [[406, 858], [361, 862], [316, 858]],
  31: [[316, 858], [279, 833], [234, 830], [197, 806], [160, 785]]
};
const LONG_STOPS = new Set([12, 13, 14, 25, 26, 27]);

const placeOf = id => ({ x: 100 * MAP_PLACES[id][0] / MAP_WIDTH, y: MAP_PLACES[id][1] });
const topOf = y => `${(100 * y / MAP_HEIGHT).toFixed(3)}%`;
// Portal trancado na arena do fim: mostra que existe outro mundo.
const portalPlace = () => ({ x: 50, y: 128 });

// Em partes, para o aparelho abrir só as que aparecem na tela. No celular, a mesma arte com menos pixels. Trocou a arte, aumente o ?v= dela.
const sceneryHtml = () => [5, 4, 3, 2, 1].map((part, index) => `<img class="map-art" style="top:${20 * index}%" src="../MonCards2/art/mapa-1/${part}${matchMedia('(max-width: 600px)').matches ? '-celular' : ''}.webp?v=1" alt="">`).join('');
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
