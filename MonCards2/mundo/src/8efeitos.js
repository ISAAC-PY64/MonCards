/* ===== 8d. EFEITOS: partículas soltas (água da fonte, faíscas do ferreiro, festa ao concluir uma parada, golpes e poderes da luta) ===== */
const MAXP = LEVE ? 260 : 420, _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), CIMA = V3(0, 1, 0);
const particulas = (() => {
  const m = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ fog: false }), MAXP), l = Array.from({ length: MAXP }, () => ({ v: 0 })); m.frustumCulled = false; m.setColorAt(0, C('#fff')); cena.add(m); let i = 0;
  _m4.makeScale(0, 0, 0); for (let k = 0; k < MAXP; k++) m.setMatrixAt(k, _m4);
  return {
    solta(p, vel, cor, o = {}) { const q = l[i]; q.p = p.clone(); q.vel = vel; q.v = q.V = o.vida || .7; q.g = o.g ?? -6; q.tam = o.tam || .07; q.at = o.atrito || 1.5; q.lon = o.lon || 1; m.setColorAt(i, C(cor)); m.instanceColor.needsUpdate = true; i = (i + 1) % MAXP; },
    passo(dt) {
      let vivo = false; for (let k = 0; k < MAXP; k++) { const q = l[k]; if (q.v <= 0) continue; vivo = true; q.v -= dt; if (q.v <= 0) _m4.makeScale(0, 0, 0); else { q.vel.y += q.g * dt; q.vel.multiplyScalar(Math.max(0, 1 - q.at * dt)); q.p.addScaledVector(q.vel, dt); const s = q.tam * Math.min(1, q.v / q.V * 1.8); _q.setFromUnitVectors(CIMA, _dir.copy(q.vel).normalize()); _m4.compose(q.p, _q, _dir.set(s, s * q.lon, s)); } m.setMatrixAt(k, _m4); }
      m.visible = vivo; if (vivo) m.instanceMatrix.needsUpdate = true;
    }
  };
})();
const _dir = V3();
const jorro = (p, n, cores, vel, o = {}) => { for (let i = 0; i < n; i++) { const a = rnd() * 6.283, b = rr(.1, 1), v = V3(Math.cos(a) * Math.sqrt(1 - b * b * .8), b, Math.sin(a) * Math.sqrt(1 - b * b * .8)).multiplyScalar(vel * rr(.4, 1)); particulas.solta(p.clone(), v, pick(cores), Object.assign({}, o, { tam: (o.tam || .09) * rr(.6, 1.4) })); } };
