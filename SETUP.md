# Como colocar o MonCards online

Este guia leva o site do zero até o ar, com cadastro, login (e-mail/senha e Google), progresso na nuvem e batalhas à distância.

- **Site:** GitHub Pages, em `https://isaac-py64.github.io/MonCards/` (a raiz redireciona para `/MonCards/MonCards/`).
- **Contas, banco e regras do jogo:** Supabase, plano gratuito, região **Frankfurt (Central EU)**, a mais próxima da Itália.

Tempo estimado: 40 a 60 minutos. Você não precisa instalar nada no computador: o GitHub Actions aplica o banco e a função no Supabase a cada push na `main`.

> **Importante:** faça o merge da branch `feature/site-online` na `main` só **depois** dos passos 1 a 4. Sem eles, o site publicado mostra "O MonCards online está sendo configurado".

---

## 1. Criar o projeto no Supabase

1. Crie uma conta em <https://supabase.com> e clique em **New project**.
2. Preencha:
   - **Name:** `moncards` (ou outro nome).
   - **Database password:** clique em *Generate* e **guarde essa senha** num gerenciador de senhas. Ela vai para o GitHub no passo 3.
   - **Region:** **Central EU (Frankfurt)**.
3. Espere o projeto terminar de criar (1 a 2 minutos).
4. Anote três informações:
   - **Project ref:** o código que aparece no endereço do painel, `https://supabase.com/dashboard/project/<project-ref>`, e em *Project Settings → General*.
   - **Project URL:** `https://<project-ref>.supabase.co`.
   - **Chave pública:** em *Project Settings → API Keys*, a **Publishable key** (`sb_publishable_...`). Se o painel mostrar só as chaves antigas, use a **anon public**.

> Nunca copie para o site nem para o repositório a **secret key** (`sb_secret_...`), a **service_role** ou a senha do banco. O site só usa a chave pública; a Edge Function recebe a chave de servidor do próprio Supabase. Os testes do projeto e o workflow recusam uma chave secreta no `config.js`.

## 2. Criar um token de acesso do Supabase

1. Abra <https://supabase.com/dashboard/account/tokens>.
2. Clique em **Generate new token**, dê o nome `github-actions` e copie o token (`sbp_...`). Ele só aparece uma vez.

## 3. Configurar o repositório no GitHub

Em `https://github.com/ISAAC-PY64/MonCards` → **Settings → Secrets and variables → Actions**:

**Aba *Secrets*** (botão *New repository secret*):

| Nome | Valor |
| --- | --- |
| `SUPABASE_ACCESS_TOKEN` | o token `sbp_...` do passo 2 |
| `SUPABASE_DB_PASSWORD` | a senha do banco do passo 1 |

**Aba *Variables*** (botão *New repository variable*):

| Nome | Valor |
| --- | --- |
| `SUPABASE_PROJECT_REF` | o project ref |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | a chave pública (`sb_publishable_...` ou a anon) |
| `SITE_ORIGIN` | `https://isaac-py64.github.io` |

Confira também em **Settings → Pages** que **Source** está em **GitHub Actions** (já deve estar).

`SITE_ORIGIN` faz a Edge Function aceitar pedidos só do seu site. Para testar a versão online a partir do computador, você pode usar `https://isaac-py64.github.io,http://localhost:8000`.

## 4. Configurar o login no Supabase

### 4.1 Endereços do site

Em *Authentication → URL Configuration*:

- **Site URL:** `https://isaac-py64.github.io/MonCards/MonCards/`
- **Redirect URLs** (*Add URL*):
  - `https://isaac-py64.github.io/MonCards/MonCards/**`
  - `http://localhost:8000/MonCards/**` (opcional, para testes locais com o Supabase de verdade)

Esses endereços são usados na confirmação de cadastro, na troca de senha e no retorno do login com Google.

### 4.2 E-mail e senha

Em *Authentication → Sign In / Providers → Email*:

- Deixe **Enable Email provider** e **Confirm email** ligados.
- Em *Authentication → Policies* (ou *Passwords*, conforme a versão do painel), use pelo menos 8 caracteres de senha. O site já pede 8.

**Envio de e-mails (recomendado):** o servidor de e-mail embutido do Supabase serve só para testes, com limite de poucos e-mails por hora. Para jogadores de verdade, configure um SMTP próprio em *Authentication → Emails → SMTP Settings*. Uma opção gratuita é o [Resend](https://resend.com) (3000 e-mails por mês):

1. Crie a conta no Resend, adicione e verifique um domínio seu e gere uma API key.
2. No Supabase, ligue *Enable Custom SMTP* e preencha: host `smtp.resend.com`, porta `465`, usuário `resend`, senha = a API key do Resend, e o remetente com o domínio verificado.

Em *Authentication → Emails → Templates* você pode traduzir os textos dos e-mails para o português.

### 4.3 Login com Google

1. Abra o [Google Cloud Console](https://console.cloud.google.com/) e crie um projeto (por exemplo, `MonCards`).
2. Em **APIs & Services → OAuth consent screen** (ou *Google Auth Platform → Branding*):
   - Tipo de usuário **External**, nome do app `MonCards`, seu e-mail de suporte.
   - Escopos: só os básicos (`email`, `profile`, `openid`).
   - Link da política de privacidade: `https://isaac-py64.github.io/MonCards/MonCards/privacidade.html`.
   - Publique o app (**Publish app**); enquanto ele estiver em teste, só os e-mails cadastrados como testadores conseguem entrar.
3. Em **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Tipo **Web application**.
   - **Authorized JavaScript origins:** `https://isaac-py64.github.io`
   - **Authorized redirect URIs:** `https://<project-ref>.supabase.co/auth/v1/callback`
   - Copie o **Client ID** e o **Client secret**.
4. No Supabase, em *Authentication → Sign In / Providers → Google*: ligue o provedor, cole o Client ID e o Client secret e salve.

## 5. Preencher a política de privacidade

Abra `MonCards/privacidade.html` e troque os dois campos marcados:

- `[NOME DO RESPONSÁVEL]` → seu nome (ou o nome do projeto, se preferir).
- `[E-MAIL DE CONTATO]` → um e-mail para pedidos sobre dados pessoais.

Por estar na Itália, o site segue o GDPR: a página já explica quais dados são guardados, onde (Supabase em Frankfurt, GitHub Pages), por quanto tempo e como excluir a conta. O cadastro exige idade mínima de 14 anos, a idade de consentimento digital na Itália.

## 6. Publicar

1. Faça o merge de `feature/site-online` na `main` (pelo GitHub, abrindo um pull request, ou localmente com `git merge` e `git push`).
2. Acompanhe em **Actions → Testar e publicar**. São três etapas:
   - **test:** testes de regras, servidor, banco, site e da Edge Function.
   - **backend:** aplica `supabase/migrations/` no banco e publica a Edge Function `game`.
   - **deploy:** gera o `MonCards/config.js` com a URL e a chave pública e publica o site.
3. Abra `https://isaac-py64.github.io/MonCards/`, crie uma conta, confirme o e-mail e escolha o nome de jogador.

Daqui em diante, todo push na `main` refaz as três etapas. Mudanças no banco entram como **novos arquivos** em `supabase/migrations/`; nunca edite uma migração que já foi aplicada.

### Alternativa: publicar o backend pelo computador

Se preferir não usar o GitHub Actions para o backend, instale o [Node.js](https://nodejs.org) e rode na pasta do projeto:

```sh
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push
npx supabase secrets set ALLOWED_ORIGINS=https://isaac-py64.github.io
npx supabase functions deploy game --use-api
```

## 7. Testar no computador sem Supabase

Rode `start-local.bat` (Windows) ou `./start-local.sh` e abra `http://localhost:8000/MonCards/index.html`.

Em `localhost`, com o `config.js` vazio, o site entra no **modo local**: o mesmo servidor do jogo roda dentro do navegador e guarda tudo no `localStorage`. Um selo "Modo local" aparece no canto da tela. Dá para criar várias contas (de preferência em abas anônimas diferentes) e testar desafios entre elas. Para forçar esse modo mesmo com o `config.js` preenchido, acrescente `?backend=local` ao endereço.

## Coisas para saber

- **Projetos gratuitos do Supabase pausam** depois de cerca de uma semana sem nenhum acesso. Você recebe um e-mail antes; para reativar, abra o projeto no painel e clique em *Restore*. Com jogadores entrando todo dia, isso não acontece.
- **Limites do plano gratuito:** 500 MB de banco, 50 000 usuários ativos por mês e 500 000 chamadas de Edge Function por mês. Sobra muito para o MonCards.
- **Backup do banco:** o plano gratuito não guarda backups automáticos acessíveis. De vez em quando, rode `npx supabase db dump --data-only -f backup.sql` (depois do `link`) e guarde o arquivo fora do repositório.
- **Progresso antigo:** o site online começa do zero; o progresso do app antigo (salvo no navegador) não é importado.
- **Apostas e batalhas:** a aposta fica retida quando o desafio é enviado. O servidor sorteia a batalha quando o adversário aceita, paga o dobro ao vencedor e devolve as apostas em empate, recusa, cancelamento ou depois de 7 dias sem resposta.
- **Excluir conta:** em *Conta → Excluir conta*. Os desafios pendentes são cancelados com devolução das apostas, e os dados do jogador são apagados.
