'use strict';

// A luta em 3D: a mesma luta de js/luta.js, com os monstros esculpidos no cenário da Jornada (mundo/src/9luta.js).
// Aqui fica só a ponte: abre o mundo atrás da arena, repassa cada acontecimento e põe as placas em cima dos monstros.
// Se o 3D não abrir, demorar ou cair no meio, a arena desenhada (js/arena.js) assume na hora, sem perder nada da luta.

const Luta3d = {
  LIMIT: 20000, on: false, opening: null, frame: 0,
  api() { return this.on ? Jornada.api : null; },
  // Chama uma função do mundo. Um erro lá nunca para a luta: a arena desenhada assume.
  call(name, ...values) { const api = this.api(); if (!api) return null; try { return api[name](...values); } catch (error) { console.error(error); this.drop(); return null; } },

  // Onde a luta acontece: na própria parada; nos duelos, na parada de luta mais perto de onde a pessoa está.
  place(options) {
    if (options.stop !== undefined) return options.stop;
    const here = herePlace(), near = C.region.stops.filter(stop => ['training', 'fight', 'boss'].includes(stop.kind) && C.journey.regions.some(region => [here, stop.id].every(id => id >= region.from && id <= region.to)));
    return (near.sort((a, b) => Math.abs(a.id - here) - Math.abs(b.id - here))[0] || C.region.stops[0]).id;
  },

  // Devolve true quando a cena está pronta atrás da arena.
  async open(token) {
    const { stage, replay } = Battle;
    if (!journeyOn()) return false;
    const box = stage.root.querySelector('.bf-stage');
    box.classList.add('is-loading');
    this.opening = stage;
    stage.scene.insertAdjacentHTML('beforeend', '<p class="l3-wait" role="status">Preparando a arena…</p>');
    const alive = () => token === Battle.playback && Battle.stage === stage;
    let ready = false;
    try {
      ready = await Promise.race([this.load(alive, stage, replay), new Promise(done => { setTimeout(() => done(false), this.LIMIT); })]);
    } catch (error) { console.error('MonCards: a luta em 3D não abriu.', error); }
    // Fechada, pulada ou trocada durante a espera: close() já desfez tudo.
    if (!alive() || this.opening !== stage) return false;
    if (!ready) { this.close(); return false; }
    this.uncover();
    this.on = true;
    // Os ajustes de lugar da arena desenhada não valem aqui.
    for (const unit of stage.units.values()) Object.assign(unit.element.querySelector('.bf-plate').style, { top: '', left: '', zIndex: '' });
    box.classList.add('is-3d');
    document.body.classList.add('fight-3d');
    pulseWorld();
    this.follow(stage);
    return true;
  },
  async load(alive, stage, replay) {
    // Um mundo 3D por vez no celular: a memória do iPhone não aguenta dois.
    if (Grove.frame && !roomForTwo()) endGrove();
    if (!Jornada.frame) startWorld();
    while (alive() && !Jornada.api) { if (!journeyOn()) return false; await new Promise(done => { setTimeout(done, 60); }); }
    if (!alive()) return false;
    syncWorld(true);
    this.space(stage);
    const { state } = Live.fight;
    const look = monster => ({ ...beastOf(monster.id, monster.variant), elemento: monster.element, chefe: Boolean(monster.boss), fora: monster.hp <= 0 });
    return Jornada.api.abrirLuta({ parada: this.place(replay), lados: state.teams.map(team => team.map(look)), ativos: state.active, quem: replay.person || null });
  },
  // Quanto o topo e a barra de baixo cobrem da tela: a câmera centraliza a luta no que sobra.
  space(stage) { const area = stage.arena.getBoundingClientRect(); if (area.height) Jornada.api?.espacoLuta(area.top, innerHeight - area.bottom); },

  // As placas seguem os monstros.
  follow(stage) {
    this.space(stage);
    const step = () => {
      if (Battle.stage !== stage || !this.on) return;
      if (!document.hidden) this.put(stage);
      requestAnimationFrame(step);
    };
    step();
  },
  put(stage) {
    const spots = this.call('posicoes');
    if (!spots) return;
    const area = stage.arena.getBoundingClientRect();
    const plates = [];
    this.frame++;
    for (const unit of stage.units.values()) {
      const spot = spots[unit.side]?.[unit.place];
      if (!spot) continue;
      const { style } = unit.element;
      const size = Math.min(spot.alto, area.height * .62), x = spot.x - area.left, feet = spot.y - area.top;
      const main = stage.active[unit.side] === unit || (!stage.active[unit.side] && !unit.index);
      unit.element.classList.toggle('is-back', !main);
      const plate = unit.plate ||= unit.element.querySelector('.bf-plate');
      if (!unit.wide || unit.wasMain !== main || this.frame % 30 === 0) { const box = plate.getBoundingClientRect(); unit.wide = box.width; unit.tall = box.height; unit.wasMain = main; }
      if (!unit.wide) continue; // escondida: quem espera já aparece nos botões de troca
      // A placa fica acima da cabeça, sempre inteira dentro da arena. A do meu monstro fica nos pés: em cima, cobriria o adversário.
      const half = unit.wide / 2 + 6;
      // Sem espaço embaixo (celular deitado), a do meu monstro vai para o lado dele.
      const beside = main && !unit.side && feet + unit.tall + 10 > area.height;
      const left = Math.max(half, Math.min(area.width - half, beside ? x - size * .55 - half : x));
      const top = Math.max(6, Math.min(area.height - unit.tall - 6, beside ? feet - size * .6 - unit.tall / 2 : main && !unit.side ? feet + 4 : feet - size - unit.tall - 6));
      plates.push({ unit, plate, main, x, feet, size, left, top });
      style.left = `${x.toFixed(1)}px`;
      style.top = `${feet.toFixed(1)}px`;
      style.setProperty('--size', `${Math.round(size)}px`);
      style.zIndex = String(main ? 900 : Math.round(500 + feet / 10));
    }
    // Quem espera cede o lugar: a placa dele desvia da de quem está lutando.
    plates.sort((a, b) => b.main - a.main);
    const done = [];
    for (const item of plates) {
      const { unit } = item;
      for (let turn = 0; turn < 4; turn++) {
        const hit = done.find(other => Math.abs(other.left - item.left) < (other.unit.wide + unit.wide) / 2 + 4 && Math.abs(other.top + other.unit.tall / 2 - item.top - unit.tall / 2) < (other.unit.tall + unit.tall) / 2 + 3);
        if (!hit) break;
        const up = hit.top - unit.tall - 4, down = hit.top + hit.unit.tall + 4;
        item.top = (Math.abs(up - item.top) <= Math.abs(down - item.top) && up > 4) || down + unit.tall > area.height - 4 ? up : down;
      }
      if (!unit.defeated) done.push(item);
      item.plate.style.translate = `calc(-50% + ${(item.left - item.x).toFixed(1)}px) ${(item.top - (item.feet - item.size)).toFixed(1)}px`;
    }
  },

  async intro(token) {
    const stage = Battle.stage;
    const chief = [...stage.units.values()].find(unit => unit.monster.boss);
    this.call('ritmo', Battle.speed);
    this.call('entrada');
    if (chief) stage.scene.classList.add('lt-boss');
    if (chief) chief.element.querySelector('.bf-evo').innerHTML = '<svg viewBox="0 0 24 18" aria-hidden="true"><path d="M2 16 1 4l6 5 5-8 5 8 6-5-1 12Z"/></svg>Chefe';
    await sleep(chief ? 1300 : 650);
    if (token !== Battle.playback) return;
    for (const unit of stage.units.values()) if (stage.active[unit.side] === null && unit.index === 0) setActive(unit.side, unit);
    banner(chief ? `Chefe ${chief.monster.name}` : 'Batalha!', 'start');
    await sleep(chief ? 1500 : 850);
  },
  states() {
    if (!this.on) return;
    this.call('estados', Live.fight.state.teams.map(team => team.map(m => ({ escudo: m.shield > 0, forte: m.boostHits > 0, guarda: m.guardHits > 0 || m.reduceHits > 0, volta: m.regenHits > 0, sangra: m.bleedHits > 0, lento: m.slowHits > 0 || m.weakHits > 0, tonto: m.stun > 0 }))));
  },
  // A luta foi pulada: todos já como terminaram.
  finish() {
    const { teams, active } = Live.fight.state;
    this.call('marcarFora', teams.map(team => team.map(monster => monster.hp <= 0)));
    this.call('pronto', active);
  },
  // O 3D caiu no meio (memória do vídeo, erro): a luta segue na arena desenhada.
  drop() {
    if (!this.on) return;
    this.close();
    const { stage } = Battle;
    if (!stage) return;
    stage.root.querySelector('.bf-stage').classList.remove('is-3d');
    for (const unit of stage.units.values()) {
      unit.element.classList.remove('is-back');
      unit.element.querySelector('.bf-plate').style.translate = '';
      if (unit.defeated) Anim.setDefeated(unit.sprite, unit.side ? 1 : -1);
    }
    layoutStage();
  },
  uncover() {
    const stage = this.opening;
    this.opening = null;
    stage?.scene.querySelector('.l3-wait')?.remove();
    stage?.root.querySelector('.bf-stage')?.classList.remove('is-loading');
  },
  close() {
    if (!this.on && !this.opening) return;
    this.uncover();
    try { Jornada.api?.fecharLuta(); } catch (error) { console.error(error); }
    this.on = false;
    document.body.classList.remove('fight-3d');
  }
};
