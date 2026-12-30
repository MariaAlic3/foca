---
sidebar_position: 4
---

# Arquitetura

## Visão geral
Só a API acessa o banco e os serviços de IA; o front só fala com a API. A API valida a sessão, aplica as regras e é a única porta para o banco, para o LLM e para os serviços de voz, o que mantém as chaves e a segurança no servidor. A exceção é o que roda inteiro no navegador e não usa chave: leitura em voz alta, ditado, gravação de áudio e montagem do vídeo.

```mermaid
flowchart LR
  subgraph Navegador
    W["apps/web na Vercel<br/>React + Vite + TS<br/>Web Speech API, MediaRecorder, canvas"]
  end
  subgraph API["apps/api no Render (Express 5)"]
    M["Middlewares<br/>Better Auth, rate limit, upload, erros"]
    MOD["Módulos<br/>tasks, focus, materials, summaries, audio, agent"]
    LOOP["loop.ts genérico"]
    PL["Agente Planejador"]
    CO["Agente de Conteúdos"]
    PROV["Providers<br/>LLM, STT, TTS (+ fake)"]
  end
  DB[("PostgreSQL no Neon<br/>full-text search")]
  G["Google Gemini<br/>texto e TTS"]
  GQ["Groq<br/>Whisper"]
  D["apps/docs<br/>Docusaurus no GitHub Pages"]
  W -- "/api/v1" --> M --> MOD
  MOD --> LOOP
  LOOP --> PL
  LOOP --> CO
  PL -- "tools (userId da sessão)" --> MOD
  CO -- "tools (userId da sessão)" --> MOD
  MOD --> PROV
  PROV --> G
  PROV --> GQ
  MOD -- Prisma --> DB
```

O site de documentação (apps/docs) é estático e independente: lê docs/ e specs/ no build e é publicado no GitHub Pages (ADR 0005).

## Estrutura do repositório
Os nomes seguem a estrutura sugerida pela rubrica, adaptada ao monorepo.

```
.
├── AGENTS.md                 comandos, convenções e estrutura para agentes de código
├── CLAUDE.md                 só contém @AGENTS.md
├── .agents/
│   ├── skills/               ex.: nova-tool-do-agente
│   └── agents/               subagents, ex.: revisor-de-autorizacao
├── .claude -> .agents        symlink, para o Claude Code ler a pasta
├── .husky/                   pre-commit (lint, type check e Prettier) e commit-msg (commitlint)
├── commitlint.config.mjs     regra de commits: <emoji> tipo(escopo): descrição
├── tools/                    scripts do harness e seus testes (conferência do Prettier no commit, commitlint)
├── .github/
│   ├── workflows/ci.yml      lint, type check, testes, e2e, evals, build da documentação, audit
│   ├── workflows/docs.yml    publica a documentação no GitHub Pages
│   ├── dependabot.yml
│   └── pull_request_template.md
├── apps/
│   ├── web/                  front-end React
│   ├── docs/                 site Docusaurus (só configuração; o conteúdo vem de docs/ e specs/)
│   └── api/                  back-end Node
│       ├── prisma/           schema.prisma e migrations
│       └── src/
│           ├── modules/      tasks, subjects, focus, materials, summaries, audio, video, agent (HTTP)
│           ├── agent/
│           │   ├── loop.ts
│           │   ├── definitions/  planejador.ts, conteudos.ts
│           │   ├── tools/        um arquivo por tool + define-tool.ts + index.ts
│           │   └── prompts/      planejador.md, conteudos.md, resumo.md, roteiro-video.md
│           ├── providers/    llm/, stt/, tts/ (cada um com implementação fake)
│           ├── middlewares/  autenticação, erros, rate limit, upload
│           └── lib/          cliente Prisma, config (env validado com Zod), logger, extração de PDF
├── specs/                    critérios de aceite em EARS
├── evals/                    evals dos agentes com pass/fail
├── e2e/                      testes Playwright
├── docs/                     estes arquivos, agentes/ e adr/
├── .env.example
└── README.md
```

Para criar o symlink: `ln -s .agents .claude`. No Windows, ative o modo de desenvolvedor e rode `git config core.symlinks true` antes de clonar.

## Stack

### Front-end (apps/web)
- React + Vite + TypeScript, Tailwind + shadcn/ui (ícones Lucide), TanStack Query
- APIs do navegador: speechSynthesis (Ouvir), SpeechRecognition (ditado), MediaRecorder (gravar áudio e exportar vídeo), canvas e Web Audio (vídeo), Page Visibility (timer de foco)
- Hospedagem: Vercel, com rewrite de /api para a API no Render, para que os cookies de sessão funcionem no mesmo domínio
- Nunca acessa o banco nem os serviços de IA

### Back-end (apps/api)
- Node LTS + TypeScript + Express 5 + Prisma 7 (fixado) + Zod
- Better Auth com adaptador Prisma
- Upload em memória (sem gravar em disco), com limite de tamanho e checagem do tipo pelo conteúdo
- Extração de texto de PDF no servidor; transcrição de áudio pela Groq; voz natural pelo Gemini TTS
- Hospedagem: Render (dorme após 15 minutos sem tráfego; leva cerca de 1 minuto para voltar)

### Documentação (apps/docs)
- Docusaurus 3.10, Node 20 ou superior, publicado no GitHub Pages

### Banco de dados
- PostgreSQL no Neon (ADR 0003), com full-text search em português para os materiais

## Camadas

Back-end, por módulo:

| Camada | Responsabilidade |
|---|---|
| Routes | Definem os endpoints |
| Controller | Recebe a requisição, valida com Zod e responde. Fino, sem regras de negócio |
| Service | Regras de negócio (inclui SummaryService e ScriptService, que usam structured output) |
| Repository | Acesso ao banco via Prisma, sempre filtrando por userId |
| Agent | Loop, definições dos agentes, tools e prompts. As tools chamam services, nunca o Prisma direto |
| Providers | Chamadas externas (LLM, STT, TTS) atrás de interfaces, com implementação fake |

Front-end, por funcionalidade (src/features/tasks, focus, materials, planner, content, audio, video, voice; mais lib/):

| Camada | Responsabilidade |
|---|---|
| Componentes | Só exibem dados e capturam ações |
| Hooks (ex.: useTasks, useSpeech, useRecorder, useVideoExport) | Orquestram a tela, as APIs do navegador e as chamadas |
| Services | Chamam a API |

A validação no front serve à experiência do usuário; a segurança é garantida pela API.

## Convenções da API
- REST com prefixo /api/v1, documentada com OpenAPI/Swagger
- Erros no formato { "error": { "code": "...", "message": "..." } }
- Códigos HTTP: 400 validação, 401 sem login, 403 sem permissão, 404 não encontrado (inclusive recurso de outro usuário, para não revelar que existe), 413 arquivo grande demais, 415 tipo de arquivo não aceito, 429 limite excedido, 500 erro interno, 503 serviço de IA indisponível (AI_UNAVAILABLE, TRANSCRIPTION_UNAVAILABLE, TTS_UNAVAILABLE)

Rotas previstas:

| Método e rota | Uso |
|---|---|
| /api/v1/auth/* | Better Auth (cadastro, login, sessão) |
| GET, POST /tasks e PATCH, DELETE /tasks/:id | Tarefas |
| GET, POST /subjects | Matérias |
| POST /focus-sessions e PATCH /focus-sessions/:id | Sessões de foco |
| POST /materials/text, /materials/pdf e /materials/audio; GET /materials e /materials/:id; DELETE /materials/:id | Materiais (a exclusão é só pela interface, nunca pelo agente) |
| POST /summaries (materialId); GET /summaries e /summaries/:id | Botão Resumir e lista de resumos |
| GET /audio/:id/wav | Gera a voz natural de um AudioScript sob demanda |
| GET /video-scripts/:id | Roteiro para o modo apresentação e a exportação |
| POST /agent/:agente/runs (planejador ou conteudos) | Envia uma mensagem e recebe a resposta, a proposta ou os conteúdos criados |
| POST /agent/proposals/:id/confirm e /reject | Checkpoint humano do Planejador |
| GET /agent/runs/:id | Execução com as tool calls (usado na defesa pelo log) |

## Banco de dados
- Mudanças de esquema sempre por prisma migrate. A coluna tsvector e o índice GIN entram por SQL na migration (o Prisma trata a coluna como Unsupported) e as buscas usam $queryRaw com template, que é parametrizado
- Operações que precisam acontecer juntas usam prisma.$transaction (ex.: aplicar uma proposta; encerrar uma sessão de foco; salvar um material com seus trechos)
- Tabelas previstas:
  - Better Auth: user, session, account, verification (geradas pela CLI do Better Auth)
  - Subject (matéria), Task (título, matéria, prazo, data planejada, duração estimada, status)
  - FocusSession (início, fim, segundos efetivos, distrações)
  - Material (tipo texto, pdf ou audio; título; matéria; texto completo; nome do arquivo original; páginas ou duração em segundos)
  - MaterialChunk (material, ordem, texto, tsv)
  - Summary (material, título, resumo, pontos-chave, perguntas de revisão)
  - AudioScript (origem, texto final, estilo, caracteres)
  - VideoScript (origem, título, cenas em JSON)
  - AiUsage (contagem diária por pessoa e tipo: resumo, planejador, conteudos, segundos de transcrição, caracteres de TTS)
  - AgentRun (agente, mensagem, status, iterações, tokens, latência, custo estimado, modelo, versão do prompt)
  - ToolCall (execução, iteração, tool, argumentos, resultado ou erro, duração)
  - PlanProposal (execução, itens em JSON, status pendente, aplicada ou rejeitada)
- Todas as tabelas de dados do usuário têm userId e índice por userId; Task também por data planejada e prazo
- Nenhum arquivo binário é guardado no banco

## Datas
Salvas em UTC (timestamptz) e exibidas no fuso do usuário (padrão America/Sao_Paulo). Os agentes recebem a data e o fuso atuais no prompt, para entender "quinta à noite" e "a aula de ontem".

## Interface
- Português do Brasil, pensada para desktop sem quebrar em telas menores
- Abas principais: Tarefas, Foco, Materiais, Planejar e Conteúdos
- Acessibilidade básica: navegação por teclado, contraste adequado, labels em formulários, botões de voz com texto alternativo, player de áudio nativo
- Estados de carregamento e erro claros em toda tela (a API pode levar cerca de 1 minuto para acordar; transcrição e voz natural podem levar alguns segundos)
- Botões de voz, gravação e exportação de vídeo só aparecem quando o navegador suporta a API correspondente

## Ambiente e ferramentas
- Node LTS (20 ou superior) e npm workspaces
- ESLint + Prettier; type check com tsc --noEmit em cada app
- Husky: pre-commit com lint, type check e Prettier nos arquivos do commit; commit-msg com commitlint
- Testes: Vitest (unitários), Supertest (rotas), Playwright (e2e), evals (evals/)
- CI: GitHub Actions em todo PR e na main; Postgres em container para os testes; build da documentação
- Revisão: CodeRabbit comentando nos PRs
- .env.example na raiz e em cada app, sem valores
- Comandos e variáveis documentados no AGENTS.md
