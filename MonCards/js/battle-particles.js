'use strict';

// Sistema de partículas da arena (canvas 2D, sem dependências).
// Cada camada é um <canvas> transparente sobre a arena; o laço de animação só roda
// enquanto houver partículas vivas e para sozinho depois. Nada aqui conhece monstros:
// os efeitos elementais (battle-effects.js) só descrevem partículas.

const MonCardsParticles = (() => {
  const TAU = Math.PI * 2;
  const MAX_PARTICLES = 360;
  const rand = (min, max) => min + Math.random() * (max - min);
  const easeOut = t => 1 - (1 - t) * (1 - t);

  // Brilho radial pré-desenhado por cor: desenhar uma imagem é bem mais barato que
  // criar um gradiente por partícula a cada quadro (importante no iPad/iPhone).
  const glowCache = new Map();
  function glowSprite(color) {
    if (glowCache.has(color)) return glowCache.get(color);
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.25, color);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    glowCache.set(color, canvas);
    return canvas;
  }

  function jaggedLine(ctx, x1, y1, x2, y2, jag, segments) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    ctx.moveTo(x1, y1);
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const offset = rand(-jag, jag);
      ctx.lineTo(x1 + dx * t + nx * offset, y1 + dy * t + ny * offset);
    }
    ctx.lineTo(x2, y2);
  }

  const shapes = {
    none() {},
    glow(ctx, p, size) {
      const image = glowSprite(p.color);
      ctx.drawImage(image, -size, -size, size * 2, size * 2);
    },
    dot(ctx, p, size) {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, size, 0, TAU);
      ctx.fill();
    },
    ring(ctx, p, size, t) {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(0.5, (p.line || 3) * (1 - t));
      ctx.beginPath();
      ctx.ellipse(0, 0, size, size * (p.squash || 1), 0, 0, TAU);
      ctx.stroke();
    },
    leaf(ctx, p, size) {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, size, size * 0.42, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = p.color2 || 'rgba(255,255,255,.55)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-size * 0.8, 0);
      ctx.lineTo(size * 0.8, 0);
      ctx.stroke();
    },
    shard(ctx, p, size) {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 0.42, 0);
      ctx.lineTo(0, size);
      ctx.lineTo(-size * 0.42, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = p.color2 || 'rgba(255,255,255,.8)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    },
    rock(ctx, p, size) {
      const points = p.points || (p.points = Array.from({ length: 6 }, () => rand(0.65, 1.1)));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      points.forEach((radius, index) => {
        const angle = index / points.length * TAU;
        const x = Math.cos(angle) * size * radius;
        const y = Math.sin(angle) * size * radius;
        if (index) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = p.color2 || 'rgba(0,0,0,.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    },
    bubble(ctx, p, size) {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, size, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.beginPath();
      ctx.arc(-size * 0.35, -size * 0.35, size * 0.25, 0, TAU);
      ctx.fill();
    },
    flake(ctx, p, size) {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const angle = i / 3 * Math.PI;
        ctx.moveTo(Math.cos(angle) * -size, Math.sin(angle) * -size);
        ctx.lineTo(Math.cos(angle) * size, Math.sin(angle) * size);
      }
      ctx.stroke();
    },
    icicle(ctx, p, size) {
      // Lança de cristal apontada para +x (gire com `rot`): duas faces, aresta clara e contorno.
      const w = size * (p.thin || 0.26);
      ctx.lineJoin = 'round';
      ctx.fillStyle = p.color2 || '#f2fdff';
      ctx.beginPath();
      ctx.moveTo(size * 0.62, 0);
      ctx.lineTo(size * 0.08, -w);
      ctx.lineTo(-size * 0.38, -w * 0.62);
      ctx.lineTo(-size * 0.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(size * 0.62, 0);
      ctx.lineTo(size * 0.08, w);
      ctx.lineTo(-size * 0.38, w * 0.62);
      ctx.lineTo(-size * 0.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = p.color3 || 'rgba(74,166,207,.9)';
      ctx.lineWidth = Math.max(1, size * 0.03);
      ctx.beginPath();
      ctx.moveTo(size * 0.62, 0);
      ctx.lineTo(size * 0.08, -w);
      ctx.lineTo(-size * 0.38, -w * 0.62);
      ctx.lineTo(-size * 0.5, 0);
      ctx.lineTo(-size * 0.38, w * 0.62);
      ctx.lineTo(size * 0.08, w);
      ctx.closePath();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.lineWidth = Math.max(0.8, size * 0.025);
      ctx.beginPath();
      ctx.moveTo(-size * 0.42, -w * 0.12);
      ctx.lineTo(size * 0.55, -w * 0.05);
      ctx.stroke();
    },
    orb(ctx, p, size) {
      // Esfera translúcida (água): corpo, borda clara, reflexo e um redemoinho interno.
      ctx.fillStyle = p.color;
      ctx.globalAlpha *= 0.72;
      ctx.beginPath();
      ctx.arc(0, 0, size, 0, TAU);
      ctx.fill();
      ctx.globalAlpha /= 0.72;
      ctx.strokeStyle = p.color2 || 'rgba(255,255,255,.85)';
      ctx.lineWidth = Math.max(1, size * 0.12);
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.94, 0, TAU);
      ctx.stroke();
      ctx.lineWidth = Math.max(0.8, size * 0.08);
      ctx.beginPath();
      ctx.arc(size * 0.08, size * 0.05, size * 0.55, 0.4, 3.6);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.beginPath();
      ctx.ellipse(-size * 0.38, -size * 0.4, size * 0.26, size * 0.15, -0.7, 0, TAU);
      ctx.fill();
    },
    star(ctx, p, size) {
      // Brilho de quatro pontas (cintilação de cristal).
      ctx.fillStyle = p.color;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const angle = i / 8 * TAU;
        const radius = i % 2 ? size * 0.22 : size;
        ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      ctx.closePath();
      ctx.fill();
    },
    snowflake(ctx, p, size) {
      // Floco grande de seis braços com ramos.
      ctx.strokeStyle = p.color;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1, size * 0.09);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = i / 6 * TAU;
        const cx = Math.cos(angle);
        const sy = Math.sin(angle);
        ctx.moveTo(0, 0);
        ctx.lineTo(cx * size, sy * size);
        for (const k of [0.45, 0.72]) {
          const bx = cx * size * k;
          const by = sy * size * k;
          const branch = size * (k === 0.45 ? 0.3 : 0.2);
          for (const turn of [-0.7, 0.7]) {
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(angle + turn) * branch, by + Math.sin(angle + turn) * branch);
          }
        }
      }
      ctx.stroke();
    },
    slash(ctx, p, size, t) {
      // Corte de lâmina: meia-lua fina, afiada nas pontas, que se abre rápido de um lado ao outro.
      const reveal = Math.min(1, t * 6);
      const half = size * reveal;
      const left = -size;
      const right = left + 2 * half;
      const crescent = (bulge, inner) => {
        ctx.beginPath();
        ctx.moveTo(left, 0);
        ctx.quadraticCurveTo((left + right) / 2, -size * bulge, right, 0);
        ctx.quadraticCurveTo((left + right) / 2, -size * inner, left, 0);
        ctx.closePath();
        ctx.fill();
      };
      ctx.fillStyle = p.color2 || 'rgba(255,90,30,.7)';
      crescent(0.42, 0.06);
      ctx.fillStyle = p.color;
      crescent(0.3, 0.16);
    },
    plus(ctx, p, size) {
      ctx.fillStyle = p.color;
      const w = size * 0.36;
      ctx.fillRect(-size, -w, size * 2, w * 2);
      ctx.fillRect(-w, -size, w * 2, size * 2);
    },
    streak(ctx, p, size, t) {
      // Linha que sai do centro na direção do movimento (faísca de impacto).
      const angle = Math.atan2(p.vy, p.vx);
      const length = size * (1 - t * 0.6);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.line || 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-Math.cos(angle) * length, -Math.sin(angle) * length);
      ctx.stroke();
    },
    bolt(ctx, p, size) {
      // Arco elétrico de (x, y) até (x + tx, y + ty); redesenhado a cada quadro para tremer.
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = p.color2 || 'rgba(255,240,140,.35)';
      ctx.lineWidth = (p.line || 2) * 3;
      ctx.beginPath();
      jaggedLine(ctx, 0, 0, p.tx, p.ty, size, p.segments || 7);
      ctx.stroke();
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.line || 2;
      ctx.beginPath();
      jaggedLine(ctx, 0, 0, p.tx, p.ty, size * 0.6, p.segments || 7);
      ctx.stroke();
    },
    crack(ctx, p, size, t) {
      // Rachadura no chão, revelada aos poucos.
      const points = p.points;
      if (!points) return;
      const visible = Math.max(2, Math.ceil(points.length * Math.min(1, t * 4)));
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.line || 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < visible && i < points.length; i++) {
        const [x, y] = points[i];
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  };

  class Layer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.items = [];
      this.frame = 0;
      this.last = 0;
      this.speed = 1;
      this.enabled = true;
      this.width = 0;
      this.height = 0;
      this.resize();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      this.width = rect.width;
      this.height = rect.height;
      this.dpr = dpr;
      this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
      this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    }

    add(options) {
      if (!this.enabled) return null;
      const particle = {
        x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, drag: 0,
        life: 0.8, age: 0, size: 4, size2: null, alpha: 1,
        color: '#ffffff', shape: 'dot', rot: 0, vr: 0,
        blend: 'source-over', fade: 'out',
        ...options
      };
      if (this.items.length >= MAX_PARTICLES) this.items.shift();
      this.items.push(particle);
      this.start();
      return particle;
    }

    burst(count, factory) {
      for (let i = 0; i < count; i++) this.add(factory(i, count));
    }

    start() {
      if (this.frame) return;
      this.last = performance.now();
      this.frame = requestAnimationFrame(now => this.tick(now));
    }

    tick(now) {
      const dt = Math.min(0.05, (now - this.last) / 1000) * this.speed;
      this.last = now;
      const alive = [];
      for (const p of this.items) {
        p.age += dt;
        if (p.age >= p.life) continue;
        if (p.update) p.update(p, dt, this);
        p.vx += p.ax * dt;
        p.vy += p.ay * dt;
        if (p.drag) {
          const keep = Math.max(0, 1 - p.drag * dt);
          p.vx *= keep;
          p.vy *= keep;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        alive.push(p);
      }
      this.items = alive;
      this.draw();
      this.frame = alive.length ? requestAnimationFrame(next => this.tick(next)) : 0;
      if (!alive.length) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    draw() {
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      for (const p of this.items) {
        const t = p.age / p.life;
        const fade = p.fade === 'inout' ? Math.sin(Math.PI * t) : p.fade === 'none' ? 1 : 1 - t;
        const alpha = p.alpha * fade;
        if (alpha <= 0.01) continue;
        const size = p.size2 === null ? p.size : p.size + (p.size2 - p.size) * easeOut(t);
        ctx.setTransform(this.dpr, 0, 0, this.dpr, p.x * this.dpr, p.y * this.dpr);
        if (p.rot) ctx.rotate(p.rot);
        ctx.globalAlpha = alpha;
        ctx.globalCompositeOperation = p.blend;
        (shapes[p.shape] || shapes.dot)(ctx, p, Math.max(0.1, size), t);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    clear() {
      this.items = [];
      if (this.frame) cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  // Emissor: uma partícula invisível que cria outras enquanto vive (auras, rastros).
  function emitter(layer, { x, y, life, every, spawn, follow }) {
    let timer = 0;
    return layer.add({
      x, y, life, shape: 'none', alpha: 1,
      update(p, dt) {
        if (follow) Object.assign(p, follow(p.age / p.life));
        timer += dt;
        while (timer >= every) {
          timer -= every;
          spawn(p);
        }
      }
    });
  }

  return { Layer, emitter, rand, TAU };
})();
