/* ===== 3. PERSONAGENS =====
   As 51 pessoas são esculturas do dono (gente3d.js, na pasta acima). Aqui fica só o encaixe no mundo. */
/* cria uma pessoa. op: as opções de GENTE3D.pessoa. Quem é "leve" (moradores) não faz sombra de verdade no modo leve: usa a mancha no chão */
function criarPessoa(nome, op = {}) {
  const g = GENTE3D.pessoa(nome, op), u = g.userData;
  if (LEVE && op.leve) { const s = new THREE.Mesh(geoMancha, matMancha); s.position.y = .05; s.scale.setScalar(1.15); g.add(s); u.pessoa.raiz.traverse(o => { if (o.isMesh) o.castShadow = false; }); u.contornos = u.pessoa.raiz.children.filter(o => o.isMesh && o.material.isShaderMaterial); }
  return g;
}
/* anda, corre ou para, com o passo no ritmo do chão. v: metros por segundo. Devolve a passada (cada PI, um pé no chão) */
function passada(g, dt, t, v) { const p = g.userData.pessoa, s = g.scale.x * (p.b.dimensao || 1), corre = v > 2.2 * s ? 1 : 0; p.vel = v / s; return g.userData.anim(dt, t, v < .3 ? 0 : Math.max(.6, v / ((corre ? 4 : 1.5) * s)), corre); }
function manchaEm(g) { if (!g || g.userData.mancha) return; const s = g.userData.mancha = new THREE.Mesh(geoMancha, matMancha); s.position.y = .05; s.scale.setScalar(1.15); g.add(s); }
