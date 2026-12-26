'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const site = path.join(__dirname, '..', 'MonCards');
const read = file => fs.readFileSync(path.join(site, file), 'utf8');

test('todos os scripts e estilos da página existem', () => {
  const html = read('index.html');
  const refs = [...html.matchAll(/(?:src|href)="\.?\/?([^"#?]+)"/g)].map(match => match[1]).filter(ref => !/^https?:/.test(ref));
  assert.ok(refs.length > 10);
  for (const ref of refs) assert.ok(fs.existsSync(path.join(site, ref)), `index.html aponta para ${ref}, que não existe`);
});

test('todo arquivo pré-carregado pelo service worker existe', () => {
  const context = { self: { addEventListener() {} } };
  vm.runInNewContext(`${read('sw.js')}\nthis.FILES = FILES;`, context);
  for (const file of context.FILES) {
    if (file === './') continue;
    assert.ok(fs.existsSync(path.join(site, decodeURI(file))), `sw.js pré-carrega ${file}, que não existe`);
  }
});

test('a configuração pública nunca contém uma chave secreta', () => {
  const config = read('config.js');
  assert.doesNotMatch(config, /sb_secret_[A-Za-z0-9]/, 'config.js contém uma chave secreta!');
  const context = { window: {} };
  vm.runInNewContext(config, context);
  const key = context.window.MONCARDS_CONFIG.supabaseAnonKey;
  if (key && key.split('.').length === 3) {
    const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8'));
    assert.notEqual(payload.role, 'service_role', 'config.js contém a chave service_role!');
  }
});

test('a página de privacidade existe e é citada no cadastro', () => {
  assert.ok(fs.existsSync(path.join(site, 'privacidade.html')));
  assert.match(read('js/app.js'), /privacidade\.html/);
});

test('dados vindos de outros jogadores passam por esc() antes de virar HTML', () => {
  const battle = read('js/battle.js') + read('js/ligas.js') +
    // toast() mostra texto puro, e askConfirm() (app.js) escapa a mensagem inteira.
    read('js/amigos.js').split('\n').filter(line => !/toast\(|askConfirm\(/.test(line)).join('\n');
  for (const field of ['challenger_name', 'opponent_name', 'display_name', 'username']) {
    for (const match of battle.matchAll(new RegExp(`\\$\\{[^}]*\\b${field}\\b[^}]*\\}`, 'g'))) {
      assert.match(match[0], /esc\(|encodeURIComponent\(/, `${field} usado sem esc(): ${match[0]}`);
    }
  }
});

test('a janela de confirmação escapa o texto que recebe', () => {
  const source = read('js/app.js');
  const dialog = source.slice(source.indexOf('function askConfirm'), source.indexOf('\n}\n', source.indexOf('function askConfirm')));
  assert.match(dialog, /esc\(text\.slice\(0, cut\)\)/);
  assert.match(dialog, /esc\(line\)/);
});

test('o login é só por e-mail e senha (sem login social nesta versão)', () => {
  for (const file of ['js/app.js', 'js/backend.js']) {
    const source = read(file);
    assert.doesNotMatch(source, /signInWithOAuth|google/i, `${file} não deve ter login com Google`);
  }
});

test('o progresso do app antigo é só lido, nunca apagado', () => {
  const source = read('js/app.js');
  assert.match(source, /function detectLegacySave/);
  assert.doesNotMatch(source, /deleteDatabase|localStorage\.(removeItem|clear)\(/);
});

test('links de e-mail funcionam em qualquer aparelho (token_hash, não PKCE)', () => {
  const root = path.join(__dirname, '..', 'supabase', 'templates');
  for (const [file, type] of [['confirmacao.html', 'email'], ['recuperacao.html', 'recovery']]) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(html, new RegExp(`\\{\\{ \\.SiteURL \\}\\}\\?token_hash=\\{\\{ \\.TokenHash \\}\\}&type=${type}"`), file);
    assert.doesNotMatch(html, /ConfirmationURL|mesmo (aparelho|navegador)/, file);
  }
  assert.match(read('js/app.js'), /params\.get\('token_hash'\)/);
  assert.match(read('js/backend.js'), /verifyOtp\(\{ token_hash: tokenHash, type \}\)/);
  assert.doesNotMatch(read('js/app.js'), /mesmo (aparelho|navegador)/);
});

test('cadastro com e-mail já existente avisa em vez de dizer que enviou o e-mail', () => {
  const backend = read('js/backend.js');
  assert.match(backend, /identities\.length === 0/);
  assert.match(backend, /auth\.resend\(\{ type: 'signup'/);
  assert.match(read('js/app.js'), /data-resend-confirmation/);
});

test('login recusado explica na tela que pode faltar confirmar o e-mail', () => {
  const backend = read('js/backend.js');
  assert.match(backend, /invalid login credentials\/i, '[^\n]*confirme seu e-mail[^\n]*', 'invalid_credentials'\]/);
  assert.match(backend, /email not confirmed\/i, 'Falta confirmar seu e-mail[^\n]*', 'email_not_confirmed'\]/);
  assert.match(read('js/app.js'), /\['email_not_confirmed', 'invalid_credentials'\]\.includes\(error\.code\)/);
});

test('a atualização do site não recarrega a página no meio do cadastro ou do login', () => {
  const app = read('js/app.js');
  assert.match(app, /if \(firstInstall\) \{ firstInstall = false; return; \}/);
  assert.match(app, /App\.review\.current \|\| accessInUse\(\)\) return;/);
});

test('o estilo da barra do topo não vaza para <header>/<nav> de dentro das cartas', () => {
  // A carta do monstro usa <header>; uma regra global "header { ... }" com padding em 100vw
  // quebrava a carta no computador, principalmente com zoom-out.
  for (const file of ['style.css', 'monster-cards.css', 'battle.css']) {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, '');
    const bare = css.match(/(?<![\w-])(?<!body > )(header|nav|footer)(?=\s*[{:.,>[]|\s+[a-z.#[])/g) || [];
    assert.deepEqual(bare, [], `${file} tem seletor global de header/nav/footer (use "body > header")`);
  }
});

test('as ferramentas de teste existem só no backend local, nunca no Supabase nem no servidor', () => {
  const backend = read('js/backend.js');
  const local = backend.slice(backend.indexOf('function createLocalBackend'), backend.indexOf('function create(catalogs)'));
  const supabase = backend.slice(0, backend.indexOf('function createLocalBackend'));
  assert.match(local, /devTools/);
  assert.doesNotMatch(supabase, /devTools/);
  // O backend local só é criado em localhost.
  assert.match(backend, /if \(isLocalHost && \(forceLocal \|\| !configured\)\) return createLocalBackend/);
  // O servidor de jogo não tem nenhuma ação de teste.
  const serverSource = fs.readFileSync(path.join(__dirname, '..', 'shared', 'game-server.js'), 'utf8') +
    fs.readFileSync(path.join(__dirname, '..', 'shared', 'game-actions.js'), 'utf8');
  assert.doesNotMatch(serverSource, /devTools|rival_teste|grantAllSpecies/);
});
