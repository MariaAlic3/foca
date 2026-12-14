import { createApp } from './app.js';
import { createAuth, prismaParaAuth } from './lib/auth.js';
import { loadConfig } from './lib/config.js';
import { createLogger } from './lib/logger.js';
import { iniciarSentry } from './lib/sentry.js';
import { createPrismaClient } from './lib/prisma.js';
import { createUsageService } from './modules/usage/usage.service.js';
import { FakeLlmProvider, createLlmProvider } from './providers/llm/index.js';
import { roteiroDoFake } from './providers/llm/fake-roteiro.js';
import { createEmailProvider } from './providers/email/index.js';
import { createSttProvider } from './providers/stt/index.js';

// Falha ao subir, com a lista de variáveis inválidas, se a configuração estiver errada.
function carregarConfig() {
  try {
    return loadConfig();
  } catch (erro) {
    console.error((erro as Error).message);
    process.exit(1);
  }
}

const config = carregarConfig();
if (config.NODE_ENV === 'test') {
  // Em modo de teste o requireAuth aceita o cabeçalho x-test-user-id: o servidor real nunca pode subir assim.
  console.error('NODE_ENV=test não é permitido ao subir o servidor.');
  process.exit(1);
}
const logger = createLogger(config);
iniciarSentry(config);
if (!config.DATABASE_URL) {
  console.error('Defina DATABASE_URL (veja .env.example e a seção de banco do AGENTS.md): o login precisa do banco.');
  process.exit(1);
}
const prisma = createPrismaClient(config.DATABASE_URL);
const auth = createAuth(config, prismaParaAuth(prisma), createEmailProvider(config, logger), logger);
// Sem GROQ_API_KEY em desenvolvimento a API sobe, mas a rota de áudio dos materiais não é registrada.
function criarStt() {
  try {
    return createSttProvider(config);
  } catch (erro) {
    logger.warn({ motivo: (erro as Error).message }, 'Transcrição indisponível: a rota de áudio não foi registrada');
    return undefined;
  }
}
// Sem a chave do provedor de IA (GEMINI_API_KEY no padrão) em desenvolvimento a API sobe: listar e ler resumos funcionam e gerar responde 503 AI_UNAVAILABLE.
function criarLlm() {
  try {
    // Com AI_PROVIDER=fake (e2e da pilha real e desenvolvimento sem cota), o fake segue um roteiro fixo em vez de fila.
    if (config.AI_PROVIDER === 'fake')
      return new FakeLlmProvider([], config.AI_MODEL, (chamada) => roteiroDoFake(chamada));
    return createLlmProvider(config);
  } catch (erro) {
    logger.warn({ motivo: (erro as Error).message }, 'IA de texto indisponível: gerar resumo vai responder 503');
    return undefined;
  }
}
const app = createApp({
  config,
  logger,
  auth,
  prisma,
  stt: criarStt(),
  llm: criarLlm(),
  usage: createUsageService(prisma, config),
});

const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT, env: config.NODE_ENV }, 'API no ar');
});

function encerrar(sinal: string) {
  logger.info({ sinal }, 'encerrando');
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
}
process.on('SIGTERM', () => encerrar('SIGTERM'));
process.on('SIGINT', () => encerrar('SIGINT'));
