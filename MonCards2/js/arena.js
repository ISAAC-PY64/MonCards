'use strict';

// Arena do MonCards2: mostra a luta que as regras (rules/engine.js) já calcularam.
// Cópia adaptada de MonCards/js/battle.js; os efeitos e as animações são os mesmos arquivos do MonCards.

const Battle = { replay: null, playback: 0, speed: 1, stage: null };
const BOSS_SCALE = 3;

const Anim = MonCardsAnimator;
const Fx = MonCardsBattleFx;
const ELEMENT_ICONS = { Fogo: 'fire', Água: 'water', Natureza: 'nature', Elétrico: 'electric', Terra: 'earth', Gelo: 'ice', Normal: 'normal' };

// Posições dos pés (x %, y %, profundidade) em uma câmera superior inclinada.
// Índice 0 = primeiro a lutar, à frente; 1 e 2 esperam atrás. "near" é a equipe de quem assiste.
const LAYOUTS = {
  wide: {
    near: [[30, 67, 1], [16, 46, 0.88], [17, 89, 1.04]],
    far: [[70, 67, 1], [84, 46, 0.88], [83, 89, 1.04]],
    sprite: (w, h) => Math.min(h * 0.22, w * 0.14)
  },
  tall: {
    near: [[50, 80, 1], [20, 95, 1.04], [80, 95, 1.04]],
    far: [[50, 43, 0.92], [24, 29, 0.84], [76, 29, 0.84]],
    sprite: (w, h) => Math.min(h * 0.165, w * 0.27)
  }
};

function abilityOf(monsterId) {
  return C.abilities.find(item => item.monsterId === monsterId) || def(monsterId)?.ability || null;
}

const unitKey = (side, instanceId, monsterId) => `${side}:${instanceId || monsterId}`;

function unitFor(side, instanceId, monsterId) {
  const units = Battle.stage?.units;
  if (!units) return null;
  return units.get(unitKey(side, instanceId, monsterId)) ||
    [...units.values()].find(unit => unit.side === side && unit.monster.id === monsterId) || null;
}

// ---------- ordem das ações ----------
// No registro do motor, reações do alvo (escudos, reduções) aparecem antes do "ataque".
// Para a apresentação fazer sentido, dentro de cada ação mostramos: preparação do atacante
// → golpe → reações do alvo e efeitos do golpe → derrota/entrada → efeitos de fim de turno.

const PRE_ATTACK_TYPES = new Set(['firstDamage', 'healAtHalf', 'regen']);

function classify(entry) {
  const action = String(entry.action || '');
  if (action === 'ataque') return 'attack';
  if (action === 'atordoado') return 'stunned';
  if (action === 'derrotado') return 'defeat';
  if (action === 'entrada') return 'enter';
  if (action.startsWith('evento:')) return 'surge';
  if (entry.effect === 'sangramento') return 'tick-bleed';
  const ability = abilityOf(entry.monsterId);
  if (ability && action.startsWith(ability.name)) {
    if (action !== ability.name && entry.healing !== undefined) return 'tick-heal';
    if (action !== ability.name && entry.damageReduction) return 'tick-reduce';
    return 'ability';
  }
  return 'info';
}

function buildBeats(log) {
  const groups = [];
  for (const entry of log) {
    const last = groups[groups.length - 1];
    if (last && last.turn === entry.turn) last.entries.push(entry);
    else groups.push({ turn: entry.turn, entries: [entry] });
  }
  const ordered = [];
  for (const { entries } of groups) {
    const attack = entries.find(entry => entry.action === 'ataque');
    if (!attack) { ordered.push(...entries); continue; }
    const pre = [];
    const post = [];
    const tail = [];
    let after = false;
    for (const entry of entries) {
      if (entry === attack) { after = true; continue; }
      if (after) { tail.push(entry); continue; }
      const type = abilityOf(entry.monsterId)?.type;
      const kind = classify(entry);
      const isPre = entry.effect === 'escudo inicial' || kind === 'surge' ||
        (entry.side === attack.side && kind === 'ability' && PRE_ATTACK_TYPES.has(type));
      (isPre ? pre : post).push(entry);
    }
    // Fé Inabalável: o golpe derruba a barra até 0 e só depois o poder devolve a vida. Sem isso, a vida subia no meio do golpe, sem explicação.
    const saved = post.find(entry => entry.side !== attack.side && abilityOf(entry.monsterId)?.type === 'lastStand');
    ordered.push(...pre, saved ? { ...attack, targetHp: 0 } : attack, ...post, ...tail);
  }
  return ordered.map(entry => ({ entry, kind: classify(entry) }));
}

// Números do registro sempre inteiros (o motor guarda frações, ex.: 4.2437999…).
const whole = value => (Number.isFinite(Number(value)) ? Math.round(Number(value)) : value);

function describe(beat) {
  const { entry, kind } = beat;
  const actor = entry.actor;
  switch (kind) {
    case 'attack': {
      const parts = [`${actor} atacou ${entry.target}: ${whole(entry.damage)} de dano`];
      if (entry.critical) parts.push('crítico');
      if (entry.elementMultiplier > 1) parts.push('vantagem elemental');
      if (entry.elementMultiplier < 1) parts.push('desvantagem elemental');
      if (entry.hpDamage !== undefined && whole(entry.damage - entry.hpDamage) > 0) parts.push(`escudo absorveu ${whole(entry.damage - entry.hpDamage)}`);
      return parts.join(' · ');
    }
    case 'stunned': return `${actor} está atordoado e perdeu a vez`;
    case 'defeat': return `${actor} foi derrotado`;
    case 'enter': return `${actor} entrou no duelo`;
    case 'surge': return `${actor}: surto de energia (+10% de dano)`;
    case 'tick-heal': return `${actor}: ${entry.action} de ${whole(entry.healing)} HP`;
    case 'tick-reduce': return `${actor}: ${entry.action}`;
    case 'tick-bleed': return `${actor} sangrou e perdeu ${whole(entry.damage)} HP`;
    default: {
      const extras = [];
      if (entry.healing !== undefined) extras.push(`recuperou ${whole(entry.healing)} HP`);
      if (entry.shield !== undefined) extras.push(`escudo de ${whole(entry.shield)}`);
      return `${actor} usou ${entry.action}${extras.length ? ` · ${extras.join(' · ')}` : ''}`;
    }
  }
}

// ---------- montagem do palco ----------

// O nome na plaquinha diminui até caber (nomes longos, fileira de trás, telas estreitas);
// só corta com reticências se nem no tamanho mínimo couber.
function fitPlateName(name) {
  if (!name) return;
  name.style.fontSize = '';
  const full = parseFloat(getComputedStyle(name).fontSize);
  let size = 1;
  while (name.scrollWidth > name.clientWidth + 0.5 && size > 0.66) {
    size = Math.max(0.66, size - 0.04);
    name.style.fontSize = `${(full * size).toFixed(1)}px`;
  }
}

function plateHtml(monster) {
  const definition = def(monster.id);
  const icon = ELEMENT_ICONS[monster.element];
  return `<div class="bf-plate">
      <div class="bf-plate-row">${icon ? `<img class="bf-el" src="../MonCards2/art/icones/${icon}.webp?v=1" alt="">` : `<span class="bf-el">${esc(definition?.emoji || '◈')}</span>`}
        <b class="bf-name">${esc(monster.name)}</b><span class="bf-lv">N${Number(monster.level)}</span><span class="bf-adv" hidden></span></div>
      <div class="bf-hp"><i class="bf-hp-lag"></i><i class="bf-hp-fill"></i><i class="bf-hp-shield"></i></div>
      <div class="bf-plate-row bf-plate-sub"><small class="bf-hp-text">${Math.round(monster.maxHp)}/${Math.round(monster.maxHp)}</small>${monster.boss ? '<small class="bf-evo">Chefe</small>' : ''}</div>
    </div>`;
}

function inspectHtml(unit) {
  const { monster } = unit;
  const ability = abilityOf(monster.id);
  const cards = (monster.cardIds || []).map(cardDef).filter(Boolean);
  const stats = monster.stats || {};
  return `<b>${esc(monster.name)}</b> <small>${esc(monster.element)} · Nível ${Number(monster.level)}</small>
    <div class="bf-inspect-stats"><span>HP <b>${Math.round(monster.maxHp)}</b></span><span>ATQ <b>${Math.round(stats.attack)}</b></span><span>DEF <b>${Math.round(stats.defense)}</b></span><span>VEL <b>${Math.round(stats.speed)}</b></span></div>
    ${ability ? `<small>Habilidade: <b>${esc(ability.name)}</b> — ${esc(MonCardsMonsterCard.abilityDescription(ability, Number(monster.level)))}</small>` : ''}
    ${monster.itemId ? `<small>Item: <b>${esc(MC2Game.itemById(monster.itemId).name)}</b> (${esc(MC2Game.itemById(monster.itemId).text)})</small>` : ''}
    ${cards.length ? `<small>Cartas: ${cards.map(card => esc(card.name)).join(', ')}</small>` : ''}`;
}

function stageHtml() {
  const { title, result, sides } = Battle.replay;
  // Torneio: os ícones das duas pessoas ficam no alto, um de cada lado.
  const side = (person, kind) => (person ? `<div class="cup-side cup-side--${kind}">${person.icon}<b translate="no">${esc(person.name)}</b></div>` : '');
  return `<div class="bf-stage" role="dialog" aria-modal="true" aria-labelledby="bfTitle">
    <div class="bf-top${sides ? ' has-sides' : ''}">${side(sides?.me, 'me')}${side(sides?.foe, 'foe')}
      <h2 class="bf-title" id="bfTitle">${esc(title)}</h2>
      <div class="bf-controls">
        <button class="btn alt" type="button" id="bfSpeed" aria-label="Velocidade do replay">${Battle.speed}×</button>
        <button class="btn alt" type="button" id="bfSkip">Pular</button>
        <button class="btn alt" type="button" id="bfClose">Fechar</button>
      </div>
    </div>
    <div class="bf-arena${Battle.replay.cup ? ' is-cup' : ''}" id="bfArena">
      <div class="bf-scene" id="bfScene">
        <div class="bf-backdrop" aria-hidden="true"></div>
        <canvas class="bf-fx bf-fx--back" aria-hidden="true"></canvas>
        <div class="bf-units" id="bfUnits"></div>
        <canvas class="bf-fx bf-fx--front" aria-hidden="true"></canvas>
        <div class="bf-texts" id="bfTexts" aria-hidden="true"></div>
        <div class="bf-banner" id="bfBanner" aria-hidden="true"></div>
      </div>
      <div class="bf-inspect" id="bfInspect" hidden></div>
      <div class="bf-result" id="bfResult" hidden></div>
    </div>
    <div class="bf-bottom">
      <ol class="bf-ticker" id="bfTicker" aria-hidden="true"></ol>
      <details class="bf-log-panel"><summary>Registro completo</summary><div class="battle-log" id="combatLog" aria-live="off"></div></details>
    </div>
  </div>`;
}

function buildStage() {
  const root = $('#battle-stage-root');
  closeStageInternals();
  root.innerHTML = stageHtml();
  document.body.classList.add('battle-stage-open');
  setBehind(true);
  const { result } = Battle.replay;
  const near = 0;
  const stage = {
    root,
    arena: $('#bfArena'),
    scene: $('#bfScene'),
    unitsBox: $('#bfUnits'),
    texts: $('#bfTexts'),
    fx: {
      back: new MonCardsParticles.Layer(root.querySelector('.bf-fx--back')),
      front: new MonCardsParticles.Layer(root.querySelector('.bf-fx--front'))
    },
    units: new Map(),
    active: [null, null],
    near,
    layout: 'wide',
    recent: []
  };
  Golpes.load();
  const reduced = Anim.reduced();
  stage.fx.back.enabled = stage.fx.front.enabled = !reduced;
  Battle.stage = stage;

  result.teams.forEach((team, side) => team.forEach((monster, index) => {
    const definition = def(monster.id);
    const image = MonCardsMonsterCard.battleImageFor(definition || { id: monster.id }, 'jovem', monster.variant);
    const element = document.createElement('button');
    element.type = 'button';
    element.className = `bf-unit bf-unit--${side === near ? 'near' : 'far'} element-${monster.element}${monster.boss ? ' is-boss' : ''}`;
    element.dataset.unit = unitKey(side, monster.instanceId, monster.id);
    element.setAttribute('aria-label', `${monster.name}, ${monster.element}, nível ${monster.level}, equipe ${side === near ? 'sua' : 'adversária'}`);
    element.innerHTML = plateHtml(monster);
    const sprite = Anim.createSprite({ image, alt: '', element: monster.element });
    // Tamanho da arte na arena, por espécie (só aparência; escala uniforme, entre 0,5 e 1,6).
    // O chefe fica bem maior, sempre com escala uniforme, e não usa o tamanho da espécie: todos têm o mesmo.
    const scale = monster.boss ? BOSS_SCALE : Number(definition?.battleScale) || 1;
    if (scale !== 1) sprite.style.setProperty('--art-scale', String(scale));
    element.append(sprite);
    stage.unitsBox.append(element);
    const remaining = monster.remainingHp ?? result.remaining?.[side]?.[index] ?? 0;
    stage.units.set(element.dataset.unit, { element, sprite, side, index, place: index, monster, hp: monster.maxHp, max: monster.maxHp, remaining, defeated: false });
    // Quem entrou machucado já aparece com a vida que tinha.
    setHp(stage.units.get(element.dataset.unit), monster.startHp ?? monster.maxHp, { instant: true });
  }));

  stage.observer = new ResizeObserver(() => layoutStage());
  stage.observer.observe(stage.arena);
  layoutStage();
  // Durante a luta, "Fechar" faria o mesmo que "Pular": só aparece no fim. No replay de uma parada, ele volta para ela.
  $('#bfClose').hidden = Battle.replay.back === undefined;
  requestAnimationFrame(() => $('.bf-controls .btn:not([hidden])')?.focus({ preventScroll: true }));
}

function layoutStage() {
  const stage = Battle.stage;
  if (!stage) return;
  if (Luta3d.on) return Luta3d.space(stage);
  const rect = stage.arena.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const kind = rect.width / rect.height >= 1.15 ? 'wide' : 'tall';
  const layout = LAYOUTS[kind];
  stage.layout = kind;
  stage.arena.dataset.layout = kind;
  const base = layout.sprite(rect.width, rect.height);
  for (const unit of stage.units.values()) {
    const [x, y, depth] = layout[unit.side === stage.near ? 'near' : 'far'][unit.index];
    const style = unit.element.style;
    style.left = `${x}%`;
    style.top = `${y}%`;
    style.setProperty('--size', `${Math.round(base * depth)}px`);
    style.zIndex = String(Math.round(y * 10));
    // Cada um olha para o adversário. Em tela alta, quem espera nos cantos olha para o centro.
    const looks = kind === 'tall' && x !== 50 ? (x < 50 ? 'right' : 'left') : unit.side === stage.near ? 'right' : 'left';
    unit.sprite.classList.toggle('is-mirrored', looks !== (def(unit.monster.id)?.facing || 'left'));
  }
  for (const unit of stage.units.values()) fitPlateName(unit.element.querySelector('.bf-name'));
  // Monstro grande no fundo da arena: a plaquinha desce até caber, para o nome não ser cortado no alto.
  for (const { element, monster } of stage.units.values()) {
    const plate = element.querySelector('.bf-plate');
    plate.style.top = plate.style.left = plate.style.zIndex = '';
    const above = 4 - (element.offsetTop - element.offsetHeight + plate.offsetTop);
    if (above > 0) { plate.style.top = `${Math.ceil(above)}px`; plate.style.zIndex = '1'; }
    // O chefe olha para a esquerda: sem espaço em cima, a plaquinha vai para o canto direito e não cobre a cabeça.
    if (above > 0 && monster.boss) plate.style.left = `${Math.max(0, Math.floor(rect.right - plate.getBoundingClientRect().right - 6))}px`;
  }
  // Em tela pequena, as plaquinhas de quem espera se afastam para os lados se a do ativo encostar nelas.
  if (kind === 'tall') {
    const units = [...stage.units.values()].map(unit => ({ unit, plate: unit.element.querySelector('.bf-plate') }));
    for (const { unit, plate } of units) {
      const front = units.find(other => other.unit.side === unit.side && other.unit.index === 0);
      if (!unit.index || !front) continue;
      const a = plate.getBoundingClientRect();
      const b = front.plate.getBoundingClientRect();
      if (a.bottom <= b.top || a.top >= b.bottom) continue;
      const onLeft = a.left < b.left;
      const over = onLeft ? a.right - b.left : b.right - a.left;
      const room = onLeft ? a.left - rect.left - 12 : rect.right - a.right - 4;
      const shift = Math.floor(Math.min(over + 2, room));
      if (over > 0 && shift > 0) plate.style.left = `${onLeft ? -shift : shift}px`;
    }
  }
  stage.fx.back.resize();
  stage.fx.front.resize();
}

function closeStageInternals() {
  const stage = Battle.stage;
  if (!stage) return;
  Luta3d.close();
  stage.observer?.disconnect();
  stage.fx.back.clear();
  stage.fx.front.clear();
  Battle.stage = null;
}

// ---------- atualização da interface ----------

function setHp(unit, hp, { instant = false } = {}) {
  if (!unit || hp === undefined || hp === null) return;
  unit.hp = Math.max(0, Math.min(unit.max, Number(hp)));
  const ratio = unit.max ? unit.hp / unit.max : 0;
  const fill = unit.element.querySelector('.bf-hp-fill');
  const lag = unit.element.querySelector('.bf-hp-lag');
  const plate = unit.element.querySelector('.bf-plate');
  if (instant) { fill.style.transition = lag.style.transition = 'none'; }
  fill.style.width = `${ratio * 100}%`;
  lag.style.width = `${ratio * 100}%`;
  plate.dataset.hp = ratio <= 0.25 ? 'low' : ratio <= 0.5 ? 'mid' : 'high';
  unit.element.querySelector('.bf-hp-text').textContent = `${Math.round(unit.hp)}/${Math.round(unit.max)}`;
  if (instant) requestAnimationFrame(() => { fill.style.transition = lag.style.transition = ''; });
}

function setShield(unit, shield) {
  if (!unit || shield === undefined || shield === null) return;
  const value = Math.max(0, Number(shield));
  unit.element.querySelector('.bf-hp-shield').style.width = `${Math.min(100, unit.max ? value / unit.max * 100 : 0)}%`;
  unit.sprite.classList.toggle('has-shield', value > 0);
}

function setActive(side, unit) {
  const stage = Battle.stage;
  const previous = stage.active[side];
  if (previous && previous !== unit) previous.element.classList.remove('is-active');
  stage.active[side] = unit;
  unit?.element.classList.add('is-active');
  updateAdvantage();
}

// Indicador de vantagem elemental entre os dois monstros do duelo atual.
function updateAdvantage() {
  const stage = Battle.stage;
  for (const unit of stage.units.values()) unit.element.querySelector('.bf-adv').hidden = true;
  const [a, b] = stage.active;
  if (!a || !b) return;
  for (const [self, other] of [[a, b], [b, a]]) {
    const multiplier = MC2Engine.elementMultiplier(self.monster.element, other.monster.element, C.elements);
    const chip = self.element.querySelector('.bf-adv');
    if (multiplier === 1) continue;
    chip.hidden = false;
    chip.dataset.kind = multiplier > 1 ? 'up' : 'down';
    chip.textContent = multiplier > 1 ? '▲' : '▼';
    chip.title = multiplier > 1 ? `Vantagem elemental contra ${other.monster.name}` : `Desvantagem elemental contra ${other.monster.name}`;
  }
}

function setActing(unit, acting) {
  unit?.element.classList.toggle('is-acting', acting);
}

function geometry(unit) {
  return Anim.geometry(unit.sprite, Battle.stage.scene);
}

// Números e avisos aparecem no canto superior do sprite, sem cobrir a placa nem o centro da arte.
function float(unit, text, kind, offset = 0) {
  const stage = Battle.stage;
  if (!stage || !unit) return;
  const { center, radius } = geometry(unit);
  const width = stage.scene.clientWidth;
  const side = center.x + radius * 1.6 > width ? -1 : 1;
  const x = Math.max(30, Math.min(width - 30, center.x + side * radius * 0.7));
  Fx.floatText(stage.texts, { x, y: center.y - radius * 0.45 + offset }, text, kind, { reduced: Anim.reduced(), speed: Anim.speed });
}

function banner(text, kind = '') {
  const element = $('#bfBanner');
  if (!element) return;
  element.textContent = text;
  element.dataset.kind = kind;
  if (kind === 'start') Som.play('start', Boolean(Battle.stage?.scene.classList.contains('lt-boss')));
  element.classList.remove('show');
  void element.offsetWidth;
  element.classList.add('show');
}

function abilityLabel(unit, text) {
  const stage = Battle.stage;
  if (!stage || !unit) return;
  // Acima da placa do monstro.
  const box = stage.scene.getBoundingClientRect();
  const plate = unit.element.querySelector('.bf-plate').getBoundingClientRect();
  const label = document.createElement('span');
  label.className = `bf-skill element-${unit.monster.element}`;
  label.textContent = text;
  label.style.left = `${Math.max(70, Math.min(box.width - 70, plate.left + plate.width / 2 - box.left))}px`;
  // Sem espaço em cima da placa, o nome do poder vai para baixo dela.
  label.style.top = `${plate.top - box.top < 30 ? plate.bottom - box.top + 18 : plate.top - box.top - 14}px`;
  stage.texts.append(label);
  const animation = label.animate([
    { opacity: 0, transform: 'translate(-50%, -50%) translateY(6px)' },
    { opacity: 1, transform: 'translate(-50%, -50%)', offset: 0.15 },
    { opacity: 1, transform: 'translate(-50%, -50%)', offset: 0.8 },
    { opacity: 0, transform: 'translate(-50%, -50%) translateY(-4px)' }
  ], { duration: Anim.ms(1200) });
  animation.onfinish = animation.oncancel = () => label.remove();
}

function logLine(beat) {
  const stage = Battle.stage;
  if (!stage) return;
  const { entry } = beat;
  const text = describe(beat);
  const mine = entry.side === stage.near;
  const box = $('#combatLog');
  if (box) {
    const line = document.createElement('p');
    line.className = mine ? 'is-near' : 'is-far';
    line.textContent = text;
    box.append(line);
    box.scrollTop = box.scrollHeight;
  }
  stage.recent.push({ text, mine });
  if (stage.recent.length > 3) stage.recent.shift();
  const ticker = $('#bfTicker');
  if (ticker) ticker.innerHTML = stage.recent.map(item => `<li class="${item.mine ? 'is-near' : 'is-far'}">${esc(item.text)}</li>`).join('');
}

// ---------- execução de cada ação ----------

const sleep = ms => Anim.wait(ms);

async function performAttack(entry) {
  const stage = Battle.stage;
  const actor = unitFor(entry.side, entry.instanceId, entry.monsterId);
  const target = unitFor(1 - entry.side, entry.targetInstanceId, entry.targetId);
  if (!actor || !target) return;
  setActing(actor, true);
  const element = actor.monster.element;
  const from = geometry(actor);
  const to = geometry(target);
  const duration = 820;
  // O projétil sai no avanço e chega no instante do impacto.
  const toward = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  // Sai em 14% da ação e chega em 52%, junto com o impacto (Anim.attack).
  setTimeout(() => Fx.projectile(stage.fx, element, toward(from.center, to.center, 0.15), toward(to.center, from.center, 0.2), Anim.ms(duration * 0.38), { scale: from.radius / 60, critical: entry.critical }), Anim.ms(duration * 0.14));
  await Anim.attack(actor.sprite, target.sprite, stage.scene, {
    duration,
    onImpact: () => {
      if (Battle.stage !== stage) return;
      // O golpe acerta a borda do alvo virada para o atacante, sem cobrir o centro da arte.
      const where = geometry(target);
      const source = geometry(actor).center;
      const dx = source.x - where.center.x;
      const dy = source.y - where.center.y;
      const length = Math.hypot(dx, dy) || 1;
      const point = { x: where.center.x + dx / length * where.radius * 0.6, y: where.center.y + dy / length * where.radius * 0.45 };
      Fx.impact(stage.fx, element, point, { radius: where.radius, feet: where.feet, strength: entry.critical ? 1.4 : 1 });
      Som.play('hit', element, entry.critical);
      Fx.hitSpark(stage.fx, point, entry.critical);
      if (entry.bleed) Golpes.play('Polektor', actor, target);
      if (entry.critical && !Anim.reduced()) Fx.shake(stage.scene, 5, Anim.speed);
      Anim.hit(target.sprite, actor.sprite, stage.scene, { critical: entry.critical });
      setHp(target, entry.targetHp);
      setShield(target, entry.targetShield);
      float(target, `-${entry.damage}`, entry.critical ? 'crit' : 'damage');
      if (entry.critical) float(target, 'CRÍTICO!', 'crit-label', 26);
      else if (entry.elementMultiplier > 1) float(target, 'Vantagem!', 'advantage', 24);
      else if (entry.elementMultiplier < 1) float(target, 'Resistido', 'resist', 24);
      else if (entry.bleed) float(target, 'Sangrando!', 'crit-label', 24);
    }
  });
  setActing(actor, false);
}

async function performAbility(entry) {
  const stage = Battle.stage;
  const owner = unitFor(entry.side, entry.instanceId, entry.monsterId);
  if (!owner) return;
  const ability = abilityOf(entry.monsterId);
  const visual = Fx.abilityVisual(ability?.type);
  const opponent = stage.active[1 - entry.side];
  const failed = entry.stunned === false;
  const effectUnit = visual.on === 'target' && opponent ? opponent : owner;
  setActing(owner, true);
  abilityLabel(owner, ability?.name || entry.action);
  Som.play('power', owner.monster.element, entry.side === 1);
  const motion = visual.motion === 'defend' ? Anim.defend(owner.sprite) : Anim.special(owner.sprite);
  if (!failed) {
    setTimeout(() => {
      if (Battle.stage !== stage) return;
      if (!Golpes.play(entry.monsterId, owner, opponent)) Fx.abilityEffect(stage.fx, visual.effect, owner.monster.element, geometry(effectUnit));
    }, Anim.ms(160));
  }
  if (entry.hp !== undefined) setHp(owner, entry.hp);
  if (entry.healing !== undefined) {
    float(owner, `+${entry.healing}`, 'heal');
  }
  if (entry.shield !== undefined) {
    setShield(owner, entry.shield);
    float(owner, `Escudo ${entry.shield}`, 'shield');
  }
  if (failed) float(effectUnit, 'Sem efeito', 'resist');
  else if (entry.stunned) float(effectUnit, 'Atordoado!', 'stun');
  else if (visual.text && entry.healing === undefined && entry.shield === undefined) float(effectUnit, visual.text, 'info');
  await motion;
  setActing(owner, false);
}

async function performBeat(beat) {
  const stage = Battle.stage;
  const { entry, kind } = beat;
  const unit = unitFor(entry.side, entry.instanceId, entry.monsterId);
  logLine(beat);
  switch (kind) {
    case 'attack':
      await performAttack(entry);
      return sleep(150);
    case 'ability':
      await performAbility(entry);
      return sleep(120);
    case 'tick-heal':
      if (!unit) return;
      setHp(unit, entry.hp);
      float(unit, `+${entry.healing}`, 'heal');
      Fx.abilityEffect(stage.fx, 'heal', unit.monster.element, geometry(unit));
      return sleep(480);
    case 'tick-bleed':
      if (!unit) return;
      setHp(unit, entry.hp);
      float(unit, `-${entry.damage}`, 'damage');
      Fx.abilityEffect(stage.fx, 'bleed', unit.monster.element, geometry(unit));
      return sleep(420);
    case 'tick-reduce':
      if (!unit) return;
      Fx.abilityEffect(stage.fx, 'veil', unit.monster.element, geometry(unit));
      float(unit, 'Dano reduzido', 'info');
      return sleep(380);
    case 'stunned':
      if (!unit) return;
      setActing(unit, true);
      Fx.abilityEffect(stage.fx, 'stun', 'Elétrico', geometry(unit));
      float(unit, 'Atordoado', 'stun');
      await Anim.stunned(unit.sprite);
      setActing(unit, false);
      return sleep(150);
    case 'surge':
      if (!unit) return;
      float(unit, 'Surto de energia!', 'advantage');
      Fx.aura(stage.fx, unit.monster.element, { ...geometry(unit).center, feetY: geometry(unit).feet.y }, geometry(unit).radius, 450);
      return sleep(420);
    case 'defeat':
      if (!unit) return;
      unit.defeated = true;
      Som.play('down');
      unit.element.classList.remove('is-active');
      unit.element.classList.add('is-defeated');
      if (stage.active[unit.side] === unit) stage.active[unit.side] = null;
      updateAdvantage();
      await Anim.defeat(unit.sprite, { side: unit.side === stage.near ? -1 : 1 });
      return sleep(160);
    case 'enter':
      if (!unit) return;
      setActive(unit.side, unit);
      banner(`${entry.actor} entra no duelo`, unit.side === stage.near ? 'near' : 'far');
      await Anim.engage(unit.sprite);
      return sleep(200);
    default:
      return sleep(250);
  }
}

async function intro(token) {
  const stage = Battle.stage;
  if (Luta3d.on) return Luta3d.intro(token);
  const units = [...stage.units.values()];
  const push = stage.layout === 'wide' ? 60 : 50;
  const chief = units.find(unit => unit.monster.boss);
  if (chief) {
    chief.element.querySelector('.bf-evo').innerHTML = '<svg viewBox="0 0 24 18" aria-hidden="true"><path d="M2 16 1 4l6 5 5-8 5 8 6-5-1 12Z"/></svg>Chefe';
    Golpes.boss();
    if (!Anim.reduced()) Fx.shake(stage.scene, 7, Anim.speed);
  }
  await Promise.all(units.map((unit, order) => {
    const near = unit.side === stage.near;
    const dx = stage.layout === 'wide' ? (near ? -push : push) : 0;
    const dy = stage.layout === 'tall' ? (near ? push : -push) : 0;
    return Anim.enter(unit.sprite, { dx, dy, delay: unit.index * 110 + (near ? 0 : 60) + order * 0 });
  }));
  if (token !== Battle.playback) return;
  const first = [0, 1].map(side => units.find(unit => unit.side === side && unit.index === 0));
  first.forEach(unit => unit && setActive(unit.side, unit));
  banner(chief ? `Chefe ${chief.monster.name}` : 'Batalha!', 'start');
  await Promise.all(first.map(unit => unit && Anim.engage(unit.sprite)));
  await sleep(380);
}

async function finale(token) {
  await celebrate(token);
  if (token === Battle.playback) showResult();
}
async function celebrate(token) {
  const stage = Battle.stage;
  if (!stage || token !== Battle.playback) return;
  const { result } = Battle.replay;
  stage.active = [null, null];
  for (const unit of stage.units.values()) unit.element.classList.remove('is-active');
  updateAdvantage();
  if (Luta3d.on) { Luta3d.call('fim', result.winner); return sleep(result.winner === null ? 500 : 1200); }
  // O monstro que venceu fica normal, sem comemorar (pedido do dono).
  await sleep(400);
}

async function playReplay(token = Battle.playback) {
  const beats = Battle.beats;
  await intro(token);
  for (let index = 0; index < beats.length; index++) {
    if (token !== Battle.playback || !Battle.stage) return;
    await performBeat(beats[index]);
  }
  await finale(token);
}

// Pular para o fim: aplica o estado final sem animações.
function skipToEnd() {
  const stage = Battle.stage;
  if (!stage) return;
  Battle.playback++;
  stage.fx.back.clear();
  stage.fx.front.clear();
  stage.root.getAnimations?.({ subtree: true }).forEach(animation => animation.cancel());
  stage.texts.innerHTML = '';
  const box = $('#combatLog');
  if (box) box.innerHTML = '';
  stage.recent = [];
  for (const beat of Battle.beats) logLine(beat);
  for (const unit of stage.units.values()) {
    setHp(unit, unit.remaining, { instant: true });
    setShield(unit, 0);
    unit.element.classList.remove('is-active', 'is-acting');
    unit.defeated = unit.remaining <= 0;
    unit.element.classList.toggle('is-defeated', unit.defeated);
    if (unit.defeated) Anim.setDefeated(unit.sprite, unit.side === stage.near ? -1 : 1);
  }
  stage.active = [null, null];
  updateAdvantage();
  showResult();
}

function showResult() {
  const stage = Battle.stage;
  const box = $('#bfResult');
  if (!stage || !box) return;
  const { result, resultHtml, actionsHtml } = Battle.replay;
  const won = result.winner === 0;
  Som.play(won ? 'win' : result.winner === null ? 'draw' : 'loss');
  const units = [...stage.units.values()];
  // Quem terminou a luta de pé aparece no alto do quadro.
  const hero = won && (units.find(unit => unit.side === 0 && unit === stage.active[0] && unit.remaining > 0) || units.find(unit => unit.side === 0 && unit.remaining > 0));
  const heroPic = hero && MonCardsMonsterCard.battleImageFor(def(hero.monster.id) || { id: hero.monster.id }, 'jovem', hero.monster.variant);
  const team = side => units.filter(unit => unit.side === side)
    .map(unit => `<span class="${unit.remaining > 0 ? '' : 'is-out'}">${esc(unit.monster.name)} <small>${Math.round(unit.remaining)}/${Math.round(unit.max)}</small></span>`).join('');
  box.innerHTML = `<div class="bf-end${hero ? ' has-hero' : ''}">${hero ? `<img class="bf-end-hero" src="./Assets/${esc(String(heroPic).replace(/^\.\/Assets\//, ''))}" alt="${esc(hero.monster.name)}">` : ''}<div class="bf-result-card" data-outcome="${won ? 'win' : result.winner === null ? 'draw' : 'loss'}" role="status">
      <h3>${won ? 'Vitória!' : result.winner === null ? 'Empate' : 'Derrota'}</h3>
      ${resultHtml}
      <div class="row">${actionsHtml}</div>
      <div class="bf-more"><button class="bf-again" type="button" id="bfReplay">Assistir de novo</button><button class="bf-again" type="button" id="bfLives" aria-expanded="false" aria-controls="bfSurvivors">Vida de cada um</button></div>
      <div class="bf-survivors" id="bfSurvivors" hidden><div><small>Sua equipe</small>${team(0)}</div><div><small>Adversários</small>${team(1)}</div></div>
    </div></div>`;
  $('#bfLives').onclick = event => { const list = $('#bfSurvivors'); list.hidden = !list.hidden; event.currentTarget.setAttribute('aria-expanded', String(!list.hidden)); if (!list.hidden) list.scrollIntoView({ block: 'nearest' }); };
  box.hidden = false;
  $('#bfSkip').hidden = $('#bfSpeed').hidden = true;
  $('#bfClose').hidden = false;
  requestAnimationFrame(() => box.querySelector('.btn')?.focus({ preventScroll: true }));
}

function startReplay() {
  const token = ++Battle.playback;
  Anim.speed = Battle.speed;
  buildStage();
  const stage = Battle.stage;
  stage.fx.back.speed = stage.fx.front.speed = Battle.speed;
  Battle.beats = buildBeats(Battle.replay.result.log || []);
  // Fechado ou trocado antes do primeiro quadro: não começa.
  requestAnimationFrame(() => { if (token === Battle.playback) playReplay(token); });
}

// A página atrás da luta não recebe foco nem leitor de tela.
function setBehind(inert) { for (const id of ['hud', 'app', 'tabs']) document.getElementById(id).inert = inert; }

function closeReplay() {
  Battle.playback++;
  closeStageInternals();
  $('#battle-stage-root').innerHTML = '';
  document.body.classList.remove('battle-stage-open');
  setBehind(false);
  Battle.replay = null;
}

// Mostra uma luta já resolvida pelas regras. O resultado vem pronto: aqui só se apresenta.
function openBattle(replay) {
  Battle.replay = replay;
  startReplay();
}

function toggleInspect(key) {
  const stage = Battle.stage;
  const box = $('#bfInspect');
  if (!stage || !box) return;
  const unit = stage.units.get(key);
  if (!unit || box.dataset.unit === key) { box.hidden = true; box.dataset.unit = ''; return; }
  box.innerHTML = inspectHtml(unit);
  box.dataset.unit = key;
  box.dataset.side = unit.side === stage.near ? 'near' : 'far';
  box.hidden = false;
}

document.addEventListener('click', event => {
  if (!Battle.stage) return;
  const target = event.target.closest('button');
  if (!target) return;
  if (target.id === 'bfSkip') skipToEnd();
  else if (target.id === 'bfReplay') startReplay();
  else if (target.id === 'bfSpeed') {
    Battle.speed = Battle.speed >= 4 ? 1 : Battle.speed * 2;
    Anim.speed = Battle.speed;
    Battle.stage.fx.back.speed = Battle.stage.fx.front.speed = Battle.speed;
    target.textContent = `${Battle.speed}×`;
  } else if (target.dataset.unit) toggleInspect(target.dataset.unit);
});

// O palco é um diálogo, como no MonCards: Esc fecha (primeiro os detalhes, depois a luta) e o foco fica preso dentro dele.
document.addEventListener('keydown', event => {
  const dialog = $('#battle-stage-root .bf-stage');
  if (!dialog) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    const inspect = $('#bfInspect');
    if (!inspect.hidden) { inspect.hidden = true; inspect.dataset.unit = ''; } else closeBattle();
    return;
  }
  if (event.key !== 'Tab') return;
  const focusable = [...dialog.querySelectorAll('button:not([disabled]), summary')].filter(element => element.offsetParent !== null);
  const first = focusable[0];
  const last = focusable.at(-1);
  if (!dialog.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
  else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}, true);
