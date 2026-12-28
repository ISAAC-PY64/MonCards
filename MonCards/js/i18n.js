'use strict';

// Idioma do site. O código continua escrito em português; com o inglês escolhido, cada texto que
// entra na página é trocado pela tradução de js/i18n-en.js, antes de o navegador desenhar a tela.
// Texto do jogador (baralhos, cartões, nomes) fica dentro de translate="no" e nunca é traduzido.
// Um texto sem tradução continua em português: tests/i18n.test.js acusa os que faltarem.
//
// Chaves da tradução: {} é um trecho qualquer (traduzido também), {raw} um trecho do jogador,
// {n} um número, {d} uma duração (1 h 20 min) e {list} uma lista separada por vírgulas.
// No inglês, {1} é o primeiro trecho, {2} o segundo..., e {1|day|days} escolhe singular ou plural.

const MonCardsI18n = (() => {
  const KEY = 'moncards-lang'; // escolha da pessoa
  const AUTO = 'moncards-lang-auto'; // idioma decidido na primeira visita, para não mudar depois do login
  const ATTRIBUTES = ['title', 'aria-label', 'placeholder', 'alt', 'aria-valuetext'];
  const HOLES = { '': '(.+?)', raw: '(.+?)', n: '([+\\-−]?\\d[\\d.,:]*)', d: '(\\d+ (?:h|min)(?: \\d+ min)?)', list: '(.+?)' };
  const HOLE = /\{(raw|n|d|list|)\}/g;
  const LETTERS = /\p{L}{2}|\dº|N\d/u;
  const missing = new Set();
  const cache = new Map();
  let exact = null;
  let patterns = [];
  let started = false;

  function saved(key = KEY) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  // Sem escolha: quem já usava o site continua em português; os outros seguem o idioma do aparelho.
  function detect() {
    if (['pt', 'en'].includes(saved(AUTO))) return saved(AUTO);
    const found = guess();
    try { localStorage.setItem(AUTO, found); } catch { /* navegação privada */ }
    return found;
  }

  function guess() {
    try {
      for (let index = 0; index < localStorage.length; index++) if (/^(sb-|moncards)/i.test(localStorage.key(index))) return 'pt';
    } catch { /* armazenamento bloqueado */ }
    const languages = navigator.languages?.length ? navigator.languages : [navigator.language || 'pt'];
    return languages.some(item => /^pt\b/i.test(item)) ? 'pt' : 'en';
  }

  const explicit = ['pt', 'en'].includes(saved());
  const lang = explicit ? saved() : detect();

  function compile(dictionary) {
    exact = new Map();
    patterns = [];
    for (const [key, value] of Object.entries(dictionary)) {
      if (!/\{(raw|n|d|list|)\}/.test(key)) { exact.set(key, value); continue; }
      const kinds = [...key.matchAll(HOLE)].map(match => match[1]);
      const source = key.split(HOLE).map((part, index) => (index % 2 ? HOLES[part] : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('');
      patterns.push({ regex: new RegExp(`^${source}$`, 'u'), kinds, value, dotted: key.includes(' · '), size: key.replace(HOLE, '').length });
    }
    // O mais específico primeiro.
    patterns.sort((a, b) => b.size - a.size);
  }

  function fill(pattern, match) {
    const parts = match.slice(1).map((part, index) => {
      const kind = pattern.kinds[index];
      if (kind === 'list') return part.split(', ').map(translate).join(', ');
      return kind === '' ? translate(part) : part;
    });
    return pattern.value.replace(/\{(\d)(?:\|([^|}]*)\|([^}]*))?\}/g, (_, index, one, many) =>
      (one === undefined ? parts[index - 1] : match[index] === '1' ? one : many));
  }

  function lookup(text) {
    if (exact.has(text)) return exact.get(text);
    const dotted = text.includes(' · ');
    for (const pattern of patterns) {
      if (pattern.dotted !== dotted) continue;
      const match = pattern.regex.exec(text);
      if (match) return fill(pattern, match);
    }
    // Frases juntadas na tela ("Aposta: 10 moedas · Arena Normal", "50 moedas + Baú básico").
    for (const joint of [' · ', ' + ']) if (text.includes(joint)) return text.split(joint).map(translate).join(joint);
    return null;
  }

  function translate(text) {
    if (!LETTERS.test(text)) return text;
    if (cache.has(text)) return cache.get(text);
    const found = lookup(text);
    if (found === null && missing.size < 500) missing.add(text);
    if (cache.size > 3000) cache.clear();
    cache.set(text, found ?? text);
    return found ?? text;
  }

  // Texto como está na página: preserva os espaços e o "·" das pontas.
  function tr(value) {
    const text = String(value ?? '');
    if (!started || !LETTERS.test(text)) return text;
    const [, before, middle, after] = /^([\s·—]*)([^]*?)([\s·—]*)$/.exec(text);
    const tidy = middle.replace(/\s+/g, ' ');
    const translated = translate(tidy);
    return translated === tidy ? text : before + translated + after;
  }

  const lines = value => String(value ?? '').split('\n').map(tr).join('\n');

  const written = new WeakMap();
  const SKIP = '[translate="no"]:not(html), script, style, textarea';

  function textNode(node) {
    if (written.get(node) === node.data || !LETTERS.test(node.data) || node.parentElement?.closest(SKIP)) return;
    const next = tr(node.data);
    if (next === node.data) return;
    written.set(node, next);
    node.data = next;
  }

  function attribute(element, name) {
    const value = element.getAttribute(name);
    if (!value || !LETTERS.test(value) || element.closest(SKIP)) return;
    const done = written.get(element) || {};
    if (done[name] === value) return;
    const next = tr(value);
    if (next === value) return;
    written.set(element, { ...done, [name]: next });
    element.setAttribute(name, next);
  }

  function tree(root) {
    if (root.nodeType === 3) { textNode(root); return; }
    if (root.nodeType !== 1) return;
    const walker = document.createTreeWalker(root, 5);
    for (let node = root; node; node = walker.nextNode()) {
      if (node.nodeType === 3) textNode(node);
      else for (const name of ATTRIBUTES) if (node.hasAttribute(name)) attribute(node, name);
    }
  }

  function start() {
    if (started || lang !== 'en' || typeof MonCardsEnglish === 'undefined') return;
    compile(typeof MC2English === 'undefined' ? MonCardsEnglish : { ...MonCardsEnglish, ...MC2English }); // MC2English: só no MonCards2
    started = true;
    document.documentElement.lang = 'en';
    tree(document.documentElement);
    new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'childList') record.addedNodes.forEach(tree);
        else if (record.type === 'characterData') textNode(record.target);
        else attribute(record.target, record.attributeName);
      }
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
    // As janelas do navegador não fazem parte da página.
    const { confirm, prompt } = window;
    window.confirm = message => confirm.call(window, lines(message));
    window.prompt = (message, value) => prompt.call(window, lines(message), value);
  }

  start();
  return {
    lang,
    explicit,
    locale: lang === 'en' ? 'en-GB' : 'pt-BR',
    missing,
    tr,
    start,
    save(next) { try { localStorage.setItem(KEY, next); } catch { /* navegação privada */ } }
  };
})();
