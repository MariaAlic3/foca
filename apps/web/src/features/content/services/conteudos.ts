import { comLimiteDeTempo, requisitarApi } from '@/lib/api/cliente';
import { respostaDosConteudosSchema, type RespostaDosConteudos } from '../types/conteudos';

/** Mesmo limite do Planejador: o agente chama o modelo mais de uma vez, então pode demorar. */
export const LIMITE_DOS_CONTEUDOS_MS = 90_000;

/** `POST /agent/conteudos/runs`. Nunca é repetido sozinho: cada execução gasta a cota do dia (CON-11). */
export function pedirAosConteudos(mensagem: string): Promise<RespostaDosConteudos> {
  return comLimiteDeTempo(
    (sinal) =>
      requisitarApi('/agent/conteudos/runs', respostaDosConteudosSchema, {
        metodo: 'POST',
        corpo: { mensagem },
        sinal,
      }),
    LIMITE_DOS_CONTEUDOS_MS,
  );
}
