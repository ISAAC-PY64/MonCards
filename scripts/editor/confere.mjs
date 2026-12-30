// Confere o que veio do editor antes de gravar. Devolve o problema em português, ou null.
const num = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
const text = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const color = v => /^#[0-9a-f]{6}$/i.test(v);
const STATS = { hp: [20, 400], attack: [1, 100], defense: [0, 100], speed: [1, 100] };

const LIMITES = { tom: { matiz: [-180, 180], sat: [0, 2], luz: [-0.4, 0.4], contraste: [0.4, 1.8] }, luz: { borda: [0, 4], brilho: [0, 1.5] }, parte: { t: [0.4, 2.2], x: [0.4, 2.2], y: [0.4, 2.2], z: [0.4, 2.2], px: [-0.6, 0.6], py: [-0.6, 0.6], pz: [-0.6, 0.6], rx: [-1.6, 1.6], ry: [-1.6, 1.6], rz: [-1.6, 1.6] } };
const dentro = (data, limits) => data === undefined || Object.entries(data).every(([k, v]) => limits[k] && num(v, ...limits[k]));
const ponto = v => Array.isArray(v) && v.length === 3 && v.every(n => num(n, -5, 5));
const PARTES = ['cabeca', 'corpo', 'frente', 'tras', 'pernas', 'bracos', 'asas', 'cauda', 'tentaculos', 'arvore', 'detalhes'];
const tintas = a => (a.cor === undefined || color(a.cor)) && (a.cores === undefined || Object.entries(a.cores).every(([k, v]) => /^\w+$/.test(k) && color(v)));
const optional = (v, a, b) => v === undefined || num(v, a, b);
function peca(c) {
  return /^[a-zA-Z]+$/.test(c.tipo) && /^\w+$/.test(c.osso) && ponto(c.p) && ponto(c.n) && optional(c.esc, 0.15, 6) && optional(c.alto, 0.2, 4) && optional(c.larg, 0.2, 4) && optional(c.brilho, 0, 1) && optional(c.sobe, -1, 1) && ['rx', 'ry', 'rz'].every(k => optional(c[k], -3.2, 3.2)) && [c.cor, c.cor2].every(v => v === undefined || color(v));
}

export function problemas(name, data, monsters) {
  if (!data || typeof data !== 'object') return 'Dados vazios.';
  if (name === 'ajustes') {
    for (const type of ['pessoas', 'monstros']) for (const [who, a] of Object.entries(data[type] || {})) {
      if (a.tam !== undefined && !num(a.tam, 0.5, 1.6)) return `Tamanho fora do limite: ${who}.`;
      if (!(a.cores || []).every(c => color(c.de) && color(c.para) && (c.faixa === undefined || num(c.faixa, 0.3, 3)))) return `Cor inválida: ${who}.`;
      if (!/^\w+$/.test(who)) return 'Nome inválido.';
      if (!dentro(a.tom, LIMITES.tom) || !dentro(a.luz, LIMITES.luz) || !optional(a.ritmo, 0.3, 2) || !optional(a.alt, 0.7, 1.4) || !optional(a.larg, 0.7, 1.4) || !optional(a.cabeca, 0.7, 1.5)) return `Medida fora do limite: ${who}.`;
      if (a.contorno && (!optional(a.contorno.esp, 0, 4) || (a.contorno.cor !== undefined && !color(a.contorno.cor)))) return `Contorno inválido: ${who}.`;
      if (!Object.entries(a.partes || {}).every(([k, v]) => PARTES.includes(k) && dentro(v, LIMITES.parte))) return `Proporção fora do limite: ${who}.`;
      if (a.pecas && (!Array.isArray(a.pecas) || a.pecas.length > 24 || !a.pecas.every(peca))) return `Peça inválida: ${who}.`;
      if ((a.pintura !== undefined && !Number.isSafeInteger(a.pintura)) || (a.pele !== undefined && !/^[a-z0-9]{4,16}$/.test(a.pele))) return `Pintura inválida: ${who}.`;
    }
    for (const region of Object.values(data.jornada || {})) {
      for (const [id, a] of Object.entries(region.mexidos || {})) if (!Array.isArray(a.de) || !(a.fora || a.volta || (num(a.x, -400, 400) && num(a.z, -1700, 200) && num(a.esc ?? 1, 0.3, 3))) || !tintas(a)) return `Mudança inválida: ${id}.`;
      if ((region.novos || []).length > 600) return 'São mais de 600 itens novos em uma região: o jogo ficaria lento no celular.';
      const ids = (region.novos || []).map(item => item.id);
      if (new Set(ids).size !== ids.length) return 'Dois itens novos com o mesmo número.';
      for (const item of region.novos || []) if (!item.tipo || !num(item.x, -400, 400) || !num(item.z, -1700, 200) || !num(item.esc ?? 1, 0.3, 3) || !tintas(item)) return `Item novo inválido: ${item.id}.`;
    }
    return null;
  }
  if (name === 'monstros') {
    // Só muda o que a tela do editor oferece: nenhum id some, porque as contas dos jogadores dependem deles.
    if (!Array.isArray(data.monsters) || data.monsters.length !== monsters.monsters.length) return 'A lista de monstros mudou de tamanho.';
    for (const [index, monster] of data.monsters.entries()) {
      const old = monsters.monsters[index];
      const frozen = ({ name: a, base: b, battleScale: c, facing: d, variants: e, ...rest }) => JSON.stringify([rest, (e || []).map(({ description, ...v }) => v)]);
      if (frozen(monster) !== frozen(old)) return `O editor não pode mudar isso em ${old.name}.`;
      if (!text(monster.name, 20)) return `Nome inválido: ${old.name}.`;
      for (const [stat, [a, b]] of Object.entries(STATS)) if (!Number.isInteger(monster.base?.[stat]) || !num(monster.base[stat], a, b)) return `Atributo fora do limite em ${monster.name}.`;
      if (monster.battleScale !== undefined && !num(monster.battleScale, 0.5, 1.6)) return `Tamanho na luta fora do limite: ${monster.name}.`;
      if (!['left', 'right'].includes(monster.facing)) return `Lado inválido: ${monster.name}.`;
      if (!(monster.variants || []).every(variant => text(variant.description, 200))) return `Descrição vazia ou longa demais: ${monster.name}.`;
    }
    return null;
  }
  if (!data.places || !data.regions || !data.people) return 'Falta uma parte das falas.';
  for (const [key, lines] of Object.entries(data.people)) if (!/^\w+$/.test(key) || !Array.isArray(lines) || !lines.length || !lines.every(line => text(line, 140))) return `Fala vazia ou longa demais (até 140 letras): ${key}.`;
  return null;
}
