# Catálogos

Os arquivos nesta pasta são a fonte canônica. Cópias idênticas são distribuídas em `MonCards/data/` e `MonCards-Battle/data/` para que cada aplicativo possa funcionar e atualizar seu cache offline independentemente.

- `monsters.json`: códigos, atributos-base, arquétipos e referências de habilidades.
- `abilities.json`: valores e tipos de habilidade por monstro.
- `cards.json`: identidades, categorias, raridades, compatibilidade e bônus.
- `items.json`: inventário de itens do MonCards.
- `elements.json`: ciclo elemental e multiplicadores.
- `combat_rules.json`: parâmetros do motor.
- `battle_effects.json`: efeitos de combate e durações.
- `protocol.json`: autorização de aposta, comprovante e liquidação.
- `discovery.json`: grupo inicial, preços, política de duplicatas e pesos dos ovos.
- `version.json`: versões compatíveis da suíte.
- `card_layout.json`: dimensões, escala, posição e margens da arte e dos quadros do MonCards; pode ser ajustado sem alterar o JavaScript.

Os `monsterId` oficiais são os nomes das espécies. IDs antigos `MON-001` a `MON-012` existem somente na tabela de migração e não são aceitos como códigos atuais.

Ao alterar catálogos, atualize as cópias distribuídas, incremente a versão e altere o nome de cache no `sw.js` de cada aplicativo para forçar atualização offline. Não reutilize códigos já publicados para outra identidade.
