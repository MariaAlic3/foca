import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AVISO_ENVIO_SEM_RESPOSTA } from '../services/envio';
import { FormularioDeArquivo } from './FormularioDeArquivo';

afterEach(() => {
  vi.unstubAllGlobals();
});

function respostaDe(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
}

const erroDaApi = (status: number, code: string, message: string) => respostaDe(status, { error: { code, message } });

const MATERIAL_CRIADO = {
  id: 'm1',
  tipo: 'audio',
  titulo: 'Aula 3',
  subjectId: null,
  criadoEm: '2026-12-14T15:00:00.000Z',
  caracteres: 900,
  duracaoSeg: 96,
};

function simularFetch(resposta: () => Promise<Response>) {
  const fetchSimulado = vi.fn<typeof fetch>(resposta);
  vi.stubGlobal('fetch', fetchSimulado);
  return fetchSimulado;
}

function renderizarAudio() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <FormularioDeArquivo tipo="audio" />
    </QueryClientProvider>,
  );
}

function arquivoDe(nome: string, tipo: string, tamanho = 10) {
  const arquivo = new File(['x'], nome, { type: tipo });
  // O tamanho real é o do conteúdo; definimos o valor para testar os limites sem alocar megabytes.
  Object.defineProperty(arquivo, 'size', { value: tamanho });
  return arquivo;
}

async function escolher(arquivo: File, rotulo = 'Arquivo de áudio') {
  const usuario = userEvent.setup({ applyAccept: false });
  await usuario.upload(screen.getByLabelText(rotulo), arquivo);
  return usuario;
}

describe('MAT-04: enviar áudio', () => {
  it('MAT-04: envia o arquivo e o título em multipart, sem Content-Type manual, e avisa que salvou', async () => {
    const fetchSimulado = simularFetch(() => Promise.resolve(respostaDe(201, MATERIAL_CRIADO)));
    renderizarAudio();
    const usuario = await escolher(arquivoDe('aula.mp3', 'audio/mpeg'));
    await usuario.type(screen.getByLabelText('Título (opcional)'), 'Aula 3');

    await usuario.click(screen.getByRole('button', { name: 'Enviar áudio' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Áudio transcrito e salvo como material.');
    const [caminho, init] = fetchSimulado.mock.calls[0] ?? [];
    expect(caminho).toBe('/api/v1/materials/audio');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toBeUndefined();
    const corpo = init?.body as FormData;
    expect((corpo.get('arquivo') as File).name).toBe('aula.mp3');
    expect(corpo.get('titulo')).toBe('Aula 3');
  });

  it('MAT-04: enquanto transcreve, o botão fica desativado e mostra Transcrevendo…', async () => {
    let concluir: (r: Response) => void = () => undefined;
    simularFetch(() => new Promise<Response>((resolver) => (concluir = resolver)));
    renderizarAudio();
    const usuario = await escolher(arquivoDe('aula.mp3', 'audio/mpeg'));

    await usuario.click(screen.getByRole('button', { name: 'Enviar áudio' }));

    const botao = await screen.findByRole('button', { name: 'Transcrevendo…' });
    expect(botao).toBeDisabled();
    expect(botao).toHaveAttribute('aria-busy', 'true');
    concluir(respostaDe(201, MATERIAL_CRIADO));
    expect(await screen.findByRole('button', { name: 'Enviar áudio' })).toBeEnabled();
  });

  it('MAT-05: sem arquivo ou com mais de 25 MB, recusa na tela e não chama a API', async () => {
    const fetchSimulado = simularFetch(() => Promise.resolve(respostaDe(201, MATERIAL_CRIADO)));
    renderizarAudio();
    const usuario = userEvent.setup({ applyAccept: false });

    await usuario.click(screen.getByRole('button', { name: 'Enviar áudio' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Escolha um arquivo.');

    await usuario.upload(
      screen.getByLabelText('Arquivo de áudio'),
      arquivoDe('longo.wav', 'audio/wav', 26 * 1024 * 1024),
    );
    await usuario.click(screen.getByRole('button', { name: 'Enviar áudio' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('O arquivo passa de 25 MB.');

    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it.each([
    [415, 'UNSUPPORTED_FILE_TYPE', 'Formato de arquivo não aceito.'],
    [413, 'FILE_TOO_LARGE', 'O arquivo passa do tamanho máximo.'],
    [400, 'NO_SPEECH_DETECTED', 'Não encontramos fala neste áudio.'],
    [429, 'DAILY_LIMIT_REACHED', 'Você atingiu o limite diário de transcrição. Ele reinicia às 00:00.'],
    [503, 'TRANSCRIPTION_UNAVAILABLE', 'A transcrição está indisponível no momento.'],
  ])(
    'MAT-05, MAT-06 e MAT-07: %i %s mostra a mensagem da API e mantém o arquivo escolhido',
    async (status, code, mensagem) => {
      simularFetch(() => Promise.resolve(erroDaApi(status, code, mensagem)));
      renderizarAudio();
      const usuario = await escolher(arquivoDe('aula.mp3', 'audio/mpeg'));

      await usuario.click(screen.getByRole('button', { name: 'Enviar áudio' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(mensagem);
      expect(screen.getByRole('button', { name: 'Enviar áudio' })).toBeEnabled();
    },
  );

  it('MAT-04: sem resposta da rede, avisa que pode ter salvo e não reenvia sozinho', async () => {
    const fetchSimulado = simularFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    renderizarAudio();
    const usuario = await escolher(arquivoDe('aula.mp3', 'audio/mpeg'));

    await usuario.click(screen.getByRole('button', { name: 'Enviar áudio' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(AVISO_ENVIO_SEM_RESPOSTA);
    });
    expect(fetchSimulado).toHaveBeenCalledTimes(1);
  });
});

function renderizarPdf() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <FormularioDeArquivo tipo="pdf" />
    </QueryClientProvider>,
  );
}

describe('MAT-02 e MAT-03: enviar PDF', () => {
  it('MAT-02: envia o PDF para /materials/pdf e avisa que salvou', async () => {
    const fetchSimulado = simularFetch(() =>
      Promise.resolve(respostaDe(201, { ...MATERIAL_CRIADO, tipo: 'pdf', titulo: 'Apostila', paginas: 2 })),
    );
    renderizarPdf();
    const usuario = await escolher(arquivoDe('apostila.pdf', 'application/pdf'), 'Arquivo PDF');

    await usuario.click(screen.getByRole('button', { name: 'Enviar PDF' }));

    expect(await screen.findByRole('status')).toHaveTextContent('PDF lido e salvo como material.');
    expect(fetchSimulado.mock.calls[0]?.[0]).toBe('/api/v1/materials/pdf');
    const corpo = fetchSimulado.mock.calls[0]?.[1]?.body as FormData;
    expect((corpo.get('arquivo') as File).name).toBe('apostila.pdf');
    expect(corpo.has('titulo')).toBe(false);
  });

  it('MAT-03: com mais de 5 MB, recusa na tela e não chama a API', async () => {
    const fetchSimulado = simularFetch(() => Promise.resolve(respostaDe(201, MATERIAL_CRIADO)));
    renderizarPdf();
    const usuario = await escolher(arquivoDe('grande.pdf', 'application/pdf', 6 * 1024 * 1024), 'Arquivo PDF');

    await usuario.click(screen.getByRole('button', { name: 'Enviar PDF' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('O arquivo passa de 5 MB.');
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it.each([
    [415, 'UNSUPPORTED_FILE_TYPE', 'O arquivo não é um PDF.'],
    [413, 'FILE_TOO_LARGE', 'O PDF passa de 5 MB.'],
    [400, 'INVALID_PDF', 'Não foi possível ler este PDF.'],
    [400, 'NO_EXTRACTABLE_TEXT', 'Este PDF não tem texto selecionável.'],
  ])('MAT-03: %i %s mostra a mensagem da API', async (status, code, mensagem) => {
    simularFetch(() => Promise.resolve(erroDaApi(status, code, mensagem)));
    renderizarPdf();
    const usuario = await escolher(arquivoDe('a.pdf', 'application/pdf'), 'Arquivo PDF');

    await usuario.click(screen.getByRole('button', { name: 'Enviar PDF' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(mensagem);
    expect(screen.getByRole('button', { name: 'Enviar PDF' })).toBeEnabled();
  });
});
