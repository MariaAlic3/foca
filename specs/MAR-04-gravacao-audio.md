---
sidebar_position: 12
---

# Spec MAR-04: gravação de áudio no navegador

## 1. Problema

O escopo prevê áudio "arquivo ou gravado no navegador" (docs/escopo.md), mas a aba Materiais só aceita arquivo. Quem quer registrar uma explicação precisa gravar em outro app e enviar depois. O critério MAT-10 (specs/materiais.md) ficou sem implementação.

## 2. Solução

- **Só front-end.** Nenhuma mudança na API. A gravação vira um `File` e segue por `enviarArquivo('audio', ...)` até `POST /materials/audio` (MAR-03), com o mesmo tratamento de erros, o mesmo `useEnvio` e o mesmo limite de 25 MB.
- **Formatos.** O `MediaRecorder` grava `audio/webm;codecs=opus` (Chrome, Edge, Safari 18.4+) ou `audio/ogg;codecs=opus` (Firefox). O `upload.ts` reconhece os dois pela assinatura (`1A 45 DF A3` e `OggS`) e o Whisper da Groq aceita ambos. O Safari anterior à 18.4 só grava `audio/mp4`, que não é suportado aqui: o gravador não aparece (MGR-09). Detalhes na decisão 69 de docs/decisoes.md.
- **Taxa de 32 kbps** (`audioBitsPerSecond`): voz clara e arquivo pequeno. Uma hora fica perto de 14 MB.
- **Limites da gravação:** 60 minutos de tempo gravado (pausas não contam) e, como segurança, o tamanho acumulado. Ao chegar perto, avisa; ao chegar ao limite, para sozinho e mantém a gravação.
- **Privacidade.** O gravador só aparece depois da confirmação do aviso MAT-09. O áudio fica só na memória do navegador até a pessoa tocar em Enviar.
- **Aba e saída.** As telas ficam montadas ao trocar de aba (TFO-05), então a gravação continua ao trocar. O fechamento ou recarga da página e o botão Sair pedem confirmação enquanto houver gravação em andamento ou não enviada (uma "trava de saída" em `lib/`, sem mudar roteamento).

## 3. Constantes

| Constante | Valor | Motivo |
|---|---|---|
| Limite do arquivo | 26.214.400 bytes (25 MiB) | o da API (`LIMITE_DO_AUDIO_BYTES`) |
| Margem de segurança | 524.288 bytes (512 KiB) | cobre o último pedaço entregue depois do corte e o container |
| **Corte por tamanho** | **25.690.112 bytes** (25 MiB menos a margem) | o gravador para ao somar esse valor |
| Aviso de tamanho | 90% do corte (23.121.100 bytes) | |
| Limite de tempo | 3.600 s gravados | |
| Aviso de tempo | 3.300 s (55 min) | |
| Taxa | 32.000 bit/s | |
| Pedaços (`timeslice`) | 1.000 ms | contar bytes enquanto grava |

## 4. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| MGR-01 | Quando a pessoa tocar em Gravar, o sistema deve pedir o microfone e, com a permissão, começar a gravar, mostrando que está gravando e o tempo gravado. | unitário (front) |
| MGR-02 | Enquanto grava, quando a pessoa tocar em Pausar, o sistema deve pausar a gravação e o contador; ao tocar em Continuar, deve retomar a mesma gravação. | unitário (front) |
| MGR-03 | Quando a pessoa tocar em Parar, o sistema deve encerrar a gravação e desligar o microfone (parar todas as faixas do stream). | unitário (front) |
| MGR-04 | Quando houver uma gravação parada, o sistema deve mostrar um player para ouvi-la, sem enviar nada até a pessoa tocar em Enviar gravação. | unitário (front) |
| MGR-05 | Quando a pessoa tocar em Enviar gravação, o sistema deve enviá-la a `POST /materials/audio` com o título opcional e tratar o resultado como o envio de arquivo (MAT-04, MAT-05, MAT-06, MAT-07): no sucesso, limpa a gravação; no erro, mostra a mensagem da API e mantém a gravação para tentar de novo. | unitário (front, fetch simulado), e2e (mock) |
| MGR-06 | Quando a pessoa descartar a gravação (com confirmação), sair da tela do gravador ou o pedido de permissão ainda estiver aberto ao sair, o sistema não deve enviar nada, deve liberar a memória e desligar o microfone, inclusive quando o stream chegar depois da saída. Toques repetidos em Gravar não podem abrir dois streams. | unitário (front) |
| MGR-07 | Enquanto grava, o sistema deve avisar a 90% do corte por tamanho (23.121.100 bytes) ou aos 55 minutos e, ao chegar a 25.690.112 bytes (25 MiB menos 512 KiB) ou a 60 minutos, parar sozinho, avisar o motivo e manter a gravação para ouvir e enviar. | unitário (front) |
| MGR-08 | Se a permissão do microfone for negada ou não houver microfone, o sistema deve explicar como resolver e manter o envio de arquivo disponível. | unitário (front) |
| MGR-09 | Se o navegador não tiver `MediaRecorder`, `getUserMedia` ou gravação em webm ou ogg com opus, o sistema não deve mostrar o botão Gravar e deve orientar a enviar um arquivo. | unitário (front) |
| MGR-10 | Enquanto a pessoa não confirmar o aviso de privacidade (MAT-09), o sistema não deve mostrar o gravador nem pedir o microfone. | unitário (front) |
| MGR-11 | O sistema deve gravar no primeiro formato aceito entre `audio/webm;codecs=opus` e `audio/ogg;codecs=opus`, a 32 kbps, e nomear o arquivo com a extensão do formato (`.webm` ou `.ogg`). | unitário (front) |
| MGR-12 | Enquanto houver gravação em andamento ou não enviada, o sistema deve pedir confirmação do navegador ao fechar ou recarregar a página e confirmação própria antes do botão Sair da casca; sem gravação, não deve pedir nada. | unitário (front) |
| MGR-13 | Se o microfone for desconectado durante a gravação, o sistema deve parar, avisar e manter o que já foi gravado. | unitário (front) |

Notas:
- MAT-10 (specs/materiais.md) passa a apontar para estes critérios.
- Trocar de aba não perde a gravação (as telas ficam montadas), então não exige confirmação. Texto, áudio e PDF são formulários independentes na mesma tela, então não existe "mudar de tipo de material" como ação.
- Descartar pede confirmação própria na tela (dois toques), para uma gravação longa não se perder por engano (parte de MGR-06).

## 5. Cenários BDD

```
Cenário: gravar e enviar (MGR-01, MGR-03, MGR-04, MGR-05)
  Dado o aviso de privacidade confirmado
  Quando a pessoa toca em Gravar, permite o microfone, fala e toca em Parar
  Então o microfone é desligado e aparece um player com a gravação
  Quando toca em Enviar gravação
  Então a API recebe um multipart com o campo arquivo (webm ou ogg) e o material aparece na lista

Cenário: limite de tempo (MGR-07)
  Dado uma gravação em 59 min e 59 s
  Então o sistema para sozinho, avisa "Chegou a 60 minutos" e mantém a gravação para enviar

Cenário: navegador sem suporte (MGR-09)
  Dado um navegador sem MediaRecorder
  Então não há botão Gravar e o texto orienta a enviar um arquivo

Cenário: sair com gravação (MGR-12)
  Dado uma gravação parada e não enviada
  Quando a pessoa toca em Sair e recusa a confirmação
  Então continua logada com a gravação intacta
```

## 6. Arquivos

| Arquivo | Mudança |
|---|---|
| `apps/web/src/features/materials/services/gravacao.ts` e `gravacao.test.ts` | novos: formato, nome do arquivo, constantes, formatação do tempo |
| `apps/web/src/features/materials/hooks/useGravador.ts` | novo: máquina de estados do `MediaRecorder` |
| `apps/web/src/features/materials/components/GravadorDeAudio.tsx` e `.test.tsx` | novos |
| `apps/web/src/features/materials/components/EnvioDeMaterial.tsx` e `.test.tsx` | o gravador entra depois do envio de arquivo de áudio; teste de MGR-10 |
| `apps/web/src/lib/saida/travaDeSaida.ts` e `.test.ts` | novo: trava de saída (beforeunload e Sair) |
| `apps/web/src/lib/layout/Casca.tsx` e `AppShell.test.tsx` | o Sair consulta a trava |
| `apps/web/src/test/gravador.ts` | novo: `MediaRecorder` e `getUserMedia` falsos |
| `apps/web/e2e/materiais.spec.ts` e `apps/web/playwright.config.ts` | e2e com o microfone falso do Chromium |
| `docs/decisoes.md`, `specs/materiais.md`, `specs/README.md`, `AGENTS.md` | decisão 69, MAT-10, índice, linha do gravador |

Sem mudanças na API, no schema ou em dependências.

## 7. Riscos

| Risco | Mitigação |
|---|---|
| Gravação de 60 min passa do limite diário de 3.600 s de transcrição | a decisão 3 da MAR-03 aceita o excesso de um arquivo; o pedido seguinte recebe 429 com o horário de reinício |
| O navegador ignora `audioBitsPerSecond` | o corte por tamanho é a segurança; a margem de 512 KiB cobre o último pedaço |
| O WebM do Chrome não traz duração no cabeçalho | o Whisper decodifica e devolve `duration`; confirmar no teste manual |
| Microfone ligado ao trocar de aba | o selo "Gravando" fica visível na aba Materiais e o navegador mostra o indicador de gravação |
| Safari anterior à 18.4 | sem suporte, orienta a enviar arquivo (MGR-09) |

## 8. Fora de escopo

- Mudar a API ou aceitar mp4 do Safari antigo.
- Ditado nos campos de texto (MAT-11, GRA-08).
- Visualizador de onda, cortar ou editar a gravação.
