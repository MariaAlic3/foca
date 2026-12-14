import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AiUnavailableError } from './errors.js';
import { descreverCausa, redigir } from './log-seguro.js';
import { LlmTimeoutError } from '../providers/llm/erros.js';

/** Chave num formato que NÃO é o do Google (não começa com AIza). */
const CHAVE_FALSA = 'sk_live_9f8e7d6c5b4a3210zzYYxx';
const TRECHO_DO_MATERIAL = 'segredo-do-aluno-ana-123';

/** Erro como o da API do Gemini: tem `status` e a mensagem é o corpo JSON do Google. */
function erroDoGemini(status: number, corpo: unknown): Error & { status: number } {
  const erro = new Error(JSON.stringify(corpo)) as Error & { status: number };
  erro.name = 'ApiError';
  erro.status = status;
  return erro;
}

describe('log seguro: redigir (TLM-07)', () => {
  it('TLM-07: remove o valor do segredo configurado, em qualquer formato de chave', () => {
    const texto = `falhou com ${CHAVE_FALSA} no cabeçalho`;
    expect(redigir(texto, [CHAVE_FALSA])).toBe('falhou com [removido] no cabeçalho');
  });

  it('TLM-07: remove também as formas codificadas: URL, JSON e base64', () => {
    const chave = 'chave com/espaço+e"aspas"-1234567';
    const formas = [
      chave,
      encodeURIComponent(chave),
      JSON.stringify(chave).slice(1, -1),
      Buffer.from(chave).toString('base64'),
    ];
    for (const forma of formas) {
      expect(redigir(`antes ${forma} depois`, [chave])).toBe('antes [removido] depois');
    }
  });

  it('TLM-07: remove cada ocorrência e ignora segredo vazio, ausente ou curto demais', () => {
    expect(redigir(`${CHAVE_FALSA} e ${CHAVE_FALSA}`, [CHAVE_FALSA, undefined, '', 'ab'])).toBe(
      '[removido] e [removido]',
    );
    expect(redigir('abc abc', ['abc'])).toBe('abc abc');
  });

  it('TLM-07: remove os padrões conhecidos mesmo sem o segredo configurado (AIza, key=, Bearer)', () => {
    const texto = 'AIzaSyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q e ?key=abc123def e Bearer abc.def-ghi'; // secret-scan:allow (valor falso de teste)
    const limpo = redigir(texto);
    expect(limpo).not.toMatch(/AIza|abc123def|abc\.def/);
  });
});

describe('log seguro: descreverCausa (TLM-07, TLM-08)', () => {
  it('TLM-07: erro da API do Gemini mostra status, status do provedor e a mensagem do provedor, sem a chave', () => {
    const erro = erroDoGemini(503, {
      error: { code: 503, message: `Alta demanda. Chave usada: ${CHAVE_FALSA}`, status: 'UNAVAILABLE' },
    });

    const causa = descreverCausa(erro, [CHAVE_FALSA]);

    expect(causa).toMatchObject({ tipo: 'provedor', classe: 'Error', status: 503, statusDoProvedor: 'UNAVAILABLE' });
    expect(causa.mensagemDoProvedor).toBe('Alta demanda. Chave usada: [removido]');
    expect(JSON.stringify(causa)).not.toContain(CHAVE_FALSA);
  });

  it('TLM-07: SyntaxError não leva a mensagem, que traz trecho da resposta do modelo (vem do material)', () => {
    let erro: unknown;
    try {
      JSON.parse(`${TRECHO_DO_MATERIAL} isto não é json`);
    } catch (falha) {
      erro = falha;
    }
    expect((erro as Error).message).toContain(TRECHO_DO_MATERIAL.slice(0, 5)); // o erro cru vazaria o texto

    const causa = descreverCausa(erro);

    expect(causa).toEqual({ tipo: 'schema', classe: 'SyntaxError' });
    expect(JSON.stringify(causa)).not.toContain(TRECHO_DO_MATERIAL.slice(0, 5));
  });

  it('TLM-07: erro de schema do Zod leva só caminho e código de cada problema, sem os valores recebidos', () => {
    const resultado = z.object({ titulo: z.string(), pontos: z.array(z.string()).min(3) }).safeParse({
      titulo: TRECHO_DO_MATERIAL,
      pontos: ['a'],
    });
    if (resultado.success) throw new Error('o teste esperava falha de schema');

    const causa = descreverCausa(resultado.error);

    expect(causa.tipo).toBe('schema');
    expect(causa.campos).toEqual(['pontos:too_small']);
    expect(JSON.stringify(causa)).not.toContain(TRECHO_DO_MATERIAL);
  });

  it('TLM-07: tempo limite e cancelamento são tipos próprios', () => {
    expect(descreverCausa(new LlmTimeoutError(60_000))).toEqual({ tipo: 'timeout', classe: 'LlmTimeoutError' });
    expect(descreverCausa(new DOMException('x', 'AbortError'))).toMatchObject({ tipo: 'cancelado' });
  });

  it('TLM-07: erro de rede mostra só o código (ex.: ECONNRESET), não a mensagem', () => {
    const erro = new TypeError('fetch failed', {
      cause: Object.assign(new Error(`GET https://x?key=${CHAVE_FALSA}`), { code: 'ECONNRESET' }),
    });

    const causa = descreverCausa(erro, [CHAVE_FALSA]);

    expect(causa).toEqual({ tipo: 'rede', classe: 'TypeError', codigo: 'ECONNRESET' });
    expect(JSON.stringify(causa)).not.toContain(CHAVE_FALSA);
  });

  it('TLM-07: AiUnavailableError dentro de AiUnavailableError (2ª tentativa do resumo) é descrito pela causa de dentro', () => {
    const interno = new AiUnavailableError(undefined, {
      cause: new SyntaxError(`Unexpected token ${TRECHO_DO_MATERIAL}`),
    });
    const externo = new AiUnavailableError('Não foi possível gerar o resumo agora.', { cause: interno });

    expect(descreverCausa(externo)).toEqual({ tipo: 'schema', classe: 'SyntaxError' });
  });

  it('TLM-07: causa desconhecida ou que não é objeto não vaza texto', () => {
    expect(descreverCausa(`texto solto com ${TRECHO_DO_MATERIAL}`)).toEqual({ tipo: 'desconhecido', classe: 'string' });
    expect(descreverCausa(new Error(`falha com ${TRECHO_DO_MATERIAL}`))).toEqual({
      tipo: 'desconhecido',
      classe: 'Error',
    });
    expect(descreverCausa(undefined)).toEqual({ tipo: 'desconhecido', classe: 'undefined' });
  });
});
