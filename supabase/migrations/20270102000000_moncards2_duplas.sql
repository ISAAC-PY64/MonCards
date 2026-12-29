-- Sequência em dupla: só existe depois que um amigo convida e o outro aceita. Uma linha por par.
-- `since` vazio: convite sem resposta. Com data: dupla ativa, contando desse dia em diante. Dupla perdida tem a linha
-- apagada. O navegador não lê nem escreve aqui: tudo passa pela Edge Function "moncards2".
create table public.mc2_duos (
  low_id uuid not null references public.profiles (user_id) on delete cascade,
  high_id uuid not null references public.profiles (user_id) on delete cascade,
  asked_by uuid not null,
  since date,
  created_at timestamptz not null default now(),
  primary key (low_id, high_id),
  check (low_id < high_id),
  check (asked_by in (low_id, high_id))
);
create index mc2_duos_high_idx on public.mc2_duos (high_id);
alter table public.mc2_duos enable row level security;
revoke all on public.mc2_duos from anon, authenticated;
grant all on public.mc2_duos to service_role;

-- Aceita o convite. Devolve false se ele não existe mais ou se um dos dois já está com todas as vagas ocupadas.
-- As travas, sempre na mesma ordem, impedem dois aceites ao mesmo tempo de passar do limite.
create function public.mc2_start_duo(p_a uuid, p_b uuid, p_since date, p_max integer)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('mc2_duos:' || least(p_a, p_b)::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('mc2_duos:' || greatest(p_a, p_b)::text, 0));
  if (select count(*) from public.mc2_duos where since is not null and p_a in (low_id, high_id)) >= p_max
     or (select count(*) from public.mc2_duos where since is not null and p_b in (low_id, high_id)) >= p_max then
    return false;
  end if;
  update public.mc2_duos set since = p_since
   where low_id = least(p_a, p_b) and high_id = greatest(p_a, p_b) and since is null;
  return found;
end $$;
revoke execute on function public.mc2_start_duo(uuid, uuid, date, integer) from public, anon, authenticated;
grant execute on function public.mc2_start_duo(uuid, uuid, date, integer) to service_role;

-- As sequências em dupla que já existiam sozinhas continuam, com os mesmos dias (decisão do dono), mesmo que alguém tenha
-- mais de 3: o limite vale para as novas. `since` é o primeiro dia em comum, a mesma conta de duoStreak (rules/game.js).
-- Folga de um dia por causa dos fusos: a dupla que já tinha acabado é apagada quando um dos dois abrir o jogo.
with streaks as (
  select user_id, (state #>> '{streak,lastDate}')::date as last,
         (state #>> '{streak,lastDate}')::date - (state #>> '{streak,count}')::integer
           - case when jsonb_typeof(state #> '{streak,frozen}') = 'array' then jsonb_array_length(state #> '{streak,frozen}') else 0 end + 1 as first,
         coalesce((state ->> 'freezes')::integer, 0) as freezes
    from public.mc2_state
   where jsonb_typeof(state -> 'starter') = 'string'
     and state #>> '{streak,lastDate}' ~ '^\d{4}-\d{2}-\d{2}$'
     and state #>> '{streak,count}' ~ '^[1-9]\d{0,5}$'
)
insert into public.mc2_duos (low_id, high_id, asked_by, since)
select least(a.user_id, b.user_id), greatest(a.user_id, b.user_id), f.requester_id, greatest(a.first, b.first)
  from public.friendships f
  join streaks a on a.user_id = f.requester_id
  join streaks b on b.user_id = f.addressee_id
 where f.status = 'accepted' and least(a.last, b.last) >= greatest(a.first, b.first)
   and a.last >= (now() at time zone 'utc')::date - 2 - a.freezes
   and b.last >= (now() at time zone 'utc')::date - 2 - b.freezes;

-- Recusar um convite de amizade deixou de ser permanente (decisão do dono): a pessoa pode convidar de novo.
delete from public.friendships where status = 'declined';
