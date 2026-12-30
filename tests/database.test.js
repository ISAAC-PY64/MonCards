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
  const last = '20261231000000_um_jogo_so.sql';
  for (const file of fs.readdirSync(migrations).sort()) {
    if (file === last) await db.exec(`
      insert into auth.users values ('77777777-7777-4777-8777-777777777777'), ('88888888-8888-4888-8888-888888888888');
      select public.create_player('77777777-7777-4777-8777-777777777777', 'duda', 'Duda', '{"profile":{"coins":10},"gold":3}');
      select public.create_player('88888888-8888-4888-8888-888888888888', 'edu', 'Edu', '{"profile":{"coins":5}}');
      insert into public.challenges (id, challenger_id, opponent_id, challenger_name, opponent_name, status, bet, mode, created_at, expires_at)
        select gen_random_uuid(), '77777777-7777-4777-8777-777777777777', '88888888-8888-4888-8888-888888888888', 'Duda', 'Edu', item.status, item.bet, 'normal', now(), now()
          from (values ('pending', 20), ('pending', 30), ('declined', 50)) as item (status, bet);`);
    // Duplas de antes da ativação: ana e bia seguem com 5 dias; caio parou há muito tempo. A recusa de amizade é esquecida.
    const duos = file === '20270102000000_moncards2_duplas.sql', person = n => `4444444${n}-4444-4444-8444-444444444444`;
    const ago = days => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    if (duos) {
      for (const [n, streak] of [[1, { count: 5, lastDate: ago(1) }], [2, { count: 30, lastDate: ago(0), frozen: [ago(3)] }], [3, { count: 9, lastDate: ago(20) }], [4, { count: 0, lastDate: null }]]) {
        await db.query('insert into auth.users values ($1)', [person(n)]);
        await db.query(`select public.create_player($1, $2, 'P', '{}')`, [person(n), `pessoa${n}`]);
        await db.query('insert into public.mc2_state (user_id, state) values ($1, $2)', [person(n), JSON.stringify({ starter: 'Ignis', streak, freezes: 1 })]);
      }
      for (const [a, b, status] of [[2, 1, 'accepted'], [1, 3, 'accepted'], [1, 4, 'accepted'], [2, 3, 'declined']]) await db.query('insert into public.friendships (requester_id, addressee_id, status) values ($1, $2, $3)', [person(a), person(b), status]);
    }
    await db.exec(fs.readFileSync(path.join(migrations, file), 'utf8'));
    if (duos) {
      assert.deepEqual((await db.query('select low_id, high_id, asked_by, since::text from public.mc2_duos')).rows, [{ low_id: person(1), high_id: person(2), asked_by: person(2), since: ago(5) }], 'a dupla viva continua, desde o primeiro dia em comum');
      assert.equal((await db.query(`select count(*)::int as n from public.friendships where status = 'declined'`)).rows[0].n, 0);
      await db.exec('delete from auth.users');
    }
    if (file !== last) continue;
    const states = (await db.query('select state, version from public.game_state order by user_id')).rows;
    assert.deepEqual(states.map(row => [row.state.profile.coins, Number(row.version)]), [[60, 2], [5, 1]], 'as apostas dos desafios abertos voltam para quem desafiou');
    assert.equal(states[0].state.gold, 3);
    assert.deepEqual((await db.query('select status, count(*)::int as n from public.challenges group by status order by status')).rows, [{ status: 'cancelled', n: 2 }, { status: 'declined', n: 1 }]);
    await db.exec("delete from public.challenges; delete from auth.users");
  }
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

  // ---- ranking e notificações (service_role) ----
  const row = (userId, trophies) => JSON.stringify({ ranking: { userId, fields: { season: '2026-12', trophies, best_trophies: trophies, wins: 1, losses: 0, draws: 0, total_wins: 1, total_losses: 0, total_draws: 0 } } });
  await db.query(`select public.commit_game($1)`, [row(A, 30)]);
  await db.query(`select public.commit_game($1)`, [row(A, 60)]);
  r = await db.query(`select trophies from public.ranking`);
  ok(r.rows.length === 1 && r.rows[0].trophies === 60, 'commit grava e atualiza a linha do ranking');
  const team = n => JSON.stringify({ timeZone: 'UTC', settings: {}, streak: { count: 2, lastDate: '2026-12-21' }, daily: { date: '2026-12-21', generalMinutes: 5 }, activeStudySession: null, monsters: Array.from({ length: 4 }, (_, i) => ({ active: i < n })) });
  await db.query(`update public.game_state set state = $2 where user_id = $1`, [B, team(2)]);
  r = await db.query(`select * from public.ranked_opponents($1, 0, 12)`, [A]);
  ok(r.rows.length === 0, 'equipe incompleta não é adversária');
  r = await db.query(`select * from public.ranked_opponents($1, 0, 12, 2)`, [A]);
  ok(r.rows.length === 1, 'com mínimo de 2, a equipe de dois é adversária');
  await db.query(`update public.game_state set state = $2 where user_id = $1`, [B, team(1)]);
  r = await db.query(`select * from public.ranked_opponents($1, 0, 12, 2)`, [A]);
  ok(r.rows.length === 0, 'equipe de um nunca é adversária');
  await db.query(`update public.game_state set state = $2 where user_id = $1`, [B, team(3)]);
  r = await db.query(`select ranked_opponents as id from public.ranked_opponents($1, 0, 12)`, [A]);
  ok(r.rows.length === 1 && r.rows[0].id === B, 'encontra quem tem três monstros ativos, nunca o próprio jogador');
  for (let i = 0; i < 12; i++) await db.query(`select public.save_push_subscription($1, $2, 'p', 'a')`, [B, `https://exemplo/${i}`]);
  r = await db.query(`select endpoint from public.push_subscriptions`);
  ok(r.rows.length === 10 && r.rows.some(item => item.endpoint === 'https://exemplo/11'), 'guarda só os 10 aparelhos mais recentes');
  await db.query(`select public.save_push_subscription($1, 'https://exemplo/11', 'p', 'a')`, [A]);
  r = await db.query(`select user_id from public.push_subscriptions where endpoint = 'https://exemplo/11'`);
  ok(r.rows[0].user_id === A, 'o aparelho passa para a conta que entrou por último');
  r = await db.query(`select * from public.push_players(p_user_id => $1)`, [B]);
  ok(r.rows.length === 1 && r.rows[0].subscriptions.length === 9 && r.rows[0].player.studying === false && r.rows[0].player.streak.count === 2 && r.rows[0].player.daily.generalMinutes === 5, 'dados para decidir os lembretes');
  ok(Array.isArray(r.rows[0].player.pending), 'desafios pendentes recentes');
  r = await db.query(`select user_id from public.push_players(p_after => $1)`, [A]);
  ok(r.rows.length === 1 && r.rows[0].user_id === B, 'paginação dos jogadores inscritos');
  const claim = async day => (await db.query(`select public.claim_push($1, $2, 'battle', 2) as ok`, [B, day])).rows[0].ok;
  assert.deepEqual([await claim('2026-12-22'), await claim('2026-12-22'), await claim('2026-12-22'), await claim('2026-12-23')], [true, true, false, true], 'limite de avisos por dia');
  await db.query(`insert into public.server_config values ('push', '{"cronSecret":"x"}')`);

  // ---- amigos ----
  await db.query(`insert into public.friendships (requester_id, addressee_id) values ($1, $2)`, [A, B]);
  await expectError(`insert into public.friendships (requester_id, addressee_id) values ($1, $2)`, [B, A], /friendships_pair_idx/, 'só uma linha por par');
  await as('authenticated', B);
  r = await db.query(`select * from public.my_friends()`);
  ok(r.rows.length === 1 && r.rows[0].username === 'ana' && r.rows[0].incoming && r.rows[0].streak === null && r.rows[0].ranking === null, 'do convite, só o nome');
  for (const sql of ['select * from public.friendships', "update public.friendships set status = 'accepted'"]) await expectError(sql, [], /permission denied/, 'jogador não mexe na tabela de amizades');
  await as('service_role');
  await db.query(`update public.friendships set status = 'accepted', answered_at = now()`);
  await as('authenticated', A);
  r = await db.query(`select * from public.my_friends()`);
  ok(r.rows.length === 1 && r.rows[0].username === 'bia' && !r.rows[0].incoming && !('team' in r.rows[0]) && r.rows[0].streak.count === 2 && r.rows[0].losses === 1 && r.rows[0].wins === 0, 'do amigo: sequência e placar, sem os monstros');
  await as('service_role');
  await db.query(`update public.friendships set status = 'declined'`);
  await as('authenticated', A);
  r = await db.query(`select * from public.my_friends()`);
  ok(r.rows.length === 0, 'convite recusado some da lista');
  await as('anon');
  await expectError(`select * from public.my_friends()`, [], /permission denied/, 'visitante anônimo não vê amigos');

  // ---- como jogador logado (A) ----
  await as('authenticated', A);
  r = await db.query(`select user_id from public.game_state`);
  ok(r.rows.length === 1 && r.rows[0].user_id === A, 'jogador só vê o próprio estado');
  await expectError(`update public.game_state set state = '{}' where user_id = $1`, [A], /permission denied/, 'jogador não altera o próprio estado');
  await expectError(`insert into public.activity (user_id, title) values ($1, 'x')`, [A], /permission denied/, 'jogador não grava atividade');
  await expectError(`select public.commit_game('{}')`, [], /permission denied/, 'jogador não chama commit_game');
  await expectError(`select public.create_player($1,'zzz','Z','{}')`, [A], /permission denied/, 'jogador não chama create_player');
  for (const table of ['push_subscriptions', 'push_sent', 'server_config']) await expectError(`select * from public.${table}`, [], /permission denied/, `jogador não lê ${table}`);
  for (const call of ['push_players()', `claim_push('${A}', '2026-12-22', 'x', 9)`, `ranked_opponents('${A}', 0, 5)`, `save_push_subscription('${A}', 'e', 'p', 'a')`]) {
    await expectError(`select public.${call}`, [], /permission denied/, `jogador não chama ${call}`);
  }
  await expectError(`update public.ranking set trophies = 9999`, [], /permission denied/, 'jogador não altera o ranking');
  r = await db.query(`select trophies from public.ranking`);
  ok(r.rows.length === 1, 'jogador logado vê o ranking');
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

  // ---- MonCards2: o navegador não lê nem escreve; só a Edge Function ----
  await as('service_role');
  await db.query(`insert into public.mc2_state (user_id, state) values ($1, '{"gold":5}'), ($2, '{}')`, [A, B]);
  await expectError(`insert into public.mc2_state (user_id, state) values ($1, '{}')`, [A], /duplicate key/, 'um progresso por conta');
  await expectError(`insert into public.mc2_state (user_id, state) values ('99999999-9999-4999-8999-999999999999', '{}')`, [], /foreign key/, 'sem perfil não há progresso');
  await db.query(`insert into public.mc2_cheers (from_id, to_id, day, cheer) values ($1, $2, '2027-01-10', 'foco')`, [A, B]);
  await expectError(`insert into public.mc2_cheers (from_id, to_id, day, cheer) values ($1, $2, '2027-01-10', 'forca')`, [A, B], /duplicate key/, 'uma torcida por dia');
  for (const [winner, loser] of [[A, B], [B, A], [B, A]]) await db.query(`select public.mc2_add_duel($1, $2)`, [winner, loser]);
  r = await db.query(`select low_id, low_wins, high_wins from public.mc2_duels`);
  assert.deepEqual(r.rows, [{ low_id: A, low_wins: 1, high_wins: 2 }], 'o placar soma dos dois lados');
  await db.query(`insert into public.mc2_messages (from_id, to_id, body) values ($1, $2, 'oi'), ($2, $1, 'olá')`, [A, B]);
  const startDuo = async max => (await db.query(`select public.mc2_start_duo($1, $2, '2027-01-10', $3) as ok`, [B, A, max])).rows[0].ok;
  ok(!await startDuo(3), 'sem convite, a dupla não começa');
  await db.query(`insert into public.mc2_duos (low_id, high_id, asked_by) values (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid), $1)`, [A, B]);
  ok(!await startDuo(0), 'sem vaga, a dupla não começa');
  ok(await startDuo(3) && !await startDuo(3), 'o convite vira dupla uma vez só');
  await db.query(`insert into public.mc2_presence (user_id, tab, seen_at) values ($1, $1, now())`, [A]);
  await db.query(`insert into public.mc2_reports (reporter_id, reported_id, messages) values ($1, $2, '[]')`, [B, A]);
  await expectError(`insert into public.mc2_messages (from_id, to_id, body) values ($1, $2, repeat('a', 301))`, [A, B], /check constraint/, 'mensagem longa demais');
  // Avisos do MonCards2: só contas com aparelho inscrito, e o lembrete de estudo é do app usado por último.
  await db.query(`select public.save_push_subscription($1, 'https://fcm.googleapis.com/mc2', 'k', 'a')`, [A]);
  ok(!(await db.query('select public.mc2_focus_ended() as ended')).rows[0].ended, 'sem foco terminado');
  await db.query(`update public.mc2_state set updated_at = now() + interval '1 hour', state = jsonb_build_object('demoDone', true, 'timeZone', 'UTC', 'focus', jsonb_build_object('minutes', 30, 'startedAt', (extract(epoch from now()) * 1000)::bigint - 1860000)) where user_id = $1`, [A]);
  ok((await db.query('select public.mc2_focus_ended() as ended')).rows[0].ended, 'foco que acabou há 1 minuto');
  r = await db.query('select user_id, player, subscriptions from public.mc2_push_players($1)', [A]);
  assert.deepEqual(r.rows.map(row => [row.user_id, row.player.started, row.player.focus.minutes, row.player.freezes, 'otherApp' in row.player]), [[A, true, 30, 1, false]]);
  r = await db.query('select player from public.push_players($1)', [A]);
  ok(r.rows[0].player.otherApp === true, 'quem usou o MonCards2 por último não recebe também o lembrete do MonCards');
  await as('authenticated', A);
  for (const table of ['mc2_state', 'mc2_cheers', 'mc2_duels', 'mc2_messages', 'mc2_reports', 'mc2_presence', 'mc2_duos', 'mc2_live', 'mc2_dev']) {
    await expectError(`select * from public.${table}`, [], /permission denied/, `jogador não lê ${table}`);
    await expectError(`delete from public.${table}`, [], /permission denied/, `jogador não altera ${table}`);
  }
  await expectError('select * from public.mc2_push_players()', [], /permission denied/, 'jogador não lê os avisos dos outros');
  await expectError(`select public.mc2_add_duel($1, $2)`, [A, B], /permission denied/, 'jogador não mexe no placar');
  await expectError(`select public.mc2_live_end($1, $1, 1, $1)`, [A], /permission denied/, 'jogador não mexe no resultado do duelo');
  await expectError(`select public.mc2_is_dev($1)`, [A], /permission denied/, 'jogador não pergunta quem é desenvolvedor');
  await expectError(`select public.mc2_start_duo($1, $2, '2027-01-10', 3)`, [A, B], /permission denied/, 'jogador não ativa duplas direto');

  // A conta de desenvolvedor é uma só, e ninguém vira desenvolvedor pelo navegador.
  await expectError('insert into public.mc2_dev (user_id) values ($1)', [A], /permission denied/, 'jogador não se torna desenvolvedor');
  await db.exec('reset role');
  const devs = async () => (await db.query('select public.mc2_is_dev($1) as a, public.mc2_is_dev($2) as b', [A, B])).rows[0];
  assert.deepEqual(await devs(), { a: false, b: false });
  await db.query('insert into public.mc2_dev (user_id) values ($1)', [A]);
  assert.deepEqual(await devs(), { a: true, b: false });
  await expectError('insert into public.mc2_dev (user_id) values ($1)', [B], /duplicate key/, 'não existe segunda conta de desenvolvedor');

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
  await expectError(`select * from public.ranking`, [], /permission denied/, 'visitante anônimo não lê o ranking');

  // ---- exclusão de conta ----
  await as('service_role');
  await db.exec(`reset role; delete from auth.users where id = '${A}'`);
  r = await db.query(`select challenger_id, challenger_name from public.challenges`);
  ok(r.rows[0].challenger_id === null && r.rows[0].challenger_name === 'Ana', 'excluir a conta preserva o histórico do adversário');
  r = await db.query(`select count(*)::int as n from public.decks`);
  ok(r.rows[0].n === 0, 'excluir a conta apaga os dados do jogador');
  r = await db.query(`select (select count(*) from public.ranking where user_id = '${A}')::int + (select count(*) from public.push_subscriptions where user_id = '${A}')::int as n`);
  ok(r.rows[0].n === 0, 'excluir a conta tira o jogador do ranking e apaga os aparelhos');
  r = await db.query(`select (select count(*) from public.mc2_state where user_id = '${A}')::int + (select count(*) from public.mc2_cheers)::int + (select count(*) from public.mc2_duels)::int + (select count(*) from public.mc2_messages)::int + (select count(*) from public.mc2_reports)::int + (select count(*) from public.mc2_presence)::int + (select count(*) from public.mc2_duos)::int + (select count(*) from public.mc2_live)::int as n`);
  ok(r.rows[0].n === 0, 'excluir a conta apaga também o MonCards2');
  await db.close();
});
