import { afterEach, describe, expect, it } from 'vitest';
import { instalarGravador, instalarNavegadorSemGravacao } from '@/test/gravador';
import {
  AVISO_DE_TAMANHO_BYTES,
  CORTE_POR_TAMANHO_BYTES,
  criarArquivoDeGravacao,
  escolherFormato,
  formatarTempo,
  LIMITE_DO_ARQUIVO_BYTES,
  nomeDaGravacao,
} from './gravacao';

let restaurar: (() => void) | undefined;
afterEach(() => {
  restaurar?.();
  restaurar = undefined;
});

describe('MGR-11: formato da gravação', () => {
  it('MGR-11: prefere webm com opus (Chrome, Edge, Safari 18.4+)', () => {
    ({ restaurar } = instalarGravador({ tipos: ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus'] }));
    expect(escolherFormato()).toEqual({ mime: 'audio/webm;codecs=opus', extensao: 'webm' });
  });

  it('MGR-11: no Firefox, que só grava ogg com opus, usa ogg', () => {
    ({ restaurar } = instalarGravador({ tipos: ['audio/ogg;codecs=opus'] }));
    expect(escolherFormato()).toEqual({ mime: 'audio/ogg;codecs=opus', extensao: 'ogg' });
  });

  it('MGR-11: o nome do arquivo leva a extensão do formato e não tem caracteres proibidos', () => {
    const data = new Date(2026, 11, 21, 17, 5);
    expect(nomeDaGravacao(data, 'webm')).toBe('Gravação 21-12-2026 17h05.webm');
    expect(nomeDaGravacao(data, 'ogg')).toBe('Gravação 21-12-2026 17h05.ogg');
    const arquivo = criarArquivoDeGravacao(
      new Blob(['x'], { type: 'audio/webm;codecs=opus' }),
      { mime: 'x', extensao: 'webm' },
      data,
    );
    expect(arquivo.name).toMatch(/\.webm$/);
    expect(arquivo.type).toBe('audio/webm;codecs=opus');
  });
});

describe('MGR-09: suporte do navegador', () => {
  it('MGR-09: sem MediaRecorder e sem microfone, não há formato', () => {
    ({ restaurar } = instalarNavegadorSemGravacao());
    expect(escolherFormato()).toBeNull();
  });

  it('MGR-09: com MediaRecorder, mas só mp4 (Safari antes da 18.4), não há formato', () => {
    ({ restaurar } = instalarGravador({ tipos: ['audio/mp4'] }));
    expect(escolherFormato()).toBeNull();
  });
});

describe('MGR-07: constantes dos limites', () => {
  it('MGR-07: o corte é 25 MiB menos 512 KiB e o aviso, 90% do corte', () => {
    expect(LIMITE_DO_ARQUIVO_BYTES).toBe(26_214_400);
    expect(CORTE_POR_TAMANHO_BYTES).toBe(25_690_112);
    expect(AVISO_DE_TAMANHO_BYTES).toBe(23_121_100);
  });
});

describe('MGR-01: tempo exibido', () => {
  it('MGR-01: formata minutos e horas', () => {
    expect(formatarTempo(0)).toBe('00:00');
    expect(formatarTempo(75)).toBe('01:15');
    expect(formatarTempo(3725)).toBe('1:02:05');
  });
});
