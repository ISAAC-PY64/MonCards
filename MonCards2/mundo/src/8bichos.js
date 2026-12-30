/* ===== 8e. MONSTROS NO MUNDO: usado pela Jornada e pelo Santuário =====
   Esculpido, se já existe, ou a arte do jogo recortada em pé */
const EM_3D = { Ignis: 'Ignis', Magmor: 'Magmor', Aquilo: 'Draquilo', 'Nébulo': 'Nebulus', Sylvi: 'Sylvi', Bronti: 'Bronti', Voltik: 'Voltik', Zaptor: 'Zaptor', Terrak: 'Terrak', Granito: 'Granoton', Glacius: 'Glacius', Cryon: 'Cryon', Polektor: 'Polektor', Costantheon: 'Costantheon', GranitoNormal: 'Granito' }, ESCULT = {};
/* { id, arte, olha, tamanho }: "tamanho" é o mesmo ajuste por espécie das batalhas */
async function criarBicho(o, chefe) {
  if (o.id === 'Boneco') { const b = criarMonstro('Boneco'); b.g.scale.setScalar(1.3); b.altura *= 1.3; return b; }
  const nome = EM_3D[o.id]; if (nome) try { let d = ESCULT[nome]; if (!d) { const r = await fetch('esculturas/' + nome + '.json'); if (!r.ok) throw r.status; d = await r.json(); await folga(); } ESCULT[nome] = d; /* aqui, e não antes: a região pode ter trocado durante a espera */ const b = criarMonstro(nome), K = PELES[nome]; await K.arte; /* a pintura pronta antes de aparecer */ K.g.computeBoundingBox(); b.largo = (K.g.boundingBox.max.x - K.g.boundingBox.min.x) * 1.3; b.g.scale.setScalar(chefe ? 2.6 : 1.3); b.altura *= chefe ? 2.6 : 1.3; return b; } catch (e) { console.warn('Sem a escultura de ' + nome, e); }
  return recorte(o, chefe);
}
async function recorte(o, chefe) {
  const im = new Image(); im.src = o.arte; await im.decode(); const N = 256, k = N / Math.max(im.width, im.height), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); const x = cv.getContext('2d', { willReadFrequently: true }); if (o.olha === 'left') { x.translate(cv.width, 0); x.scale(-1, 1); } x.drawImage(im, 0, 0, cv.width, cv.height);
  const px = x.getImageData(0, 0, cv.width, cv.height).data; let a = cv.width, b = 0, t = cv.height, c = 0; for (let j = 0; j < cv.height; j++) for (let i = 0; i < cv.width; i++) if (px[(j * cv.width + i) * 4 + 3] > 40) { a = Math.min(a, i); b = Math.max(b, i); t = Math.min(t, j); c = Math.max(c, j); }
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const s = (o.id === '?' ? (chefe ? 3 : 2.1) : chefe ? 6 : 2.5 * Math.sqrt(o.tamanho || 1)) / Math.sqrt(Math.max(1, (c - t) * (b - a))), alto = (c - t) * s, g = new THREE.Group(), m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, alphaTest: .3, fog: false })); m.center.set((a + b) / 2 / cv.width, 1 - c / cv.height); m.scale.set(cv.width * s, cv.height * s, 1); m.renderOrder = 21;
  const som = new THREE.Mesh(geoMancha, matMancha), w = (b - a) * s * .95; som.scale.set(w, 1, w * .5); som.position.y = .06; g.add(som, m); let f = rnd() * 6; const q = { g, v: 0, altura: alto, largo: w, anima(dt, t) { f += dt * 9 * q.v; m.position.y = Math.abs(Math.sin(f)) * .22 * q.v + Math.sin(t * 1.8 + f) * .025; m.material.rotation = Math.sin(f) * .05 * q.v; } }; return q;
}
