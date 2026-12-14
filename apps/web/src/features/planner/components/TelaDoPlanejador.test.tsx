import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHAVE_DAS_TAREFAS } from '@/features/tasks/hooks/useTarefas';
import { criarSessaoNoMock, handlersDeAuth } from '@/lib/mocks/auth';
import { handlersDoPlanejador, limparPlanejadorDoMock } from '@/lib/mocks/planejador';
import { instalarFetchDoMock } from '@/test/fetchDoMock';
import { instalarDitado } from '@/test/voz';
import { AVISO_SEM_RESPOSTA } from '../hooks/useConversa';
import { MENSAGEM_DE_ESPERA, TelaDoPlanejador } from './TelaDoPlanejador';

let mock: ReturnType<typeof instalarFetchDoMock>;
let cliente: QueryClient;

beforeEach(() => {
  mock = instalarFetchDoMock([...handlersDeAuth, ...handlersDoPlanejador]);
  criarSessaoNoMock('ana@exemplo.com');
  cliente = new QueryClient();
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  limparPlanejadorDoMock();
});

function renderizar() {
  return render(
    <QueryClientProvider client={cliente}>
      <TelaDoPlanejador />
    </QueryClientProvider>,
  );
}

const campo = () => screen.getByRole('textbox', { name: 'Mensagem para o Planejador' });
const botaoEnviar = () => screen.getByRole('button', { name: 'Enviar' });

async function pedir(mensagem: string) {
  const usuario = userEvent.setup();
  await usuario.type(campo(), mensagem);
  await usuario.click(botaoEnviar());
  return usuario;
}

function erroDaApi(status: number, code: string, message: string) {
  return http.post('*/api/v1/agent/planejador/runs', () => HttpResponse.json({ error: { code, message } }, { status }));
}

describe('aba Planejar', () => {
  it('PLA-01: mostra o campo de mensagem, o botão Enviar e exemplos enquanto não há conversa', () => {
    renderizar();

    expect(campo()).toBeInTheDocument();
    expect(botaoEnviar()).toBeDisabled();
    expect(screen.getByText(/Nada muda nas suas tarefas sem a sua confirmação/)).toBeInTheDocument();
    expect(screen.getByText('O que tenho para estudar esta semana?')).toBeInTheDocument();
  });

  it('PLA-02: envia a mensagem, mostra na conversa e mostra a resposta do Planejador', async () => {
    renderizar();

    await pedir('Como estou indo?');

    const conversa = screen.getByRole('log', { name: 'Conversa com o Planejador' });
    expect(within(conversa).getByText('Como estou indo?')).toBeInTheDocument();
    expect(await within(conversa).findByText(/Nos últimos 7 dias você focou/)).toBeInTheDocument();
    expect(campo()).toHaveValue('');
    // Sem proposta, sem cartão.
    expect(screen.queryByRole('region', { name: 'Proposta de plano' })).not.toBeInTheDocument();
  });

  it('PLA-03: enquanto espera, mostra o indicador e desativa o campo e o botão Enviar', async () => {
    let liberar: () => void = () => undefined;
    const espera = new Promise<void>((resolver) => {
      liberar = resolver;
    });
    mock.usarHandler(
      http.post('*/api/v1/agent/planejador/runs', async () => {
        await espera;
        return HttpResponse.json({ runId: 'r1', status: 'completed', mensagem: 'Pronto.', iteracoes: 1 });
      }),
    );
    renderizar();

    await pedir('O que tenho para estudar?');

    expect(await screen.findByText(MENSAGEM_DE_ESPERA)).toBeInTheDocument();
    expect(campo()).toBeDisabled();
    expect(botaoEnviar()).toBeDisabled();

    liberar();
    expect(await screen.findByText('Pronto.')).toBeInTheDocument();
    expect(screen.queryByText(MENSAGEM_DE_ESPERA)).not.toBeInTheDocument();
    expect(campo()).toBeEnabled();
  });

  it('PLA-04: lista as tools usadas depois da resposta', async () => {
    renderizar();
    await pedir('Monte um plano para a prova');
    expect(
      await screen.findByText('Consultou: suas tarefas, suas sessões de foco, a proposta de plano.'),
    ).toBeInTheDocument();
  });

  it('PLA-04: se GET /agent/runs/:id falhar, a resposta aparece do mesmo jeito, sem a lista', async () => {
    mock.usarHandler(
      http.post('*/api/v1/agent/planejador/runs', () =>
        HttpResponse.json({ runId: 'r1', status: 'completed', mensagem: 'Tudo certo.', iteracoes: 1 }),
      ),
      http.get('*/api/v1/agent/runs/:id', () =>
        HttpResponse.json({ error: { code: 'INTERNAL_ERROR', message: 'Erro.' } }, { status: 500 }),
      ),
    );
    renderizar();

    await pedir('Oi');

    expect(await screen.findByText('Tudo certo.')).toBeInTheDocument();
    expect(screen.queryByText(/Consultou:/)).not.toBeInTheDocument();
  });

  it('PLA-05: mostra o cartão com a explicação, os itens e os botões Confirmar e Rejeitar', async () => {
    renderizar();

    await pedir('Monte um plano para a prova');

    const cartao = await screen.findByRole('region', { name: 'Proposta de plano' });
    expect(within(cartao).getByText(/distribuí a revisão em dois dias curtos/)).toBeInTheDocument();
    expect(
      within(cartao).getByText(/^Criar: Revisar normalização \(Banco de dados\), \d\d\/\d\d\/\d{4}, 60 min$/),
    ).toBeInTheDocument();
    expect(
      within(cartao).getByText(
        /^Reagendar: Lista de exercícios, \d\d\/\d\d\/\d{4}, 45 min \(antes: \d\d\/\d\d\/\d{4}\)$/,
      ),
    ).toBeInTheDocument();
    expect(within(cartao).getByRole('button', { name: 'Confirmar' })).toBeEnabled();
    expect(within(cartao).getByRole('button', { name: 'Rejeitar' })).toBeEnabled();
  });

  it('PLA-06: confirmar mostra quantas tarefas mudaram, atualiza a lista de tarefas e desativa os botões', async () => {
    const invalidar = vi.spyOn(cliente, 'invalidateQueries');
    renderizar();
    await pedir('Monte um plano para a prova');
    const cartao = await screen.findByRole('region', { name: 'Proposta de plano' });

    await userEvent.setup().click(within(cartao).getByRole('button', { name: 'Confirmar' }));

    expect(
      await within(cartao).findByText('Plano aplicado: 1 tarefa criada e 1 tarefa reagendada.'),
    ).toBeInTheDocument();
    expect(invalidar).toHaveBeenCalledWith({ queryKey: CHAVE_DAS_TAREFAS });
    expect(within(cartao).queryByRole('button', { name: 'Confirmar' })).not.toBeInTheDocument();
    expect(within(cartao).queryByRole('button', { name: 'Rejeitar' })).not.toBeInTheDocument();
  });

  it('PLA-07: rejeitar mostra que nada foi alterado, não atualiza as tarefas e encerra o cartão', async () => {
    const invalidar = vi.spyOn(cliente, 'invalidateQueries');
    renderizar();
    await pedir('Monte um plano para a prova');
    const cartao = await screen.findByRole('region', { name: 'Proposta de plano' });

    await userEvent.setup().click(within(cartao).getByRole('button', { name: 'Rejeitar' }));

    expect(await within(cartao).findByText('Proposta rejeitada. Nada foi alterado.')).toBeInTheDocument();
    expect(invalidar).not.toHaveBeenCalled();
    expect(within(cartao).queryByRole('button', { name: 'Confirmar' })).not.toBeInTheDocument();
  });

  it('PLA-08: enquanto a decisão está em andamento, Confirmar e Rejeitar ficam desativados e só um pedido sai', async () => {
    let liberar: () => void = () => undefined;
    const espera = new Promise<void>((resolver) => {
      liberar = resolver;
    });
    let chamadas = 0;
    renderizar();
    await pedir('Monte um plano para a prova');
    const cartao = await screen.findByRole('region', { name: 'Proposta de plano' });
    mock.usarHandler(
      http.post('*/api/v1/agent/proposals/:id/confirm', async ({ params }) => {
        chamadas += 1;
        await espera;
        return HttpResponse.json({ id: String(params.id), status: 'aplicada', criadas: 1, reagendadas: 1 });
      }),
    );

    const usuario = userEvent.setup();
    await usuario.click(within(cartao).getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => {
      expect(within(cartao).getByRole('button', { name: 'Confirmar' })).toBeDisabled();
    });
    expect(within(cartao).getByRole('button', { name: 'Rejeitar' })).toBeDisabled();
    fireEvent.click(within(cartao).getByRole('button', { name: 'Confirmar' }));

    liberar();
    expect(await within(cartao).findByText(/Plano aplicado/)).toBeInTheDocument();
    expect(chamadas).toBe(1);
  });

  it('PLA-09: se confirmar falhar, mostra a mensagem da API e mantém os botões ativos', async () => {
    renderizar();
    await pedir('Monte um plano para a prova');
    const cartao = await screen.findByRole('region', { name: 'Proposta de plano' });
    mock.usarHandler(
      http.post('*/api/v1/agent/proposals/:id/confirm', () =>
        HttpResponse.json({ error: { code: 'CONFLICT', message: 'Esta proposta já foi decidida.' } }, { status: 409 }),
      ),
    );

    await userEvent.setup().click(within(cartao).getByRole('button', { name: 'Confirmar' }));

    expect(await within(cartao).findByRole('alert')).toHaveTextContent('Esta proposta já foi decidida.');
    expect(within(cartao).getByRole('button', { name: 'Confirmar' })).toBeEnabled();
    expect(within(cartao).getByRole('button', { name: 'Rejeitar' })).toBeEnabled();
  });

  it.each([
    [429, 'DAILY_LIMIT_REACHED', 'Você atingiu o limite diário de execuções do Planejador. Ele reinicia às 00:00.'],
    [503, 'AI_UNAVAILABLE', 'A IA está indisponível no momento. Tente novamente em instantes.'],
  ])('PLA-10: erro %i da API mostra a mensagem dela no chat, sem cartão', async (status, code, mensagem) => {
    mock.usarHandler(erroDaApi(status, code, mensagem));
    renderizar();

    await pedir('Monte um plano');

    expect(await screen.findByRole('alert')).toHaveTextContent(mensagem);
    expect(screen.queryByRole('region', { name: 'Proposta de plano' })).not.toBeInTheDocument();
    expect(campo()).toBeEnabled();
  });

  it('PLA-11: sem resposta da API, avisa que o servidor demorou e não repete a requisição sozinho', async () => {
    const fetchFalso = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchFalso);
    renderizar();

    await pedir('Monte um plano');

    expect(await screen.findByRole('alert')).toHaveTextContent(AVISO_SEM_RESPOSTA);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    expect(campo()).toBeEnabled();
  });

  it.each(['tool_errors', 'max_iterations', 'failed'])(
    'PLA-12: status %s mostra a mensagem da API como aviso, sem cartão',
    async (status) => {
      mock.usarHandler(
        http.post('*/api/v1/agent/planejador/runs', () =>
          HttpResponse.json({
            runId: 'r1',
            status,
            mensagem: 'Não consegui terminar. Tente de novo.',
            iteracoes: 6,
            // Mesmo que viesse uma proposta, só awaiting_confirmation mostra o cartão.
            proposta: { id: 'p1', explicacao: 'x', itens: [], status: 'pendente' },
          }),
        ),
      );
      renderizar();

      await pedir('Monte um plano');

      expect(await screen.findByText('Não consegui terminar. Tente de novo.')).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Proposta de plano' })).not.toBeInTheDocument();
    },
  );

  it('PLA-13: o texto do Planejador e da proposta entra como texto puro, nunca como HTML', async () => {
    mock.usarHandler(
      http.post('*/api/v1/agent/planejador/runs', () =>
        HttpResponse.json({
          runId: 'r1',
          status: 'awaiting_confirmation',
          mensagem: 'Veja <img src=x onerror="alert(1)"> aqui.',
          proposta: {
            id: 'p1',
            explicacao: 'Explicação com <b>negrito</b>.',
            itens: [{ acao: 'criar', titulo: '<script>x</script>', dataPlanejada: '2026-12-20', duracaoMin: 30 }],
            status: 'pendente',
          },
        }),
      ),
    );
    const { container } = renderizar();

    await pedir('Oi');

    expect(await screen.findByText('Veja <img src=x onerror="alert(1)"> aqui.')).toBeInTheDocument();
    expect(screen.getByText('Explicação com <b>negrito</b>.')).toBeInTheDocument();
    expect(container.querySelector('img, b, script')).toBeNull();
  });

  it('PLA-14: o ditado acrescenta a fala ao que já foi escrito', async () => {
    const ditado = instalarDitado();
    const usuario = userEvent.setup();
    renderizar();
    await usuario.type(campo(), 'Monte um plano');

    await usuario.click(screen.getByRole('button', { name: 'Ditar no campo Mensagem para o Planejador' }));
    act(() => {
      ditado.reconhecimento.falar('para a prova de sexta');
    });

    expect(campo()).toHaveValue('Monte um plano para a prova de sexta');
  });

  it('PLA-15: não envia mensagem vazia nem acima de 2000 caracteres', () => {
    renderizar();

    fireEvent.change(campo(), { target: { value: '   ' } });
    expect(botaoEnviar()).toBeDisabled();

    fireEvent.change(campo(), { target: { value: 'a'.repeat(2000) } });
    expect(botaoEnviar()).toBeEnabled();

    fireEvent.change(campo(), { target: { value: 'a'.repeat(2001) } });
    expect(botaoEnviar()).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('A mensagem passa de 2000 caracteres');
    expect(campo()).toHaveAttribute('aria-invalid', 'true');
  });

  it('PLA-16: a conversa é uma região log anunciada aos leitores de tela e o campo tem nome acessível', async () => {
    renderizar();

    const conversa = screen.getByRole('log', { name: 'Conversa com o Planejador' });
    expect(conversa).toHaveAttribute('aria-live', 'polite');
    expect(campo()).toBeInTheDocument();

    await pedir('Como estou indo?');
    await screen.findByText(/Nos últimos 7 dias/);
    expect(within(conversa).getByText('Você:')).toBeInTheDocument();
    expect(within(conversa).getByText('Planejador:')).toBeInTheDocument();
  });
});
