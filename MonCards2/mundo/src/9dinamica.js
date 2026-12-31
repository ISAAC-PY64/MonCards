/* ===== 9c. A LUTA DINÂMICA =====
   Pedido do dono (31/12/2026): os dois que lutam se movimentam sozinhos. Entra depois de 9luta.js e só troca a movimentação: quem bate,
   quanto dano e quem vence continuam vindo de rules/live.js. Continua um contra um; quem espera fica atrás, no lugar de sempre. Com
   movimento reduzido, vale a luta parada de 9luta.js. Lugares em metros, na arena: u para a frente (do meu lado para o do adversário), d para o lado. */
/* jeito de cada tipo de monstro: velocidade, quanto espera entre um movimento e outro, distância que gosta de manter e como ataca */
const DIN_JEITO = {
  'Ágil': { vel: 5.6, pausa: [.12, .45], longe: 3.1, volta: 1.5, golpe: 'curva' }, Atacante: { vel: 4.6, pausa: [.2, .7], longe: 2.9, volta: 1.1, golpe: 'reto' },
  Equilibrado: { vel: 4, pausa: [.3, .9], longe: 3.4, volta: 1.1, golpe: 'reto' }, Suporte: { vel: 3.7, pausa: [.3, .9], longe: 4.6, volta: 1.2, golpe: 'longe' }, Defensivo: { vel: 2.9, pausa: [.5, 1.2], longe: 3, volta: .7, golpe: 'peso' }
};
const DIN_PAPEL = { Ignis: 'Atacante', Magmor: 'Defensivo', Aquilo: 'Ágil', 'Nébulo': 'Suporte', Sylvi: 'Suporte', Bronti: 'Defensivo', Voltik: 'Ágil', Zaptor: 'Atacante', Terrak: 'Equilibrado', Granito: 'Defensivo', Glacius: 'Atacante', Cryon: 'Suporte', Polektor: 'Atacante', Costantheon: 'Equilibrado', GranitoNormal: 'Defensivo' };
{
  const P = Luta3D.prototype, antes = Object.fromEntries(['arruma', 'entrada', 'passo', 'camera', 'podar', 'olha'].map(n => [n, P[n]])), liga = l => !reduz && l.vis;
  const jeito = v => DIN_JEITO[DIN_PAPEL[v.q.id]] || DIN_JEITO.Equilibrado, ehAtivo = (l, v) => l.ativos[v.L] === v.i, rivalDe = (l, v) => l.vis[1 - v.L][l.ativos[1 - v.L]], _m = V3(), _r = V3();
  const banco = (l, v) => { const b = l.vis[v.L].map((_, k) => k).filter(k => k !== l.ativos[v.L]).indexOf(v.i); return v.L ? [[6, 1.7], [6.7, -.6]][b] : [[-5.5, -1.35], [-6.4, -3.2]][b]; };
  const inicio = (l, v) => (ehAtivo(l, v) ? (v.L ? [l.chefe ? 4.6 : 2.9, -.35] : [-2.4, .35]) : banco(l, v));
  /* até onde cada lado anda: os dois se misturam no meio, mas o meu fica mais perto da câmera e ninguém sai do gramado da luta */
  const cerca = (l, v) => { const pe = camera.aspect < .8, D = pe ? 1.75 : 2.9; return v.L ? (v.q.chefe ? [2.6, 5.2, D * .55] : [.2, 4.6, D]) : [-3.3, 1.4, Math.min(D, 1.9)]; };
  /* o caminho de cada um até o adversário; quem não está aqui usa o do papel */
  const CAMINHO = { Ignis: 'sopro', Draquilo: 'curva', Bronti: 'carga', Voltik: 'zigue', Zaptor: 'mergulho', Terrak: 'carga', Granoton: 'carga', Glacius: 'salto', Polektor: 'salto', Costantheon: 'carga', Cryon: 'longe', Nebulus: 'longe', Sylvi: 'longe' }, ALTURA = { peso: .75, curva: .2, salto: .95, carga: .04, zigue: .1, sopro: .05 };
  const corpo = v => Math.max(.55, v.alt * .34);
  const vai = (v, u, d, t = 2) => { v.meta = [u, d]; v.prazo = t; };

  P.arruma = function (ja) {
    antes.arruma.call(this, ja); if (!liga(this)) return;
    for (const v of this.vis.flat()) { const [u, d] = inicio(this, v); if (ja || !v.loc) { v.loc = { u, d, vu: 0, vd: 0 }; v.meta = null; v.placa = null; } else if (!ehAtivo(this, v) || !v.ativo) vai(v, u, d, 3); v.ativo = ehAtivo(this, v); v.pensa = .2 + rnd() * .4; }
  };
  P.entrada = function () { antes.entrada.call(this); if (!liga(this)) return; for (const v of this.vis.flat()) { if (v.fora || this.chefe && v.L) continue; const [u, d] = [v.loc.u, v.loc.d]; v.loc.u += v.L ? 3.4 : -2.6; vai(v, u, d, 3); } };

  /* a dupla gira em volta do meio do gramado: longe dele, o próximo passo puxa de volta */
  const aoMeio = (l, v, u, d) => { const r = rivalDe(l, v), [u0, u1, D] = cerca(l, v), mu = (u + r.loc.u) / 2 - (l.chefe ? 1.1 : -.3), md = (d + r.loc.d) / 2 - .25; return [clamp(u - mu * .9, u0, u1), clamp(d - md * .9, -D, D)]; };
  /* quanto os dois ficam separados de lado na tela: um não pode tapar o outro */
  const _d = V3(), separa = (l, r, u, d) => { _d.setFromMatrixColumn(camera.matrixWorld, 0); const p = l.lugar(u, d); return Math.abs((p.x - r.base.x) * _d.x + (p.z - r.base.z) * _d.z); };
  /* escolhe o próximo passo: rodear, avançar e recuar (finta), abrir espaço ou só encarar */
  const pensar = (l, v, r) => {
    const j = jeito(v), du = v.loc.u - r.loc.u, dd = v.loc.d - r.loc.d, dist = Math.hypot(du, dd) || 1, quer = (v.q.chefe || r.q.chefe ? 1.5 : 0) + j.longe + corpo(v) * .4 + corpo(r) * .4, k = rnd(), ang = Math.atan2(dd, du); let a = ang, q = dist;
    if (k < .58) { v.roda ??= rnd() < .5 ? -1 : 1; if (rnd() < .28) v.roda *= -1; a += v.roda * rr(.45, 1.05) * j.volta; q = quer * rr(.85, 1.1); } else if (k < .76) { q = Math.max(corpo(v) + corpo(r) + .7, quer * .62); v.finta = 1; } else if (k < .9) { q = quer * 1.25; a += rr(-.35, .35); } else { v.pensa = rr(...j.pausa); return; }
    const [u0, u1, D] = cerca(l, v); let u = r.loc.u + Math.cos(a) * q, d = r.loc.d + Math.sin(a) * q; if (Math.abs(d) > D) v.roda = -(v.roda || 1); u = clamp(u, u0, u1); d = clamp(d, -D, D); let m = aoMeio(l, v, u, d); const precisa = (corpo(v) + corpo(r)) * (l.chefe ? .5 : 1.05); if (separa(l, r, ...m) < precisa) { let melhor = separa(l, r, ...m); for (let i = 0; i < 10; i++) { const b = rr(-Math.PI, Math.PI), n = aoMeio(l, v, r.loc.u + Math.cos(b) * q, r.loc.d + Math.sin(b) * q), w = Math.min(separa(l, r, ...n), precisa * 1.3) - Math.hypot(n[0] - v.loc.u, n[1] - v.loc.d) * .12; if (w > melhor) { melhor = w; m = n; } } } vai(v, ...m, rr(.7, 1.3)); v.pensa = rr(...j.pausa);
  };
  const andar = (l, v, r, dt) => {
    const o = v.loc, j = jeito(v), ativo = ehAtivo(l, v), livre = ativo && !v.fora && r && !r.fora && l.pronta && !l.foco?.fim, preso = v.est.tonto || v.quieto > 0; v.quieto = Math.max(0, (v.quieto || 0) - dt);
    if (livre && !preso && !v.inv && !v.meta && (v.pensa -= dt) <= 0) pensar(l, v, r);
    let qu = 0, qd = 0; const max = (ativo ? j.vel : 6) * (v.est.lento ? .5 : 1) * (v.q.chefe ? .6 : 1) * (v.finta ? 1.25 : 1);
    if (v.meta && !preso) { const du = v.meta[0] - o.u, dd = v.meta[1] - o.d, f = Math.hypot(du, dd); v.prazo -= dt; if (f < .12 || v.prazo <= 0) { v.meta = null; if (v.finta) { v.finta = 0; if (livre) { const k = Math.hypot(o.u - r.loc.u, o.d - r.loc.d) || 1, [u0, u1, D] = cerca(l, v); vai(v, clamp(o.u + (o.u - r.loc.u) / k * 1.5, u0, u1), clamp(o.d + (o.d - r.loc.d) / k * 1.5, -D, D), .6); } } } else { const s = Math.min(max, f * 5); qu = du / f * s; qd = dd / f * s; } }
    /* espaço entre os dois: ninguém entra dentro do outro */
    if (livre && !v.inv && !r.inv) { const du = o.u - r.loc.u, dd = o.d - r.loc.d, f = Math.hypot(du, dd) || .01, min = corpo(v) + corpo(r) + .55; if (f < min) { const s = (min - f) * 7; qu += du / f * s; qd += dd / f * s; } }
    const k = 1 - Math.exp(-dt * 9); o.vu += (qu - o.vu) * k; o.vd += (qd - o.vd) * k; o.u += o.vu * dt; o.d += o.vd * dt;
    if (v.leva) { const e = Math.exp(-dt * 7); o.u += v.leva[0] * dt; o.d += v.leva[1] * dt; v.leva[0] *= e; v.leva[1] *= e; if (Math.hypot(...v.leva) < .1) v.leva = null; }
    if (ativo) { const [u0, u1, D] = cerca(l, v); if (!v.meta || l.pronta && !v.inv && v.jaEntrou) { o.u = clamp(o.u, u0 - .1, u1 + .1); o.d = clamp(o.d, -D - .1, D + .1); } if (o.u >= u0 && o.u <= u1) v.jaEntrou = true; } else v.jaEntrou = false;
    v.base.copy(l.lugar(o.u, o.d)); v.casa.copy(v.base); return Math.hypot(o.vu, o.vd);
  };
  /* o golpe: arrancada, contato e volta para um lugar novo, nunca para o mesmo */
  const golpear = (l, v, dt) => {
    const q = v.inv, r = q.alvo, g = v.m.g; q.t += dt; const k = q.t / q.dur; if (k >= 1) { v.inv = null; return; } if (q.tipo === 'longe') { const s = Math.sin(clamp(k / .5) * Math.PI); g.position.addScaledVector(_m.copy(v.base).sub(r.base).setY(0).normalize(), s * .28); return; }
    const D = Math.hypot(r.loc.u - q.de[0], r.loc.d - q.de[1]) || 1, toque = Math.max(.1, 1 - (corpo(v) + corpo(r) * .8 + (q.tipo === 'sopro' ? .95 : 0)) / D), a = k < .2 ? -.07 * smooth(0, .2, k) : k < .52 ? mix(-.07, 1, smooth(.2, .5, k)) : 1, pu = mix(q.de[0], r.loc.u, a * toque), pd = mix(q.de[1], r.loc.d, a * toque), curva = q.tipo === 'curva' ? Math.sin(clamp((k - .18) / .34) * Math.PI) * q.lado * Math.min(1.1, D * .28) : q.tipo === 'zigue' ? Math.sin(clamp((k - .18) / .32) * Math.PI * 3) * q.lado * Math.min(.75, D * .2) : 0, nu = -(r.loc.d - q.de[1]) / D, nd = (r.loc.u - q.de[0]) / D;
    if (k < .56) { v.loc.u = pu + nu * curva; v.loc.d = pd + nd * curva; v.loc.vu = v.loc.vd = 0; v.base.copy(l.lugar(v.loc.u, v.loc.d)); g.position.copy(v.base); g.position.y += q.tipo === 'mergulho' ? 1.35 * smooth(0, .24, k) * (1 - smooth(.3, .52, k)) : Math.sin(clamp((k - .2) / .32) * Math.PI) * (ALTURA[q.tipo] ?? .42); if (k > .2 && k < .5 && rnd() < dt * 40) poeira(v, 1); }
    else if (!q.saiu) { q.saiu = true; const [u0, u1, L1] = cerca(l, v), giro = q.lado * (q.tipo === 'peso' ? .25 : q.tipo === 'curva' ? 1.1 : .6), c = Math.cos(giro), s = Math.sin(giro), bu = -(r.loc.u - q.de[0]) / D, bd = -(r.loc.d - q.de[1]) / D, F = q.tipo === 'peso' ? 4 : 8; v.leva = [(bu * c - bd * s) * F, (bu * s + bd * c) * F]; v.meta = null; v.finta = 0; v.pensa = .12; }
    else g.position.y += Math.sin(clamp((k - .56) / .4) * Math.PI) * .2;
  };
  const poeira = (v, n) => { for (let i = 0; i < n; i++) particulas.solta(v.base.clone().add(V3(rr(-.25, .25), .08, rr(-.25, .25))), V3(rr(-.5, .5), rr(.3, .8), rr(-.5, .5)), pick(['#e8d9b0', '#d9c493', '#fff3d6']), { g: -.6, tam: .09, vida: .5 }); };
  P.passo = function (dt) {
    if (!liga(this)) return antes.passo.call(this, dt);
    this.t += dt; const chefe = this.pedras && this.vis[1].find(q => q.q.chefe);
    for (const v of this.vis.flat()) {
      const g = v.m.g, r = rivalDe(this, v); let anda = 0; if (!v.inv || v.inv.saiu || v.inv.tipo === 'longe') anda = andar(this, v, r, dt); g.position.copy(v.base); if (v.inv) golpear(this, v, dt); v.m.v = clamp(anda / 3.2); if (anda > 3.4 && rnd() < dt * 9) poeira(v, 1);
      if (!v.sumiu) { let a = this.olha(v); if (this.foco?.fim) a = this.olha(v) + (this.foco.v === v ? .5 : 0); else if (ehAtivo(this, v) && r && !r.sumiu) { _r.copy(r.base).sub(v.base); a = Math.atan2(_r.x, _r.z); /* de lado, o corpo acompanha um pouco para onde anda */ if (anda > .8 && !v.inv) { const p = this.lugar(v.loc.u + v.loc.vu * .1, v.loc.d + v.loc.vd * .1).sub(v.base), b = Math.atan2(p.x, p.z), f = Math.atan2(Math.sin(b - a), Math.cos(b - a)); if (Math.abs(f) < 2.2) a += f * .38 * clamp(anda / 3); } } virarPara(g, a, 1 - Math.exp(-dt * (v.inv ? 14 : 7))); }
      if (g.visible) v.m.anima(dt, estado.t); if (!v.fora && g.visible) this.aura(v, dt); /* a placa acompanha com calma, para dar para ler */ v.placa ??= v.base.clone(); v.placa.lerp(v.base, 1 - Math.exp(-dt * 7));
    }
    if (chefe) { const c = chefe.base; this.pedras.forEach((m, i) => { const a = i / 9 * 6.283 + estado.t * .35, r = 3 + (i % 3) * .6; m.position.set(c.x + Math.cos(a) * r, c.y + .8 + (i % 4) * .8 + Math.sin(estado.t * 1.3 + i) * .3, c.z + Math.sin(a) * r); m.rotation.set(estado.t * .5 + i, estado.t * .4, i); if (chefe.fora) m.visible = false; }); this.aro.position.set(c.x, c.y + .1, c.z); this.aro.scale.setScalar(1 + .05 * Math.sin(estado.t * 6)); if (chefe.fora) this.aro.visible = false; }
    fxPasso(dt);
  };
  /* a câmera de sempre, que agora acompanha de leve o meio dos dois */
  const cSeg = V3(); let cAbre = 0;
  P.camera = function (dt) {
    antes.camera.call(this, dt); if (!liga(this) || !this.pronta) { cSeg.set(0, 0, 0); cAbre = 0; return; } const a = this.vis[0][this.ativos[0]], b = this.vis[1][this.ativos[1]], pe = camera.aspect < .8, fim = this.foco?.fim;
    const u = fim ? 0 : clamp((a.loc.u + b.loc.u) / 2 - (this.chefe ? 1.1 : .25), -1.4, 1.4), d = fim ? 0 : clamp((a.loc.d + b.loc.d) / 2, -1.6, 1.6), abre = fim ? 0 : clamp((Math.hypot(a.loc.u - b.loc.u, a.loc.d - b.loc.d) - 5.2) * .3, -.5, 1), s = 1 - Math.exp(-dt * 2.4);
    cSeg.x += (u * .7 - cSeg.x) * s; cSeg.z += (d * (pe ? .75 : .6) - cSeg.z) * s; cAbre += (abre - cAbre) * s; _m.copy(this.F).multiplyScalar(cSeg.x).addScaledVector(this.R, cSeg.z); camera.position.addScaledVector(_m, .8).addScaledVector(this.F, -cAbre); _r.copy(cAlvo).add(_m); camera.lookAt(_r); camera.updateMatrixWorld();
  };
  /* as árvores saem da frente do gramado todo, e não só dos dois lugares fixos */
  P.podar = function () {
    if (!liga(this)) return antes.podar.call(this); const casa = P.casa, extra = [[-3.6, 2.4], [-3.6, -2.2], [1, 2.6], [1, -2.2], [4.4, 2.4], [4.4, -2.2]].map(([u, d]) => this.lugar(u, d)), vis = this.vis; let n = 0;
    /* o original confere um ponto por lado; aqui ele recebe todos */ this.vis = [...vis, ...extra.map(() => [])]; const at = this.ativos; this.ativos = [...at, ...extra.map(() => 0)]; this.casa = (L, i) => (L < 2 ? casa.call(Object.assign(Object.create(this), { vis, ativos: at }), L, i) : extra[L - 2]);
    try { antes.podar.call(this); } finally { this.vis = vis; this.ativos = at; delete this.casa; }
  };

  const api = { golpe: lutaApi.golpe, acerto: lutaApi.acerto, poder: lutaApi.poder, posicoes: lutaApi.posicoes, caiu: lutaApi.caiu };
  Object.assign(lutaApi, {
    golpe(o) { api.golpe(o); if (!luta || !liga(luta)) return; const a = luta.vis[o.lado][o.i]; if (!a.inv) return; Object.assign(a.inv, { tipo: CAMINHO[a.m.especie] || jeito(a).golpe, de: [a.loc.u, a.loc.d], lado: rnd() < .5 ? -1 : 1 }); a.meta = null; a.leva = null; a.finta = 0; a.quieto = 0;
      const tiro = TIRO3D[a.m.especie]; if (tiro) { const b = a.inv.alvo, l = luta, meio = v => () => l.ref(v).meio, boca = () => { const c = l.ref(a), d = V3().copy(b.base).sub(a.base).setY(0).normalize(); return c.meio.addScaledVector(d, a.alt * .42).setY(c.pe.y + a.alt * .68); }; tiro(boca, meio(b), o.ms / 1000 * .52, () => a.base.clone(), () => b.base.clone()); }
      else if (a.inv.tipo === 'longe') { const b = a.inv.alvo, cs = CORG[a.q.elemento] || CORG.Normal, s = new THREE.Sprite(new THREE.SpriteMaterial({ map: txBrilho, color: cs[0], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })), T = o.ms / 1000; s.visible = false; s.scale.setScalar(.95); cena.add(s); fx(T * .52, k => { if (k < .3) return; const q = (k - .3) / .7; s.visible = true; s.position.lerpVectors(luta ? luta.ref(a).meio : s.position, luta ? luta.ref(b).meio : s.position, q); s.position.y += Math.sin(q * Math.PI) * .5; if (rnd() < .6) particulas.solta(s.position.clone(), V3(0, .2, 0), pick(cs), { g: 0, tam: .08, vida: .3 }); }, () => { cena.remove(s); s.material.dispose(); }); }
    },
    acerto(o) { if (!luta) return; if (!liga(luta)) return api.acerto(o); const a = luta.vis[o.lado][o.i], b = luta.vis[1 - o.lado][o.alvo], F = luta.F, k = V3().copy(b.base).sub(a.base).setY(0).normalize(); luta.F = o.lado ? k.clone().negate() : k; try { api.acerto(o); } finally { luta.F = F; }
      /* quem leva é empurrado; o pesado, quase nada */ const D = Math.hypot(b.loc.u - a.loc.u, b.loc.d - a.loc.d) || 1, f = (o.critico || o.forte ? 6.5 : 3.6) * (b.q.chefe ? .15 : DIN_PAPEL[b.q.id] === 'Defensivo' ? .5 : 1); if (!b.inv) { b.leva = [(b.loc.u - a.loc.u) / D * f, (b.loc.d - a.loc.d) / D * f]; b.meta = null; b.finta = 0; b.pensa = Math.max(b.pensa || 0, .16); } if (o.critico || o.forte) poeira(b, 6); },
    poder(o) { if (luta && liga(luta)) { const a = luta.vis[o.lado][o.i], b = luta.vis[1 - o.lado][o.alvo], F = luta.F; a.quieto = .8; a.meta = null; if (b) { b.quieto = Math.max(b.quieto || 0, .7); b.meta = null; const k = V3().copy(b.base).sub(a.base).setY(0).normalize(); luta.F = o.lado ? k.clone().negate() : k; } try { api.poder(o); } finally { luta.F = F; } } else api.poder(o); },
    posicoes() { if (!luta || !liga(luta)) return api.posicoes(); return luta.vis.map(l => l.map(v => { const b = v.placa || v.base, [x, y] = naTela(b.x, b.y, b.z), [, topo] = naTela(b.x, b.y + v.alt, b.z); return _pr.z > 1 ? { x: 0, y: innerHeight * .75, alto: 20 } : { x, y, alto: Math.max(20, y - topo) }; })); }
  });
}
