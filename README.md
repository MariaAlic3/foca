# Plataforma de Organização de Estudos (FOCA)

FOCA é uma plataforma web para quem estuda e trabalha ao mesmo tempo e precisa gastar menos tempo se organizando. Ela reúne to-do de estudos, timer de foco, materiais (texto, PDF e áudio), dois agentes de IA (Planejador e Conteúdos) e voz no navegador, tudo em português e com custo zero de infraestrutura.

> Os trechos marcados com [preencher] dependem de informação externa (vídeo, conversas com estudantes) e precisam ser completados antes da entrega. A lista está no fim deste arquivo.

**Produto no ar:** https://foca-plataforma-de-estudo.vercel.app
**Vídeo de pitch:** [preencher: link do vídeo]
**Documentação:** https://mariaalic3.github.io/foca/
**Repositório:** https://github.com/MariaAlic3/foca

![Demonstração](docs/demo.gif)

## O problema
Estudantes que conciliam estudo com trabalho, estágio ou outras responsabilidades têm pouco tempo e perdem parte dele só para se organizar. Na prática:

- o plano de estudos fica espalhado entre agenda, notas e mensagens, e quando um compromisso muda o plano é refeito à mão ou abandonado;
- o celular e outras abas interrompem as sessões de estudo;
- resumir um PDF ou um texto da faculdade consome o tempo que iria para a revisão;
- aulas gravadas e áudios precisam virar texto, e há quem prefira revisar ouvindo ou falando em vez de digitar.

**Quem tem a dor:** [preencher: grupo real validado, por exemplo a turma do Programadores do Amanhã, com nomes ou iniciais de quem autorizou].

**Evidências:** [preencher: resumo das conversas de docs/problema.md e links para os prints em docs/evidencias/, sem dados pessoais].

**Custo da dor:** [preencher: X + (Y × Z) + (W × S) = total de minutos por semana, com as médias das conversas]. A fórmula e o roteiro de conversa estão em [docs/problema.md](docs/problema.md).

## A solução
Uma aplicação web que junta, num só lugar:

- **To-do de estudos** com matéria, prazo, data planejada e status.
- **Timer de foco** que percebe quando você sai da aba e registra a distração.
- **Materiais** em texto, PDF ou áudio: aulas gravadas (arquivo ou gravação direto no navegador) viram texto automaticamente.
- **Agente Planejador**, que monta e replaneja a semana. Nenhuma mudança acontece sem a sua confirmação.
- **Agente de Conteúdos**, que resume, busca nos seus materiais e transforma o conteúdo em áudio (e em vídeo ilustrativo, se entrar a tempo).
- **Voz**: leitura em voz alta, voz natural para baixar e ditado por voz.
- **Conta segura**: cadastro e login com sessão em cookie, botão para mostrar a senha e recuperação de senha por e-mail.

| Dor | Funcionalidade |
|---|---|
| Organizar o que estudar e quando | To-do com matéria, prazo e data planejada |
| Refazer o plano quando algo muda | Agente Planejador propõe, a pessoa confirma |
| Falta de foco | Timer que pausa e registra a saída da aba |
| Resumir textos e PDFs | Botão Resumir e Agente de Conteúdos |
| Achar algo nos materiais | Busca em português nos materiais |
| Aulas e áudios viram texto | Transcrição (arquivo ou gravação no navegador) |
| Revisar ouvindo | Ouvir pelo navegador e voz natural |
| Falar em vez de digitar | Ditado por voz |
| Esquecer a senha | Link de recuperação por e-mail, válido por 1 hora |

## Feedback de quem usou
[preencher: depoimento de quem tem a dor, com autorização. Pedir a pelo menos uma pessoa do grupo que use o produto no ar.]

## Arquitetura

```mermaid
flowchart LR
  W["Front-end<br/>React na Vercel"] -- "/api/v1" --> A["API Express no Render"]
  A --> L["loop.ts"]
  L --> P["Agente Planejador"]
  L --> C["Agente de Conteúdos"]
  P -- tools --> A
  C -- tools --> A
  A -- "e-mail de recuperação" --> E["Brevo"]
  A --> G["Gemini<br/>texto e voz natural"]
  A --> Q["Groq<br/>Whisper (e texto alternativo)"]
  A -- Prisma --> DB[("PostgreSQL no Neon")]
```

O front nunca acessa o banco nem a IA: só a API tem as chaves, valida a sessão e é a única porta para o banco, o LLM e a transcrição. Os dois agentes usam o mesmo loop genérico (`apps/api/src/agent/loop.ts`), cada um com as suas tools. O Planejador só altera dados por proposta confirmada pela pessoa, e o Agente de Conteúdos só cria conteúdo novo. Detalhes em [docs/arquitetura.md](docs/arquitetura.md) e [docs/agentes/](docs/agentes/visao-geral.md).

## Stack
React, Vite, TypeScript, Tailwind, shadcn/ui, TanStack Query, Node, Express 5, Prisma 7, Zod, Better Auth, PostgreSQL (Neon), Google Gemini (texto e TTS), Groq Whisper, Brevo (e-mail), Web Speech API, MediaRecorder, Docusaurus, Vitest, Supertest, Playwright, GitHub Actions.

## Como rodar localmente
1. **Pré-requisitos:** Node na versão do arquivo `.nvmrc` (use `nvm use` ou `fnm use`) e um banco PostgreSQL. Pode ser uma branch do Neon (gratuito) ou um Postgres local com Docker (veja a seção de banco do [AGENTS.md](AGENTS.md)).
2. `npm install`
3. Copie `.env.example` para `.env` e preencha, no mínimo `DATABASE_URL`. Para testar sem chaves de IA, use `AI_PROVIDER=fake`, `STT_PROVIDER=fake` e `TTS_PROVIDER=fake`.
4. `npm run db:migrate` e, se quiser dados de demonstração, `npm run db:seed` (usuário `usuario-demo`).
5. Em dois terminais: `npm run dev:api` (API) e `npm run dev` (front).

Para ver só o front, sem API nem banco, copie `apps/web/.env.example` para `apps/web/.env.local` e defina `VITE_USAR_MOCK=true`.

**Testes:**

| Comando | O que roda |
|---|---|
| `npm test` | Testes unitários e de rotas (Vitest e Supertest) |
| `npm run test:e2e` | Playwright, com os provedores em `fake` (o e2e da pilha real precisa de `E2E_DATABASE_URL`) |
| `npm run evals` | Evals dos dois agentes, com os provedores reais (precisa de `GEMINI_API_KEY`) |

Documentação local: `npm run docs:dev`. A lista completa de comandos e as convenções do projeto estão em [AGENTS.md](AGENTS.md).

## Custo estimado por mês

| Serviço | Plano | Custo |
|---|---|---|
| Vercel (front) | Gratuito | R$ 0 |
| Render (API) | Gratuito | R$ 0 |
| Neon (banco) | Gratuito | R$ 0 |
| Google Gemini (texto e TTS) | Gratuito (AI Studio) | R$ 0 |
| Groq (Whisper) | Gratuito | R$ 0 |
| GitHub Pages (documentação) | Gratuito | R$ 0 |
| Brevo (e-mail de recuperação de senha) | Gratuito | R$ 0 |
| Sentry | Gratuito | R$ 0 |
| **Total** | | **R$ 0** |

**Limitações do plano gratuito:**
- A API dorme depois de 15 minutos sem uso e leva cerca de 1 minuto para voltar. Abra o produto alguns minutos antes de uma demonstração.
- No plano gratuito do Gemini (texto e voz natural) o Google pode usar os dados enviados, incluindo o texto dos materiais e das conversas. Confira também os termos do plano gratuito da Groq, que recebe os áudios para transcrição.
- O plano gratuito do Gemini limita pedidos por minuto (15 no modelo padrão) e a API não repete em 429: com a cota esgotada, a resposta é 503 até a janela voltar. A Groq, usada como alternativa, limita tokens por minuto e espera o limite voltar.
- A voz natural está em preview e pode mudar.
- Quando a cota diária de IA, de transcrição ou de voz acaba, a API responde 429 informando quando o limite reinicia, e a leitura pelo navegador continua disponível como alternativa.

O log de cada execução do agente (`npm run agent:log -- <runId>`) registra tokens, latência e quanto a execução custaria num plano pago: [preencher: custo médio por execução].

## Segurança e qualidade
- Senha de 8 a 128 caracteres, sessão em cookie httpOnly e recuperação por link de uso único que vale 1 hora, com a mesma resposta para e-mail cadastrado ou não (não revela quem tem conta).
- Nenhuma chave de API no front-end; segredos só em variáveis de ambiente (`.env` fora do Git, `.env.example` versionado).
- Toda consulta a dados do usuário filtra por `userId`, que vem da sessão, nunca do corpo da requisição. Recurso de outra pessoa responde 404.
- Texto de materiais, transcrições e PDFs é tratado como dado, nunca como instrução, e há testes de prompt injection.
- Husky (lint, type check e Prettier) e commitlint no commit; CI com lint, type check, testes, e2e, `npm audit`, evals e build da documentação; `main` protegida e PRs revisados pelo Gemini Code Assist.

## Aviso para a demonstração
A API roda no plano gratuito do Render, que dorme após 15 minutos sem uso e leva cerca de 1 minuto para acordar. Abra o produto alguns minutos antes de apresentar e espere a primeira resposta. Publicação, variáveis, e-mail e backup: [docs/deploy.md](docs/deploy.md).

## Documentação
Site publicado: https://mariaalic3.github.io/foca/. No repositório:
- [docs/problema.md](docs/problema.md), [docs/escopo.md](docs/escopo.md), [docs/decisoes.md](docs/decisoes.md), [docs/arquitetura.md](docs/arquitetura.md), [docs/agentes/](docs/agentes/visao-geral.md) e [docs/seguranca-e-qualidade.md](docs/seguranca-e-qualidade.md)
- [specs/](specs/README.md) (critérios de aceite em EARS, com IDs) e [docs/adr/](docs/adr/) (decisões de arquitetura)

## Quem fez o quê
Cada pessoa é dona de uma fatia completa (banco, API, tela, testes e documentação da sua parte).

| Pessoa | GitHub | O que fez |
|---|---|---|
| Anica Gabrielli Pereira Santos | [@AnicaGabrielli](https://github.com/AnicaGabrielli) | Fundação da API e do banco (schema e migrations), autenticação com Better Auth, segurança transversal, harness (Husky, commitlint), arquivos do CI, e2e base, configuração de deploy, política de privacidade, README e documentação |
| Grazielle Nascimento | [@GrazielleNascimento](https://github.com/GrazielleNascimento) | Front-end base, tarefas e matérias, timer de foco, voz no navegador, vídeo (condicional), publicação (Vercel, Render e GitHub Pages) e configurações do repositório |
| Adrian Cotias | [@AdrianCotias](https://github.com/AdrianCotias) | Núcleo dos agentes (provedor de LLM, framework de tools, loop genérico, logs e limites), Agente Planejador e evals |
| Maria Alice | [@MariaAlic3](https://github.com/MariaAlic3) | Materiais (texto, PDF e áudio), busca nos materiais, resumos e Agente de Conteúdos |

Apresentação e pitch: [preencher: nome da quinta pessoa do time].

---

## Pendências do README (apagar esta seção antes da entrega)
- [ ] Ativar o GitHub Pages (Settings, Pages, Source `GitHub Actions`) e conferir que https://mariaalic3.github.io/foca/ abre; confirmar que a API do Render responde em `/api/v1/health` (Grazi, GRA-11 e GRA-12)
- [ ] Configurar o Brevo no Render (`EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM`) para a recuperação de senha enviar e-mail de verdade ([docs/deploy.md](docs/deploy.md))
- [ ] Link do vídeo de pitch (PIT-05)
- [ ] `docs/demo.gif` (gravar com o produto no ar)
- [ ] Quem tem a dor, evidências e custo da dor, a partir das conversas reais (PIT-01); prints em `docs/evidencias/`
- [ ] Feedback de quem usou (PIT-04)
- [ ] Custo médio por execução do agente (`npm run agent:log`)
- [ ] Nome da quinta pessoa e confirmação do GitHub de cada integrante
- [ ] Majestoso: versão em inglês do README
