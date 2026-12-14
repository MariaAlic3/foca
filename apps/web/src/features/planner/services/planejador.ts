import { comLimiteDeTempo, requisitarApi } from '@/lib/api/cliente';
import {
  execucaoSchema,
  respostaDaExecucaoSchema,
  resultadoDaDecisaoSchema,
  type RespostaDaExecucao,
  type ResultadoDaDecisao,
} from '../types/planejador';

/** Mesmo limite das consultas (TAR-07). O Planejador chama o modelo mais de uma vez, então pode demorar. */
export const LIMITE_DO_PLANEJADOR_MS = 90_000;

/** `POST /agent/planejador/runs`. Nunca é repetido sozinho: cada execução gasta a cota do dia (PLA-11). */
export function pedirAoPlanejador(mensagem: string): Promise<RespostaDaExecucao> {
  return comLimiteDeTempo(
    (sinal) =>
      requisitarApi('/agent/planejador/runs', respostaDaExecucaoSchema, {
        metodo: 'POST',
        corpo: { mensagem },
        sinal,
      }),
    LIMITE_DO_PLANEJADOR_MS,
  );
}

/** Nomes das tools que a execução usou, sem repetir, na ordem em que apareceram (PLA-04). */
export async function ferramentasDaExecucao(runId: string): Promise<string[]> {
  const execucao = await requisitarApi(`/agent/runs/${encodeURIComponent(runId)}`, execucaoSchema);
  return [...new Set(execucao.ferramentas.map((f) => f.tool))];
}

export function confirmarProposta(id: string): Promise<ResultadoDaDecisao> {
  return requisitarApi(`/agent/proposals/${encodeURIComponent(id)}/confirm`, resultadoDaDecisaoSchema, {
    metodo: 'POST',
  });
}

export function rejeitarProposta(id: string): Promise<ResultadoDaDecisao> {
  return requisitarApi(`/agent/proposals/${encodeURIComponent(id)}/reject`, resultadoDaDecisaoSchema, {
    metodo: 'POST',
  });
}
