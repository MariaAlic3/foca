import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ErroApi, MENSAGEM_GENERICA, executarNaApi, requisitarApi } from './cliente';

const ESQUEMA_QUALQUER = z.unknown();

function respostaJson(corpo: unknown, status: number): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('cliente da API', () => {
  it('FRO-04: envia a requisição com cookies e no prefixo /api/v1', async () => {
    const fetchSimulado = vi.fn(() => Promise.resolve(respostaJson({ ok: true }, 200)));
    vi.stubGlobal('fetch', fetchSimulado);

    await requisitarApi('/tarefas', ESQUEMA_QUALQUER);

    expect(fetchSimulado).toHaveBeenCalledWith('/api/v1/tarefas', expect.objectContaining({ credentials: 'include' }));
  });

  it('FRO-05: quando a API responde erro no formato padrão, mostra a mensagem recebida', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(respostaJson({ error: { code: 'VALIDACAO', message: 'Título obrigatório.' } }, 400))),
    );

    const resultado = requisitarApi('/tarefas', ESQUEMA_QUALQUER);

    await expect(resultado).rejects.toBeInstanceOf(ErroApi);
    await expect(resultado).rejects.toMatchObject({ mensagem: 'Título obrigatório.' });
  });

  it('FRO-06: quando a API responde erro fora do formato, mostra mensagem genérica sem o corpo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('<html>Bad Gateway</html>', { status: 502 }))),
    );

    const resultado = requisitarApi('/tarefas', ESQUEMA_QUALQUER);

    await expect(resultado).rejects.toMatchObject({ mensagem: MENSAGEM_GENERICA });
  });

  it('MAT-01: corpo FormData vai sem Content-Type manual, para o navegador montar o multipart', async () => {
    const fetchSimulado = vi.fn<typeof fetch>(() => Promise.resolve(respostaJson({}, 201)));
    vi.stubGlobal('fetch', fetchSimulado);
    const corpo = new FormData();
    corpo.append('titulo', 'Aula');

    await requisitarApi('/materials/pdf', ESQUEMA_QUALQUER, { metodo: 'POST', corpo });

    const init = fetchSimulado.mock.calls[0]?.[1];
    expect(init?.body).toBe(corpo);
    expect(init?.headers).toBeUndefined();
  });

  it('MMT-05: executarNaApi aceita 204 sem corpo e usa DELETE', async () => {
    const fetchSimulado = vi.fn<typeof fetch>(() => Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal('fetch', fetchSimulado);

    await expect(executarNaApi('/materials/abc', { metodo: 'DELETE' })).resolves.toBeUndefined();
    expect(fetchSimulado.mock.calls[0]?.[1]?.method).toBe('DELETE');
  });

  it('FRO-06: quando a requisição falha sem resposta, mostra mensagem genérica', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );

    await expect(requisitarApi('/tarefas', ESQUEMA_QUALQUER)).rejects.toMatchObject({
      mensagem: MENSAGEM_GENERICA,
    });
  });
});
