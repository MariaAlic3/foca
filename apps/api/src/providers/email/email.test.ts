import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../lib/config.js';
import { BrevoEmailProvider } from './brevo.js';
import { createEmailProvider, FakeEmailProvider, LogEmailProvider } from './index.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

const MENSAGEM = {
  to: 'ana@example.com',
  subject: 'Assunto',
  text: 'Link: https://app.example/reset-password/TOKEN-SECRETO',
};
const PRODUCAO = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://x',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  BETTER_AUTH_URL: 'https://api.example',
  TRUST_PROXY: '2',
};

describe('provedor de e-mail', () => {
  it('SES-16: o Brevo recebe remetente, destinatário, assunto e texto, com a chave só no cabeçalho', async () => {
    const fetchSimulado = vi.fn<typeof fetch>(() => Promise.resolve(new Response('{}', { status: 201 })));
    vi.stubGlobal('fetch', fetchSimulado);

    await new BrevoEmailProvider({ apiKey: 'chave-do-brevo', from: 'foca@example.com' }).send(MENSAGEM);

    const [url, init] = fetchSimulado.mock.calls[0] ?? [];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((init?.headers as Record<string, string>)['api-key']).toBe('chave-do-brevo');
    const corpo = JSON.parse(init?.body as string) as Record<string, unknown>;
    expect(corpo).toMatchObject({
      sender: { email: 'foca@example.com' },
      to: [{ email: 'ana@example.com' }],
      subject: 'Assunto',
      textContent: MENSAGEM.text,
    });
    expect(JSON.stringify(corpo)).not.toContain('chave-do-brevo');
  });

  it('SES-16: falha do Brevo vira erro sem o corpo do e-mail nem o link com o token', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => Promise.resolve(new Response('{"message":"ana@example.com"}', { status: 401 }))),
    );

    const envio = new BrevoEmailProvider({ apiKey: 'k', from: 'foca@example.com' }).send(MENSAGEM);

    await expect(envio).rejects.toThrow('HTTP 401');
    await expect(envio).rejects.not.toThrow(/TOKEN-SECRETO|ana@example\.com/);
  });

  it('SES-17: em desenvolvimento o provedor de log escreve o e-mail, para a pessoa copiar o link', async () => {
    const logger = { info: vi.fn(), warn: vi.fn() };

    await new LogEmailProvider(logger, false).send(MENSAGEM);

    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('TOKEN-SECRETO'));
  });

  it('SES-17: em produção o provedor de log não escreve o link (o token é segredo)', async () => {
    const logger = { info: vi.fn(), warn: vi.fn() };

    await new LogEmailProvider(logger, true).send(MENSAGEM);

    expect(logger.info).not.toHaveBeenCalled();
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('TOKEN-SECRETO');
  });

  it('SES-18: o padrão é `log` (a API sobe sem serviço de e-mail) e o fake não é aceito em produção', () => {
    expect(loadConfig({ NODE_ENV: 'development' }).EMAIL_PROVIDER).toBe('log');
    expect(loadConfig(PRODUCAO).EMAIL_PROVIDER).toBe('log');
    expect(() => loadConfig({ ...PRODUCAO, EMAIL_PROVIDER: 'fake' })).toThrow('EMAIL_PROVIDER');
  });

  it('SES-18: com EMAIL_PROVIDER=brevo a chave e o remetente são obrigatórios', () => {
    expect(() => loadConfig({ ...PRODUCAO, EMAIL_PROVIDER: 'brevo' })).toThrow('EMAIL_API_KEY');
    const config = loadConfig({
      ...PRODUCAO,
      EMAIL_PROVIDER: 'brevo',
      EMAIL_API_KEY: 'k',
      EMAIL_FROM: 'foca@example.com',
    });
    expect(createEmailProvider(config, { info: vi.fn(), warn: vi.fn() }).name).toBe('brevo');
  });

  it('SES-18: o provedor fake guarda os e-mails em memória', async () => {
    const fake = new FakeEmailProvider();

    await fake.send(MENSAGEM);

    expect(fake.enviados).toEqual([MENSAGEM]);
  });
});
