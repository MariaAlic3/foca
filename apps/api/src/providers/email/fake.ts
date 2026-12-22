import type { EmailMessage, EmailProvider } from './types.js';

/** Provedor de teste: guarda os e-mails em memória, sem enviar nada. */
export class FakeEmailProvider implements EmailProvider {
  readonly name = 'fake';
  readonly enviados: EmailMessage[] = [];

  send(message: EmailMessage): Promise<void> {
    this.enviados.push(message);
    return Promise.resolve();
  }
}
