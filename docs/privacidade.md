---
sidebar_position: 11
---

# Política de privacidade

Última atualização: 05/12/2026. Esta é a política do FOCA, uma plataforma de organização de estudos feita como projeto de uma especialização. Está escrita em linguagem simples e segue a Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018).

## Quem cuida dos seus dados

O projeto é mantido pela equipe do FOCA, que decide como os dados são usados (a "controladora", na linguagem da lei). Para qualquer pedido sobre seus dados, abra uma issue em https://github.com/MariaAlic3/foca/issues ou fale com a equipe pelo canal combinado na turma. Não coloque dados pessoais na issue: diga só que quer atender um direito e a equipe responde pelo contato de quem pediu.

## Quais dados coletamos e para quê

Coletamos só o necessário para o produto funcionar.

| Dado | Para quê | Onde fica |
|---|---|---|
| Nome, e-mail e senha | Criar a conta e entrar. A senha é guardada só como resumo criptográfico (hash), nunca em texto | Banco de dados (Neon) |
| Tarefas, matérias, prazos e datas planejadas | Organizar seus estudos | Banco de dados |
| Sessões de foco (início, fim, tempo efetivo, distrações) | Mostrar seu histórico de foco | Banco de dados |
| Textos dos materiais, textos extraídos de PDFs e transcrições de áudios | Guardar, buscar e resumir o que você estuda | Banco de dados |
| Resumos, roteiros de áudio e de vídeo | Entregar os conteúdos que você pediu | Banco de dados |
| Mensagens e respostas dos agentes (Planejador e de Conteúdos) e as ações que eles executaram | Funcionar, e permitir que a equipe confira o que o agente fez (registro de execução) | Banco de dados, por 30 dias |
| Cookie de sessão | Manter você conectado por até 7 dias | Seu navegador |
| Erros técnicos | Corrigir falhas | Sentry, sem dados pessoais (veja abaixo) |

Não vendemos seus dados e não os usamos para publicidade.

## Arquivos de PDF e de áudio

PDFs e áudios que você envia são processados na memória do servidor e descartados logo depois de virarem texto. **Não guardamos o arquivo**, só o texto resultante. O áudio da voz natural e o vídeo exportado também não ficam guardados no servidor.

## Com quem os dados passam

Para oferecer os recursos de IA, partes do seu conteúdo passam por serviços de terceiros:

- **Google (Gemini):** textos dos materiais, mensagens aos agentes, trechos usados para resumos e roteiros e o texto que vira voz natural (o botão de ouvir com voz do Google). **No plano gratuito, o Google pode usar os dados enviados, incluindo o texto dos seus materiais, para melhorar seus produtos.** Política do Google: https://ai.google.dev/gemini-api/terms
- **Brevo (e-mail):** só o seu e-mail e o link de redefinição, quando você pede para recuperar a senha. Nada dos seus materiais passa por ele. Política do Brevo: https://www.brevo.com/legal/privacypolicy/
- **Groq (Whisper):** os áudios que você envia para transcrição. Se a instalação for configurada com a Groq como provedor de texto (`AI_PROVIDER=groq`, alternativa ao Gemini), ela também recebe os textos dos materiais, as mensagens aos agentes e os trechos de resumos e roteiros. A Groq é um serviço de terceiros e usamos o plano gratuito: confira na política dela como esses dados são tratados. Política da Groq: https://groq.com/privacy-policy

Por isso o FOCA avisa antes do primeiro envio de material. **Não envie dados sensíveis, de saúde ou de terceiros** que não possam passar por esses serviços. Gravar uma aula pode exigir autorização de quem fala: confira as regras da sua instituição.

Outros serviços que hospedam o produto e podem ter acesso técnico aos dados: Neon (banco de dados), Render (servidor da API), Vercel (site) e GitHub (código e esta documentação).

## Monitoramento de erros

Usamos o Sentry (plano gratuito) para saber quando algo quebra. Configuramos para **não enviar** usuário, e-mail, cookies, cabeçalhos, conteúdo das requisições nem parâmetros de endereço. Só seguem o tipo do erro, a pilha do código e a rota.

## Por quanto tempo guardamos

- Conta e dados de estudo: enquanto a conta existir. Ao excluir a conta, as sessões e todos os seus dados são apagados junto.
- Registros dos agentes (mensagens, ações e custos): 30 dias.
- Sessão de login: expira em 7 dias.
- Cópias de segurança: feitas de forma manual e periódica, guardadas fora do repositório. Dados apagados podem permanecer nelas até a cópia ser substituída.

## Seus direitos

Pela LGPD você pode, a qualquer momento: saber quais dados temos, corrigir, pedir cópia, pedir a exclusão da conta e dos dados, retirar consentimentos e pedir informações sobre o compartilhamento. Faça o pedido pelo contato acima. Hoje a exclusão da conta é feita pela equipe a partir do seu pedido; um botão de exclusão no próprio produto pode vir depois.

## Segurança

Senhas com hash, conexão criptografada (HTTPS), cookie de sessão protegido, acesso aos dados sempre filtrado pela sua conta, limite de tentativas de login e revisão automática e humana do código. Nenhum sistema é totalmente seguro: se houver um incidente que afete seus dados, avisaremos pelo e-mail da conta.

## Cookies

Usamos apenas o cookie de sessão, necessário para você entrar. Não usamos cookies de publicidade nem de rastreamento.

## Mudanças nesta política

Quando mudar, atualizamos a data no topo e esta página. Mudanças relevantes são avisadas no produto.
