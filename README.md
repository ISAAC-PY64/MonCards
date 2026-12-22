# MonCards

Site de estudo com jogo de monstros. O jogador estuda com flashcards e cronômetro, ganha XP e moedas, cria uma coleção de monstros e cartas e desafia outros jogadores em batalhas automáticas 3×3.

- **Endereço:** <https://isaac-py64.github.io/MonCards/>
- **Contas:** cadastro e login com e-mail e senha (com confirmação por e-mail). O progresso fica na nuvem e vale em qualquer aparelho.
- **Hospedagem:** GitHub Pages para o site e Supabase (região Frankfurt) para as contas, o banco e as regras do jogo. As duas são gratuitas.

Para colocar o site no ar ou mudar a configuração, siga o **[SETUP.md](SETUP.md)**.

## O que o site faz

- **Estudo:**
  - Baralhos e flashcards com revisão espaçada (SM-2: novamente, difícil, bom, fácil).
  - Cronômetro de estudo geral: 10 XP e 5 moedas a cada 10 minutos completos, até 120 minutos por dia.
  - Baralhos da categoria "Idioma": 1 XP e 2 moedas por palavra, até 30 palavras por dia.
- **Sequência:** conta os dias com pelo menos 20 minutos de estudo. Tem recompensas em 3, 5, 7, 10, 14, 21, 30, 45, 60, 90 e 100 dias e, depois disso, a cada 30 dias.
- **Monstros:**
  - 12 espécies, ovos e até 3 monstros ativos dividindo o XP.
  - Nível máximo 50.
  - Slots de cartas nos níveis 5, 15 e 30.
- **Cartas:** baús de 100, 250 e 500 moedas, com proteção contra azar. Três cartas iguais se fundem numa carta de raridade maior.
- **Batalha:**
  - Desafie outro jogador pelo nome de usuário, com ou sem aposta.
  - Quando ele aceita, o servidor sorteia a batalha e os dois assistem ao replay.
  - Arena normal (níveis reais) ou equilibrada (todos no nível 25).
- **Conta:** trocar o nome de exibição e a senha, sair e excluir a conta.

As regras rodam no servidor (Edge Function do Supabase). O navegador só pede ações, e as moedas, os prêmios e os resultados das batalhas são calculados e gravados pelo servidor.

## Estrutura

```text
MonCards/                  site (index.html, js/, shared/, data/, Assets/, sw.js)
shared/                    regras do jogo, fonte canônica (copiadas por `npm run sync`)
data/                      catálogos, fonte canônica
supabase/migrations/       banco de dados (tabelas, RLS, funções)
supabase/functions/game/   Edge Function: única que altera a economia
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
