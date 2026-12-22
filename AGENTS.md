# AGENTS.md

Contexto para agentes de código (Claude Code, Gemini, Codex etc.). O CLAUDE.md só importa este arquivo. Se um comando ou convenção mudar, atualize este arquivo no mesmo PR.

## Projeto
Plataforma de Organização de Estudos: to-do, timer de foco, materiais (texto, PDF e áudio transcrito), Agente Planejador, Agente de Conteúdos (resumo, busca, áudio e vídeo) e voz no navegador. Monorepo com npm workspaces. A fonte da verdade é docs/; leia docs/escopo.md, docs/decisoes.md e docs/agentes/visao-geral.md antes de propor mudanças.

## Versão do Node
A versão fica fixada em `.nvmrc` (hoje 26, a LTS). O CI lê esse arquivo e o `engines` dos `package.json` exige a mesma faixa. Use `nvm use` ou `fnm use` antes de rodar. Para subir de versão, mude o `.nvmrc` e o `engines` no mesmo PR.

## Versão do Vite
O Vite é exato (`8.4.2`) em `apps/web`, no `devDependencies` e no `overrides` do `package.json` da raiz, para o `vitest`, o `@tailwindcss/vite` e o `@vitejs/plugin-react` usarem a mesma cópia (a raiz o mantém hoisted). Para atualizar, mude os três no mesmo PR e confira com `npm ls vite` que só existe uma versão.

## Comandos (rodar na raiz)
| Comando | O que faz |
|---|---|
| `npm install` | Instala tudo (workspaces) |
| `npm run dev` | Sobe o web (Vite). A api sobe à parte com `npm run dev:api`, em outro terminal |
| `npm run dev:api` | Sobe só a api (lê o `.env` da raiz) |
| `npm run lint` | ESLint em todos os apps |
| `npm run typecheck` | `tsc --noEmit` em todos os apps |
| `npm test` | Vitest (unitários e Supertest) e os testes das ferramentas (commitlint) |
| `npm run format` | Prettier em todo o código (o pre-commit só confere os arquivos do commit) |
| `npm run format:check` | Confere o Prettier sem alterar arquivos |
| `npm run test:e2e` | Playwright: roda `test:e2e:mock` (front com mock, `apps/web/e2e`) e `test:e2e:real` (API e banco reais, `e2e/`). AI_PROVIDER, STT_PROVIDER e TTS_PROVIDER iguais a fake |
| `npm run test:e2e:real` | Só os e2e da pilha real. Precisa de `E2E_DATABASE_URL` (banco só de testes; veja a seção e2e) |
| `npm run evals` | Evals dos dois agentes com os provedores reais (precisa de GEMINI_API_KEY, o provedor de texto padrão) |
| `npm run db:migrate` | `prisma migrate dev` em apps/api |
| `npm run db:migrate:deploy` | `prisma migrate deploy` (CI e produção) |
| `npm run db:studio` | Prisma Studio |
| `npm run secrets:check` | Guarda de segredos (spec GSE): procura chaves, URLs de banco com senha e arquivos `.env` nos arquivos versionados. O `pre-commit` roda a mesma checagem nos arquivos do commit |
| `npm run audit:ci` | Auditoria de dependências (bloqueia aviso alto ou crítico fora de `tools/audit-allowlist.json`) |
| `npm run db:seed` | Dados de demonstração (usuário `usuario-demo`; não roda em produção; pode repetir) |
| `npm run agent:log -- <runId>` | Mostra uma execução de agente passo a passo (precisa de `DATABASE_URL`) |
| `npm run agent:purge` | Apaga execuções de agente com mais de 30 dias (retenção); rodar periodicamente |
| `npm run docs:dev` | Site da documentação em modo desenvolvimento (Docusaurus) |
| `npm run docs:build` | Gera o site; falha se houver link quebrado |

Antes de abrir PR: `npm run lint && npm run typecheck && npm test`. O Husky roda no `pre-commit` a guarda de segredos, lint, type check e a conferência do Prettier nos arquivos do commit; no `commit-msg`, roda o commitlint (`commitlint.config.mjs`). Se o `pre-commit` reclamar do Prettier, rode `npm run format` e faça `git add` de novo. Nunca use `--no-verify`.

## Fluxo de Git (GitHub Flow)
- Antes de codar uma feature ou correção, crie uma branch a partir da `main` atualizada. Nunca faça código ou commit direto na `main`.
- Nome da branch: `tipo/issue-numero-descricao`. Ex.: `feature/issue-123-add-study-timer`, `fix/issue-45-calendar-date-bug`. Sem issue, use `feature/descricao`.
- Uma branch por funcionalidade. Commits seguem o padrão da seção Convenções.
- Ao terminar, rode `npm run lint && npm run typecheck && npm test`, faça push da branch e abra um Pull Request para a `main`, usando o template e citando os IDs da spec.
- Nunca faça merge direto na `main` (ela é protegida). O merge é feito por mim, após a revisão do PR.
- Pode criar branch, commitar, fazer push e abrir PR sem pedir permissão.

## CI e revisão por agente
- O CI (`.github/workflows/ci.yml`) tem os jobs `quality`, `e2e`, `audit`, `docs` e `evals` (só em PR que mexe nos agentes, `tools/evals-relevantes.mjs`, para poupar a cota do Gemini). Os quatro primeiros são obrigatórios para o merge; reproduza localmente com os comandos da tabela acima.
- Aviso do `npm audit` que não dá para corrigir só entra em `tools/audit-allowlist.json` com motivo e data de validade.
- O Gemini Code Assist comenta em cada PR (regras em `.gemini/styleguide.md`). Responda cada comentário: corrija em **commit novo** e cite o hash na resposta, ou explique por que discorda. Nada de force push para sumir com comentário. Para nova revisão, comente `/gemini review`. Detalhes em specs/ANI-04-ci-e-protecao.md.
- Proteção da main, secret scanning e secrets do GitHub são configurados pela dona do repositório.

## Estrutura
- apps/web: React + Vite + TS, por funcionalidade em src/features/ (components, hooks, services, types); código compartilhado em src/lib/ (api, datas, layout, ui do shadcn, mocks), conforme docs/arquitetura.md. Os testes ficam ao lado do código e começam com o ID do critério.
- apps/api: Express 5 + Prisma 7 + Zod, por módulo em src/modules/ (routes, controller, service, repository, schemas)
- apps/api/src/agent: loop.ts (genérico), definitions/ (planejador.ts, conteudos.ts), tools/ (um arquivo por tool), prompts/
- e2e/: Playwright da pilha real (playwright.config.ts, support/ com fixtures, trava do banco e limpeza, tests/ com os specs). Os e2e do front com mock ficam em apps/web/e2e
- apps/api/src/providers: llm/, stt/, tts/, cada um com implementação fake
- evals/: runner (`run.ts`), `casos/` por agente, `fixtures.ts` com os dados fixos e `executar.ts` (um executor por agente). O `executar.test.ts` roda no `npm test` com o provedor fake. Guia em docs/agentes/evals.md
- apps/docs: Docusaurus; só configuração, o conteúdo vem de docs/ e specs/
- specs/: critérios de aceite em EARS com IDs
- evals/, e2e/, docs/ (inclui agentes/ e adr/)

## Como a API funciona (apps/api)
- `src/app.ts` monta o Express (`createApp`, sem abrir porta, usado nos testes); `src/server.ts` só lê a config e escuta a porta. Prefixo `/api/v1`.
- Config em `src/lib/config.ts`: `loadConfig(env)` valida as variáveis com Zod e a API não sobe se estiverem inválidas. Variável nova entra no schema, no `.env.example` da raiz e no de `apps/api`. `DATABASE_URL` e `BETTER_AUTH_*` são obrigatórias em produção; em desenvolvimento a API só sobe com `DATABASE_URL` (o login precisa do banco) e usa um segredo local se `BETTER_AUTH_SECRET` faltar.
- Erros: lance `AppError` ou suas subclasses (`ValidationError` 400, `UnauthorizedError` 401, `ForbiddenError` 403, `NotFoundError` 404) de `src/lib/errors.ts`. O `middlewares/error-handler.ts` converte para `{ "error": { "code", "message" } }`; erro inesperado vira 500 genérico e o detalhe fica só no log.
- Autenticação: rotas privadas usam o `requireAuth` de `middlewares/require-auth.ts` e leem o usuário com `currentUser(req).id`. Nunca leia userId do corpo ou da URL. Em testes, `NODE_ENV=test` aceita o cabeçalho `x-test-user-id` (fora de teste ele é ignorado); a sessão real é a do Better Auth (`lib/auth.ts`), ligada pelo `auth` do `createApp`: ele monta `/api/v1/auth/*` (cadastro, login, sair, sessão) e o `requireAuth` lê o cookie. Testes com sessão real: `buildAuthTestApp()` (Better Auth de verdade, banco em memória).
- Front e autenticação: o front usa só o `clienteDeAuth` (`apps/web/src/features/auth/services/clienteDeAuth.ts`, `createAuthClient` com `basePath: '/api/v1/auth'`) por meio de `useSessao` e `acesso.ts`. Cookie de sessão httpOnly, SameSite=Lax e Secure em produção; funciona porque o front fala com `/api` no mesmo domínio (rewrite da Vercel; no dev, o proxy do Vite). O CORS da API só libera `WEB_ORIGIN`, com cookies. Senha de 8 a 128 caracteres.
- Recuperação de senha (spec `specs/SES-recuperacao-de-senha.md`): `createAuth(config, database, email, logger?)` liga `sendResetPassword` do Better Auth ao `EmailProvider` de `src/providers/email/` (`createEmailProvider(config, logger)`, por `EMAIL_PROVIDER`: `brevo`, `log` (padrão, só desenvolvimento) ou `fake` (testes; `buildAuthTestApp()` devolve o `email` com os e-mails enviados)). O link vale 1 hora e volta ao `WEB_ORIGIN` com `?token=`; sem `EMAIL_PROVIDER=brevo`, `EMAIL_API_KEY` e `EMAIL_FROM` em produção nenhum e-mail sai e o link nunca vai para o log. O envio não é aguardado (não revela quem tem conta). Nunca logue o corpo do e-mail nem o erro cru do provedor. No front, `CampoDeSenha` (mostrar e ocultar) serve a todo campo de senha e `PortaoDeSessao` trata os modos `esqueci` e `redefinir`.
- Segurança transversal (ANI-07): helmet e rate limit já estão no `createApp`. Rota que gasta IA ou processa arquivo usa `router.use('/recurso', requireAuth, criarLimiteDeUsoPesado())` (`middlewares/rate-limit.ts`). Documente cada rota com `docs.registrar(...)` (`lib/openapi.ts`; interface em `/api/v1/docs`, JSON em `/api/v1/openapi.json`). Todo módulo novo chama `testarIsolamentoEntreUsuarios` (`test/autorizacao.ts`) no seu teste. Em produção, `TRUST_PROXY=2`.
- Módulo novo: crie `src/modules/<nome>/` com routes, controller, service, repository e schemas (copie `modules/tasks/`, o modelo de camadas) e registre o router em `src/modules/index.ts`.
- IA de texto: use a interface `LlmProvider` de `src/providers/llm/` (`createLlmProvider(config)`). Em teste, `FakeLlmProvider` com fila de respostas (`step.text`, `step.toolCalls`, `step.json`, `step.invalidJson`, `step.error`). Falha do provedor é `AiUnavailableError` (503 `AI_UNAVAILABLE`). Guia em docs/agentes/visao-geral.md.
- Tools dos agentes (`src/agent/tools/`): crie com `defineTool({ name, description, parameters: z.object(...), execute(args, ctx) })` de `define-tool.ts` (siga a skill nova-tool-do-agente). `ctx` tem `userId` (da sessão), `services`, `signal` e `logger`; `defineTool` recusa nome fora de snake_case e parâmetro `userId`. O loop usa `toDeclaration(tool)` (Zod para JSON Schema, enviado ao modelo) e `executeTool(tools, call, ctx)`, que nunca lança: devolve `{ ok: true, data }` ou `{ ok: false, error: { code, message } }` (`VALIDATION_ERROR`, `TOOL_NOT_FOUND`, `ABORTED`, `INTERNAL_ERROR`, ou o `code` de um `AppError` lançado pela tool, como `NOT_FOUND`). Retorno acima de `TOOL_RESULT_MAX_CHARS` (20000) é cortado e marcado com `truncated: true`. Texto escrito por pessoas (resumos, materiais, transcrições) volta ao modelo embrulhado por `conteudoDoUsuario(texto)` (`<conteudo_do_usuario>...</conteudo_do_usuario>`), nunca cru.
- Services das tools (HOM-05): a tool não importa o service concreto, ela lê de `ctx.services` pela interface de `agent/tools/servicos.ts` (`obterServico<T>(ctx, 'tasks')`). `ctx.services.tasks` cumpre `TarefasParaTools` (o `TasksService.buscar` já cumpre); `ctx.services.focus` precisa cumprir `FocoParaTools.resumoPorDia(userId, de, ate)` (GRA-05: sessões do usuário agrupadas pelo dia de Brasília em que começaram, `de` e `ate` em AAAA-MM-DD inclusivos). Dias de período (`AAAA-MM-DD` em Brasília) viram instantes UTC com `inicioDoDia` e `inicioDoDiaSeguinte` de `src/lib/periodo.ts`.
- Loop dos agentes (`src/agent/loop.ts`): `runAgent(agent, input, ctx, { llm, runs, toolCalls, config })` com `AgentDefinition` de `agent/types.ts`. Para em resposta final (`completed`), 3 erros de tool seguidos (`tool_errors`), tool de `stopOn` com sucesso, `maxIterations` (`max_iterations`) ou timeout total `AGENT_TIMEOUT_MS` (`failed`, devolve mensagem). Falha do provedor finaliza a execução como `failed` e relança `AiUnavailableError` (503). Cada execução grava `AgentRun` e `ToolCall` pelos repositories de `src/agent/runs/` (tokens, latência, custo estimado por `AI_PRICE_*`, modelo, versão do prompt, argumentos, resultado ou erro, duração). Retenção de 30 dias por `apagarAntigas` (`npm run agent:purge`). Teste com `FakeLlmProvider` e `criarBancoDeTeste()` (ver `agent/loop.test.ts`).
- Limites diários (HOM-04): antes de gastar cota de IA (resumo, Planejador, Conteúdos, transcrição, voz natural), chame `usage.consume(userId, tipo, quantidade?)` de `src/modules/usage/`. Dependa da interface `UsageGate` (nos testes, `usageSemLimite` ou o serviço real com o banco de teste) e monte o real com `createUsageService(prisma, config)`. Tipos: `resumo`, `planejador`, `conteudos` (1 por execução), `segundos_transcricao` e `caracteres_tts` (informe a quantidade). `consume` devolve também o `dia` gravado: se a operação falhar depois, estorne com `usage.devolver(userId, tipo, quantidade, dia)` (nunca deixa o total negativo; o `dia` faz o estorno cair no dia certo se passou da meia-noite). A transcrição usa `usage.verificar(userId, tipo)` antes (recusa se o saldo do dia acabou) e `usage.registrar(userId, tipo, quantidade)` depois, com a quantidade real (soma mesmo passando do limite e ignora 0). `registrar` não pode usar o `consume`, que recusa sem gravar e deixaria o último áudio do dia sem contagem. Passou do limite: lança `DailyLimitError` (429 `DAILY_LIMIT_REACHED`, a mensagem diz quando reinicia) e não consome nada; não trate o erro, o handler responde. O dia vale em America/Sao_Paulo (zera 03:00 UTC). Limites nas variáveis `PLANNER_DAILY_LIMIT`, `CONTENT_DAILY_LIMIT`, `SUMMARY_DAILY_LIMIT`, `TRANSCRIPTION_DAILY_SECONDS` e `TTS_DAILY_CHARS` (0 desliga o recurso). A checagem é atômica em uma única instrução SQL: não reimplemente com "ler e depois gravar".
- Banco (Prisma 7, fixado: nunca 8): o esquema único está em `apps/api/prisma/schema.prisma` e **só a Anica altera** (migrations incluídas); precisou de mudança, abra um card pequeno para ela. O cliente é gerado em `src/generated/prisma` (fora do Git) pelo `postinstall`; se faltar, rode `npx prisma generate -w apps/api`. Use `createPrismaClient(url)` de `src/lib/prisma.ts` e só nos repositories. `userId` de toda tabela de dados tem chave estrangeira para `User` com exclusão em cascata (excluir a conta exclui os dados). `User`, `Session`, `Account` e `Verification` são do Better Auth: não renomeie campos.
- Banco de desenvolvimento no Neon: a branch `production` do projeto é a do produto no ar e **ninguém roda seed nem migration manual nela** (a migration chega pelo deploy, ANI-06). Cada pessoa trabalha na própria branch: `neon checkout <seu-nome> --create` (instale com `npm i -g neon@latest` e faça `neon login`). O comando grava `DATABASE_URL`, `DATABASE_URL_UNPOOLED` e outras em `.env.local` e o `.neon` guarda a branch atual; os dois ficam fora do Git e nunca se compartilham. O Prisma CLI e o seed usam `DATABASE_URL_UNPOOLED` (o pooler não serve para migrations) e a API usa `DATABASE_URL`. Branch `dev` compartilhada: já criada, com migration e seed aplicados.
- Banco local sem Neon: aponte `DATABASE_URL` (no `.env` da raiz) para um Postgres seu ou, com Docker, `docker run --name estudos-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 -d postgres:17` com `DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres`. Depois `npm run db:migrate` e `npm run db:seed`.
- Transcrição de áudio: use a interface `SttProvider` de `src/providers/stt/` (`createSttProvider(config)`, por `STT_PROVIDER`). Em teste, `FakeSttProvider` com fila (`step.text(texto, segundos)`, `step.error()`). Falha do provedor é `TranscriptionUnavailableError` (503 `TRANSCRIPTION_UNAVAILABLE`). A rota `POST /materials/audio` só é registrada se houver provedor (sem `GROQ_API_KEY` em desenvolvimento a API avisa no log). O limite diário usa `usage.verificar` antes e `usage.registrar` depois (spec MAR-03).
- PDF: `POST /materials/pdf` reaproveita o `createUpload` (5 MB, assinatura `%PDF-`) e o extrator `lib/pdf.ts` (`extrairTextoDePdf`, biblioteca `unpdf`, até 30 páginas). Erros: 413 `FILE_TOO_LARGE`, 415 `UNSUPPORTED_FILE_TYPE`, 400 `INVALID_PDF` e 400 `NO_EXTRACTABLE_TEXT`. Não gasta cota de IA. Nos testes, `montarPdf([...])` de `src/test/pdf.ts` monta um PDF em memória (spec MAR-02).
- Upload de arquivo: `createUpload({ campo, limiteBytes, formatos })` de `src/middlewares/upload.ts` lê um arquivo só em memória e confere o tipo pelos bytes iniciais (413 grande demais, 415 formato não aceito, 400 sem arquivo). Coloque depois do `requireAuth` e leia o arquivo com `arquivoEnviado(req)`. Reaproveite para o PDF.
- Busca nos materiais: `MaterialChunk.tsv` é coluna gerada pelo banco (`to_tsvector('portuguese', texto)`), com índice GIN, criada por SQL na migration. O Prisma não a enxerga nas consultas normais: use `$queryRaw` em template (parametrizado). Ao gerar uma migration nova com `migrate dev`, confira no SQL que a coluna `tsv` continua `GENERATED ALWAYS AS ... STORED`.
- Resumos (MAR-06): `SummaryService.gerar(userId, input, signal?)` (`modules/summaries/summary.service.ts`) é o único ponto que pede resumo ao modelo. Monte-o sempre com `createSummaryService(prisma, { llm, usage, config, logger })` (`summaries.routes.ts`): a rota `POST /summaries` e a tool `gerar_resumo` (que o lê de `ctx.services.summaries`, interface `ResumosParaTools`) usam o mesmo. Ele chama `usage.consume` depois das validações (404 e 400) e `devolver` se algo falhar até o salvar, inclusive cancelamento pelo `signal`. O prompt fica em `agent/prompts/resumo.md` (versão na primeira linha) e o script `build` o copia para o `dist/`. `LlmProvider` entra em `createApp({ llm })` e `buildTestApp(env, prisma, { llm })`; Tempos limite (LLM-01): cada chamada ao Gemini tem `AI_CALL_TIMEOUT_MS` (60 s) e o pedido de resumo inteiro tem `SUMMARY_TIMEOUT_MS` (80 s), combinado com o `signal` de quem chamou; estourou ou cancelou, não salva e devolve o uso. O Gemini é chamado com uma tentativa só e a API não repete em 503 ou 429. A causa de cada falha vai ao log por `descreverCausa` (`lib/log-seguro.ts`), sem texto do material nem segredos: nunca logue o `cause` cru de um `AiUnavailableError`. Sem `GEMINI_API_KEY` em desenvolvimento a API sobe só com aviso no log: `GET /summaries` segue funcionando e `POST /summaries` responde 503 `AI_UNAVAILABLE` sem consumir uso.
- Agente de Conteúdos (MAR-07): `POST /agent/conteudos/runs` (`AgentService.executarConteudos`, `modules/agent/`) roda `criarConteudos(config)` (`agent/definitions/conteudos.ts`, prompt `conteudos-v2`) com `listar_materiais`, `ler_material`, `buscar_nos_materiais`, `gerar_resumo` e `preparar_audio` (CON-03), e lê `ctx.services.materials`, `ctx.services.summaries` (o mesmo `createSummaryService` da rota de resumos) e `ctx.services.audios` (`createAudioScriptService`, que só salva o texto do áudio; o limite `caracteres_tts` é gasto pela rota `GET /audio/:id/wav`, AV-04). Gasta 1 uso de `conteudos` (429 antes de chamar o modelo, estornado em falha) e devolve os resumos e áudios criados como `artifacts`. Sem `stopOn`. `gerar_roteiro_video` (CON-04) está pendente; limites conhecidos nas decisões 65 e 66 de docs/decisoes.md. Testes em `modules/agent/conteudos.test.ts`.
- e2e (pilha real): `e2e/` na raiz (spec `specs/ANI-08-e2e.md`). Sobe API (porta 3100) e front (5175) contra o Postgres de `E2E_DATABASE_URL`, que **apaga contas de teste**: nunca aponte para a `DATABASE_URL` do dia a dia nem para a branch `production` do Neon (a trava em `e2e/support/ambiente.ts` recusa bancos remotos sem "test" ou "e2e" no nome). Com `AI_PROVIDER=fake` a API segue o roteiro de `providers/llm/fake-roteiro.ts` (HOM-09; ao mudar uma tool do Planejador ou o formato da proposta, ajuste o roteiro e o `e2e/tests/planejador.spec.ts`). Importe `test` e `expect` de `e2e/support/fixtures.ts`, use `logar()` (entra pela API, sem tela) e o e-mail `e2e-*@exemplo.test` de `novoUsuario()`, que é o único que a limpeza apaga. Banco local: `docker run --name estudos-pg-e2e -e POSTGRES_PASSWORD=postgres -p 5433:5432 -d postgres:17` e `E2E_DATABASE_URL=postgresql://postgres:postgres@localhost:5433/postgres`.
- Testes de rota: use `buildTestApp()` e `como(app, 'u1')` de `src/test/helpers.ts`; nome do teste começa com o ID do critério. Rotas que usam o banco: `criarBancoDeTeste()` de `src/test/banco.ts` sobe um Postgres em memória (PGlite + pglite-socket) com as migrations aplicadas e entrega um `PrismaClient` real; passe-o a `buildTestApp({}, banco.prisma)` e chame `banco.limpar()` no `beforeEach`. Sem Docker e sem banco externo.

## Convenções
- TypeScript strict. Sem `any` sem justificativa em comentário.
- Controller fino: valida com Zod e chama o service. Regras no service. Prisma só no repository.
- Toda consulta a dados do usuário filtra por userId; recurso de outro usuário responde 404.
- Erros no formato `{ "error": { "code", "message" } }`, sem detalhes internos.
- Datas em UTC no banco; exibição em America/Sao_Paulo por padrão.
- Tools dos agentes: userId vem de ctx, nunca dos argumentos; schema Zod; nunca lançam erro para o loop. Use a skill nova-tool-do-agente.
- Agente Planejador só altera dados por proposta confirmada. Agente de Conteúdos só cria conteúdo novo.
- PDFs e áudios são processados em memória e descartados; nenhum arquivo binário vai para o banco.
- Docs em .md com front matter sidebar_position; .md é lido como CommonMark, então não use JSX nem MDX.
- Prompts só em apps/api/src/agent/prompts/, com versão no topo.
- Todo teste que valida um critério começa o nome com o ID (ex.: `TAR-04: ...`).
- Commits no padrão https://github.com/iuricode/padroes-de-commits. Mensagens em inglês, pequenas, um assunto por commit. Regra completa abaixo.
  - Formato: `<emoji> tipo(escopo): descrição`. O escopo é opcional (ex.: `auth`, `api`). Use `!` antes dos dois pontos para mudança que quebra compatibilidade (`feat(api)!: ...`). A descrição é curta (a primeira linha deve ter poucas palavras), no imperativo e em inglês. Detalhes vão no corpo; referências (ex.: `Refs #133`) vão no rodapé. Links completos, sem encurtadores.
  - O emoji pode ser o caractere ou o código (`:sparkles:`). Use o tipo que combina com o conteúdo do commit. O hook `commit-msg` recusa emoji que não combina com o tipo, tipo fora da lista, primeira linha com mais de 72 caracteres, descrição com acento (precisa ser em inglês), ponto final e escopo em maiúsculas. Commits de merge do Git (`Merge ...`) passam como estão.
  - Tipos e emojis:
    - `feat` ✨ nova funcionalidade (💄 para estilo de interface)
    - `fix` 🐛 correção de bug
    - `docs` 📚 documentação (💡 para comentários)
    - `test` 🧪 testes (✅ adicionar teste, 🤡 mocks)
    - `build` 📦 build e dependências (➕ adicionar, ➖ remover dependência)
    - `perf` ⚡ desempenho
    - `style` 👌 formatação e ajustes de code review, sem mudar lógica
    - `refactor` ♻️ refatoração sem mudar comportamento
    - `chore` 🔧 configuração e tarefas (🙈 .gitignore, 🚚 mover ou renomear)
    - `ci` 🧱 integração contínua e infraestrutura
    - `raw` 🗃️ dados, parâmetros e arquivos de configuração
    - `cleanup` 🧹 limpeza de código comentado ou sobras
    - `remove` 🗑️ remoção de arquivos, pastas ou funcionalidades obsoletas
    - `init` 🎉 commit inicial
    - `revert` 💥 reversão de commit anterior
    - `security` 🔒 correções de segurança
  - Exemplos:
    - `✨ feat(tasks): add task creation endpoint`
    - `🐛 fix(timer): reset focus timer on pause`
- Main protegida. Detalhes do fluxo na seção Fluxo de Git.
- Interface em português do Brasil. Não usar o caractere travessão em textos.

## Nunca
- Chamar o LLM ou guardar chaves no front-end
- Commitar .env ou segredos (chaves só no `.env` da raiz; o `.env.example` fica sempre com valores vazios; o `pre-commit` e o CI recusam o resto, `tools/secret-scan.mjs`)
- Montar SQL concatenando texto
- Criar tool que exclua dados ou que altere dados sem passar por proposta confirmada
- Chamar Groq ou Gemini fora de apps/api/src/providers
- Adicionar serviço ou dependência paga
- Atualizar o Prisma para a versão 8 (o adaptador do Better Auth não suporta)
- Subir o Zod só em um app: a versão é exata (`4.6.7`) em `apps/api`, `apps/web` e no `overrides` do `package.json` da raiz. Para atualizar, mude os três no mesmo PR

## Mock da API para o front
- Para rodar o front sem o back: copie `apps/web/.env.example` para `apps/web/.env.local` e defina `VITE_USAR_MOCK=true`. Depois, `npm run dev`.
- O mock usa MSW no navegador (`apps/web/src/lib/mocks/`). Os handlers ficam em `handlers.ts` e devolvem o mesmo formato do contrato da spec, inclusive o erro padrão `{ "error": { "code", "message" } }`.
- Cada tela que consome um endpoint acrescenta o handler dele no mesmo PR. Requisição sem handler segue para a rede.
- Os testes unitários simulam o `fetch` direto; o MSW é só para o desenvolvimento no navegador.
- Toda a aplicação fica atrás do login (`PortaoDeSessao`). Enquanto a autenticação real (ANI-05) não existe, rode com `VITE_USAR_MOCK=true`: o mock também simula o cadastro, o login e a sessão (`lib/mocks/auth.ts`, guarda no localStorage). As rotas de autenticação do mock usam o formato de erro nativo do Better Auth (`{ code, message }`), porque o cliente dele exige; as demais rotas seguem o erro padrão. Quando a API real entrar, remova `handlersDeAuth` de `handlers.ts`. Os e2e do front sobem o dev server com o mock ligado, na porta 5174.
- Materiais e resumos (MAR-06): `lib/mocks/materiais.ts` guarda no localStorage por pessoa e, sem dados, começa com dois materiais de exemplo. O título do material dispara o erro do `POST /summaries`: "limite" (429 `DAILY_LIMIT_REACHED`), "muitas" (429 `RATE_LIMITED`) e "fora" (503 `AI_UNAVAILABLE`).
- Envio de materiais (MAR-04): o mock também responde `POST /materials/text`, `/audio` e `/pdf` (cria só o material, sem guardar texto nem arquivo; título vazio usa o nome do arquivo) e `DELETE /materials/:id` (204, ou 404 se não existir). Erros de envio (413, 415, 429, 503...) são testados nos unitários com `fetch` simulado, não por gatilho no mock. O front guarda a confirmação do aviso de privacidade em `localStorage` (`foca-aviso-envio:<idDaPessoa>`), sem tocar no banco.
- Gravação de áudio (MAR-04): `GravadorDeAudio` (`features/materials/components`) grava com `useGravador` (MediaRecorder, webm ou ogg com opus a 32 kbps, 60 minutos, corte por tamanho em 25 MiB menos 512 KiB; constantes em `services/gravacao.ts`) e envia pelo mesmo `enviarArquivo('audio', ...)` do arquivo: nenhuma rota nova. O gravador só aparece depois do aviso de privacidade. A trava de saída (`lib/saida/travaDeSaida.ts`, `useTravaDeSaida`) pede confirmação ao fechar a página e no botão Sair enquanto houver gravação não enviada; use-a em qualquer tela com trabalho que se perderia. Nos testes, `instalarGravador()` de `src/test/gravador.ts` simula microfone e MediaRecorder; no e2e, o Chromium usa o microfone falso (`playwright.config.ts`).
- Planejador (HOM-08): `lib/mocks/planejador.ts` guarda runs e propostas na memória. A mensagem dispara o estado: "limite" (429 `DAILY_LIMIT_REACHED`), "fora" (503 `AI_UNAVAILABLE`), "erro" (`tool_errors`), "como estou" ou "foco" (resposta sem proposta); qualquer outra devolve uma proposta com um item novo e um reagendamento.
- Aba Conteúdos (MAR-09): `lib/mocks/conteudos.ts` responde `POST /agent/conteudos/runs`. A mensagem dispara o estado: "limite" (429 `DAILY_LIMIT_REACHED`), "fora" (503 `AI_UNAVAILABLE`), "erro" (`tool_errors`), "áudio" (resumo e áudio como artifacts), "resum" (só o resumo) e qualquer outra (resposta em texto). O resumo criado vai para o mesmo armazenamento de `lib/mocks/materiais.ts`, então aparece na lista de resumos; o áudio toca pelo mock de `GET /audio/:id/wav`. O front reaproveita `ItemDeMaterial` (sem Excluir), `ResumoExibido`, `NaturalVoicePlayer` e `ListenButton`.
- `public/mockServiceWorker.js` é gerado por `npx msw init public --save` e não é editado à mão.

## Variáveis de ambiente
Listadas em .env.example (raiz) e em cada app. Principais: DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL, WEB_ORIGIN, AI_PROVIDER (`gemini` por padrão; `groq` ou `fake`), AI_MODEL, GEMINI_API_KEY (texto e voz natural), GROQ_API_KEY (transcrição e texto alternativo), STT_PROVIDER, STT_MODEL, TTS_PROVIDER, TTS_MODEL, TTS_VOICE, EMAIL_PROVIDER, EMAIL_API_KEY, EMAIL_FROM, FEATURE_VIDEO, limites dos agentes e de uso (lista completa em docs/agentes/visao-geral.md), SENTRY_DSN.

## Skills e subagents (.agents/, ligada a .claude por symlink)
- skills/nova-tool-do-agente: passo a passo para criar uma tool com schema, testes, eval e docs
- skills/corrigir-testes-do-ci: reproduz na versão de Node do CI e corrige testes que passam local e quebram na pipeline
- agents/revisor-de-autorizacao: revisa as mudanças procurando falhas de autorização, validação e exposição de erros
- Fonte única: `.agents/skills/` e `.agents/agents/` são versionados. Não criar cópias em `.claude/`.
- `.claude/skills` é um link local (junction no Windows, symlink no Linux/Mac) para `.agents/skills`. Está no .gitignore e cada pessoa recria o link ao clonar: Windows `New-Item -ItemType Junction -Path .claude\skills -Target .agents\skills`; Linux/Mac `ln -s ../.agents/skills .claude/skills`.
- `skills-lock.json` (raiz) é versionado e fixa a versão das skills instaladas com `npx skills add`. Ao instalar uma skill nova, use `--agent claude-code` sem `-g` para instalar no projeto.
- `.claude/settings.local.json` é pessoal e está no .gitignore; `.claude/settings.json`, se existir, é compartilhado.
