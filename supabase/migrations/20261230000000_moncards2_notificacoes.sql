-- Notificações do MonCards2, com os mesmos aparelhos (push_subscriptions), chaves e limites (claim_push) do MonCards.

-- Só o necessário para decidir os avisos. otherApp: o MonCards foi usado por último.
create function public.mc2_push_players(p_user_id uuid default null, p_after uuid default null, p_limit integer default 200)
returns table (user_id uuid, player jsonb, subscriptions jsonb)
language sql stable security definer set search_path = '' as $$
  select m.user_id,
         jsonb_build_object(
           'timeZone', m.state -> 'timeZone', 'settings', m.state -> 'settings', 'streak', m.state -> 'streak', 'day', m.state -> 'day',
           'started', coalesce((m.state ->> 'demoDone')::boolean, false), 'focus', m.state -> 'focus',
           'otherApp', exists (select 1 from public.game_state g where g.user_id = m.user_id and g.updated_at > m.updated_at)),
         (select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
            from public.push_subscriptions s where s.user_id = m.user_id)
    from public.mc2_state m
   where exists (select 1 from public.push_subscriptions s where s.user_id = m.user_id)
     and (p_user_id is null or m.user_id = p_user_id)
     and (p_after is null or m.user_id > p_after)
   order by m.user_id
   limit least(greatest(p_limit, 1), 500)
$$;
revoke execute on function public.mc2_push_players(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.mc2_push_players(uuid, uuid, integer) to service_role;

-- MonCards: igual à versão anterior, mais "otherApp", para quem usou o MonCards2 por último não receber dois lembretes de estudo.
create or replace function public.push_players(p_user_id uuid default null, p_after uuid default null, p_limit integer default 200)
returns table (user_id uuid, player jsonb, subscriptions jsonb)
language sql stable security definer set search_path = '' as $$
  select g.user_id,
         jsonb_build_object(
           'timeZone', g.state -> 'timeZone',
           'settings', g.state -> 'settings',
           'streak', jsonb_build_object('count', g.state -> 'streak' -> 'count', 'lastDate', g.state -> 'streak' -> 'lastDate'),
           'daily', jsonb_build_object('date', g.state -> 'daily' -> 'date', 'generalMinutes', g.state -> 'daily' -> 'generalMinutes', 'languageXp', g.state -> 'daily' -> 'languageXp'),
           'studying', coalesce(jsonb_typeof(g.state -> 'activeStudySession') = 'object', false),
           'otherApp', exists (select 1 from public.mc2_state m where m.user_id = g.user_id and m.updated_at > g.updated_at),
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

-- Algum foco acabou nos últimos 3 minutos, em uma conta com aparelho inscrito?
create function public.mc2_focus_ended()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.mc2_state m
     where jsonb_typeof(m.state -> 'focus') = 'object'
       and exists (select 1 from public.push_subscriptions s where s.user_id = m.user_id)
       and (m.state -> 'focus' ->> 'startedAt')::numeric + (m.state -> 'focus' ->> 'minutes')::numeric * 60000
           between extract(epoch from now()) * 1000 - 180000 and extract(epoch from now()) * 1000 - 5000)
$$;
revoke execute on function public.mc2_focus_ended() from public, anon, authenticated;
grant execute on function public.mc2_focus_ended() to service_role;

-- O banco olha a cada minuto, mas só chama a função quando um foco acabou ou a cada 15 minutos (lembretes).
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.schedule('moncards2-notificacoes', '* * * * *', $job$
      select net.http_post(
        url := replace(c.value ->> 'url', '/functions/v1/game', '/functions/v1/moncards2'),
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-moncards-cron', c.value ->> 'cronSecret'),
        body := '{"action":"cron"}'::jsonb,
        timeout_milliseconds := 30000)
        from public.server_config c
       where c.key = 'push' and exists (select 1 from public.push_subscriptions)
         and (extract(minute from now())::integer % 15 = 5 or public.mc2_focus_ended())
    $job$);
  else
    raise notice 'pg_cron ou pg_net indisponível: lembretes do MonCards2 desativados.';
  end if;
end
$do$;
