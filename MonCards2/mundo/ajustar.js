/* Cores e tamanhos das pessoas e dos monstros mudados no editor (mundo/ajustes.js). Usado por todas as páginas do mundo.
   { tam: 1.1, cores: [{ de: '#2f62c9', para: '#c8312f', faixa: 1 }] } — "faixa" é o quanto as cores parecidas também mudam. */
const AJUSTAR = (() => {
  const hsl = (r, g, b) => { const a = Math.max(r, g, b), c = Math.min(r, g, b), l = (a + c) / 2, d = a - c; if (!d) return [0, 0, l]; return [(a === r ? ((g - b) / d + 6) % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6, d / (1 - Math.abs(2 * l - 1) || 1), l]; };
  const cor = h => hsl(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
  const volta = (h, s, l, o, i) => { const c = (1 - Math.abs(2 * l - 1)) * s, m = l - c / 2, k = ((h % 1) + 1) % 1 * 6, x = c * (1 - Math.abs(k % 2 - 1)), [r, g, b] = k < 1 ? [c, x, 0] : k < 2 ? [x, c, 0] : k < 3 ? [0, c, x] : k < 4 ? [0, x, c] : k < 5 ? [x, 0, c] : [c, 0, x]; o[i] = (r + m) * 255; o[i + 1] = (g + m) * 255; o[i + 2] = (b + m) * 255; };
  const perto = (v, a, b) => 1 - Math.min(1, Math.max(0, (v - a) / (b - a)));
  /* muda os pontos de uma pintura (lista RGBA). A luz e a sombra pintadas continuam: só a cor base troca */
  function pintar(px, cores) {
    const T = (cores || []).map(q => ({ a: cor(q.de), b: cor(q.para), f: q.faixa || 1 })); if (!T.length) return;
    const antes = new Map();
    for (let i = 0; i < px.length; i += 4) {
      const chave = px[i] << 16 | px[i + 1] << 8 | px[i + 2]; let n = antes.get(chave);
      if (n === undefined) {
        const p = hsl(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255); let melhor = null, mw = 0;
        for (const t of T) { const [h, s, l] = t.a, cinza = s < .14 || l < .06 || l > .96; let dh = Math.abs(p[0] - h); dh = Math.min(dh, 1 - dh); const w = cinza ? perto(p[1], .14, .26 * t.f + .02) * perto(Math.abs(p[2] - l), .1 * t.f, .24 * t.f) : perto(dh, .035 * t.f, .075 * t.f) * perto(Math.abs(p[1] - s), .3 * t.f, .6 * t.f) * perto(Math.abs(p[2] - l), .22 * t.f, .42 * t.f) * Math.min(1, p[1] / .12); if (w > mw) { mw = w; melhor = t; } }
        if (!melhor) n = -1; else { const [, s, l] = melhor.a, [H, S, L] = melhor.b, o = [0, 0, 0], nl = p[2] <= l ? p[2] * L / Math.max(.02, l) : 1 - (1 - p[2]) * (1 - L) / Math.max(.02, 1 - l), ns = s < .14 ? S : Math.min(1, p[1] * S / s); volta(H, ns, nl, o, 0); n = [0, 1, 2].reduce((v, k) => v << 8 | Math.round(px[i + k] + (o[k] - px[i + k]) * mw), 0); }
        antes.set(chave, n);
      }
      if (n >= 0) { px[i] = n >> 16; px[i + 1] = n >> 8 & 255; px[i + 2] = n & 255; }
    }
  }
  const de = (tipo, nome) => window.AJUSTES?.[tipo]?.[nome];
  function tela(c, cores) { if (!cores?.length) return; const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height); pintar(d.data, cores); g.putImageData(d, 0, 0); }
  return { de, pintar, tela, tamanho: (tipo, nome) => de(tipo, nome)?.tam || 1 };
})();
