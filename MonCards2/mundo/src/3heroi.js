/* ===== 3. PERSONAGENS ===== */
const ROSTOS = {}, rostoDe = o => { const k = [o.heroi, o.pele, o.olho, o.fechado, o.sardas, o.barba, o.longo, o.sobr, o.cabelo].join(); return ROSTOS[k] || (ROSTOS[k] = rosto(o)); };
function rosto(o) {
  const T = o.heroi ? 512 : 192; return tela(T, T, (g, W) => { g.scale(T / 1024, T / 1024); W = 1024;
    g.fillStyle = o.pele; g.fillRect(0, 0, W, W);
    const c = 512;
    for (const s of [-1, 1]) { const q = g.createRadialGradient(c + s * 172, 610, 6, c + s * 172, 610, 62); q.addColorStop(0, 'rgba(255,120,100,.42)'); q.addColorStop(1, 'rgba(255,120,100,0)'); g.fillStyle = q; g.fillRect(0, 0, W, W); }
    for (const s of [-1, 1]) {
      g.save(); g.translate(c + s * 121, 540); g.scale(s * 1.3, 1.36);
      if (o.fechado) { g.strokeStyle = '#3a1f1c'; g.lineWidth = 13; g.lineCap = 'round'; g.beginPath(); g.moveTo(-46, 8); g.quadraticCurveTo(2, 34, 52, 4); g.stroke(); }
      else {
        g.save(); g.beginPath(); g.moveTo(-46, 12); g.bezierCurveTo(-40, -52, 30, -62, 52, -14); g.bezierCurveTo(54, 40, 20, 60, -8, 58); g.bezierCurveTo(-34, 56, -46, 36, -46, 12); g.closePath(); g.fillStyle = '#fffdf8'; g.fill(); g.clip();
        g.fillStyle = 'rgba(120,130,170,.35)'; g.fillRect(-60, -62, 130, 34);
        const ir = g.createLinearGradient(0, -48, 0, 56); ir.addColorStop(0, o.olho[0]); ir.addColorStop(1, o.olho[1]); g.fillStyle = ir; g.beginPath(); g.ellipse(2, 4, 37, 49, 0, 0, 7); g.fill();
        g.strokeStyle = '#1b2036'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#151a2e'; g.beginPath(); g.ellipse(2, 2, 15, 22, 0, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(4, 32, 18, 9, 0, 0, 7); g.fill();
        g.restore(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-10 * s, -18, 11, 14, 0, 0, 7); g.fill(); g.beginPath(); g.arc(14 * s, 20, 6, 0, 7); g.fill();
        g.strokeStyle = '#3a1f1c'; g.lineCap = 'round'; g.lineWidth = 15; g.beginPath(); g.moveTo(-47, 6); g.bezierCurveTo(-38, -54, 30, -64, 56, -12); g.stroke(); if (o.longo) { g.lineWidth = 9; g.beginPath(); g.moveTo(52, -20); g.lineTo(68, -30); g.stroke(); }
        g.lineWidth = 5; g.beginPath(); g.moveTo(-10, 60); g.quadraticCurveTo(22, 60, 42, 38); g.stroke();
      }
      g.strokeStyle = o.sobr; g.lineWidth = o.longo ? 13 : 18; g.lineCap = 'round'; g.beginPath(); g.moveTo(-40, -76); g.quadraticCurveTo(6, -100, 60, -72); g.stroke(); g.restore();
    }
    g.fillStyle = 'rgba(200,110,80,.55)'; g.beginPath(); g.ellipse(c + 2, 622, 12, 5, 0, 0, 7); g.fill(); g.translate(0, 14);
    g.strokeStyle = '#7a3029'; g.lineWidth = 9; g.lineCap = 'round';
    g.fillStyle = '#a8403a'; g.beginPath(); g.moveTo(c - 44, 658); g.quadraticCurveTo(c, 676, c + 44, 656); g.quadraticCurveTo(c + 8, 712, c - 44, 658); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(c - 34, 662); g.quadraticCurveTo(c, 676, c + 34, 660); g.lineTo(c + 26, 672); g.quadraticCurveTo(c, 684, c - 26, 672); g.fill();
    g.beginPath(); g.moveTo(c - 50, 654); g.quadraticCurveTo(c, 678, c + 50, 652); g.stroke();
    g.translate(0, -14); if (o.sardas) { g.fillStyle = 'rgba(190,105,60,.6)'; for (const [a, b] of [[-150, 590], [-128, 606], [-172, 608], [150, 590], [128, 606], [172, 608]]) { g.beginPath(); g.arc(c + a, b, 6, 0, 7); g.fill(); } }
  }, false);
}
const contHeroi = matContorno(.0085, '#2c1a28'), contGente = matContorno(.011, '#33202b');
function criarPessoa(o) {
  o = Object.assign({ pele: '#ffd2ab', cabelo: '#7a4322', mecha: '#b56c33', sobr: '#5c3018', olho: ['#1f7a5c', '#6fe0a0'], tunica: '#234a92', tunica2: '#16336b', calca: '#6d4b36', bota: '#5a3522', manga: '#fff3da', ouro: '#f2bd45', lenco: '#f2bd45' }, o);
  const raiz = new THREE.Group(), J = {}, cont = o.heroi ? contHeroi : contGente;
  const junta = (n, pai, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); (pai ? J[pai] : raiz).add(g); J[n] = g; return g; };
  junta('quadril', null, 0, .82, 0); junta('tronco', 'quadril', 0, .06, 0); junta('cabeca', 'tronco', 0, .5, 0);
  for (const [s, k] of [['E', 1], ['D', -1]]) { junta('braco' + s, 'tronco', k * .185, .4, 0); junta('ante' + s, 'braco' + s, 0, -.25, 0); junta('coxa' + s, 'quadril', k * .088, -.02, 0); junta('canela' + s, 'coxa' + s, 0, -.37, 0); junta('pe' + s, 'canela' + s, 0, -.36, 0); }
  const parte = (n, f) => { const L = new Lote(); L.semRegiao = 1; f(L.em(null)); L.fechar(J[n], cont); };
  const L = M.liso;
  parte('quadril', p => {
    p(L, torno([[.0, .1], [.135, .1], [.15, .04], [.165, -.04], [.2, -.16], [.215, -.2], [.205, -.205], [.0, -.12]], 20), 0, 0, 0, o.tunica, null, [1, 1, .8]);
    p(L, torno([[.2, -.15], [.222, -.205], [.212, -.215], [.19, -.2]], 20), 0, .001, 0, o.ouro, null, [1.015, 1, .825]);
    p(L, torno([[.148, .09], [.162, .08], [.166, .035], [.156, .025]], 20), 0, 0, 0, '#6b3f24', null, [1, 1, .82]);
    p(L, caixa(.062, .06, .02), 0, .057, .135, o.ouro); p(L, caixa(.034, .032, .024), 0, .057, .137, '#6b3f24');
    p(L, bola(.055, 10), .15, .0, .07, '#8a5530', [0, .7, 0], [1, 1.1, .7]); p(L, caixa(.07, .03, .06), .152, .035, .072, '#6b3f24', [0, .7, 0]);
  });
  parte('tronco', p => {
    p(L, torno([[0, .47], [.05, .465], [.13, .44], [.17, .39], [.172, .3], [.152, .16], [.142, .06], [.148, 0], [0, 0]], 22), 0, 0, 0, o.tunica, null, [1, 1, .74]);
    if (o.avental) p(L, torno([[.178, .3], [.158, .16], [.15, .02], [.2, -.22]], 20), 0, 0, .012, o.avental, null, [.93, 1, .78]);
    else { const fx = (a, e) => new THREE.LatheGeometry([[.148, 0], [.142, .06], [.152, .16], [.172, .3], [.17, .39], [.13, .44]].map(q => new THREE.Vector2(q[0] * e, q[1])), 4, -a, a * 2); p(L, fx(.22, 1.02), 0, 0, 0, o.ouro, null, [1, 1, .74]); p(L, fx(.13, 1.035), 0, 0, 0, o.tunica2, null, [1, 1, .74]); }
    p(L, cil(.052, .06, .1, 12), 0, .5, 0, o.pele);
    if (o.lenco) { p(L, new THREE.TorusGeometry(.082, .038, 8, 18), 0, .472, .006, o.lenco, [1.45, 0, 0], [1.08, .95, 1]); p(L, new THREE.TorusGeometry(.088, .026, 8, 18), 0, .445, .014, o.lenco, [1.3, .1, 0], [1.1, .95, 1]); p(L, bola(.036, 8), .05, .44, .09, o.lenco); }
    if (o.heroi) {
      // mochila de couro com cobertor enrolado
      const b = '#a5673a', e = '#7a4526'; const ov = new THREE.SphereGeometry(1, 18, 12), q = ov.attributes.position; for (let i = 0; i < q.count; i++) { const v = V3().fromBufferAttribute(q, i), f = a => Math.sign(a) * Math.pow(Math.abs(a), .5); q.setXYZ(i, f(v.x), f(v.y), f(v.z)); } ov.computeVertexNormals();
      p(L, ov, 0, .235, -.205, b, null, [.125, .135, .068]); p(L, ov, 0, .32, -.212, e, [.1, 0, 0], [.132, .06, .078]); p(L, ov, 0, .185, -.272, '#b87643', null, [.075, .058, .024]);
      for (const s of [-1, 1]) { p(L, ov, s * .135, .19, -.2, '#8f5630', null, [.03, .06, .042]); p(L, caixa(.022, .13, .012), s * .06, .27, -.29, '#5a3220', [.08, 0, 0]); p(L, caixa(.03, .026, .016), s * .06, .235, -.298, o.ouro); p(L, tubo([[s * .1, .38, -.13], [s * .115, .46, -.02], [s * .11, .4, .115], [s * .12, .24, .13], [s * .15, .13, .02], [s * .13, .12, -.12]], () => .016, 14, 6), 0, 0, 0, '#7a4526'); }
      p(L, cil(.052, .052, .29, 14), 0, .425, -.215, '#f3e2bd', [0, 0, Math.PI / 2]); for (const s of [-1, 1]) { p(L, cil(.056, .056, .024, 14), s * .075, .425, -.215, '#7a4526', [0, 0, Math.PI / 2]); p(L, new THREE.TorusGeometry(.028, .007, 5, 12), s * .146, .425, -.215, '#cdae78', [0, Math.PI / 2, 0]); }
      p(M.luz, cil(.018, .018, .035, 8), -.165, .1, -.2, '#ffe28a'); for (const y of [.08, .122]) p(L, cil(.024, .024, .01, 8), -.165, y, -.2, o.ouro); p(L, tubo([[-.165, .127, -.2], [-.16, .16, -.2], [-.14, .18, -.2]], () => .004, 4, 5), 0, 0, 0, o.ouro);
      p(L, cil(.03, .03, .012, 12), -.075, .375, .118, o.ouro, [1.3, 0, 0]); p(M.luz, bola(.014, 8), -.075, .377, .126, '#6fd8ff');
    }
  });
  for (const [s, k] of [['E', 1], ['D', -1]]) {
    parte('braco' + s, p => { p(L, bola(.064, 12), k * .004, -.01, 0, o.manga, null, [1, 1.05, 1]); p(L, torno([[0, .02], [.05, .015], [.064, -.04], [.066, -.14], [.058, -.23], [.046, -.27], [0, -.275]], 14), 0, 0, 0, o.manga); if (!o.simples) p(L, torno([[.02, .06], [.066, .035], [.078, -.02], [.074, -.05], [.06, -.045]], 14), k * .004, 0, 0, o.tunica); });
    parte('ante' + s, p => {
      p(L, torno([[0, .03], [.046, .02], [.056, -.02], [.048, -.06], [.036, -.08]], 12), 0, 0, 0, o.manga); p(L, torno([[.03, -.05], [.045, -.06], [.041, -.13], [.036, -.19], [.03, -.195]], 12), 0, 0, 0, o.simples ? o.pele : '#7a4526');
      if (!o.simples) for (const y of [-.075, -.18]) p(L, new THREE.TorusGeometry(y < -.1 ? .038 : .045, .007, 6, 14), 0, y, 0, o.ouro, [Math.PI / 2, 0, 0]);
      p(L, bola(.04, 10), 0, -.225, .004, o.pele, null, [.72, 1.05, 1]); p(L, bola(.03, 8), 0, -.262, .014, o.pele, null, [.7, 1.1, 1]); p(L, bola(.014, 7), -k * .012, -.222, .042, o.pele, [.5, 0, 0], [1, 1.9, 1]);
    });
    parte('coxa' + s, p => p(L, torno([[0, .06], [.07, .04], [.09, -.03], [.084, -.16], [.068, -.3], [.06, -.38], [0, -.4]], 14), 0, 0, 0, o.calca));
    parte('canela' + s, p => { p(L, torno([[0, .04], [.058, .03], [.064, -.03], [.058, -.1], [0, -.12]], 14), 0, 0, 0, o.calca); p(L, torno([[.05, -.07], [.074, -.075], [.077, -.125], [.066, -.13], [.066, -.2], [.054, -.31], [.054, -.38], [0, -.39]], 14), 0, 0, 0, o.bota); p(L, torno([[.06, -.062], [.08, -.07], [.083, -.12], [.07, -.128]], 14), 0, 0, 0, o.simples ? '#4a2c1e' : '#c58b55'); if (!o.simples) { p(L, cil(.064, .062, .024, 14), 0, -.25, 0, '#3f2417'); p(L, caixa(.03, .03, .012), 0, -.25, .064, o.ouro); } });
    parte('pe' + s, p => { p(L, bola(.06, 12), 0, -.035, .05, o.bota, null, [.98, .78, 1.75]); p(L, bola(.06, 12), 0, -.062, .048, '#33201a', null, [1.05, .32, 1.82]); });
  }
  // cabeça
  const R = .178, hg = new THREE.SphereGeometry(R, o.heroi ? 40 : 22, o.heroi ? 30 : 16), hp = hg.attributes.position, hu = hg.attributes.uv;
  for (let i = 0; i < hp.count; i++) {
    const v = V3().fromBufferAttribute(hp, i).normalize(), th = Math.acos(clamp(v.z, -1, 1)), q = Math.hypot(v.x, v.y) || 1; hu.setXY(i, .5 + v.x / q * th / Math.PI * 1.0, .5 + v.y / q * th / Math.PI * 1.0);
    const b = smooth(.05, -.95, v.y); let x = v.x * (1 - .25 * b * (.6 + .4 * Math.max(0, v.z))) * .98, y = v.y * (1 + .03 * b), z = v.z * (1 - .06 * b) * .98; if (v.z > .2) z -= .035 * smooth(.35, .9, v.z) * (1 - b); z += .075 * Math.exp(-(v.x * v.x + (v.y + .3) ** 2) / .0045) + .025 * Math.exp(-(v.x * v.x * .5 + (v.y + .82) ** 2) / .03) * (v.z > 0 ? 1 : 0);
    hp.setXYZ(i, x * R, y * R, z * R);
  }
  hg.computeVertexNormals(); hg.setAttribute('sn', hg.attributes.normal.clone());
  const tA = rostoDe(o), tF = rostoDe(Object.assign({}, o, { fechado: 1 })), mr = new THREE.MeshToonMaterial({ map: tA, gradientMap: degrau, emissive: C('#fff'), emissiveMap: tA, emissiveIntensity: .36 }), cab = new THREE.Mesh(hg, mr), CY = .185;
  cab.position.y = CY; cab.castShadow = true; J.cabeca.add(cab); const cc = new THREE.Mesh(hg, cont); cc.position.y = CY; J.cabeca.add(cc);
  parte('cabeca', p => {
    for (const s of [-1, 1]) { p(L, bola(.042, 10), s * .172, CY - .022, -.004, o.pele, [0, s * .5, 0], [.45, 1, .75]); }
    const cor = C(o.cabelo), cor2 = C(o.mecha), pinta = (g, esc = 0) => { const c = [], uv = g.attributes.uv, q = new THREE.Color(); for (let i = 0; i < uv.count; i++) { const t = uv.getY(i); q.copy(cor).lerp(cor2, smooth(.3, 1, t) * .9 * (1 - esc)); c.push(q.r, q.g, q.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
    const calota = new THREE.SphereGeometry(R * 1.07, sg(26), sg(18), 0, Math.PI * 2, 0, Math.PI * .72), kp = calota.attributes.position;
    for (let i = 0; i < kp.count; i++) { let x = kp.getX(i), y = kp.getY(i), z = kp.getZ(i); if (z > .02) { const l = .055 + z * .25; if (y < l) { y = Math.max(y, l); z = Math.min(z, .1); x *= .98; } } kp.setXYZ(i, x, y, z); }
    calota.computeVertexNormals(); p(L, pinta(calota, .9), 0, CY + .006, -.004);
    // mechas: [azimute, altura inicial, comprimento, raio, abertura, queda]
    const mecha = (az, el, comp, r, sai, cai, vira = 0) => {
      const pt = t => { const e = el - comp * t / R, z = az + vira * t / (R * Math.max(.45, Math.cos(e))), r = R * 1.0 + .012 * Math.sin(t * 3) + sai * t * t; return [Math.sin(z) * Math.cos(e) * r, Math.sin(e) * r - cai * t * t, Math.cos(z) * Math.cos(e) * r]; };
      p(L, pinta(tubo([0, .33, .67, 1].map(pt), x => r * (.55 + .75 * x * 1.6 * (1 - x)) * Math.pow(1 - x, .55) * 1.25, 11, 8, 1)), 0, CY, 0);
    };
    if (o.careca) return;
    const n = o.longo ? 1.75 : 1;
    if (!o.longo) { // cabelo curto espetado, com volume
      for (let i = 0; i < 9; i++) mecha(Math.PI + (i - 4) * .34, -.05, .1 + .025 * (i % 2), .046, .028, .015, (i - 4) * -.006);
      for (let i = 0; i < 9; i++) mecha(Math.PI + (i - 4) * .4 + .12, .42 + .1 * (i % 2), .17 + .03 * (i % 3), .054, .1, -.02, ((i % 3) - 1) * .045);
      for (let i = 0; i < 7; i++) mecha(Math.PI + (i - 3) * .52, .95 + .1 * (i % 2), .2 + .03 * (i % 2), .056, .125, -.05, ((i % 2) - .5) * .08);
      for (const q of [-1, 1]) { mecha(q * 1.5, .5, .2, .048, .036, -.005, q * -.05); mecha(q * 1.85, .25, .16, .044, .034, 0, q * -.04); mecha(q * 1.24, .42, .135, .034, .014, 0, q * .01); mecha(q * 1.45, .95, .2, .05, .095, -.035, q * -.06); }
      // franja: repartida, caindo em pontas até a sobrancelha
      for (const [az, el, c, r, v] of [[-1.02, .95, .2, .042, -.012], [-.72, 1, .172, .043, -.03], [-.42, 1.04, .165, .042, -.04], [-.12, 1.06, .172, .04, -.045], [.16, 1.08, .15, .036, .035], [.42, 1.04, .165, .042, .045], [.74, 1, .172, .043, .035], [1.02, .95, .2, .042, .012]]) mecha(az, el, c, r, .034, 0, v);
      // topete e fios soltos no alto
      for (const [az, el, c, r, sai, sobe, v] of [[.5, 1.3, .17, .046, .07, -.045, .1], [-.5, 1.3, .17, .046, .066, -.04, -.09], [2.2, 1.25, .18, .05, .12, -.09, .06], [-2.1, 1.28, .18, .05, .11, -.085, -.05], [3.1, 1.35, .2, .048, .14, -.11, .03]]) mecha(az, el, c, r, sai, sobe, v);
    } else {
      for (let i = 0; i < 11; i++) mecha(Math.PI + (i - 5) * .3, .3, .3 * n, .058, .03, .06, ((i % 3) - 1) * .03);
      for (let i = 0; i < 8; i++) mecha(Math.PI + (i - 3.5) * .42, .9, .24, .06, .04, 0, 0);
      for (const s of [-1, 1]) { mecha(s * 1.35, .6, .34, .042, .03, .04, 0); for (const a of [.2, .5, .85]) mecha(s * a, 1.05, .2, .045, .038, 0, s * .06); }
    }
    if (o.chapeu) { p(L, torno([[0, .15], [.07, .15], [.12, .1], [.15, 0], [.33, -.035], [.335, -.05], [.14, -.03], [0, -.02]], 22), 0, CY + .1, -.01, o.chapeu, [-.12, 0, 0]); p(L, torno([[.142, .045], [.158, .0], [.15, -.004]], 22), 0, CY + .1, -.01, '#b8322f', [-.12, 0, 0]); }
    if (o.barba) p(L, new THREE.SphereGeometry(R * 1.03, 18, 12, 0, Math.PI * 2, Math.PI * .66, Math.PI * .34), 0, CY - .012, .006, o.cabelo, null, [.72, 1.1, .93]);
  });
  // capa curta e pontas do lenço (balançam com o vento)
  if (o.heroi || o.capa) {
    const nx = 14, ny = 10, faz = (w, h, cor, borda) => { const g = new THREE.PlaneGeometry(1, 1, w, h), c = [], a = C(cor), b = C(borda), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = 1 - uv.getY(i), q = v > .9 || u < .05 || u > .95 ? b : a; c.push(q.r, q.g, q.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
    const capa = new THREE.Mesh(faz(nx, ny, o.capa || '#2b5cc0', o.capaBorda || o.ouro), M.pano); capa.castShadow = true; J.tronco.add(capa);
    const pt = (o.heroi ? [0, 1] : []).map(() => { const m = new THREE.Mesh(faz(3, 8, o.lenco, '#d9962b'), M.pano); m.castShadow = true; J.tronco.add(m); return m; });
    raiz.userData.pano = (t, v) => {
      const p = capa.geometry.attributes.position, sopro = .05 + v * .17;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const b = j / ny, a = (i / nx * 2 - 1), ang = a * (1.32 + .1 * b), r = .196 + b * .07, ond = Math.sin(a * 7 + 1) * .016 * b + Math.sin(t * (3 + v * 5) - b * 3.2 + a * 1.5) * (.012 + .03 * v) * b;
        const tras = Math.max(0, Math.cos(ang)); p.setXYZ(j * (nx + 1) + i, Math.sin(ang) * r * (1 + .1 * b), .455 - .035 * a * a - b * (.52 - v * .05), -Math.cos(ang) * r * .82 - (tras * .055 + sopro * b * b) * (.5 + tras * .6) - ond - .012);
      }
      p.needsUpdate = true; capa.geometry.computeVertexNormals();
      pt.forEach((m, k) => { const q = m.geometry.attributes.position; for (let j = 0; j <= 8; j++) for (let i = 0; i <= 3; i++) { const b = j / 8, s = (i / 3 - .5) * .07 * (1 + b * .7); q.setXYZ(j * 4 + i, .06 + k * .05 + b * (.05 + k * .05) + Math.sin(t * 6 - b * 5 + k) * .03 * b * (.4 + v), .5 - b * (.24 - v * .17) + s * .8 + Math.cos(t * 5 - b * 4 + k) * .025 * b, -.11 - b * (.12 + v * .22) - k * .02 + s * .3); } q.needsUpdate = true; m.geometry.computeVertexNormals(); });
    };
  }
  // animação
  let f = rnd() * 6, pisca = 2;
  raiz.userData.anim = (dt, t, v, corre = 0) => { // v: 0 parado, 1 andando
    f += dt * mix(5.9, 9.2, corre) * v; const s = Math.sin(f), c = Math.cos(f), A = v * mix(.52, .7, corre), res = Math.sin(t * 1.9 + raiz.id);
    J.quadril.position.y = .82 - v * .012 + Math.abs(c) * v * mix(.03, .06, corre) - v * .018; J.quadril.rotation.y = s * .1 * v; J.quadril.rotation.z = c * .035 * v;
    J.tronco.rotation.set(.03 * v + corre * .17 + res * .012, -s * .2 * v, -c * .03 * v); J.tronco.scale.setScalar(1 + res * .006 * (1 - v));
    J.cabeca.rotation.set(-corre * .1 + Math.sin(t * .7) * .03, s * .1 * v + (1 - v) * Math.sin(t * .45 + raiz.id) * .3, 0);
    for (const [q, k] of [['E', 1], ['D', -1]]) {
      const sk = s * k, ck = c * k; J['coxa' + q].rotation.set(-sk * A - .04 * v - corre * .12, 0, k * .025); J['canela' + q].rotation.x = v * (.1 + Math.max(0, ck) * mix(.95, 1.6, corre)); J['pe' + q].rotation.x = v * (sk * .22 - .05) - .0;
      J['braco' + q].rotation.set(sk * A * .85 + res * .02, 0, k * (.13 + .04 * (1 - v) + corre * .06)); J['ante' + q].rotation.x = -.18 - v * .22 - corre * .95 - Math.max(0, -sk) * v * .25;
    }
    if (raiz.userData.festa) { const w = raiz.userData.festa; J.bracoD.rotation.z = mix(J.bracoD.rotation.z, -2.7, w); J.bracoE.rotation.z = mix(J.bracoE.rotation.z, 2.7, w); J.quadril.position.y += Math.abs(Math.sin(t * 7)) * .12 * w; }
    if (o.gesto === 'aceno') { const w = raiz.userData.perto || 0; J.bracoD.rotation.z = mix(J.bracoD.rotation.z, -2.5, w); J.anteD.rotation.x = mix(J.anteD.rotation.x, 0, w); J.anteD.rotation.z = Math.sin(t * 8) * .4 * w; }
    if (o.gesto === 'varrer') { for (const q of 'ED') { J['braco' + q].rotation.x = -.6 + Math.sin(t * 2.4) * .16; J['ante' + q].rotation.x = -.7; } J.tronco.rotation.y = Math.sin(t * 2.4) * .22; }
    pisca -= dt; const fe = pisca < .12; if (pisca < 0) pisca = rr(2, 5); if (mr.map !== (fe ? tF : tA)) mr.map = fe ? tF : tA;
    if (raiz.userData.pano) raiz.userData.pano(t, v * mix(.55, 1, corre));
    return f;
  };
  raiz.userData.J = J; raiz.userData.enfeite = (n, f) => { const l = new Lote(); l.semRegiao = 1; f(l.em(null)); l.fechar(J[n], cont); }; return raiz;
}
