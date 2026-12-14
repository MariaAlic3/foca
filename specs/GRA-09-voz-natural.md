---
sidebar_position: 12
---

# Spec GRA-09: voz natural (Gemini TTS)

## 1. Problema

O Ouvir do navegador (GRA-08) usa a voz do sistema, que costuma soar robótica, e não gera arquivo para baixar. O escopo prevê uma voz natural com o Gemini TTS, gerada sob demanda como WAV para ouvir e baixar, sem guardar o arquivo (decisão 30). O Agente de Conteúdos salva o texto a narrar (`AudioScript`, pela tool `preparar_audio`), e falta quem transforme esse texto em áudio.

## 2. Solução

Esta entrega é a parte que não depende de outros cards:

| Peça | Onde | O que faz |
|---|---|---|
| `TtsProvider` | `apps/api/src/providers/tts` | Interface com o Gemini TTS (`gemini.ts`) e a versão fake (`fake.ts`), escolhidas por `TTS_PROVIDER`. Devolve o WAV pronto |
| Módulo `audio` | `apps/api/src/modules/audio` | `GET /audio/:id/wav`: lê o `AudioScript` da pessoa, pede o áudio ao provedor e devolve o WAV, sem guardar |
| `NaturalVoicePlayer` | `apps/web/src/features/audio` | Botão "Voz natural", player nativo e "Baixar"; se a voz natural falhar, avisa e oferece o Ouvir do navegador |

Contrato (prefixo `/api/v1`):

| Rota | Resposta |
|---|---|
| `GET /audio/:id/wav` | 200 `audio/wav` com `Cache-Control: no-store`; 400 id que não é UUID; 401 sem sessão; 404 áudio inexistente ou de outra pessoa; 503 `AI_UNAVAILABLE` se o TTS falhar ou não estiver configurado |

Entraram depois, quando os cards de que dependiam ficaram prontos: a tool `preparar_audio` (CON-03, `AudioScriptService`) e o limite diário de caracteres com 429 (AV-04, `UsageService`). Fica para o MAR-09 o encaixe do player nos cartões da aba Conteúdos.

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| AV-02 | Quando a pessoa pedir voz natural de um áudio preparado, o sistema deve gerar um WAV sob demanda, tocá-lo e permitir baixá-lo, sem guardar o arquivo. | rota (fake), unitário (front) |
| AV-03 | Se a voz natural estiver indisponível ou sem cota, então o sistema deve avisar e oferecer a leitura pelo navegador. | rota (fake), unitário (front) |
| AV-05 | Se uma pessoa tentar gerar o áudio de outra, então o sistema deve responder 404. | rota (autorização) |
| VNT-01 | Se a requisição não tiver sessão, então o sistema deve responder 401 sem chamar o TTS. | rota |
| VNT-02 | Se o id não for um UUID, então o sistema deve responder 400 sem chamar o TTS. | rota |
| VNT-03 | O provedor deve receber o texto final e o estilo (calmo ou animado) do `AudioScript` e devolver um WAV válido (cabeçalho RIFF, PCM 16 bits, mono, 24 kHz). | unitário (provedor) |
| VNT-04 | Se o Gemini falhar, responder sem áudio ou não tiver chave configurada, então o sistema deve responder 503 `AI_UNAVAILABLE` sem detalhes internos. | unitário (provedor), rota |

AV-02 a AV-05 vêm de `specs/audio-e-video.md`. VNT-01 a VNT-04 cobrem a rota e o provedor.

Verificado por (testes):

| ID | Teste |
|---|---|
| AV-02, AV-03, AV-05, VNT-01, VNT-02, VNT-04 | `apps/api/src/modules/audio/audio.test.ts` |
| VNT-03, VNT-04 | `apps/api/src/providers/tts/tts.test.ts` |
| AV-02, AV-03 | `apps/web/src/features/audio/components/NaturalVoicePlayer.test.tsx` |

## 4. Cenários BDD

```
Cenário: ouvir e baixar a voz natural (AV-02)
  Dado que a pessoa tem um áudio preparado
  Quando ela clica em "Voz natural"
  Então o player toca o WAV e aparece "Baixar"

Cenário: voz natural fora do ar (AV-03)
  Dado que o Gemini TTS está sem cota
  Quando a pessoa clica em "Voz natural"
  Então vê o aviso e o botão Ouvir do navegador

Cenário: áudio de outra pessoa (AV-05)
  Dado que o áudio pertence a outra pessoa
  Quando alguém pede GET /audio/:id/wav
  Então recebe 404, igual a um id que não existe
```

## 5. Como usar (aba Conteúdos)

```tsx
import { NaturalVoicePlayer } from '@/features/audio/components/NaturalVoicePlayer';

// audioId: id do AudioScript devolvido por preparar_audio; texto: o mesmo texto, para o Ouvir do navegador.
<NaturalVoicePlayer audioId={audio.id} texto={audio.textoFinal} />
```

## 6. Fatias verticais

| Fatia | Conteúdo | Critérios |
|---|---|---|
| F1 | `TtsProvider` (Gemini e fake), variáveis de ambiente | VNT-03, VNT-04 |
| F2 | Módulo `audio` com `GET /audio/:id/wav`, autorização, limite de uso pesado e OpenAPI | AV-02, AV-03, AV-05, VNT-01, VNT-02, VNT-04 |
| F3 | `NaturalVoicePlayer` com player, Baixar e o Ouvir do navegador como alternativa | AV-02, AV-03 |

## 7. Decisões de implementação

- O Gemini TTS devolve PCM cru (16 bits, mono, 24 kHz). O provedor monta o cabeçalho WAV de 44 bytes e quem usa recebe o arquivo pronto.
- O estilo vai como instrução curta antes do texto ("Leia com calma..."), que é o jeito de controlar o tom no Gemini TTS. A instrução fica em `apps/api/src/agent/prompts/voz-natural.ts`, com versão no topo, como pede o AGENTS.md.
- O provedor TTS entra no `createApp` como dependência (`tts`), como o Prisma. Sem chave (`TTS_PROVIDER=gemini` e `GEMINI_API_KEY` vazia), a API sobe do mesmo jeito e a rota responde 503: quem desenvolve sem chave não fica sem API, e o front cai no Ouvir do navegador.
- `TTS_PROVIDER=fake` é proibido em produção, como o `AI_PROVIDER`.
- Cada chamada tem limite de 60 segundos (`AbortSignal.timeout`); passou disso, 503.
- A rota usa `criarLimiteDeUsoPesado()` (10 por minuto por pessoa, ANI-07). Enquanto o `UsageService` não existe, é a única barreira contra gastar a cota; o limite diário de caracteres (AV-04) entra com o HOM-04.
- O front busca o WAV com `fetch` (cookie de sessão), cria uma URL local (`URL.createObjectURL`) para o player e para o "Baixar", e a libera ao sair da tela. Nada fica guardado.

## 8. Fora de escopo

- Tool `preparar_audio` e o limite de caracteres na criação (CON-03): depende de HOM-02 e MAR-07.
- Limite diário `TTS_DAILY_CHARS` com 429 (AV-04): depende de HOM-04.
- Cartões de resumo e de áudio na aba Conteúdos: MAR-09.
- Narração do vídeo (GRA-10).
