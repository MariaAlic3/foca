import { Router, type RequestHandler } from 'express';
import { docs } from '../../lib/openapi.js';
import type { Logger } from '../../lib/logger.js';
import type { PrismaClient } from '../../lib/prisma.js';
import { criarLimiteDeUsoPesado } from '../../middlewares/rate-limit.js';
import type { TtsProvider } from '../../providers/tts/types.js';
import { AudioController } from './audio.controller.js';
import { AudioRepository } from './audio.repository.js';
import { idDoAudioSchema } from './audio.schemas.js';
import { AudioService } from './audio.service.js';
import type { UsageGate } from '../usage/usage.service.js';

docs.registrar({
  metodo: 'get',
  caminho: '/audio/:id/wav',
  resumo: 'Gera a voz natural (Gemini TTS) de um áudio preparado, sob demanda e sem guardar',
  tag: 'Áudio',
  privada: true,
  parametros: idDoAudioSchema,
  respostas: {
    200: { descricao: 'Arquivo WAV (PCM 16 bits, mono).', binario: 'audio/wav' },
    429: { descricao: 'Acabou o limite diário de caracteres de voz natural (DAILY_LIMIT_REACHED).' },
    503: { descricao: 'Voz natural indisponível (sem cota, fora do ar ou sem chave): use o Ouvir do navegador.' },
  },
});

export function createAudioRouter(
  requireAuth: RequestHandler,
  prisma: PrismaClient,
  tts: TtsProvider,
  usage: UsageGate,
  logger?: Logger,
): Router {
  const controller = new AudioController(new AudioService(new AudioRepository(prisma), tts, usage, logger));
  const router = Router();
  // Gasta cota de IA: limite de uso pesado por pessoa (ANI-07).
  router.use('/audio', requireAuth, criarLimiteDeUsoPesado());
  router.get('/audio/:id/wav', controller.wav);
  return router;
}
