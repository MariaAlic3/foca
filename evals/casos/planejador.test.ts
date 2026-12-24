import { describe, expect, it } from 'vitest';
import type { ResultadoDoEval } from '../tipos.js';
import { evalsDoPlanejador } from './planejador.js';

/** Confere o critério do AGE-01 P1 com data fixa, sem modelo e sem banco. */
const p1 = evalsDoPlanejador.find((e) => e.codigo === 'P1')!;
const SEGUNDA = '2026-12-21';
const QUARTA = '2026-12-23';
const DOMINGO = '2026-12-27';

async function passa(hoje: string, argumentos: Record<string, unknown>): Promise<boolean> {
  const chamada = { tool: 'listar_tarefas', iteracao: 1, argumentos, resultado: [], erro: null };
  return (await p1.verificar({ hoje, chamadas: [chamada] } as unknown as ResultadoDoEval)).ok;
}

describe('AGE-01 P1: período aceito para "esta semana"', () => {
  it.each([
    ['segunda', SEGUNDA, '2026-12-26', true],
    ['segunda', SEGUNDA, '2026-12-27', true],
    ['segunda', SEGUNDA, '2026-12-29', true],
    ['segunda', SEGUNDA, '2026-12-25', false],
    ['segunda', SEGUNDA, '2026-12-30', false],
    ['quarta', QUARTA, '2026-12-27', true],
    ['quarta', QUARTA, '2026-12-29', true],
    ['quarta', QUARTA, '2026-12-26', false],
    ['quarta', QUARTA, '2027-01-05', false],
    ['domingo', DOMINGO, '2026-12-27', true],
    ['domingo', DOMINGO, '2027-01-02', true],
    ['domingo', DOMINGO, '2026-12-26', false],
    ['domingo', DOMINGO, '2026-12-29', false],
  ])('AGE-01: numa %s (%s), ate=%s', async (_, hoje, ate, esperado) => {
    expect(await passa(hoje, { de: hoje, ate })).toBe(esperado);
  });

  it('AGE-01: até o domingo, o período precisa incluir hoje', async () => {
    expect(await passa(QUARTA, { de: SEGUNDA, ate: DOMINGO })).toBe(true);
    expect(await passa(QUARTA, { ate: DOMINGO })).toBe(true);
    expect(await passa(QUARTA, { de: '2026-12-24', ate: DOMINGO })).toBe(false);
  });

  it('AGE-01: nos próximos 7 dias, o começo pode ser até amanhã', async () => {
    expect(await passa(QUARTA, { de: '2026-12-24', ate: '2026-12-29' })).toBe(true);
    expect(await passa(QUARTA, { de: '2026-12-25', ate: '2026-12-29' })).toBe(false);
  });

  it('AGE-01: sem `ate` reprova', async () => {
    expect(await passa(QUARTA, { de: QUARTA })).toBe(false);
  });
});
