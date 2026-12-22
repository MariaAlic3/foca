import type { Express } from 'express';
import request from 'supertest';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { createApp } from '../app.js';
import { createAuth, prismaParaAuth } from '../lib/auth.js';
import { loadConfig, type Config } from '../lib/config.js';
import { createLogger } from '../lib/logger.js';
import type { PrismaClient } from '../lib/prisma.js';
import { TEST_USER_HEADER } from '../middlewares/require-auth.js';
import type { UsageGate } from '../modules/usage/usage.service.js';
import { FakeEmailProvider } from '../providers/email/fake.js';
import type { LlmProvider } from '../providers/llm/index.js';
import type { SttProvider } from '../providers/stt/types.js';
import type { TtsProvider } from '../providers/tts/types.js';

/** Monta o app para testes de rota. O padrão é NODE_ENV=test (logger silencioso e bypass de autenticação ligado). */
export function buildTestApp(
  env: Record<string, string> = {},
  prisma?: PrismaClient,
  extras: { tts?: TtsProvider; stt?: SttProvider; usage?: UsageGate; llm?: LlmProvider } = {},
): { app: Express; config: Config } {
  const config = loadConfig({ NODE_ENV: 'test', ...env });
  const app = createApp({
    config,
    logger: createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' }),
    prisma,
    tts: extras.tts,
    stt: extras.stt,
    // Testes de rota sem banco não limitam; com banco e sem `usage`, vale o serviço real (app.ts).
    usage: extras.usage,
    llm: extras.llm,
  });
  return { app, config };
}

/**
 * Monta o app com o Better Auth de verdade (cadastro, login e sessão em cookie), mas com o banco
 * em memória (ou o Prisma de teste, se passado, para as rotas que dependem do banco). Use quando o teste precisa de sessão real; para o resto, prefira buildTestApp e como().
 */
export function buildAuthTestApp(
  env: Record<string, string> = {},
  prisma?: PrismaClient,
): {
  app: Express;
  config: Config;
  /** E-mails que a API "enviou" (recuperação de senha). */
  email: FakeEmailProvider;
} {
  const config = loadConfig({ NODE_ENV: 'test', ...env });
  const banco = prisma
    ? prismaParaAuth(prisma)
    : memoryAdapter({
        user: [],
        session: [],
        account: [],
        verification: [],
      });
  const email = new FakeEmailProvider();
  const auth = createAuth(config, banco, email);
  const app = createApp({
    config,
    logger: createLogger({ NODE_ENV: 'test', LOG_LEVEL: 'silent' }),
    auth,
    prisma,
  });
  return { app, config, email };
}

/** Atalho para chamar a API como um usuário: `como(app, 'u1').get('/api/v1/...')`. */
export function como(app: Express, userId: string) {
  const agente = request(app);
  return {
    get: (url: string) => agente.get(url).set(TEST_USER_HEADER, userId),
    post: (url: string) => agente.post(url).set(TEST_USER_HEADER, userId),
    patch: (url: string) => agente.patch(url).set(TEST_USER_HEADER, userId),
    delete: (url: string) => agente.delete(url).set(TEST_USER_HEADER, userId),
  };
}

export { request };

/** Tipo do cliente devolvido por `como(app, userId)`. */
export type ClienteComo = ReturnType<typeof como>;
