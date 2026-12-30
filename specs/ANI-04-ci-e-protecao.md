---
sidebar_position: 4
---

# Spec ANI-04: CI, proteção da main e revisor por agente

## 1. Problema

Sem um CI completo e sem a main protegida, código quebrado ou com segredo pode chegar ao produto. A rubrica exige CI com lint, type check, testes e evals, main protegida, agente de revisão nos PRs e nenhum segredo no repositório.

## 2. Solução

O `ci.yml` roda cinco jobs: `quality` (lint, type check, migration em Postgres de container e testes), `e2e` (Playwright com provedores fake), `audit` (bloqueante, com lista de exceções justificadas e com validade), `docs` (build sem link quebrado) e `evals` (só em PR, com a chave do Gemini). O CodeRabbit revisa cada PR seguindo `.coderabbit.yaml` e o `AGENTS.md`. A proteção da main, o secret scanning e os secrets do GitHub exigem permissão de administração e são feitos pela dona do repositório (seção 5).

## 3. Requisitos (EARS)

| ID    | Critério (EARS)                                                                                                                                                                | Verificado por                    |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| CI-01 | Quando houver um PR ou um push na main, o CI deve rodar lint, type check, migrations em um Postgres de container e os testes, sem pular nenhum passo por ausência de arquivos. | workflow                          |
| CI-02 | Quando houver um PR ou um push na main, o CI deve rodar os testes e2e do front com AI_PROVIDER, STT_PROVIDER e TTS_PROVIDER iguais a fake.                                     | workflow                          |
| CI-03 | Se o `npm audit` de apps/api ou apps/web apontar aviso alto ou crítico que não esteja em `tools/audit-allowlist.json`, ou cuja exceção esteja vencida, então o CI deve falhar. | unitário (`tools/audit.test.mjs`) |
| CI-04 | Quando houver um PR que mexa nos agentes (CI-08), o CI deve rodar os evals dos agentes, exceto em PR do Dependabot e em PR de fork, que não recebem secrets.                  | workflow                          |
| CI-05 | O CI deve ter permissão apenas de leitura no repositório e cancelar a execução anterior de um PR quando chegar um push novo.                                                   | workflow                          |
| CI-06 | Quando um PR for aberto, o CodeRabbit deve resumi-lo e revisá-lo conforme `.coderabbit.yaml` e o `AGENTS.md`.                                                                     | manual (app instalado)            |
| CI-07 | O sistema não deve aceitar push direto na main nem merge de PR sem os checks `quality`, `e2e`, `audit` e `docs` verdes.                                                        | manual (proteção de branch)       |
| CI-08 | Se o PR não alterar agentes, tools, prompts, provedor de IA, modelo padrão, serviços usados pelas tools nem os próprios evals, então o job `evals` deve ser pulado sem chamar o Gemini e terminar verde. Mudança só em teste fora de `evals/` também não exige. | unitário (`tools/evals-relevantes.test.mjs`) |
| CI-09 | Se uma rodada de evals passar de `EVALS_MAX_CALLS` chamadas ao modelo (padrão 60), então o runner deve recusar as chamadas seguintes sem acionar o provedor, mostrar quantas chamadas foram feitas e sair com código 1. | unitário (`evals/orcamento.test.ts`) |
| CI-10 | Enquanto o runner de evals chamar o modelo, deve esperar entre o início de duas chamadas o intervalo de 60 s dividido por `EVALS_MAX_RPM` (padrão 10), sem repetir chamada que falhou com 429, e a chamada recusada pelo teto (CI-09) não deve esperar. | unitário (`evals/ritmo.test.ts`) |

## 4. Como responder aos comentários do agente

1. Leia cada comentário do CodeRabbit. Se for um problema real, corrija em um **commit novo** na mesma branch (não reescreva o histórico) e responda no comentário com o hash do commit.
2. Se discordar, responda no comentário com o motivo (regra do projeto, decisão registrada, falso positivo). Não ignore em silêncio.
3. Marque a conversa como resolvida só depois de corrigir ou justificar.
4. Para pedir nova revisão após os commits, comente `@coderabbitai review` no PR.
5. Marque no checklist do PR "Comentários do CodeRabbit respondidos".
6. O agente não substitui a revisão de uma pessoa: o merge continua dependendo da aprovação humana.

## 5. Passos manuais da dona do repositório

Exigem permissão de administração do repositório. Rodar com `gh auth login` na conta dona (as chaves nunca vão no chat nem em arquivo versionado).

1. **Proteção da main** (Settings, Branches ou o comando abaixo): exigir PR, checks `quality`, `e2e`, `audit` e `docs` verdes, branch atualizada, sem force push e sem exclusão.

   ```
   gh api -X PUT repos/GrazielleNascimento/foca/branches/main/protection --input - <<'JSON'
   {
     "required_status_checks": { "strict": true, "contexts": ["quality", "e2e", "audit", "docs"] },
     "enforce_admins": true,
     "required_pull_request_reviews": { "required_approving_review_count": 1, "dismiss_stale_reviews": true },
     "restrictions": null,
     "allow_force_pushes": false,
     "allow_deletions": false
   }
   JSON
   ```

2. **Secret scanning e push protection** (Settings, Code security): ativar os dois. Conferir o Dependabot (já configurado em `.github/dependabot.yml`).
3. **Secrets do Actions:** `gh secret set GEMINI_API_KEY` e `gh secret set GROQ_API_KEY` (o comando pede o valor no terminal). **Variável:** `gh variable set AI_MODEL --body <modelo>`.
4. **CodeRabbit:** instalar o app em https://github.com/apps/coderabbitai para o repositório. A configuração já está em `.coderabbit.yaml`.
5. Confirmar com um PR de teste que os quatro checks aparecem como obrigatórios e que o push direto na main é recusado.

## 6. Fora desta base

Os evals só rodam de verdade quando existir `evals/` e o script `npm run evals` (etapa dos agentes); até lá o passo é pulado. Os avisos que ficaram na lista de exceções são dependências de teste ou do Prisma CLI, com validade e motivo.
