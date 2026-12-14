---
sidebar_position: 26
---

# Spec: guarda de segredos (GSE)

Impede que chaves de API, senhas de banco e arquivos de ambiente entrem no Git. Roda no `pre-commit` (arquivos em stage) e no job `quality` do CI (todos os arquivos versionados). Código em `tools/secret-scan.mjs`. O GitHub secret scanning e a push protection (configurados pela dona do repositório) são a segunda camada; esta é a primeira e roda antes do commit.

## Critérios de aceite

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| GSE-01 | Se um arquivo em commit contiver chave do Gemini (`AIza...`), da Groq (`gsk_...`), token do GitHub, chave da Neon, senha `npg_...`, chave `sk-...`, chave da AWS ou chave privada, então o sistema deve recusar o commit. | `tools/secret-scan.test.mjs` |
| GSE-02 | Se um arquivo contiver URL de banco com senha de verdade (host remoto, senha de 8 caracteres ou mais que não seja de exemplo), então o sistema deve recusar o commit. URL de `localhost`, senha de exemplo (`postgres`, `senha`, `***`), marca de lugar (`${VAR}`, `<senha>`) e senha curta de teste não devem ser recusadas. | `tools/secret-scan.test.mjs` |
| GSE-03 | Se o commit incluir `.env`, `.env.*` (menos `.env.example`), `.neon`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `credentials*.json` ou `service-account*.json`, então o sistema deve recusar o commit. | `tools/secret-scan.test.mjs` |
| GSE-04 | Se um `.env.example` tiver valor em variável secreta (`*_API_KEY`, `*SECRET*`, `*TOKEN*`, `*PASSWORD*`, `*DSN*`, `DATABASE_URL`), então o sistema deve recusar o commit. Valor vazio e o banco local de exemplo são permitidos. | `tools/secret-scan.test.mjs` |
| GSE-05 | O relatório deve mostrar arquivo, linha e motivo, e nunca o valor encontrado. | `tools/secret-scan.test.mjs` |
| GSE-06 | Arquivo binário ou maior que 1 MB deve ser ignorado pela busca de texto (o bloqueio por caminho de GSE-03 continua valendo). | `tools/secret-scan.test.mjs` |
| GSE-07 | Quando a linha tiver `secret-scan:allow`, o sistema deve liberar só aquela linha (fixture de teste com valor falso). | `tools/secret-scan.test.mjs` |
| GSE-08 | O job `quality` do CI deve rodar `npm run secrets:check` sobre todos os arquivos versionados. | `.github/workflows/ci.yml` |

## Como usar

- Automático: o `pre-commit` roda `node tools/secret-scan.mjs` antes do lint. Nunca use `--no-verify`.
- À mão: `npm run secrets:check` confere tudo o que já está commitado.
- Falso positivo em teste: ponha `secret-scan:allow` na mesma linha, com um comentário dizendo que o valor é falso.
- Se uma chave real foi colada em algum arquivo (mesmo sem commit), revogue-a no painel do provedor e crie outra. Chaves ficam só no `.env` da raiz, que está no `.gitignore`.
