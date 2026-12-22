import type { EmailMessage, EmailProvider } from './types.js';

const URL_DA_API = 'https://api.brevo.com/v3/smtp/email';
export const TIMEOUT_DO_EMAIL_MS = 15_000;

export interface BrevoOptions {
  apiKey: string;
  /** Remetente já verificado no Brevo. */
  from: string;
  fromName?: string;
}

/** Envio pela API HTTP do Brevo (plano gratuito). SMTP não serve: o plano gratuito do Render bloqueia as portas. */
export class BrevoEmailProvider implements EmailProvider {
  readonly name = 'brevo';

  constructor(private readonly options: BrevoOptions) {}

  async send(message: EmailMessage): Promise<void> {
    const resposta = await fetch(URL_DA_API, {
      method: 'POST',
      headers: { 'api-key': this.options.apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: this.options.from, name: this.options.fromName ?? 'FOCA' },
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
      }),
      signal: AbortSignal.timeout(TIMEOUT_DO_EMAIL_MS),
    });
    // Nunca inclui o corpo da resposta nem da mensagem no erro: podem ter o e-mail da pessoa e o link com o token.
    if (!resposta.ok) throw new Error(`O Brevo recusou o envio (HTTP ${String(resposta.status)}).`);
  }
}
