---
sidebar_position: 3
---

# Agente de Conteúdos

Trabalha o conteúdo das matérias: resume, busca, transforma em áudio e em vídeo ilustrativo. Critérios de aceite em specs/materiais.md (MAT), specs/agente-conteudos.md (CON) e specs/audio-e-video.md (AV).

## O que faz
Exemplos de pedidos:
- "Resume a aula de ontem de Banco de Dados."
- "O que os meus materiais dizem sobre normalização?"
- "Transforma o resumo de Redes num áudio de uns 3 minutos pra eu ouvir no ônibus."
- "Faz um vídeo curto revisando o capítulo 2."

## 1. Materiais: tudo vira texto na entrada
Antes do agente, o conteúdo entra como Material (decisão 29). Essa etapa é determinística, por isso não é tool:

| Entrada | Como vira texto | Limites iniciais |
|---|---|---|
| Texto colado ou ditado | Salvo como está | 20.000 caracteres |
| PDF com texto selecionável | Texto extraído no servidor por biblioteca gratuita (conferir a licença na implementação) | 5 MB e 30 páginas |
| Arquivo de áudio (mp3, m4a, wav, webm, ogg) | Transcrito pelo Whisper da Groq | 25 MB (limite do plano gratuito) |
| Gravação pelo navegador | MediaRecorder grava em WebM e envia como arquivo de áudio | 25 MB |

- O arquivo original é processado em memória e descartado. Só o texto fica no banco.
- O texto é dividido em trechos (MaterialChunk, cerca de 1.500 caracteres) com coluna tsvector em portuguese e índice GIN, para a busca.
- O tipo do arquivo é conferido pelo conteúdo (assinatura do arquivo), não só pela extensão.
- Transcrição consome o limite diário de segundos de áudio da pessoa; a duração vem na resposta do Whisper.

## 2. Tools

| Tool | Tipo | Parâmetros | Retorno |
|---|---|---|---|
| listar_materiais | leitura | de?, ate?, tipo? (texto, pdf, audio), materia? | Até 30 materiais com id, título, tipo, matéria, data e tamanho |
| ler_material | leitura (compartilhada) | materialId, parte? | Título, tipo, parte e total de partes, e o trecho (até 8.000 caracteres) entre delimitadores |
| buscar_nos_materiais | leitura (RAG) | consulta, materialId? | Até 5 trechos mais relevantes com materialId, título e texto, entre delimitadores |
| gerar_resumo | criação | materialId, foco?, tamanho (curto ou medio) | Id e conteúdo do resumo salvo (implementada no MAR-06, `agent/tools/gerar-resumo.ts`) |
| preparar_audio (CON-03) | criação | origem (exatamente uma entre resumoId, materialId e texto), estilo? (calmo ou animado) | Id, origem, estilo e quantidade de caracteres |
| gerar_roteiro_video (pendente, CON-04) | criação (condicional) | origem (resumoId ou materialId), duracaoAlvoSeg (60 a 180) | Id e cenas do roteiro |

Estado da implementação: o agente tem `listar_materiais`, `ler_material`, `buscar_nos_materiais`, `gerar_resumo` (MAR-07) e `preparar_audio` (CON-03, prompt `conteudos-v2`). `gerar_roteiro_video` (CON-04) está pendente e não aparece na definição nem no prompt, que manda recusar vídeo e oferecer o resumo ou o áudio. Ao criá-la, entre com ela em `agent/definitions/conteudos.ts`, suba a versão do prompt e devolva o artifact dela.

Regras específicas:
- O agente só cria conteúdo novo; nunca altera nem exclui materiais, resumos ou tarefas.
- buscar_nos_materiais usa websearch_to_tsquery('portuguese', consulta) com consulta parametrizada ($queryRaw com template do Prisma), sempre filtrada pelo userId. É o "RAG sobre base própria" da rubrica (decisão 32).
- listar_materiais, ler_material e buscar_nos_materiais (MAR-05) leem o `MaterialsService` de `ctx.services.materials` (porta `MateriaisParaTools` em `agent/tools/servicos.ts`). Nenhuma recebe `userId` nos argumentos. `listar_materiais` devolve o tamanho em caracteres, nunca o texto. `ler_material` corta o texto no banco em partes de 8.000 caracteres (`parte` a partir de 1) e é compartilhada com o Planejador. `buscar_nos_materiais` com `materialId` de outra pessoa responde `NOT_FOUND` (CON-10), e a consulta é sempre parametrizada.
- gerar_resumo e gerar_roteiro_video chamam services que usam structured output (abaixo). A tool só orquestra.
- gerar_resumo lê o `SummaryService` de `ctx.services.summaries` (o mesmo da rota `POST /summaries`, montado por `createSummaryService`), valida com os mesmos campos de `criarResumoSchema` e passa `ctx.signal`: se o agente for cancelado, nada é salvo e o uso diário é devolvido. Um resumo gasta 1 uso de `resumo` (não de `conteudos`). Material longo pode precisar de até 9 chamadas ao modelo em sequência e estourar o `AGENT_TIMEOUT_MS` (limite conhecido).
- preparar_audio salva apenas o texto final (AudioScript) e não chama o TTS nem gasta cota de voz. O WAV é gerado quando a pessoa aperta Ouvir com voz natural, e não é guardado (decisão 30). Lê o `AudioScriptService` de `ctx.services.audios` (porta `AudiosParaTools`). A origem é exatamente uma entre `resumoId` (o caminho comum: título, resumo e, enquanto couber, os pontos-chave), `materialId` (só material de até 5.000 caracteres; maior dá erro de validação que manda resumir antes) e `texto` (até 5.000 caracteres, só ditado pela pessoa). Origem de outra pessoa responde `NOT_FOUND` (CON-10) e nada é criado. O limite de 5.000 por áudio (`MAX_CARACTERES_DO_AUDIO`) fica abaixo do `TTS_DAILY_CHARS` (15.000); quem conta os caracteres no limite diário é a rota de voz natural (AV-04), não esta tool.
- Se a pessoa pedir algo fora disso (baixar vídeo da internet, gerar imagem realista, responder sem material salvo como se fosse fonte), o agente recusa e explica.

## 3. Structured output

Resumo (SummaryService, também usado pelo botão Resumir fora do chat):
```ts
const ResumoSchema = z.object({
  titulo: z.string().max(120),
  resumo: z.string().max(4000),
  pontosChave: z.array(z.string()).min(3).max(10),
  perguntasRevisao: z.array(z.string()).min(2).max(8),
})
```

Roteiro de vídeo (ScriptService):
```ts
const ICONES = ['book-open', 'lightbulb', 'target', 'clock', 'chart-bar', 'code', 'database',
  'calculator', 'globe', 'users', 'triangle-alert', 'circle-check', 'circle-help', 'brain',
  'flask-conical', 'scale', 'map', 'list-checks'] as const

const RoteiroSchema = z.object({
  titulo: z.string().max(80),
  cenas: z.array(z.object({
    titulo: z.string().max(60),
    topicos: z.array(z.string().max(90)).min(1).max(4),
    icone: z.enum(ICONES),
    narracao: z.string().max(600),
  })).min(3).max(8),
})
```

Se a resposta não passar no schema, o service tenta mais uma vez; falhando de novo, devolve erro controlado (que volta ao modelo como erro de tool) e não salva nada. O resultado validado vira registro no banco: é aqui que a resposta do modelo vira dado do sistema.

Materiais longos: se o texto passar do tamanho de entrada configurado, o SummaryService resume por partes e depois junta os resumos parciais.

## 4. Áudio
- **Ouvir** (Web Speech API, speechSynthesis): imediato, sem custo e sem arquivo. Voz e qualidade dependem do navegador e do sistema.
- **Voz natural** (Gemini TTS): GET /audio/:id/wav gera o áudio do AudioScript sob demanda e devolve WAV para tocar e baixar. Conta no limite diário de caracteres (`TTS_DAILY_CHARS`): acima dele a rota responde 429 `DAILY_LIMIT_REACHED` sem chamar o provedor, e se o provedor falhar os caracteres são devolvidos (AV-04). Se o provedor falhar ou a cota acabar, a interface oferece o Ouvir do navegador.
- **Ditado** (SpeechRecognition): transcreve a fala direto nos campos de texto e no chat. Funciona melhor no Chrome e no Edge; sem suporte, o botão não aparece.

## 5. Vídeo ilustrativo (condicional, ADR 0006)
1. gerar_roteiro_video salva um VideoScript validado pelo RoteiroSchema.
2. A interface pede a narração completa ao TTS (um único WAV) e calcula o tempo de cada cena pelo tamanho da sua narração.
3. O front desenha cada cena num canvas 1280x720: título, tópicos e o ícone Lucide escolhido, com as cores do tema.
4. Modo apresentação: toca as cenas em sincronia com o áudio, com play e pause.
5. Exportar: canvas.captureStream() e o áudio (Web Audio) entram num MediaRecorder, que gera um WebM no navegador. A exportação leva o tempo do vídeo.
6. Sem TTS, exporta sem narração, com a narração como legenda.

## 6. Definição

```ts
export const conteudos: AgentDefinition = {
  name: 'conteudos',
  prompt: prompts.conteudos,
  tools: [listarMateriais, lerMaterial, buscarNosMateriais, gerarResumo, prepararAudio,
    ...(config.FEATURE_VIDEO ? [gerarRoteiroVideo] : [])],
  maxIterations: config.CONTENT_MAX_ITERATIONS,
  // sem stopOn: pode encadear, por exemplo gerar_resumo e depois preparar_audio
}
```

Paradas: resposta final, três erros de tool seguidos ou CONTENT_MAX_ITERATIONS. Os conteúdos criados na execução (resumos, áudios, roteiros) voltam como artifacts e aparecem como cartões no chat.

Hoje a definição é `criarConteudos(config)` (`agent/definitions/conteudos.ts`), com as cinco tools prontas e o prompt `conteudos-v2`, sem `stopOn`.

### Rota
- `POST /agent/conteudos/runs` com `{ "mensagem": "..." }` (até 2000 caracteres), atrás do `requireAuth` e do limite de uso pesado. Consome 1 uso de `conteudos` (429 `DAILY_LIMIT_REACHED` quando o dia acaba, antes de chamar o modelo), roda o loop e responde `{ runId, status, mensagem, artifacts, iteracoes }`. `status` é `completed`, `tool_errors`, `max_iterations` ou `failed` (timeout).
- `artifacts` traz os conteúdos criados pelas `gerar_resumo` e `preparar_audio` bem-sucedidas da execução, na ordem em que foram criados: `{ tipo: 'resumo', ...resumo }` (o mesmo formato de `GET /summaries/:id`) e `{ tipo: 'audio', id, origemTipo, estilo, textoFinal, caracteres }` (o `textoFinal` permite o Ouvir do navegador quando a voz natural falha), em qualquer status que a rota devolve com 200. Resultado de tool sem id legível, ou resumo que não pode ser lido, é ignorado sem quebrar a resposta. Sem resumo criado, a lista vem vazia.
- Sem provedor de IA, ou quando o provedor falha, responde 503 `AI_UNAVAILABLE` e o uso de `conteudos` é devolvido (sem provedor, nem é consumido). **Limite conhecido:** nesse 503 a resposta não traz `artifacts`: um resumo salvo antes da falha existe no banco, mas não volta nessa chamada (decisão 66).
- O resumo gasta o próprio limite (`resumo`), dentro da tool; quando ele acaba, vira erro de tool e a rota responde 200 (decisão 65).
- `GET /agent/runs/:id` serve também as execuções deste agente.

## 7. Interface
- Aba Materiais: enviar texto, PDF ou áudio, gravar áudio, ver a lista com o texto e a transcrição
- Aba Conteúdos: chat do agente, com cartões de resumo (com Ouvir e Voz natural), de áudio (player e Baixar) e de vídeo (Apresentar e Exportar)
- Aviso antes do primeiro envio: textos e áudios passam pela Groq; o texto da voz natural passa pelo Google
