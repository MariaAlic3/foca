import { NotFoundError, ValidationError } from '../../lib/errors.js';
import type { PrismaClient } from '../../lib/prisma.js';
import { AudioRepository } from './audio.repository.js';
import { MAX_CARACTERES_DO_AUDIO, type AudioPreparado, type PrepararAudioInput } from './audio.schemas.js';

/**
 * Prepara o texto de um áudio (CON-03). Só salva o `AudioScript`: não chama o TTS e não gasta cota de voz. O WAV é
 * gerado depois, quando a pessoa pede a voz natural (`AudioService.gerarWav`). Tudo filtra pelo `userId`: origem
 * de outra pessoa responde 404, como se não existisse.
 */
export class AudioScriptService {
  constructor(private readonly repository: AudioRepository) {}

  async preparar(userId: string, input: PrepararAudioInput): Promise<AudioPreparado> {
    const estilo = input.estilo ?? 'calmo';

    if (input.texto !== undefined) {
      return this.repository.criar(userId, { origemTipo: 'texto', origemId: null, textoFinal: input.texto, estilo });
    }

    if (input.resumoId) {
      const resumo = await this.repository.buscarResumo(userId, input.resumoId);
      if (!resumo) throw new NotFoundError('Resumo não encontrado.');
      return this.repository.criar(userId, {
        origemTipo: 'resumo',
        origemId: input.resumoId,
        textoFinal: narracaoDoResumo(resumo),
        estilo,
      });
    }

    const material = await this.repository.buscarMaterial(userId, input.materialId ?? '');
    if (!material) throw new NotFoundError('Material não encontrado.');
    const texto = material.textoCompleto.trim();
    if (texto.length > MAX_CARACTERES_DO_AUDIO) {
      // Narrar um material inteiro e longo gasta a cota de voz do dia: o caminho é resumir antes (ou mandar um texto).
      throw new ValidationError(
        `O material tem ${String(texto.length)} caracteres e o áudio aceita até ${String(MAX_CARACTERES_DO_AUDIO)}. ` +
          'Gere um resumo e prepare o áudio dele (resumoId), ou envie um texto menor.',
      );
    }
    return this.repository.criar(userId, {
      origemTipo: 'material',
      origemId: input.materialId ?? null,
      textoFinal: texto,
      estilo,
    });
  }

  /** Áudio da própria pessoa; de outra pessoa ou inexistente responde 404. */
  async buscar(userId: string, id: string): Promise<AudioPreparado> {
    const audio = await this.repository.buscarPreparado(userId, id);
    if (!audio) throw new NotFoundError('Áudio não encontrado.');
    return audio;
  }
}

export function createAudioScriptService(prisma: PrismaClient): AudioScriptService {
  return new AudioScriptService(new AudioRepository(prisma));
}

/**
 * Texto narrado de um resumo: título e resumo e, enquanto couber no limite, os pontos-chave. Nunca passa de
 * `MAX_CARACTERES_DO_AUDIO` (o resumo sozinho já respeita 4.000, mas o título e os pontos somam).
 */
export function narracaoDoResumo(resumo: { titulo: string; resumo: string; pontosChave: string[] }): string {
  let texto = `${resumo.titulo}. ${resumo.resumo}`.trim();
  if (texto.length > MAX_CARACTERES_DO_AUDIO) return texto.slice(0, MAX_CARACTERES_DO_AUDIO).trimEnd();

  let comPontos = `${texto}\n\nPontos principais:`;
  for (const ponto of resumo.pontosChave) {
    const proximo = `${comPontos}\n- ${ponto}`;
    if (proximo.length > MAX_CARACTERES_DO_AUDIO) return texto;
    comPontos = proximo;
  }
  texto = resumo.pontosChave.length > 0 ? comPontos : texto;
  return texto;
}
