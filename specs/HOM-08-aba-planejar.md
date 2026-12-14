---
sidebar_position: 25
---

# Spec: aba Planejar (HOM-08)

Tela do Agente Planejador: chat, indicador de progresso e cartão de proposta com Confirmar e Rejeitar. A API já existe (HOM-06 e HOM-07); esta tarefa é só o front e o mock. Regras do agente em specs/agente-planejador.md e docs/agentes/planejador.md.

## 1. Contrato usado

| Rota | Uso |
|---|---|
| `POST /agent/planejador/runs` | Corpo `{ mensagem }` (1 a 2000 caracteres). Devolve `{ runId, status, mensagem, proposta?, iteracoes }`. `status`: `completed`, `awaiting_confirmation`, `tool_errors`, `max_iterations` ou `failed`. Erros: 400, 401, 429 `DAILY_LIMIT_REACHED` e 503 `AI_UNAVAILABLE`. |
| `GET /agent/runs/:id` | Devolve as tools usadas (`ferramentas: [{ tool, iteracao, ok, duracaoMs }]`). |
| `POST /agent/proposals/:id/confirm` | Aplica a proposta. Devolve `{ id, status, criadas, reagendadas }`. |
| `POST /agent/proposals/:id/reject` | Rejeita sem mudar nada. Devolve `{ id, status }`. |

A execução é uma requisição só e não transmite eventos: o front não sabe qual tool está rodando enquanto espera. O indicador durante a espera é, por isso, uma mensagem fixa, e as tools realmente usadas aparecem depois da resposta, lidas de `GET /agent/runs/:id`.

## 2. Critérios de aceite

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| PLA-01 | A aba Planejar deve mostrar um campo de mensagem com o botão Enviar e, enquanto não houver conversa, um texto com exemplos do que pedir. | unitário, e2e (mock) |
| PLA-02 | Quando a pessoa enviar uma mensagem, o sistema deve mostrá-la na conversa, chamar `POST /agent/planejador/runs` e mostrar a resposta do Planejador. | unitário |
| PLA-03 | Enquanto a resposta não chegar, o sistema deve mostrar o indicador "Consultando seus dados e montando o plano…" e desativar o campo e o botão Enviar. | unitário |
| PLA-04 | Depois da resposta, o sistema deve listar as tools que o Planejador usou (por `GET /agent/runs/:id`); se essa consulta falhar, a resposta deve aparecer do mesmo jeito, sem a lista. | unitário |
| PLA-05 | Quando a execução terminar com `awaiting_confirmation`, o sistema deve mostrar o cartão da proposta com a explicação, cada item (criar ou reagendar, título, matéria, dia e duração; no reagendamento, o dia anterior) e os botões Confirmar e Rejeitar. | unitário |
| PLA-06 | Quando a pessoa clicar em Confirmar, o sistema deve chamar a rota de confirmação, mostrar quantas tarefas foram criadas e reagendadas, atualizar a lista de tarefas e desativar os dois botões. | unitário |
| PLA-07 | Quando a pessoa clicar em Rejeitar, o sistema deve chamar a rota de rejeição, mostrar que nada foi alterado e desativar os dois botões. | unitário |
| PLA-08 | Enquanto a decisão estiver em andamento, o sistema deve desativar Confirmar e Rejeitar, para não enviar duas decisões. | unitário |
| PLA-09 | Se a confirmação ou a rejeição falhar, o sistema deve mostrar a mensagem da API no cartão e manter os botões ativos. | unitário |
| PLA-10 | Se a API responder 429 ou 503, o sistema deve mostrar a mensagem que ela enviou, no chat, sem cartão. | unitário |
| PLA-11 | Se a requisição não tiver resposta (rede ou 90 segundos), o sistema deve avisar que o servidor demorou ou está acordando e que a mensagem pode ser enviada de novo, sem repetir a requisição sozinho. | unitário |
| PLA-12 | Se a execução terminar com `tool_errors`, `max_iterations` ou `failed`, o sistema deve mostrar a mensagem da API como aviso, sem cartão de proposta. | unitário |
| PLA-13 | O sistema deve mostrar o texto do Planejador e da proposta como texto puro, nunca como HTML. | unitário |
| PLA-14 | O sistema deve oferecer o ditado (`MicButton`) no campo de mensagem, acrescentando a fala ao que já foi escrito. | unitário |
| PLA-15 | O sistema não deve enviar mensagem vazia nem acima de 2000 caracteres. | unitário |
| PLA-16 | A conversa deve ser anunciada a leitores de tela (região `log` com `aria-live`), e o campo, os botões e o cartão devem ter nomes acessíveis. | unitário |
| PLA-17 | A aba Planejar deve ficar montada ao trocar de aba, para não perder a conversa nem a proposta pendente. | unitário (Casca) |

## 3. Fora do escopo

- Histórico de conversas depois de recarregar a página. A conversa vive na tela; a proposta pendente continua guardada pela API (`GET /agent/proposals/:id`).
- Transmitir o progresso das tools em tempo real (exigiria streaming na API).
- Botão Ouvir nas respostas.

## 4. Mock

`apps/web/src/lib/mocks/planejador.ts` responde as quatro rotas e guarda as propostas na memória do módulo. Gatilhos pela mensagem, para exercitar os estados da tela:

- contém "limite": 429 `DAILY_LIMIT_REACHED`;
- contém "fora": 503 `AI_UNAVAILABLE`;
- contém "erro": `status: tool_errors`, sem proposta;
- contém "como estou" ou "foco": resposta sem proposta (`completed`);
- qualquer outra: `awaiting_confirmation` com uma proposta de um item novo e um reagendamento.
