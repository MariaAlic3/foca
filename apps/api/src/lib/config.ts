import { z } from 'zod';

const vazioParaUndefined = (valor: unknown) => (valor === '' ? undefined : valor);
const opcional = <T extends z.ZodType>(schema: T) => z.preprocess(vazioParaUndefined, schema.optional());
/** Limite diário de uso: inteiro de 0 para cima (0 desliga o recurso). */
const limite = (padrao: number) => z.coerce.number().int().min(0).default(padrao);
/** Prazo em milissegundos: inteiro de 10.000 (10 s) para cima; vazio usa o padrão. */
export const PRAZO_MINIMO_MS = 10_000;
const prazoEmMs = (padrao: number) =>
  z.preprocess(
    vazioParaUndefined,
    z.coerce
      .number()
      .int()
      .min(PRAZO_MINIMO_MS, `deve ser no mínimo ${String(PRAZO_MINIMO_MS)} (10 s)`)
      .default(padrao),
  );

/** Modelo de IA de texto de cada provedor, quando AI_MODEL não é definido. Confirme os nomes nos consoles. */
export const MODELO_PADRAO_DA_IA = {
  gemini: 'gemini-3.5-flash-lite',
  groq: 'openai/gpt-oss-120b',
  fake: 'fake',
} as const;

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    WEB_ORIGIN: z.url().default('http://localhost:5173'),
    // Quantos proxies ficam na frente da API (Vercel e Render em produção: 2). Define de onde vem o IP do rate limit.
    // Em produção é obrigatória (sem padrão silencioso): errada, o rate limit bloqueia todo mundo junto ou deixa forjar o IP.
    TRUST_PROXY: opcional(z.coerce.number().int().min(0).max(5)),
    // Rate limit: requisições por minuto por IP em toda a API, e tentativas de cadastro e login por IP em 15 minutos.
    API_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),
    // Obrigatórias em produção. Em desenvolvimento, o server.ts exige só DATABASE_URL.
    DATABASE_URL: opcional(z.string().min(1)),
    BETTER_AUTH_SECRET: opcional(z.string().min(1)),
    BETTER_AUTH_URL: opcional(z.url()),
    // Monitoramento de erros (plano gratuito do Sentry). Sem valor, o envio fica desligado.
    SENTRY_DSN: opcional(z.url()),
    // IA de texto (providers/llm). A chave do Gemini só é exigida ao criar o provedor, não ao subir a API.
    AI_PROVIDER: z.enum(['gemini', 'groq', 'fake']).default('gemini'),
    // Sem AI_MODEL, vale o modelo padrão do provedor escolhido (MODELO_PADRAO_DA_IA).
    AI_MODEL: opcional(z.string().min(1)),
    GEMINI_API_KEY: opcional(z.string().min(1)),
    // Tempo limite por chamada ao modelo e orçamento total de um pedido de resumo (TLM-01, TLM-04). O front desiste em
    // 90 s, então o total fica abaixo disso. Mínimo de 10 s: prazo menor derruba chamadas legítimas e o Gemini pode recusá-lo.
    AI_CALL_TIMEOUT_MS: prazoEmMs(60_000),
    SUMMARY_TIMEOUT_MS: prazoEmMs(80_000),
    // Resumos (MAR-06): teto de caracteres do material por chamada ao modelo. Acima disso, resume por partes.
    SUMMARY_MAX_INPUT_CHARS: z.preprocess(vazioParaUndefined, z.coerce.number().int().min(500).default(30_000)),

    // Limites diários por pessoa, aplicados pelo UsageService. Valores iniciais de docs/agentes/visao-geral.md.
    PLANNER_DAILY_LIMIT: limite(20),
    CONTENT_DAILY_LIMIT: limite(20),
    SUMMARY_DAILY_LIMIT: limite(10),
    TRANSCRIPTION_DAILY_SECONDS: limite(3600),
    TTS_DAILY_CHARS: limite(15000),
    // Agentes (docs/agentes/visao-geral.md)
    PLANNER_MAX_ITERATIONS: z.coerce.number().int().min(1).max(50).default(6),
    // Teto de horas de estudo por dia que uma proposta do Planejador pode somar (propor_plano recusa acima disso).
    PLANNER_MAX_HOURS_PER_DAY: z.coerce.number().min(0.5).max(24).default(4),
    CONTENT_MAX_ITERATIONS: z.coerce.number().int().min(1).max(50).default(8),
    AGENT_TIMEOUT_MS: z.coerce.number().int().min(1).default(45000),
    // Preço de referência do plano pago, em dólares por milhão de tokens. Só alimenta o custo estimado.
    AI_PRICE_INPUT_USD_PER_MTOK: z.coerce.number().min(0).default(0),
    AI_PRICE_OUTPUT_USD_PER_MTOK: z.coerce.number().min(0).default(0),
    // Voz natural (providers/tts, GRA-09). Sem GEMINI_API_KEY a API sobe e a rota de áudio responde 503.
    TTS_PROVIDER: z.enum(['gemini', 'fake']).default('gemini'),
    TTS_MODEL: z.string().min(1).default('gemini-3.1-flash-tts-preview'),
    TTS_VOICE: z.string().min(1).default('Kore'),
    // Transcrição de áudio (providers/stt). A chave da Groq só é exigida ao criar o provedor.
    STT_PROVIDER: z.enum(['groq', 'fake']).default('groq'),
    STT_MODEL: z.string().min(1).default('whisper-large-v3-turbo'),
    GROQ_API_KEY: opcional(z.string().min(1)),
    // E-mail da recuperação de senha (providers/email). `log` não envia nada: escreve no log (só desenvolvimento).
    EMAIL_PROVIDER: z.enum(['brevo', 'log', 'fake']).default('log'),
    EMAIL_API_KEY: opcional(z.string().min(1)),
    EMAIL_FROM: opcional(z.email()),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    for (const chave of ['AI_PROVIDER', 'TTS_PROVIDER'] as const) {
      if (env[chave] === 'fake') {
        ctx.addIssue({
          code: 'custom',
          path: [chave],
          message: 'o provedor fake é só para testes e não pode ser usado em produção',
        });
      }
    }
    if (env.EMAIL_PROVIDER === 'fake') {
      ctx.addIssue({
        code: 'custom',
        path: ['EMAIL_PROVIDER'],
        message: 'o provedor fake é só para testes e não pode ser usado em produção',
      });
    }
    if (env.EMAIL_PROVIDER === 'brevo') {
      for (const chave of ['EMAIL_API_KEY', 'EMAIL_FROM'] as const) {
        if (!env[chave])
          ctx.addIssue({ code: 'custom', path: [chave], message: 'obrigatória com EMAIL_PROVIDER=brevo' });
      }
    }
    if (env.STT_PROVIDER === 'fake') {
      ctx.addIssue({
        code: 'custom',
        path: ['STT_PROVIDER'],
        message: 'o provedor fake é só para testes e não pode ser usado em produção',
      });
    }
    // TRUST_PROXY=0 é válido (sem proxy): só a ausência do valor é erro.
    for (const chave of ['DATABASE_URL', 'BETTER_AUTH_SECRET', 'BETTER_AUTH_URL', 'TRUST_PROXY'] as const) {
      if (env[chave] === undefined || env[chave] === '') {
        ctx.addIssue({ code: 'custom', path: [chave], message: 'obrigatória em produção' });
      }
    }
    if (env.BETTER_AUTH_SECRET && env.BETTER_AUTH_SECRET.length < 32) {
      ctx.addIssue({
        code: 'custom',
        path: ['BETTER_AUTH_SECRET'],
        message: 'precisa ter ao menos 32 caracteres em produção',
      });
    }
  })
  .transform((env) => ({ ...env, AI_MODEL: env.AI_MODEL ?? MODELO_PADRAO_DA_IA[env.AI_PROVIDER] }));

export type Config = z.output<typeof envSchema>;

/**
 * Valida as variáveis de ambiente. Recebe o objeto por parâmetro (em vez de ler process.env)
 * para os testes montarem a própria configuração. Lança Error listando as variáveis inválidas,
 * sem imprimir valores (podem ser segredos).
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const resultado = envSchema.safeParse(env);
  if (!resultado.success) {
    const problemas = resultado.error.issues
      .map((issue) => `- ${issue.path.join('.') || '(env)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Variáveis de ambiente inválidas:\n${problemas}`);
  }
  return resultado.data;
}
