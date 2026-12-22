import type { Logger } from '../../lib/logger.js';
import type { EmailMessage, EmailProvider } from './types.js';

/**
 * Provedor para desenvolvimento e para quando ainda não há serviço de envio configurado: escreve o e-mail no log.
 * Em produção o corpo NÃO vai para o log (o link tem o token de redefinição); só o aviso de que nada foi enviado.
 */
export class LogEmailProvider implements EmailProvider {
  readonly name = 'log';

  constructor(
    private readonly logger: Pick<Logger, 'info' | 'warn'>,
    private readonly emProducao: boolean,
  ) {}

  send(message: EmailMessage): Promise<void> {
    if (this.emProducao) {
      this.logger.warn('E-mail não enviado: configure EMAIL_PROVIDER=brevo, EMAIL_API_KEY e EMAIL_FROM.');
    } else {
      this.logger.info(`E-mail para ${message.to}\nAssunto: ${message.subject}\n${message.text}`);
    }
    return Promise.resolve();
  }
}
