-- A conta de desenvolvedor passa a ser uma só, presa ao id da conta @isaac (pedido do dono, 31/12/2026), e não mais ao e-mail.
-- O id não muda nem passa para outra pessoa: se a conta for excluída e alguém pegar o mesmo nome, ninguém ganha o acesso.
create table public.mc2_dev (
  only_one boolean primary key default true check (only_one),
  user_id uuid not null references auth.users (id) on delete cascade
);
alter table public.mc2_dev enable row level security;
revoke all on public.mc2_dev from public, anon, authenticated;
grant select on public.mc2_dev to service_role;
insert into public.mc2_dev (user_id) select user_id from public.profiles where username = 'isaac';

create or replace function public.mc2_is_dev(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.mc2_dev where user_id = p_user);
$$;
revoke execute on function public.mc2_is_dev(uuid) from public, anon, authenticated;
grant execute on function public.mc2_is_dev(uuid) to service_role;
