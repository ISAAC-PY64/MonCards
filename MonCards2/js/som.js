'use strict';

// Os sons do jogo, criados na hora pelo aparelho (WebAudio): nenhum arquivo é baixado.
// Só há som depois do primeiro toque (regra dos navegadores) e com o jogo à vista. No iPhone, a chave de silêncio vale, e a
// música que a pessoa já estava ouvindo continua tocando. Durante o foco, os golpes do treino não fazem barulho: só o fim avisa.
// Uma falha no som nunca pode atrapalhar o jogo: tudo passa por `Som.play`.

const SOUND_KEY = 'moncards2-som';
const SOUND_LEVELS = { nao: 0, baixo: .6, medio: 1.2, alto: 2 };
const soundChoice = () => { try { const value = localStorage.getItem(SOUND_KEY); return value in SOUND_LEVELS ? value : 'medio'; } catch { return 'medio'; } };

const Som = {
  ctx: null, out: null, echo: null, hiss: null, wind: null, last: {}, foot: 0, bird: 0,

  // Num toque: cria o som ou o acorda.
  wake() {
    if (soundChoice() === 'nao') return;
    try {
      if (!Som.ctx) {
        if (navigator.audioSession) navigator.audioSession.type = 'ambient';
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) return;
        Som.build(new Context());
      }
      if (Som.ctx.state !== 'running' && !document.hidden) Som.ctx.resume().catch(() => {});
    } catch (error) { console.error(error); }
  },
  build(ctx) {
    const rate = ctx.sampleRate;
    const noise = ctx.createBuffer(1, rate * 2, rate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // Um eco curto e leve, para os sons não ficarem secos.
    const room = ctx.createBuffer(2, Math.floor(rate * 1.1), rate);
    // Cada volta do eco perde os agudos, como num lugar de verdade: sem isso, sobra um chiado.
    for (let side = 0; side < 2; side++) { const wall = room.getChannelData(side); let soft = 0; for (let i = 0; i < wall.length; i++) { const left = 1 - i / wall.length; soft += ((Math.random() * 2 - 1) - soft) * (.12 + .5 * left); wall[i] = soft * 1.6 * left ** 3.4; } }
    const air = ctx.createBiquadFilter();
    air.type = 'highshelf'; air.frequency.value = 5200; air.gain.value = -5;
    const out = ctx.createGain(), limit = ctx.createDynamicsCompressor(), echo = ctx.createConvolver(), wet = ctx.createGain();
    echo.buffer = room;
    wet.gain.value = .22;
    out.gain.value = SOUND_LEVELS[soundChoice()];
    limit.threshold.value = -14; limit.ratio.value = 6; limit.attack.value = .003; limit.release.value = .16;
    echo.connect(wet).connect(out);
    out.connect(air).connect(limit).connect(ctx.destination);
    Object.assign(Som, { ctx, out, echo, hiss: noise, wind: null });
  },
  volume() {
    if (Som.out) Som.out.gain.setTargetAtTime(SOUND_LEVELS[soundChoice()], Som.ctx.currentTime, .05);
    Som.wake();
  },

  // Uma nota: f = altura, to = altura no fim, d = duração, v = volume, a = subida, t = quando começa, cut = abafa os agudos.
  tone({ f, to = f, d = .2, v = .2, a = .005, t = 0, type = 'sine', cut = 0, echo = 0 }) {
    const { ctx } = Som, start = ctx.currentTime + t, source = ctx.createOscillator(), gain = ctx.createGain();
    source.type = type;
    source.frequency.setValueAtTime(f, start);
    if (to !== f) source.frequency.exponentialRampToValueAtTime(to, start + d);
    Som.shape(source, gain, start, d, v, a, cut && { type: 'lowpass', f: cut }, echo);
  },
  // Um sopro: batidas, vento, água e folhas. type/f/to/q: o filtro.
  puff({ f = 1000, to = f, d = .2, v = .2, a = .003, t = 0, type = 'bandpass', q = .8, echo = 0 }) {
    const { ctx } = Som, start = ctx.currentTime + t, source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = Som.hiss;
    source.loop = true;
    Som.shape(source, gain, start, d, v, a, { type, f, to, q }, echo, Math.random());
  },
  shape(source, gain, start, d, v, a, filter, echo, offset) {
    const { ctx } = Som;
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002, v), start + a);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0001, v * .02), start + Math.max(a + .01, d));
    gain.gain.linearRampToValueAtTime(0, start + Math.max(a + .01, d) + .04);
    let node = source;
    if (filter) {
      const pass = ctx.createBiquadFilter();
      pass.type = filter.type;
      pass.frequency.setValueAtTime(filter.f, start);
      if (filter.to && filter.to !== filter.f) pass.frequency.exponentialRampToValueAtTime(filter.to, start + d);
      if (filter.q) pass.Q.value = filter.q;
      node = source.connect(pass);
    }
    node.connect(gain).connect(Som.out);
    if (echo) { const send = ctx.createGain(); send.gain.value = echo; gain.connect(send).connect(Som.echo); }
    if (offset === undefined) source.start(start); else source.start(start, offset);
    source.stop(start + d + .05);
  },
  // Nota de madeira, redonda e curta: a voz dos botões e dos prêmios.
  wood(f, t = 0, v = .2, d = .32) { Som.tone({ f, t, v, d, echo: .5 }); Som.tone({ f: f * 3.93, t, v: v * .22, d: d * .3 }); },
  bell(f, t = 0, v = .16, d = 1.4) { Som.tone({ f, t, v, d, echo: 1 }); Som.tone({ f: f * 2.01, t, v: v * .4, d: d * .7, echo: 1 }); Som.tone({ f: f * 3.02, t, v: v * .16, d: d * .4 }); },

  // Uma falha aqui nunca chega ao jogo. O mesmo som não se repete em menos de 45 ms.
  play(name, ...values) {
    try {
      if (!Som.ctx || Som.ctx.state !== 'running' || document.hidden || soundChoice() === 'nao') return;
      const now = performance.now();
      if (now - (Som.last[name] || -1e9) < 45) return;
      Som.last[name] = now;
      SOUNDS[name](...values);
    } catch (error) { console.error(error); }
  },

  // Vento leve e passarinhos na Jornada e no Santuário.
  nature() {
    try {
      if (!Som.ctx || Som.ctx.state !== 'running') return;
      const here = soundChoice() !== 'nao' && !document.hidden && !Battle.stage && (Jornada.running || Grove.running);
      if (here && !Som.wind) {
        const { ctx } = Som, source = ctx.createBufferSource(), pass = ctx.createBiquadFilter(), gain = ctx.createGain(), sway = ctx.createOscillator(), depth = ctx.createGain();
        source.buffer = Som.hiss; source.loop = true;
        pass.type = 'lowpass'; pass.frequency.value = 420; pass.Q.value = .3;
        sway.frequency.value = .11; depth.gain.value = 150;
        sway.connect(depth).connect(pass.frequency);
        gain.gain.value = .0001;
        gain.gain.setTargetAtTime(.032, ctx.currentTime, 1.2);
        source.connect(pass).connect(gain).connect(Som.out);
        source.start(); sway.start();
        Som.wind = { gain, stop: [source, sway] };
      } else if (!here && Som.wind) {
        const { gain, stop } = Som.wind;
        Som.wind = null;
        gain.gain.setTargetAtTime(.0001, Som.ctx.currentTime, .25);
        for (const node of stop) node.stop(Som.ctx.currentTime + 1.5);
      }
      if (here && performance.now() > Som.bird) { if (Som.bird) Som.play('bird'); Som.bird = performance.now() + 6000 + Math.random() * 14000; }
    } catch (error) { console.error(error); }
  }
};

// O que cada elemento acrescenta ao golpe. k: a força, 1 no golpe comum.
const ELEMENT_SOUNDS = {
  Fogo: k => { Som.puff({ f: 1500, to: 260, d: .34, v: .3 * k, q: .7, echo: .3 }); },
  'Água': k => { [420, 610, 820].forEach((f, i) => Som.tone({ f, to: f * 1.5, t: i * .045, d: .12, v: .12 * k, echo: .4 })); Som.puff({ f: 900, to: 420, d: .22, v: .16 * k }); },
  Natureza: k => { Som.puff({ f: 3200, to: 1900, d: .2, v: .16 * k, q: 1.4 }); Som.tone({ f: 520, to: 390, d: .16, v: .1 * k, type: 'triangle' }); },
  'Elétrico': k => { [0, .05, .1].forEach(t => Som.tone({ f: 1500 - t * 6000, to: 260, t, d: .06, v: .07 * k, type: 'sawtooth', cut: 3800 })); Som.puff({ f: 5200, d: .1, v: .12 * k, type: 'highpass' }); },
  Terra: k => { Som.tone({ f: 105, to: 42, d: .3, v: .4 * k }); Som.puff({ f: 480, to: 160, d: .2, v: .26 * k, q: .6 }); },
  Gelo: k => { [2093, 2794, 3520].forEach((f, i) => Som.tone({ f, t: i * .035, d: .3, v: .05 * k, echo: .8 })); Som.puff({ f: 6000, d: .07, v: .1 * k, type: 'highpass' }); },
  Normal: () => {}
};
const elementSound = (element, k) => (ELEMENT_SOUNDS[element] || ELEMENT_SOUNDS.Normal)(k);
// Nada na natureza soa duas vezes igual: um pouco para cima ou para baixo.
const vary = (amount = .08) => 1 + (Math.random() * 2 - 1) * amount;
// O passo em cada chão: o peso do pé, grave e curto, e o que ele amassa ou raspa. Tudo baixo, por baixo dos outros sons.
const STEPS = {
  grama: (k, v) => { Som.tone({ f: 88 * k, to: 58, d: .07, v: .03 * v, a: .01 }); Som.puff({ f: 1250 * k, to: 480, d: .12, v: .055 * v, a: .028, type: 'lowpass', q: .3 }); },
  terra: (k, v) => { Som.tone({ f: 96 * k, to: 60, d: .07, v: .045 * v, a: .007 }); Som.puff({ f: 880 * k, to: 320, d: .09, v: .1 * v, a: .014, type: 'lowpass', q: .3 }); },
  pedra: (k, v) => { Som.tone({ f: 210 * k, to: 130, d: .05, v: .05 * v, a: .004 }); Som.puff({ f: 1150 * k, to: 520, d: .06, v: .1 * v, a: .006, type: 'lowpass', q: .4 }); },
  madeira: (k, v) => { Som.tone({ f: 168 * k, to: 112, d: .09, v: .06 * v, a: .005, type: 'triangle', echo: .15 }); Som.puff({ f: 800 * k, to: 340, d: .05, v: .08 * v, a: .006, type: 'lowpass', q: .3 }); }
};
const C5 = 523.25, note = steps => C5 * 2 ** (steps / 12);

const SOUNDS = {
  // telas
  tap() { Som.wood(note(4) * vary(.012), 0, .12, .15); },
  main() { Som.wood(note(0), 0, .15, .2); Som.wood(note(7), .06, .13, .26); },
  close() { Som.wood(note(0), 0, .1, .16); Som.wood(note(-5), .05, .08, .18); },
  tab() { Som.wood(note(7) * vary(.012), 0, .11, .14); },
  portal() { Som.puff({ f: 260, to: 2600, d: .75, v: .2, a: .3, q: 2.2, echo: .7 }); [0, 7, 12, 19].forEach((step, i) => Som.tone({ f: note(step - 12), to: note(step - 5), t: i * .07, d: .7, v: .06, a: .15, echo: .8 })); },
  step(ground) { Som.foot ^= 1; (STEPS[ground] || STEPS.grama)((Som.foot ? 1.05 : .95) * vary(.07), vary(.22)); },
  door(shut) { Som.puff({ f: 380, to: 620, d: .2, v: .05, a: .09, q: 2.4 }); Som.tone({ f: shut ? 150 : 185, to: shut ? 88 : 130, t: .17, d: .13, v: shut ? .17 : .1, a: .004, type: 'triangle', echo: .3 }); },
  pet() { [[12, 0], [16, .09], [19, .18]].forEach(([step, t]) => Som.tone({ f: note(step), to: note(step + 2), t, d: .13, v: .09, echo: .5 })); },
  bird() { const base = 2300 + Math.random() * 1500, count = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < count; i++) Som.tone({ f: base * (1 + Math.random() * .18), to: base * (.82 + Math.random() * .5), t: i * (.11 + Math.random() * .05), d: .09, v: .016 + Math.random() * .012, a: .015, echo: 1.6 }); },
  // luta
  start(chief) {
    const low = chief ? 65 : 82;
    [0, .17].forEach(t => { Som.tone({ f: low * 1.8, to: low * .7, t, d: .3, v: .42 }); Som.puff({ f: 300, to: 120, t, d: .13, v: .2 }); });
    (chief ? [-24, -17, -12, -11] : [-12, -5, 0]).forEach(step => Som.tone({ f: note(step), t: .34, d: chief ? 1.3 : .8, v: .085, a: .04, type: 'sawtooth', cut: chief ? 900 : 1500, echo: .7 }));
  },
  hit(element, strong) {
    // O corpo do golpe é o grave; o estalo é curto e abafado.
    const k = strong ? 1.35 : 1, turn = vary();
    Som.tone({ f: (strong ? 210 : 175) * turn, to: 52, d: strong ? .26 : .18, v: .4 * k });
    Som.puff({ f: (strong ? 1300 : 1500) * turn, to: 340, d: strong ? .14 : .09, v: .2 * k, type: 'lowpass', q: .4 });
    if (strong) Som.bell(note(9), .01, .07, .5);
    elementSound(element, k * .9);
  },
  power(element, foe) {
    const base = foe ? -17 : -12;
    Som.puff({ f: 300, to: 3200, d: .42, v: .14, a: .28, q: 1.6, echo: .4 });
    [0, 7, 12].forEach((step, i) => Som.tone({ f: note(base + step), to: note(base + step + 5), t: i * .06, d: .5, v: .08, a: .05, type: 'triangle', echo: .7 }));
    setTimeout(() => { try { elementSound(element, 1.2); } catch { /* só o som */ } }, 360);
  },
  heal() { [0, 4, 7, 12].forEach((step, i) => Som.bell(note(step), i * .07, .06, .5)); },
  shield() { Som.bell(note(-3), 0, .1, .6); Som.bell(note(4), .05, .07, .6); Som.puff({ f: 3000, d: .06, v: .08 }); },
  swap() { Som.puff({ f: 500, to: 1800, d: .2, v: .13, a: .08, q: 1.2 }); Som.wood(note(2), .12, .12, .2); },
  down() { Som.tone({ f: 392, to: 98, d: .6, v: .16, type: 'triangle', echo: .5 }); Som.tone({ f: 90, to: 40, t: .36, d: .3, v: .36 }); Som.puff({ f: 340, to: 130, t: .38, d: .22, v: .18 }); },
  win() {
    [[0, 0], [4, .13], [7, .26], [12, .42]].forEach(([step, t], i) => { const d = i === 3 ? 1.1 : .24; Som.tone({ f: note(step), t, d, v: .13, a: .012, type: 'sawtooth', cut: 2200, echo: .6 }); Som.tone({ f: note(step - 12), t, d, v: .11, type: 'triangle' }); });
    [4, 7, 16].forEach(step => Som.tone({ f: note(step), t: .42, d: 1.1, v: .06, a: .02, type: 'sawtooth', cut: 1900, echo: .6 }));
    [19, 24, 28].forEach((step, i) => Som.bell(note(step), .56 + i * .09, .035, .7));
  },
  loss() { [[7, 0], [3, .24], [0, .48], [-5, .74]].forEach(([step, t], i) => Som.tone({ f: note(step - 12), t, d: i === 3 ? 1.1 : .36, v: .13, a: .03, type: 'triangle', echo: .7 })); },
  draw() { Som.bell(note(0), 0, .09, .7); Som.bell(note(0), .22, .08, .8); },
  // prêmios
  coin() { Som.tone({ f: note(23), d: .07, v: .07, type: 'triangle' }); Som.tone({ f: note(28), t: .07, d: .34, v: .08, type: 'triangle', echo: .4 }); },
  prize() { [0, 4, 7, 11, 14].forEach((step, i) => Som.wood(note(step + 5), i * .075, .13, .4)); Som.bell(note(24), .42, .05, .9); },
  level() { [0, 5, 9, 12, 17].forEach((step, i) => Som.tone({ f: note(step), t: i * .085, d: i === 4 ? .9 : .2, v: .11, type: 'triangle', echo: .6 })); Som.bell(note(29), .4, .04, .9); },
  crack(turn = 1) { Som.puff({ f: 2400, to: 900, d: .07, v: .32, q: 1.5 }); Som.puff({ f: 3000, to: 1400, t: .05, d: .04, v: .13, q: 2 }); Som.wood(note(turn * 2), 0, .1, .14); },
  hatch() { Som.puff({ f: 1800, to: 500, d: .16, v: .24, a: .01 }); [0, 4, 7, 12, 16, 19].forEach((step, i) => Som.bell(note(step), .12 + i * .07, .075, .9)); },
  // foco
  focus() { Som.bell(note(-5), 0, .11, 1.8); Som.bell(note(2), .22, .08, 1.8); },
  done() { [[0, 0], [4, .28], [7, .56]].forEach(([step, t]) => Som.bell(note(step), t, .15, 2.2)); }
};

// O som de cada janela que se abre com uma notícia.
const SHEET_SOUNDS = { foco: 'done', guardado: 'done', premio: 'prize', nivel: 'level', treinado: 'level', ganhos: 'prize', protetor: 'prize', campeao: 'win', capas: 'prize', obrigado: 'prize', anonovo: 'prize', comprado: 'prize' };

for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, () => Som.wake(), { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!Som.ctx) return; if (document.hidden) Som.ctx.suspend().catch(() => {}); else Som.wake(); });
document.addEventListener('click', event => {
  const button = event.target.closest?.('button, a.btn, summary');
  if (!button || button.disabled) return;
  const { dataset } = button;
  const action = dataset.act;
  // Estes já têm o próprio som.
  if (dataset.cross || ['tap-egg', 'haven-pet', 'tour-go', 'to-haven'].includes(action)) return;
  Som.play(button.matches('.sheet-close, [data-act="close"]') ? 'close' : dataset.view ? 'tab' : button.matches('.btn.gold') ? 'main' : 'tap');
}, true);
setInterval(() => Som.nature(), 700);

// Na Conta.
const soundHtml = () => `<label class="notice-hour">Sons <select id="sound">${[['nao', 'Desligados'], ['baixo', 'Baixos'], ['medio', 'Médios'], ['alto', 'Altos']].map(([value, label]) => `<option value="${value}" ${soundChoice() === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`;
document.addEventListener('change', event => {
  if (event.target.id !== 'sound') return;
  try { localStorage.setItem(SOUND_KEY, event.target.value); } catch { /* sem armazenamento, só não lembra */ }
  Som.volume();
  setTimeout(() => Som.play('prize'), 120);
});
