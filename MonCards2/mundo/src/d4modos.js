/* Os três modos do duelo. Cada regra vale igual para os dois lados. `foto` e `pega` levam os números dela para o outro aparelho. */
{
  const COMANDOS = ['Toque em um adversário: sua equipe inteira ataca ele.', 'Arraste um monstro seu para ele atacar alguém ou andar.', 'Embaixo de cada foto fica o golpe especial. Ele marca o chão antes de acertar.', 'Chão vermelho é golpe do adversário: arraste seu monstro para fora.', 'Quando a foto brilhar, toque nela para soltar o poder.'];
  BT.modos.equipe = { nome: 'Equipe inteira', frase: 'Todos lutam ao mesmo tempo. Vence quem derrubar a outra equipe.', como: COMANDOS, criar: (A, B, op, hud) => BT.motor(A, B, op, hud, {}) };

  /* --- CRISTAIS --- */
  const META = 100, VOLTA = 7, RAIO = 1.9;
  BT.modos.cristais = {
    nome: 'Cristais', frase: 'Segure os cristais do campo. Quem fizer 100 pontos primeiro vence.',
    como: ['Arraste seus monstros até os cristais. Quem tiver mais monstros no círculo fica com ele.', 'Cada cristal seu dá pontos sem parar. O do meio dá o dobro.', ...COMANDOS.slice(2), 'Quem cai volta depois de 7 segundos, com a vida cheia.'],
    criar(A, B, op, hud) {
      const C3 = [[-3.2, 3.2, 1], [0, 0, 2], [3.2, -3.2, 1]].map(([u, v, vale]) => ({ p: BT.lugar(u, v), vale, k: 0, dono: 0 })), pontos = [0, 0], meu = i => (BT.convidado ? 2 - i : i), lado = q => (q.lado ? -1 : 1);
      const lugar = (J, q, i) => { const l = J.equipe(q).filter(x => x.vivo && x.posto === i), n = Math.max(0, l.indexOf(q)), base = BT.EM_PE ? (q.lado ? Math.PI : 0) : (q.lado ? 1.57 : -1.57), a = base + n * 2.1, r = l.length < 2 ? .7 : 1.15; return C3[i].p.clone().add(V3(Math.sin(a) * r, 0, Math.cos(a) * r)); };
      const dentro = (q, c, m = 0) => Math.hypot(q.g.position.x - c.p.x, q.g.position.z - c.p.z) < RAIO + m;
      const decide = (J, s) => { const l = s ? B : A, v = J.vivos(l), outros = J.vivos(s ? A : B), eu = s ? -1 : 1, nota = C3.map(c => c.vale * (c.dono === eu ? .55 : 1.25) + outros.filter(x => dentro(x, c, .5)).length * .25 + rr(0, 1.7)); for (const q of v) q.posto = null; for (const q of [...v].sort((a, b) => b.vel - a.vel)) { let m = 0, mv = -9; C3.forEach((c, i) => { const x = nota[i] - v.filter(y => y.posto === i).length * .75 - Math.hypot(q.g.position.x - c.p.x, q.g.position.z - c.p.z) * .05; if (x > mv) { mv = x; m = i; } }); q.posto = m; } };
      const tomou = BT.com('cristal', (n, dono) => { const c = C3[meu(n)], nosso = (dono > 0) !== BT.convidado; if (!c) return; BT.ondaCor(c.p, RAIO + .6, nosso ? ['#4fb4ff', '#fff'] : ['#ff5a45', '#fff']); BT.texto(c.p.clone().setY(2.4), nosso ? 'Cristal nosso!' : 'Cristal perdido', nosso ? 'azul grande' : 'nosso'); Som.play(nosso ? 'heal' : 'shield'); });
      const voltou = BT.com('voltou', q => { q.vivo = true; q.g.visible = true; q.m.limpa?.(); BT.ondaCor(q.pe(), 1.5, q.cores); if (!q.lado) Som.play('swap'); });
      let soma = null;
      return BT.motor(A, B, op, hud, {
        pontos: C3.map(c => c.p), decide,
        monta(J) {
          for (const c of C3) { c.mat = new THREE.MeshToonMaterial({ color: '#f2f4f8', gradientMap: degrau, emissive: '#223', emissiveIntensity: .4 }); const h = c.vale > 1 ? 1.35 : .95; c.m = new THREE.Mesh(new THREE.OctahedronGeometry(1), c.mat); c.m.scale.set(h * .42, h * .8, h * .42); c.m.castShadow = true; c.g = new THREE.Group(); c.g.add(c.m); c.g.position.copy(c.p).add(V3(0, 0, -RAIO)); cena.add(c.g); c.aro = J.aro('#ffffff', .95); c.aro.position.copy(c.p).setY(.055); c.aro.scale.setScalar(RAIO); c.aro.visible = true; c.fundo = new THREE.Mesh(geoDisco, matAviso('#ffffff', .22)); c.fundo.position.copy(c.p).setY(.04); c.fundo.renderOrder = 3; cena.add(c.fundo); }
          soma = [...J.placar.children].map(e => e.lastChild); A.forEach((q, i) => { q.posto = [1, 0, 2][i]; }); B.forEach((q, i) => { q.posto = [1, 2, 0][i]; });
        },
        mandou(J, q, p) { let m = -1, d = RAIO + .7; C3.forEach((c, i) => { const e = Math.hypot(c.p.x - p.x, c.p.z - p.z); if (e < d) { d = e; m = i; } }); if (m >= 0) { q.posto = m; q.ordem = lugar(J, q, m); } else q.posto = p.clone(); },
        posto: (J, q) => (typeof q.posto === 'number' ? lugar(J, q, q.posto) : q.posto?.isVector3 ? q.posto : lugar(J, q, 1)),
        escolhe: (J, q, l) => { const x = J.perto(q, l); return x && BT.dist(q, x) < (q.longe ? 5.6 : 4.2) ? x : null; },
        persegue: (J, q, al) => { const c = typeof q.posto === 'number' ? C3[q.posto] : null; return !q.longe && (c ? dentro(al, c, .3) && dentro(q, c, .8) : BT.dist(q, al) < 2.6); },
        caiu(J, q) { BT.esperar(1.2).then(() => J.fim || q.vivo || BT.some(q)); q.volta = VOLTA; },
        passo(J, dt) {
          for (const q of J.todos) if (!q.vivo && q.volta > 0) { q.volta -= dt; if (q.volta <= 0) { q.hp = q.max; q.escudo = 0; q.empurra.set(0, 0, 0); for (const k of ['reduz', 'forca', 'quebra', 'lento', 'queima', 'regen']) q[k] = { t: 0, v: 0 }; J.chega(q); voltou(q); } }
          C3.forEach((c, i) => { const n = J.vivos(A).filter(q => dentro(q, c)).length - J.vivos(B).filter(q => dentro(q, c)).length; if (n) c.k = clamp(c.k + Math.sign(n) * Math.min(1.5, .6 + Math.abs(n) * .4) * dt * .42, -1, 1); const antes = c.dono; if (c.k >= 1) c.dono = 1; else if (c.k <= -1) c.dono = -1; else if (c.dono && Math.sign(c.k) !== c.dono) c.dono = 0; if (c.dono !== antes && c.dono) tomou(i, c.dono); if (c.dono) pontos[c.dono > 0 ? 0 : 1] += c.vale * dt; });
          if (pontos[0] >= META || pontos[1] >= META) J.fim = pontos[0] >= pontos[1] ? 'vitoria' : 'derrota';
        },
        foto: J => ({ c: C3.map(c => [Math.round(c.k * 100) / 100, c.dono]), p: pontos.map(n => Math.round(n * 10) / 10), v: J.todos.map(q => [BT.numero(q), q.vivo ? 0 : Math.round((q.volta || 0) * 10) / 10]) }),
        pega(J, r) { r.c.forEach(([k, dono], i) => { const c = C3[2 - i]; if (c) { c.k = -Number(k) || 0; c.dono = -Number(dono) || 0; } }); [pontos[1], pontos[0]] = r.p.map(n => Number(n) || 0); for (const [n, v] of r.v) { const q = BT.doNumero(n); if (q) q.volta = Number(v) || 0; } },
        placas(J) { C3.forEach((c, i) => { const cor = c.k > .02 ? '#4fb4ff' : c.k < -.02 ? '#ff5a45' : '#f2f4f8'; c.mat.color.set(c.dono ? cor : '#f2f4f8'); c.aro.material.color.set(c.dono ? cor : '#ffffff'); c.fundo.material.color.set(cor); c.fundo.scale.setScalar(Math.max(.01, RAIO * Math.abs(c.k))); c.fundo.material.opacity = .34; c.m.rotation.y = estado.t * (c.dono ? 2.2 : .6); c.m.position.y = (c.vale > 1 ? 1.3 : .92) + Math.sin(estado.t * 2 + i) * .08; }); soma.forEach((e, i) => { const t = String(Math.min(META, Math.floor(pontos[i]))); if (e.textContent !== t) e.textContent = t; J.placar.children[i].firstChild.style.transform = `scaleX(${Math.min(1, pontos[i] / META)})`; }); A.forEach((q, i) => { J.cartas[i].poder.dataset.volta = q.vivo ? '' : Math.ceil(q.volta || 0) || ''; }); },
        sair() { for (const c of C3) { cena.remove(c.g, c.fundo); c.mat.dispose(); c.m.geometry.dispose(); c.fundo.material.dispose(); } }
      });
    }
  };

  /* --- REAÇÃO EM CADEIA --- */
  const JANELA = 5;
  BT.modos.cadeia = {
    nome: 'Reação em cadeia', frase: 'Solte os poderes em sequência para um golpe com a equipe toda.',
    como: [...COMANDOS.slice(0, 4), 'Solte um poder e, em até 5 segundos, solte outro: o segundo sai mais forte.', 'Com a equipe inteira na sequência, vem o Golpe em equipe.', 'Um poder acerta quem está com “!” e interrompe o golpe especial dele.'],
    criar(A, B, op, hud) {
      const c = [0, 1].map(() => ({ n: 0, t: 0, quem: [] })); let caixa, bolas, tempo, barra;
      const interrompe = (J, de, x) => { J.desiste(x); x.tonto = Math.max(x.tonto, 2.2); BT.dizer(x, 'interrompido', .8); BT.treme(.1, .8); for (const q of J.vivos(J.equipe(de))) J.ganha(q, .2); };
      const juntos = (J, q0, al) => {
        const l = J.vivos(J.equipe(q0)); if (!al.vivo) al = J.perto(al, J.contra(q0)); if (!al || J.fim || !l.length) return; BT.dizer(al, 'juntos', 1.2); BT.lento(.5); BT.som('level'); const cen = al.pe(), v = Math.PI * 2 / Math.max(3, l.length);
        l.forEach((q, i) => { const a = i * v + .5; J.desiste(q); q.bate = q.ordem = null; q.preso = 1.5; q.tonto = 0; q.corre = { t: 0, d: .42 + i * .1, alto: 1.7, de: q.pe(), para: BT.prender(V3(cen.x + Math.sin(a) * (al.corpo + q.corpo + .3), 0, cen.z + Math.cos(a) * (al.corpo + q.corpo + .3)), q.corpo) }; BT.esperar(.5 + i * .16).then(() => { if (q.vivo && !J.fim && al.vivo) { q.olhar(cen); BT.bote(q, al, i % 3); BT.ferir(q, al, .7, { forte: true }); } }); });
        BT.esperar(.6 + l.length * .16).then(() => { const q = l.find(x => x.vivo); if (J.fim || !q) return; for (const x of l) BT.explode(cen.clone().setY(1), x, 20); BT.onda(cen, 4.2, q); BT.treme(.14, 1.1); for (const x of J.vivos(J.contra(q))) if (Math.hypot(x.g.position.x - cen.x, x.g.position.z - cen.z) < 4.2 + x.corpo) { BT.ferir(q, x, .9, { forte: true, empurra: 6 }); if (x.vivo) { if (x.prepara) interrompe(J, q, x); x.tonto = Math.max(x.tonto, 1.5); } } });
      };
      return BT.motor(A, B, op, hud, {
        baixo: 42, preparo: 1.7, enorme: true,
        monta(J) { caixa = BT.el(`<div class="cadeia" aria-hidden="true"><i class="tempo"></i>${A.map(() => '<b></b>').join('')}<span></span></div>`, J.base); bolas = [...caixa.querySelectorAll('b')]; tempo = caixa.firstChild; barra = caixa.lastChild; },
        miraPoder: (J, q) => J.vivos(J.contra(q)).find(x => x.prepara && x.prepara.t < x.prepara.dur),
        usou(J, q, al) {
          const s = c[q.lado]; if (s.t <= 0 || s.quem.includes(q)) { s.n = 0; s.quem = []; } s.n++; s.quem.push(q); s.t = JANELA; const total = J.vivos(J.equipe(q)).length; if (s.n > 1) BT.dizer(q, 'cadeia', .8);
          const fecha = total > 1 && s.n >= total; if (fecha) s.t = 1.2; return { k: s.n > 1 ? 1.4 : 1, todos: s.n > 1, depois: fecha ? () => { juntos(J, q, al); s.n = 0; s.t = 0; s.quem = []; } : null };
        },
        acertou(J, q, x) { interrompe(J, q, x); },
        passo(J, dt) { for (const s of c) if (s.t > 0) { s.t -= dt; if (s.t <= 0) { s.n = 0; s.quem = []; } } },
        foto: () => c.map(s => [s.n, Math.round(s.t * 100) / 100, ...s.quem.map(q => q.i)]),
        pega(J, r) { [c[1], c[0]] = r.map(([n, t, ...quem], i) => ({ n: Number(n) || 0, t: Number(t) || 0, quem: quem.map(x => (i ? A : B)[x]) })); },
        placas(J) { const s = c[0], v = J.vivos(A); bolas.forEach((b, i) => { b.className = i < s.n ? 'on' : ''; b.hidden = i >= Math.max(s.n, v.length); }); tempo.style.transform = `scaleX(${clamp(s.t / JANELA)})`; const pode = v.filter(q => q.carga >= 1).length, t = s.t > 0 ? 'Solte o próximo!' : pode === v.length && pode > 1 ? 'Cadeia pronta' : 'Cadeia'; if (barra.dataset.t !== t) { barra.dataset.t = t; barra.textContent = t; } }
      });
    }
  };
}
