import type {
  GenerateParams,
  GenerateStructuredParams,
  LlmProvider,
  LlmResponse,
  StructuredResponse,
} from '../apps/api/src/providers/llm/index.js';

/** Teto padrão de chamadas ao modelo por rodada de evals (uma rodada completa faz cerca de 25; sobra margem para repetições). */
export const TETO_PADRAO_DE_CHAMADAS = 60;

/** Estourou o teto de chamadas da rodada: o runner para de chamar o modelo (spec CI-09). */
export class OrcamentoEstouradoError extends Error {
  constructor(maximo: number) {
    super(`Teto de ${String(maximo)} chamadas ao modelo atingido nesta rodada de evals (EVALS_MAX_CALLS).`);
    this.name = 'OrcamentoEstouradoError';
  }
}

export interface ProvedorComOrcamento extends LlmProvider {
  /** Quantas chamadas ao modelo já foram feitas (as recusadas pelo teto não contam). */
  chamadasFeitas(): number;
  /** O teto foi atingido e alguma chamada foi recusada. */
  estourou(): boolean;
}

/**
 * Envolve o provedor de IA e conta cada chamada ao modelo. Ao passar do teto, recusa a chamada SEM chamar o provedor,
 * para a cota da chave do Gemini cadastrada no GitHub não estourar, mesmo que um eval repita ou entre em laço.
 */
export function comOrcamento(llm: LlmProvider, maximo: number): ProvedorComOrcamento {
  let feitas = 0;
  let recusou = false;

  function reservar(): void {
    if (feitas >= maximo) {
      recusou = true;
      throw new OrcamentoEstouradoError(maximo);
    }
    feitas += 1;
  }

  return {
    name: llm.name,
    model: llm.model,
    // async: o estouro do teto chega como Promise rejeitada, como qualquer falha do provedor
    async generate(params: GenerateParams): Promise<LlmResponse> {
      reservar();
      return await llm.generate(params);
    },
    async generateStructured<T>(params: GenerateStructuredParams<T>): Promise<StructuredResponse<T>> {
      reservar();
      return await llm.generateStructured(params);
    },
    chamadasFeitas: () => feitas,
    estourou: () => recusou,
  };
}

/** Lê EVALS_MAX_CALLS: inteiro positivo, senão o padrão. */
export function lerTeto(valor: string | undefined): number {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : TETO_PADRAO_DE_CHAMADAS;
}
