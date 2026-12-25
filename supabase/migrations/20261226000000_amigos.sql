-- Amizades entre jogadores. O navegador só lê, pela função my_friends(); tudo o que muda passa pela
-- Edge Function "game" (ações friend.*).

-- Uma linha por par. 'declined' fica guardada para o mesmo jogador não convidar de novo quem recusou.
create table public.friendships (
  requester_id uuid not null references public.profiles (user_id) on delete cascade,
  addressee_id uuid not null references public.profiles (user_id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
create unique index friendships_pair_idx on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee_idx on public.friendships (addressee_id, status);

alter table public.friendships enable row level security;
revoke all on public.friendships from anon, authenticated;
grant all on public.friendships to service_role;

-- Amigos e convites de quem chama. De um convite, só o nome; de um amigo, também a sequência, o ranking e
-- o placar entre os dois. Os monstros nunca saem daqui: a equipe só é revelada na batalha.
create function public.my_friends()
returns table (
  user_id uuid, username text, display_name text, status text, incoming boolean, since timestamptz,
  ranking jsonb, streak jsonb, wins integer, losses integer
)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.username, p.display_name, f.status, f.addressee_id = (select auth.uid()),
         coalesce(f.answered_at, f.created_at),
         case when f.status = 'accepted' then
           (select jsonb_build_object('season', r.season, 'trophies', r.trophies, 'best', r.best_trophies, 'wins', r.wins)
              from public.ranking r where r.user_id = p.user_id) end,
         case when f.status = 'accepted' then
           jsonb_build_object('count', g.state -> 'streak' -> 'count', 'lastDate', g.state -> 'streak' -> 'lastDate') end,
         case when f.status = 'accepted' then (select count(*)::integer from public.challenges c
           where c.status = 'completed' and c.winner_id = (select auth.uid())
             and ((c.challenger_id = (select auth.uid()) and c.opponent_id = p.user_id) or (c.opponent_id = (select auth.uid()) and c.challenger_id = p.user_id))) end,
         case when f.status = 'accepted' then (select count(*)::integer from public.challenges c
           where c.status = 'completed' and c.winner_id = p.user_id
             and ((c.challenger_id = (select auth.uid()) and c.opponent_id = p.user_id) or (c.opponent_id = (select auth.uid()) and c.challenger_id = p.user_id))) end
    from public.friendships f
    join public.profiles p on p.user_id = case when f.requester_id = (select auth.uid()) then f.addressee_id else f.requester_id end
    left join public.game_state g on g.user_id = p.user_id
   where (select auth.uid()) in (f.requester_id, f.addressee_id) and f.status <> 'declined'
   order by p.display_name
$$;

revoke execute on function public.my_friends() from public, anon;
grant execute on function public.my_friends() to authenticated;
