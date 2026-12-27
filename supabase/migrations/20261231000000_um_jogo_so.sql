-- O jogo passa a ser um só (o de MonCards2/, agora chamado MonCards). Nada das contas antigas é apagado.

-- Lembretes do MonCards antigo: param. Os do jogo novo (moncards2-notificacoes) continuam.
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'moncards-notificacoes';
  end if;
end
$do$;

-- Desafios que ainda esperavam resposta: a aposta retida volta para quem desafiou.
with closed as (
  update public.challenges set status = 'cancelled', resolved_at = now() where status = 'pending' returning challenger_id, bet
), refund as (
  select challenger_id, sum(bet) as coins from closed where challenger_id is not null group by challenger_id
)
update public.game_state g
   set state = jsonb_set(g.state, '{profile,coins}', to_jsonb((g.state -> 'profile' ->> 'coins')::numeric + refund.coins)), version = g.version + 1
  from refund
 where g.user_id = refund.challenger_id and refund.coins > 0 and jsonb_typeof(g.state -> 'profile' -> 'coins') = 'number';

-- Igual à versão anterior, sem "otherApp" (não há mais outro jogo) e com os Protetores de Sequência (todos começam com 1).
create or replace function public.mc2_push_players(p_user_id uuid default null, p_after uuid default null, p_limit integer default 200)
returns table (user_id uuid, player jsonb, subscriptions jsonb)
language sql stable security definer set search_path = '' as $$
  select m.user_id,
         jsonb_build_object(
           'timeZone', m.state -> 'timeZone', 'settings', m.state -> 'settings', 'streak', m.state -> 'streak', 'day', m.state -> 'day',
           'started', coalesce((m.state ->> 'demoDone')::boolean, false), 'focus', m.state -> 'focus',
           'freezes', coalesce(m.state -> 'freezes', '1'::jsonb)),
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
