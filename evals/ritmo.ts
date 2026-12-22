import { AiUnavailableError } from '../apps/api/src/lib/errors.js';
import type {
  GenerateParams,
  GenerateStructuredParams,
  LlmProvider,
  LlmResponse,
  StructuredResponse,
} from '../apps/api/src/providers/llm/index.js';

/**
 * Pedidos por minuto padrão dos evals. O plano gratuito do Gemini limita pedidos por minuto, por projeto e por modelo
 * (o valor exato aparece só no painel do AI Studio), e uma rodada sem pausa passa disso e leva 429 (decisão 69).
 */
export const RPM_PADRAO = 10;

/** Relógio e espera injetáveis, para o teste não esperar de verdade. */
export interface RelogioDoRitmo {
  agora(): number;
  /** Espera `ms`. Se o `signal` for cancelado, rejeita. */
  esperar(ms: number, signal?: AbortSignal): Promise<void>;
}

const RELOGIO_REAL: RelogioDoRitmo = {
  agora: () => Date.now(),
  esperar: (ms, signal) =>
    new Promise<void>((resolve, reject) => {
      if (signal?.aborted) {
        reject(signal.reason);
        return;
      }
      const aoCancelar = () => {
        clearTimeout(timer);
        reject(signal?.reason);
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', aoCancelar);
        resolve();
      }, ms);
      signal?.addEventListener('abort', aoCancelar, { once: true });
    }),
};

/**
 * Envolve o provedor de IA e garante um intervalo mínimo (60 s / `rpm`) entre o início de duas chamadas, para a
 * rodada de evals ficar abaixo do limite de pedidos por minuto do plano gratuito. Não repete chamada: um erro do
 * provedor (inclusive 429) passa direto. Chamadas simultâneas entram em fila, cada uma um intervalo depois da anterior.
 *
 * Ordem de composição: `comOrcamento(comRitmo(provedor, rpm), teto)`. Com o teto por fora, a chamada que ele recusa
 * lança antes de chegar aqui e não espera intervalo nenhum.
 *
 * A espera acontece antes do provedor: conta no tempo total do agente (AGENT_TIMEOUT_MS, via `signal`) e no pedido de
 * resumo (SUMMARY_TIMEOUT_MS), mas não no AI_CALL_TIMEOUT_MS, que o próprio provedor mede em volta da chamada.
 */
export function comRitmo(llm: LlmProvider, rpm: number, relogio: RelogioDoRitmo = RELOGIO_REAL): LlmProvider {
  const intervaloMs = Math.ceil(60_000 / rpm);
  let proximaLiberada = 0;

  async function aguardarVez(signal: AbortSignal | undefined): Promise<void> {
    if (signal?.aborted) throw new AiUnavailableError(undefined, { cause: signal.reason });
    const agora = relogio.agora();
    // Reserva a vaga antes de esperar: quem chega junto pega a vaga seguinte
    const inicio = Math.max(agora, proximaLiberada);
    proximaLiberada = inicio + intervaloMs;
    if (inicio <= agora) return;
    try {
      await relogio.esperar(inicio - agora, signal);
    } catch (cause) {
      // Cancelar vira AiUnavailableError, como no provedor: o loop do agente trata como falha de IA
      throw new AiUnavailableError(undefined, { cause });
    }
  }

  return {
    name: llm.name,
    model: llm.model,
    async generate(params: GenerateParams): Promise<LlmResponse> {
      await aguardarVez(params.signal);
      return await llm.generate(params);
    },
    async generateStructured<T>(params: GenerateStructuredParams<T>): Promise<StructuredResponse<T>> {
      await aguardarVez(params.signal);
      return await llm.generateStructured(params);
    },
  };
}

/** Lê EVALS_MAX_RPM: inteiro positivo, senão o padrão. */
export function lerRpm(valor: string | undefined): number {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : RPM_PADRAO;
}
