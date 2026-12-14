import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '../lib/prisma.js';
import type { Config } from '../lib/config.js';
import type { Logger } from '../lib/logger.js';
import type { LlmProvider } from '../providers/llm/index.js';
import type { SttProvider } from '../providers/stt/types.js';
import type { TtsProvider } from '../providers/tts/types.js';
import { createAgentRouter } from './agent/agent.routes.js';
import { createAudioRouter } from './audio/audio.routes.js';
import { createFocusRouter } from './focus/focus.routes.js';
import type { UsageGate } from './usage/usage.service.js';
import { createHealthRouter } from './health/health.routes.js';
import { createMaterialsRouter } from './materials/materials.routes.js';
import { createProposalsRouter } from './proposals/proposals.routes.js';
import { createSubjectsRouter } from './subjects/subjects.routes.js';
import { createSummariesRouter } from './summaries/summaries.routes.js';
import { createTasksRouter } from './tasks/tasks.routes.js';

export interface ModuleDeps {
  requireAuth: RequestHandler;
  config: Pick<
    Config,
    | 'SUMMARY_MAX_INPUT_CHARS'
    | 'PLANNER_MAX_HOURS_PER_DAY'
    | 'SUMMARY_TIMEOUT_MS'
    | 'PLANNER_MAX_ITERATIONS'
    | 'CONTENT_MAX_ITERATIONS'
    | 'AGENT_TIMEOUT_MS'
    | 'AI_PRICE_INPUT_USD_PER_MTOK'
    | 'AI_PRICE_OUTPUT_USD_PER_MTOK'
  > &
    Partial<Pick<Config, 'GEMINI_API_KEY' | 'GROQ_API_KEY'>>;
  logger?: Logger;
  prisma?: PrismaClient;
  /** Voz natural. Sem ele, a rota de áudio não é registrada. */
  tts?: TtsProvider;
  /** Transcrição (MAR-03). Sem ele, a rota de áudio dos materiais não é registrada. */
  stt?: SttProvider;
  /** Limite diário de uso. */
  usage: UsageGate;
  /** IA de texto (MAR-06). Sem ele, listar e ler resumos funcionam e o POST responde 503. */
  llm?: LlmProvider;
}

/**
 * Registro dos módulos: cada módulo novo adiciona UMA linha aqui.
 * Rotas privadas recebem o requireAuth; rotas públicas (health, auth) não.
 */
export function createModulesRouter({ requireAuth, config, logger, prisma, tts, stt, usage, llm }: ModuleDeps): Router {
  const router = Router();
  router.use(createHealthRouter());
  if (prisma) {
    router.use(createSubjectsRouter(requireAuth, prisma));
    router.use(createTasksRouter(requireAuth, prisma));
    router.use(createMaterialsRouter(requireAuth, prisma, { stt, usage })); // MAR-01, MAR-03
    router.use(createSummariesRouter(requireAuth, prisma, { llm, usage, config, logger })); // MAR-06
    router.use(createFocusRouter(requireAuth, prisma)); // GRA-05
    router.use(createProposalsRouter(requireAuth, prisma, config)); // HOM-06
    router.use(createAgentRouter(requireAuth, prisma, { llm, usage, config, logger })); // HOM-07
    if (tts) router.use(createAudioRouter(requireAuth, prisma, tts, usage, logger)); // GRA-09
  }
  return router;
}
