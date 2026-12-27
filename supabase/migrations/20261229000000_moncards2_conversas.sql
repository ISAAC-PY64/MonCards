-- Conversas entre amigos do MonCards2. O navegador não lê nem escreve aqui: tudo passa pela Edge Function "moncards2",
-- que só entrega uma conversa aos dois participantes, enquanto forem amigos.

create table public.mc2_messages (
  id bigint generated always as identity primary key,
  from_id uuid not null references public.profiles (user_id) on delete cascade,
  to_id uuid not null references public.profiles (user_id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  -- Número do pedido: repetir o envio, quando a resposta se perde, não manda a mensagem duas vezes.
  request_id uuid,
  unique (from_id, request_id),
  check (from_id <> to_id)
);
create index mc2_messages_pair_idx on public.mc2_messages (least(from_id, to_id), greatest(from_id, to_id), id desc);
create index mc2_messages_from_idx on public.mc2_messages (from_id, created_at desc);
create index mc2_messages_unread_idx on public.mc2_messages (to_id) where read_at is null;

-- Denúncia: guarda uma cópia das últimas mensagens, para o responsável pelo site analisar no painel do Supabase.
create table public.mc2_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null references public.profiles (user_id) on delete cascade,
  reported_id uuid not null references public.profiles (user_id) on delete cascade,
  messages jsonb not null,
  created_at timestamptz not null default now()
);
create index mc2_reports_reporter_idx on public.mc2_reports (reporter_id, created_at desc);
create index mc2_reports_reported_idx on public.mc2_reports (reported_id);

alter table public.mc2_messages enable row level security;
alter table public.mc2_reports enable row level security;
revoke all on public.mc2_messages, public.mc2_reports from anon, authenticated;
grant all on public.mc2_messages, public.mc2_reports to service_role;

-- Mensagens somem depois de 90 dias, e denúncias, depois de 1 ano. O pg_cron já é usado pelas notificações.
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('moncards2-conversas', '20 3 * * *', $job$
      delete from public.mc2_messages where created_at < now() - interval '90 days';
      delete from public.mc2_reports where created_at < now() - interval '1 year';
    $job$);
  else
    raise notice 'pg_cron indisponível: as mensagens antigas não são apagadas sozinhas.';
  end if;
end
$do$;
