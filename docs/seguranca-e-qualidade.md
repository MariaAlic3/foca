---
sidebar_position: 6
---

# Segurança e qualidade

Nenhuma arquitetura garante segurança, velocidade ou disponibilidade sozinha. Esta base elimina os erros mais comuns; o resultado depende de testes, revisão e monitoramento.

## Segurança (obrigatório)
- Middleware de autenticação em todas as rotas privadas
- Autorização em toda consulta: sempre filtrar pelo usuário logado (where: { userId }); recurso de outro usuário responde 404
- Testes que tentam acessar dados de outro usuário e confirmam o bloqueio
- Validação com Zod em todas as entradas, inclusive argumentos de tools do agente
- Rate limiting nas rotas de materiais, resumo, áudio e dos agentes, além dos limites diários por pessoa
- Uploads (PDF e áudio): limite de tamanho, checagem do tipo pelo conteúdo do arquivo (assinatura, ex.: %PDF) e não só pela extensão, processamento em memória, arquivo descartado depois de virar texto
- Texto extraído de PDF e transcrições são tratados como entrada não confiável: nunca viram HTML sem escapar, e chegam aos agentes entre delimitadores
- CORS restrito ao domínio do front-end
- Segredos apenas em variáveis de ambiente e nos GitHub Secrets, nunca no repositório; .env.example sem valores. A guarda `tools/secret-scan.mjs` (spec GSE) recusa no pre-commit e no CI chaves, URLs de banco com senha e arquivos `.env`
- Erros sem expor detalhes internos ao cliente
- Revisar cada rota usando o OWASP Top 10 como checklist (subagent revisor-de-autorizacao ajuda)
- npm audit no CI e Dependabot ativo
- Prisma usa consultas parametrizadas; não montar SQL concatenando texto

## Segurança dos agentes
- userId sempre vem da sessão, nunca do modelo
- Lista fechada de tools por agente; nenhuma tool de exclusão
- Planejador: alteração só por proposta e confirmação humana
- Agente de Conteúdos: só cria conteúdo novo; nunca altera nem exclui
- Conteúdo lido por tools é dado: delimitadores e regra no prompt de sistema. O risco é maior nos materiais, que podem vir de PDFs e áudios de terceiros
- Testes de prompt injection automatizados (evals P5 e C5 e testes unitários com provedor fake)
- Limite de iterações, timeout e limites diários por agente, por resumo, por segundos de transcrição e por caracteres de voz natural
- Detalhes em agentes/visao-geral.md

## Testes
| Tipo | Ferramenta | O que cobre |
|---|---|---|
| Unitário | Vitest | Services, tools, loop com provedor fake, hooks do front (voz, gravação, exportação de vídeo com as APIs do navegador simuladas) |
| Rotas | Supertest | Endpoints, casos de erro e autorização |
| e2e | Playwright | Fluxos centrais no navegador: cadastro e login, tarefas, timer, envio de material, resumo, Planejador com confirmação, Agente de Conteúdos com áudio |
| Evals | Vitest em evals/ | Comportamento dos dois agentes com o modelo real (agentes/evals.md) |

- O nome de cada teste e2e, teste de rota e eval começa com o ID do critério que valida (ex.: `TAR-04: bloqueia tarefa de outro usuário`)
- e2e usam AI_PROVIDER, STT_PROVIDER e TTS_PROVIDER iguais a fake, para serem determinísticos e não gastarem cota
- Testes de autorização obrigatórios em todo módulo novo

## Harness e CI
- Husky: pre-commit com lint, type check e Prettier nos arquivos do commit; commit-msg com commitlint (regra determinística de commits da rubrica)
- GitHub Actions em todo PR e na main: lint, type check, testes, e2e, build da documentação, evals (só em PR) e npm audit
- Publicação da documentação no GitHub Pages a cada push na main que mexa em docs/, specs/ ou apps/docs/
- Postgres em container no CI
- Main protegida: merge só por PR, com CI verde e sem push direto
- Gemini Code Assist revisando cada PR; comentários respondidos em commits seguintes
- Scan de segredos: secret scanning e push protection do GitHub (gratuitos em repositório público; confirmar ao ativar)

## Desempenho
- Estados de carregamento claros
- Cache no front com TanStack Query
- Índices no banco para as consultas frequentes
- Paginação quando as listas crescerem

## Confiabilidade
- Monitoramento de erros com Sentry (plano gratuito; confirmar limites)
- Backup: exportação manual periódica com pg_dump, documentada no README, além da restauração de 6 horas do Neon
- Limites aceitos do plano gratuito: o Render dorme sem uso e leva cerca de 1 minuto para voltar. Antes do Demo Day, abrir o produto alguns minutos antes para acordar a API.
- Gemini TTS está em preview: se falhar, a interface oferece a leitura do navegador (AV-03)
- Transcrição e voz natural podem demorar: o upload responde com progresso, e uploads grandes têm timeout próprio

## Privacidade (LGPD)
A política completa, para quem usa o produto, está em [Política de privacidade](./privacidade.md). Os itens abaixo são as regras que a equipe segue.
- Política de privacidade simples informando os dados coletados (e-mail, tarefas, sessões de estudo, textos dos materiais, transcrições, resumos e conversas com os agentes) e como são usados
- Avisar, antes do primeiro envio, que textos, PDFs e mensagens aos agentes passam pela IA do Google (Gemini), que no plano gratuito pode usar esses dados, incluindo o texto dos materiais, e que os áudios passam pela Groq para transcrição (linkar as políticas de privacidade dos dois)
- Arquivos de PDF e de áudio não são guardados; áudios de voz natural e vídeos exportados não são guardados no servidor
- Avisar que gravar aulas pode exigir autorização de quem fala
- Logs do agente guardados por 30 dias
- Evidências da dor em docs/evidencias/ sem dados pessoais
- Coletar apenas o necessário
