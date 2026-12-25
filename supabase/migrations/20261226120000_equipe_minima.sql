-- O mínimo de monstros ativos do adversário da ranqueada passa a vir do servidor
-- (economy.battle.minTeam). Sem o parâmetro, vale 3, como antes.
drop function public.ranked_opponents(uuid, integer, integer);
create function public.ranked_opponents(p_user_id uuid, p_trophies integer, p_limit integer, p_min_team integer default 3)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select g.user_id
    from public.game_state g
    left join public.ranking r on r.user_id = g.user_id
   where g.user_id <> p_user_id
     and g.updated_at > now() - interval '60 days'
     and jsonb_array_length(jsonb_path_query_array(g.state, '$.monsters[*] ? (@.active == true)')) between p_min_team and 3
   order by abs(coalesce(r.trophies, 0) - p_trophies), random()
   limit least(greatest(p_limit, 1), 50)
$$;
revoke execute on function public.ranked_opponents(uuid, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.ranked_opponents(uuid, integer, integer, integer) to service_role;
