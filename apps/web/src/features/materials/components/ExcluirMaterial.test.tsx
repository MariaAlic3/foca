import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarSessaoNoMock, handlersDeAuth } from '@/lib/mocks/auth';
import { handlersDeMateriais, lerMateriaisDoMock, salvarMateriaisDoMock } from '@/lib/mocks/materiais';
import { instalarFetchDoMock } from '@/test/fetchDoMock';
import { chaveDoAvisoDeEnvio } from '../hooks/useAvisoDeEnvio';
import { AVISO_EXCLUSAO_SEM_RESPOSTA } from './ExcluirMaterial';
import { TelaDeMateriais } from './TelaDeMateriais';

let mock: ReturnType<typeof instalarFetchDoMock>;
let idPessoa: string;

const MATERIAIS = [
  { id: 'm1', tipo: 'texto' as const, titulo: 'Aula de redes', subjectId: null, criadoEm: '2026-12-10T15:00:00.000Z' },
  { id: 'm2', tipo: 'pdf' as const, titulo: 'Apostila', subjectId: null, criadoEm: '2026-12-09T15:00:00.000Z' },
];

beforeEach(() => {
  mock = instalarFetchDoMock([...handlersDeAuth, ...handlersDeMateriais]);
  idPessoa = criarSessaoNoMock('ana@exemplo.com');
  localStorage.setItem(chaveDoAvisoDeEnvio(idPessoa), '1');
  salvarMateriaisDoMock(idPessoa, { materiais: MATERIAIS, resumos: [] });
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function renderizar() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <TelaDeMateriais />
    </QueryClientProvider>,
  );
}

describe('MMT-05: excluir material', () => {
  it('MMT-05: pede confirmação, apaga e o material some da lista', async () => {
    renderizar();
    const usuario = userEvent.setup();

    await usuario.click(await screen.findByRole('button', { name: 'Excluir Aula de redes' }));
    expect(screen.getByText('Excluir este material? Não dá para desfazer.')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Sim, excluir Aula de redes' }));

    await vi.waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Aula de redes' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Apostila' })).toBeInTheDocument();
    expect(lerMateriaisDoMock(idPessoa).materiais.map((m) => m.id)).toEqual(['m2']);
  });

  it('MMT-05: Cancelar volta ao botão Excluir sem chamar a API', async () => {
    renderizar();
    const usuario = userEvent.setup();

    await usuario.click(await screen.findByRole('button', { name: 'Excluir Aula de redes' }));
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.getByRole('button', { name: 'Excluir Aula de redes' })).toBeInTheDocument();
    const chamadasDelete = vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method === 'DELETE');
    expect(chamadasDelete).toHaveLength(0);
  });

  it('MMT-05: erro da API (404 de material que já não existe) aparece e a lista é conferida', async () => {
    mock.usarHandler(
      http.delete('*/api/v1/materials/:id', () =>
        HttpResponse.json({ error: { code: 'NOT_FOUND', message: 'Material não encontrado.' } }, { status: 404 }),
      ),
    );
    renderizar();
    const usuario = userEvent.setup();

    await usuario.click(await screen.findByRole('button', { name: 'Excluir Aula de redes' }));
    await usuario.click(screen.getByRole('button', { name: 'Sim, excluir Aula de redes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Material não encontrado.');
    const listagens = vi
      .mocked(fetch)
      .mock.calls.filter(
        ([url, init]) => typeof url === 'string' && url.endsWith('/materials') && init?.method === 'GET',
      );
    expect(listagens.length).toBeGreaterThanOrEqual(2);
  });

  it('MMT-05: sem resposta da rede, avisa que pode ter sido excluído', async () => {
    const original = fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn((entrada: RequestInfo | URL, init?: RequestInit) =>
        init?.method === 'DELETE' ? Promise.reject(new TypeError('Failed to fetch')) : original(entrada, init),
      ),
    );
    renderizar();
    const usuario = userEvent.setup();

    await usuario.click(await screen.findByRole('button', { name: 'Excluir Aula de redes' }));
    await usuario.click(screen.getByRole('button', { name: 'Sim, excluir Aula de redes' }));

    expect(await screen.findByText(AVISO_EXCLUSAO_SEM_RESPOSTA)).toBeInTheDocument();
  });
});
