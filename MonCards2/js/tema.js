'use strict';

// Os temas das telas: claro, escuro (o azul de antes) e cinza. Carregado no <head>, para a página já abrir com as cores certas.
// O escolhido fica no aparelho e em state.settings.theme. As cores vêm de css/temas.css (scripts/temas.mjs) e css/temas-extra.css.
window.MC2Tema = (() => {
  const KEY = 'moncards2-tema';
  const BAR = { claro: '#fff9ee', escuro: '#0c2d55', cinza: '#2a2d30' };
  const version = document.currentScript.src.split('?v=')[1] || '0';
  const files = ['temas', 'temas-extra'].map(name => `../MonCards2/css/${name}.css?v=${version}`);
  let now = 'claro';
  try { const saved = localStorage.getItem(KEY); if (Object.hasOwn(BAR, saved)) now = saved; } catch { /* sem armazenamento: claro */ }
  const paint = () => { document.documentElement.dataset.tema = now; document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[now]); };
  const links = () => document.querySelectorAll('link[data-tema]');
  paint();
  if (now !== 'claro') document.write(files.map(href => `<link rel="stylesheet" data-tema href="${href}">`).join(''));
  return {
    get now() { return now; },
    apply(theme) {
      if (!Object.hasOwn(BAR, theme) || theme === now) return;
      now = theme;
      try { localStorage.setItem(KEY, theme); } catch { /* vale até fechar */ }
      paint();
      if (theme === 'claro') links().forEach(link => link.remove());
      else if (!links().length) document.head.append(...files.map(href => { const link = document.createElement('link'); link.rel = 'stylesheet'; link.dataset.tema = ''; link.href = href; return link; }));
    }
  };
})();
