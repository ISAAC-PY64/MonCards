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
/* --- o círculo dos portais: o redemoinho pintado (scripts/portal-passagem.mjs), que gira devagar, com estrelas que piscam ---
   Enquanto a pintura não chega (`tem` = 0), vale um azul liso com o centro claro. `luz` e `giro` menores: portal trancado. */
const discoPortal = (luz = 1, giro = 1) => {
  const u = { t: { value: 0 }, arte: { value: null }, tem: { value: 0 }, luz: { value: luz }, giro: { value: giro } };
  new THREE.TextureLoader().load('../art/icones/portal-disco.webp?v=1', tx => { tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; u.arte.value = tx; u.tem.value = 1; }, undefined, () => {});
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 v;uniform float t,tem,luz,giro;uniform sampler2D arte;
vec3 pega(float a,float k){float s=sin(a),c=cos(a);return texture2D(arte,mat2(c,-s,s,c)*v*k*.5+.5).rgb;}
void main(){float r=length(v),g=t*giro;vec3 c=mix(vec3(.1,.55,1.),vec3(.01,.06,.35),smoothstep(0.,1.,r));
if(tem>.5){c=pega(g*.42,.84);c=c*1.12+vec3(0.,.008,.03);}
c+=vec3(.75,.97,1.)*smoothstep(.2,0.,r)*(.25+.1*sin(g*2.1));c+=vec3(.2,.75,1.)*smoothstep(.86,1.,r)*.4;
gl_FragColor=vec4(c*luz,.98*smoothstep(1.,.965,r));
#include <colorspace_fragment>
}` });
};
