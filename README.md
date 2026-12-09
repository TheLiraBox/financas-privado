# Finance Book

App de finanças da família (PWA), publicado em https://painel.thelirabox.com.br pelo GitHub Pages.

- Site estático: `index.html`, `app.js`, `fb-cloud.js`, `sw.js`, `manifest.webmanifest`.
- Dados, login e fotos: Supabase (`supabase/setup.sql`). O acesso é protegido por RLS: só as contas da tabela `members` leem e gravam.
- Leitura de comprovantes: função `supabase/functions/ler`, que chama a API do Claude com a chave guardada nos Secrets do Supabase.
- `config.js` só tem o endereço e a chave pública (anon) do Supabase. Nenhuma senha, chave secreta, foto ou dado financeiro fica neste repositório.

Direitos reservados a Anderson Luiz e Leandro Moreira.
