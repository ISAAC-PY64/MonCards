'use strict';

// Os temas das telas: azul (o de sempre), claro (id claro2) e cinza. Os ids antigos, claro e escuro, eram do visual "Suave" e hoje abrem no azul. Carregado no <head>, para a página já abrir com as cores certas.
// O escolhido fica no aparelho e em state.settings.theme. As cores vêm de css/temas.css (scripts/temas.mjs) e css/temas-extra.css.
window.MC2Tema = (() => {
  const KEY = 'moncards2-tema';
  const BAR = { azul: '#041a35', claro2: '#f6f9fd', cinza: '#1b1d1f' };
  const version = document.currentScript.src.split('?v=')[1] || '0';
  const files = ['temas', 'temas-extra'].map(name => `../MonCards2/css/${name}.css?v=${version}`);
  let now = 'azul';
  try { const saved = localStorage.getItem(KEY); if (Object.hasOwn(BAR, saved)) now = saved; } catch { /* sem armazenamento: azul */ }
  const paint = () => { document.documentElement.dataset.tema = now; document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[now]); };
  const links = () => document.querySelectorAll('link[data-tema]');
  paint();
  if (now !== 'azul') document.write(files.map(href => `<link rel="stylesheet" data-tema href="${href}">`).join(''));
  return {
    get now() { return now; },
    apply(theme) {
      if (!Object.hasOwn(BAR, theme) || theme === now) return;
      now = theme;
      try { localStorage.setItem(KEY, theme); } catch { /* vale até fechar */ }
      paint();
      if (theme === 'azul') links().forEach(link => link.remove());
      else if (!links().length) document.head.append(...files.map(href => { const link = document.createElement('link'); link.rel = 'stylesheet'; link.dataset.tema = ''; link.href = href; return link; }));
    }
  };
})();
