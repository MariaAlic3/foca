---
sidebar_position: 5
---

# Spec: materiais

Detalhes em docs/agentes/conteudos.md, seção 1.

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| MAT-01 | Quando a pessoa enviar um texto de até 20.000 caracteres, o sistema deve salvá-lo como material vinculado a ela. | e2e, rota: `apps/api/src/modules/materials/materials.test.ts` (describe "criação (MAT-01)") |
| MAT-02 | Quando a pessoa enviar um PDF de até 5 MB e 30 páginas com texto selecionável, o sistema deve extrair o texto, salvá-lo como material e descartar o arquivo. | rota: `apps/api/src/modules/materials/materials-pdf.test.ts`, unitário: `apps/api/src/lib/pdf.test.ts` |
| MAT-03 | Se o arquivo não for um PDF válido, passar do limite ou não tiver texto extraível, então o sistema deve recusar com mensagem clara (400 ou 413) sem salvar nada. | rota: `apps/api/src/modules/materials/materials-pdf.test.ts`, unitário: `apps/api/src/lib/pdf.test.ts` |
| MAT-04 | Quando a pessoa enviar um áudio (mp3, m4a, wav, webm ou ogg) de até 25 MB, o sistema deve transcrevê-lo, salvar a transcrição como material e descartar o áudio. | rota (fake), e2e (fake) |
| MAT-05 | Se o áudio não for de um formato aceito, passar de 25 MB ou não tiver fala reconhecível, então o sistema deve recusar com mensagem clara sem salvar nada. | rota |
| MAT-06 | Se o provedor de transcrição estiver indisponível ou sem cota, então o sistema deve responder 503 com code TRANSCRIPTION_UNAVAILABLE e não salvar nada. | rota (fake) |
| MAT-07 | Se a pessoa atingir o limite diário de segundos de áudio transcritos, então o sistema deve responder 429 informando quando o limite reinicia. | rota |
| MAT-08 | Se uma pessoa tentar ler, buscar ou usar o material de outra, então o sistema deve responder 404. | rota (autorização): `apps/api/src/modules/materials/materials.test.ts` (describe "autorização (MAT-08)") |
| MAT-09 | Antes do primeiro envio, o sistema deve avisar que textos e áudios passam pela Groq e que o texto da voz natural passa pelo Google. | e2e: `apps/web/e2e/materiais.spec.ts`; unitário (front): `apps/web/src/features/materials/components/EnvioDeMaterial.test.tsx` |
| MAT-10 | Quando a pessoa gravar um áudio pelo navegador, o sistema deve enviá-lo e tratá-lo como em MAT-04. | unitário (front): `apps/web/src/features/materials/components/GravadorDeAudio.test.tsx`; detalhado em MGR-01 a MGR-13 de `specs/MAR-04-gravacao-audio.md` |
| MAT-11 | Quando a pessoa usar o ditado, o sistema deve transcrever a fala para o campo de texto; se o navegador não suportar, o botão não deve aparecer. | unitário (front) |
| MAT-12 | O sistema deve dividir o texto de cada material em trechos indexados para busca em português. | unitário: `apps/api/src/modules/materials/trechos.test.ts`; rota: `apps/api/src/modules/materials/materials.test.ts` (describe "trechos (MAT-12)") |
