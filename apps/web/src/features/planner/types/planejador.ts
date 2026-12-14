import { z } from 'zod';

/** Contrato das rotas do Planejador (HOM-06 e HOM-07), ver specs/HOM-08-aba-planejar.md, seção 1. */
export const MAX_CARACTERES_DA_MENSAGEM = 2000;

export const itemDePropostaSchema = z.object({
  acao: z.enum(['criar', 'reagendar']),
  tarefaId: z.string().optional(),
  titulo: z.string().optional(),
  materia: z.string().optional(),
  /** Dia no formato AAAA-MM-DD (Brasília). */
  dataPlanejada: z.string(),
  duracaoMin: z.number(),
  /** Só em `reagendar`: o instante (UTC) em que a tarefa estava planejada, ou null. */
  dataAnterior: z.string().nullable().optional(),
});
export type ItemDeProposta = z.infer<typeof itemDePropostaSchema>;

export const propostaSchema = z.object({
  id: z.string(),
  explicacao: z.string(),
  itens: z.array(itemDePropostaSchema),
  status: z.enum(['pendente', 'aplicada', 'rejeitada']),
});
export type Proposta = z.infer<typeof propostaSchema>;

export const respostaDaExecucaoSchema = z.object({
  runId: z.string(),
  status: z.string(),
  mensagem: z.string(),
  proposta: propostaSchema.optional(),
  iteracoes: z.number().optional(),
});
export type RespostaDaExecucao = z.infer<typeof respostaDaExecucaoSchema>;

export const execucaoSchema = z.object({
  id: z.string(),
  ferramentas: z.array(z.object({ tool: z.string(), ok: z.boolean() })),
});

export const resultadoDaDecisaoSchema = z.object({
  id: z.string(),
  status: z.string(),
  criadas: z.number().optional(),
  reagendadas: z.number().optional(),
});
export type ResultadoDaDecisao = z.infer<typeof resultadoDaDecisaoSchema>;

/** Nome de cada tool em português, para a lista "Consultou ...". */
export const NOMES_DAS_TOOLS: Record<string, string> = {
  listar_tarefas: 'suas tarefas',
  consultar_foco: 'suas sessões de foco',
  ler_material: 'um material',
  propor_plano: 'a proposta de plano',
};
