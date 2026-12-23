'use strict';

// Renderização e animação procedural dos monstros na arena.
//
// Cada monstro tem UMA imagem estática. Todo movimento é uma transformação rígida da
// imagem inteira: deslocamento, rotação leve (no máximo 3°), escala UNIFORME e opacidade,
// além de brilho no filtro durante o golpe. Não há esticar/comprimir, malha, morphing ou
// mudança de partes da imagem: com as animações desligadas, a arte é idêntica ao arquivo.
// Nada depende da anatomia (braços, asas, olhos...), então funciona com qualquer formato.
//
// Camadas de um sprite:
//   .bf-sprite          posição base (definida pela interface)
//     .bf-shadow        sombra no chão
//     .bf-ring          anel do monstro ativo
//     .bf-motion        ações (Web Animations API)
//       .bf-idle        respiração de repouso (CSS)
//         .bf-art       a imagem original
//         .bf-shield    bolha de escudo (efeito externo)

const MonCardsAnimator = (() => {
  const state = { speed: 1 };
  const reducedQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const reduced = () => reducedQuery.matches;
  const ms = value => value / state.speed;
  const wait = value => new Promise(resolve => setTimeout(resolve, ms(value)));
  const EASE_OUT = 'cubic-bezier(.22,.8,.3,1)';
  const EASE_IN = 'cubic-bezier(.55,0,.85,.4)';
  const EASE_IN_OUT = 'cubic-bezier(.45,0,.25,1)';

  // ---------- renderização ----------

  // Detecta se a imagem tem fundo transparente (cantos transparentes). Imagens com fundo
  // opaco são mostradas num medalhão, para não virar um quadrado claro na arena escura.
  function detectCutout(img, sprite) {
    const check = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 16;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, 16, 16);
        const corners = [[0, 0], [15, 0], [0, 15], [15, 15]].map(([x, y]) => ctx.getImageData(x, y, 1, 1).data[3]);
        sprite.dataset.cutout = corners.every(alpha => alpha < 24) ? 'yes' : 'no';
      } catch {
        sprite.dataset.cutout = 'no';
      }
    };
    // Se a imagem falhar, o app.js tenta de novo; quando ela carregar, a arte volta a aparecer.
    if (img.complete && img.naturalWidth) check();
    img.addEventListener('load', check);
    img.addEventListener('error', () => { sprite.dataset.cutout = 'missing'; });
  }

  function createSprite({ image, alt = '', element = '' }) {
    const sprite = document.createElement('div');
    sprite.className = 'bf-sprite';
    sprite.dataset.cutout = 'no';
    sprite.dataset.element = element;
    sprite.innerHTML = '<span class="bf-shadow"></span><span class="bf-ring"></span><div class="bf-motion"><div class="bf-idle"><span class="bf-hitglow"></span><img class="bf-art" decoding="async" draggable="false"><span class="bf-shield"></span></div></div>';
    const img = sprite.querySelector('.bf-art');
    img.alt = alt;
    detectCutout(img, sprite);
    img.src = image;
    sprite.style.setProperty('--idle-delay', `${(-Math.random() * 3).toFixed(2)}s`);
    return sprite;
  }

  const parts = sprite => ({
    motion: sprite.querySelector('.bf-motion'),
    art: sprite.querySelector('.bf-art'),
    glow: sprite.querySelector('.bf-hitglow')
  });

  // Centro do sprite e ponto dos pés, relativos a um contêiner (a arena).
  function geometry(sprite, container) {
    const box = container.getBoundingClientRect();
    const rect = sprite.getBoundingClientRect();
    const x = rect.left + rect.width / 2 - box.left;
    return {
      center: { x, y: rect.top + rect.height * 0.5 - box.top },
      feet: { x, y: rect.bottom - box.top - rect.height * 0.04 },
      radius: rect.width * 0.5
    };
  }

  function direction(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy) || 1;
    return { ux: dx / distance, uy: dy / distance, distance };
  }

  function animate(element, keyframes, duration, options = {}) {
    if (!element?.animate) return Promise.resolve();
    const animation = element.animate(keyframes, { duration: ms(duration), fill: 'none', ...options });
    return animation.finished.catch(() => {});
  }

  // Com movimento reduzido: sem deslocamentos; só a pausa (encurtada) para acompanhar a ação.
  const still = duration => wait(Math.min(duration, 260));

  // ---------- ações ----------

  // Ataque: preparação (recuo leve) → avanço → impacto → retorno.
  // `onImpact` é chamado no instante do golpe, para o alvo reagir e os efeitos aparecerem.
  function attack(sprite, target, container, { onImpact, duration = 820 } = {}) {
    const from = geometry(sprite, container).center;
    const to = geometry(target, container).center;
    const { ux, uy, distance } = direction(from, to);
    const impactAt = 0.52;
    setTimeout(() => onImpact?.(), ms(duration * (reduced() ? 0.2 : impactAt)));
    if (reduced()) return still(duration);
    const reach = Math.min(distance * 0.42, 160);
    const back = Math.min(14, distance * 0.05);
    const tilt = Math.max(-3, Math.min(3, ux * 3));
    const { motion } = parts(sprite);
    return animate(motion, [
      { transform: 'translate(0px, 0px) rotate(0deg) scale(1)', easing: EASE_OUT },
      { transform: `translate(${-ux * back}px, ${-uy * back - 4}px) rotate(${-tilt * 0.5}deg) scale(1)`, offset: 0.3, easing: EASE_IN },
      { transform: `translate(${ux * reach}px, ${uy * reach}px) rotate(${tilt}deg) scale(1.03)`, offset: impactAt, easing: 'linear' },
      { transform: `translate(${ux * reach * 0.9}px, ${uy * reach * 0.9}px) rotate(${tilt * 0.6}deg) scale(1.02)`, offset: 0.64, easing: EASE_IN_OUT },
      { transform: 'translate(0px, 0px) rotate(0deg) scale(1)' }
    ], duration);
  }

  // Dano recebido: flash, recuo na direção oposta ao golpe e vibração curta.
  function hit(sprite, attacker, container, { critical = false, duration = 440 } = {}) {
    const { motion, art, glow } = parts(sprite);
    animate(art, [
      { filter: 'brightness(1)' },
      { filter: `brightness(${critical ? 2.1 : 1.75}) saturate(.7)`, offset: 0.18 },
      { filter: 'brightness(1)' }
    ], 300);
    animate(glow, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], 420);
    if (reduced()) return still(duration);
    const from = geometry(attacker, container).center;
    const to = geometry(sprite, container).center;
    const { ux, uy } = direction(from, to);
    const push = critical ? 16 : 10;
    const tilt = Math.max(-2, Math.min(2, ux * 2));
    return animate(motion, [
      { transform: 'translate(0px, 0px) rotate(0deg)' },
      { transform: `translate(${ux * push}px, ${uy * push}px) rotate(${tilt}deg)`, offset: 0.22, easing: EASE_OUT },
      { transform: `translate(${ux * push * 0.6 + 3}px, ${uy * push * 0.6}px) rotate(${tilt * 0.6}deg)`, offset: 0.4 },
      { transform: `translate(${ux * push * 0.45 - 3}px, ${uy * push * 0.45}px) rotate(${tilt * 0.4}deg)`, offset: 0.55 },
      { transform: `translate(${ux * push * 0.3 + 2}px, ${uy * push * 0.3}px) rotate(${tilt * 0.2}deg)`, offset: 0.7, easing: EASE_IN_OUT },
      { transform: 'translate(0px, 0px) rotate(0deg)' }
    ], duration);
  }

  // Habilidade especial: elevação suave com leve aproximação (escala uniforme).
  function special(sprite, { duration = 640 } = {}) {
    const { motion, art } = parts(sprite);
    animate(art, [{ filter: 'brightness(1)' }, { filter: 'brightness(1.18)', offset: 0.45 }, { filter: 'brightness(1)' }], duration);
    if (reduced()) return still(duration);
    return animate(motion, [
      { transform: 'translateY(0px) scale(1)', easing: EASE_OUT },
      { transform: 'translateY(-10px) scale(1.04)', offset: 0.35 },
      { transform: 'translateY(-10px) scale(1.04)', offset: 0.65, easing: EASE_IN_OUT },
      { transform: 'translateY(0px) scale(1)' }
    ], duration);
  }

  // Defesa: recuo discreto e leve afastamento.
  function defend(sprite, { duration = 460 } = {}) {
    if (reduced()) return still(duration);
    const { motion } = parts(sprite);
    return animate(motion, [
      { transform: 'translateY(0px) scale(1)', easing: EASE_OUT },
      { transform: 'translateY(3px) scale(.97)', offset: 0.35 },
      { transform: 'translateY(3px) scale(.97)', offset: 0.6, easing: EASE_IN_OUT },
      { transform: 'translateY(0px) scale(1)' }
    ], duration);
  }

  // Atordoado: balanço curto de poucos graus.
  function stunned(sprite, { duration = 560 } = {}) {
    if (reduced()) return still(duration);
    const { motion } = parts(sprite);
    return animate(motion, [
      { transform: 'rotate(0deg)' },
      { transform: 'rotate(-2.5deg)', offset: 0.2 },
      { transform: 'rotate(2.5deg)', offset: 0.45 },
      { transform: 'rotate(-1.5deg)', offset: 0.7 },
      { transform: 'rotate(0deg)' }
    ], duration, { easing: EASE_IN_OUT });
  }

  // Derrota: inclinação leve, pequena descida e desaparecimento gradual. O estado final fica.
  function defeat(sprite, { side = 1, duration = 820 } = {}) {
    const { motion, art } = parts(sprite);
    sprite.classList.add('is-defeated');
    const tilt = side * 7;
    const end = reduced()
      ? { opacity: 0.3 }
      : { opacity: 0.3, transform: `translateY(10px) rotate(${tilt}deg)` };
    const keyframes = reduced()
      ? [{ opacity: 1 }, end]
      : [{ opacity: 1, transform: 'translateY(0px) rotate(0deg)' }, { opacity: 0.9, transform: `translateY(-4px) rotate(${tilt * 0.2}deg)`, offset: 0.25 }, end];
    art.animate([{ filter: 'grayscale(0)' }, { filter: 'grayscale(.85)' }], { duration: ms(duration), fill: 'forwards' });
    return animate(motion, keyframes, duration, { fill: 'forwards', easing: EASE_IN_OUT });
  }

  // Vitória: duas elevações suaves.
  function victory(sprite, { duration = 1300 } = {}) {
    if (reduced()) return still(duration);
    const { motion } = parts(sprite);
    return animate(motion, [
      { transform: 'translateY(0px) scale(1)', easing: EASE_OUT },
      { transform: 'translateY(-14px) scale(1.03)', offset: 0.25, easing: EASE_IN_OUT },
      { transform: 'translateY(0px) scale(1)', offset: 0.5, easing: EASE_OUT },
      { transform: 'translateY(-9px) scale(1.02)', offset: 0.75, easing: EASE_IN_OUT },
      { transform: 'translateY(0px) scale(1)' }
    ], duration);
  }

  // Entrada na arena: chega deslizando do próprio lado, com opacidade.
  function enter(sprite, { dx = 0, dy = 0, delay = 0, duration = 520 } = {}) {
    const { motion } = parts(sprite);
    const keyframes = reduced()
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ opacity: 0, transform: `translate(${dx}px, ${dy}px)` }, { opacity: 1, transform: 'translate(0px, 0px)' }];
    return animate(motion, keyframes, duration, { delay: ms(delay), easing: EASE_OUT, fill: 'backwards' });
  }

  // Passo à frente quando o monstro assume o duelo.
  function engage(sprite, { duration = 420 } = {}) {
    if (reduced()) return still(duration);
    const { motion } = parts(sprite);
    return animate(motion, [
      { transform: 'translateY(0px) scale(1)', easing: EASE_OUT },
      { transform: 'translateY(-7px) scale(1.02)', offset: 0.45, easing: EASE_IN_OUT },
      { transform: 'translateY(0px) scale(1)' }
    ], duration);
  }

  // Estado final instantâneo (para "Pular para o fim").
  function setDefeated(sprite, side = 1) {
    const { motion, art } = parts(sprite);
    sprite.classList.add('is-defeated');
    motion.style.opacity = '0.3';
    if (!reduced()) motion.style.transform = `translateY(10px) rotate(${side * 7}deg)`;
    art.style.filter = 'grayscale(.85)';
  }

  return {
    get speed() { return state.speed; },
    set speed(value) { state.speed = value > 0 ? value : 1; },
    reduced, wait, ms,
    createSprite, geometry,
    attack, hit, special, defend, stunned, defeat, victory, enter, engage, setDefeated
  };
})();
