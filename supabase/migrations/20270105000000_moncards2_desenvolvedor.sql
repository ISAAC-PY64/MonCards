-- Conta de desenvolvedor: as ferramentas de teste da Conta também no site publicado, só para o dono (pedido dele, 30/12/2026).
-- O e-mail não fica escrito aqui, porque o código é público: compara-se a impressão (SHA-256) dele. Só vale com o e-mail confirmado.
create function public.mc2_is_dev(p_user uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (
    select 1 from auth.users u
     where u.id = p_user and u.email_confirmed_at is not null
       and encode(sha256(convert_to(lower(u.email), 'UTF8')), 'hex') = '930f29ed60ae6d26be8fdea3e22fb6847199f852b5368353e116aa891b0c941e'
  );
end $$;
revoke execute on function public.mc2_is_dev(uuid) from public, anon, authenticated;
grant execute on function public.mc2_is_dev(uuid) to service_role;
