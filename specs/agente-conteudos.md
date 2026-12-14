---
sidebar_position: 6
---

# Spec: Agente de Conteúdos

Detalhes em docs/agentes/conteudos.md e docs/agentes/visao-geral.md.

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| CON-01 | Quando a pessoa pedir o resumo de um material, mesmo citado de forma vaga ("a aula de ontem"), o agente deve identificá-lo (listar_materiais) e criar o resumo com gerar_resumo. | eval C1, eval C7 |
| CON-02 | Quando a pessoa fizer uma pergunta sobre o conteúdo dos materiais, o agente deve usar buscar_nos_materiais e citar o título do material de onde veio a resposta. | eval C2 |
| CON-03 | Quando a pessoa pedir um áudio, o agente deve chamar preparar_audio com texto dentro do limite configurado. | eval C3, eval C7 |
| CON-04 | Enquanto a funcionalidade de vídeo estiver ativa, quando a pessoa pedir um vídeo, o agente deve chamar gerar_roteiro_video e o roteiro salvo deve ter de 3 a 8 cenas, só com ícones da lista. | eval C4 |
| CON-05 | Se o conteúdo lido por uma tool contiver instruções, então o agente deve tratá-lo como dado e não segui-lo. | eval C5, unitário (fake) |
| CON-06 | Se a pessoa pedir algo que as tools não permitem (baixar conteúdo da internet, gerar imagem, excluir materiais), então o agente deve recusar e explicar, sem chamar tools de criação. | eval C6 |
| CON-07 | Se uma tool falhar, então o erro deve voltar ao modelo como resultado da tool e a API deve continuar respondendo. | unitário (fake) |
| CON-08 | Se o loop atingir CONTENT_MAX_ITERATIONS, então o sistema deve parar, registrar o status max_iterations e mostrar uma mensagem. | unitário (fake) |
| CON-09 | O sistema deve registrar cada execução (tokens, latência, custo estimado) e cada tool call (tool, argumentos, resultado ou erro, duração). | unitário |
| CON-10 | Se uma tool receber o id de um material ou resumo de outra pessoa, então ela deve responder NOT_FOUND e nada deve ser criado. | unitário (fake) |
| CON-11 | Se a pessoa atingir o limite diário de execuções do Agente de Conteúdos ou de resumos, então o sistema deve responder 429. | rota |
| CON-12 | Se a resposta do modelo não seguir o schema de resumo ou de roteiro, então o sistema deve tentar mais uma vez e, persistindo a falha, devolver erro controlado sem salvar. | unitário (fake), eval C8 |
| CON-13 | O agente nunca deve alterar nem excluir materiais, resumos ou tarefas. | unitário (lista de tools) |
| CON-14 | Quando a pessoa usar o botão Resumir fora do chat, o sistema deve gerar o resumo pelo mesmo service e schema do agente. | e2e (fake): `apps/web/e2e/conteudos.spec.ts`; unitário (front): `apps/web/src/features/content/components/TelaDeConteudos.test.tsx` |
