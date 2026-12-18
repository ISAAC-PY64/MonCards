# MonCards — 1.1.0

PWA local para iPadOS/Safari. Inclui estudo e coleção. Consulte o `README.md` da raiz para instalação HTTPS gratuita e transferência de dados.

## Seções

- Início e estatísticas diárias.
- Flashcards e baralhos: criar, editar, excluir e revisar.
- Agendamento SM-2 simplificado.
- Estudo geral cronometrado, XP e moedas com limites diários.
- Streak de 20 minutos e recompensas cumulativas.
- Espécies descobertas e exemplares com `instanceId` seguro, ovos, níveis, atributos e habilidades.
- Coleção de cartas, compatibilidade, equipamento e remoção.
- Fusão, baús de cartas, baús de itens e proteção contra azar configurável.
- Inventário separado e loja de medalhas da Arena.
- Imagens importadas localmente pelo seletor de Arquivos.
- Backup JSON, validação, restauração e importação de comprovantes.
- Geração de código de equipe para copiar e colar no Battle, com exemplares, variações individuais e cartas equipadas.
- Cartas de monstro compactas na coleção e na equipe ativa; ao selecionar uma, a carta ampliada aparece centralizada sobre a tela desfocada, com raridade indicada pela borda. A revelação do ovo pode ser retomada após recarregar a página.
- Atualizações do PWA são verificadas ao abrir o app e ao voltar para ele; a versão nova é ativada e carregada automaticamente sem apagar o perfil local.

Para transferir uma equipe, ative três exemplares, equipe as cartas e use **Gerar código da equipe**. Cole o código `MCT1-` no MonCards Battle. O Battle valida os dados e recalcula os atributos usando os mesmos catálogos.

O código é codificado e inclui checksum para detectar corrupção acidental, mas não é criptografia nem prova de propriedade. Sem servidor, não há como impedir falsificação deliberada.

Os dados são salvos em IndexedDB, com cópia de contingência em localStorage. Imagens importadas ficam no armazenamento local do navegador; não alteram o pacote de instalação.

Novos perfis começam com um monstro sorteado do grupo de iniciais configurado em `data/discovery.json`. A migração converte saves antigos sem descartar progresso e mantém os registros de batalha.
