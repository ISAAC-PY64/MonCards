/* ===== S3a. SANTUÁRIO: onde dá para pisar e por onde ir =====
   A medida de tudo é a "folga": o maior corpo que cabe em um ponto, em metros de raio. Uma malha guarda a folga de cada
   lugar, para quem anda e para quem nada, e a busca de caminho usa essa malha. Ninguém entra onde não cabe, então
   ninguém fica preso. Conferido por tests/moncards2.test.js, com muitos Santuários sorteados. */
/* o chão de cada construção, medido no desenho em 3D (nível 1, 2 e 3): círculos [x, z, raio]. Mudou o desenho em s2pecas.js? Meça de novo */
const PISO_OBRA = {
  poco: [[[-.05,-.05,1.25],[-1.15,-.25,.49],[.05,.15,1.14]], [[.05,.05,1.25],[1.45,.75,.44],[-1.45,-.35,.4],[-.25,-.05,1.12],[-1.95,-.35,.18]], [[-.05,-.05,1.28],[-.75,-.05,1.08],[1.35,.75,.44],[-1.55,.85,.44],[-1.15,-.45,.75],[.05,.05,1.25],[-1.15,.45,.71],[1.55,.75,.36]]],
  horta: [[[-.35,.15,1.18],[.55,.15,1.2],[-1.35,.55,.72],[1.55,.65,.62],[-1.25,-.65,.4],[1.25,-.75,.38],[-2.15,.65,.28],[1.95,.65,.4]], [[-.55,.05,2.08],[.65,.15,2.07],[-1.85,1.65,.88],[1.85,1.55,.88],[-1.85,-1.15,.88],[1.85,-1.15,.88],[-2.45,2.35,.44],[-1.05,.85,1.56],[1.05,.85,1.56]], [[-.65,-.25,2.26],[.65,-.25,2.26],[-1.55,1.25,1.38],[1.55,1.25,1.38],[2.35,-1.95,.66],[-2.05,-1.65,.88],[-2.55,2.55,.5],[2.95,-2.45,.36],[2.35,2.05,.58],[1.65,-1.25,1.28],[-2.95,2.75,.36],[3.45,-2.45,.22]]],
  acampamento: [[[-.95,.05,1.02],[.55,.35,.58],[1.25,.85,.53],[-1.65,.45,.71],[2.05,.55,.36],[-.35,-.05,.88],[-1.45,-.85,.4],[-1.15,1.05,.44],[-2.35,.45,.28],[2.25,.45,.36]], [[-.65,-.05,1.66],[-1.45,-1.25,1.22],[.95,-1.65,.65],[1.35,1.05,.58],[2.05,1.55,.58],[-.45,.35,1.52],[-2.35,.85,.44],[1.85,-1.55,.38],[2.85,1.25,.36],[-.35,1.85,.44],[-.95,-2.35,.38],[-.25,-.75,1.12],[-2.55,-1.75,.38],[-2.85,1.15,.22],[1.25,-1.95,.44]], [[-.55,-.15,1.85],[.95,-.25,1.73],[-1.45,-1.25,1.41],[1.75,-1.85,1.02],[2.15,1.05,.93],[-2.05,.35,.88],[-.45,1.45,.71],[-2.75,1.15,.36],[-2.55,-1.75,.58],[-.85,-2.55,.4],[2.65,-2.25,.36],[2.05,-.05,.81],[1.35,-2.75,.3]]],
  fonte: [[[-.05,.05,1.52],[-1.65,-.55,.4],[.05,-.05,1.51]], [[-.05,-.05,2.13],[2.25,-.65,.44],[-2.45,-.75,.36],[.05,.05,2.12],[2.75,-.85,.28]], [[-.05,-.05,2.54],[1.85,1.75,.58],[-2.75,-.85,.44],[2.55,-.85,.48],[-2.05,1.85,.44],[3.15,-1.05,.28],[.05,-.05,2.54]]],
  treino: [[[-.05,-.95,.49],[2.35,-.25,.44],[-1.45,-.85,.44],[-1.85,.25,.36],[-2.25,.95,.36],[-2.15,-1.55,.3],[2.25,.25,.38],[-2.75,-1.65,.3],[-.75,-1.05,.28],[.55,-1.05,.28],[-1.65,-.25,.28],[-2.35,1.25,.36],[-1.85,-1.25,.3],[.85,-1.05,.22],[2.55,-.55,.3],[-1.95,.45,.36],[-.55,-1.05,.3]], [[.75,-1.95,1.18],[-1.75,-1.45,1.11],[2.05,-1.05,.93],[-2.45,.15,.79],[-.85,-1.95,1.16],[2.45,-.15,.75],[1.75,-1.45,1.02],[-2.75,-2.05,.4],[-2.15,-.75,.86],[-2.05,.45,.58],[-.15,-2.05,1.08]], [[2.55,-1.25,.94],[-2.55,-1.25,.93],[-2.35,.35,.71],[-3.05,1.15,.62],[2.45,.05,.62],[3.15,1.05,.53],[-2.05,-2.85,.58],[2.05,-2.85,.58],[-.05,-1.45,.49],[3.45,1.95,.48],[-3.05,1.85,.53],[-2.55,-1.65,.79],[2.55,-1.65,.79],[-2.35,-1.05,.86],[2.05,-1.05,.65],[2.75,.45,.49],[-1.95,.55,.48],[-3.15,-1.75,.38],[2.95,-1.75,.58],[-3.35,2.05,.36],[.05,-1.55,.48],[3.95,2.05,.22],[-2.25,-2.55,.48],[2.25,-2.55,.48],[-1.85,-1.15,.5],[3.25,1.25,.48]]],
  casa: [[[.15,.05,2.08],[-.65,.05,2.08],[1.35,1.55,.84],[1.55,-1.35,.68],[-1.65,1.85,.58],[-1.85,-1.65,.38],[1.65,2.15,.44],[-2.25,.75,.58],[.25,.05,2.08]], [[.15,.05,2.39],[-.55,-.25,2.14],[1.25,1.65,1.18],[-1.85,2.05,.65],[1.55,-1.55,.88],[2.45,2.55,.49],[-2.55,2.55,.49],[-1.85,-1.85,.58],[-2.85,-.35,.38],[-.75,.75,1.68],[.95,1.95,.93]], [[.15,.15,2.52],[1.15,.95,2.27],[-.75,.05,2.48],[-2.35,2.75,.88],[.85,2.95,.88],[1.55,-1.55,.88],[2.65,.65,1.14],[-1.95,1.55,1.28],[-1.55,-.85,1.57],[2.55,2.55,.48]]],
  moinho: [[[.05,.05,2],[1.35,2.15,.44],[-1.95,.45,.53],[.05,.45,1.78],[-.05,-.05,1.98],[-2.55,.65,.22]], [[.05,.05,2.41],[1.55,2.35,.72],[-1.35,2.25,.53],[-2.45,.55,.44],[-.15,-.05,2.33],[-.05,.45,2.18],[-1.55,2.45,.44]], [[-.05,.15,2.81],[1.25,1.15,1.85],[-1.45,1.65,1.47],[.05,-.15,2.68],[-2.95,.75,.5],[1.65,2.95,.53],[2.55,1.25,.93],[-2.65,2.25,.49]]]
};
const PISO = { cerca: [[-.8, 0, .3], [-.4, 0, .3], [0, 0, .3], [.4, 0, .3], [.8, 0, .3]], flores: [], poste: [[0, 0, .22]], bandeira: [[0, 0, .25]], banco: [[-.5, 0, .45], [.5, 0, .45]], carvalho: [[0, 0, .42]], cerejeira: [[0, 0, .36]], pinheiro: [[0, 0, .34]] };
let obst = [];
/* o cômodo em que o herói está ({ id, w, d, coisas, estilo }), ou null no Santuário (s6comodos.js) */
let comodo = null;
const girado = (i, x, z) => { const a = i.turn * Math.PI / 4, c = Math.cos(a), s = Math.sin(a); return [i.x + x * c + z * s, i.z - x * s + z * c]; };
const pisoDe = i => (i.kind === 'cerca' && i.turn % 2 ? PISO.cerca.map(([x, z, r]) => [x * 1.45, z, r]) : PISO_OBRA[i.kind]?.[(i.look?.level || 1) - 1] || PISO[i.kind] || [[0, 0, S.defOf(i.kind).r * .86]]).map(([x, z, r]) => [...girado(i, x, z), r]);

const FOLGA = 2.2, CEL = .4, MX = -38, MZ = -39, MC = 191, ML = 196;
/* folga até o mato e até a água (quem nada não conta a água) */
function folgaDoLugar(x, z, nada) {
  if (comodo) return Math.min(FOLGA, comodo.w / 2 - Math.abs(x), comodo.d / 2 - Math.abs(z));
  let m = Math.min(FOLGA, (dentro(x, z) - .55) / .4);
  if (!nada) for (const w of S.WATERS) if (Math.abs(x - w.x) < w.a + 3 && Math.abs(z - w.z) < w.b + 3) m = Math.min(m, (aguaE(w, x, z) - 1.09) / .1);
  return m;
}
function espacoEm(x, z, nada) { let m = folgaDoLugar(x, z, nada); for (const [a, b, r] of obst) { const dx = x - a, dz = z - b, k = r + m; if (k > 0 && dx * dx + dz * dz < k * k) m = Math.hypot(dx, dz) - r; } return m; }

let malha = { terra: null, agua: null, ilhas: {} };
function refazerMalha() {
  const faz = nada => { const f = new Float32Array(MC * ML); for (let j = 0, c = 0; j < ML; j++) for (let i = 0; i < MC; i++, c++) f[c] = folgaDoLugar(MX + i * CEL, MZ + j * CEL, nada);
    for (const [x, z, r] of obst) { const R = r + FOLGA; for (let j = Math.max(0, Math.ceil((z - R - MZ) / CEL)); j < ML && MZ + j * CEL <= z + R; j++) for (let i = Math.max(0, Math.ceil((x - R - MX) / CEL)); i < MC && MX + i * CEL <= x + R; i++) { const c = j * MC + i, d = Math.hypot(MX + i * CEL - x, MZ + j * CEL - z) - r; if (d < f[c]) f[c] = d; } } return f; };
  malha = { terra: faz(false), agua: faz(true), ilhas: {} };
}
const folgas = nada => (nada ? malha.agua : malha.terra), celX = c => MX + c % MC * CEL, celZ = c => MZ + Math.floor(c / MC) * CEL;
/* os pedaços de chão ligados entre si para um corpo deste tamanho */
function ilhasDe(raio, nada) {
  const chave = raio.toFixed(2) + (nada ? 'n' : ''); if (malha.ilhas[chave]) return malha.ilhas[chave];
  const f = folgas(nada), de = new Int32Array(MC * ML), tam = [0], pilha = [];
  for (let c = 0; c < f.length; c++) { if (de[c] || f[c] < raio) continue; const n = tam.length; tam.push(0); de[c] = n; pilha.push(c); while (pilha.length) { const q = pilha.pop(), i = q % MC; tam[n]++; for (const v of [i ? q - 1 : -1, i < MC - 1 ? q + 1 : -1, q - MC, q + MC]) if (v >= 0 && v < f.length && !de[v] && f[v] >= raio) { de[v] = n; pilha.push(v); } } }
  let maior = 0; tam.forEach((t, n) => { if (t > tam[maior]) maior = n; }); return malha.ilhas[chave] = { de, tam, maior };
}
/* a célula livre mais perto de um ponto; "ilha" limita a um pedaço de chão */
function celulaPerto(x, z, raio, nada, ilha = 0, ate = 1e9) {
  const { de } = ilhasDe(raio, nada); let m = -1, md = ate * ate;
  for (let j = 0, c = 0; j < ML; j++) { const dz = MZ + j * CEL - z; if (dz * dz > md) { c += MC; continue; } for (let i = 0; i < MC; i++, c++) { if (ilha ? de[c] !== ilha : !de[c]) continue; const dx = MX + i * CEL - x, d = dx * dx + dz * dz; if (d < md) { md = d; m = c; } } }
  return m;
}
/* em que pedaço de chão alguém está (0: em nenhum, está preso) */
function ilhaEm(q, raio, nada) { const c = celulaPerto(q.x, q.z, raio, nada, 0, CEL * 1.6); return c < 0 ? 0 : ilhasDe(raio, nada).de[c]; }
/* tira do lugar quem ficou sem espaço ou fechado num canto pequeno. O herói sempre volta para o maior pedaço */
function soltar(q, raio, nada, soMaior) {
  const I = ilhasDe(raio, nada), n = ilhaEm(q, raio, nada); if (!I.maior) return false;
  if (n && (n === I.maior || !soMaior && I.tam[n] * CEL * CEL > 30)) { empurrar(q, raio, nada); if (espacoEm(q.x, q.z, nada) >= raio - .05) return false; }
  const c = celulaPerto(q.x, q.z, raio, nada, I.maior); q.x = celX(c); q.z = celZ(c); q.rota = null; return true;
}
/* linha reta livre entre dois pontos? */
function reta(ax, az, bx, bz, raio, nada) {
  const f = folgas(nada), d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / .2);
  for (let k = 0; k <= n; k++) { const u = (ax + (bx - ax) * k / (n || 1) - MX) / CEL, v = (az + (bz - az) * k / (n || 1) - MZ) / CEL, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= MC - 1 || j >= ML - 1) return false; const c = j * MC + i; const m = Math.min(f[c], f[c + 1], f[c + MC], f[c + MC + 1]); if (m < raio + .5 && espacoEm(ax + (bx - ax) * k / (n || 1), az + (bz - az) * k / (n || 1), nada) < raio - .04) return false; }
  return true;
}
/* o caminho de q até (x, z), parando a "chega" metros. Sem passagem, vai até o lugar mais perto que dá.
   Devolve { pontos, resto }: resto é a distância entre o fim do caminho e o alvo */
function caminhoAte(q, x, z, chega, raio, nada) {
  if (Math.hypot(q.x - x, q.z - z) <= chega) return { pontos: [], resto: 0 };
  const I = ilhasDe(raio, nada), ilha = ilhaEm(q, raio, nada); if (!ilha) return null;
  const direto = espacoEm(x, z, nada) >= raio && ilhaEm({ x, z }, raio, nada) === ilha; if (direto && reta(q.x, q.z, x, z, raio, nada)) return { pontos: [[x, z]], resto: 0 };
  const ini = celulaPerto(q.x, q.z, raio, nada, ilha), fim = celulaPerto(x, z, raio, nada, ilha), perto1 = Math.hypot(celX(fim) - x, celZ(fim) - z), lim = Math.max(perto1, chega) + .001;
  const g = new Float32Array(MC * ML).fill(1e9), veio = new Int32Array(MC * ML).fill(-1), heap = [], h = c => Math.max(0, Math.hypot(celX(c) - x, celZ(c) - z) - lim);
  const poe = (c, k) => { let i = heap.length; heap.push([k, c]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= k) break; heap[i] = heap[p]; i = p; } heap[i] = [k, c]; };
  const tira = () => { const t = heap[0], u = heap.pop(); if (heap.length) { let i = 0; for (;;) { let f = i * 2 + 1; if (f >= heap.length) break; if (f + 1 < heap.length && heap[f + 1][0] < heap[f][0]) f++; if (heap[f][0] >= u[0]) break; heap[i] = heap[f]; i = f; } heap[i] = u; } return t; };
  g[ini] = 0; poe(ini, h(ini)); let achou = -1; const feito = new Uint8Array(MC * ML), livre = c => I.de[c] === ilha;
  while (heap.length) { const c = tira()[1]; if (feito[c]) continue; feito[c] = 1; if (h(c) === 0) { achou = c; break; }
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const v = c + b * MC + a, i = c % MC + a; if (i < 0 || i >= MC || v < 0 || v >= g.length || feito[v] || !livre(v) || a && b && !(livre(c + a) && livre(c + b * MC))) continue; const k = g[c] + CEL * (a && b ? 1.4142 : 1); if (k < g[v]) { g[v] = k; veio[v] = c; poe(v, k + h(v)); } } }
  if (achou < 0) return null; const l = []; for (let c = achou; c >= 0; c = veio[c]) l.unshift([celX(c), celZ(c)]); if (direto && chega < 1) l.push([x, z]);
  /* tira os pontos que sobram: só ficam as curvas */
  const pontos = []; let a = [q.x, q.z], i = 0; while (i < l.length) { let k = i; while (k + 1 < l.length && reta(a[0], a[1], l[k + 1][0], l[k + 1][1], raio, nada)) k++; a = l[k]; pontos.push(a); i = k + 1; }
  const u = pontos[pontos.length - 1]; return { pontos, resto: Math.hypot(u[0] - x, u[1] - z) };
}

/* --- um passo de cada vez --- */
/* tira o corpo de dentro do que não se atravessa */
function empurrar(q, raio, nada) {
  const sai = (nx, nz, d) => { q.x += nx * d; q.z += nz * d; };
  for (let volta = 0; volta < 4; volta++) {
    let bateu = false;
    for (const [x, z, r] of obst) { const dx = q.x - x, dz = q.z - z, m = r + raio; if (dx * dx + dz * dz >= m * m - 1e-6) continue; const d = Math.hypot(dx, dz); sai(d ? dx / d : 1, d ? dz / d : 0, m - d); bateu = true; }
    if (comodo) { const a = comodo.w / 2 - raio, b = comodo.d / 2 - raio; if (Math.abs(q.x) > a + 1e-6 || Math.abs(q.z) > b + 1e-6) { q.x = clamp(q.x, -a, a); q.z = clamp(q.z, -b, b); bateu = true; } if (!bateu) return; continue; }
    if (!nada) for (const w of S.WATERS) { const k = aguaE(w, q.x, q.z), lim = 1.09 + raio * .1; if (k < lim) { const dx = (q.x - w.x) / w.a, dz = (q.z - w.z) / w.b, d = Math.hypot(dx, dz) || 1; sai(dx / d, dz / d, (lim - k) * Math.min(w.a, w.b)); bateu = true; } }
    const m = .55 + raio * .4, d = dentro(q.x, q.z); if (d < m) { const l = S.openLands(san.lands).reduce((a, b) => b.r - Math.hypot(q.x - b.x, q.z - b.z) > a.r - Math.hypot(q.x - a.x, q.z - a.z) ? b : a), e = Math.hypot(q.x - l.x, q.z - l.z) || 1; sai((l.x - q.x) / e, (l.z - q.z) / e, m - d); bateu = true; }
    if (!bateu) return;
  }
}
/* em direção a (dx, dz): reto; se não der, desliza pela parede; se ainda não der, contorna. Nunca vai parar onde não cabe */
const VIRADAS = [.35, .7, 1.05, 1.4];
/* o caminho é traçado com sobra, para o corpo não raspar nas passagens estreitas: quem segue uma rota já conferida pode encolher mais */
const APERTO = .12, APERTO_ROTA = .3;
function caminhar(q, dx, dz, dist, raio, nada) {
  raio -= q.rota?.length ? Math.min(APERTO_ROTA, raio * .5) : APERTO;
  const x0 = q.x, z0 = q.z, cabe = Math.min(raio - .03, espacoEm(x0, z0, nada) + .0005), anda = () => Math.hypot(q.x - x0, q.z - z0), vale = () => espacoEm(q.x, q.z, nada) >= cabe;
  if (dist <= 0) return 0; q.x += dx * dist; q.z += dz * dist; if (espacoEm(q.x, q.z, nada) >= raio) return dist;
  empurrar(q, raio, nada); if (vale() && anda() <= dist * 1.6 && (q.x - x0) * dx + (q.z - z0) * dz > dist * .5) return anda();
  const s = q.desvio || 1; for (const v of VIRADAS) for (const k of [s, -s]) { const c = Math.cos(v), n = Math.sin(v) * k; q.x = x0 + (dx * c - dz * n) * dist; q.z = z0 + (dx * n + dz * c) * dist; if (vale()) { q.desvio = k; return dist; } }
  q.x = x0; q.z = z0; return 0;
}
/* segue a rota de q: devolve a direção e quanto falta, ou null no fim */
function rumoDaRota(q, raio, nada) {
  const r = q.rota; if (!r?.length) return null; while (r.length > 1 && (Math.hypot(r[0][0] - q.x, r[0][1] - q.z) < .3 || reta(q.x, q.z, r[1][0], r[1][1], raio, nada))) r.shift();
  const dx = r[0][0] - q.x, dz = r[0][1] - q.z, d = Math.hypot(dx, dz); let falta = d; for (let i = 1; i < r.length; i++) falta += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); if (r.length === 1 && d < .12) { q.rota = null; return null; } return { dx: dx / d, dz: dz / d, falta, perna: d };
}
