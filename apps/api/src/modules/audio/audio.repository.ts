import type { PrismaClient } from '../../lib/prisma.js';
import type { AudioParaNarrar, AudioPreparado } from './audio.schemas.js';

/** Dados de um áudio novo. `userId` vem sempre da sessão. */
export interface NovoAudio {
  origemTipo: AudioPreparado['origemTipo'];
  origemId: string | null;
  textoFinal: string;
  estilo: AudioPreparado['estilo'];
}

const campos = { id: true, origemTipo: true, estilo: true, textoFinal: true, caracteres: true } as const;

export class AudioRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /** Só o áudio da própria pessoa; de outra pessoa ou inexistente, null. */
  buscar(userId: string, id: string): Promise<AudioParaNarrar | null> {
    return this.prisma.audioScript.findFirst({
      where: { id, userId },
      select: { textoFinal: true, estilo: true, caracteres: true },
    });
  }

  buscarPreparado(userId: string, id: string): Promise<AudioPreparado | null> {
    return this.prisma.audioScript.findFirst({ where: { id, userId }, select: campos });
  }

  criar(userId: string, audio: NovoAudio): Promise<AudioPreparado> {
    return this.prisma.audioScript.create({
      data: { userId, ...audio, caracteres: audio.textoFinal.length },
      select: campos,
    });
  }

  /** Resumo da própria pessoa. De outra pessoa ou inexistente, null. */
  buscarResumo(userId: string, id: string) {
    return this.prisma.summary.findFirst({
      where: { id, userId },
      select: { titulo: true, resumo: true, pontosChave: true },
    });
  }

  /** Material da própria pessoa, com o texto completo. De outra pessoa ou inexistente, null. */
  buscarMaterial(userId: string, id: string) {
    return this.prisma.material.findFirst({ where: { id, userId }, select: { titulo: true, textoCompleto: true } });
  }
}
