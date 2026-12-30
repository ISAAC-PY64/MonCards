// Confere o que veio do editor antes de gravar. Devolve o problema em português, ou null.
const num = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
const text = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const color = v => /^#[0-9a-f]{6}$/i.test(v);
const STATS = { hp: [20, 400], attack: [1, 100], defense: [0, 100], speed: [1, 100] };

export function problemas(name, data, monsters) {
  if (!data || typeof data !== 'object') return 'Dados vazios.';
  if (name === 'ajustes') {
    for (const type of ['pessoas', 'monstros']) for (const [who, a] of Object.entries(data[type] || {})) {
      if (a.tam !== undefined && !num(a.tam, 0.5, 1.6)) return `Tamanho fora do limite: ${who}.`;
      if (!(a.cores || []).every(c => color(c.de) && color(c.para) && (c.faixa === undefined || num(c.faixa, 0.3, 3)))) return `Cor inválida: ${who}.`;
    }
    for (const region of Object.values(data.jornada || {})) {
      for (const [id, a] of Object.entries(region.mexidos || {})) if (!Array.isArray(a.de) || !(a.fora || a.volta || (num(a.x, -400, 400) && num(a.z, -1700, 200) && num(a.esc ?? 1, 0.3, 3)))) return `Mudança inválida: ${id}.`;
      const ids = (region.novos || []).map(item => item.id);
      if (new Set(ids).size !== ids.length) return 'Dois itens novos com o mesmo número.';
      for (const item of region.novos || []) if (!item.tipo || !num(item.x, -400, 400) || !num(item.z, -1700, 200) || !num(item.esc ?? 1, 0.3, 3)) return `Item novo inválido: ${item.id}.`;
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
