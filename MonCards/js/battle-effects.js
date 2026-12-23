'use strict';

// Efeitos elementais e de impacto da arena. Tudo é desenhado AO REDOR do monstro,
// com partículas (battle-particles.js) e pequenos textos flutuantes; a arte do monstro
// nunca é coberta nem alterada. Os efeitos dependem só do elemento e do TIPO de
// habilidade, nunca da espécie: um monstro novo ganha efeitos sem código novo.
//
// `fx` é { front, back }: camadas de partículas na frente e atrás dos monstros.
// Pontos ({ x, y }) são em pixels, relativos à arena.

const MonCardsBattleFx = (() => {
  const { emitter, rand, TAU } = MonCardsParticles;

  const palettes = {
    Fogo: { main: '#ff7a2f', light: '#ffd36b', dark: '#c2321b' },
    Água: { main: '#3fa9f5', light: '#bfe9ff', dark: '#1d5fa8' },
    Natureza: { main: '#5fc15a', light: '#d2f7a4', dark: '#2f7d3a' },
    Elétrico: { main: '#ffd93b', light: '#fff7b8', dark: '#d49a00' },
    Terra: { main: '#b98a55', light: '#e6c79c', dark: '#6e4f2f' },
    Gelo: { main: '#8fe3ff', light: '#f2fdff', dark: '#4aa6cf' },
    Normal: { main: '#ffd76a', light: '#fff8dc', dark: '#c79a2e' }
  };
  const neutral = { main: '#c9b8ff', light: '#ffffff', dark: '#6d5bb0' };
  const palette = element => palettes[element] || neutral;

  // Partículas características de cada elemento: (camada, ponto, paleta, força) → cria partículas.
  const motes = {
    Fogo(layer, x, y, c, s = 1) {
      layer.add({ x, y, vx: rand(-25, 25) * s, vy: rand(-90, -40) * s, ay: -30, drag: 1.2, life: rand(0.5, 0.9), size: rand(2.5, 5) * s, size2: 0.5, shape: 'glow', color: Math.random() < 0.5 ? c.main : c.light, blend: 'lighter' });
    },
    Água(layer, x, y, c, s = 1) {
      if (Math.random() < 0.5) layer.add({ x, y, vx: rand(-20, 20), vy: rand(-60, -25), drag: 1, life: rand(0.6, 1), size: rand(2.5, 5) * s, shape: 'bubble', color: c.light, alpha: 0.9, fade: 'inout' });
      else layer.add({ x, y, vx: rand(-50, 50) * s, vy: rand(-80, -20) * s, ay: 260, life: rand(0.4, 0.7), size: rand(1.5, 3), shape: 'dot', color: c.main });
    },
    Natureza(layer, x, y, c, s = 1) {
      layer.add({ x, y, vx: rand(-40, 40) * s, vy: rand(-50, -10) * s, ay: 30, drag: 1.4, life: rand(0.7, 1.1), size: rand(3, 5.5) * s, shape: 'leaf', color: Math.random() < 0.6 ? c.main : c.dark, rot: rand(0, TAU), vr: rand(-5, 5), fade: 'inout' });
    },
    Elétrico(layer, x, y, c, s = 1) {
      const angle = rand(0, TAU);
      const length = rand(8, 18) * s;
      layer.add({ x, y, life: rand(0.08, 0.18), size: 4, shape: 'bolt', tx: Math.cos(angle) * length, ty: Math.sin(angle) * length, segments: 4, line: 1.4, color: c.light, color2: 'rgba(255,217,59,.4)', blend: 'lighter', fade: 'none' });
    },
    Terra(layer, x, y, c, s = 1) {
      layer.add({ x, y, vx: rand(-45, 45) * s, vy: rand(-110, -50) * s, ay: 420, life: rand(0.5, 0.8), size: rand(2, 4.5) * s, shape: 'rock', color: Math.random() < 0.5 ? c.main : c.dark, rot: rand(0, TAU), vr: rand(-6, 6), fade: 'none' });
    },
    Gelo(layer, x, y, c, s = 1) {
      if (Math.random() < 0.5) layer.add({ x, y, vx: rand(-25, 25), vy: rand(-30, 10), ay: 25, drag: 1, life: rand(0.7, 1.2), size: rand(2.5, 4) * s, shape: 'flake', color: c.light, rot: rand(0, TAU), vr: rand(-2, 2), fade: 'inout' });
      else layer.add({ x, y, vx: rand(-40, 40) * s, vy: rand(-50, -10) * s, drag: 2, life: rand(0.5, 0.8), size: rand(3, 6) * s, shape: 'shard', color: c.main, rot: rand(0, TAU), vr: rand(-4, 4) });
    }
  };
  // Normal: luz dourada, com cintilações de quatro pontas.
  motes.Normal = (layer, x, y, c, s = 1) => {
    if (Math.random() < 0.5) layer.add({ x, y, vx: rand(-20, 20), vy: rand(-50, -20), drag: 1, life: rand(0.5, 0.9), size: rand(3, 6) * s, shape: 'star', color: c.light, rot: rand(0, TAU), vr: rand(-3, 3), blend: 'lighter', fade: 'inout' });
    else layer.add({ x, y, vx: rand(-30, 30) * s, vy: rand(-60, -20) * s, drag: 1.4, life: rand(0.4, 0.7), size: rand(3, 6) * s, size2: 1, shape: 'glow', color: c.main, blend: 'lighter' });
  };
  const mote = (element, ...args) => (motes[element] || motes.Normal)(...args);

  function ringAt(layer, point, color, { size = 10, size2 = 60, squash = 1, life = 0.45, line = 3, alpha = 0.9 } = {}) {
    layer.add({ x: point.x, y: point.y, size, size2, squash, life, line, alpha, shape: 'ring', color, blend: 'lighter' });
  }

  // ---------- projétil ----------

  // Cada elemento tem um projétil próprio, proporcional ao tamanho do monstro
  // (`scale` = raio do atacante / 60 px). `rot` acompanha a direção do voo.
  function projectile(fx, element, from, to, duration, { scale = 1, critical = false } = {}) {
    const c = palette(element);
    const s = Math.max(0.6, Math.min(1.8, scale)) * (critical ? 1.15 : 1);
    const seconds = duration / 1000;
    const lift = element === 'Elétrico' ? 0 : Math.min(46 * s, Math.hypot(to.x - from.x, to.y - from.y) * 0.14);
    const pathAt = t => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * lift });
    const angleAt = t => {
      const a = pathAt(Math.max(0, t - 0.02));
      const b = pathAt(Math.min(1, t + 0.02));
      return Math.atan2(b.y - a.y, b.x - a.x);
    };
    // Partícula que segue a trajetória (a cabeça do projétil).
    const head = (options, offset = () => ({ x: 0, y: 0 })) => fx.front.add({
      ...pathAt(0), life: seconds, fade: 'none', ...options,
      update(p) {
        const t = p.age / p.life;
        const point = pathAt(t);
        const extra = offset(t, p);
        p.x = point.x + extra.x;
        p.y = point.y + extra.y;
        if (options.aim) p.rot = angleAt(t) + (options.aim === true ? 0 : options.aim);
        if (options.spin) p.rot = (p.rot || 0) + options.spin / 60;
        if (options.flicker) p.size = options.size * rand(0.85, 1.12);
      }
    });
    const trail = (every, spawn) => emitter(fx.front, { ...pathAt(0), life: seconds, every, follow: pathAt, spawn });

    switch (element) {
      case 'Gelo': {
        // Névoa gelada atrás, lança de cristal na frente, flocos e cintilações no rastro.
        const beside = (forward, sideways) => t => {
          const angle = angleAt(t);
          return { x: Math.cos(angle) * forward - Math.sin(angle) * sideways, y: Math.sin(angle) * forward + Math.cos(angle) * sideways };
        };
        head({ size: 34 * s, shape: 'glow', color: 'rgba(143,227,255,.9)', blend: 'lighter', alpha: 0.75 });
        head({ size: 40 * s, shape: 'icicle', color: c.main, color2: c.light, color3: c.dark, aim: true }, beside(-26 * s, -20 * s));
        head({ size: 40 * s, shape: 'icicle', color: c.main, color2: c.light, color3: c.dark, aim: true }, beside(-26 * s, 20 * s));
        head({ size: 68 * s, shape: 'icicle', color: c.main, color2: c.light, color3: c.dark, aim: true });
        head({ size: 9 * s, shape: 'star', color: '#ffffff', blend: 'lighter', flicker: true }, beside(42 * s, 0));
        trail(0.016, p => {
          fx.front.add({ x: p.x + rand(-4, 4) * s, y: p.y + rand(-4, 4) * s, vx: rand(-15, 15), vy: rand(-15, 15), drag: 2, life: rand(0.35, 0.6), size: rand(12, 20) * s, size2: rand(24, 34) * s, shape: 'glow', color: 'rgba(200,240,255,.7)', alpha: 0.4, fade: 'out' });
          if (Math.random() < 0.55) fx.front.add({ x: p.x + rand(-8, 8) * s, y: p.y + rand(-8, 8) * s, vx: rand(-30, 30), vy: rand(-30, 20), drag: 1.5, life: rand(0.5, 0.9), size: rand(4, 8) * s, shape: Math.random() < 0.5 ? 'flake' : 'star', color: c.light, rot: rand(0, TAU), vr: rand(-4, 4), blend: 'lighter', fade: 'inout' });
          if (Math.random() < 0.35) fx.front.add({ x: p.x, y: p.y, vx: rand(-50, 50) * s, vy: rand(-50, 50) * s, drag: 3, life: rand(0.3, 0.5), size: rand(3, 6) * s, shape: 'shard', color: c.main, rot: rand(0, TAU), vr: rand(-6, 6) });
        });
        break;
      }
      case 'Fogo': {
        // Bola de fogo com núcleo claro que pisca, chamas que ficam para trás e brasas.
        head({ size: 42 * s, shape: 'glow', color: c.dark, blend: 'lighter', flicker: true, alpha: 0.9 });
        head({ size: 28 * s, shape: 'glow', color: c.main, blend: 'lighter', flicker: true });
        head({ size: 14 * s, shape: 'glow', color: c.light, blend: 'lighter', flicker: true });
        trail(0.012, p => {
          fx.front.add({ x: p.x + rand(-5, 5) * s, y: p.y + rand(-5, 5) * s, vx: rand(-20, 20), vy: rand(-60, -20), ay: -40, drag: 1.5, life: rand(0.3, 0.5), size: rand(18, 28) * s, size2: 4 * s, shape: 'glow', color: Math.random() < 0.6 ? c.main : c.dark, blend: 'lighter' });
          if (Math.random() < 0.5) fx.front.add({ x: p.x, y: p.y, vx: rand(-70, 70) * s, vy: rand(-90, 10) * s, ay: 120, drag: 1, life: rand(0.4, 0.7), size: rand(1.5, 3) * s, shape: 'dot', color: c.light, blend: 'lighter' });
        });
        break;
      }
      case 'Água': {
        // Esfera de água com gotas orbitando e respingos que caem.
        head({ size: 36 * s, shape: 'glow', color: c.main, blend: 'lighter', alpha: 0.55 });
        head({ size: 23 * s, shape: 'orb', color: c.main, color2: c.light });
        for (let i = 0; i < 3; i++) {
          head({ size: 6 * s, shape: 'orb', color: c.main, color2: c.light },
            t => { const angle = i / 3 * TAU + t * TAU * 1.6; return { x: Math.cos(angle) * 34 * s, y: Math.sin(angle) * 18 * s }; });
        }
        trail(0.016, p => {
          // Esteira: esferas que encolhem atrás da principal, formando um jato.
          fx.front.add({ x: p.x + rand(-3, 3) * s, y: p.y + rand(-3, 3) * s, life: rand(0.25, 0.4), size: rand(12, 16) * s, size2: 2, shape: 'orb', color: c.main, color2: c.light, alpha: 0.75 });
          fx.front.add({ x: p.x + rand(-8, 8) * s, y: p.y + rand(-8, 8) * s, vx: rand(-40, 40), vy: rand(-40, 0), ay: 380, life: rand(0.4, 0.7), size: rand(2, 4) * s, shape: 'dot', color: Math.random() < 0.6 ? c.main : c.light });
          if (Math.random() < 0.4) fx.front.add({ x: p.x + rand(-10, 10) * s, y: p.y + rand(-10, 10) * s, vy: rand(-30, -10), life: rand(0.4, 0.7), size: rand(3, 6) * s, shape: 'bubble', color: c.light, fade: 'inout' });
        });
        break;
      }
      case 'Natureza': {
        // Redemoinho de folhas em volta de uma semente luminosa.
        head({ size: 28 * s, shape: 'glow', color: c.main, blend: 'lighter' });
        head({ size: 10 * s, shape: 'glow', color: c.light, blend: 'lighter' });
        for (let i = 0; i < 9; i++) {
          const radius = (18 + (i % 3) * 9) * s;
          head({ size: rand(9, 13) * s, shape: 'leaf', color: i % 2 ? c.main : c.dark, color2: 'rgba(255,255,255,.6)' },
            (t, p) => {
              const angle = i / 9 * TAU + t * TAU * 2.2;
              p.rot = angle + Math.PI / 2;
              return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius * 0.75 };
            });
        }
        trail(0.02, p => {
          fx.front.add({ x: p.x + rand(-10, 10) * s, y: p.y + rand(-10, 10) * s, vx: rand(-40, 40), vy: rand(-40, 20), ay: 40, drag: 1.2, life: rand(0.5, 0.9), size: rand(6, 10) * s, shape: 'leaf', color: Math.random() < 0.6 ? c.main : c.dark, rot: rand(0, TAU), vr: rand(-8, 8), fade: 'inout' });
          if (Math.random() < 0.4) fx.front.add({ x: p.x, y: p.y, vx: rand(-20, 20), vy: rand(-30, -10), life: rand(0.4, 0.7), size: rand(2, 4) * s, shape: 'glow', color: c.light, blend: 'lighter', fade: 'inout' });
        });
        break;
      }
      case 'Elétrico': {
        // Descarga direta e grossa, com ramificações e uma esfera de energia na ponta.
        const bolt = { x: from.x, y: from.y, tx: to.x - from.x, ty: to.y - from.y, life: seconds, shape: 'bolt', color: '#fffbe0', color2: 'rgba(255,217,59,.5)', blend: 'lighter', fade: 'none' };
        fx.front.add({ ...bolt, size: 18 * s, segments: 10, line: 3.4 * s });
        fx.front.add({ ...bolt, size: 26 * s, segments: 8, line: 1.4 * s, alpha: 0.45 });
        head({ size: 32 * s, shape: 'glow', color: c.main, blend: 'lighter', flicker: true });
        head({ size: 13 * s, shape: 'glow', color: '#ffffff', blend: 'lighter', flicker: true });
        trail(0.03, p => {
          const angle = rand(0, TAU);
          const length = rand(14, 28) * s;
          fx.front.add({ x: p.x, y: p.y, life: rand(0.1, 0.2), size: 6 * s, shape: 'bolt', tx: Math.cos(angle) * length, ty: Math.sin(angle) * length, segments: 4, line: 1.6 * s, color: c.light, color2: 'rgba(255,217,59,.4)', blend: 'lighter', fade: 'none' });
          fx.front.add({ x: p.x, y: p.y, vx: rand(-160, 160), vy: rand(-160, 160), drag: 5, life: rand(0.15, 0.3), size: rand(6, 10) * s, shape: 'streak', line: 1.4, color: c.light, blend: 'lighter' });
        });
        break;
      }
      case 'Terra': {
        // Rocha girando, com poeira e pedrinhas que se soltam.
        head({ size: 36 * s, shape: 'glow', color: 'rgba(230,199,156,.6)', alpha: 0.6 });
        head({ size: 25 * s, shape: 'rock', color: c.main, color2: c.dark, spin: 9, points: Array.from({ length: 8 }, () => rand(0.7, 1.08)) });
        for (let i = 0; i < 3; i++) {
          head({ size: rand(7, 10) * s, shape: 'rock', color: i % 2 ? c.main : c.dark, color2: 'rgba(0,0,0,.4)', spin: -7, points: Array.from({ length: 6 }, () => rand(0.7, 1.1)) },
            t => ({ x: Math.cos(i / 3 * TAU + t * TAU * 2) * 32 * s, y: Math.sin(i / 3 * TAU + t * TAU * 2) * 18 * s }));
        }
        trail(0.018, p => {
          fx.front.add({ x: p.x + rand(-6, 6) * s, y: p.y + rand(-6, 6) * s, vx: rand(-20, 20), vy: rand(-20, 5), drag: 1.5, life: rand(0.4, 0.7), size: rand(12, 18) * s, size2: rand(24, 32) * s, shape: 'glow', color: c.light, alpha: 0.4, fade: 'out' });
          if (Math.random() < 0.5) fx.front.add({ x: p.x, y: p.y, vx: rand(-60, 60) * s, vy: rand(-60, 0) * s, ay: 500, life: rand(0.4, 0.6), size: rand(2, 4) * s, shape: 'rock', color: Math.random() < 0.5 ? c.main : c.dark, rot: rand(0, TAU), vr: rand(-8, 8), fade: 'none' });
        });
        break;
      }
      default: {
        // Normal (e qualquer elemento novo): esfera de luz dourada com uma estrela girando
        // e um rastro de cintilações.
        head({ size: 34 * s, shape: 'glow', color: c.dark, blend: 'lighter', alpha: 0.7, flicker: true });
        head({ size: 20 * s, shape: 'glow', color: c.main, blend: 'lighter' });
        head({ size: 18 * s, shape: 'star', color: c.light, blend: 'lighter', spin: 6 });
        head({ size: 10 * s, shape: 'star', color: '#ffffff', blend: 'lighter', spin: -9 });
        trail(0.016, p => {
          mote('Normal', fx.front, p.x + rand(-8, 8) * s, p.y + rand(-8, 8) * s, c, s);
          if (Math.random() < 0.4) fx.front.add({ x: p.x, y: p.y, vx: rand(-120, 120), vy: rand(-120, 120), drag: 5, life: rand(0.15, 0.3), size: rand(8, 14) * s, shape: 'streak', line: 1.6, color: c.light, blend: 'lighter' });
        });
      }
    }
  }

  // ---------- impacto ----------

  function impact(fx, element, point, { radius = 40, feet = point, strength = 1 } = {}) {
    const c = palette(element);
    const count = Math.round(16 * strength);
    ringAt(fx.front, point, c.main, { size: radius * 0.25, size2: radius * 1.2 * strength, line: 5 });
    fx.front.add({ x: point.x, y: point.y, size: radius * 0.3, size2: radius * 0.8, life: 0.26, shape: 'glow', color: c.light, blend: 'lighter' });
    switch (element) {
      case 'Fogo':
        // Explosão: algumas bolas de fogo que se expandem antes das fagulhas.
        for (let i = 0; i < 5; i++) fx.front.add({ x: point.x + rand(-0.25, 0.25) * radius, y: point.y + rand(-0.25, 0.2) * radius, vy: rand(-40, -10), size: radius * 0.15, size2: radius * rand(0.45, 0.65) * strength, life: rand(0.35, 0.55), shape: 'glow', color: i % 2 ? c.main : c.dark, blend: 'lighter' });
        fx.front.burst(count, () => {
          const angle = rand(0, TAU);
          const speed = rand(70, 190) * strength;
          return { x: point.x, y: point.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 40, ay: -60, drag: 2.4, life: rand(0.45, 0.8), size: rand(3, 6), size2: 0.5, shape: 'glow', color: Math.random() < 0.5 ? c.main : c.light, blend: 'lighter' };
        });
        ringAt(fx.back, feet, c.dark, { size: radius * 0.3, size2: radius * 1.3, squash: 0.32, life: 0.6, line: 5, alpha: 0.6 });
        break;
      case 'Água':
        fx.front.burst(count, () => {
          const angle = rand(Math.PI * 1.05, Math.PI * 1.95);
          const speed = rand(90, 200) * strength;
          return { x: point.x, y: point.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, ay: 520, life: rand(0.45, 0.75), size: rand(2, 3.6), shape: 'dot', color: Math.random() < 0.6 ? c.main : c.light };
        });
        for (let i = 0; i < 5; i++) motes.Água(fx.front, point.x + rand(-radius, radius) * 0.6, point.y + rand(-10, 20), c);
        ringAt(fx.back, feet, c.main, { size: radius * 0.3, size2: radius * 1.4, squash: 0.3, life: 0.7, line: 3, alpha: 0.7 });
        break;
      case 'Natureza':
        fx.front.burst(count, () => {
          const angle = rand(0, TAU);
          const speed = rand(60, 160) * strength;
          return { x: point.x, y: point.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, ay: 60, drag: 2.2, life: rand(0.6, 1), size: rand(3.5, 6), shape: 'leaf', color: Math.random() < 0.6 ? c.main : c.dark, rot: rand(0, TAU), vr: rand(-8, 8), fade: 'inout' };
        });
        break;
      case 'Elétrico':
        for (let i = 0; i < 4; i++) {
          const angle = rand(0, TAU);
          const length = radius * rand(0.6, 1.1);
          fx.front.add({ x: point.x, y: point.y, tx: Math.cos(angle) * length, ty: Math.sin(angle) * length, life: rand(0.12, 0.22), size: 7, segments: 6, line: 2, shape: 'bolt', color: '#fffbe0', color2: 'rgba(255,217,59,.45)', blend: 'lighter', fade: 'none' });
        }
        fx.front.burst(count, () => {
          const angle = rand(0, TAU);
          const speed = rand(150, 320) * strength;
          return { x: point.x, y: point.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 5, life: rand(0.2, 0.4), size: rand(6, 10), shape: 'streak', line: 1.6, color: c.light, blend: 'lighter' };
        });
        break;
      case 'Terra':
        fx.front.burst(count, () => {
          const angle = rand(Math.PI * 1.1, Math.PI * 1.9);
          const speed = rand(90, 200) * strength;
          return { x: point.x, y: point.y + radius * 0.3, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, ay: 640, life: rand(0.5, 0.8), size: rand(2.5, 5), shape: 'rock', color: Math.random() < 0.5 ? c.main : c.dark, rot: rand(0, TAU), vr: rand(-8, 8), fade: 'none' };
        });
        dust(fx.back, feet, c, radius);
        cracks(fx.back, feet, c, radius, 3);
        break;
      case 'Gelo': {
        // Cristais que brotam em leque no ponto do golpe, um floco grande girando,
        // estilhaços e névoa fria; no chão, um anel de geada.
        const s = radius / 60;
        const crystals = Math.round(7 * strength);
        for (let i = 0; i < crystals; i++) {
          const angle = i / crystals * TAU + rand(-0.25, 0.25);
          const length = rand(36, 60) * s * strength;
          fx.front.add({ x: point.x + Math.cos(angle) * length * 0.35, y: point.y + Math.sin(angle) * length * 0.35, size: length * 0.3, size2: length, rot: angle, life: rand(0.55, 0.75), shape: 'icicle', thin: 0.22, color: c.main, color2: c.light, color3: c.dark, alpha: 0.95, fade: 'out' });
        }
        fx.front.add({ x: point.x, y: point.y, size: 10 * s, size2: 34 * s * strength, rot: rand(0, TAU), vr: 2.4, life: 0.7, shape: 'snowflake', color: '#ffffff', blend: 'lighter' });
        fx.front.add({ x: point.x, y: point.y, size: 16 * s, size2: 46 * s * strength, life: 0.45, shape: 'glow', color: c.main, blend: 'lighter', alpha: 0.8 });
        fx.front.burst(count, () => {
          const angle = rand(0, TAU);
          const speed = rand(90, 210) * strength;
          return { x: point.x, y: point.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 3, life: rand(0.5, 0.85), size: rand(4, 8) * s, shape: 'shard', color: Math.random() < 0.6 ? c.main : c.light, rot: rand(0, TAU), vr: rand(-6, 6) };
        });
        for (let i = 0; i < 8; i++) fx.front.add({ x: point.x + rand(-radius, radius) * 0.7, y: point.y + rand(-radius, radius) * 0.5, vx: rand(-20, 20), vy: rand(-30, 0), drag: 1, life: rand(0.6, 1.1), size: rand(3, 6) * s, shape: 'star', color: '#ffffff', blend: 'lighter', fade: 'inout' });
        for (let i = 0; i < 6; i++) motes.Gelo(fx.front, point.x + rand(-radius, radius) * 0.7, point.y + rand(-radius, radius) * 0.5, c, s);
        ringAt(fx.back, feet, c.light, { size: radius * 0.3, size2: radius * 1.35, squash: 0.3, life: 0.9, line: 5, alpha: 0.8 });
        break;
      }
      default: {
        // Normal: explosão de luz, com raios e estrelas.
        const s = radius / 60;
        fx.front.add({ x: point.x, y: point.y, size: 14 * s, size2: 40 * s * strength, rot: rand(0, TAU), vr: 1.5, life: 0.55, shape: 'star', color: c.light, blend: 'lighter' });
        fx.front.burst(10, i => {
          const angle = i / 10 * TAU;
          return { x: point.x, y: point.y, vx: Math.cos(angle) * 260 * strength, vy: Math.sin(angle) * 260 * strength, drag: 6, life: 0.32, size: 22 * s, shape: 'streak', line: 2.4, color: c.light, blend: 'lighter' };
        });
        fx.front.burst(count, () => {
          const angle = rand(0, TAU);
          const speed = rand(80, 200) * strength;
          return { x: point.x, y: point.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 3, life: rand(0.4, 0.8), size: rand(3, 6) * s, shape: Math.random() < 0.5 ? 'star' : 'glow', color: Math.random() < 0.5 ? c.main : c.light, rot: rand(0, TAU), blend: 'lighter', fade: 'inout' };
        });
        ringAt(fx.back, feet, c.main, { size: radius * 0.3, size2: radius * 1.3, squash: 0.3, life: 0.7, line: 4, alpha: 0.7 });
      }
    }
  }

  function dust(layer, feet, c, radius) {
    for (let i = 0; i < 6; i++) {
      layer.add({ x: feet.x + rand(-radius, radius) * 0.6, y: feet.y + rand(-6, 4), vx: rand(-40, 40), vy: rand(-25, -5), drag: 1.5, life: rand(0.7, 1.1), size: radius * rand(0.25, 0.4), size2: radius * rand(0.5, 0.7), shape: 'glow', color: c.light, alpha: 0.35, fade: 'inout' });
    }
  }

  function cracks(layer, feet, c, radius, count) {
    for (let i = 0; i < count; i++) {
      const angle = rand(0, TAU);
      const points = [[0, 0]];
      let x = 0;
      let y = 0;
      const steps = 5;
      for (let s = 1; s <= steps; s++) {
        x += Math.cos(angle + rand(-0.5, 0.5)) * radius * 0.22;
        y += Math.sin(angle + rand(-0.5, 0.5)) * radius * 0.07;
        points.push([x, y]);
      }
      layer.add({ x: feet.x, y: feet.y, life: 1.1, points, shape: 'crack', line: 2.2, color: c.dark, alpha: 0.85, fade: 'out' });
    }
  }

  // Faíscas brancas do golpe, comuns a todos os elementos.
  function hitSpark(fx, point, critical) {
    const count = critical ? 14 : 8;
    fx.front.burst(count, () => {
      const angle = rand(0, TAU);
      const speed = rand(180, critical ? 420 : 300);
      return { x: point.x, y: point.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 6, life: rand(0.18, 0.32), size: rand(8, critical ? 18 : 12), shape: 'streak', line: critical ? 2.6 : 1.8, color: '#ffffff', blend: 'lighter' };
    });
    if (critical) ringAt(fx.front, point, '#ffffff', { size: 8, size2: 70, life: 0.35, line: 3 });
  }

  // ---------- habilidades e estados ----------

  // Aura ao redor do monstro: partículas nascem na borda e sobem, sem cobrir o centro.
  function aura(fx, element, point, radius, duration = 600) {
    const c = palette(element);
    ringAt(fx.back, { x: point.x, y: point.feetY ?? point.y + radius }, c.main, { size: radius * 0.4, size2: radius * 1.25, squash: 0.3, life: duration / 1000, line: 4, alpha: 0.8 });
    emitter(fx.front, {
      x: point.x, y: point.y, life: duration / 1000, every: 0.03,
      spawn: () => {
        const angle = rand(0, TAU);
        const distance = radius * rand(0.85, 1.1);
        mote(element, fx.front, point.x + Math.cos(angle) * distance, point.y + Math.sin(angle) * distance * 0.9, c, 0.8);
      }
    });
  }

  function heal(fx, point, radius) {
    const color = '#7dffa8';
    emitter(fx.front, {
      x: point.x, y: point.y, life: 0.6, every: 0.05,
      spawn: () => fx.front.add({ x: point.x + rand(-radius, radius), y: point.y + rand(-radius * 0.2, radius * 0.6), vy: rand(-70, -40), life: rand(0.6, 0.9), size: rand(3, 5), shape: 'plus', color, alpha: 0.9, fade: 'inout' })
    });
  }

  function barrier(fx, element, point, radius) {
    const c = palette(element);
    ringAt(fx.front, point, c.light, { size: radius * 1.15, size2: radius * 1.3, life: 0.5, line: 5, alpha: 0.8 });
    ringAt(fx.front, point, c.main, { size: radius * 0.9, size2: radius * 1.35, life: 0.65, line: 2, alpha: 0.6 });
  }

  function veil(fx, element, point, radius) {
    const c = palette(element);
    for (let i = 0; i < 9; i++) {
      const angle = i / 9 * TAU;
      fx.front.add({ x: point.x + Math.cos(angle) * radius, y: point.y + Math.sin(angle) * radius * 0.8, vx: -Math.sin(angle) * 30, vy: Math.cos(angle) * 20, life: 1, size: radius * 0.25, size2: radius * 0.4, shape: 'glow', color: c.light, alpha: 0.4, fade: 'inout' });
    }
  }

  function stun(fx, point, radius) {
    for (let i = 0; i < 5; i++) {
      setTimeout(() => {
        const angle = rand(0, TAU);
        fx.front.add({ x: point.x + Math.cos(angle) * radius * 0.9, y: point.y + Math.sin(angle) * radius * 0.7, tx: rand(-1, 1) * radius * 0.5, ty: rand(-1, 1) * radius * 0.4, life: 0.16, size: 6, segments: 5, line: 1.8, shape: 'bolt', color: '#fffbe0', color2: 'rgba(255,217,59,.45)', blend: 'lighter', fade: 'none' });
      }, i * 70);
    }
  }

  function quake(fx, element, feet, radius) {
    const c = palette(element === 'Terra' ? 'Terra' : element);
    cracks(fx.back, feet, palette('Terra'), radius * 1.2, 4);
    dust(fx.back, feet, palette('Terra'), radius);
    ringAt(fx.back, feet, c.main, { size: radius * 0.3, size2: radius * 1.6, squash: 0.3, life: 0.7, line: 4, alpha: 0.7 });
  }

  function frost(fx, point, feet, radius) {
    const c = palette('Gelo');
    ringAt(fx.back, feet, c.light, { size: radius * 0.4, size2: radius * 1.3, squash: 0.3, life: 0.9, line: 4, alpha: 0.8 });
    for (let i = 0; i < 10; i++) motes.Gelo(fx.front, point.x + rand(-radius, radius) * 0.9, point.y + rand(-radius, radius) * 0.6, c);
  }

  // Lâminas Ardentes: dois cortes em X sobre a borda do alvo, com faíscas e brasas.
  function slashes(fx, point, radius) {
    const c = palette('Fogo');
    const s = radius / 60;
    for (const [angle, delay] of [[-0.75, 90], [0.75, 190]]) {
      setTimeout(() => {
        fx.front.add({ x: point.x, y: point.y, size: 48 * s, rot: angle, life: 0.55, shape: 'slash', color: '#fffaf0', color2: 'rgba(255,110,40,.8)', fade: 'out' });
        fx.front.burst(8, () => {
          const a = angle + rand(-0.4, 0.4) + (Math.random() < 0.5 ? 0 : Math.PI);
          const speed = rand(140, 280);
          return { x: point.x, y: point.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, drag: 5, life: rand(0.2, 0.35), size: rand(8, 14) * s, shape: 'streak', line: 1.6, color: c.light, blend: 'lighter' };
        });
      }, delay);
    }
  }

  // Sangramento: pequenas brasas e gotas escuras caindo do monstro, sem cobrir a arte.
  function bleedTick(fx, point, feet, radius) {
    const c = palette('Fogo');
    const s = radius / 60;
    for (let i = 0; i < 10; i++) {
      const x = point.x + rand(-0.6, 0.6) * radius;
      const y = point.y + rand(-0.2, 0.5) * radius;
      fx.front.add({ x, y, vx: rand(-15, 15), vy: rand(20, 60), ay: 220, life: rand(0.4, 0.7), size: rand(2, 3.5) * s, shape: 'dot', color: Math.random() < 0.5 ? '#b3261e' : c.dark });
      if (i % 2) fx.front.add({ x, y, vx: rand(-20, 20), vy: rand(-60, -30), drag: 1.2, life: rand(0.4, 0.7), size: rand(3, 6) * s, size2: 1, shape: 'glow', color: c.main, blend: 'lighter' });
    }
    ringAt(fx.back, feet, '#b3261e', { size: radius * 0.3, size2: radius * 0.9, squash: 0.3, life: 0.5, line: 3, alpha: 0.6 });
  }

  // Fé Inabalável: coluna de luz dourada, anel no chão e estrelas subindo em volta do monstro.
  function faith(fx, point, feet, radius) {
    const c = palette('Normal');
    ringAt(fx.back, feet, c.main, { size: radius * 0.4, size2: radius * 1.4, squash: 0.3, life: 1, line: 5, alpha: 0.9 });
    ringAt(fx.front, point, c.light, { size: radius * 1.2, size2: radius * 1.05, life: 0.7, line: 4, alpha: 0.8 });
    for (let i = 0; i < 4; i++) fx.back.add({ x: point.x, y: feet.y - radius * (0.4 + i * 0.45), size: radius * 0.55, size2: radius * 0.75, life: 0.9, shape: 'glow', color: c.main, alpha: 0.45, blend: 'lighter', fade: 'inout' });
    emitter(fx.front, {
      x: point.x, y: point.y, life: 0.8, every: 0.03,
      spawn: () => {
        const angle = rand(0, TAU);
        fx.front.add({ x: point.x + Math.cos(angle) * radius * rand(0.7, 1), y: feet.y - rand(0, radius * 0.4), vy: rand(-140, -80), life: rand(0.6, 0.9), size: rand(4, 8) * radius / 60, shape: 'star', color: Math.random() < 0.5 ? c.light : '#ffffff', rot: rand(0, TAU), blend: 'lighter', fade: 'inout' });
      }
    });
  }

  function celebrate(fx, point, radius) {
    emitter(fx.front, {
      x: point.x, y: point.y, life: 1.2, every: 0.05,
      spawn: () => fx.front.add({ x: point.x + rand(-radius, radius), y: point.y + rand(-radius, radius * 0.4), vy: rand(-60, -20), life: rand(0.6, 1), size: rand(2, 4), shape: 'glow', color: Math.random() < 0.5 ? '#ffe28c' : '#ffffff', blend: 'lighter', fade: 'inout' })
    });
  }

  // Como cada TIPO de habilidade aparece na arena. Espécies novas que usem um tipo
  // existente herdam o visual; um tipo novo sem entrada usa o padrão ('power').
  //   motion: animação do dono da habilidade (special ou defend)
  //   on: onde o efeito aparece ('self' = no dono, 'target' = no adversário ativo)
  const abilityVisuals = {
    firstDamage: { motion: 'special', effect: 'power', on: 'self' },
    firstReduce: { motion: 'defend', effect: 'barrier', on: 'self', text: 'Dano reduzido' },
    healAtHalf: { motion: 'special', effect: 'heal', on: 'self' },
    reduceNext: { motion: 'defend', effect: 'veil', on: 'self', text: 'Véu ativo' },
    regen: { motion: 'special', effect: 'regen', on: 'self', text: 'Regeneração' },
    shieldLow: { motion: 'defend', effect: 'barrier', on: 'self' },
    stun: { motion: 'special', effect: 'stun', on: 'target' },
    counterBoost: { motion: 'special', effect: 'power', on: 'self', text: 'Contra-ataque pronto' },
    quake: { motion: 'special', effect: 'quake', on: 'target', text: 'DEF reduzida' },
    guard: { motion: 'defend', effect: 'barrier', on: 'self', text: 'Guarda erguida' },
    slow: { motion: 'special', effect: 'frost', on: 'target', text: 'VEL reduzida' },
    shield: { motion: 'defend', effect: 'barrier', on: 'self', text: 'Escudo inicial' },
    lastStand: { motion: 'defend', effect: 'faith', on: 'self', text: 'Resistiu!' },
    bleed: { motion: 'special', effect: 'power', on: 'self' }
  };
  const abilityVisual = type => abilityVisuals[type] || { motion: 'special', effect: 'power', on: 'self' };

  // Aplica um efeito de habilidade em um alvo: { center, feet, radius }.
  function abilityEffect(fx, effect, element, where) {
    const { center, feet, radius } = where;
    switch (effect) {
      case 'heal': heal(fx, center, radius); aura(fx, 'Natureza', { ...center, feetY: feet.y }, radius, 500); break;
      case 'regen': aura(fx, element, { ...center, feetY: feet.y }, radius, 700); heal(fx, center, radius); break;
      case 'barrier': barrier(fx, element, center, radius); break;
      case 'veil': veil(fx, element, center, radius); break;
      case 'stun': stun(fx, center, radius); break;
      case 'quake': quake(fx, element, feet, radius); break;
      case 'frost': frost(fx, center, feet, radius); break;
      case 'faith': faith(fx, center, feet, radius); break;
      case 'bleed': bleedTick(fx, center, feet, radius); break;
      default: aura(fx, element, { ...center, feetY: feet.y }, radius, 600);
    }
  }

  // ---------- textos flutuantes e tremor de câmera ----------

  function floatText(container, point, text, kind = 'info', { reduced = false, speed = 1 } = {}) {
    const label = document.createElement('span');
    label.className = `bf-float bf-float--${kind}`;
    label.textContent = text;
    label.setAttribute('aria-hidden', 'true');
    label.style.left = `${point.x}px`;
    label.style.top = `${point.y}px`;
    container.append(label);
    const duration = 900 / speed;
    const rise = reduced ? 0 : kind === 'crit' ? -46 : -34;
    const animation = label.animate([
      { opacity: 0, transform: 'translate(-50%, -50%) translateY(6px)' },
      { opacity: 1, transform: 'translate(-50%, -50%) translateY(0)', offset: 0.15 },
      { opacity: 1, transform: `translate(-50%, -50%) translateY(${rise * 0.7}px)`, offset: 0.7 },
      { opacity: 0, transform: `translate(-50%, -50%) translateY(${rise}px)` }
    ], { duration, easing: 'cubic-bezier(.2,.7,.3,1)' });
    animation.onfinish = () => label.remove();
    animation.oncancel = () => label.remove();
  }

  // Tremor curto da arena inteira (não do monstro), só em golpes críticos.
  function shake(element, strength = 4, speed = 1) {
    const s = strength;
    element.animate([
      { transform: 'translate(0, 0)' },
      { transform: `translate(${-s}px, ${s * 0.5}px)` },
      { transform: `translate(${s * 0.8}px, ${-s * 0.4}px)` },
      { transform: `translate(${-s * 0.5}px, ${s * 0.3}px)` },
      { transform: 'translate(0, 0)' }
    ], { duration: 260 / speed, easing: 'ease-out' });
  }

  return { palette, projectile, impact, hitSpark, aura, slashes, abilityVisual, abilityEffect, celebrate, floatText, shake };
})();
