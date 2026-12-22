-- MonCards online: perfis, estado do jogo, baralhos, flashcards, atividade e desafios.
-- Regra geral: o navegador só LÊ os próprios dados. Tudo que envolve moedas, XP,
-- cartas ou monstros é gravado pela Edge Function "game" (service_role) através de
-- public.commit_game, que aplica as mudanças numa única transação e recusa versões antigas.
-- Baralhos e flashcards são conteúdo do jogador e podem ser editados diretamente.

-- ---------- tabelas ----------

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 30),
  created_at timestamptz not null default now()
);

create table public.game_state (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  state jsonb not null,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

create table public.decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  category text not null check (char_length(btrim(category)) between 1 and 40),
  created_at timestamptz not null default now()
);
create index decks_user_idx on public.decks (user_id);

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  deck_id uuid not null references public.decks (id) on delete cascade,
  front text not null check (char_length(btrim(front)) between 1 and 500),
  back text not null check (char_length(btrim(back)) between 1 and 2000),
  interval integer not null default 0 check (interval >= 0),
  due timestamptz,
  repetitions integer not null default 0 check (repetitions >= 0),
  ease_factor real not null default 2.5,
  reviews integer not null default 0 check (reviews >= 0),
  created_at timestamptz not null default now()
);
create index flashcards_user_due_idx on public.flashcards (user_id, due);
create index flashcards_deck_idx on public.flashcards (deck_id);

create table public.activity (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  title text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index activity_user_idx on public.activity (user_id, id desc);

create table public.challenges (
  id uuid primary key,
  challenger_id uuid references public.profiles (user_id) on delete set null,
  opponent_id uuid references public.profiles (user_id) on delete set null,
  challenger_name text not null,
  opponent_name text not null,
  status text not null check (status in ('pending', 'completed', 'declined', 'cancelled', 'expired')),
  bet integer not null check (bet >= 0),
  mode text not null check (mode in ('normal', 'balanced')),
  created_at timestamptz not null,
  expires_at timestamptz not null,
  resolved_at timestamptz,
  winner_id uuid,
  result jsonb
);
create index challenges_challenger_idx on public.challenges (challenger_id, status);
create index challenges_opponent_idx on public.challenges (opponent_id, status);

-- ---------- limites de conteúdo ----------

create function public.enforce_content_limits() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'decks' and (select count(*) from public.decks where user_id = new.user_id) >= 200 then
    raise exception 'Limite de 200 baralhos atingido.';
  end if;
  if tg_table_name = 'flashcards' and (select count(*) from public.flashcards where user_id = new.user_id) >= 5000 then
    raise exception 'Limite de 5000 cartões atingido.';
  end if;
  return new;
end $$;

create trigger decks_limit before insert on public.decks
  for each row execute function public.enforce_content_limits();
create trigger flashcards_limit before insert on public.flashcards
  for each row execute function public.enforce_content_limits();

-- ---------- segurança por linha (RLS) ----------

alter table public.profiles enable row level security;
alter table public.game_state enable row level security;
alter table public.decks enable row level security;
alter table public.flashcards enable row level security;
alter table public.activity enable row level security;
alter table public.challenges enable row level security;

-- Nomes de usuário são públicos para jogadores logados (para encontrar adversários).
create policy "jogadores logados veem perfis" on public.profiles
  for select to authenticated using (true);

create policy "jogador vê o próprio estado" on public.game_state
  for select to authenticated using (user_id = (select auth.uid()));

create policy "jogador gerencia os próprios baralhos" on public.decks
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "jogador gerencia os próprios cartões" on public.flashcards
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid()) and
    exists (select 1 from public.decks d where d.id = deck_id and d.user_id = (select auth.uid()))
  );

create policy "jogador vê a própria atividade" on public.activity
  for select to authenticated using (user_id = (select auth.uid()));

create policy "participantes veem o desafio" on public.challenges
  for select to authenticated
  using ((select auth.uid()) in (challenger_id, opponent_id));

-- Privilégios explícitos (não dependem da opção de exposição automática do projeto).
grant usage on schema public to authenticated, service_role;
grant select on public.profiles, public.game_state, public.activity, public.challenges to authenticated;
grant select, insert, update, delete on public.decks, public.flashcards to authenticated;
grant all on public.profiles, public.game_state, public.decks, public.flashcards, public.activity, public.challenges to service_role;

-- Defesa em profundidade: o navegador nunca escreve nas tabelas da economia.
revoke all on public.profiles, public.game_state, public.activity, public.challenges from anon;
revoke insert, update, delete, truncate on public.profiles, public.game_state, public.activity, public.challenges from authenticated;
revoke all on public.decks, public.flashcards from anon;

-- ---------- funções usadas somente pela Edge Function (service_role) ----------

create function public.create_player(p_user_id uuid, p_username text, p_display_name text, p_state jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles where username = p_username and user_id <> p_user_id) then
    raise exception 'username_taken' using errcode = 'P0002';
  end if;
  insert into public.profiles (user_id, username, display_name) values (p_user_id, p_username, p_display_name);
  insert into public.game_state (user_id, state, version) values (p_user_id, p_state, 1);
exception
  when unique_violation then
    if exists (select 1 from public.profiles where username = p_username and user_id <> p_user_id) then
      raise exception 'username_taken' using errcode = 'P0002';
    end if;
    raise exception 'conflict' using errcode = 'P0001';
end $$;

-- p_changes: { states: [{userId, expectedVersion, state}], activity: [{userId, title, detail}],
--              challenge: {insert: row} | {update: {id, expectedStatus, fields}},
--              flashcard: {id, userId, fields}, profile: {userId, fields: {display_name}} }
create function public.commit_game(p_changes jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  upd jsonb;
  fc jsonb;
  pr jsonb;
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

revoke execute on function public.create_player(uuid, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.commit_game(jsonb) from public, anon, authenticated;
revoke execute on function public.enforce_content_limits() from public, anon, authenticated;
grant execute on function public.create_player(uuid, text, text, jsonb) to service_role;
grant execute on function public.commit_game(jsonb) to service_role;
