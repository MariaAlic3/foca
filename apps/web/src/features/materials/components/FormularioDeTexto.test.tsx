import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarSessaoNoMock, handlersDeAuth } from '@/lib/mocks/auth';
import { handlersDeMateriais, lerMateriaisDoMock } from '@/lib/mocks/materiais';
import { instalarFetchDoMock } from '@/test/fetchDoMock';
import { instalarDitado } from '@/test/voz';
import { AVISO_ENVIO_SEM_RESPOSTA, LIMITE_DO_TEXTO } from '../services/envio';
import { FormularioDeTexto, MENSAGEM_TEXTO_SALVO } from './FormularioDeTexto';

let mock: ReturnType<typeof instalarFetchDoMock>;
let idPessoa: string;

beforeEach(() => {
  mock = instalarFetchDoMock([...handlersDeAuth, ...handlersDeMateriais]);
  idPessoa = criarSessaoNoMock('ana@exemplo.com');
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function renderizar() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <FormularioDeTexto />
    </QueryClientProvider>,
  );
}

async function preencher(titulo: string, texto: string) {
  const usuario = userEvent.setup();
  await usuario.type(screen.getByLabelText('Título do texto'), titulo);
  // `paste` evita digitar milhares de caracteres, um a um, nos testes de limite.
  await usuario.click(screen.getByLabelText('Texto do material'));
  await usuario.paste(texto);
  return usuario;
}

describe('MAT-01: enviar texto', () => {
  it('MAT-01: salva o texto como material, limpa o formulário e avisa', async () => {
    renderizar();
    const usuario = await preencher('Aula de redes', 'Camadas do modelo OSI.');

    await usuario.click(screen.getByRole('button', { name: 'Salvar texto' }));

    expect(await screen.findByText(MENSAGEM_TEXTO_SALVO)).toBeInTheDocument();
    expect(screen.getByLabelText('Título do texto')).toHaveValue('');
    expect(screen.getByLabelText('Texto do material')).toHaveValue('');
    expect(lerMateriaisDoMock(idPessoa).materiais.map((m) => m.titulo)).toContain('Aula de redes');
  });

  it('MAT-01: mostra o contador de caracteres', async () => {
    renderizar();
    await preencher('T', 'abcde');
    expect(screen.getByText('5 de 20.000 caracteres')).toBeInTheDocument();
  });

  it('MMT-02: título ou texto vazio e texto acima do limite não chamam a API', async () => {
    renderizar();
    const usuario = userEvent.setup();

    await usuario.click(screen.getByRole('button', { name: 'Salvar texto' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Informe um título.');

    await usuario.type(screen.getByLabelText('Título do texto'), 'Aula');
    await usuario.click(screen.getByRole('button', { name: 'Salvar texto' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Cole o texto do material.');

    await usuario.click(screen.getByLabelText('Texto do material'));
    await usuario.paste('a'.repeat(LIMITE_DO_TEXTO + 1));
    await usuario.click(screen.getByRole('button', { name: 'Salvar texto' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('O texto passa de 20.000 caracteres.');

    expect(vi.mocked(fetch)).not.toHaveBeenCalled();
  });

  it('MAT-01: erro da API aparece na tela e o texto digitado continua lá', async () => {
    mock.usarHandler(
      http.post('*/api/v1/materials/text', () =>
        HttpResponse.json(
          { error: { code: 'RATE_LIMITED', message: 'Muitas requisições. Aguarde.' } },
          { status: 429 },
        ),
      ),
    );
    renderizar();
    const usuario = await preencher('Aula', 'Conteúdo');

    await usuario.click(screen.getByRole('button', { name: 'Salvar texto' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas requisições. Aguarde.');
    expect(screen.getByLabelText('Texto do material')).toHaveValue('Conteúdo');
  });

  it('MAT-01: sem resposta da rede, avisa que pode ter salvo e não repete o envio sozinho', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    renderizar();
    const usuario = await preencher('Aula', 'Conteúdo');

    await usuario.click(screen.getByRole('button', { name: 'Salvar texto' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(AVISO_ENVIO_SEM_RESPOSTA);
    });
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });
});

describe('MAT-11: ditado no formulário de texto', () => {
  it('MAT-11: o ditado acrescenta a fala ao texto do material', async () => {
    const ditado = instalarDitado();
    const usuario = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <FormularioDeTexto />
      </QueryClientProvider>,
    );

    await usuario.type(screen.getByLabelText('Texto do material'), 'Derivadas:');
    await usuario.click(screen.getByRole('button', { name: 'Ditar no campo Texto do material' }));
    act(() => {
      ditado.reconhecimento.falar('regra da cadeia');
    });

    expect(screen.getByLabelText('Texto do material')).toHaveValue('Derivadas: regra da cadeia');
  });
});
