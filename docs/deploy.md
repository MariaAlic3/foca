---
sidebar_position: 10
---

# Publicação e operação

Como o FOCA vai ao ar e como se mantém. Tudo no plano gratuito (decisão 49). Os passos que dependem de conta ficam com quem administra cada serviço; os arquivos de configuração já estão no repositório.

## Visão geral

| Peça | Serviço | Configuração no repositório |
|---|---|---|
| Banco | Neon, branch `production` | migrations em `apps/api/prisma/migrations` |
| API | Render (plano gratuito) | `render.yaml` |
| Front | Vercel (Root Directory `apps/web`) | `apps/web/vercel.json` |
| Documentação | GitHub Pages | `.github/workflows/docs.yml` |
| Erros | Sentry (plano gratuito) | `SENTRY_DSN` (API) e `VITE_SENTRY_DSN` (front) |

O front chama `/api/...` no próprio domínio e a Vercel repassa para a API (rewrite). Assim o cookie de sessão é do mesmo domínio do front. Por isso `BETTER_AUTH_URL` e `WEB_ORIGIN` da API são a URL da Vercel, não a do Render.

## Ordem de publicação

1. **Neon.** Confirme que a branch `production` é a padrão. Copie a conexão com pool (`DATABASE_URL`, host com `-pooler`) e a direta (`DATABASE_URL_UNPOOLED`). Nunca rode seed nem migration manual nela: a migration chega pelo deploy da API.
2. **Render.** New, Blueprint, escolha o repositório (lê o `render.yaml`). Preencha as variáveis `sync: false`: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `BETTER_AUTH_URL`, `WEB_ORIGIN` (as duas últimas só depois de ter a URL da Vercel; faça um primeiro deploy com valores provisórios e corrija). O `BETTER_AUTH_SECRET` é gerado pelo Render. Confira `https://<nome>.onrender.com/api/v1/health`.
3. **Vercel.** Import Project, Root Directory `apps/web`. Se o serviço do Render não se chamar `foca-api` (o nome muda a URL), ajuste o `destination` do rewrite em `apps/web/vercel.json`. Defina `VITE_USAR_MOCK=false` e, se quiser o Sentry do front, `VITE_SENTRY_DSN`.
4. **GitHub Pages.** Settings, Pages, Source `GitHub Actions`. O workflow `docs.yml` publica a cada mudança em `docs/`, `specs/` ou `apps/docs/`.
5. **Sentry.** Dois projetos gratuitos (Node e React). Coloque o DSN de cada um nas variáveis acima. Os eventos saem sem usuário, cookies, cabeçalhos, corpo nem parâmetros da URL (`apps/api/src/lib/sentry.ts` e `apps/web/src/lib/monitoramento/sentry.ts`, testados).
6. Anote a URL pública da Vercel e a da documentação no README.

## Variáveis da API em produção

| Variável | Valor |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon `production`, com pool |
| `DATABASE_URL_UNPOOLED` | Neon `production`, conexão direta (migrations) |
| `BETTER_AUTH_SECRET` | 32 ou mais caracteres, gerado pelo Render |
| `BETTER_AUTH_URL` e `WEB_ORIGIN` | URL pública da Vercel |
| `TRUST_PROXY` | `2` (Vercel e Render na frente da API); já vem no `render.yaml`. Obrigatória em produção |
| `SENTRY_DSN` | opcional |

As chaves de IA entram quando os agentes forem publicados: `GEMINI_API_KEY` (texto dos agentes e resumos, mais a voz natural) e `GROQ_API_KEY` (transcrição e texto alternativo, com `AI_PROVIDER=groq`). O `render.yaml` já declara as duas; o valor se preenche no painel do Render, nunca no arquivo.

## E-mail da recuperação de senha

Sem configuração a API sobe e o botão "Esqueci minha senha" responde normalmente, mas nenhum e-mail sai (`EMAIL_PROVIDER=log`, e em produção o link nem vai para o log). Para enviar de verdade, com o plano gratuito do Brevo:

1. Crie a conta em https://www.brevo.com, gere uma chave de API (SMTP e API) e verifique o remetente (um e-mail seu serve; não precisa de domínio próprio).
2. No Render, preencha `EMAIL_PROVIDER=brevo`, `EMAIL_API_KEY` (a chave) e `EMAIL_FROM` (o remetente verificado). Os três já estão declarados no `render.yaml`. O valor da chave fica só no painel, nunca no arquivo.
3. Teste: peça a recuperação com o e-mail de uma conta de teste e confira a caixa de entrada e o spam.

Não use SMTP: o plano gratuito do Render bloqueia as portas de e-mail. Confira o limite diário de envios do plano gratuito do Brevo antes da demo.

## O Render dorme

No plano gratuito a API dorme após 15 minutos sem tráfego e leva cerca de 1 minuto para voltar (as migrations rodam de novo na subida). Antes do Demo Day, abra o produto e a rota `/api/v1/health` alguns minutos antes. A interface mostra estado de carregamento enquanto a API acorda.

## Backup do banco

O Neon guarda o histórico de alterações por uma janela curta no plano gratuito (confirme o prazo atual no painel), o que serve para voltar no tempo, mas não substitui uma cópia nossa. Rotina manual, semanal e antes de qualquer migration grande:

```
pg_dump "$DATABASE_URL_UNPOOLED" --format=custom --no-owner --file=foca-$(date +%F).dump
```

- Use sempre a conexão direta (`DATABASE_URL_UNPOOLED`).
- O dump contém dados pessoais: guarde em disco criptografado ou em pasta privada, nunca no repositório nem como artefato do GitHub (o repositório é público).
- Restaurar em um banco vazio de teste, para conferir que a cópia presta: `pg_restore --no-owner --dbname "$URL_DO_BANCO_DE_TESTE" foca-AAAA-MM-DD.dump`.
- Teste a restauração ao menos uma vez antes do Demo Day.

## Rotina de verificação depois de cada deploy

1. `GET /api/v1/health` responde `{"status":"ok"}`.
2. Cadastrar uma conta, entrar e sair pela URL da Vercel.
3. Provocar um erro de teste e conferir se chega ao Sentry sem dados pessoais (quando o DSN estiver configurado).
