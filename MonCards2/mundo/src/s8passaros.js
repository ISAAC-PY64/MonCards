/* ===== S8. SANTUÁRIO: os passarinhos. Pousam no chão, nas cercas, nas placas e nos telhados, ficam por ali e levantam voo quando
   o herói ou um monstro chega perto. Vêm voando de fora, se espalham por todos os terrenos, sem seguir o herói, e às vezes vão embora
   e voltam depois (pedidos do dono). Somem no modo de arrumar e não entram nas construções. ===== */
const PENAS = [
  { corpo: '#3f86d8', asa: '#2b62ad', peito: '#f2924a', barriga: '#fff3df' }, { corpo: '#d8463c', asa: '#a52f2f', peito: '#e8604f', barriga: '#f6b79a' },
  { corpo: '#f4c335', asa: '#5a5148', peito: '#ffd95c', barriga: '#fff2b8' }, { corpo: '#a8743f', asa: '#754c2a', peito: '#e2bd8b', barriga: '#fff1da' }
];
const contPena = matContorno(.011), MEDO = { heroi: 2.7, bicho: 1.9 }, TAM_AVE = .92;
function moldarAve(c) {
  const l = new Lote(); l.semRegiao = 1; const p = l.em(null);
  p(M.liso, bola(.17, 22), 0, .2, 0, c.corpo, [-.25, 0, 0], [.92, .88, 1.25]); p(M.liso, bola(.145, 20), 0, .19, .085, c.peito, null, [.98, .98, 1.05]); p(M.liso, bola(.13, 18), 0, .125, .03, c.barriga, null, [1, .8, 1.25]);
  p(M.liso, bola(.13, 22), 0, .375, .12, c.corpo); p(M.liso, bola(.075, 14), 0, .335, .185, c.barriga, null, [1.15, .75, .9]); p(M.liso, new THREE.ConeGeometry(.036, .1, 6), 0, .36, .285, '#f0a02c', [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) { p(M.liso, bola(.026, 10), s * .076, .395, .218, '#241a22'); p(M.liso, bola(.009, 6), s * .082, .406, .24, '#ffffff'); p(M.liso, cil(.01, .012, .08, 5), s * .055, .03, .02, '#c9772e'); }
  p(M.liso, new THREE.BoxGeometry(.11, .03, .24), 0, .215, -.29, c.asa, [.22, 0, 0]);
  const g = new THREE.Group(); l.fechar(g, contPena); return g.children.map(o => [o.geometry, o.material]);
}
/* a asa sai do ombro para o lado (+x): três fileiras de penas, com a ponta arredondada */
const geoAsa = (() => { const f = new THREE.Shape(); f.moveTo(0, .09); f.quadraticCurveTo(.2, .15, .36, .02); f.quadraticCurveTo(.37, -.05, .29, -.06); f.quadraticCurveTo(.29, -.13, .19, -.12); f.quadraticCurveTo(.17, -.18, .08, -.16); f.lineTo(0, -.11); f.closePath(); const g = new THREE.ExtrudeGeometry(f, { depth: .022, bevelEnabled: false, curveSegments: 5 }); g.rotateX(Math.PI / 2); return g; })();
const moldesAve = PENAS.map(moldarAve), matAsa = PENAS.map(c => new THREE.MeshLambertMaterial({ color: c.asa, side: THREE.DoubleSide }));

/* onde dá para pousar em cada peça: os pontos mais altos dela, longe da fumaça */
const POLEIROS = {}, SEM_POLEIRO = ['flores', 'fonte', 'cristal', ...ARVORES];
function poleirosDe(i) {
  if (SEM_POLEIRO.includes(i.kind)) return []; const k = chaveDe(i); if (POLEIROS[k]) return POLEIROS[k]; const m = molde(i), alto = [];
  const cada = f => { for (const { mat, geo } of m.partes) { if (mat === M.pano || mat === M.luz) continue; const P = geo.attributes.position.array; for (let q = 0; q < P.length; q += 3) if (!m.fumaca.some(s => Math.hypot(P[q] - s.x, P[q + 2] - s.z) < 1)) f(P[q], P[q + 1], P[q + 2]); } };
  let topo = 0; cada((x, y) => { if (y > topo) topo = y; }); cada((x, y, z) => { if (y > topo - .1 && !alto.some(a => Math.hypot(a[0] - x, a[2] - z) < .55) && alto.length < 5) alto.push([x, y, z]); }); return POLEIROS[k] = alto;
}
/* em cima do portal (alturas medidas na cena) */
const DO_LUGAR = [[-1.85, 5.58], [1.85, 5.58], [0, 7.12]].map(([x, y]) => ({ x: S.PORTAL.x + x, y, z: S.PORTAL.z, alto: true }));
const assinatura = i => [i.kind, i.x, i.z, i.turn, i.look?.level, i.look?.style].join();
function poleiros() {
  const l = DO_LUGAR.map(p => ({ ...p })); for (const i of san.items) { if (!i.placed || i.id === mao?.id) continue; const mx = matrizDe(i); for (const p of poleirosDe(i)) { const v = V3(...p).applyMatrix4(mx); l.push({ x: v.x, y: v.y, z: v.z, alto: true, de: i.id, como: assinatura(i) }); } } return l;
}
const chaoServe = (x, z) => dentro(x, z) > 1 && !S.inWater(x, z, .5) && Math.hypot(x - S.PORTAL.x, z - S.PORTAL.z) > 3.8 && !obst.some(([a, b, r]) => Math.hypot(x - a, z - b) < r + .35);
const aindaServe = p => p.alto ? !p.de || san.items.some(i => i.id === p.de && i.placed && assinatura(i) === p.como) : chaoServe(p.x, p.z);
/* o quanto falta para alguém assustar quem está em (x, z); negativo = perto demais */
function sossego(x, z) { let m = Math.hypot(x - estado.x, z - estado.z) - MEDO.heroi; for (const b of bichos) if (b.g && b.g.visible) m = Math.min(m, Math.hypot(x - b.x, z - b.z) - MEDO.bicho - (b.raio || 0)); return m; }

let passarinhos = [], avesFora = true;
function novaAve(i) {
  const n = i % PENAS.length, g = new THREE.Group(), corpo = new THREE.Group(), asas = [1, -1].map(s => { const o = new THREE.Group(), a = new THREE.Mesh(geoAsa, matAsa[n]); a.castShadow = true; o.position.set(s * .115, .26, .05); o.scale.x = s; o.rotation.order = 'YZX'; o.add(a); return o; });
  for (const [geo, mat] of moldesAve[n]) { const m = new THREE.Mesh(geo, mat); m.castShadow = mat !== contPena; corpo.add(m); } corpo.add(...asas); g.add(corpo); g.scale.setScalar(TAM_AVE * rr(.92, 1.08)); cena.add(g);
  return { g, corpo, asas, f: rnd() * 9, x: 0, y: 0, z: 0, rumo: rnd() * 6.28, voo: null, lugar: null, fica: 0, acao: null, prox: 0, abre: 0, longe: 0 };
}
/* sorteia lugares em todos os terrenos abertos e fica com um bom: sossegado e longe dos outros passarinhos */
function escolherLugar(ave) {
  const l = poleiros().sort(() => rnd() - .5).slice(0, 9), terras = S.openLands(san.lands), total = terras.reduce((n, t) => n + t.r * t.r, 0);
  for (let i = 0; i < 22; i++) { let q = rnd() * total, t = terras[0]; for (const o of terras) { t = o; if ((q -= o.r * o.r) < 0) break; } const a = rnd() * 6.283, d = Math.sqrt(rnd()) * t.r, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d; if (chaoServe(x, z)) l.push({ x, y: chaoEm(x, z), z, alto: false }); }
  let bom = null, nota = -1e9; for (const p of l) {
    let viz = 9; for (const o of passarinhos) if (o !== ave && o.lugar) viz = Math.min(viz, Math.hypot(o.lugar.x - p.x, o.lugar.z - p.z)); if (viz < .7) continue; const s = sossego(p.x, p.z), n = Math.min(s, 3) * 2 - (s < 1 ? 20 : 0) + viz * .6 - (ave.lugar && Math.hypot(p.x - ave.x, p.z - ave.z) < 3 ? 6 : 0) + (p.alto ? 1.5 : 0) + rnd() * 6;
    if (n > nota) { nota = n; bom = p; }
  } return bom;
}
/* um ponto no céu, para lá das árvores */
function deFora(x, z) { const a = rnd() * 6.283, d = rr(34, 42); return { x: x + Math.cos(a) * d, y: rr(12, 16), z: z + Math.sin(a) * d }; }
function chegar(a) { const p = escolherLugar(a); if (!p) { a.longe = 3; return; } const f = deFora(p.x, p.z); Object.assign(a, { x: f.x, y: f.y, z: f.z, abre: 1 }); a.g.visible = true; a.g.rotation.y = Math.atan2(p.x - f.x, p.z - f.z); partir(a, p, 7); }
function sumir(a, espera) { Object.assign(a, { voo: null, lugar: null, acao: null, longe: espera }); a.g.visible = false; }
function pousar(a, p) { Object.assign(a, { voo: null, lugar: p, x: p.x, y: p.y, z: p.z, fica: rr(12, 34), acao: null, prox: rr(.6, 2.5) }); if (rnd() < .6) a.rumo = rr(-1.3, 1.3); /* quase sempre de frente para quem olha */ }
function voar(a, susto = false) { const embora = rnd() < .35, p = embora ? deFora(a.x, a.z) : escolherLugar(a); if (!p) { a.fica = 2; return; } partir(a, p, susto ? 7.5 : 5.6, embora); }
function partir(a, p, vel, embora = false) {
  const d = Math.hypot(p.x - a.x, p.z - a.z), longe = d > 30; let alto = Math.max(a.y, p.y) + (longe ? .6 : 1.6 + d * .13);
  /* passa por cima das construções e das árvores que estão no caminho */
  for (const i of san.items) { if (!i.placed) continue; const h = (ALTURA[i.kind] || 0) + H(i.x, i.z); if (h < 2) continue; const k = clamp(((i.x - a.x) * (p.x - a.x) + (i.z - a.z) * (p.z - a.z)) / (d * d || 1), 0, 1); if (k > .08 && k < .92 && Math.hypot(a.x + (p.x - a.x) * k - i.x, a.z + (p.z - a.z) * k - i.z) < S.defOf(i.kind).r + .4) alto = Math.max(alto, h + 1.2); }
  a.voo = { k: 0, de: V3(a.x, a.y, a.z), ate: V3(p.x, p.y, p.z), alto, embora, tempo: Math.max(1, (d + (alto - a.y) * .7) / vel), lado: rr(-1, 1) * Math.min(3, d * .2) }; a.lugar = embora ? null : p; a.acao = null;
}
function espantar(a) { voar(a, true); /* os vizinhos se assustam junto */ for (const o of passarinhos) if (o !== a && !o.voo && Math.hypot(o.x - a.x, o.z - a.z) < 2.2) o.fica = Math.min(o.fica, rr(.08, .35)); }
const _ida = V3();
function voando(a, dt, t) {
  const v = a.voo; v.k = Math.min(1, v.k + dt / v.tempo); const k = v.k, u = k * k * (3 - 2 * k) * .5 + k * .5, q = 1 - u, topo = (v.alto - (v.de.y + v.ate.y) * .125) / .75, curva = Math.sin(u * Math.PI) * v.lado, dx = v.ate.x - v.de.x, dz = v.ate.z - v.de.z, l = Math.hypot(dx, dz) || 1;
  _ida.set(v.de.x + dx * u - dz / l * curva, q * q * q * v.de.y + 3 * q * u * topo + u * u * u * v.ate.y, v.de.z + dz * u + dx / l * curva); const sobe = (_ida.y - a.y) / Math.max(dt, .001); if (Math.hypot(_ida.x - a.x, _ida.z - a.z) > .002) virarPara(a.g, a.rumo = Math.atan2(_ida.x - a.x, _ida.z - a.z), 1 - Math.exp(-dt * 10)); a.x = _ida.x; a.y = _ida.y; a.z = _ida.z;
  /* bate forte para subir e para frear, e plana um pouco no meio */
  const plana = sobe < .4 && k > .3 && k < .8 && Math.sin(t * 2.1 + a.f) > .1; a.bate = (a.bate || 0) + dt * (plana ? 0 : 30); a.abre += (1 - a.abre) * (1 - Math.exp(-dt * 16)); a.asa = plana ? .18 : Math.sin(a.bate) * .95 + .15; a.corpo.rotation.x += ((k > .86 && !v.embora ? -.65 : clamp(-sobe * .09, -.5, .35)) - a.corpo.rotation.x) * (1 - Math.exp(-dt * 9)); a.corpo.position.y = 0;
  if (v.embora) { if (k >= 1) sumir(a, rr(4, 16)); return; } if (k > .55 && k < .9 && sossego(v.ate.x, v.ate.z) < 0) return voar(a, true); if (k >= 1) pousar(a, a.lugar);
}
function pousado(a, dt, t) {
  a.fica -= dt; a.prox -= dt; a.abre += (0 - a.abre) * (1 - Math.exp(-dt * 12)); a.asa = 0; let inclina = 0, pulo = 0;
  if (sossego(a.x, a.z) < 0) return espantar(a); if (a.fica <= 0) return voar(a);
  if (a.prox <= 0 && !a.acao) { const s = rnd(); a.prox = rr(.7, 3); if (a.lugar.alto || s < .3) a.acao = { que: 'olha', k: 0, tempo: .3, rumo: a.rumo + rr(-1.3, 1.3) }; else if (s < .52) a.acao = { que: 'bica', k: 0, tempo: rr(.7, 1.4) }; else { const r = a.rumo + rr(-.8, .8), d = rr(.25, .5), x = a.x + Math.sin(r) * d, z = a.z + Math.cos(r) * d; if (chaoServe(x, z)) a.acao = { que: 'pula', k: 0, tempo: .24, rumo: r, de: [a.x, a.z], ate: [x, z], vezes: 2 + (rnd() * 6 | 0) }; } }
  const c = a.acao; if (c) { c.k = Math.min(1, c.k + dt / c.tempo); if (c.rumo !== undefined) a.rumo = c.rumo; if (c.que === 'bica') inclina = Math.sin(c.k * Math.PI) * (.75 + .3 * Math.sin(t * 17)); if (c.que === 'pula') { a.x = mix(c.de[0], c.ate[0], c.k); a.z = mix(c.de[1], c.ate[1], c.k); a.y = chaoEm(a.x, a.z); pulo = Math.sin(c.k * Math.PI) * .13; }
    if (c.k >= 1) { a.acao = null; if (c.que === 'pula') { a.lugar = { ...a.lugar, x: a.x, y: a.y, z: a.z }; if (c.vezes > 1) { const x = a.x + c.ate[0] - c.de[0], z = a.z + c.ate[1] - c.de[1]; if (chaoServe(x, z)) a.acao = { ...c, k: 0, de: [a.x, a.z], ate: [x, z], vezes: c.vezes - 1 }; } } } }
  virarPara(a.g, a.rumo, 1 - Math.exp(-dt * 12)); a.corpo.rotation.x += (inclina - a.corpo.rotation.x) * (1 - Math.exp(-dt * 20)); a.corpo.position.y = pulo;
}
function cuidarDasAves(dt, t) {
  const fora = Boolean(comodo || arrumando); if (fora) { if (!avesFora) for (const a of passarinhos) a.g.visible = false; avesFora = true; return; }
  const quer = 5 + san.lands.length * 2; while (passarinhos.length < quer) { const a = novaAve(passarinhos.length); passarinhos.push(a); sumir(a, .5 + passarinhos.length * 1.3); }
  /* na volta, quem perdeu o lugar (algo foi mudado ou guardado) ou estava no ar chega voando de novo */
  if (avesFora) { avesFora = false; for (const a of passarinhos) if (a.lugar && !a.voo && aindaServe(a.lugar) && sossego(a.x, a.z) >= 0) a.g.visible = true; else sumir(a, rr(.3, 6)); }
  for (const a of passarinhos) { if (!a.voo && !a.lugar) { if ((a.longe -= dt) <= 0) chegar(a); if (!a.voo) continue; /* sem isto, ele aparecia por um instante no centro, em cima do herói */ } if (a.voo) voando(a, dt, t); else pousado(a, dt, t); a.g.position.set(a.x, a.y, a.z); const f = 1 - a.abre; for (const o of a.asas) { const s = Math.sign(o.scale.x); o.rotation.set(-1.3 * f, s * f * 1.42, s * (a.asa * a.abre - f * .28)); o.scale.set(s * (1 - f * .12), 1, 1 - f * .3); } }
}
aves = cuidarDasAves;
