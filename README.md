# MonCards Suite 1.1.0

Dois aplicativos independentes, offline e sem serviços pagos obrigatórios.

- **MonCards** — PWA touch-first para iPad: flashcards, estudo geral, XP, streak, 12 ilustrações originais, progressão, cartas, equipamentos, fusão, baús, itens, moedas, medalhas, backup e comprovantes.
- **MonCards Battle** — PWA para computador: seleção privada hot-seat, batalha automática 3×3 sequencial, as mesmas 12 ilustrações, habilidades, elementos, Arena normal/equilibrada, log reproduzível e comprovantes de resultados/apostas.

## Abrir localmente

É necessário servir os arquivos por HTTP local (não abrir `index.html` diretamente por `file://`, porque os catálogos JSON são carregados localmente pelo navegador).

**Windows:** execute `start-local.bat`.

**macOS/Linux:** execute `./start-local.sh`.

No Windows, o iniciador abre automaticamente a página de escolha em `http://localhost:8000/?start=chooser`. O parâmetro de início evita que uma página de Battle armazenada em cache pelo navegador substitua a página inicial. Em GitHub Pages, a raiz abre diretamente o MonCards, pensado para iPad. O servidor local não envia dados para a internet.

## Instalar no iPad

A instalação PWA no iPad exige endereço HTTPS e uma primeira visita online para baixar o cache offline. Uma opção gratuita, sem cartão, é publicar os arquivos estáticos em GitHub Pages:

1. Criar uma conta gratuita no GitHub (se ainda não tiver).
2. Criar um repositório público e enviar o conteúdo desta pasta.
3. Em Settings → Pages, definir **Source** como **GitHub Actions**. O workflow publica automaticamente cada envio à branch `main`.
4. Abrir o endereço HTTPS gerado no Safari do iPad.
5. Compartilhar → Adicionar à Tela de Início.
6. Abrir uma vez com conexão para o cache inicial; depois testar em modo avião.

Não é necessário comprar domínio, assinar plano ou cadastrar cartão para o uso básico público do GitHub Pages. A hospedagem é necessária para instalação inicial e atualizações; os dados de jogo permanecem locais. A disponibilidade e os termos do serviço de terceiros podem mudar.

No computador, abra o endereço HTTPS/localhost e use o navegador; a instalação PWA depende do navegador e sistema operacional.

## Transferência de dados

- MonCards exporta backup JSON completo em Configurações.
- Cada espécie usa o nome oficial como `monsterId`; cada exemplar possuído tem `instanceId` criptograficamente aleatório. Novos perfis começam com uma espécie sorteada do grupo inicial configurado. Ovos básicos usam pesos em `data/discovery.json`.
- MonCards exporta uma equipe de três exemplares em JSON `MONCARDS-TEAM-1`; Battle importa o arquivo na etapa privada de cada jogador e valida catálogo, níveis, XP, cartas, compatibilidade e IDs distintos antes de calcular atributos.
- As ilustrações individuais estão em `MonCards/Assets/Monsters/` e `MonCards-Battle/Assets/Monsters/`; imagens importadas no MonCards podem ser levadas ao Battle importando o backup JSON. O MonCards tem layout visual externo em `data/card_layout.json`; assets estáticos usam atualização de rede com fallback offline.
- Os catálogos canônicos estão em `data/` e são copiados para as pastas independentes dos aplicativos.
- Para apostas: cada jogador reserva moedas no próprio MonCards e exporta sua autorização; cada jogador importa sua autorização no MonCards Battle. Ao terminar, Battle gera um comprovante JSON e um código copiável. Cada jogador importa o comprovante no próprio MonCards para registrar o resultado, receber medalhas e liquidar sua própria reserva.
- Partidas sem aposta também geram comprovante para registro de histórico e medalhas.

## Regras implementadas

- Flashcards com agendamento SM-2 simplificado: novamente, difícil, bom e fácil.
- Idiomas: 1 XP e 2 moedas por palavra pontuada, máximo 30 palavras/XP por dia; duplicidade de termo no mesmo dia não pontua novamente.
- Estudo geral: 10 XP e 5 moedas por bloco completo de 10 minutos, máximo 120 minutos pontuáveis por dia. Limite independente do idioma.
- Streak por meta diária de 20 minutos de estudo geral; recompensas nos marcos 3, 5, 7, 10, 14, 21, 30, 45, 60, 90 e 100 dias; após 100, a cada 30 dias. Recompensas cumulativas, sem bônus permanente de atributos.
- XP dividido entre até três monstros ativos e elegíveis; nível máximo 50; slots de cartas nos níveis 5, 15 e 30; melhorias de habilidade nos níveis 10, 20, 35 e 50.
- 12 monstros e seus códigos preservados; 6 elementos e relações aprovadas.
- 36 cartas iniciais (universais e elementais) em Bronze, Prata e Ouro; categorias Ataque, Defesa, HP, Velocidade, Dano elemental e Resistência.
- Fusão de três cópias idênticas para a raridade seguinte; cartas equipadas não podem fundir.
- Saldo inicial de teste: 250 moedas. Baús de cartas: 100/250/500 moedas; básico garante Bronze, intermediário tem chance de Prata, avançado tem chance de Prata/Ouro. Probabilidades, preços, fusão e proteção contra azar são editáveis nas configurações. A proteção garante Prata após três baús intermediários/avançados sem Prata; a chance base de Ouro no avançado cresce 2 pontos percentuais por baú avançado sem Ouro (cap de 35%, ambos configuráveis) e há garantia de Ouro no décimo baú avançado sem Ouro.
- Baús de itens separados: 1 item comum no básico, 2 itens no intermediário e 3 no avançado; inventário empilhável separado da coleção de cartas. O catálogo registra raridade, imagem e efeito de cada item.
- Medalhas da Arena separadas das moedas; resgatam cosméticos, títulos, eventos e baú especial balanceado, sem comprar atributos ou cartas Ouro diretamente.
- Batalha 3×3 sequencial, 1×1; habilidades automáticas; vantagens elementais; crítico 8% ×1,5; variação de dano ±5%; eventos raros; iniciativa favorece velocidade sem determinar sempre a ordem; empates de velocidade são aleatórios.
- Arena normal usa níveis reais; equilibrada usa nível 25, mantendo monstros e cartas escolhidos.
- Histórico contém log e sorteios; reprodução usa a mesma semente.

## Testes executados nesta entrega

- `node --check` nos três arquivos JavaScript principais.
- Validação de sintaxe JSON dos catálogos.
- Testes automatizados do motor: 3.200 simulações (1.000 partidas gerais, 1.000 espelhadas, 1.000 de vantagem estatística e 200 de cobertura de habilidades), determinismo por semente, relações elementais, modo equilibrado, cartas e rejeição de equipes/cartas inválidas.
- Verificação HTTP local de carregamento dos dois aplicativos e catálogos.

**Não foi possível concluir um teste real em iPadOS/Safari nem em Windows/macOS/Linux físicos neste ambiente.** A instalação PWA e o armazenamento precisam ser confirmados no dispositivo de destino. Faça backups periódicos.

## Limitações funcionais e validação pendente

- O catálogo de itens já contém raridade, imagem, descrição e efeito, e os baús/inventário funcionam; o uso mecânico individual de poções, materiais e ingressos não foi detalhado no documento de regras e não foi inventado como bônus arbitrário.
- A loja da Arena já resgata cosméticos e baú especial balanceado; não há ainda chaveamento/bracket de torneio local.
- O comprovante é JSON e código copiável; não gera imagem QR.
- O checksum do pacote de equipe detecta corrupção acidental, mas não prova propriedade contra adulteração deliberada: um app offline sem uma autoridade confiável não consegue autenticar um arquivo exportado.
- As curvas de atributos e os valores econômicos iniciais são parâmetros de balanceamento, não um balanceamento competitivo final.
- A instalação e o armazenamento ainda precisam ser validados num iPad real e nos computadores de destino.

## Limitações de segurança offline

Não existe autoridade central entre dispositivos. O protocolo verifica checksums, associa autorizações a reservas locais e impede reutilização dentro da instalação que já liquidou o comprovante. Checksums não são assinaturas com segredo: uma pessoa que manipule os arquivos pode recalculá-los. Cópias/restaurações de backups em instalações independentes podem duplicar saldos; não há garantia global antifraude offline. Não usar apostas com dinheiro real.

## Estrutura

```text
MonCards-Suite/
├── MonCards/          # PWA iPad
├── MonCards-Battle/   # PWA desktop
├── shared/engine.js   # motor canônico
├── data/              # catálogos canônicos/versionados
├── tests/             # testes automatizados
└── Assets/            # ícone e recursos
```
