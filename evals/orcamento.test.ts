import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { FakeLlmProvider, step } from '../apps/api/src/providers/llm/index.js';
import { comOrcamento, lerTeto, OrcamentoEstouradoError, TETO_PADRAO_DE_CHAMADAS } from './orcamento.js';

const mensagens = [{ role: 'user' as const, content: 'oi' }];

describe('teto de chamadas ao modelo nos evals', () => {
  it('CI-09: conta as chamadas e deixa passar até o teto', async () => {
    const llm = comOrcamento(new FakeLlmProvider([step.text('a'), step.text('b')]), 2);

    await llm.generate({ messages: mensagens });
    await llm.generate({ messages: mensagens });

    expect(llm.chamadasFeitas()).toBe(2);
    expect(llm.estourou()).toBe(false);
  });

  it('CI-09: passou do teto, recusa sem chamar o provedor e marca que estourou', async () => {
    const real = new FakeLlmProvider([step.text('a')]);
    const llm = comOrcamento(real, 1);
    await llm.generate({ messages: mensagens });

    // Se a chamada chegasse ao provedor, o fake (sem mais respostas na fila) lançaria outro erro.
    await expect(llm.generate({ messages: mensagens })).rejects.toBeInstanceOf(OrcamentoEstouradoError);
    await expect(
      llm.generateStructured({ messages: mensagens, schema: z.object({ x: z.string() }) }),
    ).rejects.toBeInstanceOf(OrcamentoEstouradoError);

    expect(llm.chamadasFeitas()).toBe(1);
    expect(llm.estourou()).toBe(true);
  });

  it('CI-09: a resposta estruturada também conta no teto', async () => {
    const llm = comOrcamento(new FakeLlmProvider([step.json({ x: 'a' })]), 1);

    await llm.generateStructured({ messages: mensagens, schema: z.object({ x: z.string() }) });

    expect(llm.chamadasFeitas()).toBe(1);
  });

  it('CI-09: EVALS_MAX_CALLS vale se for inteiro positivo; senão usa o padrão', () => {
    expect(lerTeto('30')).toBe(30);
    for (const invalido of [undefined, '', '0', '-5', 'abc', '1.5']) {
      expect(lerTeto(invalido)).toBe(TETO_PADRAO_DE_CHAMADAS);
    }
  });

  it('CI-09: mantém nome e modelo do provedor (vão para o log da execução)', () => {
    const real = new FakeLlmProvider([]);
    const llm = comOrcamento(real, 5);

    expect(llm.name).toBe(real.name);
    expect(llm.model).toBe(real.model);
  });
});
