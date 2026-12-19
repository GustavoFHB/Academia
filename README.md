# Quem foi hoje? 🏋️

App simples para o Gustavo e a Ana registrarem as idas à academia e competirem entre si.
Roda como site e pode ser instalado na tela inicial do celular (PWA).

- **Front:** HTML + CSS + JS puro (`public/`), sem build
- **API:** Cloudflare Worker (`src/index.js`)
- **Banco:** Cloudflare D1 (SQLite) — schema em `migrations/`

## Funcionalidades

- Login por PIN (um por pessoa), sessão de 180 dias em cookie assinado
- Botão de "Marcar treino de hoje" (toque de novo para desfazer)
- Calendário mensal com bolinha de cada pessoa; toque num dia para ver os detalhes
- Placar do mês, meta semanal de cada um e sequência de semanas em que os dois bateram a meta
- Registro com tipo de treino e nota, até 7 dias para trás
- Estatísticas: total do ano, maior sequência, dias da semana favoritos e troféus de cada mês
- Datas sempre no fuso de São Paulo

## Rodar no seu PC (PowerShell)

Precisa do Node.js 20 ou mais novo.

```powershell
npm install

# 1. Segredo da sessão (só para desenvolvimento local)
Copy-Item .dev.vars.example .dev.vars
#    troque o valor por algo aleatório, por exemplo o resultado de:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 2. Banco local
npm run db:migrate:local

# 3. Usuários (nome, PIN, cor, meta semanal) -> gera seed.sql
node scripts/criar-usuario.mjs Gustavo 123456 "#2F6FED" 4
node scripts/criar-usuario.mjs Ana 654321 "#E0407F" 3
npm run db:seed:local

# 4. Subir
npm run dev
```

Abra http://localhost:8787.

## Colocar no ar (Cloudflare)

```powershell
npx wrangler login
npx wrangler d1 create quem-foi-hoje
```

Copie o `database_id` que aparecer e cole no `wrangler.toml`. Depois:

```powershell
npm run db:migrate:remote
npm run db:seed:remote          # usa o mesmo seed.sql (gere de novo com outros PINs se quiser)
npx wrangler secret put SESSION_SECRET   # cole um valor aleatório novo
npm run deploy
```

O app fica em `https://quem-foi-hoje.<seu-subdominio>.workers.dev`.

> `seed.sql` e `.dev.vars` estão no `.gitignore`; não suba esses arquivos.

## Instalar no celular

Abra o endereço publicado (precisa ser HTTPS):

- **Android (Chrome):** aparece o botão "Instalar" no app, ou menu ⋮ → *Instalar app*
- **iPhone (Safari):** Compartilhar → *Adicionar à Tela de Início*

## Ideias para depois

- Notificação push quando o outro marcar treino
- Trocar o PIN pelo próprio app
- Modo escuro
