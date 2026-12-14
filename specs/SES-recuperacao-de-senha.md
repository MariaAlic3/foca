---
sidebar_position: 40
---

# Spec: mostrar a senha e recuperação de senha

## 1. Problema

Quem erra a senha ao digitar não tem como conferir o que escreveu, e quem esquece a senha perde o acesso aos próprios dados: não existe caminho de volta.

## 2. Solução

O campo de senha ganha o botão de mostrar e ocultar (login, cadastro e nova senha). No login, "Esqueci minha senha" pede o e-mail e a API manda um link de uso único, que vale 1 hora. O link abre o FOCA numa tela de nova senha. A API usa o fluxo do Better Auth (`/auth/request-password-reset` e `/auth/reset-password`, token na tabela `Verification`), sem mudar o `schema.prisma`. O envio do e-mail passa pela interface `EmailProvider` (`providers/email/`): `brevo` (API HTTP, plano gratuito), `log` (padrão: escreve no log só fora de produção) e `fake` (testes).

## 3. Requisitos (EARS)

| ID | Critério (EARS) | Verificado por |
|---|---|---|
| AUT-08 | Quando a pessoa acionar Mostrar senha, o sistema deve exibir a senha digitada e, ao acionar Ocultar senha, voltar a escondê-la, sem apagar o texto nem enviar o formulário. | componente |
| AUT-09 | Quando a pessoa pedir a recuperação com um e-mail válido, o sistema deve mostrar a mesma mensagem exista ou não a conta, e se o e-mail estiver vazio ou mal formado, então deve mostrar o erro no campo sem pedir o link. | componente |
| AUT-10 | Quando a pessoa abrir o link do e-mail, o sistema deve mostrar a tela de nova senha e tirar o token do endereço; com a senha salva, deve voltar ao login avisando que a senha mudou. | componente |
| AUT-11 | Se o link estiver vencido ou já usado, então o sistema deve avisar em português e oferecer pedir um novo link. | componente |
| SES-08 | Quando a pessoa pedir a redefinição de uma conta existente, o sistema deve enviar por e-mail, só ao endereço da conta, um link com token que vale 1 hora. | rota |
| SES-09 | Se o e-mail não tiver conta, então o sistema deve responder igual ao caso de conta existente e não enviar e-mail. | rota |
| SES-10 | Quando a pessoa enviar o token do link com uma nova senha válida, o sistema deve trocar a senha: a nova passa a valer e a antiga deixa de valer. | rota |
| SES-11 | O sistema deve aceitar cada link uma só vez. | rota |
| SES-12 | Se o token for inválido ou a nova senha tiver menos de 8 caracteres, então o sistema deve recusar com 400 e manter a senha atual. | rota |
| SES-13 | Quando a senha for redefinida, o sistema deve encerrar as sessões que já estavam abertas. | rota |
| SES-14 | Se o endereço de retorno do link não for o `WEB_ORIGIN`, então o sistema deve recusar o pedido e não enviar e-mail. | rota |
| SES-15 | O sistema não deve abrir sessão ao pedir a redefinição. | rota |
| SES-16 | O provedor Brevo deve enviar remetente, destinatário, assunto e texto com a chave só no cabeçalho e, se falhar, deve lançar erro sem o corpo do e-mail nem o link. | unitário |
| SES-17 | O provedor `log` deve escrever o e-mail fora de produção e, em produção, não deve escrever o link (o token é segredo). | unitário |
| SES-18 | O padrão de `EMAIL_PROVIDER` deve ser `log` (a API sobe sem serviço de e-mail); em produção o `fake` é recusado e `brevo` exige `EMAIL_API_KEY` e `EMAIL_FROM`. | unitário |

## 4. Verificado por (testes)

| ID | Teste |
|---|---|
| AUT-08 | `apps/web/src/features/auth/components/CampoDeSenha.test.tsx` |
| AUT-09 a AUT-11 | `apps/web/src/features/auth/components/RecuperacaoDeSenha.test.tsx` (mock da API) |
| SES-08 a SES-15 | `apps/api/src/modules/auth/recuperacao-de-senha.test.ts` (Better Auth de verdade, banco em memória, `FakeEmailProvider`) |
| SES-16 a SES-18 | `apps/api/src/providers/email/email.test.ts` |

## 5. Notas

- **Rate limit:** as rotas novas são `POST /auth/*`, então já entram no limite de tentativas de `AUTH_RATE_LIMIT_MAX` (SEG-03).
- **Origem do link:** o `createAuth` liga `advanced.disableOriginCheck: false` de forma explícita, porque o Better Auth desliga a checagem em `NODE_ENV=test` e o SES-14 não valeria.
- **Produção:** sem `EMAIL_PROVIDER=brevo`, `EMAIL_API_KEY` e `EMAIL_FROM` no Render, o pedido responde normalmente, mas nenhum e-mail sai (e o link não vai para o log). O remetente (`EMAIL_FROM`) precisa estar verificado no Brevo. O plano gratuito tem limite diário de envios: confira o valor atual.
- **Mock do front:** `lib/mocks/auth.ts` imita as duas rotas. O link aparece no console do navegador (`?token=mock-<e-mail>`).
- **Fora do escopo:** verificação de e-mail no cadastro e troca de senha com a pessoa logada.
