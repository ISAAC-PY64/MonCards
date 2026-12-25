-- Ranking (troféus e temporadas) e notificações (Web Push).
-- Como nas outras tabelas da economia, o navegador nunca escreve aqui: tudo passa pela Edge Function "game".

-- ---------- ranking ----------

-- Cópia de state.ranked (shared/ranking.js), só para montar as listas. A linha nasce na primeira batalha ranqueada.
create table public.ranking (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  season text not null check (season ~ '^[0-9]{4}-[0-9]{2}$'),
  trophies integer not null default 0 check (trophies >= 0),
  best_trophies integer not null default 0 check (best_trophies >= 0),
  wins integer not null default 0,
  losses integer not null default 0,
  draws integer not null default 0,
  total_wins integer not null default 0,
  total_losses integer not null default 0,
  total_draws integer not null default 0,
  updated_at timestamptz not null default now()
);
create index ranking_season_idx on public.ranking (season, trophies desc);
create index ranking_total_idx on public.ranking (total_wins desc, best_trophies desc);

alter table public.ranking enable row level security;
create policy "jogadores logados veem o ranking" on public.ranking
  for select to authenticated using (true);
revoke all on public.ranking from anon, authenticated;
grant select on public.ranking to authenticated;
grant all on public.ranking to service_role;

-- Adversários possíveis: três monstros ativos, ativos nos últimos 60 dias, troféus mais próximos primeiro.
create function public.ranked_opponents(p_user_id uuid, p_trophies integer, p_limit integer)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select g.user_id
    from public.game_state g
    left join public.ranking r on r.user_id = g.user_id
   where g.user_id <> p_user_id
     and g.updated_at > now() - interval '60 days'
     and jsonb_array_length(jsonb_path_query_array(g.state, '$.monsters[*] ? (@.active == true)')) = 3
   order by abs(coalesce(r.trophies, 0) - p_trophies), random()
   limit least(greatest(p_limit, 1), 50)
$$;

-- p_changes ganha: ranking: {userId, fields: linha de public.ranking}
create or replace function public.commit_game(p_changes jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  upd jsonb;
  fc jsonb;
  pr jsonb;
  rk jsonb;
  affected integer;
  touched uuid;
begin
  for item in select value from jsonb_array_elements(coalesce(p_changes -> 'states', '[]'::jsonb))
  loop
    update public.game_state
       set state = item -> 'state', version = version + 1, updated_at = now()
     where user_id = (item ->> 'userId')::uuid and version = (item ->> 'expectedVersion')::bigint;
    get diagnostics affected = row_count;
    if affected = 0 then raise exception 'conflict' using errcode = 'P0001'; end if;
  end loop;

  if jsonb_typeof(p_changes -> 'challenge' -> 'insert') = 'object' then
    insert into public.challenges
      select * from jsonb_populate_record(null::public.challenges, p_changes -> 'challenge' -> 'insert');
  end if;

  upd := p_changes -> 'challenge' -> 'update';
  if jsonb_typeof(upd) = 'object' then
    update public.challenges c set
      status = coalesce(upd -> 'fields' ->> 'status', c.status),
      resolved_at = coalesce((upd -> 'fields' ->> 'resolved_at')::timestamptz, c.resolved_at),
      winner_id = case when (upd -> 'fields') ? 'winner_id' then (upd -> 'fields' ->> 'winner_id')::uuid else c.winner_id end,
      result = case when (upd -> 'fields') ? 'result' then upd -> 'fields' -> 'result' else c.result end
    where c.id = (upd ->> 'id')::uuid and c.status = upd ->> 'expectedStatus';
    get diagnostics affected = row_count;
    if affected = 0 then raise exception 'conflict' using errcode = 'P0001'; end if;
  end if;

  fc := p_changes -> 'flashcard';
  if jsonb_typeof(fc) = 'object' then
    update public.flashcards set
      repetitions = (fc -> 'fields' ->> 'repetitions')::integer,
      interval = (fc -> 'fields' ->> 'interval')::integer,
      ease_factor = (fc -> 'fields' ->> 'ease_factor')::real,
      due = (fc -> 'fields' ->> 'due')::timestamptz,
      reviews = (fc -> 'fields' ->> 'reviews')::integer
    where id = (fc ->> 'id')::uuid and user_id = (fc ->> 'userId')::uuid;
    get diagnostics affected = row_count;
    if affected = 0 then raise exception 'conflict' using errcode = 'P0001'; end if;
  end if;

  pr := p_changes -> 'profile';
  if jsonb_typeof(pr) = 'object' then
    update public.profiles set display_name = pr -> 'fields' ->> 'display_name'
    where user_id = (pr ->> 'userId')::uuid;
  end if;

  rk := p_changes -> 'ranking';
  if jsonb_typeof(rk) = 'object' then
    insert into public.ranking as r (user_id, season, trophies, best_trophies, wins, losses, draws, total_wins, total_losses, total_draws, updated_at)
      select (rk ->> 'userId')::uuid, f.season, f.trophies, f.best_trophies, f.wins, f.losses, f.draws, f.total_wins, f.total_losses, f.total_draws, now()
        from jsonb_populate_record(null::public.ranking, rk -> 'fields') f
    on conflict (user_id) do update set
      season = excluded.season, trophies = excluded.trophies, best_trophies = excluded.best_trophies,
      wins = excluded.wins, losses = excluded.losses, draws = excluded.draws,
      total_wins = excluded.total_wins, total_losses = excluded.total_losses, total_draws = excluded.total_draws,
      updated_at = excluded.updated_at;
  end if;

  insert into public.activity (user_id, title, detail)
    select (a ->> 'userId')::uuid, left(a ->> 'title', 200), left(coalesce(a ->> 'detail', ''), 1000)
      from jsonb_array_elements(coalesce(p_changes -> 'activity', '[]'::jsonb)) a
     where exists (select 1 from public.profiles p where p.user_id = (a ->> 'userId')::uuid);

  -- Mantém apenas as 1000 atividades mais recentes de cada jogador afetado.
  for touched in select distinct (a ->> 'userId')::uuid from jsonb_array_elements(coalesce(p_changes -> 'activity', '[]'::jsonb)) a
  loop
    delete from public.activity
     where user_id = touched
       and id < (select id from public.activity where user_id = touched order by id desc offset 999 limit 1);
  end loop;
end $$;

-- ---------- notificações ----------

-- Aparelhos que recebem notificações. O jogador só mexe nelas pela Edge Function.
create table public.push_subscriptions (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id, created_at desc);

-- Quantos avisos de cada tipo já saíram em cada dia (na data do jogador).
create table public.push_sent (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  day date not null,
  kind text not null,
  sent integer not null default 1,
  primary key (user_id, day, kind)
);

-- Configuração interna do servidor. A linha 'push' (chaves VAPID, senha do agendador e endereço da
-- função) é criada pela própria Edge Function; ninguém precisa gravar segredos no painel.
create table public.server_config (
  key text primary key,
  value jsonb not null
);

alter table public.push_subscriptions enable row level security;
alter table public.push_sent enable row level security;
alter table public.server_config enable row level security;
revoke all on public.push_subscriptions, public.push_sent, public.server_config from anon, authenticated;
grant all on public.push_subscriptions, public.push_sent, public.server_config to service_role;

-- Guarda o aparelho (que passa para a conta que entrou por último nele) e mantém os 10 mais recentes.
create function public.save_push_subscription(p_user_id uuid, p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
    values (p_endpoint, p_user_id, p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from public.push_subscriptions s
   where s.user_id = p_user_id and s.endpoint not in (
     select k.endpoint from public.push_subscriptions k where k.user_id = p_user_id
      order by k.created_at desc, (k.endpoint = p_endpoint) desc limit 10);
end $$;

-- Só o necessário para decidir os lembretes, para não trafegar o estado inteiro a cada 15 minutos.
create function public.push_players(p_user_id uuid default null, p_after uuid default null, p_limit integer default 200)
returns table (user_id uuid, player jsonb, subscriptions jsonb)
language sql stable security definer set search_path = '' as $$
  select g.user_id,
         jsonb_build_object(
           'timeZone', g.state -> 'timeZone',
           'settings', g.state -> 'settings',
           'streak', jsonb_build_object('count', g.state -> 'streak' -> 'count', 'lastDate', g.state -> 'streak' -> 'lastDate'),
           'daily', jsonb_build_object('date', g.state -> 'daily' -> 'date', 'generalMinutes', g.state -> 'daily' -> 'generalMinutes', 'languageXp', g.state -> 'daily' -> 'languageXp'),
           'studying', coalesce(jsonb_typeof(g.state -> 'activeStudySession') = 'object', false),
           'pending', (select coalesce(jsonb_agg(c.created_at), '[]'::jsonb) from public.challenges c
                        where c.opponent_id = g.user_id and c.status = 'pending' and c.created_at > now() - interval '12 hours')
         ),
         (select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
            from public.push_subscriptions s where s.user_id = g.user_id)
    from public.game_state g
   where exists (select 1 from public.push_subscriptions s where s.user_id = g.user_id)
     and (p_user_id is null or g.user_id = p_user_id)
     and (p_after is null or g.user_id > p_after)
   order by g.user_id
   limit least(greatest(p_limit, 1), 500)
$$;

-- Reserva o envio de um aviso: devolve false se o limite daquele tipo no dia já foi usado.
create function public.claim_push(p_user_id uuid, p_day date, p_kind text, p_limit integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  claimed integer;
begin
  delete from public.push_sent where user_id = p_user_id and day < p_day - 7;
  insert into public.push_sent as s (user_id, day, kind) values (p_user_id, p_day, p_kind)
    on conflict (user_id, day, kind) do update set sent = s.sent + 1 where s.sent < p_limit
    returning sent into claimed;
  return claimed is not null;
end $$;

revoke execute on function public.ranked_opponents(uuid, integer, integer) from public, anon, authenticated;
revoke execute on function public.save_push_subscription(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.push_players(uuid, uuid, integer) from public, anon, authenticated;
revoke execute on function public.claim_push(uuid, date, text, integer) from public, anon, authenticated;
grant execute on function public.ranked_opponents(uuid, integer, integer) to service_role;
grant execute on function public.save_push_subscription(uuid, text, text, text) to service_role;
grant execute on function public.push_players(uuid, uuid, integer) to service_role;
grant execute on function public.claim_push(uuid, date, text, integer) to service_role;

-- A cada 15 minutos, o banco chama a Edge Function para enviar os lembretes. Enquanto não houver
-- nenhum aparelho inscrito, nada é chamado. Se as extensões não puderem ser ligadas, a migração
-- continua (só os lembretes agendados ficam parados; ligue pg_cron e pg_net no painel, em
-- Database → Extensions, e rode este bloco de novo no SQL Editor).
do $do$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron')
     or not exists (select 1 from pg_available_extensions where name = 'pg_net') then
    raise notice 'pg_cron ou pg_net indisponível: lembretes agendados desativados.';
    return;
  end if;
  create extension if not exists pg_cron;
  create extension if not exists pg_net;
  perform cron.schedule('moncards-notificacoes', '*/15 * * * *', $job$
    select net.http_post(
      url := c.value ->> 'url',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-moncards-cron', c.value ->> 'cronSecret'),
      body := '{"action":"cron"}'::jsonb,
      timeout_milliseconds := 30000)
      from public.server_config c
     where c.key = 'push' and exists (select 1 from public.push_subscriptions)
  $job$);
exception when others then
  raise warning 'Lembretes agendados não configurados: %', sqlerrm;
end $do$;
