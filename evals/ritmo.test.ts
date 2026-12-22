import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AiUnavailableError } from '../apps/api/src/lib/errors.js';
import { FakeLlmProvider, step, type LlmProvider } from '../apps/api/src/providers/llm/index.js';
import { comOrcamento, OrcamentoEstouradoError } from './orcamento.js';
import { comRitmo, lerRpm, RPM_PADRAO, type RelogioDoRitmo } from './ritmo.js';

const mensagens = [{ role: 'user' as const, content: 'oi' }];
const schema = z.object({ x: z.string() });

/** Relógio manual: `esperar` não espera de verdade, só anota o pedido e avança a hora. */
function relogioFalso() {
  let agora = 0;
  const esperas: number[] = [];
  const relogio: RelogioDoRitmo = {
    agora: () => agora,
    esperar: (ms) => {
      esperas.push(ms);
      agora += ms;
      return Promise.resolve();
    },
  };
  return { relogio, esperas, passar: (ms: number) => (agora += ms) };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('ritmo das chamadas ao modelo nos evals', () => {
  it('CI-10: a primeira chamada não espera', async () => {
    const { relogio, esperas } = relogioFalso();
    const llm = comRitmo(new FakeLlmProvider([step.text('a')]), 10, relogio);

    await llm.generate({ messages: mensagens });

    expect(esperas).toEqual([]);
  });

  it('CI-10: as chamadas seguintes esperam o intervalo de 60 s dividido pelo limite (10 por minuto: 6 s)', async () => {
    const { relogio, esperas } = relogioFalso();
    const llm = comRitmo(new FakeLlmProvider([step.text('a'), step.text('b'), step.text('c')]), 10, relogio);

    await llm.generate({ messages: mensagens });
    await llm.generate({ messages: mensagens });
    await llm.generate({ messages: mensagens });

    expect(esperas).toEqual([6000, 6000]);
  });

  it('CI-10: descontou o tempo que a chamada anterior já levou, e não espera se o intervalo já passou', async () => {
    const { relogio, esperas, passar } = relogioFalso();
    const llm = comRitmo(new FakeLlmProvider([step.text('a'), step.text('b'), step.text('c')]), 10, relogio);

    await llm.generate({ messages: mensagens });
    passar(4000); // a primeira chamada e o resto do eval levaram 4 s
    await llm.generate({ messages: mensagens });
    passar(7000); // passou mais que os 6 s
    await llm.generate({ messages: mensagens });

    expect(esperas).toEqual([2000]);
  });

  it('CI-10: a resposta estruturada segue o mesmo ritmo', async () => {
    const { relogio, esperas } = relogioFalso();
    const llm = comRitmo(new FakeLlmProvider([step.text('a'), step.json({ x: 'b' })]), 20, relogio);

    await llm.generate({ messages: mensagens });
    const r = await llm.generateStructured({ messages: mensagens, schema });

    expect(r.data).toEqual({ x: 'b' });
    expect(esperas).toEqual([3000]);
  });

  it('CI-10: chamadas simultâneas entram em fila, cada uma um intervalo depois da anterior', async () => {
    const { relogio, esperas } = relogioFalso();
    const llm = comRitmo(new FakeLlmProvider([step.text('a'), step.text('b'), step.text('c')]), 10, relogio);

    await Promise.all([1, 2, 3].map(() => llm.generate({ messages: mensagens })));

    // O relógio falso avança a cada espera: duas esperas de 6 s somam as 12 s até a terceira vaga
    expect(esperas).toEqual([6000, 6000]);
    expect(relogio.agora()).toBe(12000);
  });

  it('CI-10: erro do provedor (como o 429) passa direto, sem repetir a chamada', async () => {
    const { relogio, esperas } = relogioFalso();
    const falha = new AiUnavailableError(undefined, { cause: 'RESOURCE_EXHAUSTED' });
    const generate = vi.fn().mockRejectedValue(falha);
    const real = { name: 'x', model: 'm', generate, generateStructured: vi.fn() } as unknown as LlmProvider;
    const llm = comRitmo(real, 10, relogio);

    await expect(llm.generate({ messages: mensagens })).rejects.toBe(falha);

    expect(generate).toHaveBeenCalledTimes(1);
    expect(esperas).toEqual([]);
  });

  it('CI-10: com o teto por fora do ritmo, a chamada recusada pelo teto não espera nem chega ao provedor', async () => {
    const { relogio, esperas } = relogioFalso();
    const real = new FakeLlmProvider([step.text('a')]);
    const llm = comOrcamento(comRitmo(real, 10, relogio), 1);

    await llm.generate({ messages: mensagens });
    await expect(llm.generate({ messages: mensagens })).rejects.toBeInstanceOf(OrcamentoEstouradoError);

    expect(esperas).toEqual([]);
    expect(llm.chamadasFeitas()).toBe(1);
  });

  it('CI-10: mantém nome e modelo do provedor (vão para o log da execução)', () => {
    const real = new FakeLlmProvider([]);
    const llm = comRitmo(real, 10);

    expect(llm.name).toBe(real.name);
    expect(llm.model).toBe(real.model);
  });

  it('CI-10: o relógio real espera de verdade o intervalo (timers falsos do Vitest)', async () => {
    vi.useFakeTimers();
    const llm = comRitmo(new FakeLlmProvider([step.text('a'), step.text('b')]), 10);
    await llm.generate({ messages: mensagens });

    let terminou = false;
    const segunda = llm.generate({ messages: mensagens }).then(() => (terminou = true));
    await vi.advanceTimersByTimeAsync(5999);
    expect(terminou).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await segunda;

    expect(terminou).toBe(true);
  });

  it('CI-10: cancelar durante a espera (tempo total do agente) vira AiUnavailableError, sem chamar o provedor', async () => {
    vi.useFakeTimers();
    const real = new FakeLlmProvider([step.text('a')]);
    const llm = comRitmo(real, 10);
    await llm.generate({ messages: mensagens });

    const controle = new AbortController();
    const segunda = llm.generate({ messages: mensagens, signal: controle.signal });
    const rejeitada = expect(segunda).rejects.toBeInstanceOf(AiUnavailableError);
    await vi.advanceTimersByTimeAsync(1000);
    controle.abort(new Error('tempo total'));

    await rejeitada;
  });

  it('CI-10: um signal já cancelado recusa na hora', async () => {
    const { relogio } = relogioFalso();
    const llm = comRitmo(new FakeLlmProvider([step.text('a'), step.text('b')]), 10, relogio);
    await llm.generate({ messages: mensagens });

    const controle = new AbortController();
    controle.abort();

    await expect(llm.generate({ messages: mensagens, signal: controle.signal })).rejects.toBeInstanceOf(
      AiUnavailableError,
    );
  });

  it('CI-10: EVALS_MAX_RPM vale se for inteiro positivo; senão usa o padrão (10)', () => {
    expect(RPM_PADRAO).toBe(10);
    expect(lerRpm('12')).toBe(12);
    for (const invalido of [undefined, '', '0', '-5', 'abc', '1.5']) {
      expect(lerRpm(invalido)).toBe(RPM_PADRAO);
    }
  });
});
