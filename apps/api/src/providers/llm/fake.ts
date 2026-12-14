import { AiUnavailableError } from '../../lib/errors.js';
import { estimarTokens, parseStructured } from './structured.js';
import type {
  GenerateParams,
  GenerateStructuredParams,
  LlmAssistantMessage,
  LlmProvider,
  LlmResponse,
  LlmToolCall,
  LlmUsage,
  StructuredResponse,
} from './types.js';

/** Um passo do roteiro. Cada chamada ao provedor consome o próximo passo da fila. */
export type FakeStep =
  /** Resposta de texto. Em generateStructured, o texto é lido como JSON. */
  | { type: 'text'; text: string }
  /** O modelo pede tools (e, se quiser, escreve um texto junto). Só vale em generate. */
  | { type: 'toolCalls'; calls: { name: string; args?: Record<string, unknown>; id?: string }[]; text?: string }
  /** JSON válido. Em generate vira o texto da resposta; em generateStructured passa pelo schema. */
  | { type: 'json'; value: unknown }
  /** Texto que não é JSON (ou JSON quebrado). Em generateStructured vira AiUnavailableError. */
  | { type: 'invalidJson'; text?: string }
  /** Falha do provedor (cota, rede). Sempre vira AiUnavailableError. */
  | { type: 'error'; error?: unknown }
  /** Não responde: fica pendurado até o signal abortar (aí vira AiUnavailableError com o motivo). Sem signal, nunca termina. */
  | { type: 'hang' };

/** Atalhos para montar a fila: `new FakeLlmProvider([step.toolCalls('listar_tarefas'), step.text('Pronto')])`. */
export const step = {
  text: (text: string): FakeStep => ({ type: 'text', text }),
  toolCalls: (...calls: (string | { name: string; args?: Record<string, unknown>; id?: string })[]): FakeStep => ({
    type: 'toolCalls',
    calls: calls.map((chamada) => (typeof chamada === 'string' ? { name: chamada } : chamada)),
  }),
  json: (value: unknown): FakeStep => ({ type: 'json', value }),
  invalidJson: (text = '{ isto não é json'): FakeStep => ({ type: 'invalidJson', text }),
  error: (error?: unknown): FakeStep => ({ type: 'error', error }),
  hang: (): FakeStep => ({ type: 'hang' }),
};

/** O que o fake recebeu em cada chamada, para os testes conferirem prompt, tools e signal. */
export interface FakeCall {
  kind: 'generate' | 'generateStructured';
  params: GenerateParams | GenerateStructuredParams<unknown>;
}

/**
 * Provedor de IA para testes: responde o que o teste enfileirou, na ordem, sem rede e sem cota.
 * Fila vazia lança Error comum (o roteiro do teste está incompleto), não AiUnavailableError.
 */
export class FakeLlmProvider implements LlmProvider {
  readonly name = 'fake';
  readonly calls: FakeCall[] = [];
  private readonly fila: FakeStep[];

  constructor(
    steps: FakeStep[] = [],
    readonly model = 'fake',
    /**
     * Roteiro padrão: decide o passo quando a fila acaba, olhando a chamada (ver `fake-roteiro.ts`). Sem ele, fila
     * vazia continua lançando erro. A API usa isso com AI_PROVIDER=fake (e2e e desenvolvimento sem cota).
     */
    private readonly roteiro?: (chamada: FakeCall) => FakeStep | undefined,
  ) {
    this.fila = [...steps];
  }

  /** Acrescenta passos ao fim da fila. Devolve o próprio fake, para encadear. */
  enqueue(...steps: FakeStep[]): this {
    this.fila.push(...steps);
    return this;
  }

  /** Quantos passos ainda não foram consumidos. Um teste pode exigir 0 no fim. */
  get pending(): number {
    return this.fila.length;
  }

  async generate(params: GenerateParams): Promise<LlmResponse> {
    const chamada: FakeCall = { kind: 'generate', params };
    this.calls.push(chamada);
    const passo = this.proximo(params.signal, chamada);
    const entrada = params.messages.map((m) => m.content).join('\n');

    switch (passo.type) {
      case 'text':
        return resposta(passo.text, [], entrada);
      case 'json':
        return resposta(JSON.stringify(passo.value), [], entrada);
      case 'invalidJson':
        return resposta(passo.text ?? '{ isto não é json', [], entrada);
      case 'toolCalls': {
        const toolCalls: LlmToolCall[] = passo.calls.map((chamada, i) => ({
          id: chamada.id ?? `fake-call-${this.calls.length}-${i + 1}`,
          name: chamada.name,
          args: chamada.args ?? {},
        }));
        return resposta(passo.text ?? '', toolCalls, entrada);
      }
      case 'error':
        throw new AiUnavailableError(undefined, { cause: passo.error });
      case 'hang':
        return pendurar(params.signal);
    }
  }

  async generateStructured<T>(params: GenerateStructuredParams<T>): Promise<StructuredResponse<T>> {
    const chamada: FakeCall = { kind: 'generateStructured', params: params as GenerateStructuredParams<unknown> };
    this.calls.push(chamada);
    const passo = this.proximo(params.signal, chamada);
    const entrada = params.messages.map((m) => m.content).join('\n');

    switch (passo.type) {
      case 'text':
        return estruturada(passo.text, params, entrada);
      case 'json':
        return estruturada(JSON.stringify(passo.value), params, entrada);
      case 'invalidJson':
        return estruturada(passo.text ?? '{ isto não é json', params, entrada);
      case 'toolCalls':
        throw new Error('FakeLlmProvider: passo toolCalls não vale em generateStructured');
      case 'error':
        throw new AiUnavailableError(undefined, { cause: passo.error });
      case 'hang':
        return pendurar(params.signal);
    }
  }

  private proximo(signal: AbortSignal | undefined, chamada: FakeCall): FakeStep {
    if (signal?.aborted) {
      throw new AiUnavailableError(undefined, { cause: signal.reason });
    }
    const passo = this.fila.shift() ?? this.roteiro?.(chamada);
    if (!passo) {
      throw new Error('FakeLlmProvider: a fila de respostas acabou. Enfileire mais passos no teste.');
    }
    return passo;
  }
}

/** Promessa que só termina quando o signal aborta (rejeita com o motivo). */
function pendurar(signal: AbortSignal | undefined): Promise<never> {
  return new Promise<never>((_, rejeitar) => {
    if (!signal) return;
    const falhar = () => {
      rejeitar(new AiUnavailableError(undefined, { cause: signal.reason }));
    };
    if (signal.aborted) falhar();
    else signal.addEventListener('abort', falhar, { once: true });
  });
}

function uso(entrada: string, saida: string): LlmUsage {
  return { inputTokens: estimarTokens(entrada), outputTokens: estimarTokens(saida) };
}

function resposta(text: string, toolCalls: LlmToolCall[], entrada: string): LlmResponse {
  const assistantMessage: LlmAssistantMessage = { role: 'assistant', content: text };
  if (toolCalls.length > 0) assistantMessage.toolCalls = toolCalls;
  return { text, toolCalls, assistantMessage, usage: uso(entrada, text), latencyMs: 0 };
}

function estruturada<T>(text: string, params: GenerateStructuredParams<T>, entrada: string): StructuredResponse<T> {
  return { data: parseStructured(text, params.schema), usage: uso(entrada, text), latencyMs: 0 };
}
