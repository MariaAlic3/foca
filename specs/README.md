---
sidebar_position: 1
---

# Specs

Critérios de aceite em EARS (Easy Approach to Requirements Syntax). Padrões usados:
- Sempre: "O sistema deve ..."
- Evento: "Quando <gatilho>, o sistema deve ..."
- Estado: "Enquanto <estado>, o sistema deve ..."
- Indesejado: "Se <condição>, então o sistema deve ..."

Cada critério tem um ID (ex.: TAR-04). Todo teste que valida um critério começa o nome com esse ID, e a coluna "Verificado por" aponta o teste. Todo PR cita os IDs que implementa.

| Arquivo | Funcionalidade | Prefixo |
|---|---|---|
| ANI-03-harness-local.md | Harness local (tarefa ANI-03): Husky, Prettier e commitlint | HAR |
| GRA-01-base-front.md | Base do front (tarefa GRA-01): layout com abas, cliente da API, estados e datas | FRO |
| GRA-02-auth-rotas.md | Cadastro, login e proteção de rotas (tarefa GRA-02) | AUT |
| GRA-03-api-tarefas.md | API de tarefas e matérias (tarefa GRA-03): rotas, validação, autorização e migration da cor | TAP |
| GRA-04-tela-tarefas.md | Tela de tarefas (tarefa GRA-04): lista, criação, edição, status e filtros | TTA |
| GRA-05-api-foco.md | API do timer de foco (tarefa GRA-05): iniciar, encerrar em transação, resumo por dia e autorização | FAP |
| GRA-06-tela-foco.md | Tela do timer de foco (tarefa GRA-06): iniciar, pausar, encerrar, saída da aba e resumo do dia | TFO |
| GRA-07-e2e-tarefas-foco.md | e2e de tarefas e foco com a API real (tarefa GRA-07): TAR-03, TAR-05, TAR-06, FOC-01, FOC-02 e FOC-03 | sem ID novo |
| GRA-08-botoes-de-voz.md | Botões de voz no navegador (tarefa GRA-08): Ouvir (speechSynthesis) e ditado (SpeechRecognition), contrato C8 | VOZ |
| GRA-09-voz-natural.md | Voz natural (tarefa GRA-09): TtsProvider do Gemini, GET /audio/:id/wav sob demanda e player com Baixar | VNT |
| ANI-01-base-api.md | Base da API (tarefa ANI-01): config, erro padrão, requireAuth, health e registro de módulos | API |
| ANI-09-privacidade.md | Política de privacidade (tarefa ANI-09): política, link no front e aviso de envio | PRI |
| ANI-06-publicacao.md | Publicação e monitoramento (tarefa ANI-06): Render, Vercel, Pages, Sentry sem dados pessoais e backup | SEN, DEP |
| SES-recuperacao-de-senha.md | Mostrar a senha e recuperação de senha por e-mail: `EmailProvider`, rotas do Better Auth e telas | AUT, SES |
| ANI-05-autenticacao.md | Autenticação com Better Auth (tarefa ANI-05): cadastro, login, sessão e chave estrangeira de userId | SES |
| ANI-07-seguranca.md | Segurança transversal (tarefa ANI-07): helmet, rate limit, OpenAPI e modelo de teste de autorização | SEG |
| ANI-02-schema-prisma.md | Banco de dados (tarefa ANI-02): schema Prisma, migration inicial, busca em português e seed | DB |
| ANI-08-e2e.md | Infraestrutura de e2e (tarefa ANI-08): Playwright com API e banco reais, `loginAs`, trava do banco e limpeza | E2E |
| ANI-04-ci-e-protecao.md | CI, proteção da main e revisor por agente (tarefa ANI-04) | CI |
| MAR-01-materiais-texto.md | API de materiais de texto (tarefa MAR-01): rotas, trechos indexados e autorização | MMT |
| MAR-06-resumos.md | Resumos de materiais (tarefa MAR-06): SummaryService, rotas e prompt versionado | RES |
| MAR-06-botao-resumir.md | Botão Resumir na aba Materiais (tarefa MAR-06, etapa 2): lista, resumo exibido, erros 429 e 503 e recuperação sem resposta | RSF |
| MAR-02-upload-pdf.md | PDF em material (tarefa MAR-02): extração de texto em memória, limites de 5 MB e 30 páginas | MPD |
| MAR-03-transcricao-audio.md | Transcrição de áudio em material (tarefa MAR-03): provedor STT, upload em memória e limite diário | MAU |
| MAR-04-gravacao-audio.md | Gravação de áudio no navegador (tarefa MAR-04): gravar, pausar, ouvir, descartar, limites de 25 MB e 60 min, microfone negado e sem suporte | MGR |
| LLM-01-tempo-limite.md | Tempo limite das chamadas ao modelo: por chamada, total do pedido de resumo, sem repetição e log seguro | TLM |
| HOM-08-aba-planejar.md | Aba Planejar (tarefa HOM-08): chat do Planejador, indicador de progresso, cartão de proposta com Confirmar e Rejeitar e erros 429 e 503 | PLA |
| GSE-guarda-de-segredos.md | Guarda de segredos: pre-commit e CI recusam chaves, URLs de banco com senha e arquivos `.env` | GSE |
| tarefas.md | Login e tarefas | TAR |
| foco.md | Timer de foco | FOC |
| agente-planejador.md | Agente Planejador | AGE |
| materiais.md | Envio de texto, PDF e áudio; transcrição; ditado | MAT |
| agente-conteudos.md | Agente de Conteúdos | CON |
| audio-e-video.md | Ouvir, voz natural e vídeo ilustrativo | AV |
