import { z } from 'zod';
import { resumoSchema } from '@/features/materials/types/material';

/** Contrato de `POST /agent/conteudos/runs`, ver docs/agentes/conteudos.md. */
export const MAX_CARACTERES_DA_MENSAGEM = 2000;

export const audioPreparadoSchema = z.object({
  id: z.string(),
  origemTipo: z.enum(['resumo', 'material', 'texto']),
  estilo: z.enum(['calmo', 'animado']),
  /** O texto a narrar: serve também para o Ouvir do navegador quando a voz natural falha. */
  textoFinal: z.string(),
  caracteres: z.number(),
});

export const artifactSchema = z.discriminatedUnion('tipo', [
  resumoSchema.extend({ tipo: z.literal('resumo') }),
  audioPreparadoSchema.extend({ tipo: z.literal('audio') }),
]);
export type Artifact = z.infer<typeof artifactSchema>;

export const respostaDosConteudosSchema = z.object({
  runId: z.string(),
  /** `completed`, `tool_errors`, `max_iterations` ou `failed`. */
  status: z.string(),
  mensagem: z.string(),
  artifacts: z.array(artifactSchema).default([]),
  iteracoes: z.number().optional(),
});
export type RespostaDosConteudos = z.infer<typeof respostaDosConteudosSchema>;
