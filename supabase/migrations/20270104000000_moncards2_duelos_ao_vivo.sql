-- Duelos ao vivo entre amigos: o convite, quem respondeu e o resultado. A luta em si não passa pelo banco.
-- O navegador não lê nem escreve aqui: a Edge Function "moncards2" só conta a cada um dos dois. O `id` é sorteado e é também o
-- nome do canal em que os dois aparelhos conversam; ninguém além deles o recebe.
create table public.mc2_live (
  id uuid primary key,
  from_id uuid not null references public.profiles (user_id) on delete cascade,
  to_id uuid not null references public.profiles (user_id) on delete cascade,
  mode text not null check (mode in ('equipe', 'cristais', 'cadeia')),
  teams jsonb, -- vazio: convite sem resposta; com as duas equipes: o amigo aceitou
  rounds integer not null default 0, -- lutas (revanches) que já entraram no placar
  says_round integer not null default 0,
  from_says uuid,
  to_says uuid,
  created_at timestamptz not null default now(),
  check (from_id <> to_id)
);
create index mc2_live_from_idx on public.mc2_live (from_id);
create index mc2_live_to_idx on public.mc2_live (to_id);
create index mc2_live_created_idx on public.mc2_live (created_at);
alter table public.mc2_live enable row level security;
revoke all on public.mc2_live from anon, authenticated;
grant all on public.mc2_live to service_role;

-- Cada um diz quem venceu. Só entra no placar quando os dois dizem o mesmo, e uma vez por luta.
create function public.mc2_live_end(p_id uuid, p_user uuid, p_round integer, p_winner uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v public.mc2_live;
begin
  select * into v from public.mc2_live where id = p_id for update;
  if not found or v.teams is null or p_user not in (v.from_id, v.to_id) or p_winner not in (v.from_id, v.to_id)
     or p_round <= v.rounds or p_round > 50 then
    return false;
  end if;
  if p_round <> v.says_round then
    v.says_round := p_round; v.from_says := null; v.to_says := null;
  end if;
  if p_user = v.from_id then v.from_says := p_winner; else v.to_says := p_winner; end if;
  if v.from_says = v.to_says then
    perform public.mc2_add_duel(p_winner, case when p_winner = v.from_id then v.to_id else v.from_id end);
    v.rounds := p_round;
  end if;
  update public.mc2_live set rounds = v.rounds, says_round = v.says_round, from_says = v.from_says, to_says = v.to_says where id = p_id;
  return v.rounds = p_round;
end $$;
revoke execute on function public.mc2_live_end(uuid, uuid, integer, uuid) from public, anon, authenticated;
grant execute on function public.mc2_live_end(uuid, uuid, integer, uuid) to service_role;
