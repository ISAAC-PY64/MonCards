# MonCards — site

Esta pasta é o site publicado no GitHub Pages. Para a visão geral, veja o `README.md` da raiz; para a hospedagem, veja o `SETUP.md`.

- `index.html`: página única. Carrega `vendor/supabase.js`, `config.js`, `shared/`, `monster-card.js` e `js/`.
- `config.js`: URL do Supabase e chave **pública**. No repositório ela fica vazia, e o GitHub Actions a preenche no deploy.
- `js/backend.js`: comunicação com o Supabase, ou o modo local de desenvolvimento.
- `js/app.js`: telas de acesso e as seções do site.
- `js/battle.js`: desafios e replay das batalhas.
- `shared/` e `data/`: cópias geradas por `npm run sync`. Edite os originais na raiz.
- `sw.js`: service worker. Ao mudar um arquivo do site, aumente `CACHE`.
- `privacidade.html`: política de privacidade (GDPR).
