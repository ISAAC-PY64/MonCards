-- MonCards2: progresso próprio, separado do MonCards. A conta, o perfil e as amizades (profiles e friendships)
-- são os mesmos nos dois apps. O navegador não lê nem escreve nestas tabelas: tudo passa pela Edge Function "moncards2".

create table public.mc2_state (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  state jsonb not null,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Torcida: uma frase pronta por dia para cada amigo.
create table public.mc2_cheers (
  from_id uuid not null references public.profiles (user_id) on delete cascade,
  to_id uuid not null references public.profiles (user_id) on delete cascade,
  day date not null,
  cheer text not null check (char_length(cheer) <= 20),
  created_at timestamptz not null default now(),
  primary key (from_id, to_id, day),
  check (from_id <> to_id)
);
create index mc2_cheers_to_idx on public.mc2_cheers (to_id, day);

-- Placar dos duelos: uma linha por par de jogadores.
create table public.mc2_duels (
  low_id uuid not null references public.profiles (user_id) on delete cascade,
  high_id uuid not null references public.profiles (user_id) on delete cascade,
  low_wins integer not null default 0,
  high_wins integer not null default 0,
  primary key (low_id, high_id),
  check (low_id < high_id)
);
create index mc2_duels_high_idx on public.mc2_duels (high_id);

alter table public.mc2_state enable row level security;
alter table public.mc2_cheers enable row level security;
alter table public.mc2_duels enable row level security;
revoke all on public.mc2_state, public.mc2_cheers, public.mc2_duels from anon, authenticated;
grant all on public.mc2_state, public.mc2_cheers, public.mc2_duels to service_role;

create function public.mc2_add_duel(p_winner uuid, p_loser uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.mc2_duels as d (low_id, high_id, low_wins, high_wins)
  values (least(p_winner, p_loser), greatest(p_winner, p_loser), (p_winner < p_loser)::integer, (p_winner > p_loser)::integer)
  on conflict (low_id, high_id) do update
    set low_wins = d.low_wins + excluded.low_wins, high_wins = d.high_wins + excluded.high_wins
$$;
revoke execute on function public.mc2_add_duel(uuid, uuid) from public, anon, authenticated;
grant execute on function public.mc2_add_duel(uuid, uuid) to service_role;
