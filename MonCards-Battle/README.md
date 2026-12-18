# MonCards Battle

PWA offline para computador Windows, macOS e Linux. Não requer backend.

## Executar no Windows

Na pasta do projeto:

```powershell
npm start
```

Depois abra `http://localhost:8080`. Também pode usar `py -m http.server 8080`.

Não abra `index.html` diretamente: o navegador precisa carregar os catálogos JSON por HTTP.

## Fluxo de partida

1. No MonCards, cada jogador ativa três exemplares, equipa as cartas que possui e gera um código de equipe.
2. O Jogador 1 cola seu código no Battle e, opcionalmente, importa a autorização de aposta.
3. O botão de validação passa diretamente para o Jogador 2, sem revelar a primeira equipe.
4. O Jogador 2 cola o próprio código e, opcionalmente, importa a autorização de aposta.
5. A validação abre o confronto com as duas equipes; ambos conferem os monstros, status e cartas antes de iniciar.

O Battle valida versão do catálogo, IDs, espécies, nível, XP, modificadores individuais, cartas, compatibilidade e slots; os status são recalculados pelos dados oficiais. Na Arena normal, são usados os níveis reais. A Arena equilibrada aplica nível efetivo 25. Durante a luta, os seis monstros ficam visíveis, com movimentos, impacto e efeitos visuais elementais. O resultado e os sorteios são salvos localmente; a mesma semente reproduz o mesmo combate.
6. Um comprovante JSON/código pode ser importado nos dois MonCards para registrar o resultado, creditar medalhas e liquidar reservas válidas.

## Regras

O código de equipe começa com `MCT1-` e contém dados codificados com checksum SHA-256. A codificação torna o texto pouco legível casualmente; não é criptografia nem assinatura de propriedade. Sem servidor, não é possível impedir falsificação deliberada ou provar que as cartas pertencem ao perfil que gerou o código.

O motor usa catálogos JSON compartilhados, status calculados a partir dos atributos individuais, nível e cartas, habilidades automáticas, vantagem elemental, críticos, variação controlada e eventos raros. Não aceita atributos finais arbitrários.

A Arena normal usa os níveis reais. A equilibrada usa o nível configurado no catálogo de regras (inicialmente 25), mantendo monstros e cartas escolhidos.

## Dados locais

- `localStorage` usa o esquema versionado 2.
- Estados antigos são migrados automaticamente.
- O histórico aceita até 100 registros válidos.
- Em Histórico é possível importar/restaurar histórico, exportar/restaurar backup completo e validar comprovantes.
- Se houver JSON corrompido, o aplicativo informa o descarte parcial e preserva os dados válidos.

## Apostas

As autorizações são reservas individuais e são validadas por formato, jogador, valor e checksum SHA-256. O sistema mantém reservas, autores e IDs de comprovantes no navegador para impedir reutilização local.

As apostas não são liquidadas diretamente pelo Battle. O comprovante contém a liquidação calculada e deve ser processado pelo MonCards. Checksums detectam corrupção acidental, mas não constituem assinatura segura.

## Limitações offline

- Nenhum mecanismo offline impede cópia, restauração de backups ou alteração manual do navegador.
- Não há assinatura central, servidor global de nonce ou unicidade global.
- A proteção privada de tela evita exposição durante a troca, mas não cria autenticação criptográfica para os jogadores.
- Nunca use os comprovantes locais como prova global de integridade contra adulteração deliberada.

## Testes

```powershell
npm test
```
