# Catálogos

Os arquivos nesta pasta são a fonte canônica. Cópias idênticas são geradas por `npm run sync` em `MonCards/data/` (site) e `supabase/functions/_shared/moncards/data/` (Edge Function).

- `monsters.json`: códigos, atributos-base, arquétipos, referências de habilidades e `images` (a arte de cada estágio de evolução: `inicial`, `jovem`, `adulto`, caminhos relativos a `MonCards/Assets/`). Estágio sem arte usa a do estágio mais próximo.
- `abilities.json`: valores e tipos de habilidade por monstro.
- `cards.json`: identidades, categorias, raridades, compatibilidade e bônus.
- `items.json`: inventário de itens do MonCards.
- `elements.json`: ciclo elemental e multiplicadores.
- `combat_rules.json`: parâmetros do motor.
- `battle_effects.json`: efeitos de combate e durações.
- `protocol.json`: protocolo de apostas do app offline antigo (mantido como referência).
- `discovery.json`: grupo inicial, preços, política de duplicatas e pesos dos ovos.
- `characters.json`: personagens do jogo que aparecem como adversários na ranqueada (troféus, equipe e artes).
- `version.json`: versões compatíveis da suíte.
- `card_layout.json`: dimensões, escala, posição e margens da arte e dos quadros do MonCards; pode ser ajustado sem alterar o JavaScript.

Os `monsterId` oficiais são os nomes das espécies. IDs antigos `MON-001` a `MON-012` existem somente na tabela de migração e não são aceitos como códigos atuais.

Ao alterar catálogos, rode `npm run sync`, incremente a versão e altere o nome de cache em `MonCards/sw.js`. O servidor usa os mesmos catálogos: um push na `main` publica os dois juntos. Não reutilize códigos já publicados para outra identidade.
