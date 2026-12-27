# MonCards

Jogo de foco com monstros. Cada minuto de foco vira energia para avançar por um mapa de lutas, baús e ovos, com amigos, duelos, missões e conquistas.

- **Endereço:** <https://isaac-py64.github.io/MonCards/>
- **Contas:** cadastro e login com e-mail e senha (com confirmação por e-mail). O progresso fica na nuvem e vale em qualquer aparelho.
- **Hospedagem:** GitHub Pages para o site e Supabase (região Frankfurt) para as contas, o banco e as regras do jogo. As duas são gratuitas.

Para colocar o site no ar ou mudar a configuração, siga o **[SETUP.md](SETUP.md)**.

## O que o site faz

- **Foco:** cronômetro que dá energia, ouro, Brilhos e XP para os monstros. A sequência conta os dias com pelo menos 20 minutos.
- **Mapa:** paradas com lutas, baús, ovos, um torneio e chefes. A vida dos monstros continua de uma luta para a outra e volta com descanso, itens ou um dia novo.
- **Objetivos:** missões do dia, da semana e do mês, prêmios da sequência e 30 conquistas.
- **Amigos:** convite por link ou nome de usuário, torcida, conversa e duelos.
- **Loja:** ovos, itens, Protetor de Sequência e capas do perfil.

O jogo fica em `MonCards2/`. A pasta `MonCards/` tem o acesso (entrar e criar conta), as artes, os estilos e as telas da versão anterior, com flashcards, que não abrem mais desde dezembro de 2026.

As regras rodam no servidor (Edge Function do Supabase). O navegador só pede ações, e as moedas, os prêmios e os resultados das batalhas são calculados e gravados pelo servidor.

## Estrutura

```text
MonCards2/                 o jogo (rules/ = regras, data/ = mapa e catálogo, js/, css/, art/)
MonCards/                  acesso, artes e versão anterior (index.html, js/, shared/, data/, Assets/, sw.js)
shared/                    regras do jogo, fonte canônica (copiadas por `npm run sync`)
data/                      catálogos, fonte canônica
supabase/migrations/       banco de dados (tabelas, RLS, funções)
supabase/functions/moncards2/  Edge Function do jogo
supabase/functions/game/   Edge Function da conta, dos amigos e da versão anterior
tests/                     testes (regras, servidor, banco no PGlite, site)
scripts/sync-shared.mjs    copia shared/ e data/ para o site e para a função
SETUP.md                   como hospedar
CLAUDE.md                  guia técnico para manutenção
```

## Desenvolvimento

```sh
npm ci          # instala o PGlite, usado no teste do banco
npm test        # todos os testes em Node
npm run sync    # depois de editar shared/ ou data/
```

Para abrir no computador, rode `start-local.bat` (Windows) ou `./start-local.sh` e acesse `http://localhost:8000/MonCards/index.html`. Sem o Supabase configurado, o site entra no **modo local**: o mesmo servidor do jogo roda no navegador e guarda os dados no `localStorage`. Assim dá para testar contas e batalhas sem internet.

Todo push na `main` roda os testes, aplica o banco e a função no Supabase e publica o site (`.github/workflows/pages.yml`).
