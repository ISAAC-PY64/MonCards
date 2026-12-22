'use strict';

// Testa a migração do Supabase num Postgres real (PGlite, em WebAssembly):
// regras de acesso (RLS), privilégios e o commit atômico usado pela Edge Function.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const migrations = path.join(__dirname, '..', 'supabase', 'migrations');

test('banco: RLS, privilégios e commit atômico', async t => {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite();
  const ok = (cond, msg) => assert.ok(cond, msg);
  const expectError = async (sql, params, pattern, msg) => {
    await assert.rejects(db.query(sql, params), pattern, msg);
  };
  // Emula o ambiente Supabase: papéis, auth.users, auth.uid() e privilégios padrão.
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  `);
  for (const file of fs.readdirSync(migrations).sort()) await db.exec(fs.readFileSync(path.join(migrations, file), 'utf8'));
  ok(true, 'migração aplicada');
  const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
  await db.exec(`insert into auth.users values ('${A}'), ('${B}')`);
  const as = async (role, sub) => { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${sub || ''}', false); set role ${role};`); };

  await as('service_role');
  await db.query(`select public.create_player($1,'ana','Ana','{"profile":{"coins":80}}')`, [A]);
  await db.query(`select public.create_player($1,'bia','Bia','{"profile":{"coins":80}}')`, [B]);
  await expectError(`select public.create_player($1,'ana','Outra','{}')`, ['33333333-3333-4333-8333-333333333333'], /username_taken|foreign key/, 'nome de usuário repetido é recusado');
  await db.query(`select public.commit_game($1)`, [JSON.stringify({ states: [{ userId: A, expectedVersion: 1, state: { profile: { coins: 70 } } }], activity: [{ userId: A, title: 'Baú aberto', detail: 'x' }] })]);
  let r = await db.query(`select version, state from public.game_state where user_id=$1`, [A]);
  ok(r.rows[0].version == 2 && r.rows[0].state.profile.coins === 70, 'commit grava o estado e aumenta a versão');
  await expectError(`select public.commit_game($1)`, [JSON.stringify({ states: [{ userId: A, expectedVersion: 1, state: {} }] })], /conflict/, 'versão antiga gera conflito');
  // atomicidade: conflito no segundo estado desfaz o primeiro
  await expectError(`select public.commit_game($1)`, [JSON.stringify({ states: [{ userId: B, expectedVersion: 1, state: { profile: { coins: 1 } } }, { userId: A, expectedVersion: 1, state: {} }] })], /conflict/, 'conflito em um jogador...');
  r = await db.query(`select version from public.game_state where user_id=$1`, [B]);
  ok(r.rows[0].version == 1, '...desfaz as mudanças do outro jogador (transação única)');
  const challenge = { id: '44444444-4444-4444-8444-444444444444', challenger_id: A, opponent_id: B, challenger_name: 'Ana', opponent_name: 'Bia', status: 'pending', bet: 10, mode: 'normal', created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 1e9).toISOString(), resolved_at: null, winner_id: null, result: null };
  await db.query(`select public.commit_game($1)`, [JSON.stringify({ challenge: { insert: challenge } })]);
  await db.query(`select public.commit_game($1)`, [JSON.stringify({ challenge: { update: { id: challenge.id, expectedStatus: 'pending', fields: { status: 'completed', winner_id: B, resolved_at: new Date().toISOString(), result: { log: [1, 2] } } } } })]);
  r = await db.query(`select status, winner_id, result from public.challenges`);
  ok(r.rows[0].status === 'completed' && r.rows[0].winner_id === B && r.rows[0].result.log.length === 2, 'desafio criado e concluído');
  await expectError(`select public.commit_game($1)`, [JSON.stringify({ challenge: { update: { id: challenge.id, expectedStatus: 'pending', fields: { status: 'cancelled' } } } })], /conflict/, 'desafio já encerrado não pode ser alterado de novo');
  await db.query(`select public.commit_game($1)`, [JSON.stringify({ profile: { userId: A, fields: { display_name: 'Ana Maria' } } })]);
  r = await db.query(`select display_name from public.profiles where user_id=$1`, [A]);
  ok(r.rows[0].display_name === 'Ana Maria', 'nome de exibição atualizado');
  const many = Array.from({ length: 1005 }, (_, i) => ({ userId: A, title: 't' + i }));
  await db.query(`select public.commit_game($1)`, [JSON.stringify({ activity: many })]);
  r = await db.query(`select count(*)::int as n from public.activity where user_id=$1`, [A]);
  ok(r.rows[0].n === 1000, 'atividade limitada às 1000 mais recentes');

  // ---- como jogador logado (A) ----
  await as('authenticated', A);
  r = await db.query(`select user_id from public.game_state`);
  ok(r.rows.length === 1 && r.rows[0].user_id === A, 'jogador só vê o próprio estado');
  await expectError(`update public.game_state set state = '{}' where user_id = $1`, [A], /permission denied/, 'jogador não altera o próprio estado');
  await expectError(`insert into public.activity (user_id, title) values ($1, 'x')`, [A], /permission denied/, 'jogador não grava atividade');
  await expectError(`select public.commit_game('{}')`, [], /permission denied/, 'jogador não chama commit_game');
  await expectError(`select public.create_player($1,'zzz','Z','{}')`, [A], /permission denied/, 'jogador não chama create_player');
  r = await db.query(`select username from public.profiles order by username`);
  ok(r.rows.length === 2, 'jogador logado encontra outros perfis');
  r = await db.query(`select id from public.challenges`);
  ok(r.rows.length === 1, 'participante vê o desafio');
  r = await db.query(`insert into public.decks (name, category) values ('Inglês', 'Idioma') returning id, user_id`);
  const deckA = r.rows[0].id;
  ok(r.rows[0].user_id === A, 'baralho criado com o dono preenchido automaticamente');
  await db.query(`insert into public.flashcards (deck_id, front, back) values ($1, 'Apple', 'Maçã')`, [deckA]);
  await expectError(`insert into public.decks (user_id, name, category) values ($1, 'x', 'y')`, [B], /row-level security/, 'não cria baralho em nome de outro jogador');
  await expectError(`insert into public.flashcards (deck_id, front, back) values ($1, ' ', 'x')`, [deckA], /check/, 'cartão vazio é recusado');

  // ---- como jogador B ----
  await as('authenticated', B);
  r = await db.query(`select * from public.decks`);
  ok(r.rows.length === 0, 'B não vê os baralhos de A');
  await expectError(`insert into public.flashcards (deck_id, front, back) values ($1, 'x', 'y')`, [deckA], /row-level security/, 'B não adiciona cartões no baralho de A');
  r = await db.query(`update public.flashcards set front = 'hack' returning id`);
  ok(r.rows.length === 0, 'B não altera cartões de A');

  // ---- visitante anônimo ----
  await as('anon');
  await expectError(`select * from public.profiles`, [], /permission denied/, 'visitante anônimo não lê perfis');

  // ---- exclusão de conta ----
  await as('service_role');
  await db.exec(`reset role; delete from auth.users where id = '${A}'`);
  r = await db.query(`select challenger_id, challenger_name from public.challenges`);
  ok(r.rows[0].challenger_id === null && r.rows[0].challenger_name === 'Ana', 'excluir a conta preserva o histórico do adversário');
  r = await db.query(`select count(*)::int as n from public.decks`);
  ok(r.rows[0].n === 0, 'excluir a conta apaga os dados do jogador');
  await db.close();
});
