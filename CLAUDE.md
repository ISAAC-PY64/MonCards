# MonCards

Site de estudo com jogo de monstros: flashcards (SM-2), cronômetro de estudo, XP, moedas, sequência, monstros, cartas de efeito, baús, ovos e batalhas 3×3 entre jogadores. Tem cadastro e login com e-mail e senha (sem login social nesta versão), e o progresso fica na nuvem.

- **Front-end:** HTML/CSS/JS puro, sem build e sem dependências de execução, publicado no GitHub Pages (`https://isaac-py64.github.io/MonCards/`, e a raiz redireciona para `MonCards/index.html`). O público principal usa iPad e iPhone.
- **Back-end:** Supabase, na região Frankfurt. Usa Auth, Postgres com RLS e a Edge Function `game`.
- O antigo **MonCards Battle** foi integrado ao site, na seção "Batalha", e não existe mais como app separado. O código das versões offline anteriores continua no histórico do git (commit `cafc8b9`).

O código, os logs e as mensagens são escritos em **português (pt-BR)**, e o site também aparece em **inglês** (`js/i18n.js`): cada texto que entra na página é trocado pela tradução de `js/i18n-en.js` por um `MutationObserver`, antes de a tela ser desenhada. **Todo texto novo, inclusive as mensagens do servidor, as missões e o catálogo, precisa de uma entrada em `js/i18n-en.js`**; `tests/i18n.test.js` acusa os que faltarem (o que não é texto de tela vai para `tests/fixtures/i18n-ignored.json`). Texto do jogador (baralhos, cartões, nomes) fica em `translate="no"` ou num trecho `{raw}` da chave. Não use texto traduzido em lógica, e dê `value` explícito a todo `<option>`. Sem escolha, vale o idioma do aparelho (quem já usava o site continua em português); a escolha fica em `localStorage` (`moncards-lang`) e em `state.settings.language`, pela ação `settings.language`, para as notificações (`TEXTS` em `shared/notifications.js`). `privacidade-en.html` é a tradução da política: mude as duas juntas. O passo a passo da hospedagem está em `SETUP.md`.

## Comandos

- Testes: `npm test`, que roda `node --test` em `tests/*.test.js` e `MonCards/test/*.test.js`. Antes, rode `npm ci`, porque o teste do banco usa o PGlite. No Windows, `node --test tests/` com só o nome da pasta falha; use o script ou globs.
- Edge Function: em `supabase/functions/game`, rode `deno check index.ts`. Em `supabase/functions/tests`, rode `deno test modules_test.ts`. Sem o Deno instalado, use `npx deno@latest ...`.
- Sincronizar as cópias de `shared/` e `data/`: `npm run sync`.
- Servidor local: `start-local.bat` / `start-local.ps1` / `./start-local.sh` abre `http://localhost:8000/MonCards/index.html`. Não funciona por `file://`.
- Deploy: todo push na `main` dispara `.github/workflows/pages.yml`, que faz os testes, depois o backend (migrações e Edge Function) e por fim o site. **Push na `main` vai direto para os usuários e para o banco de produção.**
  - O Supabase CLI está fixado na 3.7.0 (as opções mudam entre versões principais). As migrações vão por `.github/scripts/db-push.mjs`, que usa o pooler IPv4 (`aws-1-eu-central-1`), porque os runners não têm IPv6 e o token não tem permissão para ler a configuração do pooler.
  - O token também não tem permissão de secrets: a origem permitida da função é gravada em `supabase/functions/game/origins.ts` no deploy, a partir de `vars.SITE_ORIGIN`.
  - A migração `20261222000000_moncards_online.sql` **já foi aplicada em produção** (22/12/2026). Mudanças no banco vão em arquivos novos.

## Arquitetura: o servidor decide a economia

- **Toda mudança de moedas, XP, monstros, cartas, baús, sequência e desafios passa pela Edge Function `game`.** O navegador nunca escreve nessas tabelas: o RLS só deixa ler, e o `revoke` tira a permissão de escrita.
- O navegador escreve direto só em `decks` e `flashcards`, por RLS e só nos do próprio jogador. A revisão do SM-2 que dá recompensa (`flashcard.review`) também passa pelo servidor.
- As regras são módulos UMD puros em `shared/`, e os mesmos arquivos rodam no navegador, no Node (testes) e no Deno (Edge Function):
  - `economy.js` (`MonCardsEconomy`): **todos os números da economia**.
  - `ranking.js` (`MonCardsRanking`): troféus, ligas e temporadas. `notifications.js` (`MonCardsNotifications`): quais avisos saem, quando e com que texto. `web-push.js` (`MonCardsWebPush`, só no servidor): criptografia RFC 8291 e VAPID com WebCrypto, sem dependências.
  - `game-actions.js` (`MonCardsGame`): reducers puros por jogador, como `applyAction(state, action, payload, ctx)`, `createInitialState`, SM-2 e `teamFromState`.
  - `game-server.js` (`MonCardsServer.handleAction`): autorização, desafios entre jogadores, nova tentativa em caso de conflito de versão e erros (`ServerError` com `code`).
  - `memory-store.js`: store em memória com a mesma interface do Supabase, usado nos testes e no modo local.
  - `engine.js` (combate e estágios de evolução), `progression.js` (XP), `discovery.js` (ovos), `identity.js` (IDs e modificadores individuais), `study-rewards.js` e `missions.js` (`MonCardsMissions`: missões do Início, lidas de `data/missions.json`, e linha do tempo da sequência). A recompensa das missões, em Brilhos, sai pela ação `missions.claim`, uma vez por missão (`state.missionsClaimed`) e até 7 dias depois do fim dela.
- Campos de estado acrescentados depois do lançamento: `dayLog` (minutos, flashcards e palavras de cada dia, últimos 62 dias, gravado por `logDay` em `study.finish` e `flashcard.review`; é a base das missões) e `timeZoneChangedAt`. A ação `settings.timeZone` (chamada pelo site ao entrar) troca o fuso no máximo a cada 3 dias. Uma viagem não zera o dia nem a sequência: `resetDaily` só começa dia novo quando a data é maior, e a sequência vale enquanto `lastDate >= ontem` (`streakAlive`). `study.start` aceita `minutes` opcional (1 a 240), a duração escolhida (no site, num seletor circular de arrastar, de 10 a 120 minutos, de 5 em 5: `STUDY_DIAL` no `app.js`), gravada em `activeStudySession.targetMinutes`: o `study.finish` nunca pontua mais que ela, mesmo se o jogador fechar o site e voltar horas depois. Sessões antigas, sem duração, seguem como antes, e o `study.finish` aceita `minutes` opcional, que só pode diminuir o tempo (cronômetro esquecido ligado). A equipe ativa não pode repetir espécie (`monster.setActive`, `teamFromState`, abertura de ovo).
- A interface de store (`getPlayer`, `getProfileByUsername`, `getChallenge`, `listChallenges`, `getFlashcard`, `createPlayer`, `commit`, `rankedOpponents`, `listFriendships`, `addFriendship`, `answerFriendship`, `deleteFriendship`, `pushPublicKey`, `savePushSubscription`, `deletePushSubscription`, `deleteUser`) é implementada em `shared/memory-store.js` e em `supabase/functions/game/index.ts`. Ao mudar a interface, mude as duas.
- `commit` grava tudo numa transação, pela RPC `public.commit_game`, com bloqueio otimista: cada `game_state` tem `version`, e um commit com versão velha falha com `conflict`. O `handleAction` tenta de novo até 3 vezes.
- A aleatoriedade (baús, ovos, semente da batalha) vem do servidor (`crypto`). O cliente nunca manda resultados, só intenções (`{action, payload}`).
- As datas seguem o fuso do jogador (`state.profile.timeZone`, `Intl`). O "ontem" é calculado pela data do calendário, não subtraindo 24 horas.

### Cópias geradas (não edite as cópias)

`shared/` e `data/` na raiz são a **fonte canônica**. `scripts/sync-shared.mjs` copia esses arquivos para:

- `MonCards/shared/` e `MonCards/data/`, usados pelo site.
- `supabase/functions/_shared/moncards/` (e o subdiretório `data/`), usados pela Edge Function. Essa cópia não leva o `memory-store.js`.
- `supabase/functions/tests/memory-store.js`.

Depois de editar a raiz, rode `npm run sync`. `tests/catalog-sync.test.js` falha se alguma cópia divergir. Os testes em `tests/` importam as versões da raiz.

### Banco (`supabase/migrations/`)

- Tabelas: `profiles` (username único `^[a-z0-9_]{3,20}$`), `game_state` (estado inteiro em `jsonb` + `version`), `decks`, `flashcards`, `activity` (as 1000 mais recentes de cada jogador) e `challenges`.
- `create_player` e `commit_game` são `security definer` e só o `service_role` pode executá-las.
- Limites por trigger: 200 baralhos e 5000 cartões por jogador.
- **Nunca edite uma migração já aplicada.** Crie um arquivo novo com timestamp maior. `tests/database.test.js` aplica todas as migrações no PGlite e testa RLS, permissões e as RPCs.
- O estado do jogador tem schema `moncards-online-1`. Todo campo novo precisa de um valor padrão tanto em `createInitialState` quanto na leitura de estados antigos, para que as contas existentes continuem abrindo.
- **Nunca remova nem renomeie o id de uma espécie, ovo ou carta sem deixar o id antigo em `formerIds`** de quem o substituiu (ex.: `Templário` → `Costantheon`). `MonCardsGame.upgradeState` converte os ids antigos na leitura: no servidor (`withStateUpgrade` no `handleAction`) e no site (`upgradedState` no `app.js`). Todo id que já existiu fica em `tests/fixtures/catalog-ids.json` (não apague linhas; acrescente os novos), e `tests/resilience.test.js` falha se algum ficar sem destino.

### Desafios (batalha assíncrona)

- Ao desafiar, a aposta do desafiante fica retida. Quando o adversário aceita, o servidor roda `MonCardsEngine.simulateBattle` com uma semente própria e grava o resultado, que o site reproduz como replay.
- O vencedor recebe 2 × aposta. Empate, recusa, cancelamento e expiração (7 dias) devolvem as apostas. Medalhas: +10 para o vencedor e +3 para cada um dos outros.
- Um jogador tem no máximo 5 desafios enviados pendentes. Os enviados que expiraram são encerrados e devolvidos quando o jogador cria um desafio novo, ou quando alguém tenta responder a eles.
- Excluir a conta (`account.delete`, com `confirm: 'EXCLUIR'`) encerra os desafios pendentes, devolve as apostas e apaga o usuário do Auth.

### Batalha ranqueada (`ranked.battle`)

- O servidor sorteia o adversário entre os 3 com troféus mais próximos (evitando repetir o último) e luta na hora contra a equipe ativa dele, sem aceite nem aposta. **Só o estado de quem jogou muda.** O replay volta na resposta e não é gravado no banco.
- **Personagens do jogo** (`data/characters.json`: Toby, Lina, Bento e Faísca; artes em `Assets/Characters/`, a cena inteira e `-rosto`): entram no mesmo sorteio quando estão a até `economy.ranked.characterRange` troféus (os distantes, só se não houver mais ninguém). Não têm conta nem linha em `ranking`; em `lastOpponent` ficam como `character:<id>`, e a resposta traz `opponent.character`. O replay os apresenta antes da luta. Personagem novo: entrada no catálogo, as duas artes e `FILES` do `sw.js`.
- A fonte da verdade é `state.ranked` (null em quem nunca jogou); a tabela `ranking` é uma cópia para as listas, gravada no mesmo `commit_game`. O limite do dia usa `daily.rankedUsed`.
- A temporada é o mês em UTC. A virada é calculada na leitura (`MonCardsRanking.current`), sem tarefa agendada. Os números ficam em `economy.ranked`. Ainda não há prêmios.

### Amigos (`friend.*`)

- Uma linha por par em `friendships` (`pending`, `accepted`, `declined`). Só a Edge Function escreve; o site lê por `public.my_friends()` (`Backend.friends()`), que mostra só o nome nos convites e, dos amigos, a liga, a sequência e o placar entre os dois. **Os monstros de outro jogador nunca aparecem antes da batalha** (decisão do dono), nem na resposta do servidor. O `memory-store.js` imita essa função em `myFriends`.
- Convidar quem já convidou você vira amizade na hora. Quem teve o convite recusado não pode convidar de novo. Limites em `economy.friends`.
- Formas de convidar: nome de usuário, link `?amigo=<username>` (guardado em `moncards-invite` por 7 dias, para sobreviver ao cadastro; quem abre precisa tocar em "Adicionar amigo", e o dono do link ainda aceita), botão nas linhas do ranking e no resultado da batalha (`canInvite`).
- A tela é `js/amigos.js` (o ranking "Amigos" sai da mesma lista). Os avisos usam a preferência `battle`, com até 3 por dia. Sem chat nem presentes.

### Notificações (Web Push)

- `supabase/functions/game/push.ts` envia. As chaves VAPID, a senha do agendador e o endereço da função são criados pela própria função no primeiro jogador que ativa os avisos e ficam em `server_config` (só `service_role` lê). **Nunca apague essa linha:** as inscrições dos aparelhos deixariam de funcionar.
- O `pg_cron` (tarefa `moncards-notificacoes`, criada na migração) chama a função a cada 15 minutos com o cabeçalho `x-moncards-cron`. Os avisos de desafio saem na hora, por `base.notify` no `handleAction`.
- Nada sai das 22 h às 8 h do jogador. `claim_push` garante 1 aviso de cada lembrete e até 5 avisos de batalha por dia. As preferências ficam em `state.settings.notifications`.
- No iPhone e no iPad, só funciona com o site instalado na Tela de Início.

## Site (`MonCards/`)

- `index.html` carrega `vendor/supabase.js` (supabase-js 2, UMD, licença MIT em `vendor/supabase-LICENSE.txt`), `config.js`, os módulos de `shared/`, `monster-card.js`, `js/backend.js`, `js/avisos.js`, `js/sanctuary.js`, `js/ligas.js`, `js/amigos.js`, `js/app.js`, `js/battle-particles.js`, `js/battle-effects.js`, `js/battle-animator.js`, `js/battle.js` e `js/dev-tools.js`.
- `config.js` tem só a URL do projeto e a chave **pública** (anon/publishable). No repositório ela fica vazia, e o workflow a preenche a partir de `vars.SUPABASE_URL` e `vars.SUPABASE_ANON_KEY`. **Nunca** coloque ali `service_role`, `sb_secret_` ou a senha do banco; `tests/site.test.js` e o workflow recusam isso.
- `js/backend.js` (`MonCardsBackend.create`) devolve o backend Supabase ou o **modo local**. O modo local é ativado em localhost quando o `config.js` está vazio, ou com `?backend=local`, e roda `game-server.js` no navegador com localStorage (`moncards-dev-db`, `moncards-dev-session`).
- `js/app.js` (objeto `App`) cuida das telas de acesso (login, cadastro com aceite da política e idade ≥ 14, recuperação e troca de senha, criação de perfil) e das seções Início (no topo, a **cena da equipe**, `teamSceneHtml`: um monstro ativo maior na frente e os outros atrás; um toque troca quem está na frente (`setHomeLead`, sem refazer a tela) e tocar de novo em quem já está na frente abre a carta; depois, `homeActionsHtml`, com os minutos de hoje com a marca da sequência e os botões de estudar, revisar e batalhar; depois, as missões, que levam à seção certa quando tocadas, com a do dia e a mais perto do fim à vista e as outras recolhidas, e os prêmios da sequência; a conta nova vê `firstStepsHtml` no lugar dos números zerados), Estudar, Baralhos (busca, filtro e edição na própria lista), Monstros (com o **santuário**, `js/sanctuary.js`: os ativos passeiam no lugar da antiga lista da equipe, e a posição sai do relógio para o `render()` não reiniciar o passeio; o fundo é `Assets/Backgrounds/santuario.webp`, com os monstros e enfeites sobre o gramado, que ocupa os 44% de baixo da arte), Ranking, Loja (id `cartas`: baús, ovos, enfeites do santuário e as cartas de efeito; `VIEW_ALIASES` leva `baus` e `loja` para `cartas`), Batalha, Histórico e Conta. O `render()` preserva o texto digitado nos formulários (menos senhas) e o foco. `Notices` verifica desafios novos e resultados e mostra avisos com o site aberto; os que chegam com o site fechado ficam em `js/avisos.js`, ativados na Conta. `?secao=<id>` abre uma seção. Com uma sessão de estudo geral aberta, o `render()` mostra só a **tela de foco** (`studyFocusHtml`, classe `study-focus-on` no `<html>`): cabeçalho, menu e rodapé somem, aparecem a contagem regressiva num anel que esvazia, uma frase sobre a sequência do dia e os monstros ativos batendo em bonecos de madeira (CSS simples, sem números nem partículas; a arte só se desloca e gira até 2°, quem balança é o boneco). As outras seções só voltam ao encerrar; ao zerar, a sessão termina sozinha e a aba Estudar mostra o resumo. A tela não é refeita a cada atualização (`focusKey`), para as animações não reiniciarem, os avisos de batalha não aparecem durante a sessão e a tela fica acesa (Wake Lock) quando o navegador permite. Todas as ações passam por `run()`, que trata `busy`, `unauthorized`, `no_profile` e `conflict`.
- `js/dev-tools.js` é a aba **Testes**, que só aparece no modo local (`Backend.devTools` existe só em `createLocalBackend`). Ela dá espécies, nível, moedas e cartas, cria adversários para o ranking, mostra exemplos das notificações e faz uma batalha rápida contra `@rival_teste`, que aceita o desafio na hora pelo `game-server.js` de verdade. Mexe só no store local; nunca crie ações equivalentes na Edge Function. `tests/site.test.js` confere isso.
- `js/battle.js` (objeto `Battle`) tem o formulário de desafio, as listas de desafios recebidos e enviados e o replay, que abre num diálogo em tela cheia (`#battle-stage-root`, fora do `#app`, para o `render()` não apagar a arena). `battle.css` tem o estilo da arena.
- O replay mostra os seis monstros ao mesmo tempo, numa câmera inclinada: lado a lado em telas largas, e adversário em cima e a sua equipe embaixo em telas altas. O sistema visual é procedural e separado em módulos: `battle-particles.js` (partículas em canvas), `battle-effects.js` (efeitos por elemento e por **tipo** de habilidade, nunca por espécie), `battle-animator.js` (sprite e animações) e `battle.js` (interface e direção do replay).
  - **A arte nunca é deformada.** Só valem deslocamento, rotação de até 3°, escala **uniforme**, opacidade e brilho, além de efeitos ao redor do monstro. Não use squash and stretch, escala diferente por eixo, espelhamento, malha nem animação por espécie. O `prefers-reduced-motion` desliga os deslocamentos e as partículas.
  - O tamanho da arte na arena pode ser ajustado por espécie com `battleScale` no `monsters.json` (escala uniforme, entre 0,5 e 1,6; o Costantheon usa 1,2). Os pés ficam no mesmo lugar e a plaquinha não muda. O nome na plaquinha diminui até caber (`fitPlateName`).
  - Arte com fundo opaco aparece num medalhão. Arte com fundo transparente aparece solta; a detecção é automática, pelos cantos da imagem.
  - Dentro de cada ação, o replay reordena o registro do motor (preparação → golpe → reações → derrota/entrada) só para apresentar. O resultado gravado não muda.
  - As posições dos seis monstros ficam em `LAYOUTS` (`wide` e `tall`, em % da arena); em tela alta, a plaquinha do ativo de baixo não pode cobrir o ativo de cima (conferir no iPhone SE).
- Cada espécie tem 3 estágios de evolução (inicial, jovem e adulto), e o estágio vem só do nível (`MonCardsEngine.stageForLevel`), sem campo novo no estado. A arte de cada estágio fica em `images` no `monsters.json`, e `MonCardsMonsterCard.imageFor` usa a do estágio mais próximo quando falta a arte. As artes atuais são do estágio jovem. Quando um monstro muda de estágio, `setState` no `app.js` põe a evolução numa fila, e ela aparece num diálogo animado.
- **Variações de carta** (só estética): cada espécie pode ter `variants` no `monsters.json` (`id`, `description`, `card` e, no futuro, `battle`, ambos por estágio, e `fit: 'cover'` para arte com fundo próprio). Sem `variants`, a espécie tem uma variação implícita `'1'`. O servidor grava `monster.variant` ao abrir o ovo (`MonCardsDiscovery.chooseVariant`): primeiro as variações que o jogador ainda não tem e, depois de ter todas, qualquer uma. Monstro antigo sem `variant` é da primeira. A duplicata convertida em moedas não recebe variação. A carta não mostra o nome da variação; a revelação do ovo avisa quando sai uma variação nova de uma espécie que o jogador já tinha. A carta usa `cardImageFor` e a batalha e a evolução usam `battleImageFor`; os dois caem na arte base (`images`). O motor só repassa `variant` para o replay e não usa em nenhum cálculo. As artes de carta ficam em `Assets/Cards/Monsters/`.
- **Cartas de efeito:** `effectCardHtml` (`app.js`) desenha a carta na Loja e no equipamento, com moldura pela raridade, cor pela categoria ou elemento e a própria arte escurecida no fundo da carta inteira (`.effect-card` em `monster-cards.css`). As artes das universais e das Essências ficam em `Assets/Cards/Effects/` (WebP, 5:4) e valem para as três raridades.
- **Navegação e componentes** (`app.js` e a seção "Componentes de interface" do `style.css`): até 900px o menu é a barra inferior `#tabbar`, com 5 grupos (`NAV_GROUPS`: Início; Estudar e Baralhos; Monstros; Loja; Batalha, Amigos e Ranking), e as seções do mesmo grupo viram abas no topo; Conta e Histórico ficam no botão `#profileButton` do cabeçalho. Acima disso, o menu do topo mostra tudo. A Loja tem três partes (`SHOP_TABS`: Baús e ovos, Enfeites, Minhas cartas). Use os componentes prontos em código novo: `foldHtml` (trecho recolhível, com o estado em `App.folds`), `.list-row`, `.segmented`, `iconButton`, `askConfirm` (no lugar de `confirm()`; escapa o texto sozinho) e `showCardReveal` (cartas que saem de baú ou fusão). No celular, itens de lista ficam em linhas compactas, nunca um por tela; alvos de toque têm pelo menos 44px e nada pode rolar para o lado a partir de 320px.
- **Símbolos do jogo:** moeda, Brilhos e medalha são artes do dono (`Assets/UI/`), e a chama e o presente são SVGs próprios, todos por `gameIcon` (`app.js`), não emojis. O boneco de treino da sessão de estudo também é arte do dono (`Assets/UI/boneco-treino.webp`). Em avisos (`toast`), escreva só o nome.
- **Identidade visual "Azul e Ouro"** (`visual.css`, a última folha de estilo da página; `style.css`, `monster-cards.css` e `battle.css` cuidam da estrutura): fundo azul-marinho escuro, painéis azuis de cantos cortados, placas inclinadas, dourado no que está ativo, verde nas ações principais. Letras: Barlow Condensed 800 itálica em maiúsculas (`--action`) em nomes, números e botões, Barlow (`--body`) nos textos e Georgia (`--heading`) na marca e nos títulos de painel; as fontes ficam em `Assets/Fonts/` (licença OFL). As cores saem das variáveis do `:root` de `visual.css`. No Início (`body.is-home`), o cenário do santuário vai até o topo, por trás do cabeçalho.
- `monster-card.js` desenha a carta de monstro (todas têm a própria arte escurecida no fundo da carta inteira, `.monster-card-art-backdrop`), e `monster-cards.css` tem o estilo dela e dos modais.
- Na Conta, se o navegador ainda tiver o progresso do app offline antigo (IndexedDB `MonCardsDB`, localStorage `moncards-*`), aparece um botão para baixar uma cópia. Esses dados são só lidos, nunca apagados. `MonCards-Battle/index.html` redireciona o endereço antigo do Battle para o site.
- `privacidade.html` é a política de privacidade (GDPR; a idade de consentimento digital na Itália é 14 anos). O responsável e o contato (`moncards.app@gmail.com`) foram informados pelo dono do projeto; não os altere sem pedido.
- E-mails de login saem pelo SMTP do Gmail do projeto, configurado no painel do Supabase. Os modelos em português ficam em `supabase/templates/` e são colados no painel. Os links usam `{{ .SiteURL }}?token_hash=…&type=email|recovery`, e o `boot` do `app.js` chama `verifyOtp`; assim a confirmação e a nova senha funcionam em qualquer aparelho, não só no navegador do cadastro (o fluxo PKCE com `?code=` continua aceito).

- Ao abrir um ovo, `hatchDialog` mostra a animação de chocar (`HATCH_MS`, com "Pular"; some com movimento reduzido) antes da carta. As imagens vêm de `image` e `imageOpen` em `data/discovery.json` (`Assets/Eggs/`, artes do dono; os dois arquivos têm o mesmo enquadramento, para o ovo não pular na animação). O Ovo do Costantheon tem `companion` (o ovo do cavalo dele): os dois aparecem juntos na Loja e chocam ao mesmo tempo, mas é um ovo só no estado e sai só a carta do Costantheon; o cavalo ainda não é um monstro. Os enfeites do santuário ficam em `Assets/Ornaments/`.
- O `boot` confere se todos os módulos carregaram (`MODULES`). O que faltar (página antiga guardada junto com arquivos novos, extensão que bloqueia um arquivo) é buscado de novo por outro endereço e, se ainda falhar e não for essencial, trocado por um substituto (`FALLBACKS`), para o site abrir sem aquela parte. **Script novo usado pelo `app.js` entra nas duas listas.**

### Service worker (`MonCards/sw.js`)

- Os arquivos do site são buscados na rede primeiro (com `cache: 'no-cache'`, para não misturar versões), com o cache como reserva offline. Se um item de `FILES` der erro, a versão nova inteira não instala; por isso `./` não entra na lista. Os de `/Assets/` vêm do cache primeiro. Pedidos a outras origens (Supabase) não passam pelo SW.
- **Ao mudar um arquivo do site, aumente `CACHE`** (`moncards-suite-vX.Y.Z`). Arquivo novo usado pelo site precisa entrar em `FILES`, e `tests/site.test.js` verifica se todos existem.
- O site recarrega sozinho quando um SW novo assume, mas espera se houver um campo de texto em foco.

## Economia (não mudar sem aprovação explícita)

Todos os valores ficam em `shared/economy.js`:

- **Estudo geral:** 10 XP e 5 moedas por bloco completo de 10 minutos, limitado a 120 minutos por dia. O cronômetro é iniciado e encerrado pelo servidor (`study.start` / `study.finish`). O XP é contado mesmo sem monstro elegível.
- **Flashcards de baralhos da categoria "Idioma":** 1 XP e 2 moedas por palavra, até 30 palavras por dia. A categoria é comparada sem diferenciar maiúsculas, e a recompensa sai mesmo sem monstro que possa ganhar XP (o XP vai para o jogador).
- **Novo jogador:** 80 moedas, itens iniciais e um monstro sorteado de `data/discovery.json`.
- **Ovos:** o básico custa 100 moedas e abre na hora (sem espera por tempo de estudo). Duplicatas viram 50 moedas ou um novo exemplar, conforme a escolha do jogador.
- **Presente temporário** (`economy.gift`, ação `gift.claim`, botão no Início): desligado (`gift: null`). Quando ligado, com `{ id, coins }`, vale uma vez por conta (`state.rewardsGranted`, chave `gift:<id>`). Um presente novo precisa de outro `id`; `moedas-2026-12` (70 moedas) já foi usado.
- **Baús:** 30, 75 e 160 moedas, com proteção contra azar. A fusão custa 10 moedas.
- **Equipe mínima** (`economy.battle.minTeam`): **2, temporário** (o normal é 3; para voltar, basta mudar o número e aumentar o `CACHE`). Vale nos desafios e na ranqueada. As duas equipes lutam com o mesmo número de monstros: se uma tiver 2 e a outra 3, a luta é 2×2, sem o último da maior (`MonCardsGame.evenTeams`).
- **Aposta:** no máximo 50 moedas por desafio (`maxBet`).
- **Brilhos** (✨, `state.profile.brilhos`, nome provisório): moeda para enfeites. Ganha-se 1 por bloco de 10 minutos de estudo geral e 3, 10 ou 25 por missão diária, semanal ou mensal. Compra enfeites do santuário (`ornament.buy`, `ornament.show`) e deixa uma carta brilhante (`monster.shine`, 60, só visual). **Bônus do santuário:** cada enfeite comprado, mesmo guardado, dá +2% (`ornamentXpPercent`, limite de 15%) do XP de estudo (cronômetro e palavras) aos monstros ativos, nunca moedas nem XP do jogador. A conta é `MonCardsEconomy.sanctuaryXpPercent`, e as frações ficam em `state.sanctuaryXpRest`.
- **Sem trocas entre jogadores e sem criação de cartas** (decisão do dono).
- **Sequência:** conta um dia com pelo menos 20 minutos de estudo geral. Tem marcos em 3, 5, 7, 10, 14, 21, 30, 45, 60, 90 e 100 dias e, depois disso, a cada 30. Quando a sequência quebra, os marcos podem ser ganhos de novo. O marco de 7 dias também dá o **Ovo do Costantheon** (não vendido), uma única vez por conta (`eggOnce`, registrado em `state.rewardsGranted`); quem já estava com a sequência viva em 7+ dias recebe pela ação `rewards.sync`, chamada pelo site ao entrar.
- **Raridade dos monstros** (`cardRarity`): Comum, Raro e Lendário (os 12 originais e o Polektor são Comuns; o Costantheon, gato templário do elemento Normal, é Raro). O elemento Normal não tem vantagem nem desvantagem contra ninguém.
- **Habilidades exclusivas:** `lastStand` (Costantheon, Fé Inabalável) e `bleed` (Polektor, Lâminas Ardentes) não sorteiam nada no motor, para não mudar batalhas antigas.
- **XP dos monstros** (`shared/progression.js` e `xpForNext` em `shared/engine.js`): cada monstro **ativo** recebe o XP inteiro (não é dividido; os reservas não recebem). Para subir do nível N: `35 + 1,35·N²` até o nível 14, e `310 + 18·(N−15) + 0,6·(N−15)²` do 15 em diante. São 1.859 XP até o 15 (jovem), 9.008 até o 30 (adulto) e 31.630 até o 50.
- **Carta repetida como XP** (`monster.feed`, opcional, `economy.feed`): o jogador pode usar outro exemplar da mesma espécie para dar XP a uma carta. O alvo recebe 400 XP + 50% do XP que a carta usada já tinha acumulado. A carta usada some, e as cartas de efeito equipadas nela voltam para a coleção. A seção aparece na carta ampliada do monstro.
- **Monstros:** slots de cartas abrem nos níveis 5, 15 e 30. O nível máximo é 50, e o jogador tem no máximo 3 monstros ativos.
- **Evolução** (em `shared/engine.js`, `evolutionStages`): o estágio é jovem no nível 15 e adulto no 30. O bônus multiplica HP, ATQ, DEF e VEL do nível, antes das cartas, e não se acumula: jovem ×1,08 e adulto ×1,15. Na Arena Equilibrada, os atributos seguem o nível da arena (25, jovem) e a aparência segue o nível real. Mudar esses valores altera o equilíbrio das batalhas e exige aumentar `rulesVersion` em `data/combat_rules.json`.

## Segurança e privacidade

- **Um problema em um item nunca pode travar o site.** O `app.js` desenha cada seção com `safeHtml` (se falhar, aparece "Não foi possível mostrar esta seção agora" com "Tentar de novo", e o menu continua funcionando), cada carta de monstro e cada desafio isoladamente (a carta vira "Carta indisponível") e os diálogos por `renderOverlaySafely`. Erros não tratados viram um aviso (`unhandledrejection`). Em código novo de lista, use `safeHtml` por item; `tests/resilience.test.js` confere os pontos principais.
- Escape com `esc()` todo dado do usuário ou de outro jogador (nomes, baralhos, cartões) antes de colocar em HTML, porque a UI é montada com `innerHTML`. `tests/site.test.js` confere isso nos nomes de jogadores do `battle.js`.
- A Edge Function valida a sessão com `auth.getClaims` (só `role: authenticated`), com `auth.getUser` como reserva, (`verify_jwt = false` em `supabase/config.toml`) e aceita só as origens de `ALLOWED_ORIGINS`, preenchido com `vars.SITE_ORIGIN`.
- Erros esperados voltam com HTTP 200 e `{ ok: false, code, error }`; erros inesperados voltam com 500, sem detalhes internos. No `index.ts`, falhas do banco usam `StoreError` (um `Error` comum o `handleAction` trataria como erro do jogador e mostraria a mensagem interna).

## Plataformas e acessibilidade

- O alvo principal é o Safari no iPad e no iPhone, também instalado na Tela de Início como PWA. Lembre que o iOS separa a sessão do Safari e a do app instalado: o jogador precisa entrar nos dois.
- Campos de formulário com fonte de pelo menos 16px, para o iOS não dar zoom. A página usa `viewport-fit=cover`, então considere `env(safe-area-inset-*)`.
- Diálogos prendem o foco e devolvem o foco a quem os abriu. Esc fecha o diálogo.

## Git

- O dono do projeto trabalha direto na `main`. Faça commit ou push só quando ele pedir, e lembre que um push na `main` já publica o site **e aplica as migrações no banco de produção**.
- `backups/` e as pastas `backup-before-*` são locais e estão no `.gitignore`; não mexa nelas. Ainda existe uma pasta local `MonCards-Battle/` só com esses backups.
