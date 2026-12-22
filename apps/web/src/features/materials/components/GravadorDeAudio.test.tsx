import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { instalarGravador, instalarNavegadorSemGravacao } from '@/test/gravador';
import { haTravaDeSaida } from '@/lib/saida/travaDeSaida';
import { AVISO_DE_TAMANHO_BYTES, CORTE_POR_TAMANHO_BYTES } from '../services/gravacao';
import { GravadorDeAudio } from './GravadorDeAudio';

type Instalado = ReturnType<typeof instalarGravador>;
let microfone: Instalado | undefined;
let restaurar: (() => void) | undefined;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  restaurar?.();
  restaurar = undefined;
  microfone = undefined;
  vi.useRealTimers();
});

function instalar(...args: Parameters<typeof instalarGravador>) {
  microfone = instalarGravador(...args);
  restaurar = microfone.restaurar;
  return microfone;
}

function respostaDe(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
}

const MATERIAL_CRIADO = {
  id: 'm1',
  tipo: 'audio',
  titulo: 'Gravação',
  subjectId: null,
  criadoEm: '2026-12-21T15:00:00.000Z',
  caracteres: 900,
  duracaoSeg: 96,
};

function renderizar() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <GravadorDeAudio />
    </QueryClientProvider>,
  );
}

function usuarioDoTeste() {
  return userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
}

/** Toca em Gravar e espera a gravação começar. */
async function comecarAGravar() {
  const usuario = usuarioDoTeste();
  await usuario.click(screen.getByRole('button', { name: 'Gravar' }));
  await screen.findByRole('button', { name: 'Parar' });
  return usuario;
}

async function gravarEParar() {
  const usuario = await comecarAGravar();
  act(() => {
    microfone?.gravador().emitir(5000);
  });
  await usuario.click(screen.getByRole('button', { name: 'Parar' }));
  await screen.findByRole('button', { name: 'Enviar gravação' });
  return usuario;
}

describe('MGR-01: gravar', () => {
  it('MGR-01: Gravar pede o microfone, começa a gravar e mostra o estado e o tempo gravado', async () => {
    const { getUserMedia } = instalar();
    renderizar();

    await comecarAGravar();

    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    expect(screen.getByRole('status')).toHaveTextContent('Gravando');
    expect(screen.getByText('00:00')).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(screen.getByText('00:03')).toBeInTheDocument();
  });

  it('MGR-01: enquanto o navegador pede a permissão, o botão fica ocupado', async () => {
    instalar({ permissao: 'pendente' });
    renderizar();

    await usuarioDoTeste().click(screen.getByRole('button', { name: 'Gravar' }));

    expect(screen.getByRole('button', { name: 'Aguardando permissão…' })).toBeDisabled();
  });
});

describe('MGR-02: pausar e continuar', () => {
  it('MGR-02: Pausar para o contador, Continuar retoma a mesma gravação', async () => {
    instalar();
    renderizar();
    const usuario = await comecarAGravar();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    await usuario.click(screen.getByRole('button', { name: 'Pausar' }));
    expect(microfone?.gravador().state).toBe('paused');
    expect(screen.getByRole('status')).toHaveTextContent('Pausado');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(screen.getByText('00:02')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(microfone?.gravador().state).toBe('recording');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(screen.getByText('00:05')).toBeInTheDocument();
    expect(microfone?.getUserMedia).toHaveBeenCalledOnce();
  });
});

describe('MGR-03: parar', () => {
  it('MGR-03: Parar encerra a gravação e desliga o microfone', async () => {
    instalar();
    renderizar();

    await gravarEParar();

    expect(microfone?.gravador().state).toBe('inactive');
    expect(microfone?.streams[0]?.faixas[0]?.stop).toHaveBeenCalled();
  });
});

describe('MGR-04: ouvir antes de enviar', () => {
  it('MGR-04: depois de parar, mostra o player e não envia nada sozinho', async () => {
    const fetchSimulado = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchSimulado);
    instalar();
    renderizar();

    await gravarEParar();

    const player = screen.getByLabelText('Ouvir a gravação');
    expect(player).toHaveAttribute('src', 'blob:gravacao-falsa');
    expect(fetchSimulado).not.toHaveBeenCalled();
  });
});

describe('MGR-05: enviar a gravação', () => {
  it('MGR-05: envia o arquivo e o título em multipart para /materials/audio e limpa a gravação', async () => {
    const fetchSimulado = vi.fn<typeof fetch>(() => Promise.resolve(respostaDe(201, MATERIAL_CRIADO)));
    vi.stubGlobal('fetch', fetchSimulado);
    instalar();
    renderizar();
    const usuario = await gravarEParar();

    await usuario.type(screen.getByLabelText('Título da gravação (opcional)'), 'Aula 3');
    await usuario.click(screen.getByRole('button', { name: 'Enviar gravação' }));

    await waitFor(() => {
      expect(fetchSimulado).toHaveBeenCalledOnce();
    });
    const [url, init] = fetchSimulado.mock.calls[0] ?? [];
    expect(url).toEqual(expect.stringContaining('/materials/audio'));
    expect(init?.method).toBe('POST');
    const corpo = init?.body as FormData;
    const arquivo = corpo.get('arquivo') as File;
    expect(arquivo.name).toMatch(/^Gravação .*\.webm$/);
    expect(corpo.get('titulo')).toBe('Aula 3');
    await screen.findByText('Áudio transcrito e salvo como material.');
    expect(screen.queryByLabelText('Ouvir a gravação')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gravar' })).toBeInTheDocument();
  });

  it.each([
    [413, 'FILE_TOO_LARGE', 'O arquivo passa do tamanho máximo permitido.'],
    [415, 'UNSUPPORTED_FILE_TYPE', 'Formato não aceito.'],
    [429, 'DAILY_LIMIT_REACHED', 'Limite diário de transcrição atingido. Volta amanhã.'],
    [503, 'TRANSCRIPTION_UNAVAILABLE', 'A transcrição está indisponível.'],
  ])(
    'MGR-05: erro %i da API mostra a mensagem dela e mantém a gravação para tentar de novo',
    async (status, code, message) => {
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>(() => Promise.resolve(respostaDe(status, { error: { code, message } }))),
      );
      instalar();
      renderizar();
      const usuario = await gravarEParar();

      await usuario.click(screen.getByRole('button', { name: 'Enviar gravação' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(message);
      expect(screen.getByLabelText('Ouvir a gravação')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Enviar gravação' })).toBeEnabled();
    },
  );
});

describe('MGR-06: descartar e sair', () => {
  it('MGR-06: Descartar pede confirmação, apaga a gravação e não envia nada', async () => {
    const fetchSimulado = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchSimulado);
    instalar();
    renderizar();
    const usuario = await gravarEParar();

    await usuario.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(screen.getByText('Descartar esta gravação?')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Manter' }));
    expect(screen.getByLabelText('Ouvir a gravação')).toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Descartar' }));
    await usuario.click(screen.getByRole('button', { name: 'Sim, descartar' }));

    expect(screen.queryByLabelText('Ouvir a gravação')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gravar' })).toBeInTheDocument();
    expect(microfone?.revogarUrl).toHaveBeenCalledWith('blob:gravacao-falsa');
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it('MGR-06: sair da tela no meio da gravação desliga o microfone sem enviar', async () => {
    const fetchSimulado = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchSimulado);
    instalar();
    const { unmount } = renderizar();
    await comecarAGravar();

    unmount();

    expect(microfone?.streams[0]?.faixas[0]?.stop).toHaveBeenCalled();
    expect(microfone?.gravador().state).toBe('inactive');
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it('MGR-06: sair com o pedido de permissão aberto desliga o microfone assim que o stream chegar', async () => {
    instalar({ permissao: 'pendente' });
    const { unmount } = renderizar();
    await usuarioDoTeste().click(screen.getByRole('button', { name: 'Gravar' }));

    unmount();
    await act(async () => {
      microfone?.liberarPermissao();
      await Promise.resolve();
    });

    expect(microfone?.streams[0]?.faixas[0]?.stop).toHaveBeenCalled();
    expect(() => microfone?.gravador()).toThrow('Nenhum MediaRecorder foi criado.');
  });

  it('MGR-06: toques repetidos em Gravar abrem um stream só', () => {
    instalar({ permissao: 'pendente' });
    renderizar();
    const botao = screen.getByRole('button', { name: 'Gravar' });

    // Dois toques seguidos, antes de o React trocar o botão.
    act(() => {
      botao.click();
      botao.click();
    });

    expect(microfone?.getUserMedia).toHaveBeenCalledOnce();
  });
});

describe('MGR-07: limites de tamanho e de tempo', () => {
  it('MGR-07: perto do limite de tamanho avisa; ao chegar ao corte, para sozinho e mantém a gravação', async () => {
    instalar();
    renderizar();
    await comecarAGravar();

    act(() => {
      microfone?.gravador().emitir(AVISO_DE_TAMANHO_BYTES);
    });
    expect(screen.getByText(/perto do limite de 25 MB/)).toBeInTheDocument();
    expect(microfone?.gravador().state).toBe('recording');

    act(() => {
      microfone?.gravador().emitir(CORTE_POR_TAMANHO_BYTES - AVISO_DE_TAMANHO_BYTES);
    });

    expect(microfone?.gravador().state).toBe('inactive');
    expect(microfone?.streams[0]?.faixas[0]?.stop).toHaveBeenCalled();
    expect(await screen.findByText(/chegou ao limite de 25 MB e parou/)).toBeInTheDocument();
    expect(screen.getByLabelText('Ouvir a gravação')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar gravação' })).toBeEnabled();
  });

  it('MGR-07: um pouco abaixo do corte continua gravando', async () => {
    instalar();
    renderizar();
    await comecarAGravar();

    act(() => {
      microfone?.gravador().emitir(CORTE_POR_TAMANHO_BYTES - 1);
    });

    expect(microfone?.gravador().state).toBe('recording');
  });

  it('MGR-07: aos 55 minutos avisa e aos 60 minutos para sozinho e mantém a gravação', async () => {
    instalar();
    renderizar();
    await comecarAGravar();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(55 * 60 * 1000);
    });
    expect(screen.getByText(/Perto do limite de 60 minutos/)).toBeInTheDocument();
    expect(microfone?.gravador().state).toBe('recording');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    });

    expect(microfone?.gravador().state).toBe('inactive');
    expect(await screen.findByText(/chegou a 60 minutos e parou/)).toBeInTheDocument();
    expect(screen.getByLabelText('Ouvir a gravação')).toBeInTheDocument();
  });

  it('MGR-07: o tempo em pausa não conta para os 60 minutos', async () => {
    instalar();
    renderizar();
    const usuario = await comecarAGravar();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
    });
    await usuario.click(screen.getByRole('button', { name: 'Pausar' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000);
    });

    expect(microfone?.gravador().state).toBe('paused');
    expect(screen.queryByText(/chegou a 60 minutos/)).not.toBeInTheDocument();
  });
});

describe('MGR-08: microfone negado ou ausente', () => {
  it('MGR-08: permissão negada explica como liberar e mantém o envio de arquivo', async () => {
    instalar({ permissao: 'negar' });
    renderizar();

    await usuarioDoTeste().click(screen.getByRole('button', { name: 'Gravar' }));

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(/bloqueado/);
    expect(alerta).toHaveTextContent(/permissões do site/);
    expect(alerta).toHaveTextContent(/enviar um arquivo de áudio/);
    expect(screen.getByRole('button', { name: 'Gravar' })).toBeEnabled();
  });

  it('MGR-08: sem microfone avisa para conectar um', async () => {
    instalar({ permissao: 'sem-microfone' });
    renderizar();

    await usuarioDoTeste().click(screen.getByRole('button', { name: 'Gravar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Não encontramos um microfone/);
  });
});

describe('MGR-09: navegador sem suporte', () => {
  it('MGR-09: sem MediaRecorder, não mostra Gravar e orienta a enviar um arquivo', () => {
    ({ restaurar } = instalarNavegadorSemGravacao());
    renderizar();

    expect(screen.queryByRole('button', { name: 'Gravar' })).not.toBeInTheDocument();
    expect(screen.getByText(/não grava áudio/)).toHaveTextContent(/envie um arquivo de áudio/);
  });

  it('MGR-09: só com mp4 (Safari antes da 18.4), também não mostra Gravar', () => {
    instalar({ tipos: ['audio/mp4'] });
    renderizar();

    expect(screen.queryByRole('button', { name: 'Gravar' })).not.toBeInTheDocument();
  });
});

describe('MGR-11: formato e taxa', () => {
  it('MGR-11: grava em webm com opus a 32 kbps', async () => {
    instalar();
    renderizar();

    await comecarAGravar();

    expect(microfone?.gravador().opcoes).toEqual({ mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 32_000 });
    expect(microfone?.gravador().timeslice).toBe(1000);
  });

  it('MGR-11: no Firefox, grava em ogg e o arquivo leva a extensão .ogg', async () => {
    const fetchSimulado = vi.fn<typeof fetch>(() => Promise.resolve(respostaDe(201, MATERIAL_CRIADO)));
    vi.stubGlobal('fetch', fetchSimulado);
    instalar({ tipos: ['audio/ogg;codecs=opus'] });
    renderizar();
    const usuario = await gravarEParar();

    await usuario.click(screen.getByRole('button', { name: 'Enviar gravação' }));

    await waitFor(() => {
      expect(fetchSimulado).toHaveBeenCalledOnce();
    });
    const arquivo = ((fetchSimulado.mock.calls[0]?.[1]?.body as FormData).get('arquivo') as File).name;
    expect(arquivo).toMatch(/\.ogg$/);
    expect(microfone?.gravador().opcoes.mimeType).toBe('audio/ogg;codecs=opus');
  });
});

describe('MGR-12: trava de saída', () => {
  it('MGR-12: enquanto grava ou há gravação não enviada, a trava de saída fica ativa; sem gravação, não', async () => {
    instalar();
    renderizar();
    expect(haTravaDeSaida()).toBe(false);

    const usuario = await comecarAGravar();
    expect(haTravaDeSaida()).toBe(true);

    await usuario.click(screen.getByRole('button', { name: 'Parar' }));
    await screen.findByRole('button', { name: 'Enviar gravação' });
    expect(haTravaDeSaida()).toBe(true);

    await usuario.click(screen.getByRole('button', { name: 'Descartar' }));
    await usuario.click(screen.getByRole('button', { name: 'Sim, descartar' }));
    expect(haTravaDeSaida()).toBe(false);
  });
});

describe('MGR-13: microfone desconectado', () => {
  it('MGR-13: se o microfone desconectar, para, avisa e mantém o que já foi gravado', async () => {
    instalar();
    renderizar();
    await comecarAGravar();
    act(() => {
      microfone?.gravador().emitir(5000);
    });

    act(() => {
      microfone?.streams[0]?.faixas[0]?.desconectar();
    });

    expect(microfone?.gravador().state).toBe('inactive');
    expect(await screen.findByText(/microfone foi desconectado/)).toBeInTheDocument();
    expect(screen.getByLabelText('Ouvir a gravação')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar gravação' })).toBeEnabled();
  });
});

describe('foco do teclado entre as etapas', () => {
  it('MGR-01 e MGR-04: ao começar o foco vai para Parar e, ao parar, para o player', async () => {
    instalar();
    renderizar();

    const usuario = await comecarAGravar();
    expect(screen.getByRole('button', { name: 'Parar' })).toHaveFocus();

    await usuario.click(screen.getByRole('button', { name: 'Parar' }));
    expect(await screen.findByLabelText('Ouvir a gravação')).toHaveFocus();
  });

  it('MGR-06: ao descartar, o foco volta para Gravar', async () => {
    instalar();
    renderizar();
    const usuario = await gravarEParar();

    await usuario.click(screen.getByRole('button', { name: 'Descartar' }));
    await usuario.click(screen.getByRole('button', { name: 'Sim, descartar' }));

    expect(screen.getByRole('button', { name: 'Gravar' })).toHaveFocus();
  });
});
