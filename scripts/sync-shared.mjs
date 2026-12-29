// Copia a fonte canônica (shared/ e data/ na raiz) para o site e para a Edge Function.
// Uso: npm run sync   (o teste tests/catalog-sync.test.js falha se alguma cópia divergir)
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const targets = {
  // Módulos usados pelo site (o servidor local de desenvolvimento usa os mesmos arquivos).
  'MonCards/shared': ['economy', 'engine', 'progression', 'study-rewards', 'identity', 'discovery', 'ranking', 'notifications', 'game-actions', 'game-server', 'missions', 'memory-store'],
  // Módulos usados pela Edge Function "game".
  'supabase/functions/_shared/moncards': ['economy', 'engine', 'progression', 'study-rewards', 'identity', 'discovery', 'ranking', 'notifications', 'web-push', 'game-actions', 'game-server', 'missions'],
  // Store em memória usado pelo teste de runtime Deno.
  'supabase/functions/tests': ['memory-store']
};
// MonCards2: a fonte é MonCards2/rules e MonCards2/data; a cópia é da Edge Function "moncards2".
export const mc2Target = 'supabase/functions/_shared/moncards2';
export const mc2Rules = ['numbers', 'engine', 'live', 'goals', 'rooms', 'sanctuary', 'game', 'notices', 'server'];
export const mc2Data = ['monsters', 'abilities', 'cards', 'elements', 'combat_rules', 'battle_effects', 'region-1'];
export const dataTargets = ['MonCards/data', 'supabase/functions/_shared/moncards/data'];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [dir, modules] of Object.entries(targets)) {
    mkdirSync(join(root, dir), { recursive: true });
    for (const name of modules) copyFileSync(join(root, 'shared', `${name}.js`), join(root, dir, `${name}.js`));
  }
  const dataFiles = readdirSync(join(root, 'data')).filter(file => file.endsWith('.json'));
  for (const dir of dataTargets) {
    mkdirSync(join(root, dir), { recursive: true });
    for (const file of dataFiles) copyFileSync(join(root, 'data', file), join(root, dir, file));
  }
  mkdirSync(join(root, mc2Target, 'data'), { recursive: true });
  for (const name of mc2Rules) copyFileSync(join(root, 'MonCards2/rules', `${name}.js`), join(root, mc2Target, `${name}.js`));
  for (const name of mc2Data) copyFileSync(join(root, 'MonCards2/data', `${name}.json`), join(root, mc2Target, 'data', `${name}.json`));
  console.log('Cópias de shared/ e data/ atualizadas.');
}
