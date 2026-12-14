import { z } from 'zod';
import type { EstiloDeVoz } from '../../providers/tts/types.js';

export const idDoAudioSchema = z.object({ id: z.uuid() });

/**
 * Tamanho máximo do texto de um áudio preparado (CON-03). Fica abaixo do limite diário de voz natural
 * (`TTS_DAILY_CHARS`, 15.000 por padrão), para um áudio caber no dia e a narração não ficar longa demais.
 */
export const MAX_CARACTERES_DO_AUDIO = 5000;

/** O que a voz natural precisa de um AudioScript. */
export interface AudioParaNarrar {
  textoFinal: string;
  estilo: EstiloDeVoz;
  caracteres: number;
}

/**
 * Pedido de um áudio: de onde vem o texto (exatamente um entre resumo, material e texto livre) e o estilo.
 * É o mesmo formato que a tool `preparar_audio` recebe do modelo.
 */
export const prepararAudioSchema = z
  .object({
    resumoId: z.uuid().optional(),
    materialId: z.uuid().optional(),
    texto: z.string().trim().min(1).max(MAX_CARACTERES_DO_AUDIO).optional(),
    estilo: z.enum(['calmo', 'animado']).optional(),
  })
  .refine((o) => [o.resumoId, o.materialId, o.texto].filter((v) => v !== undefined).length === 1, {
    message: 'informe exatamente uma origem: resumoId, materialId ou texto',
  });

export type PrepararAudioInput = z.infer<typeof prepararAudioSchema>;

/** Áudio preparado, como o agente e a tela o recebem. O WAV nunca é guardado: só este texto (decisão 30). */
export interface AudioPreparado {
  id: string;
  origemTipo: 'resumo' | 'material' | 'texto';
  estilo: EstiloDeVoz;
  textoFinal: string;
  caracteres: number;
}
