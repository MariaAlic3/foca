import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handlersDeAudio } from '@/lib/mocks/audio';
import { criarSessaoNoMock, handlersDeAuth } from '@/lib/mocks/auth';
import { handlersDeConteudos } from '@/lib/mocks/conteudos';
import { handlersDeMateriais } from '@/lib/mocks/materiais';
import { instalarFetchDoMock } from '@/test/fetchDoMock';
import { instalarSinteseDeVoz } from '@/test/voz';
import { TelaDeConteudos } from './TelaDeConteudos';

const criarUrl = vi.fn<(arquivo: Blob) => string>(() => 'blob:foca/audio-1');

beforeEach(() => {
  instalarFetchDoMock([...handlersDeAuth, ...handlersDeMateriais, ...handlersDeConteudos, ...handlersDeAudio]);
  criarSessaoNoMock('ana@exemplo.com');
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: criarUrl, revokeObjectURL: vi.fn() }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  criarUrl.mockClear();
  localStorage.clear();
});

async function pedir(mensagem: string) {
  const usuario = userEvent.setup();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TelaDeConteudos />
    </QueryClientProvider>,
  );
  await usuario.type(screen.getByRole('textbox', { name: 'Mensagem para o agente' }), mensagem);
  await usuario.click(screen.getByRole('button', { name: 'Enviar' }));
  return usuario;
}

const conversa = () => screen.getByRole('log', { name: 'Conversa com o Agente de Conteúdos' });

describe('cartões do chat de Conteúdos', () => {
  it('CON-01: o resumo criado pelo agente aparece como cartão, com pontos-chave e perguntas de revisão', async () => {
    await pedir('Resuma a aula mais recente');

    const cartao = await within(conversa()).findByRole('region', { name: /^Resumo: Resumo:/ });
    expect(within(cartao).getByRole('heading', { name: 'Pontos-chave' })).toBeInTheDocument();
    expect(within(cartao).getByRole('heading', { name: 'Perguntas de revisão' })).toBeInTheDocument();
    // Sem áudio pedido, sem cartão de áudio.
    expect(within(conversa()).queryByRole('region', { name: 'Áudio preparado' })).not.toBeInTheDocument();
  });

  it('CON-03: quando pede áudio, o cartão de áudio oferece a voz natural e toca o WAV da API', async () => {
    const usuario = await pedir('Prepare um áudio do resumo');

    const cartao = await within(conversa()).findByRole('region', { name: 'Áudio preparado' });
    expect(within(cartao).getByText(/Narração em voz calma/)).toBeInTheDocument();
    await usuario.click(within(cartao).getByRole('button', { name: 'Voz natural' }));

    const player = await within(cartao).findByLabelText('Voz natural');
    expect(player).toHaveAttribute('src', 'blob:foca/audio-1');
    const wavs = vi.mocked(fetch).mock.calls.filter(([url]) => typeof url === 'string' && url.endsWith('/wav'));
    expect(wavs).toHaveLength(1);
  });

  it('AV-01: o cartão de resumo tem Ouvir com a voz do navegador, quando ele suporta', async () => {
    instalarSinteseDeVoz();
    await pedir('Resuma a aula mais recente');

    const cartao = await within(conversa()).findByRole('region', { name: /^Resumo: Resumo:/ });
    expect(
      within(cartao.parentElement as HTMLElement).getByRole('button', { name: /^Ouvir resumo/ }),
    ).toBeInTheDocument();
  });

  it('AV-10: sem síntese de voz no navegador, o cartão de resumo não mostra o Ouvir', async () => {
    await pedir('Resuma a aula mais recente');

    await within(conversa()).findByRole('region', { name: /^Resumo: Resumo:/ });
    expect(screen.queryByRole('button', { name: /^Ouvir resumo/ })).not.toBeInTheDocument();
  });
});
