/**
 * Contrato do provedor de e-mail (recuperação de senha). Nada fora de apps/api/src/providers fala com o serviço de envio.
 * O envio nunca deve travar nem derrubar a rota: quem chama não espera a resposta (ver lib/auth.ts).
 */
export interface EmailMessage {
  to: string;
  subject: string;
  /** Corpo em texto puro. Sempre presente: é o que leitores de e-mail sem HTML mostram. */
  text: string;
}

export interface EmailProvider {
  /** Nome do provedor (`brevo`, `log`, `fake`). */
  readonly name: string;
  /** Lança se o envio falhar. A mensagem do erro não pode conter o corpo do e-mail (tem o link com o token). */
  send(message: EmailMessage): Promise<void>;
}
