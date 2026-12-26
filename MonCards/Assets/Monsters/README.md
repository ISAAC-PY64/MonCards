# Ilustrações dos monstros

**Os estágios estão desligados:** hoje vale só a arte `jovem`, em todos os níveis. O texto abaixo vale se eles forem religados.

Cada espécie tem até três estágios de evolução, definidos pelo nível (`shared/engine.js`):

| Estágio | Níveis |
|---|---|
| Inicial | 1 a 14 |
| Jovem | 15 a 29 |
| Adulto | 30 a 50 |

Os arquivos `Ignis.webp` a `Cryon.webp` são as artes do estágio **jovem**.

## Adicionar ou trocar a arte de um estágio

1. Coloque a imagem nesta pasta, de preferência PNG ou WebP **com fundo transparente**, quadrada (512×512 ou maior), com a criatura inteira e centralizada. Sugestão de nome: `Ignis-inicial.png`, `Ignis-adulto.png`.
2. Em `data/monsters.json`, no campo `images` da espécie, aponte o estágio para o arquivo (caminho relativo a `MonCards/Assets/`):
   `"images":{"inicial":"Monsters/Ignis-inicial.png","jovem":"Monsters/Ignis.webp","adulto":"Monsters/Ignis-adulto.png"}`
3. Rode `npm run sync`, acrescente o arquivo em `FILES` de `MonCards/sw.js` e aumente `CACHE`.

Enquanto um estágio não tiver arte, o site usa a do estágio mais próximo que existir.

Na batalha, toda a animação é gerada por programação sobre essa única imagem estática (só deslocamento, rotação leve, escala uniforme e efeitos ao redor). Trocar a arte não exige nenhuma animação nova. Imagens com fundo opaco aparecem num medalhão de cantos arredondados; imagens com fundo transparente aparecem soltas na arena.
