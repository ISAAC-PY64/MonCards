-- Quem está com o jogo aberto e à vista agora. Uma linha por pessoa, com o último sinal; quem sai do jogo tem a linha apagada.
-- O navegador não lê nem escreve aqui: a Edge Function "moncards2" só conta a amigos, e só se a pessoa está online ou não.
create table public.mc2_presence (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  -- A página que mandou o último sinal: fechar uma aba não apaga o sinal de outra.
  tab uuid not null,
  seen_at timestamptz not null
);
alter table public.mc2_presence enable row level security;
revoke all on public.mc2_presence from anon, authenticated;
grant all on public.mc2_presence to service_role;
