import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GravadorFalso, instalarGravacao } from '@/test/gravacao';
import { FormularioDeArquivo } from './FormularioDeArquivo';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const MATERIAL_CRIADO = {
  id: 'm1',
  tipo: 'audio',
  titulo: 'Gravação',
  subjectId: null,
  criadoEm: '2026-12-14T15:00:00.000Z',
  caracteres: 300,
  duracaoSeg: 5,
};

function renderizar(tipo: 'audio' | 'pdf' = 'audio') {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <FormularioDeArquivo tipo={tipo} />
    </QueryClientProvider>,
  );
}

describe('MAT-10: gravar áudio no navegador', () => {
  it('MAT-10: sem suporte a MediaRecorder o botão Gravar não aparece', () => {
    renderizar();

    expect(screen.queryByRole('button', { name: 'Gravar áudio' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar áudio' })).toBeInTheDocument();
  });

  it('MAT-10: sem suporte a WebM o botão Gravar não aparece', () => {
    instalarGravacao();
    GravadorFalso.tiposAceitos = [];

    renderizar();

    expect(screen.queryByRole('button', { name: 'Gravar áudio' })).not.toBeInTheDocument();
  });

  it('MAT-10: o formulário de PDF nunca oferece gravação', () => {
    instalarGravacao();

    renderizar('pdf');

    expect(screen.queryByRole('button', { name: 'Gravar áudio' })).not.toBeInTheDocument();
  });

  it('MAT-10: grava em WebM e envia a gravação como arquivo de áudio', async () => {
    const { getUserMedia } = instalarGravacao();
    const fetchSimulado = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(JSON.stringify(MATERIAL_CRIADO), { status: 201, headers: { 'Content-Type': 'application/json' } }),
      ),
    );
    vi.stubGlobal('fetch', fetchSimulado);
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(screen.getByRole('button', { name: 'Gravar áudio' }));

    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    const gravador = GravadorFalso.ultimo;
    expect(gravador?.opcoes?.mimeType).toBe('audio/webm');
    expect(gravador?.start).toHaveBeenCalled();
    expect(await screen.findByText(/Gravando… 0:00/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar áudio' })).toBeDisabled();

    act(() => {
      gravador?.entregar();
    });
    await usuario.click(screen.getByRole('button', { name: 'Parar gravação' }));

    expect(await screen.findByText(/Gravação pronta/)).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Enviar áudio' }));

    await waitFor(() => {
      expect(fetchSimulado).toHaveBeenCalled();
    });
    const [caminho, init] = fetchSimulado.mock.calls[0] ?? [];
    expect(caminho).toBe('/api/v1/materials/audio');
    const arquivo = (init?.body as FormData).get('arquivo') as File;
    expect(arquivo.name).toBe('gravacao.webm');
    expect(arquivo.type).toBe('audio/webm');
  });

  it('MAT-10: ao parar, o microfone é liberado', async () => {
    const { pararFaixa } = instalarGravacao();
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(screen.getByRole('button', { name: 'Gravar áudio' }));
    act(() => {
      GravadorFalso.ultimo?.entregar();
    });
    await usuario.click(await screen.findByRole('button', { name: 'Parar gravação' }));

    expect(pararFaixa).toHaveBeenCalled();
  });

  it('MAT-10: microfone negado mostra o erro e não começa a gravar', async () => {
    instalarGravacao({ negarMicrofone: true });
    const usuario = userEvent.setup();
    renderizar();

    await usuario.click(screen.getByRole('button', { name: 'Gravar áudio' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Permita o uso do microfone para gravar.');
    expect(GravadorFalso.ultimo).toBeNull();
    expect(screen.getByRole('button', { name: 'Gravar áudio' })).toBeInTheDocument();
  });

  it('MAT-10: sair da tela durante a gravação desliga o microfone e não gera arquivo', async () => {
    const { pararFaixa } = instalarGravacao();
    const usuario = userEvent.setup();
    const { unmount } = renderizar();
    await usuario.click(screen.getByRole('button', { name: 'Gravar áudio' }));
    await screen.findByRole('button', { name: 'Parar gravação' });

    unmount();

    expect(pararFaixa).toHaveBeenCalled();
    expect(GravadorFalso.ultimo?.state).toBe('inactive');
  });
});

describe('MAT-04: progresso do envio', () => {
  it('MAT-04: enquanto envia, mostra uma barra de progresso e a tira ao terminar', async () => {
    let concluir: (r: Response) => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((resolver) => (concluir = resolver))),
    );
    const usuario = userEvent.setup({ applyAccept: false });
    renderizar('pdf');
    await usuario.upload(
      screen.getByLabelText('Arquivo PDF'),
      new File(['x'], 'aula.pdf', { type: 'application/pdf' }),
    );

    await usuario.click(screen.getByRole('button', { name: 'Enviar PDF' }));

    expect(await screen.findByTestId('progresso-do-envio')).toBeInTheDocument();
    concluir(
      new Response(JSON.stringify({ ...MATERIAL_CRIADO, tipo: 'pdf' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await waitFor(() => {
      expect(screen.queryByTestId('progresso-do-envio')).not.toBeInTheDocument();
    });
  });
});
