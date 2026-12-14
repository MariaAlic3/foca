import { NotFoundError } from '../../lib/errors.js';
import type { Logger } from '../../lib/logger.js';
import type { TtsProvider } from '../../providers/tts/types.js';
import type { UsageGate } from '../usage/usage.service.js';
import type { AudioRepository } from './audio.repository.js';

export class AudioService {
  constructor(
    private readonly repository: AudioRepository,
    private readonly tts: TtsProvider,
    private readonly usage: UsageGate,
    private readonly logger?: Logger,
  ) {}

  /**
   * Gera a voz natural de um AudioScript da pessoa (AV-02). O WAV só existe em memória.
   * Conta os caracteres no limite diário (`TTS_DAILY_CHARS`) ANTES de chamar o provedor: passou do limite, 429
   * `DAILY_LIMIT_REACHED` sem gastar o TTS (AV-04). Se o provedor falhar, o uso é devolvido.
   */
  async gerarWav(userId: string, id: string): Promise<Buffer> {
    const audio = await this.repository.buscar(userId, id);
    if (!audio) throw new NotFoundError('Áudio não encontrado.');

    const uso = await this.usage.consume(userId, 'caracteres_tts', audio.caracteres);
    try {
      return await this.tts.synthesize({ texto: audio.textoFinal, estilo: audio.estilo });
    } catch (erro) {
      await this.usage.devolver(userId, 'caracteres_tts', audio.caracteres, uso.dia).catch((falha: unknown) => {
        this.logger?.error({ err: falha }, 'não foi possível devolver o uso de voz natural');
      });
      throw erro;
    }
  }
}
