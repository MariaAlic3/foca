import type { Config } from '../../lib/config.js';
import type { Logger } from '../../lib/logger.js';
import { BrevoEmailProvider } from './brevo.js';
import { FakeEmailProvider } from './fake.js';
import { LogEmailProvider } from './log.js';
import type { EmailProvider } from './types.js';

type EmailConfig = Pick<Config, 'NODE_ENV' | 'EMAIL_PROVIDER' | 'EMAIL_API_KEY' | 'EMAIL_FROM'>;

/** Escolhe o provedor de e-mail por EMAIL_PROVIDER. O padrão (`log`) não envia nada: serve ao desenvolvimento. */
export function createEmailProvider(config: EmailConfig, logger: Pick<Logger, 'info' | 'warn'>): EmailProvider {
  switch (config.EMAIL_PROVIDER) {
    case 'fake':
      return new FakeEmailProvider();
    case 'log':
      return new LogEmailProvider(logger, config.NODE_ENV === 'production');
    case 'brevo':
      if (!config.EMAIL_API_KEY || !config.EMAIL_FROM) {
        throw new Error('EMAIL_API_KEY e EMAIL_FROM são obrigatórias quando EMAIL_PROVIDER=brevo.');
      }
      return new BrevoEmailProvider({ apiKey: config.EMAIL_API_KEY, from: config.EMAIL_FROM });
  }
}

export { BrevoEmailProvider } from './brevo.js';
export { FakeEmailProvider } from './fake.js';
export { LogEmailProvider } from './log.js';
export type * from './types.js';
