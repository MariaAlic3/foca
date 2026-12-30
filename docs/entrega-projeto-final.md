---
sidebar_position: 7
---

# Entrega do Projeto Final (14/12/2026)

Mapa de cada item da rubrica para onde ele é atendido. Marcar [x] quando estiver em vigor. Para aprovar: nenhum critério eliminatório e no máximo 2 temas em "Faltou algo". Conferir no PDF original quais critérios são eliminatórios (grifados em vermelho).

## Problema real
- [ ] Quem tem a dor nomeado no README (docs/problema.md)
- [ ] Evidência de que a dor existe (docs/problema.md e docs/evidencias/)
- [ ] Custo atual da dor em tempo (docs/problema.md)
- [ ] Majestoso: feedback de quem tem a dor no README

## Frontend e backend
- [ ] Front com os fluxos centrais funcionando (tarefas, timer, materiais, os dois agentes, áudio)
- [ ] API própria chamando o LLM, a transcrição e o TTS; nenhuma chave no front
- [ ] Dados persistidos no Neon
- [ ] Validação de entrada (Zod) e tratamento de erro padronizado
- [ ] Majestoso: acessibilidade, responsividade e estados de carregamento e erro

## Integração com LLM e agente (docs/agentes/)
- [ ] 9 tools próprias com nome, description e schema (8 se o vídeo ficar para a fase 2)
- [ ] Loop genérico visível em loop.ts, com paradas e limite de iterações por agente
- [ ] Structured output no resumo, no roteiro de vídeo e na proposta
- [ ] Prompts em arquivo; provedor e modelo por variável de ambiente
- [ ] Majestoso: checkpoint humano antes de alterar dados (Planejador)
- [ ] Majestoso: RAG sobre base própria (buscar_nos_materiais com full-text search)

## Confiabilidade do agente
- [ ] Erro de tool volta ao modelo; erro do provedor vira 503 controlado
- [ ] Testes automatizados de prompt injection via conteúdo de tool (P5, C5 e testes unitários)
- [ ] Log de cada tool call
- [ ] Majestoso: custo e latência de cada execução no log

## Evals
- [ ] 15 evals com pass/fail (7 do Planejador e 8 do Agente de Conteúdos), incluindo recusa (P6 e C6), rodando por `npm run evals`
- [ ] Evals rodando no CI
- [ ] Majestoso: um eval por tool (tabela de cobertura em agentes/evals.md) e um eval que falhou e foi corrigido no histórico (registrar no PR)

## Contexto para o agente
- [ ] AGENTS.md com comandos reais
- [ ] CLAUDE.md com @AGENTS.md
- [ ] Skill nova-tool-do-agente e subagent revisor-de-autorizacao em .agents, usados de verdade
- [ ] Majestoso: citar o uso da skill ou do subagent na descrição dos PRs

## Harness e CI
- [ ] Husky com lint e type check
- [ ] Regra determinística de commits (commitlint no hook commit-msg)
- [ ] CI com lint, type check, testes, evals e build da documentação
- [ ] Main protegida
- [ ] Nenhum segredo no repositório; .env.example
- [ ] Majestoso: secret scanning e npm audit no CI

## Revisão e histórico
- [ ] Pelo menos 2 PRs por integrante revisados pelo agente de revisão (CodeRabbit; a rubrica aceita qualquer agente, decisão 24)
- [ ] Commits pequenos e descritivos (padrão iuricode, em inglês)
- [ ] Comentários do agente de revisão respondidos em commits
- [ ] Majestoso: template de PR ligando cada PR à spec

## Spec e testes
- [ ] Specs em EARS em specs/
- [ ] e2e nos fluxos centrais, cada um citando o ID do critério
- [ ] 6 ADRs em docs/adr/
- [ ] Majestoso: todo critério de aceite com teste correspondente (coluna "Verificado por" nas specs)

## Portfólio
- [ ] Produto no ar com URL pública
- [ ] Documentação publicada no GitHub Pages (Docusaurus), com link no README
- [ ] README com problema, solução, GIF, diagrama, stack, como rodar, custo mensal e quem fez o quê
- [ ] Majestoso: README também em inglês

## Vídeo de pitch (2 a 3 minutos)
Roteiro sugerido:
1. 0:00 a 0:30: a dor, com quem a tem e o custo (depoimento, se houver)
2. 0:30 a 1:45: produto rodando: gravar ou enviar o áudio de uma aula, pedir ao Agente de Conteúdos o resumo e o áudio, ouvir; pedir ao Planejador para encaixar a revisão na semana e confirmar a proposta (e, se entrar, mostrar 10 segundos do vídeo)
3. 1:45 a 2:30: arquitetura (diagrama), os dois agentes sobre o mesmo loop e o log de uma execução
4. 2:30 a 3:00: próximo passo (fase 2)

## Demo Day (5 minutos de demo e 3 de perguntas)
- [ ] Acordar a API alguns minutos antes
- [ ] Ter uma conta de demonstração com dados prontos (tarefas, sessões de foco e pelo menos um material de cada tipo)
- [ ] Ter um áudio curto de aula pronto para enviar ao vivo (a transcrição leva alguns segundos)
- [ ] Saber explicar uma execução real com `npm run agent:log -- <runId>`
- [ ] Ensaiar respostas sobre: por que loop próprio, por que dois agentes e não um, como a injection é bloqueada, por que o vídeo é montado no navegador, por que Neon e Better Auth, como os evals funcionam

## Formulário
- [ ] Enviado até 14/12 com: repositório público, produto no ar, vídeo e usuário do GitHub
